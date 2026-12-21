import { once } from 'node:events'
import { createServer } from 'node:http'
import { cases, type Row } from './cases.ts'

export async function serve(run:(port:number)=>Promise<Row[]>) {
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
    const rows=await run(address.port)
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
