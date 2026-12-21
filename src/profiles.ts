// Small, synthetic comparisons. Nothing in these declarations is executable.
export const agents = ['codex', 'opencode', 'chat', 'llama-cpp'] as const
export type Agent = typeof agents[number]
export const slots = ['control-json', 'control-sse', 'variant-json', 'variant-sse'] as const
export type Slot = typeof slots[number]
export type Plan = {
  agent: Agent
  slot: Slot
  stream: boolean
  variant: boolean
  path: '/v1/responses' | '/v1/chat/completions'
  payload: Record<string, unknown>
}

export const questions: Record<Agent, string> = {
  codex: 'Does a function under the lab namespace retain both its namespace and its name?',
  opencode: 'Does a short explanation before the call change structured tool output?',
  chat: 'Do two requested calls retain distinct identities and complete arguments?',
  'llama-cpp': 'With parallel calls enabled, do two requested calls retain distinct IDs and complete arguments?'
}

export function expectsPair(p: Plan): boolean {
  return p.variant && (p.agent === 'chat' || p.agent === 'llama-cpp')
}

const tool = {
  name: 'echo_color',
  // Do not say here that it never runs: a real model then declined to call it.
  description: 'Return a color for a local diagnostic.',
  parameters: {
    type: 'object', properties: { color: { type: 'string', enum: ['blue', 'green'] } },
    additionalProperties: false, required: ['color']
  },
  strict: true
}
const single = 'Call echo_color exactly once with color blue.'
export function plan(agent: Agent, slot: Slot, model: string): Plan {
  const stream = slot.endsWith('sse')
  const variant = slot.startsWith('variant')
  const common = { agent, slot, stream, variant }
  if (agent === 'codex') {
    const fn = { type: 'function', ...tool }
    const group = { type: 'namespace', name: 'lab', description: 'Diagnostic tools', tools: [fn] }
    return { ...common, path: '/v1/responses', payload: {
      model, input: single, tools: [variant ? group : fn], tool_choice: 'required', store: false, stream
    } }
  }
  let content = single
  if (variant) content = agent === 'opencode'
    ? 'First explain what you will do in one short sentence. ' + single
    : 'Call echo_color twice in one turn, once with blue and once with green.'
  return { ...common, path: '/v1/chat/completions', payload: {
    model, messages: [{ role: 'user', content }], tools: [{ type: 'function', function: tool }],
    tool_choice: 'required', stream,
    ...(agent === 'llama-cpp' ? {parallel_tool_calls: true} : {})
  } }
}
