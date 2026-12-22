// Regressions from the T11 pre-publication reviews.
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import test from 'node:test'
import { plan } from '../src/profiles.ts'
import { example } from '../src/scenarios.ts'
import { probe } from '../src/transport.ts'
import { examine } from '../src/wire.ts'

const chat = plan('opencode', 'control-sse', 'x'), codex = plan('codex', 'control-sse', 'x')
const sse = (events: object[], end = '') => events.map(e => 'data: ' + JSON.stringify(e) + '\n\n').join('') + end
const code = (p: typeof chat, body: string) => examine(p, {status: 200, mime: 'text/event-stream', body}).code
const chunk = (delta: object, finish_reason: string | null = null) => ({choices: [{index: 0, delta, finish_reason}]})
const first = {index: 0, id: 'a', type: 'function', function: {name: 'echo_color', arguments: ''}}
const args = (extra = {}, fn = {}) => chunk({tool_calls: [{index: 0, ...extra, function: {arguments: '{"color":"blue"}', ...fn}}]})
const chatCode = (...events: object[]) => code(chat, sse([...events, chunk({}, 'tool_calls')], 'data: [DONE]\n\n'))
const start = chunk({role: 'assistant', tool_calls: [first]})

test('Chat continuations may send an empty ID or empty choices', () => {
  assert.equal(chatCode(start, args()), 'OK')
  assert.equal(chatCode(start, args({id: ''})), 'OK')
  assert.equal(chatCode(start, args({id: null})), 'OK')
  // The probe declares a strict tool. The pinned Node helper then rejects each of these.
  for (const bad of [args({type: null}), args({}, {name: null}), args({type: ''}), args({}, {name: ''}), chunk({role: ''})]) assert.equal(chatCode(start, bad), 'FORMAT')
  assert.equal(chatCode({choices: [], prompt_filter_results: []}, start, args()), 'OK')
  // A real second identity is still a collision, and an empty one is still missing.
  assert.equal(chatCode(start, args({id: 'b'})), 'INDEX_COLLISION')
  assert.equal(chatCode(start, args({}, {name: 'other'})), 'INDEX_COLLISION')
  assert.equal(chatCode(chunk({tool_calls: [{...first, id: ''}]}), args()), 'MISSING_ID')
})

test('Chat streams need a function type and an assistant role', () => {
  const {type: _type, ...untyped} = first
  assert.equal(chatCode(chunk({tool_calls: [untyped]}), args()), 'FORMAT')
  assert.equal(chatCode(chunk({tool_calls: [untyped]}), args({type: 'function'})), 'OK')
  assert.equal(chatCode(chunk({role: 'user', tool_calls: [first]}), args()), 'FORMAT')
  const json = plan('opencode', 'control-json', 'x'), packet = example(json, 'healthy')
  const data = JSON.parse(packet.body)
  for (const role of ['user', '']) {
    data.choices[0].message.role = role
    assert.equal(examine(json, {...packet, body: JSON.stringify(data)}).code, 'FORMAT')
  }
})

test('an object as the response status is an observation, not a crash', () => {
  const json = plan('codex', 'control-json', 'x')
  assert.equal(examine(json, {status: 200, mime: 'application/json', body: '{"status":{"toString":0},"output":[]}'}).code, 'FORMAT')
})

