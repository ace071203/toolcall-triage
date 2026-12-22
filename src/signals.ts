export const signals = {
  OK: ['pass', 'The requested calls matched this probe.'],
  HTTP: ['http', 'HTTP request was rejected. Check the status and route.'],
  TIMEOUT: ['transport', 'No complete response arrived within the request deadline.'],
  CONNECT: ['transport', 'Local connection failed or ended early.'],
  SIZE: ['transport', 'The response exceeded the diagnostic byte budget.'],
  FORMAT: ['protocol', 'Expected a supported JSON or SSE response shape.'],
  API_ERROR: ['unknown', 'An error or failed response was returned.'],
  INCOMPLETE: ['unknown', 'The model response was explicitly cut short.'],
  DONE_ONLY: ['unknown', 'Arguments appeared only at completion. Check whether the consumer reads final snapshots.'],
  END_MISSING: ['stream', 'The stream ended before its completion boundary.'],
  STREAM_ORDER: ['stream', 'A delta is out of sequence or disagrees with the final item.'],
  INDEX_COLLISION: ['stream', 'One tool index was assigned incompatible call identities.'],
  MISSING_ID: ['protocol', 'A completed tool call lacks a call ID.'],
  DUPLICATE_ID: ['protocol', 'Distinct calls share the same call ID.'],
  ARG_TYPE: ['protocol', 'Function arguments are not encoded as a string.'],
  ARG_JSON: ['protocol', 'The completed arguments do not form a JSON object.'],
  FINISH: ['protocol', 'The Chat finish reason does not match the calls.'],
  FLAT_NAME: ['profile', 'The response joined the namespace and function into a single name.'],
  MARKUP_ONLY: ['unknown', 'Text contains tool-like markup with no structured call. Never execute it.'],
  NO_CALL: ['unknown', 'No structured call was observed.'],
  UNEXPECTED: ['unknown', 'Call count, tool, namespace, or color differs from the probe.']
} as const
export type Code = keyof typeof signals
export type Observation = { http: number, code: Code }
export function observe(http: number, code: Code): Observation { return { http, code } }
// field and rule are fixed wording plus list positions, never a received value.
export class Signal extends Error {
  code: Code
  field?: string
  rule?: string
  // The request, which a saved response does not contain, decides whether this is wrong.
  unsure: boolean
  constructor(code: Code, field?: string, rule?: string, unsure = false) {
    super(code)
    this.code = code; this.field = field; this.rule = rule; this.unsure = unsure
  }
}
export function stop(code: Code, field?: string, rule?: string, unsure?: boolean): never {
  throw new Signal(code, field, rule, unsure)
}
