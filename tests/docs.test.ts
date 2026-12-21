import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import test from 'node:test'

const files = readdirSync('.', {recursive: true, encoding: 'utf8'})
  .filter(f => f.endsWith('.md') && !/(^|[\\/])(node_modules|\.git|dist|private)[\\/]/.test(f))
const slug = (heading: string) => heading.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').trim().toLowerCase()
  .replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s/g, '-')

test('every relative documentation link and anchor resolves', () => {
  const broken: string[] = []
  for (const file of files) {
    const text = readFileSync(file, 'utf8')
    const links = [...text.matchAll(/\]\((?!https?:|mailto:)([^)\s]+)\)|(?:src|href|srcset)="(?!https?:)([^"]+)"/g)]
    for (const match of links) {
      const [path, anchor] = (match[1] ?? match[2]).split('#')
      const target = path ? join(dirname(file), path) : file
      if (!existsSync(target)) { broken.push(file + ' -> ' + path); continue }
      if (!anchor || statSync(target).isDirectory()) continue
      const headings = [...readFileSync(target, 'utf8').matchAll(/^#+ (.+)$/gm)].map(m => slug(m[1]))
      if (!headings.includes(decodeURIComponent(anchor))) broken.push(file + ' -> ' + path + '#' + anchor)
    }
  }
  assert.deepEqual(broken, [])
})
