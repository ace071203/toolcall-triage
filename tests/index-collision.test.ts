import assert from 'node:assert/strict'
import test from 'node:test'
import { plan } from '../src/profiles.ts'
import { examine } from '../src/wire.ts'

// Independent, synthetic regression case: one complete call per SSE event.
// The only changed field is the second call's index.
test('two streamed identities cannot occupy the same tool index across frames', () => {
  const request = plan('chat','variant-sse','synthetic')
  const frame = (delta: unknown, finish_reason: string | null = null) =>
    'data: ' + JSON.stringify({choices:[{index:0,delta,finish_reason}]}) + '\n\n'
  const call = (index: number, color: string) => frame({tool_calls:[{
    index, id:'synthetic_' + color, type:'function',
    function:{name:'echo_color',arguments:JSON.stringify({color})}
  }]})
  const check = (secondIndex: number) => examine(request, {
    status:200, mime:'text/event-stream',
    body:call(0,'blue') + call(secondIndex,'green') + frame({},'tool_calls') + 'data: [DONE]\n\n'
  })
  assert.deepEqual(check(1), {http:200,code:'OK'})
  assert.deepEqual(check(0), {http:200,code:'INDEX_COLLISION'})
})
