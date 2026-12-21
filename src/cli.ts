#!/usr/bin/env node
import { lstatSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { agents, slots, plan, type Agent } from './profiles.ts'
import { example, scenarios, type Scenario } from './scenarios.ts'
import { localPort, probe } from './transport.ts'
import { examine } from './wire.ts'
import { assess, format, type Bundle } from './report.ts'
import { assessSeries, formatSeries, validateEvidence } from './series.ts'

const help = [
  'Tool Call Triage  ·  local coding agent diagnostics',
  '',
  'node src/cli.ts demo CASE [--out NEW_DIR] [--json]',
  'node src/cli.ts doctor --agent PROFILE --base-url http://127.0.0.1:PORT/v1 --model MODEL [--runs N] [--out NEW_DIR] [--json]',
  'node src/cli.ts replay BUNDLE [--json]',
  'node src/cli.ts report BUNDLE',
  '',
  'Profiles  ' + agents.join(', '),
  'Examples  ' + Object.keys(scenarios).join(', '),
  '',
  'Only doctor sends requests. --runs 1–5 (default 1), four sequential local POSTs per run, up to 15 s each.',
  'No credentials or tool execution.',
  'Exit codes  0 pass/demo/report, 1 fail/repeatable, 2 blocked or invalid, 3 review/intermittent.'
].join('\n')

async function compare(agent: Agent, model: string, port: number): Promise<Bundle> {
  const rows: Bundle['rows'] = []
  for (const slot of slots) rows.push(await probe(plan(agent, slot, model), port))
  return {schema: 'tct/1', source: 'local', agent, rows}
}

function reserveOutput(out?: string) {
  // Refuse an existing or unreachable destination before any inference.
  if (out !== undefined) mkdirSync(out, { mode: 0o700 })
}
function emit(input: unknown, out: string | undefined, json: boolean, issue = false): number {
  const b = validateEvidence(input)
  const render = (draft: boolean) => b.schema === 'tct/1' ? format(b, draft) : formatSeries(b, draft)
  const encoded = JSON.stringify(b, null, 2) + '\n'
  if (out !== undefined) {
    writeFileSync(join(out, 'bundle.json'), encoded, {flag: 'wx', mode: 0o600})
    writeFileSync(join(out, 'issue.md'), render(true), {flag: 'wx', mode: 0o600})
  }
  process.stdout.write(json ? encoded : render(issue))
  if (issue) return 0
  return b.schema === 'tct/1' ? assess(b).exitCode : assessSeries(b).exitCode
}
async function main(): Promise<number> {
  const {values: v, positionals: args} = parseArgs({ allowPositionals: true, options: {
    agent: {type: 'string'}, 'base-url': {type: 'string'}, model: {type: 'string'},
    runs: {type: 'string', multiple: true},
    json: {type:'boolean'}, out: {type:'string'}, help: {type:'boolean', short:'h'}
  } })
  if (v.help || process.argv.length === 2) { console.log(help); return 0 }
  const [cmd, arg] = args
  if (v.runs && (cmd !== 'doctor' || v.runs.length !== 1 || !/^[1-5]$/.test(v.runs[0]))) throw new Error()
  const json = v.json === true
  if (v.out !== undefined && (!v.out.trim() || !['demo','doctor'].includes(cmd))) throw new Error()
  if (cmd === 'doctor') {
    const model = v.model
    if (args.length !== 1 || !v.agent || !agents.includes(v.agent as Agent) ||
        !v['base-url'] || !model || !/^[A-Za-z0-9][A-Za-z0-9_+.:/-]{0,159}$/.test(model)) throw new Error()
    const port = localPort(v['base-url'])
    const agent = v.agent as Agent
    const count = Number(v.runs?.[0] ?? '1')
    reserveOutput(v.out)
    const runs: Bundle[] = []
    for (let i = 0; i < count; i++) runs.push(await compare(agent, model, port))
    return emit(count === 1 ? runs[0] : {schema: 'tct/series-1', runs}, v.out, json)
  }
  if (args.length !== 2 || v.model !== undefined || v.agent !== undefined ||
      v['base-url'] !== undefined) throw new Error()
  if (cmd === 'demo' && Object.hasOwn(scenarios, arg)) {
    const scenario = arg as Scenario, agent = scenarios[scenario]
    reserveOutput(v.out)
    const rows = slots.map(slot => {
      const p = plan(agent, slot, 'example')
      return examine(p, example(p, scenario))
    })
    emit({schema: 'tct/1', source: scenario, agent, rows}, v.out, json)
    return 0
  }
  if (cmd === 'replay' || (cmd === 'report' && !json)) {
    const stat = lstatSync(arg)
    if (!stat.isFile() || stat.size > 8192) throw new Error()
    return emit(JSON.parse(readFileSync(arg, 'utf8')), undefined, json, cmd === 'report')
  }
  throw new Error()
}
try {
  process.exitCode = await main()
} catch {
  console.error('Cannot run. Check arguments, evidence format and whether the output folder is new. See --help.')
  process.exitCode = 2
}
