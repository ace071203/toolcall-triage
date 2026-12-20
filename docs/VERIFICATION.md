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

## Boundaries

No live model, actual agent session, authenticated request or vendor SDK was used. Only the minimal application-specific contract was exercised. The Node runtime did not run a TypeScript type checker. GitHub-hosted workflows and registry availability were not tested. No artifact has been submitted to an upstream project.
