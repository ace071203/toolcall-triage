# Development preview · verification

For the latest combined local checks, see the [T09 handoff baseline](HANDOFF.md#verification-baseline). Counts below are historical snapshots, not additive.

## Original baseline · T00

Local baseline checked on 2026-12-21 with Node 24.24.0 on Linux. The source files run with the built-in Node TypeScript loader.

| Test group | Checks | Scope |
|---|---:|---|
| [Engine](../../tests/engine.test.ts) | 29 | 12 generated cases, three checked-in report pairs, one-factor comparisons, SSE boundaries, argument ambiguity, decisions and strict imports |
| [CLI](../../tests/cli.test.ts) | 7 | Three loopback profiles, JSON and stream delivery, export and replay, error privacy, redirects, byte and time budgets, directory collision |
| Total | 36 | All passed locally |

## T01 · repeated comparisons

On Windows with Node 24.19.0, `npm test` passed the 36 baseline tests before T01. The first new CLI tests produced nine failures before implementation. The final suite passed 48 tests (29 engine, 19 CLI). `npm run demo` retained the expected `FAIL / FLAT_NAME` and exit 0; replay of the checked-in failure exited 1.

With synthetic responses on a disposable loopback server, the original doctor, the updated default and `--runs 1` produced byte-identical stdout, evidence and issue drafts for the namespace failure. Five identical failures produced 20 ordered POSTs, one outstanding request at most, and `REPEATABLE` (exit 1). A pass followed by a failure produced `INTERMITTENT` (exit 3). Replay and report reproduced the summary without additional requests.

## Repeat

```sh
npm test
npm run demo
node src/cli.ts report examples/namespace-flat/bundle.json
node src/cli.ts replay examples/parallel-ok/bundle.json
```

A synthetic failure shown by the demo is expected. The CLI tests launch temporary HTTP servers on `127.0.0.1` with operating-system-assigned ports. Demo and replay require no socket. Test data includes fabricated markers to catch accidental exposure through exported files, standard output and error paths.

## T02–T06 · private development review

The earlier counts describe historical baselines. The core suite at T06 covered 54 cases. Development checks are separate: TypeScript 5.9.3 in strict no-emit mode, four offline SDK/profile checks and a temporary compiled offline install. The CLI and core tests do not import the SDK. The hosted workflow is manual and was not run.

- [Source review and synthetic SDK comparison](CODEX-COMPARISON.md): the tested component is an SSE decoder, not a full agent.
- [Local Ollama procedure](LOCAL-CHECK.md): the owner deferred a live run without downloading a model. No model output was used.
- [Index collision draft](INDEX-COLLISION-DRAFT.md): focused consumer test only, no upstream posting.
- [llama.cpp user report](https://github.com/ggml-org/llama.cpp/issues/27966): selected because it describes two streamed identities under parallel calling. The [server option](https://github.com/ggml-org/llama.cpp/blob/07fd344e190e8ff149f62648f70cabeefe08a1c7/tools/server/README.md#L1524) and [request parser](https://github.com/ggml-org/llama.cpp/blob/07fd344e190e8ff149f62648f70cabeefe08a1c7/tools/server/server-common.cpp#L1648-L1652) support an explicit flag. Only synthetic and disposable HTTP tests were run, not llama-server.

### HTTP regression checks

On Windows with Node 24.19.0 the expanded core suite covers 64 cases. The [transport suite](../../tests/transport.test.ts) uses a shared [disposable loopback server](../../tests/loopback.ts). Before the fix, a valid body with duplicate media types or an unsupported content encoding could pass. Wrong media types could also yield TIMEOUT if the body stalled. All three now yield FORMAT for HTTP 200. The CLI regression checks that the saved draft and offline replay retain the diagnosis without copying synthetic secret or path markers.

### Historical package review before T07

`toolcall-triage` is a working name. Registry and trademark clearance remain unverified. The repository contains the Apache 2.0 license text; owner approval and any required notices remain release gates. The package stays private. The offline `npm pack --dry-run --json --ignore-scripts` preview contains eight runtime sources plus the manifest, README, SPEC, CHANGELOG and LICENSE. It excludes local notes, development checks and fixtures. The compiled smoke test is a separate development artifact, not a release.

## T07 · Windows review

Node 24.19.0 and npm 11.17.0 on Windows. The starting revision already included the HTTP regressions above. Ten of the 14 proposed checks failed before the fix. Review exposed three further false passes: a message completion without an addition, an ID change in the final summary, and a missing message. The final core suite covers 84 cases (64 previous, 14 proposed and six additional). The four offline SDK/profile checks and strict TypeScript check are separate.

- `npm test`: with five runs, an existing directory, existing file or missing parent produced exit 2 and zero POSTs each. Invalid arguments did not reserve a directory. A synthetic incomplete call produced REVIEW, exit 3, both live on loopback and in offline replay.
- `npm run demo`: the intentional namespace failure still exits 0.
- `npm run test:pack`: packed the compiled CLI and installed the actual tarball offline with install scripts disabled. The 13 installed package files were eight JavaScript modules, the manifest, README, SPEC, CHANGELOG and LICENSE. The local Windows `.cmd` shim produced byte-identical output to the source for `healthy`, `namespace-flat` and `llama-reused-id`.

No live model, remote CI, external issue submission or package publication was involved.

## T08 · Offline incident regressions

Windows, Node 24.19.0, npm 11.17.0. The starting point was T07 (`6326dcc`): 84 core tests and four offline SDK/profile tests. Two of the three new completion tests initially failed. The second round of tests exposed three missing CLI scenarios. No existing check was dropped. The [case guide](../REAL_WORLD_CASES.md) lists the historical sources and what each comparison can establish.

| Command | Local result |
|---|---|
| `npm test` | 102 passed, including loopback, seven paired reconstructions, split points and offline replay/report. |
| `npm run test:sdk` | Five passed. The pinned Node decoder saw two finalized argument snapshots, zero argument deltas and an empty final output list in the #9996 reconstruction. |
| `npm run typecheck` | Strict TypeScript 5.9.3 check passed separately from the Node test runner. |
| `npm run test:pack` | Offline installation: 13 package files, no fixtures. Six Windows shim demos matched the source byte for byte. |
| `npm run demo` | Intentional FAIL / FLAT_NAME, exit 0. The output matched T07. |

Compared all 13 existing demos with T07 in both Markdown and JSON (26 identical outputs). Review also checked that a nonempty argument snapshot followed by an empty item fails with `STREAM_ORDER`, not a JSON parse error. Empty Chat arguments never pass, and an empty Responses summary cannot hide a mixture of ordinary and snapshot-only calls. A consistent completion-only stream now warrants REVIEW, not a stream-order failure.

These checks used no captures, live model, agent session, remote workflow or upstream submission. They do not run the Python consumer from #9996 or verify a current provider release. T04 remains deferred.

## T09 · Real consumer comparison

Windows, Node 24.19.0, npm 11.17.0, Python 3.11.9. Baseline `2c493d8` passed 102 core tests and five offline SDK/profile tests. The new tests failed before the comparison modules existed. The first Python setup exposed an incompatible 3.24.0 SDK pin. Both isolated installations were checked with `pip check` and the shared pins were verified with `pip install --no-index` against the installed packages.

- `npm test`: 102 passed. `npm run test:sdk`: five passed. Neither depends on the Python environments.
- `npm run test:clients`: five additional tests passed. The [client comparison](../CLIENT_COMPATIBILITY.md) covers 15 fixed inputs × four pinned configurations. The 60 observations are not 60 additional unit tests. Rejection is different from zero calls. The missing-environment test checks exit 3 and constant diagnostics without private markers.
- `npm run typecheck`: TypeScript 5.9.3 passed separately. `npm run test:pack`: the 13-file package excluded the development harness and six installed demos matched the source. `npm run demo`: intentional FAIL / FLAT_NAME, exit 0.

Review found that literal finish-label comparisons would flag normal Pydantic mappings. We retained the original labels and compared their equivalents. An additional control changed only the summary in the completion-only reconstruction. A request-count check rejects fabricated rows, and the public renderer rejects unknown worker statuses. No upstream SDK was changed. Vercel AI SDK and LangChain were source reviews only. T04 remains deferred; no live inference, remote CI or publication.

## T11 · Pre-publication review

Claude and Codex (`gpt-6.3-astra`) reviewed commit `1919277` separately. Codex changed no files. Every finding was reproduced or traced in code before the fix. Regression tests were written first in [t11.test.ts](../../tests/t11.test.ts) and the lab tests.

| Severity | Finding | Found by | Fix |
|---|---|---|---|
| High | An empty server summary was reported as client loss | Codex | `server-ambiguous` when the client returns zero calls |
| High | Untyped calls, a wrong role, mixed response IDs and extra summary items passed | Codex | Stricter checks |
| High | A closed output pipe printed a stack with local paths | Both | Stream error handler |
| High | An empty `id` in later deltas was reported as `INDEX_COLLISION`; the OpenAI Node SDK rebuilt the call | Claude | Treated as omitted |
| Medium | A chunk with no choices was `FORMAT` | Claude | Ignored |
| Medium | Startup proxy settings could route lab traffic to a proxy | Codex | Refused before connecting |
| Medium | `--out` could reserve one folder and write to another on POSIX | Codex | Resolve once after creation |
| Low | Evidence size was checked before, not during, the read | Codex | One bounded read |
| Low | More than 2000 headers could hide a duplicate `Content-Type` | Codex | No count limit; the byte limit remains |
| Low | Vercel argument formatting could look like a loss; no recorded row was affected | Codex | Compare values |
| Low | The corpus was read again after measuring | Codex | One snapshot |

A second Codex review of `b525079` found four problems in these fixes. All were reproduced and corrected.

- Claude had also accepted an empty `type`, `name` and `role`, after testing the SDK without the strict tool that the profile really sends. With it, the OpenAI Node SDK rejects the empty type and name, and the Vercel provider rejects the empty type and role. They are `FORMAT` now, and an SDK test uses the real request.
- The proxy guard compared flag text and missed `--use_env_proxy`. It now reads Node's resulting state. A test counts connections to a temporary proxy.
- An empty role in Chat JSON, and an empty or numeric Responses ID, still passed.

The two-review limit was reached, so these last corrections were checked by tests and by Claude, not by a third Codex review. One gap remains untested: no test would notice if the lab CLI itself went back to building the corpus twice.

Severities are ours. The 75 recorded observations did not change. The validator processed 96,000 mutated bodies without a crash, and 1 MiB hostile bodies finished within 100 ms. `npm audit` reported no known vulnerability on 2026-12-22, and all 36 development packages carry permissive licenses with no install scripts. Tracked files and Git history contained no credential pattern.

Deliberately strict: a null `delta`, or an empty `finish_reason` before the last chunk, still fails although some SDKs tolerate them.

## T12 and T13 · Release candidate 0.1.0

| Check | Windows, Node 24.19.0 | Ubuntu on WSL 2, Node 24.22.0 |
|---|---|---|
| `npm test` | 116 passed, one Linux-only test skipped | 117 passed |
| `npm run typecheck`, `npm run demo` | Passed | Passed |
| `npm run test:sdk` | Six passed | Six passed |
| `npm run test:pack` | Offline install of the real tarball, 16 files | Same |
| `npm run test:clients` | 13 passed, 75 observations | Not run: no Python environments |

The issue forms parse as YAML with unique field IDs; GitHub itself has not rendered them. The npm registry returned 404 for `toolcall-triage` on 2026-12-22. The manual workflow was read, not run. macOS, a live model and a full agent session remain untested. The package is still `private`, and nothing was published, tagged or submitted elsewhere.

## T04 · Live local server

Completed after the 0.1.0 candidate was prepared. [Live validation](../LIVE_VALIDATION.md) holds the method and results. It replaces the statement above that a live model remains untested; macOS, a full agent session and the hosted workflow still are.

The validator change, the probe text, `--timeout` and their tests were made by Claude. Codex did not review them. Final local checks: 121 core tests passed on Windows with one Linux-only skip, 122 on Ubuntu; seven SDK checks and the package check passed on both; 13 client lab checks passed on Windows with 75 unchanged observations.

An external review patch then tightened the text part lifecycle. Claude reviewed it before applying: the new tests fail on the previous validator, and 176 recorded live responses kept their signals. In a comparison with the Node and Vercel SDKs, both accepted a delta after completion that this validator rejects, so those rules are stricter than the tested clients. Local checks after the patch: 122 core tests on Windows with one Linux-only skip, 123 on Ubuntu; the other counts are unchanged.

## Inspect and null fields · 2026-12-22

Written by Claude after an outside review of 0.1.0. The new tests failed before the change. The review of this work is recorded below.

- **Validator unchanged except for the null fix, before the review.** The previous and the new validator ran on 450,000 mutated bodies built from the demo scenarios and the T08 fixtures. They differed in 233 cases. In each one the new signal was `FORMAT` and the body contained a `null` type or name.
- **Real responses.** All 176 recorded Ollama responses were passed to `inspect`. The 30 Responses streams that OpenAI Node rejects gave `STREAM_ORDER` at `summary_index`, the field that the earlier manual analysis had found. Complete calls gave PASS and answers without a call gave REVIEW.
- **Null fields.** OpenAI Node 7.80.0 rejected a `null` type or name in a later delta for a strict tool and accepted both without one. Vercel AI SDK 7.1.17 accepted both.
- **Not verified:** saved responses from servers other than Ollama, and macOS.

### Independent review of 0.2.0

Codex (`gpt-6.3-astra`, effort high) reviewed `inspect` in disposable clones and changed no project files. Claude wrote a failing test for each confirmed defect before the fix.

| Reviewed | Result | Outcome |
|---|---|---|
| `cff6e52` | Stopped at a usage limit before its conclusion. Its recorded probes showed a printed `output_index`, misread events with several data lines, and wrong verdicts for several choices, background responses, custom calls and a numeric response ID. | Fixed in `33cee35` |
| `33cee35` | Not ready: 13 findings, among them an object as `status` that stopped `doctor`. | `dd5e66e`. One was settled in the specification: the pinned OpenAI Node and Vercel clients accept a `null` role in a complete message. |
| `dd5e66e` | Not ready: the 13 were resolved, seven new ones, none in `doctor`. | Fixed in `058ee5f` |
| `058ee5f` | Ready: the seven were resolved. One low finding, a wrong position for a missing finish reason. | Fixed afterwards, checked by its test only |

- **`doctor` against 0.1.0.** Claude compared the validators on 1,522,171 mutated bodies while the findings were fixed, and Codex on 23,880 of its own at `058ee5f`. Every difference is one of the fixes in the [changelog](../../CHANGELOG.md).
- **Commands against 0.1.0.** 165 runs of the published and the new package, with evidence written by 0.1.0 and a loopback server, differed only in the help and in the list of commands in one error message.
- **Installed package.** The packed 0.2.0 was installed by `npx` from a loopback registry with an empty cache on Windows and Ubuntu, and `inspect` was run for each exit code.

## Original baseline boundaries

No live model, actual agent session, authenticated request or vendor SDK was used. Only the minimal application-specific contract was exercised. The Node runtime did not run a TypeScript type checker. GitHub-hosted workflows and registry availability were not tested. No artifact has been submitted to an upstream project.
