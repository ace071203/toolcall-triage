import test from 'node:test'
import assert from 'node:assert/strict'
import { plan } from '../src/profiles.ts'
import { examine } from '../src/wire.ts'

// Synthetic single-call controls: vary just the point where arguments arrive.
const full = '{"color":"blue"}'
function result(deltas: string[], snapshot: string | undefined, finalArgs = full, summary = full) {
  const item = {type:'function_call', id:'item', call_id:'call', name:'echo_color'}
  const ref = {output_index:0, item_id:item.id}
  const events = [
    {type:'response.output_item.added', output_index:0, item:{...item, arguments:''}},
    ...deltas.map(delta => ({type:'response.function_call_arguments.delta', ...ref, delta})),
    ...(snapshot === undefined ? [] : [{type:'response.function_call_arguments.done', ...ref, arguments:snapshot}]),
    {type:'response.output_item.done', output_index:0, item:{...item, arguments:finalArgs}},
    {type:'response.completed', response:{status:'completed', output:[{...item, arguments:summary}]}}
  ]
  const body = events.map(e => 'data: ' + JSON.stringify(e) + '\n\n').join('')
  return examine(plan('codex','control-sse','synthetic'), {status:200, mime:'text/event-stream', body}).code
}

test('Responses: every split including empty fragments assembles exactly once', () => {
  for (let i = 0; i <= full.length; i++) {
    assert.equal(result([full.slice(0,i), '', full.slice(i)], full), 'OK')
  }
})

test('Responses: arguments seen only at completion are uncertain, not a delta conflict', () => {
  assert.equal(result([], full), 'DONE_ONLY')
  assert.equal(result([''], full), 'DONE_ONLY')
  assert.equal(result([], undefined), 'DONE_ONLY')
})

test('Responses: a terminal snapshot never repairs missing or conflicting fragments', () => {
  assert.equal(result(['{"color":'], full), 'STREAM_ORDER')
  assert.equal(result([full], undefined), 'STREAM_ORDER')
  assert.equal(result([], full, '{}'), 'STREAM_ORDER')
  assert.equal(result([], full, '', ''), 'STREAM_ORDER')
  assert.equal(result([], full, full, '{}'), 'STREAM_ORDER')
  assert.equal(result([], '', full), 'STREAM_ORDER')
  assert.equal(result([], '', '', ''), 'ARG_JSON')
  assert.equal(result([], '{', '{', '{'), 'ARG_JSON')
})
