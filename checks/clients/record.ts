// Save a complete fresh measurement as the matrix shipped with the CLI.
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'

// A missing environment exits 3, so an incomplete run is never saved.
const { schema, source: _measured, ...result } = JSON.parse(execFileSync(process.execPath,
  ['checks/clients/cli.ts','--json'],{encoding:'utf8'}))
const recordedOn = new Date().toISOString().slice(0,10)
const platform = ({win32:'Windows',darwin:'macOS',linux:'Linux'} as Record<string,string>)[process.platform]
  +', Node '+process.versions.node
writeFileSync('src/recorded.json',JSON.stringify({schema,source:'recorded',recordedOn,platform,...result},null,1)+'\n')
console.log('Recorded '+result.rows.length+' observations in src/recorded.json')
