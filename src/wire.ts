import { expectsPair, type Plan } from './profiles.ts'
import { Signal, signals, stop, observe, type Code, type Observation } from './signals.ts'

export type Packet = { status: number, mime: string, body: string }
type Obj = Record<string, unknown>
type Frame = { data: string, line: number }
// events: for Chat streams, the frame that opened each call. ended: the frame with the finish reason.
// path: the position of the checked choice in its list.
type Turn = { calls: Obj[], marker: boolean, finish?: unknown, doneOnly?: boolean, path?: string, events?: number[], ended?: number }
export type Finding = { code: Code, field?: string, rule?: string, unsure?: boolean,
  event?: number, line?: number, events?: number, calls?: number }
// Where the check is now. Without a probe any tool is accepted, and the first
// doubt is kept while the check continues, so it cannot hide a later failure.
type At = { probe?: Plan, frames: Frame[], open?: Frame, frame?: number, doubt?: Finding }

function where(at: At): Finding {
  const frame = at.frame === undefined ? undefined : at.frames[at.frame]
  return { code: 'OK', event: frame && at.frame! + 1, line: frame?.line, events: at.frames.length || undefined }
}
function doubt(at: At, code: Code, field: string, rule: string) {
  if (at.probe) stop(code, field, rule)
  at.doubt ??= { ...where(at), code, field, rule, unsure: true }
}

function object(x: unknown, field?: string): Obj {
  if (x === null || typeof x !== 'object' || Array.isArray(x)) stop('FORMAT', field, 'Expected a JSON object.')
  return x as Obj
}
function list(x: unknown, field: string): unknown[] {
  if (!Array.isArray(x)) stop('FORMAT', field, 'Expected a list.')
  return x
}
function index(x: unknown, field: string): number {
  if (typeof x !== 'number' || !Number.isSafeInteger(x) || x < 0) stop('FORMAT', field, 'Expected a whole number, 0 or higher.')
  return x
}
function parse(text: string): Obj {
  try { return object(JSON.parse(text)) } catch { return stop('FORMAT', undefined, 'Expected one complete JSON object.') }
}
function text(x: unknown, field: string): string {
  if (typeof x !== 'string') stop('FORMAT', field, 'Expected a string.')
  return x
}
function checkRole(x: unknown, field: string) {
  if (x != null && x !== 'assistant') stop('FORMAT', field, 'The role must be assistant.')
}
function marker(x: unknown): boolean {
  return typeof x === 'string' && /<(?:tool_call>|function=)/i.test(x)
}
function checkType(at: At, x: unknown, field: string) {
  if (x === 'function') return
  if (typeof x !== 'string' || !x) stop('FORMAT', field, 'Every call needs the type function.')
  // A named type such as custom is valid in the API but outside this check.
  doubt(at, 'FORMAT', field, 'Only calls of type function are checked.')
}
function chatCall(at: At, x: Obj, field: string): Obj {
  checkType(at, x.type, field + '.type')
  if (x.type !== 'function') return { type: x.type, call_id: x.id }
  const fn = object(x.function, field + '.function')
  return { type: x.type, call_id: x.id, name: fn.name, arguments: fn.arguments }
}
function firstChoice(at: At, choices: unknown[], key: 'message' | 'delta'): { choice: Obj, path: string } | undefined {
  const all = choices.map((x, i) => {
    const choice = object(x, 'choices[' + i + ']')
    const path = 'choices[' + i + ']'
    // Of a further choice, only the shape and the role are checked.
    if (index(choice.index, path + '.index') > 0)
      checkRole(object(choice[key], path + '.' + key).role, path + '.' + key + '.role')
    return { choice, path }
  })
  const first = all.filter(c => c.choice.index === 0)
  if (first.length > 1) stop('FORMAT', 'choices', 'Two choices have index 0.')
  if (first.length < all.length) doubt(at, 'FORMAT', 'choices', 'Only the choice with index 0 is checked.')
  return first[0]
}

