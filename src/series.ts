import { questions, slots } from './profiles.ts'
import { assess, exact, reproduction, valid, validate, type Bundle } from './report.ts'
import type { Observation } from './signals.ts'

export type Series = { schema: 'tct/series-1', runs: Bundle[] }

export function validateEvidence(input: unknown): Bundle | Series {
  if (!input || typeof input !== 'object' || !('schema' in input) ||
      input.schema !== 'tct/series-1') return validate(input)
  exact(input, ['schema', 'runs'])
  valid(Array.isArray(input.runs) && input.runs.length >= 2 && input.runs.length <= 5)
  // Only the single-run validator may read children, never another wrapper.
  const runs = input.runs.map(validate)
  valid(runs.every(b => b.source === 'local' && b.agent === runs[0].agent))
  return {schema: 'tct/series-1', runs}
}

export function assessSeries({runs}: Series) {
  const counts = {PASS: 0, FAIL: 0, REVIEW: 0, BLOCKED: 0}
  for (const run of runs) counts[assess(run).verdict]++
  const histogram = slots.map((slot, i) => {
    const bins: (Observation & {count: number})[] = []
    for (const run of runs) {
      const row = run.rows[i]
      const bin = bins.find(b => b.http === row.http && b.code === row.code)
      if (bin) bin.count++
      else bins.push({...row, count: 1})
    }
    return {slot, bins}
  })
  // One bin in every slot means the ordered (status, code) tuples match.
  const n = runs.length
  const verdict = counts.BLOCKED === n ? 'BLOCKED'
    : counts.PASS === n ? 'PASS'
    : counts.FAIL === n && histogram.every(h => h.bins.length === 1) ? 'REPEATABLE'
    : counts.FAIL > 0 ? 'INTERMITTENT' : 'REVIEW'
  const exitCode = {BLOCKED: 2, PASS: 0, REPEATABLE: 1, INTERMITTENT: 3, REVIEW: 3}[verdict]
  return {counts, histogram, verdict, exitCode} as const
}

export function formatSeries(series: Series, issue = false): string {
  const {counts, histogram, verdict} = assessSeries(series)
  const first = series.runs[0], n = series.runs.length
  const lines = [
    '# ' + (issue ? 'Draft · ' : '') + verdict + ' · ' + first.agent + ' · local HTTP · ' + n + ' runs', '',
    questions[first.agent], '',
    Object.entries(counts).map(([key, count]) => key + ' ' + count + '/' + n).join(' · '), '',
    '| Request | HTTP | Signal | Runs |',
    '|---|---:|---|---:|',
    ...histogram.flatMap(({slot, bins}) => bins.map(b =>
      '| ' + [slot, b.http, b.code, b.count + '/' + n].join(' | ') + ' |')),
    '',
    'These observations cover this comparison only. Differences do not establish sampling variance or a root cause.'
  ]
  if (issue) lines.push(...reproduction(first, n))
  return lines.join('\n') + '\n'
}
