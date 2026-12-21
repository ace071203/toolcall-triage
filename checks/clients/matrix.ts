import { createHash } from 'node:crypto'
import { plan } from '../../src/profiles.ts'
import { signals, type Code } from '../../src/signals.ts'
import { examine, expectedMediaType } from '../../src/wire.ts'
import { clients, markdown as observations, type Row } from './cases.ts'
import type { Fixture } from './server.ts'

const fields = ['observedCalls','args','ids','finish','handling','result'] as const
type Side = Pick<Row,typeof fields[number]>

// Complete items followed by an empty final output: the server contradicts itself.
function hasEmptySummary({body}:Fixture) {
  const last=JSON.parse(body.trimEnd().split('\n\n').at(-1)!.slice('data: '.length))
  return last.response.output.length===0
}

function inspect(fixture:Fixture) {
  const {id,kind,protocol,calls,body}=fixture
  const chat = calls.length===1 ? 'opencode' : id==='llama-27966' ? 'llama-cpp' : 'chat'
  const p = protocol==='responses' ? plan('codex','control-sse','synthetic')
    : protocol==='json' ? plan('opencode','variant-json','synthetic')
    : plan(chat,'variant-sse','synthetic')
  const {code:wire}=examine(p,{status:200,mime:expectedMediaType(p),body})
  return {id,kind,protocol,wire,category:signals[wire][0],emptySummary:wire==='DONE_ONLY' && hasEmptySummary(fixture)}
}

function notRun(row:Side|undefined) {
  return !row || row.result==='unverified' || row.result==='unsupported'
}

type Case = Pick<ReturnType<typeof inspect>,'category'|'emptySummary'>
export function attribution({category,emptySummary}:Case,row:Row|undefined) {
  if(notRun(row)) return 'not-run'
  if(['protocol','stream','profile'].includes(category)) return 'server-malformed'
  if(row?.result==='matched') return 'consistent'
  // Zero calls is exactly what the empty summary says. Do not blame the client.
  return emptySummary && row?.observedCalls===0 ? 'server-ambiguous' : 'client-loss'
}

function snapshot(row:Row|undefined):Side {
  if(!row) return {observedCalls:null,args:'unknown',ids:'unknown',finish:'unknown',
    handling:'not-run',result:'unverified'}
  const {observedCalls,args,ids,finish,handling,result}=row
  return {observedCalls,args,ids,finish,handling,result}
}

export function classifyChange(before:Side|undefined,after:Side|undefined) {
  if(!before || !after) return before===after ? 'unchanged' : 'unverified'
  if(fields.every(k=>before[k]===after[k])) return 'unchanged'
  if(notRun(before) || notRun(after)) return 'unverified'
  if(before.result!==after.result) {
    if(after.result==='matched') return 'improved'
    if(before.result==='matched') return 'regressed'
  }
  return 'changed'
}

function find(rows:Row[],{client,version}:Pick<Row,'client'|'version'>,id:string) {
  return rows.find(r=>r.client===client && r.version===version && r.id===id)
}

export function document(rows:Row[],fixtures:Fixture[]) {
  const inputs=fixtures.map(c=>[c.id,c.protocol,c.body])
  const corpus=createHash('sha256').update(JSON.stringify(inputs)).digest('hex')
  const cases=fixtures.map(inspect)
  const summary=Object.values(clients).map(([client,version])=>{
    const counts:Record<string,number>={}
    for(const r of rows) if(r.client===client && r.version===version)
      counts[r.result]=(counts[r.result]??0)+1
    return {client,version,counts}
  })
  const changes=[]
  for(const pair of Object.values(Object.groupBy(summary,s=>s.client))) {
    if(pair?.length!==2) continue
    const [from,to]=pair
    for(const {id} of cases) {
      const before=find(rows,from,id), after=find(rows,to,id)
      const direction=classifyChange(before,after)
      if(direction!=='unchanged') changes.push({client:from.client,from:from.version,to:to.version,
        id,direction,before:snapshot(before),after:snapshot(after)})
    }
  }
  return {schema:'tct/clients-1' as const,source:'measured' as const,rows,corpus,cases,summary,changes}
}
export type Document = ReturnType<typeof document>

function table(head:string[],rows:string[][]) {
  return [head,head.map(()=>'---'),...rows].map(cells=>'| '+cells.join(' | ')+' |').join('\n')
}

export function markdown(doc:Document) {
  const {rows,corpus,cases,summary,changes}=doc
  const side=(s:Side)=>fields.map(k=>s[k]??'-').join(' / ')
  return [observations(rows),'## Wire signal and attribution','Corpus (SHA-256): '+corpus,
    table(['Case','Wire signal',...summary.map(s=>s.client+' '+s.version)],
      cases.map(c=>[c.id,c.wire,...summary.map(s=>attribution(c,find(rows,s,c.id)))])),
    '## Summary',
    table(['Client','Version','Result counts'],summary.map(s=>[s.client,s.version,
      Object.entries(s.counts).map(([result,count])=>result+': '+count).join(', ')])),
    '## Version changes','Before and after: calls / arguments / IDs / finish / handling / result.',
    table(['Client','From','To','Case','Direction','Before','After'],changes.map(c=>
      [c.client,c.from,c.to,c.id,c.direction,side(c.before),side(c.after)]))
  ].join('\n\n')
}
