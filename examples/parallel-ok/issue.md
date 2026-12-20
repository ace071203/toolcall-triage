# Draft · PASS · chat · synthetic / parallel-ok

Do two requested calls retain distinct identities and complete arguments?

| Request | HTTP | Signal | Observed at | Evidence |
|---|---:|---|---|---|
| control-json | 200 | OK | pass | The requested calls matched this probe. |
| control-sse | 200 | OK | pass | The requested calls matched this probe. |
| variant-json | 200 | OK | pass | The requested calls matched this probe. |
| variant-sse | 200 | OK | pass | The requested calls matched this probe. |

All four probes passed for this profile. The full agent was not run.

- Both controls passed — yes
- Both variants diverged from passing controls — no
- JSON and SSE status or signal differed — no
- Scope — a passing sample covers this comparison only.

## Reproduction

Synthetic example for development. This is not evidence of a live provider defect.

~~~sh
node src/cli.ts demo parallel-ok
~~~

To replay only the observations, run `node src/cli.ts replay bundle.json` from the project root with the bundle path adjusted.

A profile is a controlled approximation. Review the results before sharing. No tool was executed.
