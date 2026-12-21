import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { clientTable, formatClients, recorded } from '../src/clients.ts'

const run = (...args: string[]) => spawnSync(process.execPath, ['src/cli.ts', 'clients', ...args], {encoding: 'utf8'})

test('the recorded matrix is complete, labeled as recorded and free of raw fields', () => {
  assert.equal(recorded.source, 'recorded')
  assert.match(recorded.recordedOn, /^\d{4}-\d\d-\d\d$/)
  assert.equal(recorded.rows.length, recorded.cases.length * recorded.summary.length)
  assert(recorded.rows.every(r => r.handling !== 'not-run'))
  assert.doesNotMatch(JSON.stringify(recorded), /echo_color|call_0|blue|green|127\.0\.0\.1|[A-Z]:\\/)
  const cell = (id: string) => clientTable(true).split('\n').find(l => l.startsWith(id + ' '))!.split(/ +/).slice(1)
  assert.deepEqual(cell('pydantic-9996'), ['DONE_ONLY', '0/2', '0/2', 'args', 'kept', 'kept'])
  assert.deepEqual(cell('vllm-53269'), ['ARG_JSON', 'kept', 'kept', 'kept', 'kept', 'kept*'])
})

test('clients prints offline Markdown or JSON and rejects anything else', () => {
  const text = run(), json = run('--json')
  assert.deepEqual([text.status, json.status], [0, 0])
  assert.equal(text.stdout, formatClients())
  assert.match(text.stdout, /Nothing was run now/)
  assert.deepEqual(JSON.parse(json.stdout), recorded)
  for (const line of formatClients(true).split('\n')) assert(line.length <= 80, line)
  assert.equal(run('SECRET_SENTINEL').status, 2)
  assert.doesNotMatch(run('SECRET_SENTINEL').stderr, /SECRET_SENTINEL/)
})

test('the README shows the recorded table', () => {
  const block = /<!-- clients:start -->\n([^]*?)\n?<!-- clients:end -->/.exec(readFileSync('README.md', 'utf8').replaceAll('\r\n', '\n'))
  assert.equal(block?.[1], clientTable(false))
})
