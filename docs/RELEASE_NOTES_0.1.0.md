# Tool Call Triage 0.1.0

First public release. Tool Call Triage checks the tool calls of a local OpenAI-compatible server and shows how five pinned SDK setups handled the same test responses.

## What you can do

- **`demo`**: see 16 broken and healthy responses offline.
- **`doctor`**: compare a simple and a harder request on your own `127.0.0.1` server, as JSON and as a stream. Repeat it up to five times, and allow slow models more time with `--timeout`.
- **`report`** and **`replay`**: turn saved evidence into an issue draft, or recompute its verdict. Evidence leaves out prompts, arguments, model names and paths.
- **`clients`**: read the recorded results of 15 inputs across OpenAI Node and Python, two versions of Pydantic AI, and the Vercel AI SDK. This does not send your own traffic to those SDKs.

## Try it

You need Node.js 24.12 or later. There is nothing to install.

```sh
git clone --branch v0.1.0 https://github.com/ace071203/toolcall-triage.git
cd toolcall-triage
node src/cli.ts demo namespace-flat
```

This demo shows a `FAIL` on purpose.

## What we found while building it

- **Same bytes, different result.** For a stream whose arguments arrive only at completion, Pydantic AI 2.54.0 returned two calls without arguments and 2.55.0 returned both intact. Neither raised an error.
- **One live server.** With Ollama 0.40.22 and `qwen3:1.7b`, single and parallel calls passed on Chat Completions. Its Responses streams left out an event that OpenAI's Node helper requires, and no call was visible when the function was in a namespace. The cause of the second result is unresolved. Read the [full results](https://github.com/ace071203/toolcall-triage/blob/v0.1.0/docs/LIVE_VALIDATION.md).

## Known limits

- Only one server version and one small model were tested live. No full agent session was run, and macOS is untested.
- The SDK matrix uses hand-written responses and was recorded on Windows.
- Two requests are two model generations. A difference shows what happened, not which component caused it.
- Profiles named after agents are small experiments. This project is not affiliated with any product it names.

No runtime dependencies. Licensed under [Apache 2.0](https://github.com/ace071203/toolcall-triage/blob/v0.1.0/LICENSE). Before you post a bug report, read [how to remove private data](https://github.com/ace071203/toolcall-triage/blob/v0.1.0/CONTRIBUTING.md#report-a-problem).
