import { expectsPair, type Plan } from './profiles.ts'
import { Signal, stop, observe, type Code, type Observation } from './signals.ts'

export type Packet = { status: number, mime: string, body: string }
type Obj = Record<string, unknown>
type Turn = { calls: Obj[], marker: boolean, finish?: unknown, doneOnly?: boolean, untyped?: boolean }

function object(x: unknown): Obj {
  if (x === null || typeof x !== 'object' || Array.isArray(x)) stop('FORMAT')
  return x as Obj
}
function list(x: unknown): unknown[] {
  if (!Array.isArray(x)) stop('FORMAT')
  return x
}
function index(x: unknown): number {
  if (typeof x !== 'number' || !Number.isSafeInteger(x) || x < 0) stop('FORMAT')
  return x
}
function parse(text: string): Obj {
  try { return object(JSON.parse(text)) } catch { return stop('FORMAT') }
}
function text(x: unknown): string {
  if (typeof x !== 'string') stop('FORMAT')
  return x
}
function checkRole(x: unknown) { if (x != null && x !== 'assistant') stop('FORMAT') }
function marker(x: unknown): boolean {
  return typeof x === 'string' && /<(?:tool_call>|function=)/i.test(x)
}
function chatCall(x: Obj): Obj {
  if (x.type !== 'function') stop('FORMAT')
  const fn = object(x.function)
  return { call_id: x.id, name: fn.name, arguments: fn.arguments }
}

// A completed response can still contain an explicitly unfinished call.
function checkFinalCall(call: Obj) {
  if (call.status === 'incomplete' || call.status === 'in_progress') stop('INCOMPLETE')
  if (call.status !== undefined && call.status !== 'completed') stop('FORMAT')
}

function jsonTurn(p: Plan, data: Obj): Turn {
  if (data.error || data.status === 'failed') stop('API_ERROR')
  if (p.agent === 'codex') {
    if (data.status === 'incomplete') stop('INCOMPLETE')
    if (data.status !== 'completed') stop('FORMAT')
    const output = list(data.output).map(object)
    const hasText = output.some(o => o.type === 'message' &&
      list(o.content).some(part => marker(object(part).text)))
    const calls = output.filter(o => o.type === 'function_call')
    calls.forEach(checkFinalCall)
    return { calls, marker: hasText }
  }
  const choices = list(data.choices).map(object)
  if (choices.length !== 1 || choices[0].index !== 0) stop('FORMAT')
  const msg = object(choices[0].message)
  checkRole(msg.role)
  return { calls: list(msg.tool_calls ?? []).map(x => chatCall(object(x))),
    marker: marker(msg.content), finish: choices[0].finish_reason }
}

// A bounded response has already been decoded as UTF-8. Keep only dispatched
// frames. Incomplete data at EOF must never become a successful event.
function dataFrames(body: string): string[] {
  const frames: string[] = []
  let lines: string[] = []
  const rows = body.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n')
  for (const row of rows.slice(0, -1)) {
    if (row === '') {
      if (lines.length) frames.push(lines.join('\n'))
      lines = []
    } else if (row === 'data' || row.startsWith('data:')) {
      lines.push(row === 'data' ? '' : row.slice(5).replace(/^ /, ''))
    }
  }
  const tail = rows.at(-1) ?? ''
  if (lines.length || (tail && !tail.startsWith(':'))) stop('END_MISSING')
  if (!frames.length) stop('END_MISSING')
  return frames
}

function chatStream(frames: string[]): Turn {
  const terminated = frames.at(-1) === '[DONE]'
  const parts = new Map<number, Obj>()
  let content = '', finish: unknown
  for (const raw of terminated ? frames.slice(0, -1) : frames) {
    const data = parse(raw)
    if (data.error) stop('API_ERROR')
    const choices = list(data.choices)
    if (!choices.length) continue
    if (choices.length !== 1) stop('FORMAT')
    const choice = object(choices[0])
    if (choice.index !== 0) stop('FORMAT')
    if (finish != null) stop('STREAM_ORDER')
    const d = object(choice.delta)
    checkRole(d.role)
    if (d.content != null) content += text(d.content)
    for (const item of list(d.tool_calls ?? [])) {
      const t = object(item), key = index(t.index)
      const part: Obj = parts.get(key) ?? { arguments: '' }
      if (t.type != null) {
        if (t.type !== 'function') stop('FORMAT')
        part.type = t.type
      }
      // Clients skip an empty ID in a later delta, but not an empty type or name.
      if (t.id != null && t.id !== '') {
        if (part.call_id !== undefined && part.call_id !== t.id) stop('INDEX_COLLISION')
        part.call_id = t.id
      }
      const f = object(t.function ?? {})
      if (f.name === '') stop('FORMAT')
      if (f.name != null) {
        if (part.name !== undefined && part.name !== f.name) stop('INDEX_COLLISION')
        part.name = f.name
      }
      if (f.arguments !== undefined) {
        if (typeof f.arguments !== 'string') stop('ARG_TYPE')
        part.arguments = text(part.arguments) + f.arguments
      }
      parts.set(key, part)
    }
    finish = choice.finish_reason
  }
  if (!terminated || finish == null) stop('END_MISSING')
  for (let i = 0; i < parts.size; i++) if (!parts.has(i)) stop('STREAM_ORDER')
  const calls = [...parts.values()]
  return { calls, marker: marker(content), finish, untyped: calls.some(c => !c.type) }
}

