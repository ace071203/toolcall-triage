import OpenAI from 'openai'
import { VERSION } from 'openai/version'
import { cases, compare, clients, type Observation, type Sample } from './cases.ts'

async function consume(sample:Sample,port:number): Promise<Observation> {
  const client=new OpenAI({baseURL:'http://127.0.0.1:'+port+'/'+sample.id+'/v1',apiKey:'synthetic',
    maxRetries:0,timeout:5000,logLevel:'off',fetchOptions:{redirect:'error'}})
  try {
    if(sample.protocol==='responses') {
      const r=await client.responses.stream({model:'synthetic',input:'offline'}).finalResponse()
      return {calls:r.output.filter(item=>item.type==='function_call').map(c=>[c.call_id,c.arguments]),finish:r.status}
    }
    const params={model:'synthetic',messages:[{role:'user' as const,content:'offline'}]}
    const r=sample.protocol==='json' ? await client.chat.completions.create(params)
      : await client.chat.completions.stream(params).finalChatCompletion()
    const choice=r.choices[0]
    return {calls:(choice.message.tool_calls??[]).map(c=>[c.id,c.type==='function'?c.function.arguments:null]),
      finish:choice.finish_reason}
  } catch(error) {
    if(error instanceof OpenAI.OpenAIError && !(error instanceof OpenAI.APIError)) return 'rejected'
    throw new Error('Mock request or adapter failed')
  }
}

export async function runNode(port:number) {
  if (VERSION!==clients.node[1]) throw new Error('Wrong SDK version')
  // This check runs in its own CLI/test process, never in the product.
  const env = process.env
  try {
    process.env = Object.fromEntries(Object.entries(env).filter(([key])=>!/^OPENAI_|_PROXY$/i.test(key)))
    const rows=[]
    for(const c of cases) rows.push(compare('node',c,await consume(c,port)))
    return rows
  } finally {
    process.env = env
  }
}
