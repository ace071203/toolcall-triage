# Local verification: one installed Ollama model

**Status: model run pending.** No installed local candidate advertised tool support during the readiness check. Remote entries were excluded. No generation, download or credentialed request was made. Keep versions and identifiers only in private notes outside Git.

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

Two disposable HTTP tests exercise each route with the same synthetic variant rejections. With both controls passing the rejection is isolated (FAIL). With both controls unavailable and no HTTP 200, the result is BLOCKED, not evidence against the variant. These checks do not establish live server compatibility.
