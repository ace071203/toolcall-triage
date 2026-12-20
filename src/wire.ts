import { expectsPair, type Plan } from './profiles.ts'
import { Signal, stop, observe, type Code, type Observation } from './signals.ts'

export type Packet = { status: number, mime: string, body: string }
type Obj = Record<string, unknown>
type Turn = { calls: Obj[], marker: boolean, finish?: unknown }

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
function marker(x: unknown): boolean {
  return typeof x === 'string' && /<(?:tool_call>|function=)/i.test(x)
}
function chatCall(x: Obj): Obj {
  if (x.type !== 'function') stop('FORMAT')
  const fn = object(x.function)
  return { call_id: x.id, name: fn.name, arguments: fn.arguments }
}

function jsonTurn(p: Plan, data: Obj): Turn {
  if (data.error || data.status === 'failed') stop('API_ERROR')
  if (p.agent === 'codex') {
    if (data.status === 'incomplete') stop('INCOMPLETE')
    if (data.status !== 'completed') stop('FORMAT')
    const output = list(data.output).map(object)
    const hasText = output.some(o => o.type === 'message' &&
      list(o.content).some(part => marker(object(part).text)))
    return { calls: output.filter(o => o.type === 'function_call'), marker: hasText }
  }
  const choices = list(data.choices).map(object)
  if (choices.length !== 1 || choices[0].index !== 0) stop('FORMAT')
  const msg = object(choices[0].message)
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
  if (lines.length || rows.at(-1)?.length) stop('END_MISSING')
  if (!frames.length) stop('END_MISSING')
  return frames
}

function chatStream(frames: string[]): Turn {
  if (frames.at(-1) !== '[DONE]') {
    if (parse(frames[0]).error) stop('API_ERROR')
    stop('END_MISSING')
  }
  const parts = new Map<number, Obj>()
  let content = '', finish: unknown
  for (const raw of frames.slice(0, -1)) {
    const data = parse(raw)
    if (data.error) stop('API_ERROR')
    const choices = list(data.choices)
    if (!choices.length && data.usage) continue
    if (choices.length !== 1) stop('FORMAT')
    const choice = object(choices[0])
    if (choice.index !== 0) stop('FORMAT')
    if (finish != null) stop('STREAM_ORDER')
    const d = object(choice.delta)
    if (d.content != null) content += text(d.content)
    for (const item of list(d.tool_calls ?? [])) {
      const t = object(item), key = index(t.index)
      const part: Obj = parts.get(key) ?? { arguments: '' }
      if (t.type != null && t.type !== 'function') stop('FORMAT')
      if (t.id != null) {
        if (part.call_id !== undefined && part.call_id !== t.id) stop('INDEX_COLLISION')
        part.call_id = t.id
      }
      const f = object(t.function ?? {})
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
  if (finish == null) stop('END_MISSING')
  for (let i = 0; i < parts.size; i++) if (!parts.has(i)) stop('STREAM_ORDER')
  return { calls: [...parts.values()], marker: marker(content), finish }
}

function sameCall(x: Obj, y: Obj): boolean {
  return ['id', 'call_id', 'name', 'namespace', 'arguments'].every(k => x[k] === y[k])
}
function responseStream(p: Plan, frames: string[]): Turn {
  const parts = new Map<number, { call: Obj, argsDone: boolean, done: boolean }>()
  const itemIds = new Set<string>()
  let final: Turn | undefined
  for (const [position, raw] of frames.entries()) {
    if (raw === '[DONE]' && final && position === frames.length - 1) continue
    if (final) stop('STREAM_ORDER')
    const e = parse(raw)
    const kind = text(e.type)
    if (kind === 'error' || kind === 'response.failed') stop('API_ERROR')
    if (kind === 'response.incomplete') stop('INCOMPLETE')
    if (kind === 'response.completed') {
      const summary = object(e.response)
      final = jsonTurn(p, summary)
      if (final.calls.length !== parts.size) stop('STREAM_ORDER')
      for (const [i, part] of parts) {
        const item = object(list(summary.output)[i])
        if (!part.done || item.type !== 'function_call' || !sameCall(part.call, item)) stop('STREAM_ORDER')
      }
    } else if (kind === 'response.output_item.added' || kind === 'response.output_item.done') {
      const item = object(e.item)
      if (item.type !== 'function_call') continue
      const i = index(e.output_index)
      if (kind.endsWith('.added')) {
        if (parts.has(i) || itemIds.has(text(item.id))) stop('INDEX_COLLISION')
        if (!text(item.id).trim()) stop('MISSING_ID')
        itemIds.add(text(item.id))
        if (typeof item.arguments !== 'string') stop('ARG_TYPE')
        parts.set(i, { call: { ...item }, argsDone: false, done: false })
      } else {
        const part = parts.get(i)
        if (!part || !part.argsDone || part.done || !sameCall(part.call, item)) stop('STREAM_ORDER')
        part.done = true
      }
    } else if (kind === 'response.function_call_arguments.delta' ||
               kind === 'response.function_call_arguments.done') {
      const part = parts.get(index(e.output_index))
      if (!part || part.argsDone || e.item_id !== part.call.id) stop('STREAM_ORDER')
      if (kind.endsWith('.delta')) {
        part.call.arguments = text(part.call.arguments) + text(e.delta)
      } else {
        if (e.arguments !== part.call.arguments) stop('STREAM_ORDER')
        part.argsDone = true
      }
    }
  }
  return final ?? stop('END_MISSING')
}

function judge(p: Plan, t: Turn): Code {
  if (t.finish === 'length' || t.finish === 'content_filter') return 'INCOMPLETE'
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
