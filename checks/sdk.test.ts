import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import OpenAI from 'openai'
import { Stream } from 'openai/core/streaming'
import type { ResponseStreamEvent } from 'openai/resources/responses/responses'
import { plan } from '../src/profiles.ts'
import { example } from '../src/scenarios.ts'
import { examine } from '../src/wire.ts'

test('reconstruction / Pydantic AI #9996: decoder sees two final snapshots and no deltas', async () => {
  const body = readFileSync(new URL('../tests/fixtures/t08/pydantic-9996.sse', import.meta.url), 'utf8')
  const mime = 'text/event-stream'
  const response = new Response(body, {headers:{'Content-Type':mime}})
  let deltas = 0, snapshots = 0, outputs = -1
  const indices = new Set<number>()
  try {
    for await (const e of Stream.fromSSEResponse<ResponseStreamEvent>(response, new AbortController())) {
      if (e.type === 'response.function_call_arguments.delta') deltas++
      if (e.type === 'response.function_call_arguments.done' && e.arguments.length > 0) {
        snapshots++
        indices.add(e.output_index)
      }
      if (e.type === 'response.completed') outputs = e.response.output.length
    }
  } catch {
    assert.fail('SDK could not decode the reconstructed events')
  }
  assert.deepEqual([deltas,snapshots,indices.size,outputs], [0,2,2,0])
  assert.equal(examine(plan('codex','control-sse','synthetic'), {status:200,mime,body}).code, 'DONE_ONLY')
})

test('source-reviewed / synthetic Responses request: deliberate profile differences', () => {
  const {path, payload} = plan('codex', 'variant-sse', 'synthetic')
  assert.equal(path, '/v1/responses')
  assert.deepEqual(Object.keys(payload).filter(k => k !== 'model').sort(),
    ['input', 'store', 'stream', 'tool_choice', 'tools'])
  assert.equal(typeof payload.input, 'string')
  assert.equal(payload.stream, true)
  assert.equal(payload.store, false)
  assert.equal(payload.tool_choice, 'required')
})

// The SDK decodes the events; it is not a tool dispatcher or a consistency check.
for (const [scenario, code, shape] of [
  ['healthy', 'OK', 'separate'],
  ['namespace-flat', 'FLAT_NAME', 'joined'],
  ['summary-drift', 'STREAM_ORDER', 'separate']
] as const) {
  test('client-tested / SDK SSE decoder vs local validator / ' + scenario, async () => {
    const p = plan('codex','variant-sse','synthetic')
    const packet = example(p, scenario)
    const response = new Response(packet.body, {headers:{'Content-Type':packet.mime}})
    let completed = 0, observed = 'missing'
    try {
      for await (const event of Stream.fromSSEResponse<ResponseStreamEvent>(response, new AbortController())) {
        if (event.type !== 'response.completed') continue
        completed++
        const call = event.response.output[0]
        if (call.type === 'function_call') {
          if (call.name === 'echo_color' && call.namespace === 'lab') observed = 'separate'
          if (call.name === 'lab.echo_color' && !call.namespace) observed = 'joined'
        }
      }
    } catch {
      assert.fail('SDK could not decode the synthetic events')
    }
    assert.equal(completed, 1)
    assert.equal(observed, shape)
    assert.equal(examine(p, packet).code, code)
  })
}

test('Chat continuation fields: the validator next to the Node helper for the same request', async () => {
  const p = plan('opencode', 'control-sse', 'synthetic')
  const chunk = (delta: object, finish_reason: string | null = null) =>
    ({id: 'c', object: 'chat.completion.chunk', created: 1, model: 'synthetic', choices: [{index: 0, delta, finish_reason}]})
  const read = async (extra: object, fn: object, delta: object = {}, strict = true) => {
    const events = [
      chunk({role: 'assistant', tool_calls: [{index: 0, id: 'a', type: 'function', function: {name: 'echo_color', arguments: ''}}]}),
      chunk({...delta, tool_calls: [{index: 0, ...extra, function: {arguments: '{"color":"blue"}', ...fn}}]}),
      chunk({}, 'tool_calls')
    ]
    const body = events.map(e => 'data: ' + JSON.stringify(e) + '\n\n').join('') + 'data: [DONE]\n\n'
    const client = new OpenAI({apiKey: 'synthetic', baseURL: 'http://127.0.0.1:1/v1', maxRetries: 0,
      fetch: async () => new Response(body, {headers: {'Content-Type': 'text/event-stream'}})})
    // The strict tool declaration matters: the helper checks identity only with it.
    const {stream: _stream, ...payload} = structuredClone(p.payload) as {stream: unknown, tools: {function: {strict: boolean}}[]}
    payload.tools[0].function.strict = strict
    const accepted = await client.chat.completions.stream(payload as never).finalChatCompletion()
      .then(r => r.choices[0].message.tool_calls?.length === 1, error => {
        if (error instanceof OpenAI.OpenAIError) return false
        throw error
      })
    return [examine(p, {status: 200, mime: 'text/event-stream', body}).code, accepted]
  }
  assert.deepEqual(await read({}, {}), ['OK', true])
  assert.deepEqual(await read({id: ''}, {}), ['OK', true])
  assert.deepEqual(await read({type: ''}, {}), ['FORMAT', false])
  assert.deepEqual(await read({}, {name: ''}), ['FORMAT', false])
  assert.deepEqual(await read({id: null}, {}), ['OK', true])
  assert.deepEqual(await read({type: null}, {}), ['FORMAT', false])
  assert.deepEqual(await read({}, {name: null}), ['FORMAT', false])
  // Without a strict tool the helper accepts both, so inspect answers REVIEW.
  assert.equal((await read({type: null}, {}, {}, false))[1], true)
  assert.equal((await read({}, {name: null}, {}, false))[1], true)
  // Known difference: this helper skips an empty role, which the Vercel provider rejects.
  assert.deepEqual(await read({}, {}, {role: ''}), ['FORMAT', true])
})

