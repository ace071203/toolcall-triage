// Install a compiled copy in a disposable, offline consumer. Never publish.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const npm = process.env.npm_execpath
assert(npm, 'Run with npm run test:pack')
const {name, version, type, engines, private: isPrivate} = JSON.parse(readFileSync('package.json', 'utf8'))
assert.equal(isPrivate, true)
assert.equal(name, 'toolcall-triage')
const root = mkdtempSync(join(tmpdir(), 'tct-pack-'))
const build = join(root, 'build')
try {
  execFileSync(process.execPath, ['node_modules/typescript/bin/tsc', '-p', 'tsconfig.build.json',
    '--outDir', build], {stdio:'inherit'})
  writeFileSync(join(build,'package.json'), JSON.stringify({name, version, type, engines, private:true}))
  writeFileSync(join(root,'package.json'), '{"private":true}')
  execFileSync(process.execPath, [npm, 'install', './build', '--install-links', '--offline',
    '--ignore-scripts', '--no-audit', '--no-fund'], {cwd:root})
  const demo = (path: string) => execFileSync(process.execPath, [path,'demo','namespace-flat'])
  assert.deepEqual(demo(join(root,'node_modules',name,'cli.js')), demo('src/cli.ts'))
  console.log('pack check: compiled offline install matches the source demo')
} finally {
  rmSync(root,{recursive:true,force:true})
}
