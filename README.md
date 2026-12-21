# Tool Call Triage

Compare a simple local tool call with a harder one. Inspect four observations and get a small report that you can review before filing an issue.

**Development preview** · Node.js 24.12+ · The examples and core tests need no dependency installation, API key, GPU or cloud service. SDK and package checks require development dependencies.

Continuing development? Start with the [T09 handoff and proposed next steps](docs/HANDOFF.md) and [task history](TASKS.md). The [original Korean handoff](CODEX_START.md) describes T01 only.

## Try a known failure

```sh
npm run demo
```

The sample uses one flat function and then wraps it in a namespace. The simulated server returns the combined name `lab.echo_color` instead of preserving two fields. A client expecting the pair would miss the tool.

| Probe | JSON | Stream |
|---|---|---|
| Plain function | OK | OK |
| Namespaced function | FLAT_NAME | FLAT_NAME |

The displayed `FAIL` is deliberate. The demo exits successfully because it rendered the example. See the [issue draft](examples/namespace-flat/issue.md) and [evidence](examples/namespace-flat/bundle.json).

## Inspect the other outcomes

```sh
node src/cli.ts demo parallel-ok
node src/cli.ts demo markup-only
node src/cli.ts demo index-conflict --out my-first-report
node src/cli.ts report my-first-report/bundle.json
node src/cli.ts replay examples/parallel-ok/bundle.json
node src/cli.ts --help
```

Choose a new directory under an existing parent for each saved report. The CLI reserves it before the first request. An interrupted run may leave an empty directory. `report` writes a Markdown draft to stdout. `replay` recomputes the decision from the saved observations without contacting a server. The original HTTP traffic is intentionally absent. Rerun a comparison to apply new wire checks to fresh responses. Use `--json` with `doctor`, `demo` or `replay` for the evidence alone.

## Reproduce a reported symptom offline

The [public incident guide](docs/REAL_WORLD_CASES.md) pairs seven historical reports with passing controls. Try a wrong finish reason, missing call identity or arguments that appear only at completion:

```sh
node src/cli.ts demo finish-stop
node src/cli.ts demo missing-id
node src/cli.ts demo done-only
node --test tests/public-cases.test.ts
```

The demos are synthetic. The tests also read independent JSON and SSE reconstructions, not captured traffic. Neither checks whether a current release still exhibits the symptom.

## Compare real SDKs offline

The [client compatibility lab](docs/CLIENT_COMPATIBILITY.md) compares final objects from OpenAI Node, OpenAI Python and two Pydantic AI versions. In the same completion-only reconstruction, Pydantic AI 2.54.0 retained both IDs but lost the arguments. Version 2.55.0 kept both calls intact. This is a historical comparison, not a live model claim.

After the separate development setup, run:

```sh
npm run test:clients
npm run --silent clients
npm run --silent clients -- --json
```

The matrix reports what each client returned, not whether a call should be executed. Missing Python environments are marked unverified. The product CLI and core test suite do not depend on Python.

## Try a local endpoint

This optional example assumes a running local endpoint on port 11434. Replace `YOUR_LOCAL_MODEL` with an installed model that supports tools. Pick a model served locally. A gateway may forward requests and incur charges.

```sh
node src/cli.ts doctor --agent codex --base-url http://127.0.0.1:11434/v1 --model YOUR_LOCAL_MODEL --out local-run-01
```

| Profile | What changes in the second pair |
|---|---|
| `codex` | A function is wrapped in a namespace on the Responses route |
| `opencode` | A Chat Completions request asks for a sentence before the call |
| `chat` | A Chat Completions request asks for two distinct colors in one turn |
| `llama-cpp` | Same two-color test with `parallel_tool_calls: true` set on both pairs |

These are synthetic experiments inspired by agent integration problems. No agent is started. Each comparison makes four sequential requests with 15-second deadlines. It sends a fixed prompt, one inert function declaration and your model identifier. It never executes any returned tool. Only explicit IPv4 loopback addresses in the documented form are accepted.

### llama.cpp profile

Try `node src/cli.ts demo llama-reused-id` offline. The synthetic SSE variant reports `DUPLICATE_ID`; the JSON variant and both controls pass. For a local llama-server configured for function calling with a suitable Jinja template, replace the placeholders:

```sh
node src/cli.ts doctor --agent llama-cpp --base-url http://127.0.0.1:PORT/v1 --model MODEL --runs 2
```

