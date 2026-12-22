// Exercise the same archive a consumer would install. Keep everything local.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative } from 'node:path'

const npm = process.env.npm_execpath
assert(npm, 'Run with npm run test:pack')
const pkg = JSON.parse(readFileSync('package.json', 'utf8'))
assert.equal(pkg.private, undefined)
assert.equal(pkg.name, 'toolcall-triage')
const root = mkdtempSync(join(tmpdir(), 'tct pack-'))
try {
  // Run the actual prepack hook. Never construct a substitute manifest.
  execFileSync(process.execPath, [npm, 'pack', '--offline', '--ignore-scripts=false', '--pack-destination', root],
    {stdio:'pipe'})
  const archives = readdirSync(root).filter(name => name.endsWith('.tgz'))
  assert.equal(archives.length, 1)
  writeFileSync(join(root, 'package.json'), '{"private":true}')
  execFileSync(process.execPath, [npm, 'install', join(root, archives[0]), '--offline',
    '--ignore-scripts', '--no-audit', '--no-fund'], {cwd:root})
  const installed = join(root, 'node_modules', pkg.name)
  const manifest = JSON.parse(readFileSync(join(installed, 'package.json'), 'utf8'))
  assert.equal(manifest.private, undefined)
  assert.equal(manifest.version, pkg.version)
  // Installing must run nothing and pull in nothing else.
  assert.equal(manifest.dependencies, undefined)
  for (const hook of ['preinstall','install','postinstall','prepare']) assert.equal(manifest.scripts[hook], undefined)
  assert.deepEqual(readdirSync(join(root, 'node_modules')).filter(f => !f.startsWith('.')), [pkg.name])
  assert.equal(manifest.bin[pkg.name], 'dist/cli.js')
  const wanted = ['CHANGELOG.md','LICENSE','README.md','SPEC.md','package.json',
    ...readdirSync('src').filter(f=>f.endsWith('.ts')).map(f=>'dist/'+f.slice(0,-3)+'.js'), 'dist/recorded.json'].sort()
  const files = readdirSync(installed, {recursive:true, withFileTypes:true})
    .filter(f => f.isFile()).map(f => relative(installed, join(f.parentPath, f.name)).replaceAll('\\','/')).sort()
  assert.deepEqual(files, wanted)
  // Invoke this installation directly, never a global or cached npm exec fallback.
  const windows = process.platform === 'win32'
  const shim = join('node_modules', '.bin', windows ? 'toolcall-triage.cmd' : 'toolcall-triage')
  assert(existsSync(join(root, shim)))
  const run = (args: string[]) => windows
    ? execFileSync('cmd.exe', ['/d', '/c', shim, ...args], {cwd:root, windowsHide:true})
    : execFileSync(join(root, shim), args, {cwd:root})
  assert.equal(run(['--version']).toString().trim(), pkg.version)
  assert.match(run(['--help']).toString(), /^  toolcall-triage demo CASE/m)
  const demos = ['healthy','namespace-flat','llama-reused-id','finish-stop','missing-id','done-only']
  for (const args of [...demos.map(scenario => ['demo', scenario]), ['clients'], ['clients', '--json']]) {
    const expected = execFileSync(process.execPath, ['src/cli.ts', ...args])
    assert.deepEqual(run(args), expected, 'Installed command differs: ' + args.join(' '))
  }
  console.log('pack check: real tarball, offline install, ' + files.length + ' files, ' + demos.length + ' demos and the recorded matrix via ' + shim)
} finally {
  rmSync(root, {recursive:true,force:true})
}
