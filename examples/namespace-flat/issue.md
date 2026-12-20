# Draft · FAIL · codex · synthetic / namespace-flat

Does a function under the lab namespace retain both its namespace and its name?

| Request | HTTP | Signal | Observed at | Evidence |
|---|---:|---|---|---|
| control-json | 200 | OK | pass | The requested calls matched this probe. |
| control-sse | 200 | OK | pass | The requested calls matched this probe. |
| variant-json | 200 | FLAT_NAME | profile | The response joined the namespace and function into a single name. |
| variant-sse | 200 | FLAT_NAME | profile | The response joined the namespace and function into a single name. |

Namespace and function name were flattened. Compare the response with the client lookup keys.

- Both controls passed — yes
- Both variants diverged from passing controls — yes
- JSON and SSE status or signal differed — no
- Root cause — unconfirmed. Independent generations can vary.

## Reproduction

Synthetic example for development. This is not evidence of a live provider defect.

~~~sh
node src/cli.ts demo namespace-flat
~~~

To replay only the observations, run `node src/cli.ts replay bundle.json` from the project root with the bundle path adjusted.

A profile is a controlled approximation. Review the results before sharing. No tool was executed.
