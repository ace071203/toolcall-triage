import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { plan } from '../src/profiles.ts'
import { assess, validate } from '../src/report.ts'
import { examine } from '../src/wire.ts'

// Authored reductions, not provider captures. See docs/REAL_WORLD_CASES.md.
// Keep these independent of the in-memory CLI generator: neither is the oracle.
const cases = [
  ['ollama-15457.sse', 'control-pair.sse', 'chat', 'index-conflict', 'INDEX_COLLISION'],
  ['llama-27966.sse', 'control-pair.sse', 'llama-cpp', 'llama-reused-id', 'DUPLICATE_ID'],
  ['litellm-35663.sse', 'control.sse', 'opencode', 'finish-stop', 'FINISH'],
  ['vllm-53269.sse', 'control.sse', 'opencode', 'bad-json', 'ARG_JSON'],
  ['vllm-31437.sse', 'control.sse', 'opencode', 'missing-id', 'MISSING_ID'],
  ['llama-20198.json', 'control.json', 'opencode', 'object-args', 'ARG_TYPE'],
  ['pydantic-9996.sse', 'control-responses.sse', 'codex', 'done-only', 'DONE_ONLY']
] as const
function read(name: string) {
  return readFileSync(new URL('./fixtures/t08/' + name, import.meta.url), 'utf8').replaceAll('\r\n','\n')
}
for (const [file, control, agent, demo, expected] of cases) {
  test('public reconstruction / ' + file, () => {
    const stream = file.endsWith('.sse')
    const p = plan(agent, agent === 'codex' ? 'control-sse' : stream ? 'variant-sse' : 'variant-json', 'synthetic')
    const inspect = (name: string) => examine(p, {
      status:200, mime:stream ? 'text/event-stream' : 'application/json', body:read(name)
    })
    assert.deepEqual(inspect(control), {http:200, code:'OK'})
    assert.deepEqual(inspect(file), {http:200, code:expected})
    const out = execFileSync(process.execPath, ['src/cli.ts','demo',demo,'--json'], {encoding:'utf8'})
    const bundle = validate(JSON.parse(out))
    assert.equal(bundle.source, demo)
    assert.equal(bundle.rows[stream ? 3 : 2].code, expected)
    assert.equal(assess(bundle).verdict, expected === 'DONE_ONLY' ? 'REVIEW' : 'FAIL')
    assert.doesNotMatch(out,/echo_color|arguments|tool_calls|call_id|prompt|response\./)
  })
}

test('a claimed complete call and an explicit token limit carry different evidence', () => {
  const p = plan('opencode','variant-sse','synthetic')
  const body = read('vllm-53269.sse').replace('"finish_reason":"tool_calls"','"finish_reason":"length"')
  assert.equal(examine(p, {status:200, mime:'text/event-stream', body}).code, 'INCOMPLETE')
})

test('Chat: an opening identity is insufficient if no arguments ever follow', () => {
  const p = plan('opencode','variant-sse','synthetic')
  const body = read('control.sse').replace(/,"arguments":".*?"}}\]/, '}}]')
  assert.doesNotMatch(body, /arguments/)
  assert.equal(examine(p,{status:200,mime:'text/event-stream',body}).code, 'ARG_JSON')
})

test('parallel final snapshots do not excuse wrong IDs, omitted calls or a missing boundary', () => {
  const p = plan('codex','control-sse','synthetic')
  const body = read('pydantic-9996.sse')
  const code = (body:string) => examine(p,{status:200, mime:'text/event-stream', body}).code
  assert.equal(code(body.replaceAll('call_1','call_0')), 'DUPLICATE_ID')
  assert.equal(code(body.replace('"item_id":"i1"','"item_id":"i0"')), 'STREAM_ORDER')
  assert.equal(code(body.replace(/data: .*output_item\.done.*"output_index":1.*\n\n/,'')), 'STREAM_ORDER')
  // A missing summary is not excused when just one of two calls is snapshot-only.
  const delta = {type:'response.function_call_arguments.delta', output_index:0,
    item_id:'i0', delta:JSON.stringify({color:'blue'})}
  const start = body.indexOf('data: {"type":"response.function_call_arguments.done"')
  assert.equal(code(body.slice(0,start)+'data: '+JSON.stringify(delta)+'\n\n'+body.slice(start)), 'STREAM_ORDER')
  assert.equal(code(body.slice(0,body.indexOf('data: {"type":"response.completed"'))), 'END_MISSING')
})

test('interleaved Chat fragments may omit repeated identity fields and finish with usage', () => {
  const p = plan('chat','variant-sse','synthetic')
  const calls = (['blue','green'] as const).map(color => JSON.stringify({color}))
  for (let cut = 0; cut <= calls[0].length; cut++) {
    const fragments = [1,0,1,0].map((index, i) => {
      const first = i < 2
      const call = {index, ...(first ? {id:'id_'+index, type:'function'} : {}),
        function:{...(first ? {name:'echo_color'} : {}),
          arguments:first ? calls[index].slice(0,cut) : calls[index].slice(cut)}}
      return {choices:[{index:0,delta:{tool_calls:[call]},finish_reason:null}]}
    })
    const events = [...fragments, {choices:[{index:0,delta:{},finish_reason:'tool_calls'}]},
      {choices:[],usage:{total_tokens:1}}]
    const body = events.map(e=>'data: '+JSON.stringify(e)+'\n\n').join('')+'data: [DONE]\n\n'
    assert.equal(examine(p,{status:200,mime:'text/event-stream',body}).code, 'OK')
  }
})