function responseIdOf(id: unknown, field: string): string {
  if (typeof id !== 'string' || !id) stop('FORMAT', field, 'The response ID must be a string that is not empty.')
  return id
}

// A completed response can still contain an explicitly unfinished call.
function checkFinalCall(call: Obj, field: string) {
  if (call.status === 'incomplete' || call.status === 'in_progress') stop('INCOMPLETE', field + '.status', 'The finished call still says it is unfinished.')
  if (call.status !== undefined && call.status !== 'completed') stop('FORMAT', field + '.status', 'The status of a finished call must be completed.')
}

const unfinished = ['queued', 'in_progress', 'cancelled']
function jsonTurn(at: At, responses: boolean, data: Obj, streamed = false): Turn {
  if (data.error || data.status === 'failed') stop('API_ERROR', data.error ? 'error' : 'status', 'The server reported an error instead of a result.')
  if (responses) {
    if (data.status === 'incomplete') stop('INCOMPLETE', 'status', 'The response says it is incomplete.')
    // A background response is legal before it completes. A finished stream is not.
    if (data.id !== undefined) responseIdOf(data.id, 'id')
    const rule = 'The status of a finished response must be completed.'
    if (!streamed && unfinished.some(status => status === data.status)) doubt(at, 'FORMAT', 'status', rule)
    else if (data.status !== 'completed') stop('FORMAT', 'status', rule)
    const output = list(data.output, 'output').map((o, i) => object(o, 'output[' + i + ']'))
    // Check every part first. A search would stop at the first match.
    const parts = output.flatMap((o, i) => o.type !== 'message' ? [] :
      list(o.content, 'output[' + i + '].content').map(part => object(part, 'output[' + i + '].content')))
    if (!at.probe && output.some(o => typeof o.type === 'string' && o.type !== 'function_call' && o.type.endsWith('_call')))
      doubt(at, 'FORMAT', 'output', 'The response also holds another kind of tool call. Only function calls are checked.')
    output.forEach((o, i) => { if (o.type === 'function_call') checkFinalCall(o, 'output[' + i + ']') })
    return { calls: output.filter(o => o.type === 'function_call'), marker: parts.some(part => marker(part.text)) }
  }
  const choices = list(data.choices, 'choices')
  if (!choices.length) stop('FORMAT', 'choices', 'Expected one choice.')
  const first = firstChoice(at, choices, 'message')
  if (!first) return stop('FORMAT', 'choices', 'No choice has index 0.')
  const { choice } = first, path = first.path + '.message'
  const msg = object(choice.message, path)
  checkRole(msg.role, path + '.role')
  return { calls: list(msg.tool_calls ?? [], path + '.tool_calls').map((x, i) => {
    const field = path + '.tool_calls[' + i + ']'
    return chatCall(at, object(x, field), field)
  }), marker: marker(msg.content), finish: choice.finish_reason, path: first.path }
}

// A bounded response has already been decoded as UTF-8. Keep only dispatched
// frames. Incomplete data at EOF must never become a successful event.
export function splitFrames(body: string): { frames: Frame[], open?: Frame } {
  const frames: Frame[] = []
  let lines: string[] = [], line = 0
  const rows = body.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n')
  for (const [i, row] of rows.slice(0, -1).entries()) {
    if (row === '') {
      if (lines.length) frames.push({ data: lines.join('\n'), line })
      lines = []
    } else if (row === 'data' || row.startsWith('data:')) {
      if (!lines.length) line = i + 1
      lines.push(row === 'data' ? '' : row.slice(5).replace(/^ /, ''))
    }
  }
  const tail = rows.at(-1) ?? ''
  return { frames, open: lines.length ? { data: lines.join('\n'), line } :
    tail && !tail.startsWith(':') ? { data: tail.replace(/^data: ?/, ''), line: rows.length } : undefined }
}
function checkCut(at: At) {
  if (!at.open) return
  at.frame = at.frames.push(at.open) - 1
  stop('END_MISSING', undefined, 'The body ends inside an event. A blank line must follow the last data line.')
}
function dataFrames(body: string, at: At) {
  const { frames, open } = splitFrames(body)
  at.frames = frames
  at.open = open
  // A probe reports the cut at once. A saved body is first checked up to the cut.
  if (at.probe || !frames.length) checkCut(at)
  if (!at.frames.length) stop('END_MISSING', undefined, 'The body contains no event.')
}

