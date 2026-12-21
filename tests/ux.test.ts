import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { plan, slots } from '../src/profiles.ts'
import type { Bundle } from '../src/report.ts'
import { example, scenarios, type Scenario } from '../src/scenarios.ts'
import { terminal, terminalSeries } from '../src/terminal.ts'
import { examine } from '../src/wire.ts'

const secret = 'SECRET_SENTINEL_T10'
const run = (...args: string[]) => spawnSync(process.execPath, ['src/cli.ts', ...args], {encoding: 'utf8'})

test('each rejected input names its own fix and never echoes the input', t => {
  const dir = mkdtempSync(join(tmpdir(), secret))
  t.after(() => rmSync(dir, {recursive: true, force: true}))
  const bad = join(dir, 'bad.json'), saved = 'examples/namespace-flat/bundle.json'
  writeFileSync(bad, '{"private":"' + secret + '"')
  const doctor = ['doctor', '--agent', 'chat', '--model', 'm']
  const cases: [string[], RegExp][] = [
    [[secret], /command must be demo/],
    [['demo', '--' + secret], /option is unknown/],
    [['demo'], /exactly one case name/],
    [['demo', secret], /demo case does not exist/],
    [['demo', 'healthy', '--model', secret], /work with doctor only/],
    [['demo', 'healthy', '--out', dir], /already exists/],
    [['demo', 'healthy', '--out', join(dir, 'missing', secret)], /parent of the --out folder/],
    [['doctor', '--agent', 'chat'], /doctor needs --agent, --base-url and --model/],
    [['doctor', '--agent', secret, '--model', 'm', '--base-url', 'x'], /--agent must be one of/],
    [['doctor', '--agent', 'chat', '--model', '-' + secret, '--base-url', 'x'], /option is unknown|--model must be/],
    [[...doctor, '--base-url', 'http://localhost:1/v1'], /127\.0\.0\.1 instead of localhost/],
    [[...doctor, '--base-url', 'http://127.0.0.1:1/v1', '--runs', '6'], /from 1 to 5/],
    [['replay', join(dir, secret)], /could not be read/],
    [['replay', dir], /regular file/],
    [['replay', bad], /not a supported tct\/1/],
    [['replay', saved, '--out', 'x'], /--out works with demo and doctor/],
    [['report', saved, '--json'], /replay with --json/]
  ]
  for (const [args, message] of cases) {
    const r = run(...args)
    assert.equal(r.status, 2, String(message))
    assert.equal(r.stdout, '')
    assert.match(r.stderr, message)
    assert.match(r.stderr, /^Cannot run\. .+\nHelp: node src\/cli\.ts --help\n$/)
    assert(!r.stderr.includes(secret))
  }
})

test('version matches the manifest and help fits an 80-column terminal', () => {
  assert.equal(run('--version').stdout.trim(), JSON.parse(readFileSync('package.json', 'utf8')).version)
  const help = run('--help')
  assert.equal(help.status, 0)
  for (const name of Object.keys(scenarios)) assert(help.stdout.includes(name), name)
  for (const line of help.stdout.split('\n')) assert(line.length <= 80, line)
})

function bundle(scenario: Scenario): Bundle {
  const agent = scenarios[scenario]
  return {schema: 'tct/1', source: 'local', agent, rows: slots.map(slot => {
    const p = plan(agent, slot, 'example')
    return examine(p, example(p, scenario))
  })}
}
test('terminal view wraps at 40 columns, explains the signal and gives a next step', () => {
  for (const scenario of Object.keys(scenarios) as Scenario[]) {
    const text = terminal(bundle(scenario), 40)
    for (const line of text.split('\n')) assert(line.length <= 40, scenario + ': ' + line)
    assert.match(text, /\nNext {5}\S/)
    assert.doesNotMatch(text, /\x1b|undefined|\n\n\n/)
  }
  assert.match(terminal(bundle('namespace-flat')), /^FAIL {2}codex[^]*FLAT_NAME {2}The response joined/)
})

test('terminal series view states run counts and only paints the verdict', () => {
  const runs = [bundle('healthy'), bundle('namespace-flat')]
  const text = terminalSeries({schema: 'tct/series-1', runs}, 80, (_f, s) => '<' + s + '>')
  assert.match(text, /^<INTERMITTENT> /)
  assert.equal(text.match(/</g)?.length, 1)
  assert.match(text, /PASS 1\/2 · FAIL 1\/2/)
  assert.match(text, /variant-json +200 {2}FLAT_NAME +1\/2/)
})
