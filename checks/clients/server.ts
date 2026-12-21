import { once } from 'node:events'
import { createServer } from 'node:http'
import { cases } from './cases.ts'

export async function serve<T>(run:(port:number)=>Promise<T>) {
  const server = createServer((req,res)=>{
    req.resume()
    const sample=cases.find(c=>req.url==='/'+c.id+'/v1/'+(c.protocol==='responses'?'responses':'chat/completions'))
    if(req.method!=='POST'||!sample) return res.writeHead(404).end()
    res.writeHead(200,{'Content-Type':sample.protocol==='json'?'application/json':'text/event-stream'})
    res.end(sample.body)
  })
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  try {
    const address=server.address()
    if (!address || typeof address==='string') throw new Error('No port')
    return await run(address.port)
  } finally {
    const closed=once(server,'close')
    server.close()
    server.closeAllConnections()
    await closed
  }
}
