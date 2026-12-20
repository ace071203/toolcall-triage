import assert from 'node:assert/strict'
import test from 'node:test'
import { Stream } from 'openai/core/streaming'
import type { ResponseStreamEvent } from 'openai/resources/responses/responses'
import { plan } from '../src/profiles.ts'
import { example } from '../src/scenarios.ts'
import { examine } from '../src/wire.ts'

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