function chatStream(at: At): Turn {
  const { frames } = at
  const terminated = frames.at(-1)?.data === '[DONE]'
  const parts = new Map<number, Obj>(), events: number[] = []
  let content = '', finish: unknown, ended: number | undefined, path: string | undefined
  for (const [position, { data: raw }] of (terminated ? frames.slice(0, -1) : frames).entries()) {
    at.frame = position
    const data = parse(raw)
    if (data.error) stop('API_ERROR', 'error', 'The server reported an error inside the stream.')
    const choices = list(data.choices, 'choices')
    if (!choices.length) continue
    const first = firstChoice(at, choices, 'delta')
    if (!first) continue
    const { choice } = first, delta = first.path + '.delta'
    path = first.path
    if (finish != null) stop('STREAM_ORDER', path, 'Nothing may follow the event that carried finish_reason.')
    const d = object(choice.delta, delta)
    checkRole(d.role, delta + '.role')
    if (d.content != null) content += text(d.content, delta + '.content')
    for (const [i, item] of list(d.tool_calls ?? [], delta + '.tool_calls').entries()) {
      const field = delta + '.tool_calls[' + i + ']'
      const t = object(item, field), key = index(t.index, field + '.index')
      if (!parts.has(key)) events.push(position)
      const part: Obj = parts.get(key) ?? { arguments: '' }
      // Clients skip a null or empty ID in a later delta. An empty type or name is
      // rejected, and null too when the request declares a strict tool.
      const strict = 'Leave this out of later events. OpenAI Node rejects null here for a strict tool.'
      if (t.type === null) doubt(at, 'FORMAT', field + '.type', strict)
      else if (t.type !== undefined) {
        checkType(at, t.type, field + '.type')
        if (part.type !== undefined && part.type !== t.type) stop('INDEX_COLLISION', field + '.type', 'This index already belongs to a call of another type.')
        part.type = t.type
      }
      parts.set(key, part)
      if (t.id != null && t.id !== '') {
        if (part.call_id !== undefined && part.call_id !== t.id) stop('INDEX_COLLISION', field + '.id', 'This index already belongs to a call with another ID.')
        part.call_id = t.id
      }
      if (part.type !== undefined && part.type !== 'function') continue
      const f = object(t.function ?? {}, field + '.function'), name = field + '.function.name'
      if (f.name === '') stop('FORMAT', name, 'The name must not be empty. Leave it out of later events.')
      if (f.name === null) doubt(at, 'FORMAT', name, strict)
      else if (f.name !== undefined) {
        if (part.name !== undefined && part.name !== f.name) stop('INDEX_COLLISION', name, 'This index already belongs to a call with another name.')
        part.name = f.name
      }
      if (f.arguments !== undefined) {
        if (typeof f.arguments !== 'string') stop('ARG_TYPE', field + '.function.arguments', 'Arguments must be a string that contains JSON.')
        part.arguments = String(part.arguments) + f.arguments
      }
    }
    finish = choice.finish_reason
    if (finish != null) ended = position
  }
  if (!terminated) {
    checkCut(at)
    stop('END_MISSING', undefined, 'The stream must end with data: [DONE].')
  }
  if (finish == null) stop('END_MISSING', (path ?? 'choices[0]') + '.finish_reason', 'No event carried a finish_reason.')
  at.frame = undefined
  for (let i = 0; i < parts.size; i++) if (!parts.has(i)) stop('STREAM_ORDER', 'tool_calls index', 'Call indexes must start at 0 and have no gaps.')
  const calls = [...parts.values()]
  return { calls, marker: marker(content), finish, path, events, ended }
}

