import test from 'node:test'
import assert from 'node:assert/strict'
import { plan, type Agent, type Slot } from '../src/profiles.ts'
import { example } from '../src/scenarios.ts'
import { examine } from '../src/wire.ts'

function check(agent: Agent, slot: Slot, fn: (body:string) => string) {
  const p = plan(agent,slot,'demo')
  const packet = example(p,'healthy')
  return examine(p,{...packet, body:fn(packet.body)}).code
}
const frame = (value: unknown) => 'data: '+JSON.stringify(value)+'\n\n'
const messageItem = {type:'message',id:'message_1',role:'assistant',content:[]}
const message = (output_index:number, id = messageItem.id) =>
  frame({type:'response.output_item.added', output_index, item:{...messageItem,id}})
const messageDone = frame({type:'response.output_item.done',output_index:0,item:messageItem})
function withMessage(body: string, summary = messageItem) {
  return message(0) + messageDone + body.replaceAll('"output_index":0','"output_index":1')
    .replace('"output":[','"output":[' + JSON.stringify(summary) + ',')
}
test('Responses SSE rejects a reused output index even across different item types', () => {
  assert.equal(check('codex','control-sse',s=>message(0)+s),'INDEX_COLLISION')
})
test('Responses SSE rejects an item whose type changes before its matching done', () => {
  const done = {type:'response.output_item.done',output_index:0,item:{type:'message',id:'sample',content:[]}}
  assert.equal(check('codex','control-sse',s=>s.replace('data: {"type":"response.output_item.done"',frame(done)+'data: {"type":"response.output_item.done"')),'STREAM_ORDER')
})
test('an incomplete call cannot satisfy a completed JSON response', () => {
  assert.equal(check('codex','control-json',s=>{
    const obj=JSON.parse(s)
    obj.output[0].status='incomplete'
    return JSON.stringify(obj)
  }),'INCOMPLETE')
})
test('an incomplete output item cannot be hidden by a later complete summary', () => {
  assert.equal(check('codex','control-sse',s=>s
    .replace('"response.output_item.done","output_index":0,"item":{',
      '"response.output_item.done","output_index":0,"item":{"status":"incomplete",')),'INCOMPLETE')
})
test('a tool_calls finish with zero calls contradicts the Chat contract', () => {
  assert.equal(check('chat','control-json',()=>JSON.stringify({choices:[
    {index:0,message:{role:'assistant',content:null},finish_reason:'tool_calls'}
  ]})),'FINISH')
})
test('a tool_calls finish with zero calls also fails under streaming', () => {
  const body = frame({choices:[{index:0,delta:{},finish_reason:'tool_calls'}]})+'data: [DONE]\n\n'
  assert.equal(check('chat','control-sse',()=>body),'FINISH')
})
test('Chat preserves an explicit error after a partial stream without DONE', () => {
  const body = frame({choices:[{index:0,delta:{role:'assistant'},finish_reason:null}]}) +
    frame({error:{message:'hidden'}})
  assert.equal(check('chat','control-sse',()=>body),'API_ERROR')
})
test('a final comment without a newline is immaterial after a completed stream', () => {
  for(const agent of ['chat','codex'] as const)
    assert.equal(check(agent,'control-sse',s=>s+': keep-alive'),'OK')
})
test('a partial data frame at EOF still fails after a valid boundary', () => {
  assert.equal(check('chat','control-sse',s=>s+'data: {"error":'),'END_MISSING')
})
test('a non-call item with its own index can coexist with a tool item', () => {
  assert.equal(check('codex','control-sse',withMessage),'OK')
})
test('a transient in-progress state is allowed before call completion', () => {
  assert.equal(check('codex','control-sse',s=>s.replace('"item":{','"item":{"status":"in_progress",')),'OK')
})
test('a completed event with an unfinished final call still requires review', () => {
  assert.equal(check('codex','control-sse',s=>s.replace('"output":[{','"output":[{"status":"in_progress",')),'INCOMPLETE')
})
test('normal text with a stop reason and no tools remains ambiguous', () => {
  assert.equal(check('chat','control-json',()=>JSON.stringify({choices:[
    {index:0,message:{role:'assistant',content:'No tool'},finish_reason:'stop'}
  ]})),'NO_CALL')
})

test('a message done event cannot precede the first added item at its index', () => {
  assert.equal(check('codex','control-sse',s=>messageDone+s),'STREAM_ORDER')
})
test('a message and function cannot share an item ID across indices', () => {
  assert.equal(check('codex','control-sse',s=>message(1,'sample')+s),'INDEX_COLLISION')
})
test('the final summary must retain the ID of an observed non-call item', () => {
  const changed = {...messageItem, id:'changed'}
  assert.equal(check('codex','control-sse',s=>withMessage(s,changed)),'STREAM_ORDER')
})
test('a final summary cannot silently drop an added message', () => {
  assert.equal(check('codex','control-sse',s=>message(1)+s),'STREAM_ORDER')
})
test('an unknown explicit final status is not the same as an omitted status', () => {
  assert.equal(check('codex','control-json',s=>s.replace('"output":[{','"output":[{"status":"unknown",')),'FORMAT')
})
