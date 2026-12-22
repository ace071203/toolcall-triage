# Live validation

On 2026-12-22 `doctor` ran against one real local server and one small model. The run exposed a false `OK`, a misleading tool description and a fixed deadline that was too short for this computer. It also recorded a server stream that a pinned SDK rejects. Failed and uncertain results are kept here as they were.

## Setup

| Part | Value |
|---|---|
| Server | Ollama 0.40.22 on Windows 11, `127.0.0.1` only |
| Model | `qwen3:1.7b`, Q4_K_M, local, tools and thinking supported |
| Hardware | Intel Core 5 120U, 16 GB memory, CPU only |
| Requests | 188 model requests, one at a time. No cloud model or paid service. |

The model is not part of this repository. Raw responses were recorded by a small loopback relay outside the repository and are not published, because they contain model text.

## Recorded results at the end of the live experiment

Five runs per profile, `--timeout 120`:

| Profile | Verdict | JSON control | Stream control | JSON variant | Stream variant |
|---|---|---|---|---|---|
| `chat`, two calls in one turn | PASS | 5/5 OK | 5/5 OK | 5/5 OK | 5/5 OK |
| `opencode`, sentence before the call | PASS | 5/5 OK | 5/5 OK | 5/5 OK | 5/5 OK |
| `llama-cpp`, parallel flag | PASS | 5/5 OK | 5/5 OK | 5/5 OK | 5/5 OK |
| `codex`, namespace on Responses | **REPEATABLE failure** | 5/5 OK | 5/5 `STREAM_ORDER` | 5/5 `NO_CALL` | 5/5 `STREAM_ORDER` |

The first three rows were measured before the last validator fix, which only affects Responses streams. The `codex` row was measured again after it. An external review later made the text part rules stricter. All 176 complete recorded responses were replayed through that version and kept their signals; the model was not run again.

Without a usable model the server was also diagnosed correctly: an unknown model (HTTP 404), a model without tool support (HTTP 400) and a closed port all gave `BLOCKED`, exit 2.

## What the server did

These are observations of one version. They were not reported upstream, and a later version may differ.

1. **Reasoning text starts without its opening event.** Responses streams sent `response.reasoning_summary_text.delta` without `response.reasoning_summary_part.added`. The stream helper in OpenAI Node 7.80.0 rejected all 10 recorded streams we replayed, including plain function calls that were otherwise complete. Adding that one event to a recorded stream made it work. Vercel AI SDK 7.1.17 accepted all of them.
2. **No structured call was visible with a namespace.** The model's reasoning said it would call the function, but the response had neither a call nor text. In every stream, 24 output tokens were not visible anywhere, the same number as in the matching control, where they were the call. This suggests that the model wrote the call and the server dropped it. We did not read the server's source, so this is an inference.

Chat Completions had neither problem: both SDKs returned the expected calls for all 60 recorded responses.

## What was wrong in this tool

| Problem | How it showed | Fix |
|---|---|---|
| **False `OK`.** Unopened text parts in a Responses stream were ignored. | The validator said `OK`, a pinned SDK raised an error. | `STREAM_ORDER`. This made the verdict stricter. |
| **The probe discouraged the call.** Its tool description said the function is never executed. | One of 80 answers quoted that sentence as the reason not to call. | The sentence is gone. |
| **The 15 s deadline was fixed.** | Five of the first 84 requests timed out, including the first one, which had to load the model. | `--timeout 1-600`, and a hint in the terminal view. The default is still 15 s. |

Each fix has a regression test in [live.test.ts](../tests/live.test.ts) or [sdk.test.ts](../checks/sdk.test.ts).

## How the verdicts were checked

- A separate Python script read every recorded response and predicted the signal. It agreed with the CLI in 80 of 80 cases before the fixes, 80 of 80 after the first two, and 20 of 20 for the final `codex` runs.
- **That agreement was not enough.** The script had the same blind spot as the validator. The false `OK` appeared only when the recorded responses went through real SDKs.
- One real two-call stream was damaged in seven ways: duplicate ID, missing ID, reused index, missing terminator, wrong finish reason, cut arguments and a cut frame. Each gave the expected signal.

## Model limit, server behavior or tool error?

| Observation | Attributed to | Why |
|---|---|---|
| Timeouts | Slow CPU and the fixed deadline | The same requests finished with a longer deadline. The slowest took 15.7 s, while loading. |
| One missing call in `chat` | Model, prompted by our wording | The model explained its refusal. It did not recur in 20 later requests, which is too few to prove the cause. |
| No call with a namespace | Unresolved | Token counts alone cannot establish what the model emitted |
| Rejected Responses streams | Server | One missing event explains it |
| `OK` for those streams | This tool | Fixed |

## Limits

- One server version, one small model, one computer. Nothing here ranks models or servers.
- In the `opencode` profile the model wrote a sentence before the call in only 5 of 10 variant answers. `OK` confirms the call, not that the sentence was there.
- Codex, OpenCode and other agents were not run. The Python SDKs did not read the live responses.
- Five runs can miss a rare failure.

## Repeat it

```sh
ollama pull qwen3:1.7b
node src/cli.ts doctor --agent codex --base-url http://127.0.0.1:11434/v1 --model qwen3:1.7b --runs 5 --timeout 120
```

Generated text varies, so counts can differ.
