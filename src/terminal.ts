import { styleText } from 'node:util'
import { questions, slots } from './profiles.ts'
import { assess, type Bundle } from './report.ts'
import type { Inspection } from './inspect.ts'
import { assessSeries, type Series } from './series.ts'
import { signals, type Code } from './signals.ts'

// Human view for an interactive terminal. Piped output, --json and issue drafts
// keep the versioned Markdown, so scripts and saved examples never change.
type Paint = (format: Parameters<typeof styleText>[0], text: string) => string
export const plain: Paint = (_format, text) => text
export const paintStdout: Paint = (format, text) => styleText(format, text, {stream: process.stdout})

const tone = {
  PASS: ['bold', 'green'], FAIL: ['bold', 'red'], REPEATABLE: ['bold', 'red'],
  REVIEW: ['bold', 'yellow'], INTERMITTENT: ['bold', 'yellow'], BLOCKED: ['bold', 'magenta']
} as const satisfies Record<string, Parameters<typeof styleText>[0]>
type Verdict = keyof typeof tone

const next: Record<Verdict, string> = {
  PASS: 'Keep this result as a baseline. Repeat with --runs 3 to check that it is stable.',
  FAIL: 'Start with the first request that is not OK. Save the evidence with --out NEW_DIR, then draft an issue with report.',
  REVIEW: 'Repeat under the same conditions with --runs 3 before drawing a conclusion.',
  BLOCKED: 'Check that the local server is running on that port, the model is installed and the route supports this profile.',
  REPEATABLE: 'Every run failed the same way. Save the evidence with --out NEW_DIR, then draft an issue with report.',
  INTERMITTENT: 'Runs disagreed. Keep the bundle and repeat with up to --runs 5 before attributing a cause.'
}
const slow = 'A request ran out of time. A model that is still loading is slow at first. Run again, or allow more time with --timeout 60.'
const timedOut = (rows: Bundle['rows']) => rows.some(r => r.code === 'TIMEOUT')
const synthetic = 'This is a built-in synthetic example. Run doctor against your own local server to compare.'

function wrap(text: string, width: number, indent = ''): string[] {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(' ')) {
    if (line && line.length + 1 + word.length > width) { lines.push(line); line = indent + word }
    else line = line ? line + ' ' + word : word
  }
  return [...lines, line]
}
function field(label: string, text: string, width: number): string[] {
  return wrap(label.padEnd(9) + text, width, ' '.repeat(9))
}
function legend(codes: Code[], width: number): string[] {
  return [...new Set(codes)].filter(c => c !== 'OK').flatMap(c =>
    wrap(c + '  ' + signals[c][1], width - 2, '  ').map(line => '  ' + line))
}
function clamp(columns: number | undefined): number {
  return Math.max(40, Math.min(columns ?? 80, 100))
}

export function terminal(b: Bundle, columns?: number, paint = plain): string {
  const a = assess(b), width = clamp(columns)
  const label = b.source === 'local' ? 'local HTTP' : 'synthetic example ' + b.source
  return [
    paint(tone[a.verdict], a.verdict) + '  ' + b.agent + ' · ' + label, '',
    ...wrap(questions[b.agent], width), '',
    ...b.rows.map((r, i) => '  ' + slots[i].padEnd(14) + String(r.http || '–').padStart(3) + '  ' + r.code), '',
    ...legend(b.rows.map(r => r.code), width), '',
    ...field('Finding', a.finding, width),
    ...field('Next', b.source !== 'local' ? synthetic : timedOut(b.rows) && a.verdict !== 'FAIL' ? slow : next[a.verdict], width)
  ].join('\n').replace(/\n\n\n+/g, '\n\n') + '\n'
}

export function terminalSeries(series: Series, columns?: number, paint = plain): string {
  const {counts, histogram, verdict} = assessSeries(series)
  const first = series.runs[0], n = series.runs.length, width = clamp(columns)
  return [
    paint(tone[verdict], verdict) + '  ' + first.agent + ' · local HTTP · ' + n + ' runs', '',
    ...wrap(questions[first.agent], width), '',
    Object.entries(counts).map(([key, count]) => key + ' ' + count + '/' + n).join(' · '), '',
    ...histogram.flatMap(({slot, bins}) => bins.map(b =>
      '  ' + slot.padEnd(14) + String(b.http || '–').padStart(3) + '  ' + b.code.padEnd(16) + b.count + '/' + n)), '',
    ...legend(histogram.flatMap(h => h.bins.map(b => b.code)), width), '',
    ...field('Finding', 'These observations cover this comparison only. Differences do not establish sampling variance or a root cause.', width),
    ...field('Next', series.runs.some(r => timedOut(r.rows)) && ['REVIEW', 'BLOCKED'].includes(verdict) ? slow : next[verdict], width)
  ].join('\n').replace(/\n\n\n+/g, '\n\n') + '\n'
}

const inspected: Record<Inspection['verdict'], string> = {
  PASS: 'If a client still loses a call, compare what it returned with this file.',
  FAIL: 'The saved response breaks the format. Look at the server or gateway before the client.',
  REVIEW: 'The file alone cannot settle this. Compare it with the request that was sent.'
}
const count = (n: number, what: string) => n + ' ' + what + (n === 1 ? '' : 's')

export function terminalInspection(i: Inspection, columns?: number, paint = plain): string {
  const width = clamp(columns), place = [i.event && 'Event ' + i.event, i.line && 'line ' + i.line].filter(Boolean).join(', ')
  return [
    paint(tone[i.verdict], i.verdict) + '  ' + [i.code !== 'OK' && i.code,
      [i.protocol, i.stream ? 'stream' : 'JSON'].filter(Boolean).join(' '),
      i.events && count(i.events, 'event'), i.calls && count(i.calls, 'call')].filter(Boolean).join(' · '), '',
    ...wrap(i.code === 'OK' ? 'Every call has an ID, a name and arguments that form a JSON object.' : signals[i.code][1], width), '',
    ...place ? field('Where', place, width) : [],
    ...i.field ? field('Field', i.field, width) : [],
    ...i.rule ? field('Rule', i.rule, width) : [],
    ...field('Next', inspected[i.verdict], width)
  ].join('\n') + '\n'
}
