<p align="center"><img src="docs/assets/banner.svg" alt="Tool Call Triage: malformed on the wire, or lost in the client?" width="900"></p>

**Check a local server's tool calls, find where a saved response broke, and compare how SDKs handle the same test responses.**

An agent stops calling tools after an upgrade. The model looks fine, the server returns 200, and the SDK hands you an empty list. Use `inspect` to find the event and field that broke in a response you saved. Use `doctor` to probe a local server with synthetic requests. Use `clients` to browse a separate, recorded comparison of 15 fixed inputs across five SDK configurations. It does not send your live traffic to those SDKs.

It is for people who run OpenAI-compatible servers, maintain gateways or SDKs, or debug coding agents on local models.

> **Early release.** Most results come from hand-written fixtures. One local model server was [tested live](docs/LIVE_VALIDATION.md). This project is not affiliated with OpenAI, Vercel, Pydantic or any other project named here.

## Quick start

You need [Node.js](https://nodejs.org/) 24.12 or later. No API key, GPU or Python. The package has no dependencies.

```sh
npx toolcall-triage demo namespace-flat
```

```text
FAIL  codex · synthetic example namespace-flat

Does a function under the lab namespace retain both its namespace and its name?

  control-json  200  OK
  control-sse   200  OK
  variant-json  200  FLAT_NAME
  variant-sse   200  FLAT_NAME

  FLAT_NAME  The response joined the namespace and function into a single name.

Finding  Namespace and function name were flattened. Compare the response with
         the client lookup keys.
Next     This is a built-in synthetic example. Run doctor against your own local
         server to compare.
```

The simple request works, the harder one does not, and JSON and streaming agree. This `FAIL` is the lesson of the demo, so the command itself exits 0.

## The same bytes, different tool calls

[Pydantic AI #9996](https://github.com/pydantic/pydantic-ai/issues/9996) described a stream whose arguments arrive only in the completion events. We rebuilt that shape by hand and gave the same body to five pinned setups:

| Client | Calls returned | Arguments |
|---|---|---|
| OpenAI Node 7.80.0, OpenAI Python 3.26.0 | 0 of 2 | – |
| Pydantic AI 2.54.0 | 2 of 2 | **lost** |
| Pydantic AI 2.55.0 | 2 of 2 | kept |
| Vercel AI SDK 7.1.17 | 2 of 2 | kept |

Every setup answered without an error. Only comparing the returned calls shows what happened:

- **The server contradicted itself.** It completed two calls and then sent an empty final summary. The OpenAI helpers return that summary, so the lab reports them as `server-ambiguous` and does not blame them.
- **Pydantic AI 2.54.0 lost the arguments**, even when we filled in the summary. 2.55.0 keeps them for the same bytes.

See all 15 inputs offline with `npx toolcall-triage clients`:

<!-- clients:start -->
| Case              | Wire signal     | Node     | Python | PAI 2.54 | PAI 2.55 | Vercel   |
| ----------------- | --------------- | -------- | ------ | -------- | -------- | -------- |
| control           | OK              | kept     | kept   | kept     | kept     | kept     |
| control-pair      | OK              | kept     | kept   | kept     | kept     | kept     |
| control-json      | OK              | kept     | kept   | kept     | kept     | kept     |
| control-responses | OK              | kept     | kept   | kept     | kept     | kept     |
| ollama-15457      | INDEX_COLLISION | 1/2      | 1/2    | 1/2      | 1/2      | kept     |
| llama-27966       | DUPLICATE_ID    | kept     | kept   | kept     | kept     | id       |
| litellm-35663     | FINISH          | kept     | kept   | kept     | kept     | kept     |
| vllm-53269        | ARG_JSON        | kept     | kept   | kept     | kept     | kept*    |
| vllm-31437        | MISSING_ID      | rejected | kept   | 0/1      | 0/1      | rejected |
| llama-20198       | ARG_TYPE        | kept     | kept   | rejected | rejected | rejected |
| pydantic-9996     | DONE_ONLY       | 0/2      | 0/2    | args     | kept     | kept     |
| interleaved       | OK              | kept     | kept   | kept     | kept     | kept     |
| full-summary      | DONE_ONLY       | kept     | kept   | args     | kept     | kept     |
| item-only         | DONE_ONLY       | 0/2      | 0/2    | args     | kept     | kept     |
| conflict          | STREAM_ORDER    | args     | args   | kept     | kept*    | args     |
<!-- clients:end -->

**kept** means calls, arguments, IDs and finish reason match the input. **0/2** counts calls returned and sent. **args** or **id** were lost or changed. **rejected** means the client raised an error. An asterisk means the client warned about the call or marked it invalid. PAI is Pydantic AI.

Kept does not mean safe to run: a client can faithfully keep a duplicate ID or cut-off arguments. Read [how it was measured](docs/CLIENT_COMPATIBILITY.md) before drawing conclusions about a client.

## Find where a saved response broke

`inspect` checks one Chat Completions or Responses body, as JSON or as a raw event stream, with any tools:

```sh
curl -sN http://127.0.0.1:11434/v1/responses -H "Content-Type: application/json" -d @request.json -o response.sse
npx toolcall-triage inspect response.sse
```

This is the result for a real stream from the [live test](docs/LIVE_VALIDATION.md):

```text
FAIL  STREAM_ORDER · Responses stream · 161 events

A delta is out of sequence or disagrees with the final item.

Where    Event 4, line 11
Field    summary_index
Rule     No open part has this index. response.reasoning_summary_part.added must
         come first.
Next     The saved response breaks the format. Look at the server or gateway
         before the client.
```

It opens no connection and prints positions, field names and fixed rules, never a value from your file. `REVIEW` means that the file alone does not settle it: the answer depends on the request, the response holds no call or reports an error, or it uses a feature that is not checked. In Windows PowerShell use `curl.exe` and keep `-o`: `>` changes the encoding.

## Check your own server

Use a model that is installed locally and supports tools. A gateway may forward the request and cost money.

```sh
npx toolcall-triage doctor --agent chat --base-url http://127.0.0.1:11434/v1 --model YOUR_MODEL --out run-01
npx toolcall-triage report run-01/bundle.json
```

`doctor` sends a simple request and a harder one, each as JSON and as a stream. `--out` saves the evidence and an issue draft for you to review. Add `--runs 3` to see whether a failure repeats, and `--timeout 60` if the model is slow or still loading.

**Tried on a real server.** With Ollama 0.40.22 and `qwen3:1.7b`, single and parallel calls passed on Chat Completions. On the Responses API `doctor` found a stream that OpenAI's Node helper rejects, and no visible call when the function was in a namespace. [Read the full results](docs/LIVE_VALIDATION.md), including what they revealed about this tool.

| Profile | What the harder request adds |
|---|---|
| `codex` | A function inside a namespace, on the Responses API |
| `opencode` | A sentence before the call |
| `chat` | Two calls in one turn |
| `llama-cpp` | Two calls with `parallel_tool_calls: true` |

Profiles are small experiments inspired by integration problems. They do not start or certify the agents they are named after.

| Exit | Verdict | What to do |
|---|---|---|
| 0 | PASS | Keep it as a baseline |
| 1 | FAIL, REPEATABLE | Look at the first request that is not OK |
| 2 | BLOCKED, or invalid input | Check the port, model and route, or the message on stderr |
| 3 | REVIEW, INTERMITTENT | Repeat before you blame anything |

## Run from source

The same commands work in a checkout without an install. Replace `npx toolcall-triage` with `node src/cli.ts`:

```sh
git clone https://github.com/ace071203/toolcall-triage.git
cd toolcall-triage
node src/cli.ts demo namespace-flat
```

| Task | Node.js | `npm ci` | Python |
|---|:-:|:-:|:-:|
| `demo`, `doctor`, `inspect`, `replay`, `report`, recorded `clients` | yes | – | – |
| Core tests | yes | – | – |
| Run the Node SDK checks | yes | yes | – |
| Measure the full client matrix again | yes | yes | yes |

## Privacy

- `doctor` connects only to the `127.0.0.1` port you name. Nothing else opens a connection.
- It reads no credentials and never runs a returned tool.
- `inspect` reads the file you name and saves nothing. The file itself can hold private text, so review it before you share it.
- Bundles hold status codes and signal names. Prompts, arguments, IDs, model names, hosts and paths are left out.

## Limits

- `doctor` checks a small part of Chat Completions and Responses with one harmless tool.
- `inspect` checks the format of one response. It does not know your tool schemas or your request, and a `PASS` is not a promise that every client accepts it.
- Two requests are two model generations. A difference shows what happened, not which component caused it.
- The matrix was recorded on Windows with fixed versions. It says nothing about later releases.
- Only one server version and one small model were tested live. No full agent session was run.

Other tools test servers, models and parsers. The [comparison with related projects](docs/COMPETITIVE_ANALYSIS.md) explains where this one fits.

## Learn more

- [Incident guide](docs/REAL_WORLD_CASES.md): seven public reports, each with an offline demo
- [Behavior and file formats](SPEC.md) and [architecture](ARCHITECTURE.md)
- [Contributing](CONTRIBUTING.md), [support](SUPPORT.md) and [security](SECURITY.md)
- [Roadmap](ROADMAP.md) and [changelog](CHANGELOG.md)
- [한국어 안내](docs/ko/README.md)

Licensed under [Apache 2.0](LICENSE).