function sameItem(x: Obj, y: Obj, expectedArgs = x.arguments): boolean {
  if (x.type !== y.type || x.id !== y.id) return false
  return x.type !== 'function_call' ||
    (expectedArgs === y.arguments && ['call_id', 'name', 'namespace'].every(k => x[k] === y[k]))
}
function partIndex(kind: string): 'summary_index' | 'content_index' {
  return kind.startsWith('response.reasoning_summary_') ? 'summary_index' : 'content_index'
}
function responseStream(at: At): Turn {
  const { frames } = at
  const order = (field: string, rule: string) => stop('STREAM_ORDER', field, rule)
  // All output types share one index space and one added -> done lifecycle.
  const items = new Map<number, {item: Obj, finalArgs?: string, done: boolean}>()
  const itemIds = new Set<string>()
  // Retain closed keys to prevent reopening the same part.
  const textParts = new Map<string, 'open' | 'closed'>()
  let callCount = 0, doneOnly = 0, responseId: unknown
  let final: Turn | undefined
  for (const [position, { data: raw }] of frames.entries()) {
    at.frame = position
    if (raw === '[DONE]' && final && position === frames.length - 1) continue
    if (final) order('type', 'Nothing may follow response.completed.')
    const e = parse(raw)
    const kind = text(e.type, 'type')
    if (kind === 'error' || kind === 'response.failed') stop('API_ERROR', 'type', 'The server reported an error inside the stream.')
    if (kind === 'response.incomplete') stop('INCOMPLETE', 'type', 'The response says it is incomplete.')
    if (e.response !== undefined) {
      const {id} = object(e.response, 'response')
      if (id !== undefined) {
        responseIdOf(id, 'response.id')
        if (responseId !== undefined && responseId !== id) order('response.id', 'The response ID changed within one stream.')
        responseId = id
      }
    }
    if (kind === 'response.completed') {
      const summary = object(e.response, 'response')
      final = jsonTurn(at, true, summary, true)
      const output = list(summary.output, 'response.output')
      // Some backends send complete item snapshots but an empty output list.
      // Inspect those observed items only for diagnostics, never as a pass.
      if (!output.length && doneOnly > 0 && doneOnly === items.size) {
        for (let i = 0; i < items.size; i++) {
          const part = items.get(i)
          if (!part?.done) order('response.output', 'An item was opened but never finished.')
          else final.calls.push(part.item)
        }
      } else {
        if (final.calls.length !== callCount || (items.size && output.length !== items.size))
          order('response.output', 'The final list and the streamed items differ in number.')
        for (const [i, part] of items) {
          // An index beyond the list is a value from the body. Do not print it.
          const field = i < output.length ? 'response.output[' + i + ']' : 'response.output'
          if (!part.done) order(field, 'An item was opened but never finished.')
          if (i >= output.length || !sameItem(part.item, object(output[i], field))) order(field, 'The final item differs from the one that was streamed.')
        }
      }
      final.doneOnly = doneOnly > 0
    } else if (kind === 'response.output_item.added' || kind === 'response.output_item.done') {
      const item = object(e.item, 'item')
      const i = index(e.output_index, 'output_index')
      const adding = kind.endsWith('.added')
      const type = text(item.type, 'item.type')
      if (adding) {
        if (items.has(i)) stop('INDEX_COLLISION', 'output_index', 'Another item already uses this index.')
        if (item.id != null) {
          const id = text(item.id, 'item.id')
          if (itemIds.has(id)) stop('INDEX_COLLISION', 'item.id', 'Another item already uses this ID.')
          itemIds.add(id)
        }
        if (type === 'function_call') {
          if (typeof item.id !== 'string' || !item.id.trim()) stop('MISSING_ID', 'item.id', 'A streamed call needs an item ID.')
          if (typeof item.arguments !== 'string') stop('ARG_TYPE', 'item.arguments', 'Arguments must be a string that contains JSON.')
          callCount++
        }
        items.set(i, {item, done: false})
      } else {
        const part = items.get(i)
        if (!part || part.done) return order('output_index', 'No open item has this index.')
        let expectedArgs = part.finalArgs ?? part.item.arguments
        if (type === 'function_call') {
          checkFinalCall(item, 'item')
          if (typeof item.arguments !== 'string') stop('ARG_TYPE', 'item.arguments', 'Arguments must be a string that contains JSON.')
          if (part.item.arguments === '' && item.arguments !== '') {
            // A snapshot is not a delta. Never append it to a nonempty prefix.
            expectedArgs = part.finalArgs ?? item.arguments
            doneOnly++
          } else if (part.finalArgs === undefined) order('item', part.item.type === type
            ? 'response.function_call_arguments.done is missing for this call.' : 'The finished item differs from the one that was streamed.')
        }
        if (!sameItem(part.item, item, expectedArgs)) order('item', 'The finished item differs from the one that was streamed.')
        part.item = item
        part.done = true
      }
    } else if (kind === 'response.function_call_arguments.delta' ||
               kind === 'response.function_call_arguments.done') {
      const part = items.get(index(e.output_index, 'output_index'))
      if (!part || part.item.type !== 'function_call' || part.done) return order('output_index', 'No open call has this index.')
      if (part.finalArgs !== undefined) order('type', 'The arguments of this call were already finished.')
      if (e.item_id !== part.item.id) order('item_id', 'The item ID does not match the call at this index.')
      if (kind.endsWith('.delta')) {
        part.item.arguments = String(part.item.arguments) + text(e.delta, 'delta')
      } else {
        if (typeof e.arguments !== 'string') stop('ARG_TYPE', 'arguments', 'Arguments must be a string that contains JSON.')
        if (part.item.arguments !== '' && e.arguments !== part.item.arguments) order('arguments', 'The final arguments differ from the pieces that were streamed.')
        // Clients ignore this copy of the name, so a probe does too.
        if (!at.probe && e.name !== undefined && e.name !== part.item.name) doubt(at, 'STREAM_ORDER', 'name', 'This name differs from the name of the call.')
        part.finalArgs = e.arguments
      }
    } else if (/^response\.(content_part|reasoning_summary_part)\.(added|done)$/.test(kind) ||
               /^response\.(output_text|refusal|reasoning_text|reasoning_summary_text)\.delta$/.test(kind)) {
      const slot = index(e.output_index, 'output_index'), parent = items.get(slot)
      if (!parent || parent.done) return order('output_index', 'No open item has this index.')
      if (typeof e.item_id !== 'string' || !e.item_id.trim() || parent.item.id !== e.item_id)
        order('item_id', 'The item ID does not match the item at this index.')
      const field = partIndex(kind), key = [slot, field, index(e[field], field)].join()
      if (kind.endsWith('.added')) {
        if (textParts.has(key)) order(field, 'This part was already opened.')
        textParts.set(key, 'open')
      } else {
        if (textParts.get(key) !== 'open') order(field, 'No open part has this index. ' +
          (field === 'summary_index' ? 'response.reasoning_summary_part.added' : 'response.content_part.added') + ' must come first.')
        if (kind.endsWith('.done')) textParts.set(key, 'closed')
      }
    }
  }
  if (!final) checkCut(at)
  return final ?? stop('END_MISSING', undefined, 'response.completed never arrived.')
}

