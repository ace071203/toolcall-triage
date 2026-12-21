import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { cases, clients, compare, markdown as observations } from './cases.ts'
import { attribution, classifyChange, document, markdown, type Document } from './matrix.ts'

const wire = [
  'OK','OK','OK','OK','INDEX_COLLISION','DUPLICATE_ID','FINISH','ARG_JSON',
  'MISSING_ID','ARG_TYPE','DONE_ONLY','OK','DONE_ONLY','DONE_ONLY','STREAM_ORDER'
]
const fixtures = () => cases.map(c=>({...c,body:c.body()}))
const forbidden = /echo_color|call_0|blue|green|127\.0\.0\.1|Traceback|sk-test|private-path/

function coverage(doc:Document) {
  const {rows}=doc
  assert.deepEqual(Object.keys(doc),['schema','source','rows','corpus','cases','summary','changes'])
  assert.equal(cases.length,15)
  assert.equal(rows.length,5*cases.length)
  const order=[clients.node,clients.before,clients.python,clients.after,clients.vercel]
  assert.deepEqual(rows.map(r=>[r.client,r.version,r.id]),order.flatMap(pin=>cases.map(c=>[...pin,c.id])))
  assert.deepEqual(doc.summary.map(s=>[s.client,s.version]),Object.values(clients))
  for(const s of doc.summary) {
    const group=rows.filter(r=>r.client===s.client && r.version===s.version)
    assert.equal(group.length,15)
    assert.equal(Object.values(s.counts).reduce((a,b)=>a+b,0),group.length)
    for(const [result,count] of Object.entries(s.counts))
      assert.equal(count,group.filter(r=>r.result===result).length)
  }
}

test('enveloped corpus: wire signals, attribution and digest are independent of clients', () => {
  const input=fixtures()
  const doc=document(cases.map(c=>compare('node',c,c.id==='pydantic-9996'
    ? {calls:[],finish:'completed'} : {calls:c.calls,finish:c.finish})),input)
  assert.deepEqual(doc.cases.map(c=>c.wire),wire)
  assert.deepEqual(doc.cases.map(c=>c.category),[
    'pass','pass','pass','pass','stream','protocol','protocol','protocol',
    'protocol','protocol','unknown','pass','unknown','unknown','stream'
  ])
  assert.equal(attribution(doc.cases[0],doc.rows[0]),'consistent')
  // No calls repeats the server's empty summary. Calls without arguments match nothing it sent.
  assert.deepEqual(doc.cases.filter(c=>c.emptySummary).map(c=>c.id),['pydantic-9996','item-only'])
  const bare=compare('before',cases[10],{calls:cases[10].calls.map(([id])=>[id,'']),finish:'completed'})
  assert.equal(attribution(doc.cases[10],doc.rows[10]),'server-ambiguous')
  assert.equal(attribution(doc.cases[10],bare),'client-loss')
  assert.equal(attribution(doc.cases[12],compare('node',cases[12],{calls:[],finish:'completed'})),'client-loss')
  assert.equal(attribution(doc.cases[4],doc.rows[4]),'server-malformed')
  assert.equal(attribution({category:'protocol',emptySummary:false},doc.rows[10]),'server-malformed')
  assert.equal(attribution({category:'profile',emptySummary:false},doc.rows[0]),'server-malformed')
  assert.equal(attribution({category:'stream',emptySummary:false},undefined),'not-run')
  for (const status of ['unverified','unsupported'] as const)
    assert.equal(attribution({category:'protocol',emptySummary:false},compare('node',cases[0],status)),'not-run')
  assert.match(doc.corpus,/^[a-f0-9]{64}$/)
  assert.equal(doc.corpus,document([],fixtures()).corpus)
  for (const field of ['id','protocol','body'] as const) {
    const changed=input.map(c=>({...c}))
    if(field==='protocol') changed[0].protocol='responses'
    else changed[0][field]+=' '
    assert.notEqual(doc.corpus,document([],changed).corpus)
  }
  assert.notEqual(doc.corpus,document([],input.toReversed()).corpus)
  const broken={...input[2],body:'sk-test private-path'}
  const changed=document([],[broken])
  assert.equal(changed.cases[0].wire,'FORMAT')
  assert.doesNotMatch(JSON.stringify(changed)+markdown(changed),forbidden)
  assert.doesNotMatch(markdown(doc).slice(observations(doc.rows).length),forbidden)
})

