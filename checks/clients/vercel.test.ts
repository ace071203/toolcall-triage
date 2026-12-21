import assert from 'node:assert/strict'
import test from 'node:test'
import { cases, compare, markdown } from './cases.ts'
import { original, runVercel } from './vercel.ts'
import { proxied, serve } from './server.ts'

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

test('equal parsed arguments are not reported as a loss because of formatting', () => {
  const text='{ "color": "blue" }', sample={...cases[0],calls:[['a',text] as [unknown,unknown]]}
  assert.equal(original(sample,{color:'blue'}),text)
  assert.equal(original(sample,{color:'green'}),'{"color":"green"}')
  assert.equal(original(sample,'{"color":"bl'),'{"color":"bl')
})

test('the lab refuses startup proxy settings before it opens a connection', async () => {
  assert.equal(proxied({},[]),false)
  assert.equal(proxied({HTTP_PROXY:'x'},[]),false)
  assert.equal(proxied({NODE_USE_ENV_PROXY:'1'},[]),true)
  assert.equal(proxied({NODE_OPTIONS:'--use-env-proxy'},[]),true)
  assert.equal(proxied({},['--use-env-proxy']),true)
  const before=process.env.NODE_USE_ENV_PROXY
  process.env.NODE_USE_ENV_PROXY='1'
  try { await assert.rejects(serve(async()=>assert.fail('ran')),/Proxy settings/) }
  finally { if(before===undefined) delete process.env.NODE_USE_ENV_PROXY; else process.env.NODE_USE_ENV_PROXY=before }
})

test('the matrix describes the bytes that were served', async () => {
  let builds=0
  const sample=cases[0], body=sample.body
  sample.body=()=>{builds++; return body()}
  try {
    await serve(async(port,fixtures)=>{
      const response=await fetch('http://127.0.0.1:'+port+'/control/v1/chat/completions',{method:'POST'})
      assert.equal(await response.text(),fixtures[0].body)
      return [compare('node',sample,{calls:sample.calls,finish:sample.finish})]
    })
  } finally { sample.body=body }
  assert.equal(builds,1)
})
