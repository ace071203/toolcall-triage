import test, { type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { spawn } from 'node:child_process'
import { setTimeout as delay } from 'node:timers/promises'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { example, scenarios } from '../src/scenarios.ts'
import { plan, slots } from '../src/profiles.ts'
import { listen } from './loopback.ts'

const secret = 'SECRET_SENTINEL_8491'
const cliPath = fileURLToPath(new URL('../src/cli.ts',import.meta.url))
async function cli(...args:string[]) {
  const child = spawn(process.execPath,[cliPath, ...args],{
    env:{...process.env,OPENAI_API_KEY:secret},timeout:12_000,stdio:['ignore','pipe','pipe']
  })
  let out = '', err = ''
  child.stdout.setEncoding('utf8').on('data',s=>{out += s})
  child.stderr.setEncoding('utf8').on('data',s=>{err += s})
  const [code] = await once(child,'close')
  return {code,out,err}
}
function folder(t:TestContext) {
  const dir = mkdtempSync(join(tmpdir(),'triage-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  return dir
}
for (const [scenario,status] of [['namespace-flat',1],['parallel-ok',0],['markup-only',3],['llama-reused-id',1]] as const) {
  test('loopback, privacy, issue and offline replay / ' + scenario, async t => {
    const agent = scenarios[scenario]
    let n = 0
    const port = await listen(t,async(req,res)=>{
      const p = plan(agent, slots[n++], secret)
      assert.equal(req.method,'POST')
      assert.equal(req.url,p.path)
      assert.equal(req.headers.authorization,undefined)
      let body = ''
      for await (const chunk of req) body += chunk
      assert.deepEqual(JSON.parse(body),p.payload)
      const data = example(p,scenario)
      res.writeHead(data.status,{'Content-Type':data.mime+'; charset=utf-8','X-Private':secret})
      const text = data.body.replaceAll('sample',secret).replaceAll('call_A',secret)
        .replace('Example only:',secret+' /home/user/private C:\\\\Users\\\\sensitive')
      const bytes = Buffer.from(text)
      for (let i=0;i<bytes.length;i+=7) res.write(bytes.subarray(i,i+7))
      res.end()
    })
    const dir = join(folder(t),'새 결과')
    const run = await cli('doctor','--agent',agent,'--model',secret,'--out',dir,
      '--base-url','http://127.0.0.1:'+port+'/v1','--json')
    assert.equal(run.code,status,run.err+run.out)
    const path = join(dir,'bundle.json')
    const evidence = readFileSync(path,'utf8')
    const draft = readFileSync(join(dir,'issue.md'),'utf8')
    assert.equal(evidence,run.out)
    assert.equal(JSON.parse(evidence).source,'local')
    const replay = await cli('replay',path,'--json')
    assert.equal(replay.code,status)
    assert.equal(replay.out,evidence)
    const report = await cli('report',path)
    assert.equal(report.code,0)
    assert.equal(report.out,draft)
    assert.equal(n,4)
    assert.doesNotMatch(run.out+run.err+draft+replay.err+report.err,/SECRET_SENTINEL|sensitive|\/home\/user|127\.0\.0\.1:\d|echo_color/)
  })
}
test('ambiguous HTTP 200 headers cannot produce passing observations or leak into reports', async t => {
  let requests = 0
  const port = await listen(t, (req, res) => {
    const p = plan('codex', slots[requests++], secret)
    const packet = example(p, 'healthy')
    assert.equal(req.headers.accept, packet.mime)
    assert.equal(req.headers['accept-encoding'], 'identity')
    const privateValue = secret + '/home/PATH_SENTINEL'
    if (p.slot === 'variant-json') {
      res.writeHead(200, ['Content-Type', packet.mime, 'content-type', 'text/plain; note=' + privateValue])
    } else if (p.slot === 'variant-sse') {
      res.writeHead(200, {'Content-Type': packet.mime, 'Content-Encoding': privateValue})
    } else {
      res.writeHead(200, {'Content-Type': packet.mime + '; charset=utf-8', 'Content-Encoding': 'Identity'})
    }
    res.end(packet.body)
  })
  const dir = join(folder(t), 'headers')
  const result = await cli('doctor','--agent','codex','--model',secret,'--json','--out',dir,
    '--base-url','http://127.0.0.1:'+port+'/v1')
  const file = join(dir, 'bundle.json')
  const replay = await cli('replay',file,'--json')
  const report = await cli('report',file)
  assert.equal(requests,4)
  assert.doesNotMatch(result.out+result.err+report.out+report.err+replay.err,/SECRET_SENTINEL|PATH_SENTINEL/)
  assert.deepEqual(JSON.parse(result.out).rows, [
    {http:200,code:'OK'}, {http:200,code:'OK'},
    {http:200,code:'FORMAT'}, {http:200,code:'FORMAT'}
  ])
  assert.equal(result.code,1)
  assert.deepEqual(replay,result)
  assert.equal(report.code,0)
  assert.equal(report.out,readFileSync(join(dir,'issue.md'),'utf8'))
  assert.match(report.out,/^# Draft · FAIL/)
})

for (const agent of ['opencode','codex'] as const) {
  test('local readiness / ' + agent + ' separates both controls from variant evidence', async t => {
    let requests = 0
    const port = await listen(t, async (req,res) => {
      const group = Math.floor(requests / slots.length)
      const slot = slots[requests++ % slots.length]
      const p = plan(agent,slot,'synthetic')
      let body = ''
      for await (const chunk of req) body += chunk
      assert.equal(req.url,p.path)
      assert.deepEqual(JSON.parse(body),p.payload)
      if (p.variant) { res.writeHead(422); res.end(); return }
      // Both controls pass, then neither, then just the JSON control.
      if (group === 1 || (group === 2 && p.stream)) { res.writeHead(503); res.end(); return }
      const packet = example(p,'healthy')
      res.writeHead(packet.status, {'Content-Type':packet.mime})
      res.end(packet.body)
    })
    const run = () => cli('doctor','--agent',agent,'--model','synthetic',
      '--base-url','http://127.0.0.1:'+port+'/v1')
    const isolated = await run()
    assert.equal(isolated.code,1)
    assert.match(isolated.out,/Both variants diverged from passing controls — yes/)
    const blocked = await run()
    assert.equal(blocked.code,2)
    assert.match(blocked.out,/Both controls passed — no/)
    assert.match(blocked.out,/Both variants diverged from passing controls — no/)
    const partial = await run()
    assert.equal(partial.code,3)
    assert.match(partial.out,/^# REVIEW/)
    assert.match(partial.out,/Both variants diverged from passing controls — no/)
    assert.equal(requests,12)
  })
}
test('demo success represents example delivery, replay returns the finding',async t=>{
  const dir = join(folder(t),'notes')
  const run = await cli('demo','namespace-flat','--out',dir)
  assert.equal(run.code,0)
  assert.match(run.out,/FAIL/)
  const replay = await cli('replay',join(dir,'bundle.json'))
  assert.equal(replay.code,1)
  assert.equal(replay.out,run.out)
  const retry = await cli('demo','healthy','--out',dir)
  assert.equal(retry.code,2)
  assert.match(readFileSync(join(dir,'issue.md'),'utf8'),/FLAT_NAME/)
})
test('completion-only demo retains REVIEW across export, offline replay and report', async t => {
  const out = join(folder(t), 'snapshot')
  const run = await cli('demo','done-only','--out',out)
  assert.equal(run.code,0)
  assert.match(run.out,/^# REVIEW · codex · synthetic \/ done-only/)
  const file = join(out,'bundle.json')
  const replay = await cli('replay',file)
  assert.equal(replay.code,3)
  assert.equal(replay.out,run.out)
  const draft = await cli('report',file)
  assert.equal(draft.code,0)
  assert.equal(draft.out,readFileSync(join(out,'issue.md'),'utf8'))
  assert.match(draft.out,/DONE_ONLY/)
  assert.doesNotMatch(draft.out + readFileSync(file,'utf8'),/echo_color|call_A|lab\.|response\.output_item/)
})

test('invalid input and arguments yield only a constant error message',async t=>{
  const path = join(folder(t),secret)
  writeFileSync(path,JSON.stringify({private:secret}))
  for (const args of [['report',path],['demo',secret],['doctor','--agent','chat','--model',secret,
    '--base-url','http://localhost:8080/v1'],['replay',path,'--out',secret]]) {
    const run = await cli(...args)
    assert.equal(run.code,2)
    assert.equal(run.out,'')
    assert.match(run.err,/Cannot run/)
    assert(!run.err.includes(secret))
  }
})

type Sample = 'healthy' | 'namespace-flat' | 'namespace-rejected' | 'summary-drift' | 'blocked' | 'review'
async function comparison(t: TestContext, samples: Sample[]) {
  let requests = 0, active = 0, peak = 0
  const port = await listen(t, async (req, res) => {
    const i = requests++
    peak = Math.max(peak, ++active)
    res.once('close', () => { active-- })
    const p = plan('codex', slots[i % 4], secret)
    assert.equal(req.method, 'POST')
    assert.equal(req.url, p.path)
    let body = ''
    for await (const chunk of req) body += chunk
    assert.deepEqual(JSON.parse(body), p.payload)
    await delay(5)
    const sample = samples[Math.floor(i / 4) % samples.length]
    if (sample === 'blocked') { res.destroy(); return }
    if (sample === 'review' && p.variant) {
      res.writeHead(503)
      res.end(secret + ' /home/PATH_SENTINEL')
      return
    }
    const packet = example(p, sample === 'review' ? 'healthy' : sample)
    res.writeHead(packet.status, {'Content-Type': packet.mime})
    res.end(packet.body.replaceAll('call_A', secret + '/home/PATH_SENTINEL'))
  })
  const args = ['doctor','--agent','codex','--model',secret,'--base-url','http://127.0.0.1:'+port+'/v1']
  return {args, stats: () => ({requests, peak})}
}

test('doctor --runs 1 matches the default console, exit, evidence and draft byte for byte', async t => {
  const {args, stats} = await comparison(t, ['namespace-flat'])
  const root = folder(t)
  async function run(dir: string, ...flags: string[]) {
    const result = await cli(...args, ...flags, '--out', dir)
    assert.equal(result.code, 1)
    const evidence = readFileSync(join(dir,'bundle.json'),'utf8')
    assert.equal(JSON.parse(evidence).schema, 'tct/1')
    return {result, evidence, draft: readFileSync(join(dir,'issue.md'),'utf8')}
  }
  const baseline = await run(join(root,'default'))
  assert.deepEqual(await run(join(root,'one'), '--runs','1'), baseline)
  assert.equal((await cli(...args, '--runs=1','--json')).out, baseline.evidence)
  assert.deepEqual(stats(), {requests:12, peak:1})
})

test('reject invalid or repeated run counts before any POST and keep runs doctor-only', async t => {
  const {args, stats} = await comparison(t, ['healthy'])
  for (const flags of [['0'],['6'],['1.5'],['02'],[],['+2'],['2','--runs','1']]) {
    assert.equal((await cli(...args, '--runs', ...flags)).code, 2)
  }
  assert.equal((await cli('demo','healthy','--runs','1')).code, 2)
  assert.deepEqual(stats(), {requests:0, peak:0})
})

test('mixed series preserves both runs, counts and per-slot frequencies offline', async t => {
  const {args, stats} = await comparison(t, ['healthy','namespace-flat'])
  const dir = join(folder(t),'series')
  const result = await cli(...args,'--runs','2','--out',dir)
  assert.equal(result.code, 3)
  assert.match(result.out, /^# INTERMITTENT/)
  const file = join(dir,'bundle.json')
  const evidence = readFileSync(file,'utf8')
  const run = (codes: string[]) => ({schema:'tct/1', source:'local', agent:'codex',
    rows:codes.map(code => ({http:200,code}))})
  assert.deepEqual(JSON.parse(evidence), {schema:'tct/series-1',runs:[
    run(['OK','OK','OK','OK']), run(['OK','OK','FLAT_NAME','FLAT_NAME'])
  ]})
  assert.deepEqual(await cli('replay',file), result)
  assert.deepEqual(await cli('replay',file,'--json'), {code:3,out:evidence,err:''})
  const draft = readFileSync(join(dir,'issue.md'),'utf8')
  assert.deepEqual(await cli('report',file), {code:0,out:draft,err:''})
  assert.match(draft, /doctor --agent codex .*--runs 2/)
  for (const text of [draft,result.out]) {
    assert.match(text, /PASS 1\/2 .*FAIL 1\/2 .*REVIEW 0\/2 .*BLOCKED 0\/2/)
    assert.match(text, /control-json \| 200 \| OK \| 2\/2/)
    assert.match(text, /variant-sse \| 200 \| FLAT_NAME \| 1\/2/)
  }
  assert.doesNotMatch(evidence+draft+result.out+result.err, /SECRET_SENTINEL|PATH_SENTINEL|127\.0\.0\.1:\d|echo_color/)
  assert.deepEqual(stats(), {requests:8, peak:1})
})

for (const [samples, verdict, code] of [
  [['healthy','healthy'], 'PASS', 0],
  [['blocked','blocked'], 'BLOCKED', 2],
  [['healthy','review'], 'REVIEW', 3],
  [['namespace-flat','namespace-flat','namespace-flat'], 'REPEATABLE', 1],
  [['namespace-flat','namespace-rejected'], 'INTERMITTENT', 3],
  [['namespace-flat','summary-drift','namespace-flat','namespace-flat'], 'INTERMITTENT', 3],
  [['blocked','healthy','review','namespace-flat','blocked'], 'INTERMITTENT', 3]
] as [Sample[],string,number][]) {
  test('sequential series / ' + samples.join(', '), async t => {
    const {args, stats} = await comparison(t, samples)
    const result = await cli(...args,'--runs',String(samples.length),'--json')
    assert.equal(result.code, code)
    const series = JSON.parse(result.out)
    assert.equal(series.runs.length, samples.length)
    for (const run of series.runs) assert.equal(run.rows.length, 4)
    assert.doesNotMatch(result.out+result.err, /SECRET_SENTINEL|PATH_SENTINEL/)
    const path = join(folder(t),'series.json')
    writeFileSync(path, result.out)
    const replay = await cli('replay', path)
    assert.equal(replay.code, code)
    assert.ok(replay.out.startsWith('# ' + verdict + ' ·'))
    if (samples.length === 5) assert.match(replay.out, /PASS 1\/5 .*FAIL 1\/5 .*REVIEW 1\/5 .*BLOCKED 2\/5/)
    assert.deepEqual(stats(), {requests:4 * samples.length, peak:1})
  })
}

test('series replay distinguishes status and slot order even when all groups fail', async t => {
  const file = join(folder(t),'series.json')
  const run = (...statuses: number[]) => ({schema:'tct/1',source:'local',agent:'chat',
    rows:[200,200,...statuses].map(http => ({http,code:http === 200 ? 'OK' : 'HTTP'}))})
  for (const other of [run(422,200),run(200,400)]) {
    writeFileSync(file, JSON.stringify({schema:'tct/series-1',runs:[run(400,200),other]}))
    const result = await cli('replay',file)
    assert.equal(result.code,3)
    assert.match(result.out,/^# INTERMITTENT/)
    assert.match(result.out,/variant-json \| 400 \| HTTP \| 1\/2/)
  }
})

test('series import rejects invalid wrappers and children without reflecting private data', async t => {
  const file = join(folder(t),'PATH_SENTINEL')
  const b = {schema:'tct/1',agent:'codex',source:'local',rows:Array(4).fill({http:200,code:'OK'})}
  const series = {schema:'tct/series-1',runs:[b,b]}
  for (const input of [{...series,schema:'tct/series-2'}, {...series,summary:secret},
    ...[[],[b],Array(6).fill(b),[b,series],[b,{...b,agent:'chat'}],[b,{...b,source:'healthy'}],
      [b,{...b,private:secret}],[b,{...b,rows:[...b.rows.slice(1),{http:200,code:secret}]}]]
      .map(runs => ({...series,runs}))]) {
    writeFileSync(file, JSON.stringify(input))
    const result = await cli('replay',file,'--json')
    assert.equal(result.code,2)
    assert.equal(result.out,'')
    assert.doesNotMatch(result.err,/SECRET_SENTINEL|PATH_SENTINEL/)
  }
  writeFileSync(file, JSON.stringify(series).padEnd(8193))
  assert.equal((await cli('report',file)).code,2)
})

test('an invalid report destination costs zero HTTP requests even for five runs', async t => {
  const {args, stats} = await comparison(t, ['healthy'])
  const used = folder(t)
  const existing = join(used, 'prior-output')
  writeFileSync(existing, 'preserve me')
  for (const out of [used, existing, join(used, 'missing', 'new')]) {
    const result = await cli(...args, '--out', out, '--runs', '5')
    assert.equal(result.code, 2)
    assert.equal(result.out, '')
    assert.equal(readFileSync(existing, 'utf8'), 'preserve me')
    assert.equal(stats().requests, 0)
  }
})

test('reserve only after validation and replay an incomplete call as REVIEW', async t => {
  const out = join(folder(t), 'reserved')
  let requests = 0, reserved = false
  const port = await listen(t, (_req, res) => {
    if (!requests) reserved = existsSync(out)
    const p = plan('codex', slots[requests++], secret)
    const packet = example(p, 'healthy')
    if (p.slot === 'variant-json') {
      const data = JSON.parse(packet.body)
      data.output[0].status = 'incomplete'
      packet.body = JSON.stringify(data)
    }
    res.writeHead(200, {'Content-Type':packet.mime})
    res.end(packet.body)
  })
  const args = ['doctor','--agent','codex','--model',secret,'--out',out,
    '--base-url','http://127.0.0.1:'+port+'/v1']
  assert.equal((await cli(...args,'--runs','0')).code, 2)
  assert.equal(existsSync(out), false)
  assert.equal(requests, 0)
  const run = await cli(...args)
  assert.equal(reserved, true)
  assert.equal(run.code, 3)
  assert.match(run.out, /^# REVIEW/)
  assert.match(run.out, /variant-json \| 200 \| INCOMPLETE/)
  assert.deepEqual(await cli('replay',join(out,'bundle.json')), run)
  assert.equal(requests, 4)
})