test('change classifier: regressions, improvements, warnings and missing evidence', () => {
  const matched=compare('before',cases[0],{calls:cases[0].calls,finish:cases[0].finish})
  const differs=compare('before',cases[0],{calls:[],finish:cases[0].finish})
  const unverified=compare('before',cases[0],'unverified')
  const unsupported=compare('before',cases[0],'unsupported')
  assert.equal(classifyChange(matched,differs),'regressed')
  assert.equal(classifyChange(differs,matched),'improved')
  assert.equal(classifyChange(matched,unverified),'unverified')
  assert.equal(classifyChange(unverified,matched),'unverified')
  assert.equal(classifyChange(matched,unsupported),'unverified')
  assert.equal(classifyChange(unsupported,matched),'unverified')
  assert.equal(classifyChange(matched,undefined),'unverified')
  assert.equal(classifyChange(undefined,matched),'unverified')
  assert.equal(classifyChange(unverified,unverified),'unchanged')
  assert.equal(classifyChange(matched,{...matched,handling:'warning'}),'changed')
  assert.equal(classifyChange(differs,{...differs,handling:'warning'}),'changed')
  const next={...matched,version:'2.55.0'}
  assert.equal(classifyChange(matched,next),'unchanged')
  const missing=document([matched],fixtures())
  assert.ok(missing.changes.length>0)
  assert.ok(missing.changes.every(c=>c.direction==='unverified'))
  assert.equal(missing.changes[0].after.result,'unverified')
})

test('synthetic matrix: only the paired client changes, with stable controls and rendering', () => {
  const rows=(['node','before','python','after','vercel'] as const).flatMap(key=>cases.map(c=>{
    const lost=key==='before' && c.id==='pydantic-9996' || key==='after' && c.id==='item-only'
    return compare(key,c,{calls:lost?[]:c.calls,finish:c.finish})
  }))
  const original=structuredClone(rows)
  const doc=document(rows,fixtures())
  assert.deepEqual(doc.rows,original)
  coverage(doc)
  assert.deepEqual(doc.changes.map(c=>[c.client,c.id,c.direction]),[
    ['Pydantic AI','pydantic-9996','improved'],['Pydantic AI','item-only','regressed']
  ])
  for(const c of doc.changes) assert.equal(classifyChange(c.before,c.after),c.direction)
  const table=markdown(doc)
  assert.equal(table,markdown(JSON.parse(JSON.stringify(doc))))
  assert.ok(table.startsWith(observations(rows)+'\n\n'))
  assert.ok(table.includes('| pydantic-9996 | DONE_ONLY | consistent | consistent | server-ambiguous | consistent | consistent |'))
  assert.doesNotMatch(table.slice(observations(rows).length),forbidden)
})

