import { once } from 'node:events'
import { createServer } from 'node:http'
import { cases, type Row } from './cases.ts'

export type Fixture = Omit<typeof cases[number],'body'> & {body:string}
// Node can route fetch through a proxy set at startup. Clearing process.env later
// does not undo that, so refuse to measure instead of leaving loopback.
export function proxied(env:NodeJS.ProcessEnv=process.env,flags=process.execArgv) {
  return !!env.NODE_USE_ENV_PROXY || [...flags,env.NODE_OPTIONS??''].some(x=>x.includes('--use-env-proxy'))
}

export async function serve(run:(port:number,fixtures:Fixture[])=>Promise<Row[]>) {
  if(proxied()) throw new Error('Proxy settings are active')
  const hits = new Map<string,number>()
  const fixtures = cases.map(c=>({...c,body:c.body()}))
  const server = createServer((req,res)=>{
    req.resume()
    const sample=fixtures.find(c=>req.url==='/'+c.id+'/v1/'+(c.protocol==='responses'?'responses':'chat/completions'))
    if(req.method!=='POST'||!sample) return res.writeHead(404).end()
    hits.set(sample.id,(hits.get(sample.id)??0)+1)
    res.writeHead(200,{'Content-Type':sample.protocol==='json'?'application/json':'text/event-stream'})
    res.end(sample.body)
  })
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  try {
    const address=server.address()
    if (!address || typeof address==='string') throw new Error('No port')
    const rows=await run(address.port,fixtures)
    for (const c of cases) {
      const measured=rows.filter(r=>r.id===c.id && r.handling!=='not-run')
      if ((hits.get(c.id)??0)!==measured.length) throw new Error('Fixture request count mismatch')
    }
    return rows
  } finally {
    const closed=once(server,'close')
    server.close()
    server.closeAllConnections()
    await closed
  }
}
