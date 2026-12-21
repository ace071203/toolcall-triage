import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { agents, plan, slots, type Agent, type Slot } from '../src/profiles.ts'
import { example, scenarios, type Scenario } from '../src/scenarios.ts'
import { examine } from '../src/wire.ts'
import { assess, validate, format } from '../src/report.ts'
import { localPort } from '../src/transport.ts'

const expected = {
  healthy:['PASS','OK','OK'],
  'namespace-flat':['FAIL','FLAT_NAME','FLAT_NAME'],
  'namespace-rejected':['FAIL','HTTP','HTTP'],
  'summary-drift':['FAIL','OK','STREAM_ORDER'],
  'markup-only':['REVIEW','MARKUP_ONLY','MARKUP_ONLY'],
  'wrong-color':['REVIEW','UNEXPECTED','UNEXPECTED'],
  'parallel-ok':['PASS','OK','OK'],
  'reused-id':['FAIL','OK','DUPLICATE_ID'],
  'llama-reused-id':['FAIL','OK','DUPLICATE_ID'],
  'finish-stop':['FAIL','OK','FINISH'],
  'missing-id':['FAIL','OK','MISSING_ID'],
  'done-only':['REVIEW','OK','DONE_ONLY'],
  'index-conflict':['FAIL','OK','INDEX_COLLISION'],
  'bad-json':['FAIL','OK','ARG_JSON'],
  'object-args':['FAIL','ARG_TYPE','ARG_TYPE'],
  truncated:['FAIL','OK','END_MISSING']
} satisfies Record<Scenario, string[]>

