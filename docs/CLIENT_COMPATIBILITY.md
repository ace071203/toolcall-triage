# Cross-client compatibility lab

When the same response reaches two clients, do they return the same calls? This lab compares **final objects**, not just decoded events.

## Recorded or measured now

| | Recorded | Measured now |
|---|---|---|
| Command | `toolcall-triage clients`, or `node src/cli.ts clients` in a checkout | `npm run clients` in a checkout |
| Needs | Node.js only, works offline | The development setup below |
| Shows | Results saved with this release, with date and platform | Results from the SDKs on your machine |
| JSON | `source: "recorded"` | `source: "measured"` |

`npm run clients:record` measures again and replaces the saved file. It refuses to save an incomplete run. The test suite fails when a new measurement differs from the saved one, and `corpus` shows whether the inputs changed.

## Run it

After the development setup, these commands need no network beyond a disposable IPv4 loopback server:

```sh
npm run test:clients
npm run --silent clients
npm run --silent clients -- --json
```

The second command writes Markdown to stdout. The third writes a single JSON document. It also lists the wire signal of each input, who lost the information, a summary per client and the changes between two versions of one client. Use shell redirection to keep a local copy. Use `--silent` to omit npm's own banner. Direct equivalents are `node checks/clients/cli.ts` and `node checks/clients/cli.ts --json`. No key, endpoint, model or fixture path is accepted. This is **not** a mode of `doctor` or `replay`.

### Development setup

Tested on Windows with Node 24.19.0 and Python 3.11.9. Install the locked Node dev packages and two isolated Python environments. The following PowerShell setup downloads only development dependencies. Use fresh directories, not a shared Python installation.

```powershell
npm ci --ignore-scripts --no-audit --no-fund
$root = Join-Path $env:LOCALAPPDATA 'ToolCallTriage\T09'
foreach ($version in '2.54.0','2.55.0') {
  $dir = Join-Path $root $version
  python -m venv $dir
  $py = Join-Path $dir 'Scripts\python.exe'
  & $py -m pip install --only-binary=:all: -r checks/clients/requirements.txt "pydantic-ai-slim[openai]==$version" "pydantic-graph==$version"
  & $py -m pip check
}
```

The shared [requirements](../checks/clients/requirements.txt) pin OpenAI Python 3.26.0 and common packages. The two versioned packages change together. Set `TCT_CLIENT_ENVS` to override the **parent** directory. Without LOCALAPPDATA the default parent is `~/.local/share/ToolCallTriage/T09`, with `bin/python` under each version on Unix. Only Windows was exercised. No Python environment is needed for `npm test`, `npm run test:sdk`, the Node-only check or the installed product.

Exit 0 means a complete comparison, **not** that every client matched. Missing virtual environments produce `unverified` rows and exit 3. The Python SDK baseline is run from the 2.55.0 environment. Bad flags, a wrong installed version or a harness failure give a constant error and exit 2. The regression suite requires all five configurations, including known differences.

## What was actually exercised