function judge(at: At, responses: boolean, t: Turn) {
  const p = at.probe, reason = t.path + '.finish_reason'
  at.frame = t.ended
  if (t.finish === 'length' || t.finish === 'content_filter') stop('INCOMPLETE', reason, 'The server says the answer was cut short.')
  if (!t.calls.length && t.finish === 'tool_calls') stop('FINISH', reason, 'It says tool_calls, but there is no call.')
  at.frame = undefined
  if (!t.calls.length) {
    checkCut(at)
    stop(t.marker ? 'MARKUP_ONLY' : 'NO_CALL')
  }
  const ids = new Set<string>(), colors: string[] = []
  const namespace = responses && p?.variant
  for (const [i, call] of t.calls.entries()) {
    const id = call.call_id, at1 = 'call ' + (i + 1) + ', ', idField = at1 + (responses ? 'call_id' : 'id')
    at.frame = t.events?.[i]
    if (typeof id !== 'string' || !id.trim()) stop('MISSING_ID', idField, 'Every call needs an ID that is not empty.')
    if (ids.has(id)) stop('DUPLICATE_ID', idField, 'An earlier call already uses this ID.')
    ids.add(id)
    if (!responses && call.type !== undefined && call.type !== 'function') continue
    if (typeof call.arguments !== 'string') stop('ARG_TYPE', at1 + 'arguments', 'Arguments must be a string that contains JSON.')
    let args: Obj
    try { args = object(JSON.parse(call.arguments)) }
    catch { return stop('ARG_JSON', at1 + 'arguments', 'The complete arguments do not form a JSON object.') }
    if (!p) {
      if (typeof call.name !== 'string' || !call.name.trim()) stop('FORMAT', at1 + 'name', 'Every call needs a function name.')
      continue
    }
    // This synthetic tool allows one string-valued key only. A second member,
    // even a repeated 'color', is a mismatch. The JSON parser keeps the last.
    if (!/^\s*\{\s*"(?:[^"\\]|\\.)*"\s*:\s*"(?:[^"\\]|\\.)*"\s*\}\s*$/.test(call.arguments)) stop('UNEXPECTED')
    if (namespace && !call.namespace && call.name === 'lab.echo_color') stop('FLAT_NAME')
    if (call.name !== 'echo_color' || (call.namespace ?? '') !== (namespace ? 'lab' : '')) stop('UNEXPECTED')
    if (Object.keys(args).length !== 1 || typeof args.color !== 'string') stop('UNEXPECTED')
    else colors.push(args.color)
  }
  at.frame = t.ended
  if (!responses && t.finish !== 'tool_calls') doubt(at, 'FINISH', reason,
    'A turn with calls normally ends with tool_calls. Some servers send stop when the request names one function.')
  const untyped = responses ? -1 : t.calls.findIndex(c => !c.type)
  at.frame = t.events?.[untyped]
  if (untyped >= 0) stop('FORMAT', 'call ' + (untyped + 1) + ', type', 'Every call needs the type function in one of its events.')
  at.frame = undefined
  checkCut(at)
  if (t.doneOnly) stop('DONE_ONLY')
  if (p && JSON.stringify(colors.sort()) !== JSON.stringify(expectsPair(p) ? ['blue', 'green'] : ['blue'])) stop('UNEXPECTED')
}

// Check one decoded body. A probe adds the exact calls that its request asked for.
export function check(body: string, responses: boolean, stream: boolean, probe?: Plan): Finding {
  const at: At = { probe, frames: [] }
  try {
    if (stream) dataFrames(body, at)
    const turn = !stream ? jsonTurn(at, responses, parse(body)) : responses ? responseStream(at) : chatStream(at)
    judge(at, responses, turn)
    return at.doubt ?? { ...where(at), calls: turn.calls.length }
  } catch (error) {
    if (!(error instanceof Signal)) throw error
    const { code, field, rule, unsure } = error
    // A violation outranks a doubt, and a doubt outranks an inconclusive signal.
    if (at.doubt && (unsure || signals[code][0] === 'unknown')) return at.doubt
    return { ...where(at), code, field, rule, unsure }
  }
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
  return observe(200, check(body, p.agent === 'codex', p.stream, p).code)
}