test('Responses text parts: the Node helper rejects the same unopened part as the validator', async () => {
  // The shape comes from a live local server; see docs/LIVE_VALIDATION.md.
  const p = plan('codex', 'control-sse', 'synthetic')
  const envelope = {id: 'r', object: 'response', created_at: 1, model: 'synthetic'}
  const call = {type: 'function_call', id: 'f', call_id: 'c', name: 'echo_color', arguments: '{"color":"blue"}', status: 'completed'}
  const read = async (kind: 'reasoning' | 'message', opened: boolean, variant = 'normal') => {
    const summary = kind === 'reasoning', text = 'x'
    const part = summary ? {type: 'summary_text', text} : {type: 'output_text', text, annotations: []}
    const item = summary ? {type: kind, id: 'i', summary: [part]} : {type: kind, id: 'i', role: 'assistant', status: 'completed', content: [part]}
    const at = {item_id: 'i', output_index: 0, [summary ? 'summary_index' : 'content_index']: 0}
    const events: Record<string,unknown>[] = [
      {type: 'response.created', response: {...envelope, status: 'in_progress', output: []}},
      {type: 'response.output_item.added', output_index: 0, item: {...item, [summary ? 'summary' : 'content']: []}},
      ...(opened ? [{type: summary ? 'response.reasoning_summary_part.added' : 'response.content_part.added', ...at, part: {...part, text: ''}}] : []),
      {type: summary ? 'response.reasoning_summary_text.delta' : 'response.output_text.delta', ...at, delta: text},
      {type: 'response.output_item.done', output_index: 0, item},
      {type: 'response.output_item.added', output_index: 1, item: {...call, arguments: '', status: 'in_progress'}},
      {type: 'response.function_call_arguments.delta', output_index: 1, item_id: 'f', delta: call.arguments},
      {type: 'response.function_call_arguments.done', output_index: 1, item_id: 'f', arguments: call.arguments},
      {type: 'response.output_item.done', output_index: 1, item: call},
      {type: 'response.completed', response: {...envelope, status: 'completed', output: [item, call]}}
    ]
    // Renumber after each edit to isolate part ordering from sequence numbers.
    if (variant === 'early') [events[1],events[2]] = [events[2],events[1]]
    if (variant === 'foreign') Object.assign(events[3], {item_id:'other'})
    if (variant === 'duplicate') events.splice(3,0,events[2])
    if (variant === 'orphan') events.splice(5,0,...events.slice(2,4).map(e => ({...e, output_index:99})))
    const body = events.map((e, sequence_number) => ({...e, sequence_number})).map(e => 'data: ' + JSON.stringify(e) + '\n\n').join('')
    const client = new OpenAI({apiKey: 'synthetic', baseURL: 'http://127.0.0.1:1/v1', maxRetries: 0,
      fetch: async () => new Response(body, {headers: {'Content-Type': 'text/event-stream'}})})
    const accepted = await client.responses.stream({model: 'synthetic', input: 'offline'}).finalResponse()
      .then(r => r.output.some(o => o.type === 'function_call'), error => {
        if (error instanceof OpenAI.OpenAIError) return false
        throw error
      })
    return [examine(p, {status: 200, mime: 'text/event-stream', body}).code, accepted]
  }
  for (const kind of ['reasoning', 'message'] as const) {
    assert.deepEqual(await read(kind, true), ['OK', true], kind)
    assert.deepEqual(await read(kind, false), ['STREAM_ORDER', false], kind)
    for (const variant of ['early','foreign','duplicate','orphan']) {
      assert.deepEqual(await read(kind,true,variant), ['STREAM_ORDER', false], kind + '/' + variant)
    }
  }
})
