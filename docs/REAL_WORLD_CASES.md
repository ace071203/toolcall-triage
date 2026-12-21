# Public incident regressions

These are **historical reports**, not a list of defects in current releases. The suite checks what a consumer can observe in one response, not which component caused it. A closed issue is not necessarily a fix. Status notes below reflect the GitHub records reviewed for T08.

## What the evidence means

- **Captured traffic:** none. No live model, user session, private trace or production request was used.
- **Reconstructed:** the seven issue-numbered [wire fixtures](../tests/fixtures/t08/) are hand-authored reductions of published symptoms. They use new IDs, the inert `echo_color` function and invented values. They omit fields unrelated to the checks. They are not byte copies of upstream examples.
- **Synthetic:** the four `control*` files, split-point tests and in-memory CLI demos are local examples. Demos reproduce the diagnostic, not necessarily the original number of calls, packet layout or provider. They use no fixture path supplied by the user.

Run all paired cases from the checkout with Node 24.12+:

```sh
node --test tests/public-cases.test.ts
node --test tests/completion.test.ts
```

For one fixture, use e.g. `node --test --test-name-pattern=15457 tests/public-cases.test.ts`. Each numbered test checks a passing control, the reconstructed packet and a separate CLI demo. A rendered demo exits 0. To check the diagnostic exit code, save it with `--out NEW_DIR` and run `node src/cli.ts replay NEW_DIR/bundle.json`. Replay consumes recorded signals, not raw SSE.

| Report | Offline CLI command | Expected signal | Verdict / replay exit |
|---|---|---|---|
| Ollama #15457 | `node src/cli.ts demo index-conflict` | INDEX_COLLISION | FAIL / 1 |
| llama.cpp #27966 | `node src/cli.ts demo llama-reused-id` | DUPLICATE_ID | FAIL / 1 |
| LiteLLM #35663 | `node src/cli.ts demo finish-stop` | FINISH | FAIL / 1 |
| vLLM #53269 | `node src/cli.ts demo bad-json` | ARG_JSON | FAIL / 1 |
| vLLM #31437 | `node src/cli.ts demo missing-id` | MISSING_ID | FAIL / 1 |
| llama.cpp #20198 | `node src/cli.ts demo object-args` | ARG_TYPE | FAIL / 1 |
| Pydantic AI #9996 | `node src/cli.ts demo done-only` | DONE_ONLY | REVIEW / 3 |

## Chat Completions