| Client | Consumer boundary |
|---|---|
| OpenAI Node 7.80.0 | Chat JSON `create`, [Chat streaming](https://github.com/openai/openai-node/blob/b7d62899bfaf7beb84ce1e595a75d78e67ea0ef1/src/lib/ChatCompletionStream.ts) through `finalChatCompletion()`, [Responses](https://github.com/openai/openai-node/blob/b7d62899bfaf7beb84ce1e595a75d78e67ea0ef1/src/lib/responses/ResponseStream.ts) through `finalResponse()`. |
| OpenAI Python 3.26.0 | Async Chat JSON `create`, [Chat streaming](https://github.com/openai/openai-python/blob/4e152cdefe1844c2d5d78653310e9b9c0195c44e/src/openai/lib/streaming/chat/_completions.py) through `get_final_completion()`, [Responses](https://github.com/openai/openai-python/blob/4e152cdefe1844c2d5d78653310e9b9c0195c44e/src/openai/lib/streaming/responses/_responses.py) through `get_final_response()`. |
| Pydantic AI [2.54.0](https://github.com/pydantic/pydantic-ai/blob/v2.54.0/pydantic_ai_slim/pydantic_ai/models/openai.py#L4473) and [2.55.0](https://github.com/pydantic/pydantic-ai/blob/v2.55.0/pydantic_ai_slim/pydantic_ai/models/openai.py#L4832) | Real `OpenAIChatModel` and `OpenAIResponsesModel` over the same OpenAI Python version. Call `request` for JSON or drain `request_stream` and read `get().tool_calls`. No agent, handler, retries or tool execution. |
| Vercel AI SDK [7.1.17](https://www.npmjs.com/package/ai/v/7.1.17) with `@ai-sdk/openai` 4.0.143 | Real OpenAI provider for Chat and Responses. `generateText` for JSON, `streamText` drained to the end for streams, then `toolCalls`. The tool has a schema and no `execute` function. |

The Vercel SDK returns accepted arguments as a parsed object, so the lab serializes them again before comparing. Whitespace differences would therefore be invisible. Arguments it cannot parse stay a raw string and the call is marked `invalid`; the lab records that as `marked-invalid`.

**Reviewed but not run:** the [LangChain OpenAI integration](https://github.com/langchain-ai/langchain/blob/bb9a49069fb65ec02701e3b1daae607ffea67172/libs/partners/openai/langchain_openai/chat_models/base.py) also represents invalid calls separately. A fair follow-up must examine both collections. It is not declared unsupported.

## Controls and evidence

The [fixture builder](../checks/clients/cases.ts) reads all eleven [T08 reductions and controls](REAL_WORLD_CASES.md) and adds four synthetic variations. These are not captures. The original files stay unchanged. T08 deliberately omitted fields irrelevant to its wire checks. We add a shared minimal SDK envelope: object and message metadata, the assistant role, a Responses creation event, sequence numbers and a `completed` status on finished Responses items. The Vercel provider validates that status; without it even a correct control was rejected, which was our omission and not a client defect. Adding it changed no other client's result. We keep the incident's argument fragments, identity, indices, finish reason and summary. This is a comparison of the **enveloped** input, not a claim that the original minimal file is a complete API exchange.

Each body is built once before the [server](../checks/clients/server.ts) starts. All consumers receive the same body for that case, not identical outgoing requests or guaranteed TCP packet boundaries. Only fixed POST routes on an ephemeral loopback port are served. The number of requests per case must equal the number of measured rows. No traffic is recorded or forwarded. The private worker pipe carries synthetic fields to the comparator, never into the rendered matrix.

## Observed results

These are observations of the pinned versions, not claims about later releases. Each column ran all 15 inputs. The Vercel results are listed separately below. “Kept” refers to supplied values, even when malformed.

| Input | Node 7.80.0 | Python 3.26.0 | Pydantic AI 2.54.0 | Pydantic AI 2.55.0 |
|---|---|---|---|---|
| Four T08 controls: Chat JSON, single and parallel SSE, split Responses | All matched | All matched | All matched | All matched |
| Ollama #15457: two identities, one index | 1 call | 1 call | 1 call | 1 call |
| llama.cpp #27966: same ID at two indices | Duplicate kept | Duplicate kept | Duplicate kept | Duplicate kept |
| LiteLLM #35663: call followed by stop | Kept stop | Kept stop | Kept stop | Kept stop |
| vLLM #53269: truncated JSON string | Kept fragment | Kept fragment | Kept fragment | Kept fragment |
| vLLM #31437: missing identity | Exception | 1 call, no ID | 0 calls | 0 calls |
| llama.cpp #20198: object instead of string | Kept object | Kept object | Exception | Exception |
| Pydantic AI #9996: only completion has arguments, empty summary | 0 calls | 0 calls | 2 IDs, no arguments | Both complete |
| Synthetic: item completion alone, empty summary | 0 calls | 0 calls | 2 IDs, no arguments | Both complete |
| Synthetic: #9996 with full summary | Both complete | Both complete | 2 IDs, no arguments | Both complete |
| Synthetic: interleaved fragments, reverse completion order | Both complete | Both complete | Both complete | Both complete |
| Synthetic: delta disagrees with final snapshot | Final value | Final value | Streamed value | Streamed value, warning |

### Vercel AI SDK 7.1.17

| Input | Result |
|---|---|
| Four controls, interleaved fragments, LiteLLM #35663 | All matched; the plain `stop` stays visible |
| Ollama #15457: two identities, one index | Both calls kept. The other four setups return one. |
| llama.cpp #27966: same ID at two indices | Both calls kept, and the second gets a newly generated ID |
| vLLM #53269: truncated JSON string | Fragment kept and marked invalid |
| vLLM #31437, llama.cpp #20198 | Rejected with an error |
| Pydantic AI #9996 and its two variations | Both calls complete |
| Delta disagrees with final snapshot | Final value |

A new ID avoids a clash inside the client, but a server that expects the original ID will not recognize it. A different result is not automatically a better one.

### Why the extra controls matter

[Pydantic AI #9996](https://github.com/pydantic/pydantic-ai/issues/9996) describes final-only arguments. [PR #10039](https://github.com/pydantic/pydantic-ai/pull/10039) introduced snapshot handling; [PR #10044](https://github.com/pydantic/pydantic-ai/pull/10044) kept conflicting streamed values instead of starting another part. Both merged before the 2.55.0 comparison. This is a release comparison, not a test of each intermediate commit. The original report used Python 3.14.7 and OpenAI Python 3.24.0. The 2.55.0 extra requires at least 3.26.0, so both test environments use that version instead.

Filling only the final summary changed both SDK final objects from zero to two calls. It did **not** restore arguments in Pydantic AI 2.54.0. A consumer of individual events may see information absent from a final object. The existing decoder test observes both snapshots. Do not infer that a decoder dropped events, or that a provider currently has the historical defect.

## Reading a row

Expectations are declared from the input, not imported from the diagnostic engine. Call count and ordered ID/argument pairing are compared independently. A repeated argument string is distinguished from an empty argument or a changed value. Matching the conflicting snapshot is shown separately from retaining the delta. A duplicate ID or invalid fragment can be faithfully carried through: **matched does not mean safe to execute**. No schema validation or tool routing is inferred.

Pydantic's Chat `tool_call` corresponds to `tool_calls`; its Responses `stop` corresponds to completed status. The matrix displays the actual label and accounts for these mappings when comparing. An ordinary Chat `stop` stays visible. A rejection records an exception, not a fabricated zero count. A warning is recorded without its text. See the [output contract](../SPEC.md#client-comparison) for the fields and status vocabulary.
