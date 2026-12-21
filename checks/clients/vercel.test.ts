import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createServer, type AddressInfo } from 'node:net'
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
  let connections=0
  const proxy=createServer(socket=>{connections++; socket.destroy()}).listen(0,'127.0.0.1')
  await once(proxy,'listening')
  const url='http://127.0.0.1:'+(proxy.address() as AddressInfo).port
  const start=async(flags:string[],extra={})=>{
    const env={...process.env,HTTP_PROXY:url,http_proxy:url,NO_PROXY:'',no_proxy:'',...extra}
    const child=spawn(process.execPath,[...flags,'checks/clients/cli.ts','--json'],{env,stdio:'ignore'})
    return (await once(child,'close'))[0]
  }
  try {
    assert.equal(proxied(),false)
    // A proxy variable alone does nothing in Node. Each switch below turns it on.
    const exits=await Promise.all([start(['--use-env-proxy']),start(['--use_env_proxy']),
      start([],{NODE_USE_ENV_PROXY:'1'}),start([],{NODE_OPTIONS:'--use_env_proxy'})])
    assert.deepEqual([exits,connections],[[2,2,2,2],0])
  } finally { proxy.close() }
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
