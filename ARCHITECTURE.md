# Architecture · v0.1 development baseline

One TypeScript process handles each product CLI command. Data moves from a source through validation into a minimal report. The local service and its output are untrusted. No data store or agent runtime is required. The development-only client lab runs separately.

## Runtime boundaries

| Module | Input | Responsibility and output |
|---|---|---|
| [cli.ts](src/cli.ts) | Arguments or bundle path | Select one mode, execute the plan, create an optional new output folder, set exit status |
| [profiles.ts](src/profiles.ts) | Profile, slot, model | Return the endpoint path and synthetic payload. Never load the user's settings. |
| [scenarios.ts](src/scenarios.ts) | Plan and named scenario | Return a synthetic packet in memory for offline tests and demos |
| [transport.ts](src/transport.ts) | Plan and local port | POST directly to loopback, bound time and bytes, hand data to the validator and return only an observation |
| [wire.ts](src/wire.ts) | Packet and plan, or a saved body | Decode JSON or SSE, assemble one turn, classify the first mismatching field and its position |
| [inspect.ts](src/inspect.ts) | Text of a saved body | Detect the API, run the same checks without a probe, derive PASS, FAIL or REVIEW |
| [signals.ts](src/signals.ts) | Fixed enum | Associate each code with the observed boundary and auditable wording |
| [report.ts](src/report.ts) | Four validated observations | Derive a verdict, interpret control evidence, format Markdown and preserve the versioned bundle shape |
| [terminal.ts](src/terminal.ts) | Validated single run or series | Short view for an interactive terminal. Piped output keeps the Markdown from `report.ts` and `series.ts`. |
| [clients.ts](src/clients.ts) | `recorded.json`, saved by the lab | Print the recorded client matrix. Measures nothing. |
| [series.ts](src/series.ts) | Single bundle or closed series wrapper | Validate each run through the single-run validator, count verdicts and per-slot pairs, and render series Markdown |

### Five independent entry paths

1. **Demo** builds packets from authored scenarios. It shares the production validation path and never opens a socket.
2. **Doctor** uses one explicit local port. The packet lives in memory only. Each of 1–5 sequential comparisons produces four observations. An unsuccessful POST also produces a row.
3. **Replay and report** read only a small local evidence file. No request is rebuilt from an untrusted field. The same assessment function powers these three paths.
4. **Clients** prints a file shipped with the release. It takes no input and opens no connection.
5. **Inspect** reads one saved response, up to 1 MiB, and prints a position and fixed wording. The body is discarded; the result never becomes a bundle.

## Development-only client lab

The [lab CLI](checks/clients/cli.ts) runs outside the installed product. The [case definitions](checks/clients/cases.ts) declare input expectations independently of wire verdicts. A [disposable server](checks/clients/server.ts) builds each response once and checks request counts. The [Node](checks/clients/node.ts) and [Vercel](checks/clients/vercel.ts) adapters run in process; isolated [Python workers](checks/clients/consumer.py) return synthetic observations over a private pipe. The comparator publishes only bounded fields in Markdown or `tct/clients-1` JSON. This output is not a product replay bundle.

The [SDK checks](checks/sdk.test.ts) test a different boundary: decoding events does not establish what a client returns after assembling them. See the [client guide](docs/CLIENT_COMPATIBILITY.md) for the pinned versions and known differences.

## Evidence and confidence

| Observation | Defensible conclusion | What would support a stronger claim |
|---|---|---|
| Simple calls pass, namespaced calls return joined names | The named profile cannot look up the returned pair as requested | Compare the request from a pinned real client and the server's decoded item |
| Two completed tool calls share one ID | Call identity is ambiguous in the received payload | Reproduce with a versioned server or deterministic parser fixture |
| Markup appears in prose, structured call list is empty | No call reached the structured output | Compare raw tokens for the same generation with parser output in an isolated test |
| JSON works, SSE fails | That pair had different status or signals | Repeat with stable inputs, or replay the same bytes through both consumers |
| Both variants and controls fail | The variant alone cannot explain the failure | Establish route, model and basic tool support first |

Report the boundary that failed. A model, parser or client diagnosis requires independent controls. Keep `unknown` available. A stricter contract can flag a streaming variant that a particular client tolerates.

## Privacy and future integration

Raw arguments, reasoning, generated content, ID strings, HTTP bodies and CLI paths never enter the bundle schema. Since both renderers use validated enums, a remote service cannot inject free-form Markdown through this output. The host, shell and service may still log command arguments or requests. Review any environment details added by hand.

The pure series assessment reuses the single-run verdict. It checks whether each slot has just one observed (status, signal) pair across all runs. Only identical failures qualify as repeatable. Derived statistics never enter the evidence file.

For client compatibility work, use a pinned SDK against local fixtures and keep its raw exceptions private. An SDK rejecting valid wire data is separate evidence. A failed endpoint alone does not implicate the client.
