import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { inspect } from '../src/inspect.ts'
import { terminalInspection } from '../src/terminal.ts'
import { maxBytes } from '../src/transport.ts'

const secret = 'SECRET_SENTINEL_INSPECT'
const sse = (events: object[], end = '') => events.map(e => 'data: ' + JSON.stringify(e) + '\n\n').join('') + end
const chunk = (delta: object, finish_reason: string | null = null) => ({choices: [{index: 0, delta, finish_reason}]})
const open = (index: number, id: string, name = 'search', args = '') =>
  chunk({tool_calls: [{index, id, type: 'function', function: {name, arguments: args}}]})
const more = (index: number, args: string, fn: object = {}, extra: object = {}) =>
  chunk({tool_calls: [{index, ...extra, function: {arguments: args, ...fn}}]})
const chat = (...events: object[]) => sse([...events, chunk({}, 'tool_calls')], 'data: [DONE]\n\n')
const nested = '{"query":"a \\"quoted\\" word","filters":{"tags":["x","y"]},"limit":5}'
const at = (body: string) => {
  const r = inspect(body)
  assert(r)
  return {verdict: r.verdict, code: r.code, event: r.event, line: r.line, field: r.field}
}

// The probe knows its own tool. A saved response can hold any tool.
test('inspect accepts any tool, nested arguments and several calls', () => {
  const body = chat(open(0, 'a'), more(0, nested.slice(0, 20)), more(0, nested.slice(20)), open(1, 'b', 'read_file', '{"path":"x"}'))
  const r = inspect(body)
  assert.deepEqual([r?.verdict, r?.code, r?.protocol, r?.stream, r?.events, r?.calls], ['PASS', 'OK', 'Chat Completions', true, 6, 2])
  const json = JSON.stringify({choices: [{index: 0, finish_reason: 'tool_calls', message: {role: 'assistant',
    tool_calls: [{id: 'a', type: 'function', function: {name: 'search', arguments: nested}}]}}]}, null, 2)
  assert.deepEqual([inspect(json)?.verdict, inspect(json)?.stream, inspect(json)?.calls], ['PASS', false, 1])
  assert.equal(inspect('\uFEFF' + body.replaceAll('\n', '\r\n'))?.verdict, 'PASS')
})

test('inspect names the event, line and field that broke', () => {
  const start = open(0, 'a')
  // Lines count from the top of the file, comments and event names included.
  const labelled = ': comment\n\n' + chat(start, more(0, '{}'), open(0, 'b')).replaceAll('data: {', 'event: x\ndata: {')
  assert.deepEqual(at(labelled), {verdict: 'FAIL', code: 'INDEX_COLLISION', event: 3, line: 10, field: 'choices[0].delta.tool_calls[0].id'})
  assert.deepEqual(at(chat(start, more(0, '{}'), open(1, 'a', 'other', '{}'))),
    {verdict: 'FAIL', code: 'DUPLICATE_ID', event: 3, line: 5, field: 'call 2, id'})
  assert.deepEqual(at(chat(start, more(0, '{"query":"cut'))),
    {verdict: 'FAIL', code: 'ARG_JSON', event: 1, line: 1, field: 'call 1, arguments'})
  assert.deepEqual(at(chat(start, more(0, 5 as never))),
    {verdict: 'FAIL', code: 'ARG_TYPE', event: 2, line: 3, field: 'choices[0].delta.tool_calls[0].function.arguments'})
  assert.deepEqual(at(sse([start]) + 'data: {broken\n\n'), {verdict: 'FAIL', code: 'FORMAT', event: 2, line: 3, field: undefined})
  assert.deepEqual(at(sse([start]) + 'data: {"choices"'), {verdict: 'FAIL', code: 'END_MISSING', event: 2, line: 3, field: undefined})
  assert.deepEqual(at(sse([start, chunk({}, 'tool_calls')])), {verdict: 'FAIL', code: 'END_MISSING', event: 2, line: 3, field: undefined})
})