test('cross-client CLI: pinned consumers preserve controls and reproduce the #9996 change', () => {
  const text = execFileSync(process.execPath,['checks/clients/cli.ts','--json'],{encoding:'utf8'})
  assert.doesNotMatch(text,/echo_color|call_0|blue|green|127\.0\.0\.1|sk-test|private-path|Traceback/)
  const doc:Document = JSON.parse(text)
  const {schema,rows} = doc
  assert.equal(schema,'tct/clients-1')
  // The CLI ships a saved copy. A new measurement must agree with it.
  const {source:saved,recordedOn:_date,platform:_platform,...recorded}=JSON.parse(readFileSync('src/recorded.json','utf8'))
  const {source,...measured}=doc
  assert.deepEqual([saved,source],['recorded','measured'])
  assert.deepEqual(measured,recorded)
  coverage(doc)
  const table = execFileSync(process.execPath,['checks/clients/cli.ts'],{encoding:'utf8'})
  assert.equal(table.trimEnd(),markdown(doc))
  assert.ok(table.startsWith(observations(rows)+'\n\n'))
  assert.deepEqual(doc.cases.map(c=>c.wire),wire)
  assert.match(doc.corpus,/^[a-f0-9]{64}$/)
  const repeat:Document=JSON.parse(execFileSync(process.execPath,['checks/clients/cli.ts','--json'],{encoding:'utf8'}))
  assert.equal(doc.corpus,repeat.corpus)
  assert.equal(attribution(doc.cases[0],rows[0]),'consistent')
  const blame=(index:number,version:string)=>attribution(doc.cases[index],rows.find(r=>r.version===version && r.id===cases[index].id))
  assert.deepEqual(['7.80.0','3.26.0','2.54.0','2.55.0','7.1.17'].map(v=>blame(10,v)),
    ['server-ambiguous','server-ambiguous','client-loss','consistent','consistent'])
  assert.equal(blame(12,'2.54.0'),'client-loss')
  assert.equal(attribution(doc.cases[4],rows[4]),'server-malformed')
  assert.deepEqual(doc.changes.map(c=>[c.id,c.direction]),[
    ['pydantic-9996','improved'],['full-summary','improved'],['item-only','improved'],['conflict','changed']
  ])
  for(const change of doc.changes) {
    assert.equal(change.client,'Pydantic AI')
    assert.equal(change.from,'2.54.0')
    assert.equal(change.to,'2.55.0')
    for(const side of [change.before,change.after])
      assert.deepEqual(Object.keys(side),['observedCalls','args','ids','finish','handling','result'])
  }
  for(const c of cases.filter(c=>c.kind==='control')) {
    assert.ok(!doc.changes.some(change=>change.id===c.id))
    assert.equal(classifyChange(rows.find(r=>r.version==='2.54.0' && r.id===c.id),
      rows.find(r=>r.version==='2.55.0' && r.id===c.id)),'unchanged')
  }
  const {rows:unused,...sections}=doc
  assert.doesNotMatch(JSON.stringify(sections),forbidden)
  assert.doesNotMatch(table.slice(observations(rows).length),forbidden)
  const row=(version:string,id:string)=>rows.find(r=>r.version===version && r.id===id)!
  for (const v of ['7.80.0','3.26.0','2.54.0','2.55.0','7.1.17']) {
    for (const c of cases) {
      const r=row(v,c.id)
      assert.ok(r)
      assert.notEqual(r.handling,'not-run')
      if (c.kind==='control') assert.equal(r.result,'matched',v+': '+c.id)
    }
    assert.equal(row(v,'interleaved').result,'matched')
    assert.equal(row(v,'ollama-15457').observedCalls,v==='7.1.17'?2:1)
    assert.equal(row(v,'llama-27966').ids,v==='7.1.17'?'changed':'preserved')
    assert.equal(row(v,'litellm-35663').finish,'stop')
    assert.equal(row(v,'vllm-53269').args,'preserved')
  }
  assert.equal(row('7.1.17','vllm-53269').handling,'marked-invalid')
  for(const id of ['pydantic-9996','full-summary','item-only'])
    assert.equal(row('7.1.17',id).result,'matched')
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
  const json=spawnSync(process.execPath,['checks/clients/cli.ts','--json'],{env,encoding:'utf8'})
  assert.equal(json.status,3)
  assert.equal(json.stderr,'')
  const doc:Document=JSON.parse(json.stdout)
  coverage(doc)
  assert.equal(doc.rows.filter(r=>r.result==='unverified').length,3*cases.length)
  assert.doesNotMatch(json.stdout,forbidden)
  assert.equal(run.stdout.trimEnd(),markdown(doc))
  assert.ok(doc.changes.every(c=>c.direction==='unverified'))
  assert.equal(doc.changes.length,0)
  for(const row of doc.rows.filter(r=>r.handling==='not-run')) {
    assert.notEqual(doc.changes.find(c=>c.client===row.client && c.id===row.id)?.direction,'regressed')
  }
  const bad=spawnSync(process.execPath,['checks/clients/cli.ts',dir],{env,encoding:'utf8'})
  assert.equal(bad.status,2)
  assert.equal(bad.stdout,'')
  assert.equal(bad.stderr,'Client comparison failed. Check the flags, pinned development environments, proxy settings and loopback access.\n')
  assert.doesNotMatch(bad.stderr,/private-path|sk-test-marker/)
})
