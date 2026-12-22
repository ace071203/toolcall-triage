# Tool Call Triage 0.2.0

This release adds `inspect`: give it a response you saved, and it names the event, line and field that broke.

```sh
curl -sN http://127.0.0.1:11434/v1/responses -H "Content-Type: application/json" -d @request.json -o response.sse
npx toolcall-triage inspect response.sse
```

```text
FAIL  STREAM_ORDER · Responses stream · 161 events

A delta is out of sequence or disagrees with the final item.

Where    Event 4, line 11
Field    summary_index
Rule     No open part has this index. response.reasoning_summary_part.added must
         come first.
```

This is a real stream from Ollama 0.40.22. Finding the same cause by hand took a separate script when we tested 0.1.0.

## What it does

- Reads one Chat Completions or Responses body, as JSON or as an event stream, with any tools and any number of calls.
- Opens no connection and saves nothing. It prints positions, field names and fixed rules, never a value from your file.
- Answers `REVIEW` instead of `FAIL` when the file alone does not settle it, for example when the request decides or the response uses a feature that is not checked.

## Fixed

- `doctor` reported `OK` for a Chat stream that sends `null` as the function name or type in a later event. OpenAI's Node helper rejects that for the strict tool `doctor` declares. The result is now `FORMAT`.
- A Responses JSON body whose ID is empty or not a string is now `FORMAT` too, as it already was in streams.
- A malformed content part in a Responses message is `FORMAT`, also after a part with tool-like text.

## Upgrading from 0.1.0

Existing commands, options, evidence files and exit codes keep working. A server that sends one of the bodies above can change from `PASS` to `FAIL` in `doctor`. Saved bundles keep the signals they were saved with.

## Known limits

- `PASS` means that the format is consistent. It does not check your tool schemas, and it is not a promise that every client accepts the response.
- `doctor` itself still shows signals without a position. Save the response and use `inspect`.
- Real responses were tested from one server only, Ollama. macOS is untested.
- `clients` still prints recorded results. It does not read your file.

Node.js 24.12 or later. No runtime dependencies. Licensed under [Apache 2.0](https://github.com/ace071203/toolcall-triage/blob/v0.2.0/LICENSE). A saved response can hold private text: read [how to remove private data](https://github.com/ace071203/toolcall-triage/blob/v0.2.0/CONTRIBUTING.md#report-a-problem) before you share it.