test('inspect locates the unopened reasoning part that a live server sent', () => {
  const call = {type: 'function_call', id: 'f', call_id: 'c', name: 'search', arguments: nested, status: 'completed'}
  const note = {type: 'reasoning', id: 'r', summary: []}
  const events = (opened: boolean) => sse([
    {type: 'response.created', response: {id: 'x', status: 'in_progress', output: []}},
    {type: 'response.output_item.added', output_index: 0, item: note},
    ...(opened ? [{type: 'response.reasoning_summary_part.added', output_index: 0, summary_index: 0, item_id: 'r'}] : []),
    {type: 'response.reasoning_summary_text.delta', output_index: 0, summary_index: 0, item_id: 'r', delta: secret},
    {type: 'response.output_item.done', output_index: 0, item: note},
    {type: 'response.output_item.added', output_index: 1, item: {...call, arguments: '', status: 'in_progress'}},
    {type: 'response.function_call_arguments.delta', output_index: 1, item_id: 'f', delta: nested},
    {type: 'response.function_call_arguments.done', output_index: 1, item_id: 'f', arguments: nested},
    {type: 'response.output_item.done', output_index: 1, item: call},
    {type: 'response.completed', response: {id: 'x', status: 'completed', output: [note, call]}}
  ])
  assert.equal(inspect(events(true))?.verdict, 'PASS')
  assert.deepEqual(at(events(false)), {verdict: 'FAIL', code: 'STREAM_ORDER', event: 3, line: 5, field: 'summary_index'})
  // The README shows the real recording. Everything below the position must match.
  const shown = terminalInspection(inspect(events(false))!).split('\n').slice(5).join('\n')
  assert.match(shown, /^Field +summary_index\nRule/)
  assert(readFileSync('README.md', 'utf8').replaceAll('\r\n', '\n').includes(shown))
})

test('inspect does not call it a failure when the unseen request decides', () => {
  const start = open(0, 'a')
  // The pinned Node helper rejects these only for a strict tool.
  for (const body of [chat(start, more(0, '{}', {name: null})), chat(start, more(0, '{}', {}, {type: null}))])
    assert.deepEqual([at(body).verdict, at(body).code, at(body).event], ['REVIEW', 'FORMAT', 2])
  // Some servers send stop when the request names one function.
  assert.deepEqual([at(sse([open(0, 'a', 'search', '{}'), chunk({}, 'stop')], 'data: [DONE]\n\n')).verdict], ['REVIEW'])
  // Valid API features outside this check are not server defects.
  const both = (i: number) => ({...chunk({}, 'stop').choices[0], index: i})
  assert.equal(at(sse([{choices: [both(0), both(1)]}], 'data: [DONE]\n\n')).verdict, 'REVIEW')
  assert.equal(at(sse([{choices: [both(0), both(0)]}], 'data: [DONE]\n\n')).verdict, 'FAIL')
  assert.equal(at(chat(chunk({tool_calls: [{index: 0, id: 'a', type: 'custom', custom: {name: 'x', input: ''}}]}))).verdict, 'REVIEW')
  assert.deepEqual([at(sse([chunk({content: 'hi'}), chunk({}, 'stop')], 'data: [DONE]\n\n')).code], ['NO_CALL'])
  assert.deepEqual([at('{"error":{"message":"' + secret + '"}}').verdict, at('{"error":{}}').code], ['REVIEW', 'API_ERROR'])
})

test('a doubt never hides a definite failure later in the file', () => {
  const doubtful = more(0, '{}', {name: null})
  assert.deepEqual(at(chat(open(0, 'a'), doubtful, open(0, 'b'))),
    {verdict: 'FAIL', code: 'INDEX_COLLISION', event: 3, line: 5, field: 'choices[0].delta.tool_calls[0].id'})
  assert.equal(at(chat(open(0, 'a'), doubtful, open(1, 'a', 'x', '{}'))).code, 'DUPLICATE_ID')
})

// Found by the independent review of 0.2.0.
const fc = {type: 'function_call', id: 'i', call_id: 'c', name: 'search', arguments: '{}'}
const completed = (output: object[], extra: object = {}) => ({type: 'response.completed', response: {status: 'completed', output, ...extra}})

