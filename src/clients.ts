import recorded from './recorded.json' with { type: 'json' }

// Results saved by `npm run clients:record`. Nothing is measured here.
export { recorded }
type Row = typeof recorded.rows[number]

const short: Record<string, string> = {
  'OpenAI Node': 'Node', 'OpenAI Python': 'Python', 'Pydantic AI': 'PAI', 'Vercel AI SDK': 'Vercel'
}
function cell(r: Row): string {
  const flag = r.handling === 'warning' || r.handling === 'marked-invalid' ? '*' : ''
  return (r.result === 'matched' ? 'kept' : r.result === 'count-differs' ? r.observedCalls + '/' + r.expectedCalls
    : r.result === 'arguments-differ' ? 'args' : r.result === 'identity-differs' ? 'id'
    : r.result === 'finish-differs' ? 'finish' : r.result) + flag
}

export function clientTable(human: boolean): string {
  const pins = recorded.summary.map(({client, version}) => ({client, version,
    label: short[client] + (client === 'Pydantic AI' ? ' ' + version.split('.').slice(0, 2).join('.') : '')}))
  const head = ['Case', 'Wire signal', ...pins.map(p => p.label)]
  const body = recorded.cases.map(c => [c.id, c.wire, ...pins.map(p =>
    cell(recorded.rows.find(r => r.id === c.id && r.client === p.client && r.version === p.version)!))])
  const widths = head.map((_, i) => Math.max(...[head, ...body].map(row => row[i].length)))
  const line = (row: string[]) => {
    const cells = row.map((text, i) => text.padEnd(widths[i]))
    return human ? cells.join(' ').trimEnd() : '| ' + cells.join(' | ') + ' |'
  }
  const rule = widths.map(n => '-'.repeat(n))
  return [line(head), line(rule), ...body.map(line)].join('\n')
}

export function formatClients(human = false): string {
  const versions = recorded.summary.map(s => s.client + ' ' + s.version).join(', ')
  return [
    (human ? '' : '# ') + 'Recorded client matrix · ' + recorded.recordedOn, '',
    'Saved results from ' + recorded.platform + '. Nothing was run now.', '',
    clientTable(human), '',
    'kept      calls, arguments, IDs and finish reason match the input',
    '0/2       calls returned / calls sent',
    'args, id  arguments or a call ID were lost or changed',
    'rejected  the client raised an error',
    '*         the client warned about the call or marked it invalid', '',
    ...versions.split(', ').map(v => '- ' + v), '',
    'Kept does not mean safe to execute: a client can keep a broken call intact.',
    'Measure again from a checkout with `npm run clients`.'
  ].map((l, i, all) => !human && all[i] && /^(kept|0\/2|args,|rejected|\*) /.test(l) ? '- `' + l.replace(/ {2,}/, '` ') : l).join('\n') + '\n'
}
