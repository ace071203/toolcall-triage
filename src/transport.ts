import { request, type IncomingMessage } from 'node:http'
import type { Plan } from './profiles.ts'
import { observe, type Observation } from './signals.ts'
import { examine, expectedMediaType, matchesMediaType } from './wire.ts'

// The transport never reads auth, follows redirects, resolves a host name or
// uses a HTTP proxy from the environment. Only the fixed test payload is sent.
export function localPort(url: string): number {
  const match = /^http:\/\/127\.0\.0\.1:([1-9][0-9]{0,4})\/v1\/?$/.exec(url)
  if (!match || +match[1] > 65535) throw new Error('endpoint')
  return +match[1]
}
export const maxBytes = 1_048_576

// The ordinary headers view discards duplicate Content-Type fields. Never
// choose between them or interpret compressed bytes as an identity response.
function responseType(res: IncomingMessage): string | undefined {
  const types = res.headersDistinct['content-type']
  const encodings = res.headersDistinct['content-encoding']
  if (types?.length !== 1) return
  if (encodings && (encodings.length !== 1 || encodings[0].toLowerCase() !== 'identity')) return
  return types[0]
}

export function probe(p: Plan, port: number, timeout = 15_000): Promise<Observation> {
  return new Promise((resolve, reject) => {
    const json = JSON.stringify(p.payload)
    let settled = false
    const req = request({
      hostname: '127.0.0.1', port, path: p.path, method: 'POST', agent: false,
      headers: {
        'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(json),
        Accept: expectedMediaType(p), 'Accept-Encoding': 'identity'
      }
    })
    // Node drops fields after 2000 headers, which could hide a duplicate. The
    // header byte limit still applies.
    req.maxHeadersCount = 0
    const timer = setTimeout(() => finish(observe(0, 'TIMEOUT')), timeout)
    function finish(row: Observation) {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve(row)
      req.destroy()
    }
    req.on('error', () => finish(observe(0, 'CONNECT')))
    req.on('upgrade', (_response, socket) => { socket.destroy(); finish(observe(0, 'CONNECT')) })
    req.on('response', res => {
      res.on('error', () => finish(observe(0, 'CONNECT')))
      res.on('aborted', () => finish(observe(0, 'CONNECT')))
      const status = res.statusCode ?? 0
      if (status < 100 || status > 599) return finish(observe(0, 'CONNECT'))
      if (status !== 200) return finish(observe(status, 'HTTP'))
      const mime = responseType(res)
      if (!mime || !matchesMediaType(p, mime)) return finish(observe(200, 'FORMAT'))
      const chunks: Buffer[] = []
      let bytes = 0
      res.on('data', (buf: Buffer) => {
        bytes += buf.length
        if (bytes > maxBytes) return finish(observe(0, 'SIZE'))
        chunks.push(buf)
      })
      res.on('end', () => {
        if (settled) return
        let body: string
        try { body = new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)) }
        catch { return finish(observe(200, 'FORMAT')) }
        try { finish(examine(p, {status, mime, body})) }
        catch (err) { clearTimeout(timer); settled = true; reject(err) }
      })
    })
    req.end(json)
  })
}
