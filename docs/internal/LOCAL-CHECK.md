# Local verification: one installed Ollama model

**Status: completed on 2026-12-22 with the owner's approval.** Results, versions and the model are in [live validation](../LIVE_VALIDATION.md). The procedure below stays as a reference. Do not download another model or substitute a hosted one without approval.

## Prerequisites

On a service you control, confirm an already installed, local-only model advertises `tools` using [model details](https://docs.ollama.com/api/show). Do not substitute a cloud model or a forwarding gateway. The CLI does not discover endpoints or select a model. Check the [compatibility surface](https://docs.ollama.com/api/openai-compatibility) separately from the test result.

## Procedure

Replace the placeholders with the same port and local identifier in both commands. Use fresh directories under an existing, ignored `reports` directory.

```sh
node src/cli.ts doctor --agent opencode --base-url http://127.0.0.1:PORT/v1 --model MODEL --out reports/explanation
node src/cli.ts doctor --agent codex --base-url http://127.0.0.1:PORT/v1 --model MODEL --out reports/namespace
```

Each invocation starts with plain-function JSON and SSE controls on its own route. Check those rows before interpreting the explanation or namespace variant. A passing control on one route does not establish the other. If either control fails, record the baseline limitation instead of attributing a failure to the variation. Review the saved draft locally; never copy model identifiers or raw output into a commit.

## What was actually tested

The disposable servers in [the CLI tests](../../tests/cli.test.ts) return HTTP 422 for both variants on each route. Only the controls change:

| Control JSON | Control SSE | Result | Interpretation |
|---|---|---|---|
| OK | OK | FAIL / 1 | Both variants rejected after passing controls |
| HTTP 503 | HTTP 503 | BLOCKED / 2 | No HTTP 200 response |
| OK | HTTP 503 | REVIEW / 3 | A partial baseline cannot isolate the rejection |

Run `node --test --test-name-pattern="local readiness" tests/cli.test.ts` to repeat these checks. They use synthetic responses and never contact Ollama.
