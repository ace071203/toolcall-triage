import assert from 'node:assert/strict'
import test from 'node:test'
import { cases, compare, markdown } from './cases.ts'
import { runNode } from './node.ts'
import { serve } from './server.ts'

test('a locally fabricated result without a fixture request is not a client observation', async () => {
  await assert.rejects(serve(async()=>[compare('node',cases[0],'rejected')]),/request count/)
})

test('real Node finalizers consume controls; all public reconstructions are present', async () => {
  const rows = await serve(runNode)
  assert.equal(rows.length,cases.length)
  assert.equal(rows.filter(r=>r.id.startsWith('control')).length,4)
  assert.equal(rows.filter(r=>r.kind === 'reconstructed').length,7)
  for (const r of rows) {
    assert.equal(r.client,'OpenAI Node')
    assert.equal(r.version,'7.80.0')
    if (r.kind === 'control') assert.equal(r.result,'matched',r.id)
  }
  assert.equal(rows.find(r=>r.id==='litellm-35663')?.finish,'stop')
  assert.equal(rows.find(r=>r.id==='ollama-15457')?.observedCalls,1)
  assert.equal(rows.find(r=>r.id==='vllm-31437')?.result,'rejected')
  assert.equal(rows.find(r=>r.id==='pydantic-9996')?.observedCalls,0)
  assert.equal(rows.find(r=>r.id==='conflict')?.args,'final-snapshot')
  assert.doesNotMatch(markdown(rows)+JSON.stringify(rows), /echo_color|call_0|blue|green|127\.0\.0\.1/)
})

test('the comparison checks field pairing and never renders untrusted fields', () => {
  const input = cases.find(c=>c.id==='control-pair')!
  const secret = 'sk-test-marker C:\\private\\path'
  const row = compare('node', input, {calls:[['a','{"color":"green"}'],['b','{"color":"blue"}']],finish:'tool_calls'})
  assert.equal(row.ids,'preserved')
  assert.equal(row.args,'changed')
  const leak = compare('node', input, {calls:[[secret,secret]],finish:secret})
  assert.equal(leak.ids,'changed')
  assert.doesNotMatch(markdown([leak])+JSON.stringify(leak),/sk-test-marker|private|path/)
  assert.equal(compare('node',input,'unverified').result,'unverified')
  assert.equal(compare('node',input,'unsupported').result,'unsupported')
  assert.equal(compare('node',input,{calls:[['a','{"color":"blue"}'.repeat(2)],input.calls[1]],finish:'tool_calls'}).args,'duplicated')
  assert.throws(()=>compare('node',input,secret as never))
})
