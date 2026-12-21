// Regressions found with a real local model. See docs/LIVE_VALIDATION.md.
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import test from 'node:test'
import { agents, plan, slots } from '../src/profiles.ts'
import { example } from '../src/scenarios.ts'
import { terminal } from '../src/terminal.ts'
import { examine } from '../src/wire.ts'

test('a request never tells the model that its tool will not run', () => {
  // A real model quoted that sentence as its reason not to call the tool.
  for (const agent of agents) for (const slot of slots)
    assert.doesNotMatch(JSON.stringify(plan(agent, slot, 'x').payload), /never|not executed|do not/i)
})

test('--timeout sets the deadline of each request and changes nothing else', async () => {
  const server = createServer((req, res) => {
    let body = ''
    req.on('data', x => { body += x }).on('end', () => {
      const p = plan('opencode', JSON.parse(body).stream ? 'control-sse' : 'control-json', 'x'), packet = example(p, 'healthy')
      setTimeout(() => res.writeHead(200, {'Content-Type': packet.mime}).end(packet.body), 1300)
    })
  }).listen(0, '127.0.0.1')
  await once(server, 'listening')
  const run = async (...extra: string[]) => {
    const child = spawn(process.execPath, ['src/cli.ts', 'doctor', '--agent', 'opencode', '--model', 'x', '--json',
      '--base-url', 'http://127.0.0.1:' + (server.address() as AddressInfo).port + '/v1', ...extra])
    let out = ''
    child.stdout.setEncoding('utf8').on('data', x => { out += x })
    const [status] = await once(child, 'close')
    return [status, JSON.parse(out).rows.map((r: {code: string}) => r.code).join()]
  }
  try {
    const [short, normal, long] = await Promise.all([run('--timeout', '1'), run(), run('--timeout', '30')])
    assert.deepEqual(short, [2, 'TIMEOUT,TIMEOUT,TIMEOUT,TIMEOUT'])
    assert.deepEqual(normal, [0, 'OK,OK,OK,OK'])
    assert.deepEqual(long, normal)
  } finally { server.closeAllConnections(); server.close() }
})

test('--timeout accepts whole seconds from 1 to 600, with doctor only', () => {
  const doctor = ['doctor', '--agent', 'chat', '--base-url', 'http://127.0.0.1:1/v1', '--model', 'x']
  for (const args of [...['0', '601', '1.5', '-1', '1e2', 'SECRET', ''].map(n => [...doctor, '--timeout=' + n]),
    [...doctor, '--timeout', '2', '--timeout', '3'], ['demo', 'healthy', '--timeout', '5']]) {
    const run = spawnSync(process.execPath, ['src/cli.ts', ...args], {encoding: 'utf8'})
    assert.equal(run.status, 2, args.join(' '))
    assert.match(run.stderr, /--timeout works with doctor only and takes one whole number of seconds from 1 to 600/)
    assert.doesNotMatch(run.stderr, /SECRET/)
  }
})

test('the terminal view explains a slow first answer', () => {
  const rows = [{http: 0, code: 'TIMEOUT' as const}, ...Array(3).fill({http: 200, code: 'OK' as const})]
  const text = terminal({schema: 'tct/1', source: 'local', agent: 'chat', rows}).replace(/\s+/g, ' ')
  assert.match(text, /REVIEW/)
  assert.match(text, /still loading.*--timeout 60/)
})

test('a Responses text part must be opened before its first delta', () => {
  // Reduced from a live stream that a pinned SDK rejected. All values are invented.
  const p = plan('codex', 'control-sse', 'x'), text = 'thinking'
  const call = {type: 'function_call', id: 'f', call_id: 'c', name: 'echo_color', arguments: '{"color":"blue"}', status: 'completed'}
  const run = (kind: 'reasoning' | 'message', opened: number | null, delta = 0) => {
    const summary = kind === 'reasoning'
    const item = summary ? {type: kind, id: 'i', summary: [{type: 'summary_text', text}]}
      : {type: kind, id: 'i', role: 'assistant', content: [{type: 'output_text', text}]}
    const at = (n: number) => ({item_id: 'i', output_index: 0, [summary ? 'summary_index' : 'content_index']: n})
    const events = [
      {type: 'response.output_item.added', output_index: 0, item: {type: kind, id: 'i'}},
      ...(opened === null ? [] : [{type: summary ? 'response.reasoning_summary_part.added' : 'response.content_part.added', ...at(opened)}]),
      {type: summary ? 'response.reasoning_summary_text.delta' : 'response.output_text.delta', ...at(delta), delta: text},
      {type: 'response.output_item.done', output_index: 0, item},
      {type: 'response.output_item.added', output_index: 1, item: {...call, arguments: '', status: 'in_progress'}},
      {type: 'response.function_call_arguments.delta', output_index: 1, item_id: 'f', delta: call.arguments},
      {type: 'response.function_call_arguments.done', output_index: 1, item_id: 'f', arguments: call.arguments},
      {type: 'response.output_item.done', output_index: 1, item: call},
      {type: 'response.completed', response: {id: 'r', status: 'completed', output: [item, call]}}
    ]
    const body = events.map(e => 'data: ' + JSON.stringify(e) + '\n\n').join('')
    return examine(p, {status: 200, mime: 'text/event-stream', body}).code
  }
  for (const kind of ['reasoning', 'message'] as const) {
    assert.equal(run(kind, 0), 'OK', kind)
    assert.equal(run(kind, null), 'STREAM_ORDER', kind)
    assert.equal(run(kind, 0, 1), 'STREAM_ORDER', kind)
  }
})