test('a position from the file is never printed as if it were our own', () => {
  const body = sse([{type: 'response.output_item.added', output_index: 4111111111, item: {type: 'reasoning'}}, completed([{type: 'reasoning'}])])
  assert.deepEqual(at(body), {verdict: 'FAIL', code: 'STREAM_ORDER', event: 2, line: 3, field: 'response.output'})
  assert.doesNotMatch(JSON.stringify(inspect(body)), /4111111111/)
  const inRange = sse([{type: 'response.output_item.added', output_index: 0, item: {type: 'reasoning'}}, completed([{type: 'reasoning'}])])
  assert.equal(at(inRange).field, 'response.output[0]')
})

test('an event split over several data lines is read as one event', () => {
  const split = (body: string) => body.replaceAll('data: {', 'data: {\ndata: ')
  const whole = readFileSync('tests/fixtures/t08/control-responses.sse', 'utf8')
  assert.deepEqual([inspect(split(whole))?.verdict, inspect(split(whole))?.protocol], ['PASS', 'Responses'])
  assert.equal(inspect(split(chat(open(0, 'a'), more(0, '{}'))))?.verdict, 'PASS')
  assert.equal(at('data: {"type":\ndata: "response.incomplete"}\n\n').code, 'INCOMPLETE')
})

test('legal features outside this check are REVIEW, not a server failure', () => {
  const second = {choices: [{index: 1, delta: {}, finish_reason: null}]}
  const several = at(chat(open(0, 'a', 'x', '{}'), second))
  assert.deepEqual([several.verdict, several.event], ['REVIEW', 2])
  for (const status of ['queued', 'in_progress', 'cancelled'])
    assert.equal(at(JSON.stringify({id: 'r', object: 'response', background: true, status, output: []})).verdict, 'REVIEW', status)
  assert.equal(at(JSON.stringify({object: 'response', status: 'odd', output: []})).verdict, 'FAIL')
  assert.equal(at(sse([completed([], {status: 'queued'})])).verdict, 'FAIL')
  const custom = {type: 'custom_tool_call', id: 'x', call_id: 'c', name: 'shell', input: 'x'}
  assert.deepEqual([at(JSON.stringify({object: 'response', status: 'completed', output: [fc, custom]})).verdict], ['REVIEW'])
})

test('contradictions inside a Responses body do not pass', () => {
  const stream = (name: string) => sse([
    {type: 'response.output_item.added', output_index: 0, item: {...fc, arguments: ''}},
    {type: 'response.function_call_arguments.delta', output_index: 0, item_id: 'i', delta: '{}'},
    {type: 'response.function_call_arguments.done', output_index: 0, item_id: 'i', name, arguments: '{}'},
    {type: 'response.output_item.done', output_index: 0, item: fc}, completed([fc])])
  assert.equal(at(stream('search')).verdict, 'PASS')
  assert.deepEqual([at(stream('other')).verdict, at(stream('other')).event, at(stream('other')).field], ['REVIEW', 3, 'name'])
  assert.deepEqual([at(JSON.stringify({id: 7, status: 'completed', output: [fc]})).code, at(JSON.stringify({id: 7, status: 'completed', output: [fc]})).field], ['FORMAT', 'id'])
  const changed = inspect(sse([{type: 'response.output_item.added', output_index: 0, item: {type: 'message', id: 'i'}},
    {type: 'response.output_item.done', output_index: 0, item: fc}]))
  assert.deepEqual([changed?.code, changed?.rule], ['STREAM_ORDER', 'The finished item differs from the one that was streamed.'])
})