const call = {type: 'function_call', id: 'i0', call_id: 'c0', name: 'echo_color', arguments: '{"color":"blue"}', status: 'completed'}
const note = {type: 'message', id: 'm0', content: []}
function responses({index = 0, created = 'r' as unknown, done = 'r' as unknown, output = [call] as object[]} = {}) {
  return code(codex, sse([
    {type: 'response.created', response: {id: created, status: 'in_progress', output: []}},
    {type: 'response.output_item.added', output_index: index, item: {...call, arguments: '', status: 'in_progress'}},
    {type: 'response.function_call_arguments.delta', output_index: index, item_id: 'i0', delta: call.arguments},
    {type: 'response.function_call_arguments.done', output_index: index, item_id: 'i0', arguments: call.arguments},
    {type: 'response.output_item.done', output_index: index, item: call},
    {type: 'response.completed', response: {id: done, status: 'completed', output}}
  ]))
}
test('Responses streams keep one response identity and one complete item list', () => {
  assert.equal(responses(), 'OK')
  assert.equal(responses({created: 'other'}), 'STREAM_ORDER')
  assert.equal(responses({created: undefined, done: undefined}), 'OK')
  assert.equal(responses({created: 42, done: 42}), 'FORMAT')
  assert.equal(responses({done: ''}), 'FORMAT')
  assert.equal(responses({output: [call, {...note, id: 'i0'}]}), 'STREAM_ORDER')
  assert.equal(responses({output: [call, note]}), 'STREAM_ORDER')
  assert.equal(responses({index: 1, output: [note, call]}), 'STREAM_ORDER')
})

test('a reader that closes the pipe early gets no stack trace or path', async () => {
  for (const args of [['clients', '--json'], ['demo', 'healthy'], ['--help']]) {
    const child = spawn(process.execPath, ['src/cli.ts', ...args], {stdio: ['ignore', 'pipe', 'pipe']})
    child.stdout.destroy()
    let stderr = ''
    child.stderr.setEncoding('utf8').on('data', text => { stderr += text })
    const [status] = await once(child, 'close')
    assert.deepEqual([status, stderr], [0, ''], args.join(' '))
  }
})

test('--out writes into the folder it reserved, even through a linked parent', () => {
  const root = mkdtempSync(join(tmpdir(), 'tct-out-'))
  try {
    for (const dir of ['data', 'data/nested', 'work', 'work/run']) mkdirSync(join(root, dir))
    symlinkSync(join(root, 'data', 'nested'), join(root, 'work', 'link'), 'junction')
    const out = join(root, 'work') + '/link/../run'
    const run = spawnSync(process.execPath, [resolve('src/cli.ts'), 'demo', 'healthy', '--out', out], {encoding: 'utf8'})
    // Windows resolves .. before links and refuses the existing folder.
    assert.equal(run.status, process.platform === 'win32' ? 2 : 0)
    assert.deepEqual(readdirSync(join(root, 'work', 'run')), [])
    if (process.platform !== 'win32') assert(existsSync(join(root, 'data', 'run', 'bundle.json')))
  } finally { rmSync(root, {recursive: true, force: true}) }
})

test('many headers cannot hide a second Content-Type', async () => {
  const p = plan('opencode', 'control-json', 'x'), {body} = example(p, 'healthy')
  for (const [count, expected] of [[0, 'FORMAT'], [1998, 'FORMAT'], [-1, 'OK']] as const) {
    const server = createServer(socket => {
      socket.on('error', () => {}).once('data', () => socket.end('HTTP/1.1 200 OK\r\nContent-Type: application/json\r\n'
        + 'X: 1\r\n'.repeat(Math.max(count, 0)) + (count < 0 ? '' : 'Content-Type: text/plain\r\n')
        + 'Content-Length: ' + Buffer.byteLength(body) + '\r\n\r\n' + body))
    }).listen(0, '127.0.0.1')
    await once(server, 'listening')
    try { assert.equal((await probe(p, (server.address() as {port: number}).port)).code, expected, count + ' headers') }
    finally { server.close() }
  }
})

test('the evidence limit applies to the bytes read, not to the reported size',
  {skip: process.platform !== 'linux' && 'needs a /proc file that reports size 0'}, () => {
  const run = spawnSync(process.execPath, ['src/cli.ts', 'replay', '/proc/kallsyms'], {encoding: 'utf8'})
  assert.equal(run.status, 2)
  assert.match(run.stderr, /at most 8192 bytes/)
})
