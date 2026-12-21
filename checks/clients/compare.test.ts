import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, rmdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { cases, markdown, type Row } from './cases.ts'

test('cross-client CLI: pinned consumers preserve controls and reproduce the #9996 change', () => {
  const text = execFileSync(process.execPath,['checks/clients/cli.ts','--json'],{encoding:'utf8'})
  assert.doesNotMatch(text,/echo_color|call_0|blue|green|127\.0\.0\.1|sk-test|private-path|Traceback/)
  const {schema,rows}:{schema:string,rows:Row[]} = JSON.parse(text)
  assert.equal(schema,'tct/clients-1')
  assert.equal(rows.length,4*cases.length)
  const table = execFileSync(process.execPath,['checks/clients/cli.ts'],{encoding:'utf8'})
  assert.equal(table.trimEnd(),markdown(rows))
  const row=(version:string,id:string)=>rows.find(r=>r.version===version && r.id===id)!
  for (const v of ['7.80.0','3.26.0','2.54.0','2.55.0']) {
    for (const c of cases) {
      const r=row(v,c.id)
      assert.ok(r)
      assert.notEqual(r.handling,'not-run')
      if (c.kind==='control') assert.equal(r.result,'matched',v+': '+c.id)
    }
    assert.equal(row(v,'interleaved').result,'matched')
    assert.equal(row(v,'ollama-15457').observedCalls,1)
    assert.equal(row(v,'llama-27966').ids,'preserved')
    assert.equal(row(v,'litellm-35663').finish,'stop')
    assert.equal(row(v,'vllm-53269').args,'preserved')
  }
  for (const v of ['7.80.0','3.26.0']) {
    assert.equal(row(v,'pydantic-9996').observedCalls,0)
    assert.equal(row(v,'full-summary').result,'matched')
    assert.equal(row(v,'conflict').args,'final-snapshot')
    assert.equal(row(v,'llama-20198').args,'preserved')
  }
  assert.equal(row('3.26.0','vllm-31437').ids,'absent')
  assert.equal(row('7.80.0','vllm-31437').result,'rejected')
  for (const v of ['2.54.0','2.55.0']) {
    assert.equal(row(v,'llama-20198').result,'rejected')
    assert.equal(row(v,'vllm-31437').observedCalls,0)
  }
  for(const id of ['pydantic-9996','item-only']) {
    assert.equal(row('2.54.0',id).args,'lost')
    assert.equal(row('2.55.0',id).args,'preserved')
    for(const v of ['2.54.0','2.55.0']) {
      assert.equal(row(v,id).observedCalls,2)
      assert.equal(row(v,id).ids,'preserved')
    }
  }
  assert.equal(row('2.55.0','conflict').args,'preserved')
  assert.equal(row('2.55.0','conflict').handling,'warning')
  assert.equal(row('2.54.0','conflict').handling,'returned')
  assert.equal(row('2.54.0','full-summary').args,'lost')
  assert.equal(row('2.55.0','full-summary').args,'preserved')
})

test('absent environments are unverified, not rejection, with no path or credential echo', t => {
  const dir=mkdtempSync(join(tmpdir(),'private-path-'))
  t.after(()=>rmdirSync(dir))
  const env={...process.env,TCT_CLIENT_ENVS:dir,OPENAI_API_KEY:'sk-test-marker',OPENAI_BASE_URL:'invalid'}
  const run=spawnSync(process.execPath,['checks/clients/cli.ts'],{env,encoding:'utf8'})
  assert.equal(run.status,3)
  assert.equal(run.stderr,'')
  assert.equal(run.stdout.match(/not-run \| unverified/g)?.length,3*cases.length)
  assert.doesNotMatch(run.stdout,/sk-test-marker|private-path|echo_color|call_0|Traceback/)
  const bad=spawnSync(process.execPath,['checks/clients/cli.ts',dir],{env,encoding:'utf8'})
  assert.equal(bad.status,2)
  assert.equal(bad.stdout,'')
  assert.doesNotMatch(bad.stderr,/private-path|sk-test-marker/)
})