test('uncertainty never hides a violation, and a violation is located', () => {
  const custom = chunk({tool_calls: [{index: 0, id: 'a', type: 'custom', custom: {name: 'x', input: ''}}]})
  assert.deepEqual([at(chat(custom)).verdict, at(chat(custom)).field], ['REVIEW', 'choices[0].delta.tool_calls[0].type'])
  assert.deepEqual([at(sse([custom, {choices: 0}], 'data: [DONE]\n\n')).verdict, at(sse([custom, {choices: 0}], 'data: [DONE]\n\n')).event], ['FAIL', 2])
  assert.equal(at(sse([custom])).code, 'END_MISSING')
  assert.equal(at(chat(custom, open(1, 'b', 'x', '{"cut'))).code, 'ARG_JSON')
  assert.equal(at(JSON.stringify({id: 0, background: true, status: 'queued', output: []})).verdict, 'FAIL')
  // Every call type except function_call is outside this check, with or without a function call.
  for (const type of ['custom_tool_call', 'web_search_call']) for (const output of [[{type}], [fc, {type}]]) {
    const r = at(JSON.stringify({status: 'completed', output}))
    assert.deepEqual([r.verdict, r.code, r.field], ['REVIEW', 'FORMAT', 'output'], type)
  }
  // Events before a cut are checked first.
  const cut = (event: object) => sse([{choices: []}, event]) + 'data:'
  assert.deepEqual([at(cut({error: {}})).code, at(cut({error: {}})).event], ['API_ERROR', 2])
  assert.deepEqual([at(cut({choices: 0})).code, at(cut({choices: 0})).event], ['FORMAT', 2])
  assert.deepEqual([at(cut({choices: []})).code, at(cut({choices: []})).event], ['END_MISSING', 3])
  const {type: _type, ...untyped} = {index: 0, id: 'a', type: 'function', function: {name: 'f', arguments: '{}'}}
  assert.deepEqual(at(chat(chunk({}), chunk({tool_calls: [untyped]}))), {verdict: 'FAIL', code: 'FORMAT', event: 2, line: 3, field: 'call 1, type'})
  assert.deepEqual(at(chat(chunk({}))), {verdict: 'FAIL', code: 'FINISH', event: 2, line: 3, field: 'choices[0].finish_reason'})
})

test('other choices, other call types and a cut never hide a violation', () => {
  const choice = (index: number, role?: string) => ({index, message: {role}, finish_reason: 'stop'})
  for (const choices of [[choice(1), choice(0, 'user')], [choice(0), choice(1, 'user')]])
    assert.deepEqual([at(JSON.stringify({choices})).verdict, at(JSON.stringify({choices})).field], ['FAIL', 'choices[1].message.role'])
  const moved = {choices: [{...choice(1)}, {...choice(0), finish_reason: 'tool_calls'}]}
  assert.deepEqual([at(JSON.stringify(moved)).code, at(JSON.stringify(moved)).field], ['FINISH', 'choices[1].finish_reason'])

  const unended = sse([{choices: [{index: 1, delta: {}, finish_reason: 'stop'}, {index: 0, delta: {}, finish_reason: null}]}], 'data: [DONE]\n\n')
  assert.deepEqual([at(unended).code, at(unended).field], ['END_MISSING', 'choices[1].finish_reason'])

  const custom = (id: string) => ({index: 0, id, type: 'custom', custom: {name: 'x', input: ''}})
  const field = 'choices[0].delta.tool_calls[0].'
  const reused = at(chat(chunk({tool_calls: [custom('a')]}), chunk({tool_calls: [{index: 0, id: 'b'}]})))
  assert.deepEqual(reused, {verdict: 'FAIL', code: 'INDEX_COLLISION', event: 2, line: 3, field: field + 'id'})
  const retyped = at(chat(open(0, 'a', 'x', '{}'), chunk({tool_calls: [custom('a')]})))
  assert.deepEqual([retyped.code, retyped.event, retyped.field], ['INDEX_COLLISION', 2, field + 'type'])
  assert.equal(at(chat(open(1, 'a', 'x', '{}'), chunk({tool_calls: [custom('a')]}))).code, 'DUPLICATE_ID')

  const cut = (body: string) => at(body + 'data:')
  assert.deepEqual([cut(chat(chunk({}))).code, cut(chat(chunk({}))).event], ['FINISH', 2])
  const turn = (args: string) => sse([{type: 'response.output_item.added', output_index: 0, item: {...fc, arguments: args}},
    {type: 'response.function_call_arguments.done', output_index: 0, item_id: 'i', arguments: args},
    {type: 'response.output_item.done', output_index: 0, item: {...fc, arguments: args}}, completed([{...fc, arguments: args}])])
  assert.deepEqual([at(turn('{}')).verdict, cut(turn('{')).code], ['PASS', 'ARG_JSON'])
  for (const whole of [chat(open(0, 'a', 'x', '{}')), turn('{}'), sse([completed([])])]) assert.equal(cut(whole).code, 'END_MISSING')

  const search = {type: 'web_search_call'}
  assert.deepEqual(at(sse([completed([search])])), {verdict: 'REVIEW', code: 'FORMAT', event: 1, line: 1, field: 'output'})
  assert.equal(at(JSON.stringify({status: 'completed', output: [search, {...fc, status: 'incomplete'}]})).code, 'FORMAT')
})

