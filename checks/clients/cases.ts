import { readFileSync } from 'node:fs'

// Input expectations describe the fixture, not a client verdict or a TCT signal.
const blue = '{"color":"blue"}', green = '{"color":"green"}'
type Pair = [unknown,unknown]
const single: Pair[] = [['a',blue]], pair: Pair[] = [...single,['b',green]]
const response: Pair[] = [['call_0',blue]]
type Kind = 'control' | 'reconstructed' | 'synthetic'
type Protocol = 'json' | 'chat' | 'responses'
function sample(id:string, kind:Kind, protocol:Protocol, expected:string, calls:Pair[],
                source=id, finish='tool_calls') {
  const suffix = protocol==='json' ? '.json' : '.sse'
  const meta = {id:'fixture',model:'synthetic',created:1}
  const body = () => {
    const raw = readFileSync(new URL('../../tests/fixtures/t08/'+source+suffix,import.meta.url),'utf8')
    if (protocol==='json') {
      const data = JSON.parse(raw)
      data.choices[0].message.role = 'assistant'
      return JSON.stringify({...meta,object:'chat.completion',...data})
    }
    // Supply the same minimal SDK envelope once, before serving any consumer.
    const frames = raw.split(/\r?\n/).filter(x=>x.startsWith('data: ')).map(line=>line.slice(6))
    if (protocol==='chat' && frames.pop()!=='[DONE]') throw new Error('Missing fixture terminator')
    const events = frames.map(line=>JSON.parse(line))
    if (protocol==='chat') {
      if (id==='interleaved') {
        const tails = events.slice(0,2).map(e=>{
          const call=e.choices[0].delta.tool_calls[0]
          const text=call.function.arguments
          call.function.arguments=text.slice(0,5)
          const tail={index:call.index,function:{arguments:text.slice(5)}}
          return {choices:[{index:0,finish_reason:null,delta:{tool_calls:[tail]}}]}
        })
        events.splice(2,0,...tails.reverse())
      }
      for (const e of events) Object.assign(e,meta,{object:'chat.completion.chunk'})
      events[0].choices[0].delta.role = 'assistant'
    } else {
      const header = {id:'resp_fixture',object:'response',model:'synthetic',created_at:1}
      Object.assign(events.at(-1).response,header)
      // Real completed items carry a status; the Vercel provider requires it.
      for (const item of [...events.at(-1).response.output,
        ...events.filter(e=>e.type==='response.output_item.done').map(e=>e.item)]) item.status='completed'
      events.unshift({type:'response.created',response:{...header,output:[],status:'in_progress'}})
      if (id==='full-summary') {
        events.at(-1).response.output=events.filter(e=>e.type==='response.output_item.done').map(e=>e.item)
      }
      if (id==='item-only') {
        for (const e of events.filter(e=>e.type==='response.function_call_arguments.done'))
          events.splice(events.indexOf(e),1)
      }
      if (id==='conflict') {
        for (const e of events) {
          if (e.type==='response.function_call_arguments.done') e.arguments=green
          if (e.type==='response.output_item.done') e.item.arguments=green
        }
        events.at(-1).response.output[0].arguments=green
      }
      events.forEach((e,i)=>e.sequence_number=i)
    }
    return events.map(e=>'data: '+JSON.stringify(e)+'\n\n').join('')+
      (protocol==='chat' ? 'data: [DONE]\n\n' : '')
  }
  return {id,kind,protocol,expected,calls,finish:protocol==='responses'?'completed':finish,body}
}
const parallel: Pair[] = [...response,['call_1',green]]
export const cases = [
  sample('control','control','chat','single',single),
  sample('control-pair','control','chat','parallel',pair),
  sample('control-json','control','json','single',single,'control'),
  sample('control-responses','control','responses','split',response),
  sample('ollama-15457','reconstructed','chat','index-reuse',pair),
  sample('llama-27966','reconstructed','chat','id-reuse',[...single,['a',green]]),
  sample('litellm-35663','reconstructed','chat','prior-call-stop',single,'litellm-35663','stop'),
  sample('vllm-53269','reconstructed','chat','partial-string',[['a','{"color":"bl']]),
  sample('vllm-31437','reconstructed','chat','no-identity',[[undefined,blue]]),
  sample('llama-20198','reconstructed','json','object-value',[['a',{color:'blue'}]]),
  sample('pydantic-9996','reconstructed','responses','two-final-only',parallel),
  sample('interleaved','synthetic','chat','overlapping-splits',pair,'control-pair'),
  sample('full-summary','synthetic','responses','two-final-with-summary',parallel,'pydantic-9996'),
  sample('item-only','synthetic','responses','two-item-only',parallel,'pydantic-9996'),
  sample('conflict','synthetic','responses','delta-vs-final',response,'control-responses')
]
export type Sample = typeof cases[number]
export const clients = {
  node:['OpenAI Node','7.80.0'], python:['OpenAI Python','3.26.0'],
  before:['Pydantic AI','2.54.0'], after:['Pydantic AI','2.55.0'],
  vercel:['Vercel AI SDK','7.1.17']
} as const
export type Client = keyof typeof clients
type Skip = 'unsupported' | 'unverified' | 'rejected'
export type Observation = {calls:Pair[],finish:unknown,warning?:boolean,invalid?:boolean} | Skip

