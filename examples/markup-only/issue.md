# Draft · REVIEW · opencode · synthetic / markup-only

Does a short explanation before the call change structured tool output?

| Request | HTTP | Signal | Observed at | Evidence |
|---|---:|---|---|---|
| control-json | 200 | OK | pass | The requested calls matched this probe. |
| control-sse | 200 | OK | pass | The requested calls matched this probe. |
| variant-json | 200 | MARKUP_ONLY | unknown | Text contains tool-like markup with no structured call. Never execute it. |
| variant-sse | 200 | MARKUP_ONLY | unknown | Text contains tool-like markup with no structured call. Never execute it. |

Only text markers were seen. Check the template and parser against the same generation.

- Both controls passed — yes
- Both variants diverged from passing controls — yes
- JSON and SSE status or signal differed — no
- Root cause — unconfirmed. Independent generations can vary.

## Reproduction

Synthetic example for development. This is not evidence of a live provider defect.

~~~sh
node src/cli.ts demo markup-only
~~~

To replay only the observations, run `node src/cli.ts replay bundle.json` from the project root with the bundle path adjusted.

A profile is a controlled approximation. Review the results before sharing. No tool was executed.
