#!/usr/bin/env node
import { closeSync, fstatSync, lstatSync, mkdirSync, openSync, readFileSync, readSync, realpathSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { agents, slots, plan, type Agent } from './profiles.ts'
import { example, scenarios, type Scenario } from './scenarios.ts'
import { inspect } from './inspect.ts'
import { localPort, maxBytes, probe } from './transport.ts'
import { examine } from './wire.ts'
import { assess, command, format, type Bundle } from './report.ts'
import { assessSeries, formatSeries, validateEvidence } from './series.ts'
import { formatClients, recorded } from './clients.ts'
import { paintStdout, terminal, terminalInspection, terminalSeries } from './terminal.ts'

// Messages are constants. Never echo an argument, path or file content.
class Usage extends Error {}
function refuse(message: string): never { throw new Usage(message) }

function version(): string {
  return JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version
}
function columns(names: string[]): string {
  const rows: string[] = []
  for (let i = 0; i < names.length; i += 4) rows.push('  ' + names.slice(i, i + 4).map(n => n.padEnd(19)).join('').trimEnd())
  return rows.join('\n')
}
function help(): string {
  return `Tool Call Triage ${version()}
Check a local server's tool calls and see how SDKs handled recorded cases.

Usage
  ${command} demo CASE [--json] [--out NEW_DIR]
  ${command} doctor --agent PROFILE --model MODEL
      --base-url http://127.0.0.1:PORT/v1 [--runs 1-5] [--timeout SECONDS]
      [--json] [--out NEW_DIR]
  ${command} inspect FILE
  ${command} replay BUNDLE [--json]
  ${command} report BUNDLE
  ${command} clients [--json]
  ${command} --help | --version

Commands
  demo     Check a built-in synthetic response. No network, no model.
  doctor   Compare a simple and a harder request on your local server.
  inspect  Check a response body you saved, with any tools. Names the event,
           line and field that broke. No network.
  replay   Recompute the verdict of a saved bundle.json. No network.
  report   Print a Markdown issue draft for a saved bundle. Nothing is posted.
  clients  Show how five pinned SDK setups handled the same responses.
           Recorded results. No SDK or Python needed.

Start here
  ${command} demo namespace-flat

Profiles
  ${agents.join(', ')}

Demo cases
${columns(Object.keys(scenarios))}

Exit codes
  0  pass, or a demo, report or recorded matrix was printed
  1  fail or repeatable failure
  2  blocked, or invalid input
  3  review or intermittent

Only doctor sends requests: four sequential local POSTs per run, up to 15 s
each, or --timeout 1-600. A model that is still loading may need more.
It reads no credentials and never executes a returned tool.
Piped output is Markdown. Set NO_COLOR=1 to disable color in a terminal.`
}

async function compare(agent: Agent, model: string, port: number, timeout?: number): Promise<Bundle> {
  const rows: Bundle['rows'] = []
  for (const slot of slots) rows.push(await probe(plan(agent, slot, model), port, timeout))
  return {schema: 'tct/1', source: 'local', agent, rows}
}

function reserveOutput(out?: string): string | undefined {
  // Refuse an existing or unreachable destination before any inference.
  if (out === undefined) return
  try {
    mkdirSync(out, { mode: 0o700 })
    // Write to the folder just created, even when the path has a link before '..'.
    // Only the native call lets the system resolve the link first.
    return realpathSync.native(out)
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code
    refuse(code === 'EEXIST' ? 'The --out folder already exists. Choose a new name; nothing is overwritten.'
      : code === 'ENOENT' ? 'The parent of the --out folder does not exist. Create it first.'
      : 'The --out folder could not be created. Check the name and permissions.')
  }
}
function emit(input: unknown, out: string | undefined, json: boolean, issue = false): number {
  const b = validateEvidence(input)
  const render = (draft: boolean) => b.schema === 'tct/1' ? format(b, draft) : formatSeries(b, draft)
  const encoded = JSON.stringify(b, null, 2) + '\n'
  if (out !== undefined) {
    writeFileSync(join(out, 'bundle.json'), encoded, {flag: 'wx', mode: 0o600})
    writeFileSync(join(out, 'issue.md'), render(true), {flag: 'wx', mode: 0o600})
  }
  const human = process.stdout.isTTY && !issue
  process.stdout.write(json ? encoded : !human ? render(issue)
    : b.schema === 'tct/1' ? terminal(b, process.stdout.columns, paintStdout)
    : terminalSeries(b, process.stdout.columns, paintStdout))
  if (issue) return 0
  return b.schema === 'tct/1' ? assess(b).exitCode : assessSeries(b).exitCode
}
function readBounded(file: string, max: number, wrong: string, unreadable: string): Buffer {
  try {
    if (!lstatSync(file).isFile()) refuse(wrong)
    const fd = openSync(file, 'r')
    try {
      // Bound the read itself. The file can change after a size check.
      const buffer = Buffer.alloc(max + 1)
      let bytes = 0, count = 0
      if (!fstatSync(fd).isFile()) refuse(wrong)
      do { count = readSync(fd, buffer, bytes, buffer.length - bytes, null); bytes += count } while (count && bytes < buffer.length)
      if (bytes === buffer.length) refuse(wrong)
      return buffer.subarray(0, bytes)
    } finally { closeSync(fd) }
  } catch (error) {
    if (error instanceof Usage) throw error
    refuse(unreadable)
  }
}
function readEvidence(file: string): unknown {
  const text = readBounded(file, 8192, 'Evidence must be a regular file of at most 8192 bytes. Pass the bundle.json itself.',
    'The evidence file could not be read. Check the path to bundle.json.').toString('utf8')
  try { return validateEvidence(JSON.parse(text)) }
  catch { refuse('The file is not a supported tct/1 or tct/series-1 bundle. Use an unmodified bundle.json.') }
}
function inspectFile(file: string): number {
  const bytes = readBounded(file, maxBytes, 'The response must be a regular file of at most 1 MiB.',
    'The response file could not be read. Check the path.')
  let text: string
  try {
    text = new TextDecoder('utf-8', {fatal: true}).decode(bytes)
    // UTF-16 without a byte order mark decodes as characters alternating with NUL.
    // Such text never has a data line. A UTF-8 stream may hold NUL in a comment.
    if (/^(?:[^\0]\0[^\0]\0|\0[^\0]\0[^\0])/.test(text) && !/^data/m.test(text)) throw new Error()
  } catch { refuse('The file is not UTF-8. Save the response with curl -o FILE; > in Windows PowerShell changes the encoding.') }
  const result = inspect(text)
  if (!result) refuse('The file holds neither a Chat Completions nor a Responses body. Save the response body only, as JSON or as the raw event stream.')
  process.stdout.write(terminalInspection(result, process.stdout.columns, process.stdout.isTTY ? paintStdout : undefined))
  return {PASS: 0, FAIL: 1, REVIEW: 3}[result.verdict]
}
function parse() {
  try {
    return parseArgs({ allowPositionals: true, options: {
      agent: {type: 'string'}, 'base-url': {type: 'string'}, model: {type: 'string'},
      runs: {type: 'string', multiple: true}, timeout: {type: 'string', multiple: true}, version: {type: 'boolean'},
      json: {type:'boolean'}, out: {type:'string'}, help: {type:'boolean', short:'h'}
    } })
  } catch { refuse('An option is unknown or is missing its value.') }
}
async function main(): Promise<number> {
  const {values: v, positionals: args} = parse()
  if (v.help || process.argv.length === 2) { console.log(help()); return 0 }
  if (v.version) { console.log(version()); return 0 }
  const [cmd, arg] = args
  if (!['demo', 'doctor', 'inspect', 'replay', 'report', 'clients'].includes(cmd)) refuse('The command must be demo, doctor, inspect, replay, report or clients.')
  if (v.runs && (cmd !== 'doctor' || v.runs.length !== 1 || !/^[1-5]$/.test(v.runs[0])))
    refuse('--runs works with doctor only and takes one whole number from 1 to 5.')
  if (v.timeout && (cmd !== 'doctor' || v.timeout.length !== 1 || !/^[1-9][0-9]{0,2}$/.test(v.timeout[0]) || +v.timeout[0] > 600))
    refuse('--timeout works with doctor only and takes one whole number of seconds from 1 to 600.')
  const json = v.json === true
  if (v.out !== undefined && (!v.out.trim() || !['demo','doctor'].includes(cmd)))
    refuse('--out works with demo and doctor only and needs a new folder name.')
  if (cmd === 'doctor') {
    const model = v.model
    if (args.length !== 1 || !v.agent || !v['base-url'] || !model)
      refuse('doctor needs --agent, --base-url and --model, and no other arguments.')
    if (!agents.includes(v.agent as Agent)) refuse('--agent must be one of: ' + agents.join(', ') + '.')
    if (!/^[A-Za-z0-9][A-Za-z0-9_+.:/-]{0,159}$/.test(model))
      refuse('--model must be 1-160 characters: letters, digits and _+.:/- after a leading letter or digit.')
    let port: number
    try { port = localPort(v['base-url']) }
    catch { refuse('--base-url must be exactly http://127.0.0.1:PORT/v1. Use 127.0.0.1 instead of localhost; remote hosts are refused.') }
    const agent = v.agent as Agent
    const count = Number(v.runs?.[0] ?? '1')
    const timeout = v.timeout && Number(v.timeout[0]) * 1000
    const out = reserveOutput(v.out)
    const runs: Bundle[] = []
    for (let i = 0; i < count; i++) runs.push(await compare(agent, model, port, timeout))
    return emit(count === 1 ? runs[0] : {schema: 'tct/series-1', runs}, out, json)
  }
  if (v.model !== undefined || v.agent !== undefined || v['base-url'] !== undefined)
    refuse('--agent, --base-url and --model work with doctor only.')
  if (cmd === 'clients') {
    if (args.length !== 1) refuse('clients takes no arguments except --json.')
    process.stdout.write(json ? JSON.stringify(recorded, null, 2) + '\n' : formatClients(process.stdout.isTTY))
    return 0
  }
  if (args.length !== 2) refuse(cmd === 'demo' ? 'demo needs exactly one case name.' : cmd === 'inspect' ? 'inspect needs exactly one response file.' : cmd + ' needs exactly one bundle.json path.')
  if (cmd === 'inspect') {
    if (json) refuse('inspect prints text only. Use the exit code in scripts.')
    return inspectFile(arg)
  }
  if (cmd === 'demo') {
    if (!Object.hasOwn(scenarios, arg)) refuse('That demo case does not exist. Case names are listed in the help.')
    const scenario = arg as Scenario, agent = scenarios[scenario]
    const out = reserveOutput(v.out)
    const rows = slots.map(slot => {
      const p = plan(agent, slot, 'example')
      return examine(p, example(p, scenario))
    })
    emit({schema: 'tct/1', source: scenario, agent, rows}, out, json)
    return 0
  }
  if (cmd === 'report' && json) refuse('report prints Markdown only. Use replay with --json for the evidence.')
  return emit(readEvidence(arg), undefined, json, cmd === 'report')
}
// A reader such as `head` may close the pipe early. That is not a failure, and
// an unhandled stream error would print local paths.
let unwritten = false
process.stderr.on('error', () => {})
process.stdout.on('error', (error: NodeJS.ErrnoException) => {
  if (error.code === 'EPIPE' || unwritten) return
  unwritten = true
  console.error('The output could not be written.')
  process.exitCode = 2
})
try {
  process.exitCode = await main()
} catch (error) {
  console.error('Cannot run. ' + (error instanceof Usage ? error.message : 'An unexpected error occurred. No details are shown to protect local data.'))
  console.error('Help: ' + command + ' --help')
  process.exitCode = 2
}