This profile requests parallel calls, not concurrent HTTP requests. The synthetic case is motivated by [a prior user report](https://github.com/ggml-org/llama.cpp/issues/27966), not proof of a current defect. No live llama-server was tested.

## Check whether a failure repeats

```sh
node src/cli.ts doctor --agent codex --base-url http://127.0.0.1:11434/v1 --model YOUR_LOCAL_MODEL --runs 3 --out three-runs
node src/cli.ts replay three-runs/bundle.json
node src/cli.ts report three-runs/bundle.json
```

Only `doctor` accepts `--runs`. Omit it or use `--runs 1` for the original `tct/1` output. With 2–5 runs, the same comparison repeats sequentially, including blocked runs, with no retries. Five runs mean 20 requests and can take about five minutes.

The `tct/series-1` bundle preserves all four observations per run. Markdown shows each outcome as a fraction of all runs and lists HTTP status and signal frequencies for each request slot. For example, `PASS 1/2 · FAIL 1/2 · REVIEW 0/2 · BLOCKED 0/2` means the failure occurred in one of two runs. The verdict is `INTERMITTENT`; the observations alone do not explain why.

## Limits of these comparisons

The `opencode` profile requests an introductory sentence but checks only the structured call. A pass does not show that the explanation came first or that a real OpenCode session followed that sequence.

## Interpret results

| Exit | Verdict for doctor or replay | Next step |
|---|---|---|
| 0 | PASS | Keep this run as a baseline |
| 1 | FAIL | Look at the first differing slot and the observed contract |
| 1 | REPEATABLE | Every run failed with the same HTTP status and signal in each corresponding slot |
| 2 | BLOCKED or invalid input | Check local routing, model, deadline or file format |
| 3 | INTERMITTENT | At least one run failed, but not all runs failed identically |
| 3 | REVIEW | Repeat under the same conditions before inferring a cause |

For a series, PASS and BLOCKED require unanimous results. All other combinations without a FAIL produce REVIEW.

`DONE_ONLY` means the first nonempty function arguments appeared in a Responses completion event. A consumer that reads only deltas may miss them. This warrants review, not a claim that the provider is broken. Conflicting argument snapshots still fail.

If HTTP 200 yields `FORMAT`, check the response headers as well as the body. Each probe expects one matching `Content-Type` and an uncompressed response. A duplicate media type or unsupported content encoding is rejected even when the body looks valid.

The two requests in a pair are independent model generations. A mismatch is evidence about observed behavior. It cannot identify the component responsible without more information. The experimental profiles are narrower than full clients. No live model or installed agent has been certified.

## Develop

The [comparison with related projects](docs/COMPETITIVE_ANALYSIS.md) explains why SDK final objects matter in addition to wire checks. Run `node --test checks/clients/node.test.ts` after installing the development dependencies to exercise the real Node SDK against a disposable loopback server.

```sh
node --version
npm test
```

The suite uses in-memory examples and temporary loopback servers on ephemeral ports. Run `node --test tests/transport.test.ts` for just the HTTP boundary checks. No model or server installation is required. [Live Ollama verification is deferred](docs/LOCAL-CHECK.md); mock results are not a compatibility claim.

The Node runtime strips erasable TypeScript syntax. The CLI, demo and core tests require no dependency install. For development checks only:

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run typecheck
npm run test:sdk
npm run test:pack
```

Type checking covers the source, tests and development checks without emitting files. The packaging check runs `npm pack --offline`. Its prepack hook compiles to the ignored `dist` directory. The check installs the archive in a temporary consumer, checks the file list and compares six demos through the installed command (`toolcall-triage.cmd` on Windows) with the source. The package remains private and nothing is published.

- [Behavior and file format](SPEC.md)
- [Architecture and limitations](ARCHITECTURE.md)
- [Pinned Codex source comparison and offline SDK check](docs/CODEX-COMPARISON.md)
- [Local Ollama procedure and current verification limits](docs/LOCAL-CHECK.md)
- [Synthetic index collision regression draft](docs/INDEX-COLLISION-DRAFT.md)
- [Contributor instructions](AGENTS.md) · [Claude Code entry point](CLAUDE.md)
- [Tasks and acceptance criteria](TASKS.md) · [Roadmap](ROADMAP.md)
- [Changelog](CHANGELOG.md) · Private development only; hosted checks are manual.
- [Research review in Korean](docs/DECISIONS.ko.md)
- [Baseline verification](docs/VERIFICATION.md)
- [Apache 2.0 license text](LICENSE) · Release name and distribution are pending owner review.
