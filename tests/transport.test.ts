import assert from 'node:assert/strict'
import type { OutgoingHttpHeaders } from 'node:http'
import test from 'node:test'
import { setImmediate as nextTurn } from 'node:timers/promises'
import { plan } from '../src/profiles.ts'
import { example } from '../src/scenarios.ts'
import { maxBytes, probe } from '../src/transport.ts'
import { listen } from './loopback.ts'

const control = plan('codex', 'control-json', 'synthetic')
const json = example(control, 'healthy')

test('redirects stay on the original observation, even with invalid media headers', async t => {
  let requests = 0, forwarded = 0
  const target = await listen(t, (_req, res) => { forwarded++; res.end() })
  const port = await listen(t, (_req, res) => {
    requests++
    res.writeHead(307, {Location:'http://127.0.0.1:' + target + '/private', 'Content-Encoding':'gzip'})
    res.end('SECRET_SENTINEL /home/PATH_SENTINEL')
  })
  assert.deepEqual(await probe(control, port), {http:307, code:'HTTP'})
  assert.equal(requests, 1)
  assert.equal(forwarded, 0)
})

for (const [label, headers] of [
  ['missing media type', {}],
  ['duplicate matching types', {'Content-Type':[json.mime, json.mime]}],
  ['wrong media type', {'Content-Type':'text/event-stream'}],
  ['unsupported encoding', {'Content-Type':json.mime, 'Content-Encoding':'gzip'}],
  ['multiple encodings', {'Content-Type':json.mime, 'Content-Encoding':['identity','gzip']}]
] satisfies [string, OutgoingHttpHeaders][]) {
  test('reject otherwise valid JSON / ' + label, async t => {
    const port = await listen(t, (_req, res) => {
      res.writeHead(200, headers)
      res.end(json.body)
    })
    assert.deepEqual(await probe(control, port), {http:200, code:'FORMAT'})
  })
}

test('wrong media type is decisive even when the body never finishes', async t => {
  const port = await listen(t, (_req, res) => {
    res.writeHead(200, {'Content-Type':'text/html'})
    res.flushHeaders()
  })
  assert.deepEqual(await probe(control, port, 1000), {http:200, code:'FORMAT'})
})

test('the byte limit is inclusive and counts across chunks, not decoded characters', async t => {
  const body = Buffer.from(json.body.replace('sample', '합성'))
  const padding = Buffer.alloc(maxBytes - body.length, 0x20)
  let requests = 0
  const port = await listen(t, (_req, res) => {
    res.writeHead(200, {'Content-Type':json.mime})
    res.write(body)
    res.write(padding)
    res.end(++requests === 1 ? '' : ' ')
  })
  assert.deepEqual(await probe(control, port), {http:200, code:'OK'})
  assert.deepEqual(await probe(control, port), {http:0, code:'SIZE'})
  assert.equal(requests, 2)
})

test('split UTF-8 and CRLF are valid, malformed UTF-8 is not', async t => {
  const p = plan('chat', 'variant-sse', 'synthetic')
  const packet = example(p, 'parallel-ok')
  const bytes = Buffer.from(packet.body)
  const split = bytes.indexOf('한') + 1
  const crlf = bytes.indexOf('\r\n') + 1
  assert.ok(split > 0 && crlf > split)
  let requests = 0
  const port = await listen(t, async (_req, res) => {
    res.writeHead(200, {'Content-Type':packet.mime})
    res.write(bytes.subarray(0, split))
    await nextTurn()
    if (++requests === 2) res.write(Buffer.from([0xff]))
    res.write(bytes.subarray(split, crlf))
    await nextTurn()
    res.end(bytes.subarray(crlf))
  })
  assert.deepEqual(await probe(p, port), {http:200, code:'OK'})
  assert.deepEqual(await probe(p, port), {http:200, code:'FORMAT'})
})

test('a valid JSON prefix cannot override an incomplete HTTP body', async t => {
  const port = await listen(t, (_req, res) => {
    res.writeHead(200, {'Content-Type':json.mime, 'Content-Length':Buffer.byteLength(json.body) + 1})
    res.end(json.body)
  })
  assert.deepEqual(await probe(control, port, 2000), {http:0, code:'CONNECT'})
})

test('an aborted connection and a stalled body have distinct transport signals', async t => {
  let requests = 0
  const port = await listen(t, (_req, res) => {
    if (++requests === 1) { res.destroy(); return }
    res.writeHead(200, {'Content-Type':json.mime})
    res.write('{')
  })
  assert.deepEqual(await probe(control, port), {http:0, code:'CONNECT'})
  assert.deepEqual(await probe(control, port, 250), {http:0, code:'TIMEOUT'})
  assert.equal(requests, 2)
})