function bundle(id: Scenario) {
  const agent = scenarios[id]
  const rows = slots.map(slot => {
    const p = plan(agent, slot, 'some-model')
    return examine(p, example(p,id))
  })
  return validate({schema:'tct/1',source:id,agent,rows})
}
for (const id of Object.keys(scenarios) as Scenario[]) {
  test('example / ' + id, () => {
    const b = bundle(id)
    assert.deepEqual(b.rows.map(x=>x.code), ['OK','OK', ...expected[id].slice(1)])
    assert.equal(assess(b).verdict,expected[id][0])
    assert.deepEqual(validate(JSON.parse(JSON.stringify(b))), b)
    assert.doesNotMatch(format(b, true), /some-model|<function|call_A|lab\.echo_color/)
  })
}
for (const id of ['namespace-flat','markup-only','parallel-ok'] as const) {
  test('checked-in evidence / ' + id, () => {
    const b = bundle(id)
    const read = (name: string) => readFileSync(new URL('../examples/'+id+'/'+name,import.meta.url),'utf8')
    assert.deepEqual(JSON.parse(read('bundle.json')),b)
    assert.equal(read('issue.md').replaceAll('\r\n','\n'),format(b,true))
  })
}
test('only the namespace wrapper changes in the paired Responses request', () => {
  const a = plan('codex','control-json','m').payload
  const b = plan('codex','variant-json','m').payload
  const {tools, ...rest} = b
  const wrapper = (tools as {tools:unknown[]}[])[0]
  assert.deepEqual({...rest, tools:wrapper.tools},a)
  assert.equal(b.store,false)
})
test('4 probes change exactly one factor per pair', () => {
  for (const agent of agents) {
    const ps = slots.map(slot=>plan(agent,slot,'m'))
    for(const n of [0,2]) assert.deepEqual({...ps[n].payload,stream:true},ps[n+1].payload)
    assert.notDeepEqual(ps[0].payload,ps[2].payload)
  }
})
test('llama.cpp enables parallel calls on both pairs without changing generic chat', () => {
  for (const slot of slots) {
    const base = plan('chat',slot,'synthetic')
    const p = plan('llama-cpp',slot,'synthetic')
    assert.equal(p.path, '/v1/chat/completions')
    assert.equal(Object.hasOwn(base.payload,'parallel_tool_calls'), false)
    assert.deepEqual(p.payload, {...base.payload,parallel_tool_calls:true})
    assert.equal(examine(p,example(base,'parallel-ok')).code,'OK')
    if (p.variant) {
      const single = plan('chat',p.stream ? 'control-sse' : 'control-json','synthetic')
      assert.equal(examine(p,example(single,'parallel-ok')).code,'UNEXPECTED')
    }
  }
})
function changed(agent: Agent, slot: Slot, alter: (s:string)=>string) {
  const p = plan(agent,slot,'m')
  const pkt = example(p, 'healthy')
  return examine(p,{...pkt,body:alter(pkt.body)}).code
}
test('SSE supports BOM, mixed delimiters, comment and multiple data lines', () => {
  const c = changed('chat','control-sse',s=>'\uFEFF'+s.replaceAll('\r\n','\r')
    .replace('data: {"choices"', 'event: chunk\ndata: {\ndata: "choices"'))
  assert.equal(c,'OK')
})
test('invalid SSE item IDs cannot be vindicated by a correct final response', () => {
  assert.equal(changed('codex','control-sse',s=>s.replace('"item_id":"sample"','"item_id":"other"')), 'STREAM_ORDER')
})
test('incomplete final response and unterminated data are never dispatched', () => {
  assert.equal(changed('codex','control-sse',s=>s.trimEnd()),'END_MISSING')
  assert.equal(changed('chat','control-sse',s=>s.slice(0,-2)),'END_MISSING')
})
test('reason cannot be inferred from text that looks like an action', () => {
  const result = changed('chat','control-json',()=>JSON.stringify({
    choices:[{index:0,message:{content:'Documentation <tool_call>sample</tool_call>'},finish_reason:'stop'}]
  }))
  assert.equal(result,'MARKUP_ONLY')
})
test('unusable, incomplete and mislabelled results stay distinct', () => {
  assert.equal(changed('codex','control-json',s=>s.replace('completed','incomplete')),'INCOMPLETE')
  assert.equal(changed('chat','control-json',s=>s.replace('call_0','')),'MISSING_ID')
  assert.equal(changed('chat','control-json',s=>s.replace(':"tool_calls"',':"stop"')),'FINISH')
  assert.equal(changed('chat','control-json',()=>'{'),'FORMAT')
  assert.equal(changed('codex','control-json',()=>'{"error":{"text":"private"}}'),'API_ERROR')
  assert.equal(changed('codex','control-json',()=>'{"status":"completed","output":[]}'),'NO_CALL')
})
test('no baseline means blocked, partial transport means review', () => {
  const b = bundle('healthy')
  b.rows[0] = {http:0,code:'TIMEOUT'}
  assert.equal(assess(b).verdict,'REVIEW')
  b.rows.fill({http:401,code:'HTTP'})
  assert.equal(assess(b).verdict,'BLOCKED')
})
test('replay rejects untrusted strings, extra fields, stale schema and invalid status pairs', () => {
  const b = bundle('healthy')
  for (const x of [{...b,prompt:'test'}, {...b,schema:'tct/2'}, {...b,agent:'unknown'},
     {...b,agent:'chat'}, {...b,source:'constructor'}, {...b,rows:[]}, null,
     ...[{http:200,code:'__proto__'},{http:200,code:'HTTP'}, {http:0,code:'HTTP'},
         {http:200,code:'OK',private:'test'}, {http:404,code:'OK'}]
       .map(row=>({...b, rows:[row, ...b.rows.slice(1)]}))]) assert.throws(()=>validate(x))
})
test('only the documented explicit IPv4 loopback form is accepted', () => {
  for (const bad of ['localhost','http://localhost:11434/v1','http://127.0.0.1:0/v1',
    'http://127.0.0.1:65536/v1','http://127.0.0.1:80/v1?key=q','http://127.0.0.1:8080/v1#',
    'http://user@127.0.0.1:80/v1','http://127.0.0.1:80/v1\n','http://192.0.2.1:80/v1'])
    assert.throws(()=>localPort(bad))
  assert.equal(localPort('http://127.0.0.1:11434/v1/'),11434)
})

test('a duplicate color key cannot silently turn a wrong value into a pass',()=>{
  const code = changed('chat','control-json',s=>{
    const doc = JSON.parse(s)
    doc.choices[0].message.tool_calls[0].function.arguments = '{"color":"green","color":"blue"}'
    return JSON.stringify(doc)
  })
  assert.equal(code, 'UNEXPECTED')
})
test('a literal marker in explanatory text does not override a structured call',()=>{
  const code = changed('chat','control-json',s=>s.replace('"content":null','"content":"example <tool_call>"'))
  assert.equal(code, 'OK')
})
test('a complete Responses stream allows one optional DONE boundary only',()=>{
  const done = 'data: [DONE]\n\n'
  assert.equal(changed('codex','control-sse',s=>s+done),'OK')
  assert.equal(changed('codex','control-sse',s=>s+done+done),'STREAM_ORDER')
})
test('a server error body need not contain a successful completion frame',()=>{
  assert.equal(changed('chat','control-sse',()=>'data: {"error":{"message":"ignored"}}\n\n'),'API_ERROR')
})