test('odd JSON values cannot stop or mislead the check', () => {
  for (const status of [{toString: 0}, ['queued'], null])
    assert.deepEqual([at(JSON.stringify({status, output: []})).verdict, at(JSON.stringify({status, output: []})).field], ['FAIL', 'status'])
  const message = (text: string) => JSON.stringify({status: 'completed', output: [fc, {type: 'message', content: [{text}, 0]}]})
  for (const text of ['', '<function=']) assert.deepEqual([at(message(text)).code, at(message(text)).field], ['FORMAT', 'output[1].content'])
})

test('inspect refuses input it cannot recognize', () => {
  for (const body of ['', 'plain text', '{"schema":"tct/1"}', '[]', '{"object":"list","output":[]}', sse([{type: 'message_start'}])]) assert.equal(inspect(body), undefined, body)
})

test('the inspect command reports a location, never a value from the file', t => {
  const dir = mkdtempSync(join(tmpdir(), secret))
  t.after(() => rmSync(dir, {recursive: true, force: true}))
  const run = (body: string | Buffer, ...extra: string[]) => {
    const file = join(dir, secret + '.sse')
    writeFileSync(file, body)
    const r = spawnSync(process.execPath, ['src/cli.ts', 'inspect', file, ...extra], {encoding: 'utf8'})
    assert(!(r.stdout + r.stderr).includes(secret))
    return r
  }
  const named = open(0, secret, secret)
  const bad = run(chat(named, more(0, '{"' + secret + '":1}'), open(0, secret + '2')))
  assert.equal(bad.status, 1)
  assert.match(bad.stdout, /^FAIL {2}INDEX_COLLISION · Chat Completions stream · 5 events\n/)
  assert.match(bad.stdout, /\nWhere +Event 3, line 5\nField +choices\[0\]\.delta\.tool_calls\[0\]\.id\nRule +\S/)
  const good = run(chat(named, more(0, '{"' + secret + '":1}')))
  assert.equal(good.status, 0)
  assert.match(good.stdout, /^PASS {2}Chat Completions stream · 4 events · 1 call\n/)
  assert.equal(run(chat(named, more(0, '{}', {name: null}))).status, 3)

  const refused: [string | Buffer, RegExp, ...string[]][] = [
    [secret, /neither/],
    [Buffer.from('\uFEFF' + chat(named), 'utf16le'), /not UTF-8.*curl -o/],
    [Buffer.from(chat(named), 'utf16le'), /not UTF-8/],
    [Buffer.alloc(maxBytes + 1, 32), /1 MiB/],
    [chat(named), /inspect prints text only/, '--json'],
    [chat(named), /--out works with/, '--out', join(dir, 'x')]
  ]
  for (const [body, message, ...extra] of refused) {
    const r = run(body, ...extra)
    assert.deepEqual([r.status, r.stdout], [2, ''], String(message))
    assert.match(r.stderr, message)
  }
  assert.equal(run(':\0\ndata: {"error":{}}\n\n').status, 3)
  assert.equal(run(':\0a\0\ndata: {"error":{}}\n\n').status, 3)
  assert.equal(run(Buffer.concat([Buffer.from(chat(open(0, 'a', 'search', '{}'))), Buffer.alloc(maxBytes, 32)]).subarray(0, maxBytes)).status, 1)
})
