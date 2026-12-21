import { agents, questions, slots, type Agent } from './profiles.ts'
import { scenarios, type Scenario } from './scenarios.ts'
import { signals, type Code, type Observation } from './signals.ts'

export type Bundle = {
  schema: 'tct/1', source: 'local' | Scenario, agent: Agent, rows: Observation[]
}
export function valid(value: unknown): asserts value {
  if (!value) throw new Error('invalid evidence')
}
export function exact<K extends string>(v: unknown, keys: K[]): asserts v is Record<K, unknown> {
  valid(typeof v === 'object' && v !== null && !Array.isArray(v))
  valid(Object.keys(v).length === keys.length && keys.every(k => Object.hasOwn(v, k)))
}

// Reconstruct the entire document from finite types. No free text is trusted.
export function validate(x: unknown): Bundle {
  exact(x, ['schema', 'source', 'agent', 'rows'])
  valid(x.schema === 'tct/1' && typeof x.agent === 'string' && agents.includes(x.agent as Agent))
  valid(typeof x.source === 'string' && (x.source === 'local' ||
    (Object.hasOwn(scenarios, x.source) && scenarios[x.source as Scenario] === x.agent)))
  valid(Array.isArray(x.rows) && x.rows.length === slots.length)
  const rows = x.rows.map((row: unknown) => {
    exact(row, ['http', 'code'])
    const {http, code} = row
    valid(typeof code === 'string' && Object.hasOwn(signals, code))
    valid(typeof http === 'number' && Number.isInteger(http))
    const tag = code as Code
    if (signals[tag][0] === 'transport') valid(http === 0)
    else if (tag === 'HTTP') valid(http >= 100 && http <= 599 && http !== 200)
    else valid(http === 200)
    return {http, code: tag}
  })
  return {schema: 'tct/1', source: x.source as Bundle['source'], agent: x.agent as Agent, rows}
}

export function assess(b: Bundle) {
  const labels = b.rows.map(r => signals[r.code][0])
  const ok = labels.every(x => x === 'pass')
  const noBaseline = b.rows.every(r => r.http !== 200)
  const control = labels[0] === 'pass' && labels[1] === 'pass'
  const isolated = control && labels[2] !== 'pass' && labels[3] !== 'pass'
  const diff = [0, 2].some(i => b.rows[i].code !== b.rows[i+1].code ||
    b.rows[i].http !== b.rows[i+1].http)
  const structural = labels.some(x => x === 'protocol' || x === 'stream' || x === 'profile')
  const reject = control && b.rows.slice(2).some(r => r.http === 400 || r.http === 422)
  const verdict = ok ? 'PASS' : noBaseline ? 'BLOCKED' : structural || reject ? 'FAIL' : 'REVIEW'
  const exitCode = {PASS: 0, FAIL: 1, BLOCKED: 2, REVIEW: 3}[verdict]
  let finding = 'The observations cannot identify the cause. Repeat the comparison on a pinned model.'
  if (ok) finding = 'All four probes passed for this profile. The full agent was not run.'
  else if (noBaseline) finding = 'No eligible HTTP 200 response. Check the local service, model, route and deadline.'
  else if (labels.includes('profile'))
    finding = 'Namespace and function name were flattened. Compare the response with the client lookup keys.'
  else if (labels.includes('stream'))
    finding = 'Stream framing or call identity violated the selected contract. Inspect event order and termination.'
  else if (labels.includes('protocol'))
    finding = 'A tool call did not match the wire format. Compare the server output with the client contract.'
  else if (reject) finding = 'The control passed and a variant was rejected. Compare the payload fields accepted by the endpoint.'
  else if (b.rows.some(x => x.code === 'DONE_ONLY'))
    finding = 'A delta-only reader may miss these arguments. Compare the same events in the target client before diagnosing a defect.'
  else if (b.rows.some(x => x.code === 'MARKUP_ONLY'))
    finding = 'Only text markers were seen. Check the template and parser against the same generation.'
  return {verdict, exitCode, finding, control, isolated, diff} as const
}

export function format(b: Bundle, issue = false): string {
  const a = assess(b)
  const label = b.source === 'local' ? 'local HTTP' : 'synthetic / ' + b.source
  const yes = (value: boolean) => value ? 'yes' : 'no'
  const rows = b.rows.map((r,i) =>
    '| ' + [slots[i], r.http || '–', r.code, signals[r.code][0], signals[r.code][1]].join(' | ') + ' |')
  const lines = [
    '# ' + (issue ? 'Draft · ' : '') + a.verdict + ' · ' + b.agent + ' · ' + label, '',
    questions[b.agent], '',
    '| Request | HTTP | Signal | Observed at | Evidence |',
    '|---|---:|---|---|---|', ...rows, '',
    a.finding, '',
    '- Both controls passed — ' + yes(a.control),
    '- Both variants diverged from passing controls — ' + yes(a.isolated),
    '- JSON and SSE status or signal differed — ' + yes(a.diff),
    a.verdict === 'PASS' ? '- Scope — a passing sample covers this comparison only.' :
      '- Root cause — unconfirmed. Independent generations can vary.'
  ]
  if (issue) lines.push(...reproduction(b))
  return lines.join('\n') + '\n'
}

// The checkout runs TypeScript directly; the package runs compiled JavaScript.
const checkout = import.meta.url.endsWith('.ts')
export const command = checkout ? 'node src/cli.ts' : 'toolcall-triage'

export function reproduction(b: Bundle, runs = 1): string[] {
  return ['', '## Reproduction', '',
    b.source === 'local'
      ? 'Run the command locally after replacing PORT and MODEL. Add the tested runtime, version and model only after review.'
      : 'Synthetic example for development. This is not evidence of a live provider defect.',
    '', '~~~sh', b.source === 'local'
      ? command + ' doctor --agent ' + b.agent + ' --base-url http://127.0.0.1:PORT/v1 --model MODEL'
        + (runs > 1 ? ' --runs ' + runs : '')
      : command + ' demo ' + b.source,
    '~~~', '', 'To replay only the observations, run `' + command + ' replay bundle.json`' +
      (checkout ? ' from the project root' : '') + ' with the bundle path adjusted.',
    '', 'A profile is a controlled approximation. Review the results before sharing. No tool was executed.']
}