The [OpenAI function calling guide](https://developers.openai.com/api/docs/guides/function-calling) associates fragments by tool index. Identity fields can appear only on the opening fragment. Concatenate argument text for each index before parsing. The [streaming reference](https://developers.openai.com/api/reference/resources/chat/subresources/completions/streaming-events) distinguishes tool calls from natural stops and token limits. We check one choice, inert function calls and an explicit terminal marker, not every Chat feature. [SSE dispatch](https://html.spec.whatwg.org/multipage/server-sent-events.html#event-stream-interpretation) is independent of HTTP chunk boundaries.

### 1. Two identities at one index

[Ollama #15457](https://github.com/ollama/ollama/issues/15457) reported 0.20.2 locally and 0.20.4 remotely, Linux and Windows 11, including Qwen and Gemma models. [PR #15467](https://github.com/ollama/ollama/pull/15467) merged parser changes. [#15497](https://github.com/ollama/ollama/issues/15497) separately tracks a fallback path; its open status does not prove current failure.

Compare [two calls](../tests/fixtures/t08/control-pair.sse) with [the reconstruction](../tests/fixtures/t08/ollama-15457.sse): keep different IDs but change the second index from 1 to 0. A reader could concatenate unrelated arguments. Assign one index per call across the turn, not per event. Repeating an index for fragments of **one** call is normal.

[Ollama #16212](https://github.com/ollama/ollama/issues/16212) mentioned the same symptom and a stop reason on 0.23.2 with Qwen3-Coder on Linux. The reporter [withdrew the report](https://github.com/ollama/ollama/issues/16212#issuecomment-4481072951). It is not independent confirmation or evidence for a fix. We use #15457 for indexing and a separate report for termination.

### 2. Different indices sharing one call ID

[llama.cpp #27966](https://github.com/ggml-org/llama.cpp/issues/27966) reported llama-server 0.3.0 build 40, commit `c1d0e7a`, Linux/Vulkan, Pi 0.84.4 and parallel calls. It was [closed after inactivity](https://github.com/ggml-org/llama.cpp/issues/27966#issuecomment-6244108512), not by a verified fix. Comments discuss hardware randomness; the fixture cannot establish that cause.

Keep indices 0 and 1 in the [pair](../tests/fixtures/t08/control-pair.sse), but [reuse the first ID](../tests/fixtures/t08/llama-27966.sse). Result routing becomes ambiguous even if both argument strings parse. Check ID allocation and uniqueness within a turn. The diagnostic never rewrites IDs.

### 3. A natural stop after a structured call

[LiteLLM #35663](https://github.com/BerriAI/litellm/issues/35663) reported 1.89.0, the Ollama Chat adapter and GLM-4.7-Flash. The issue was closed following a stale notice; related [PR #35782](https://github.com/BerriAI/litellm/pull/35782) was open at review. A similar [OpenAI-compatible streaming report #48716](https://github.com/BerriAI/litellm/issues/48716) was closed by [PR #49388](https://github.com/BerriAI/litellm/pull/49388). That merge alone does not verify the Ollama adapter.

Keep the [call in an earlier chunk](../tests/fixtures/t08/control.sse) and [change only the terminal reason](../tests/fixtures/t08/litellm-35663.sse) to `stop`. An adapter should track calls across the turn instead of checking only the last empty delta. This case does not cover ordinary text-only stops.

### 4. Truncated arguments presented as complete

[vLLM #53269](https://github.com/vllm-project/vllm/issues/53269) reported 0.27.0 with the OpenAI tool parser and a token cap. It was [closed as a duplicate](https://github.com/vllm-project/vllm/issues/53269#issuecomment-5370450861) of [#47903](https://github.com/vllm-project/vllm/issues/47903). [PR #46303](https://github.com/vllm-project/vllm/pull/46303) merged a streaming finish-reason change; #47903 also covers non-streaming behavior and remained open at review.

Start with the [single call](../tests/fixtures/t08/control.sse). [Cut the argument string](../tests/fixtures/t08/vllm-53269.sse) inside a value but retain a valid SSE envelope and `tool_calls`. The assembled JSON is invalid. Preserve the engine's actual termination reason: changing it to `length` gives INCOMPLETE / REVIEW instead. The synthetic demo uses two calls. Invalid JSON alone does not prove token exhaustion or identify a lost network chunk.

### 5. Only the argument fragment survives

[vLLM #31437](https://github.com/vllm-project/vllm/issues/31437) reported 0.14.0rc1.dev3 with GLM-4.7-AWQ and the glm47 parser. [PR #31438](https://github.com/vllm-project/vllm/pull/31438) merged a metadata preservation fix.

Unlike the [complete call](../tests/fixtures/t08/control.sse), [the only call-bearing event](../tests/fixtures/t08/vllm-31437.sse) has an index and arguments but no ID, type or name. Preserve initial identity when emitting buffered arguments. If an earlier event supplied the ID, omitting it on a continuation is valid; the interleaved-fragment test checks this distinction.

### 6. A decoded object where an argument string is expected

[llama.cpp #20198](https://github.com/ggml-org/llama.cpp/issues/20198) reported Linux x86-64 build 8233 (`c5a778891`) with OpenAI Python 2.21.0. [PR #20213](https://github.com/ggml-org/llama.cpp/pull/20213) merged a revert to compatible argument serialization.

Replace the [serialized JSON string](../tests/fixtures/t08/control.json) with [a nested object](../tests/fixtures/t08/llama-20198.json). Serialize once at the Chat boundary. This is a type mismatch, not malformed inner JSON. The report concerns JSON; the demo's SSE variant is additional synthetic coverage, not another reported observation.

## Responses

### 7. Arguments available only at completion

[Pydantic AI #9996](https://github.com/pydantic/pydantic-ai/issues/9996) reported Python 3.14.7, Pydantic AI 2.54.0 and OpenAI Python 3.24.0 on the Codex backend. [PR #10039](https://github.com/pydantic/pydantic-ai/pull/10039) merged snapshot handling and [#10044](https://github.com/pydantic/pydantic-ai/pull/10044) followed up on conflicting snapshots. This was a client-side report, not evidence that every provider must emit intermediate fragments.

Compare the [ordinary delta sequence](../tests/fixtures/t08/control-responses.sse) with [two reconstructed calls](../tests/fixtures/t08/pydantic-9996.sse). Each starts empty, has no argument deltas and supplies complete arguments at completion. The final output array is empty. The CLI reduces this to one call for its namespace probe. The parallel fixture tests delivery, not a two-call success contract for the codex profile.

The [Responses event reference](https://developers.openai.com/api/reference/resources/responses/streaming-events) describes finalized arguments keyed by item and output index. A delta-only consumer can lose them. Compare snapshots once per item; never append full snapshots to existing fragments. Triage reports uncertainty, does not execute or repair calls, and still rejects contradictory partial data. `npm run test:sdk` checks event visibility in a pinned Node decoder, not Pydantic AI or a real Codex session.
