import assert from 'node:assert/strict'
import test from 'node:test'
import { cases, markdown } from './cases.ts'
import { runVercel } from './vercel.ts'
import { serve } from './server.ts'

test('the real Vercel provider keeps controls and separates invalid, rejected and changed calls', async () => {
  const rows = await serve(runVercel)
  assert.equal(rows.length,cases.length)
  const row=(id:string)=>rows.find(r=>r.id===id)!
  for (const r of rows) {
    assert.deepEqual([r.client,r.version],['Vercel AI SDK','7.1.17'])
    if (r.kind==='control') assert.deepEqual([r.result,r.handling],['matched','returned'],r.id)
  }
  // Malformed arguments are kept but flagged; they are not a clean return.
  assert.deepEqual([row('vllm-53269').args,row('vllm-53269').handling],['preserved','marked-invalid'])
  for (const id of ['vllm-31437','llama-20198']) assert.equal(row(id).result,'rejected')
  assert.equal(row('ollama-15457').result,'matched')
  assert.equal(row('llama-27966').ids,'changed')
  for (const id of ['pydantic-9996','item-only','full-summary']) assert.equal(row(id).result,'matched')
  assert.equal(row('conflict').args,'final-snapshot')
  assert.doesNotMatch(markdown(rows)+JSON.stringify(rows),/echo_color|call_0|blue|green|127\.0\.0\.1/)
})

test('an unreachable fixture server is a harness failure, not a client rejection', async () => {
  await assert.rejects(runVercel(1),/adapter failed/)
})