function equal(a:unknown,b:unknown) {
  return a===b || (!!a && typeof a==='object' && JSON.stringify(a)===JSON.stringify(b))
}
export function compare(key:Client, sample:Sample, obs:Observation) {
  const [client,version] = clients[key]
  const {id,kind,expected,calls} = sample
  const base = {client,version,id,kind,expected,expectedCalls:calls.length,expectedFinish:sample.finish}
  if(typeof obs==='string') {
    if(!['unverified','unsupported','rejected'].includes(obs)) throw new Error('Unknown worker status')
    return {...base,observedCalls:null,args:'unknown',ids:'unknown',finish:'unknown',
      handling:obs==='rejected'?'exception':'not-run',result:obs}
  }
  const actual=obs.calls
  if(!Array.isArray(actual) || actual.length>16 || actual.some(c=>!Array.isArray(c)||c.length!==2))
    throw new Error('Invalid worker output')
  const all = (index:number) => calls.length===actual.length && calls.every((c,i)=>equal(c[index],actual[i][index]))
  const missing = (v:unknown)=>v==null || v===''
  const ids = calls.every(c=>missing(c[0])) ? (actual.some(c=>!missing(c[0]))?'generated':'absent')
    : all(0)?'preserved': !actual.length || actual.some(c=>missing(c[0]))?'lost':'changed'
  const args = all(1)?'preserved': !actual.length || actual.some(c=>missing(c[1]))?'lost'
    : actual.some((c,i)=>typeof calls[i]?.[1]==='string' && c[1]===String(calls[i][1]).repeat(2))?'duplicated'
    : id==='conflict' && actual.length===1 && actual[0][1]===green?'final-snapshot':'changed'
  const finish = ['tool_call','tool_calls','tool-calls','completed','stop','length','content_filter'].find(f=>f===obs.finish) ?? 'other'
  // These clients expose their own finish reason, not the provider's value.
  const equivalent = client==='Pydantic AI' ?
    ((sample.finish==='completed' && finish==='stop') || (sample.finish==='tool_calls' && finish==='tool_call'))
    : client==='Vercel AI SDK' && finish==='tool-calls' && ['completed','tool_calls'].includes(sample.finish)
  const result = obs.calls.length!==calls.length ? 'count-differs'
    : args!=='preserved' ? 'arguments-differ'
    : ids!=='preserved' && ids!=='absent' ? 'identity-differs'
    : finish!==sample.finish && !equivalent ? 'finish-differs' : 'matched'
  return {...base,observedCalls:actual.length,args,ids,finish,handling:obs.invalid?'marked-invalid':obs.warning?'warning':'returned',result}
}
export type Row = ReturnType<typeof compare>
export function markdown(rows:Row[]) {
  return ['# Offline client observations','','Matched means input fidelity, not protocol validity.','',
    '| Client | Version | Case | Expected | Calls (expected/seen) | Arguments | IDs | Finish (expected/seen) | Handling | Basis |',
    '|---|---|---|---|---|---|---|---|---|---|',
    ...rows.map(r=>'| '+[r.client,r.version,r.id,r.expected,r.expectedCalls+'/'+(r.observedCalls??'-'),
      r.args,r.ids,r.expectedFinish+'/'+r.finish,r.handling,r.result].join(' | ')+' |')].join('\n')
}