function sameItem(x: Obj, y: Obj, expectedArgs = x.arguments): boolean {
  if (x.type !== y.type || x.id !== y.id) return false
  return x.type !== 'function_call' ||
    (expectedArgs === y.arguments && ['call_id', 'name', 'namespace'].every(k => x[k] === y[k]))
}
function partKey(e: Obj, kind: string): string {
  const summary = kind.startsWith('response.reasoning_summary_')
  return [index(e.output_index), summary ? 'summary' : 'content', index(summary ? e.summary_index : e.content_index)].join()
}
function responseStream(p: Plan, frames: string[]): Turn {
  // All output types share one index space and one added -> done lifecycle.
  const items = new Map<number, {item: Obj, finalArgs?: string, done: boolean}>()
  const itemIds = new Set<string>()
  // Retain closed keys to prevent reopening the same part.
  const textParts = new Map<string, 'open' | 'closed'>()
  let callCount = 0, doneOnly = 0, responseId: unknown
  let final: Turn | undefined
  for (const [position, raw] of frames.entries()) {
    if (raw === '[DONE]' && final && position === frames.length - 1) continue
    if (final) stop('STREAM_ORDER')
    const e = parse(raw)
    const kind = text(e.type)
    if (kind === 'error' || kind === 'response.failed') stop('API_ERROR')
    if (kind === 'response.incomplete') stop('INCOMPLETE')
    if (e.response !== undefined) {
      const {id} = object(e.response)
      if (id !== undefined) {
        if (typeof id !== 'string' || !id) stop('FORMAT')
        if (responseId !== undefined && responseId !== id) stop('STREAM_ORDER')
        responseId = id
      }
    }
    if (kind === 'response.completed') {
      const summary = object(e.response)
      final = jsonTurn(p, summary)
      const output = list(summary.output)
      // Some backends send complete item snapshots but an empty output list.
      // Inspect those observed items only for diagnostics, never as a pass.
      if (!output.length && doneOnly > 0 && doneOnly === items.size) {
        for (let i = 0; i < items.size; i++) {
          const part = items.get(i)
          if (!part?.done) stop('STREAM_ORDER')
          final.calls.push(part.item)
        }
      } else {
        if (final.calls.length !== callCount || (items.size && output.length !== items.size)) stop('STREAM_ORDER')
        for (const [i, part] of items) {
          if (!part.done || i >= output.length || !sameItem(part.item, object(output[i]))) stop('STREAM_ORDER')
        }
      }
      final.doneOnly = doneOnly > 0
    } else if (kind === 'response.output_item.added' || kind === 'response.output_item.done') {
      const item = object(e.item)
      const i = index(e.output_index)
      const adding = kind.endsWith('.added')
      const type = text(item.type)
      if (adding) {
        if (items.has(i)) stop('INDEX_COLLISION')
        if (item.id != null) {
          const id = text(item.id)
          if (itemIds.has(id)) stop('INDEX_COLLISION')
          itemIds.add(id)
        }
        if (type === 'function_call') {
          if (typeof item.id !== 'string' || !item.id.trim()) stop('MISSING_ID')
          if (typeof item.arguments !== 'string') stop('ARG_TYPE')
          callCount++
        }
        items.set(i, {item, done: false})
      } else {
        const part = items.get(i)
        if (!part || part.done) stop('STREAM_ORDER')
        let expectedArgs = part.finalArgs ?? part.item.arguments
        if (type === 'function_call') {
          checkFinalCall(item)
          if (typeof item.arguments !== 'string') stop('ARG_TYPE')
          if (part.item.arguments === '' && item.arguments !== '') {
            // A snapshot is not a delta. Never append it to a nonempty prefix.
            expectedArgs = part.finalArgs ?? item.arguments
            doneOnly++
          } else if (part.finalArgs === undefined) stop('STREAM_ORDER')
        }
        if (!sameItem(part.item, item, expectedArgs)) stop('STREAM_ORDER')
        part.item = item
        part.done = true
      }
    } else if (kind === 'response.function_call_arguments.delta' ||
               kind === 'response.function_call_arguments.done') {
      const part = items.get(index(e.output_index))
      if (!part || part.item.type !== 'function_call' || part.done ||
          part.finalArgs !== undefined || e.item_id !== part.item.id) stop('STREAM_ORDER')
      if (kind.endsWith('.delta')) {
        part.item.arguments = text(part.item.arguments) + text(e.delta)
      } else {
        if (typeof e.arguments !== 'string') stop('ARG_TYPE')
        if (part.item.arguments !== '' && e.arguments !== part.item.arguments) stop('STREAM_ORDER')
        part.finalArgs = e.arguments
      }
    } else if (/^response\.(content_part|reasoning_summary_part)\.(added|done)$/.test(kind) ||
               /^response\.(output_text|refusal|reasoning_text|reasoning_summary_text)\.delta$/.test(kind)) {
      const parent = items.get(index(e.output_index))
      if (!parent || parent.done || typeof e.item_id !== 'string' ||
          !e.item_id.trim() || parent.item.id !== e.item_id) stop('STREAM_ORDER')
      const key = partKey(e, kind)
      if (kind.endsWith('.added')) {
        if (textParts.has(key)) stop('STREAM_ORDER')
        textParts.set(key, 'open')
      } else {
        if (textParts.get(key) !== 'open') stop('STREAM_ORDER')
        if (kind.endsWith('.done')) textParts.set(key, 'closed')
      }
    }
  }
  return final ?? stop('END_MISSING')
}

