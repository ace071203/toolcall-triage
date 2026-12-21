import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { cases, clients, compare, type Client, type Observation } from './cases.ts'
import { document, markdown } from './matrix.ts'
import { serve, type Fixture } from './server.ts'

async function worker(port:number, pin:'before'|'after') {
  const root = process.env.TCT_CLIENT_ENVS ??
    join(process.env.LOCALAPPDATA ?? join(homedir(),'.local','share'),'ToolCallTriage','T09')
  const exe = join(root,clients[pin][1],process.platform==='win32'?'Scripts/python.exe':'bin/python')
  const keys:Client[] = pin==='before' ? [pin] : ['python',pin]
  if(!existsSync(exe)) return keys.flatMap(key=>cases.map(c=>compare(key,c,'unverified')))
  const env = {SystemRoot:process.env.SystemRoot,TEMP:process.env.TEMP,TMP:process.env.TMP}
  const args=['-I',fileURLToPath(new URL('consumer.py',import.meta.url)),String(port),
    clients.python[1],clients[pin][1],keys.join(','),...cases.map(c=>c.id+':'+c.protocol)]
  const {stdout}=await promisify(execFile)(exe,args,{env,timeout:60000,maxBuffer:256*1024,windowsHide:true})
  const sets:Record<string,Record<string,Observation>> = JSON.parse(stdout)
  return keys.flatMap(key=>cases.map(c=>compare(key,c,sets[key][c.id])))
}

async function main() {
  const args = process.argv.slice(2)
  if(args.length>1 || args.length===1 && args[0]!=='--json') throw new Error()
  const { runNode } = await import('./node.ts')
  const { runVercel } = await import('./vercel.ts')
  let served:Fixture[]=[]
  const rows=await serve(async (port,fixtures)=>(served=fixtures,[
    ...await runNode(port),...await worker(port,'before'),...await worker(port,'after'),
    ...await runVercel(port)
  ]))
  const doc=document(rows,served)
  console.log(args.length ? JSON.stringify(doc,null,2) : markdown(doc))
  if(rows.some(r=>r.result==='unverified')) process.exitCode=3
}

if(import.meta.main) main().catch(()=>{
  console.error('Client comparison failed. Check the flags, pinned development environments, proxy settings and loopback access.')
  process.exitCode=2
})
