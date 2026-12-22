import { signals } from './signals.ts'
import { check, splitFrames, type Finding } from './wire.ts'

export type Inspection = Finding & { verdict: 'PASS' | 'FAIL' | 'REVIEW', protocol?: string, stream: boolean }

// Which API wrote this body? Undefined means neither of the two, or no body at all.
function detect(docs: string[]): { responses?: boolean } | undefined {
  let foreign = false
  for (const doc of docs) {
    let d: Record<string, unknown>
    try { d = JSON.parse(doc) } catch { continue }
    if (d === null || typeof d !== 'object' || Array.isArray(d)) { foreign = true; continue }
    if (d.object === 'response' || (d.object === undefined && Array.isArray(d.output)) ||
        (typeof d.type === 'string' && /^(response\.|error$)/.test(d.type))) return { responses: true }
    if ('choices' in d) return { responses: false }
    if (!d.error) foreign = true
  }
  return foreign ? undefined : {}
}

export function inspect(body: string): Inspection | undefined {
  const text = body.replace(/^\uFEFF/, ''), stream = !/^\s*[{[]/.test(text)
  let docs = [text]
  if (stream) {
    if (!/^data:/m.test(text)) return
    const { frames, open } = splitFrames(text)
    docs = [...frames, ...open ? [open] : []].map(f => f.data)
  }
  const found = detect(docs)
  if (!found) return
  const { responses } = found
  const finding = check(text, responses === true, stream)
  return {
    ...finding, stream,
    protocol: responses === undefined ? undefined : responses ? 'Responses' : 'Chat Completions',
    verdict: finding.code === 'OK' ? 'PASS' : finding.unsure || signals[finding.code][0] === 'unknown' ? 'REVIEW' : 'FAIL'
  }
}