function judge(p: Plan, t: Turn): Code {
  if (t.finish === 'length' || t.finish === 'content_filter') return 'INCOMPLETE'
  if (!t.calls.length && t.finish === 'tool_calls') return 'FINISH'
  if (!t.calls.length) return t.marker ? 'MARKUP_ONLY' : 'NO_CALL'
  const ids = new Set<string>(), colors: string[] = []
  const namespace = p.agent === 'codex' && p.variant
  for (const call of t.calls) {
    const id = call.call_id
    if (typeof id !== 'string' || !id.trim()) return 'MISSING_ID'
    if (ids.has(id)) return 'DUPLICATE_ID'
    ids.add(id)
    if (typeof call.arguments !== 'string') return 'ARG_TYPE'
    let args: Obj
    try { args = object(JSON.parse(call.arguments)) } catch { return 'ARG_JSON' }
    // This synthetic tool allows one string-valued key only. A second member,
    // even a repeated 'color', is a mismatch. The JSON parser keeps the last.
    if (!/^\s*\{\s*"(?:[^"\\]|\\.)*"\s*:\s*"(?:[^"\\]|\\.)*"\s*\}\s*$/.test(call.arguments)) return 'UNEXPECTED'
    if (namespace && !call.namespace && call.name === 'lab.echo_color') return 'FLAT_NAME'
    if (call.name !== 'echo_color' || (call.namespace ?? '') !== (namespace ? 'lab' : '')) return 'UNEXPECTED'
    if (Object.keys(args).length !== 1 || typeof args.color !== 'string') return 'UNEXPECTED'
    colors.push(args.color)
  }
  if (p.agent !== 'codex' && t.finish !== 'tool_calls') return 'FINISH'
  if (t.untyped) return 'FORMAT'
  if (t.doneOnly) return 'DONE_ONLY'
  const expected = expectsPair(p) ? ['blue', 'green'] : ['blue']
  return JSON.stringify(colors.sort()) === JSON.stringify(expected) ? 'OK' : 'UNEXPECTED'
}

export function expectedMediaType(p: Plan): string {
  return p.stream ? 'text/event-stream' : 'application/json'
}

export function matchesMediaType(p: Plan, mime: string): boolean {
  return mime.split(';', 1)[0].trim().toLowerCase() === expectedMediaType(p)
}

export function examine(p: Plan, packet: Packet): Observation {
  const { status, mime, body } = packet
  if (status !== 200) return observe(status, 'HTTP')
  if (!matchesMediaType(p, mime)) return observe(200, 'FORMAT')
  try {
    const turn = !p.stream ? jsonTurn(p, parse(body)) :
      p.agent === 'codex' ? responseStream(p, dataFrames(body)) : chatStream(dataFrames(body))
    return observe(200, judge(p, turn))
  } catch (error) {
    if (error instanceof Signal) return observe(200, error.code)
    throw error
  }
}
