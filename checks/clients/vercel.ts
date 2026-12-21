import { createRequire } from 'node:module'
import { isDeepStrictEqual } from 'node:util'
import { AISDKError, APICallError, generateText, jsonSchema, streamText, tool } from 'ai'
import { createOpenAI } from '@ai-sdk/openai'
import { cases, compare, clients, type Observation, type Sample } from './cases.ts'

export const provider = ['@ai-sdk/openai','4.0.143'] as const
// Declared so the SDK can route the call. There is no execute function.
const tools = {echo_color:tool({inputSchema:jsonSchema({
  type:'object',properties:{color:{type:'string'}},required:['color'],additionalProperties:false
})})}

// A parse or validation error on HTTP 200 is a client decision. Anything else is ours.
function rejected(error:unknown) {
  return APICallError.isInstance(error) ? error.statusCode===200 : AISDKError.isInstance(error)
}

// The SDK returns a parsed value. Compare values, then report the original text.
export function original(sample:Sample,input:unknown) {
  if(typeof input==='string') return input
  const same=(text:unknown)=>{
    try { return isDeepStrictEqual(JSON.parse(String(text)),input) } catch { return false }
  }
  return sample.calls.find(([,text])=>same(text))?.[1] ?? JSON.stringify(input)
}

async function consume(sample:Sample,port:number): Promise<Observation> {
  const openai=createOpenAI({baseURL:'http://127.0.0.1:'+port+'/'+sample.id+'/v1',apiKey:'synthetic',
    fetch:(url,init)=>fetch(url,{...init,redirect:'error'})})
  const options={model:sample.protocol==='responses'?openai.responses('synthetic'):openai.chat('synthetic'),
    tools,prompt:'offline',maxRetries:0,abortSignal:AbortSignal.timeout(5000)}
  try {
    let result
    if(sample.protocol==='json') result=await generateText(options)
    else {
      let failure:unknown
      const stream=streamText({...options,onError:({error})=>{failure??=error}})
      await stream.consumeStream({onError:error=>{failure??=error}})
      if(failure) throw failure
      result={toolCalls:await stream.toolCalls,finishReason:await stream.finishReason}
    }
    // Accepted input is already parsed; rejected input stays a raw string.
    return {calls:result.toolCalls.map(c=>[c.toolCallId,original(sample,c.input)]),
      finish:result.finishReason,invalid:result.toolCalls.some(c=>c.invalid)}
  } catch(error) {
    if(rejected(error)) return 'rejected'
    throw new Error('Mock request or adapter failed')
  }
}

export async function runVercel(port:number) {
  const require=createRequire(import.meta.url)
  if(require('ai/package.json').version!==clients.vercel[1] ||
    require(provider[0]+'/package.json').version!==provider[1]) throw new Error('Wrong SDK version')
  // This check runs in its own CLI/test process, never in the product.
  const env=process.env
  try {
    process.env={}
    const rows=[]
    for(const c of cases) rows.push(compare('vercel',c,await consume(c,port)))
    return rows
  } finally {
    process.env=env
  }
}
