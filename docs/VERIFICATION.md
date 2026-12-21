# Development preview · verification

Local baseline checked on 2026-12-21 with Node 24.24.0 on Linux. The source files run with the built-in Node TypeScript loader.

| Test group | Checks | Scope |
|---|---:|---|
| [Engine](../tests/engine.test.ts) | 29 | 12 generated cases, three checked-in report pairs, one-factor comparisons, SSE boundaries, argument ambiguity, decisions and strict imports |
| [CLI](../tests/cli.test.ts) | 7 | Three loopback profiles, JSON and stream delivery, export and replay, error privacy, redirects, byte and time budgets, directory collision |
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

On Windows with Node 24.19.0 the expanded core suite covers 64 cases. The [transport suite](../tests/transport.test.ts) uses a shared [disposable loopback server](../tests/loopback.ts). Before the fix, a valid body with duplicate media types or an unsupported content encoding could pass. Wrong media types could also yield TIMEOUT if the body stalled. All three now yield FORMAT for HTTP 200. The CLI regression checks that the saved draft and offline replay retain the diagnosis without copying synthetic secret or path markers.

### Historical package review before T07

`toolcall-triage` is a working name. Registry and trademark clearance remain unverified. The repository contains the Apache 2.0 license text; owner approval and any required notices remain release gates. The package stays private. The offline `npm pack --dry-run --json --ignore-scripts` preview contains eight runtime sources plus the manifest, README, SPEC, CHANGELOG and LICENSE. It excludes local notes, development checks and fixtures. The compiled smoke test is a separate development artifact, not a release.

## T07 · Windows review

Node 24.19.0 and npm 11.17.0 on Windows. The starting revision already included the HTTP regressions above. Ten of the 14 proposed checks failed before the fix. Review exposed three further false passes: a message completion without an addition, an ID change in the final summary, and a missing message. The final core suite covers 84 cases (64 previous, 14 proposed and six additional). The four offline SDK/profile checks and strict TypeScript check are separate.

- `npm test`: with five runs, an existing directory, existing file or missing parent produced exit 2 and zero POSTs each. Invalid arguments did not reserve a directory. A synthetic incomplete call produced REVIEW, exit 3, both live on loopback and in offline replay.
- `npm run demo`: the intentional namespace failure still exits 0.
- `npm run test:pack`: packed the compiled CLI and installed the actual tarball offline with install scripts disabled. The 13 installed package files were eight JavaScript modules, the manifest, README, SPEC, CHANGELOG and LICENSE. The local Windows `.cmd` shim produced byte-identical output to the source for `healthy`, `namespace-flat` and `llama-reused-id`.

No live model, remote CI, external issue submission or package publication was involved.

## Original baseline boundaries

No live model, actual agent session, authenticated request or vendor SDK was used. Only the minimal application-specific contract was exercised. The Node runtime did not run a TypeScript type checker. GitHub-hosted workflows and registry availability were not tested. No artifact has been submitted to an upstream project.
