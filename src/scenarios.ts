import { expectsPair, type Agent, type Plan } from './profiles.ts'
import type { Packet } from './wire.ts'

// Authored examples, not captured traffic or claims about a current server.
export const scenarios = {
  'healthy': 'codex', 'namespace-flat': 'codex', 'namespace-rejected': 'codex',
  'summary-drift': 'codex', 'markup-only': 'opencode', 'wrong-color': 'opencode',
  'parallel-ok': 'chat', 'reused-id': 'chat', 'index-conflict': 'chat',
  'bad-json': 'chat', 'object-args': 'opencode', 'truncated': 'opencode',
  'llama-reused-id': 'llama-cpp', 'finish-stop': 'opencode',
  'missing-id': 'opencode', 'done-only': 'codex'
} as const satisfies Record<string, Agent>
export type Scenario = keyof typeof scenarios

function sse(events: unknown[], done: boolean): Packet {
  const data = events.map(e => 'data: ' + JSON.stringify(e) + '\r\n\r\n')
  return {status: 200, mime: 'text/event-stream', body: ': test 한국어\r\n\r\n' +
    data.join('') + (done ? 'data: [DONE]\r\n\r\n' : '')}
}
function json(obj: unknown): Packet {
  return {status: 200, mime: 'application/json', body: JSON.stringify(obj)}
}
export function example(p: Plan, scenario: Scenario): Packet {
  const active = p.variant ? scenario : 'healthy'
  if (active === 'namespace-rejected') return {status: 400, mime: 'application/json', body: '{}'}
  const blue = JSON.stringify({ color: 'blue' })
  if (p.agent === 'codex') {
    const flat = active === 'namespace-flat'
    const item = { type: 'function_call', id: 'sample', call_id: 'call_A',
      ...(p.variant && !flat ? {namespace: 'lab'} : {}),
      name: flat ? 'lab.echo_color' : 'echo_color', arguments: blue }
    const response = {status: 'completed', output: [item]}
    if (!p.stream) return json(response)
    const key = {output_index: 0, item_id: item.id}
    const final = active === 'done-only' ? {...response, output: []}
      : active === 'summary-drift' ? {...response, output: [{...item, call_id: 'changed'}]}
      : response
    const deltas = active === 'done-only' ? [] : [blue.slice(0, 4), blue.slice(4)]
    return sse([
      {type: 'response.output_item.added', output_index: 0, item: {...item, arguments: ''}},
      ...deltas.map(delta =>
        ({type: 'response.function_call_arguments.delta', ...key, delta})),
      {type: 'response.function_call_arguments.done', ...key, arguments: blue},
      {type: 'response.output_item.done', output_index: 0, item},
      {type: 'response.completed', response: final}
    ], false)
  }
  const leak = active === 'markup-only'
  const content = leak ? 'Example only: <function=echo_color>…</function></tool_call>' : null
  const finish_reason = leak ? 'stop' : 'tool_calls'
  const colors = expectsPair(p) ? ['blue', 'green'] : [active === 'wrong-color' ? 'green' : 'blue']
  const reuse = active === 'reused-id' || active === 'llama-reused-id'
  const calls = leak ? [] : colors.map((color, i) => ({
    type: 'function', id: reuse && p.stream ? 'same' : 'call_' + i,
    function: {name: 'echo_color', arguments: active === 'object-args' ? {color} :
      active === 'bad-json' && p.stream ? '{"color":' : JSON.stringify({color})}
  }))
  if (!p.stream) return json({choices: [{index: 0, message: {content, tool_calls: calls}, finish_reason}]})
  const chunk = (delta: unknown, reason: string | null = null) =>
    ({ choices: [{ index: 0, delta, finish_reason: reason }] })
  if (active === 'missing-id') {
    return sse([chunk({tool_calls:[{index:0,function:{arguments:blue}}]}, 'tool_calls')], true)
  }
  const split = (tail: boolean) => calls.map((c, i) => {
    const a = c.function.arguments
    const index = active === 'index-conflict' ? 0 : i
    if (tail) return {index, function: {arguments: typeof a === 'string' ? a.slice(5) : ''}}
    return {...c, index, function: { ...c.function, arguments: typeof a === 'string' ? a.slice(0, 5) : a }}
  })
  return sse([chunk({role: 'assistant', content, tool_calls: split(false)}),
    chunk({tool_calls: split(true)}), chunk({}, active === 'finish-stop' ? 'stop' : finish_reason)], active !== 'truncated')
}
