# Tool Call Triage · behavior contract

**Version 0.2.0** · Public evidence formats `tct/1` and `tct/series-1`

A developer can answer one question in each run. Does an endpoint that handles a simple function also handle one more demanding request shape? The result is a comparison with a suggested place to look. Assigning blame to a library requires separate evidence.

## Current commands

Run `toolcall-triage` from an installed package, or `node src/cli.ts` in a checkout, followed by one of these forms. Help and issue drafts print the form that matches how the CLI was started.

| Form | Input and effect |
|---|---|
| `demo CASE [--json] [--out NEW_DIR]` | Generate an in-memory example and run the real validators. No HTTP. |
| `doctor --agent PROFILE --base-url URL --model MODEL [--runs N] [--timeout SECONDS] [--json] [--out NEW_DIR]` | Run 1–5 comparisons of four ordered POST requests on one explicit local service. |
| `inspect FILE` | Check one saved response body with any tools and name the place that broke. Text only. No HTTP. |
| `replay FILE [--json]` | Validate an existing bundle and recompute its verdict. No HTTP or raw stream reconstruction. |
| `report FILE` | Render an English Markdown issue draft to stdout. No posting. |
| `clients [--json]` | Print the client matrix recorded in this release. No HTTP, SDK or Python. |
| `--help` | List available examples and profiles. No arguments also prints help. |
| `--version` | Print the package version. |

Only `http://127.0.0.1:PORT/v1` with optional trailing slash is accepted. PORT is a decimal 1–65535 without leading zeros. MODEL is a 1–160 character local identifier beginning with an ASCII alphanumeric character. Subsequent characters may also include `_+.:/-`. No credentials or automatic discovery. A local service may itself forward data. Use a local model on an endpoint you control.

A new `--out` directory receives `bundle.json` and `issue.md`. Its parent must exist. Existing folders are refused before any HTTP request. Interruption after reservation may leave a new empty directory. `--json` writes the evidence document by itself.

Output that is piped or redirected is Markdown and is covered by the compatibility promise, as is `--json`. When stdout is an interactive terminal, `demo`, `doctor` and `replay` print a shorter view wrapped to the window (40–100 columns) with a next step. That view is for people and may change. `NO_COLOR` disables its only color, the verdict; the verdict is always spelled out.

Invalid input prints two lines to stderr and exits 2: `Cannot run.` with a fixed reason and fix, then the help command. The text never repeats an argument, path or file content.

## Inspecting a saved response

`inspect FILE` applies the wire rules of this document to one response body that the user saved. It needs no profile. It accepts any function name, any JSON object as arguments and any number of calls, because it does not know the request.

- The file is a regular file of at most 1 MiB in strict UTF-8; a byte order mark is allowed. A body that starts with `{` or `[` is JSON, anything else must contain `data:` lines. The API is detected from the content. A readable body from neither API is invalid input, exit 2.
- PASS (exit 0) means that no rule was broken. FAIL (exit 1) means a protocol or stream violation. REVIEW (exit 3) covers the signals in the `unknown` category and every case that depends on the unseen request: a `null` type or name in a Chat delta, a finish reason other than `tool_calls` after calls, more than one choice, call types other than `function`, a background response that has not finished, and a function name in `response.function_call_arguments.done` that differs from the name of its call.
- A doubt does not end the check. A definite violation found later takes precedence, and a doubt already recorded takes precedence over a signal in the `unknown` category. A reported error or an incomplete response ends the check where it appears. In a Responses body every output type that ends in `_call`, except `function_call`, counts as another call type.
- Of a further choice, only its shape and role are checked. Of another call type in Chat, the index, type and ID are checked, not the content.
- If the body ends inside an event, the complete events before it are checked first, including the calls of a finished turn. A probe reports the cut at once.
- The location is the event number (from 1, `[DONE]` included), the line of the first `data:` line of that event and the field. A finding about a complete Chat call points to the event that opened the call. Locations that do not apply are left out.
- The output contains the signal, positions, field names and fixed rules. It never contains a value, name, ID, text or path from the file. The text is for people and may change; the exit codes are stable. Nothing is saved, and the result is not `tct/1` evidence.

## Client comparison

Two commands print the same kind of matrix as Markdown or as one JSON object with `schema: "tct/clients-1"`.

- `clients [--json]` in the installed CLI prints results saved in this release: `source: "recorded"`, with `recordedOn` and `platform`. It measures nothing.
- `node checks/clients/cli.ts [--json]`, in a checkout only, runs a fixed corpus against the pinned clients: `source: "measured"`.

Neither extends `tct/1` or `tct/series-1`, and `replay` and `report` reject this schema. Fields added since T09 are additive: `rows` keeps its shape and order, and readers must ignore keys they do not know.

- Each row identifies a pinned `client`, `version`, case `id`, `kind` (control, reconstructed or synthetic), fixed input description `expected`, `expectedCalls` and `expectedFinish`. For an unverified row the version is the target, not an observed installation.
- `observedCalls` is a bounded count or null when unavailable. `args` and `ids` compare values in fixture order: preserved, lost, changed or unknown. Arguments may also be duplicated (the same string twice) or final-snapshot (the conflicting terminal value); IDs may be absent at source or generated. `finish` shows the observed termination label, other or unknown.
- `handling` is returned, warning, marked-invalid (the client kept the call but flagged it as invalid), exception or not-run. `result` states the first difference: count-differs, arguments-differ, identity-differs or finish-differs, otherwise matched. Rejected means a consumer exception, not a failed network request. Unsupported is reserved for an explicitly out-of-surface adapter case; unverified means not run. A match describes field fidelity, never protocol validity. Never copy raw arguments, IDs, URLs, paths or exception messages into a row.
- `corpus` is a SHA-256 digest of the inputs. Compare two matrices only when it matches.
- `cases` gives the validator's `wire` signal and its `category` for each input. The Markdown derives who lost information: server-malformed when the category is protocol, stream or profile; otherwise consistent when the client matches. `emptySummary` marks a completion-only stream whose items were complete but whose final output was empty. A client that returns zero calls for it repeats what the server said last, so the result is server-ambiguous. Any other difference is client-loss. An input flagged only for review, such as `DONE_ONLY`, still carries complete data, so losing it counts as client-loss.
- `summary` counts results per client. `changes` compares two pinned versions of one client: improved, regressed, changed or unverified. A missing row is never a regression.
- For the checkout command, exit 0 means the comparison ran, 3 means missing Python environments, and 2 indicates invalid usage or a harness error. Regression tests fail on a missing required observation. See [client selection, setup and results](docs/CLIENT_COMPATIBILITY.md).

## Profiles and controls

Each run uses one model and two input shapes. Slot order is fixed. Compare control JSON, control SSE, variant JSON, variant SSE. Only `stream` changes within a pair. The request content is a fresh synthetic task with `tool_choice=required`. The declared `echo_color` function has no handler. The control requests one call with `{"color":"blue"}`.

| Profile | Transport | Single variation | Expected |
|---|---|---|---|
| `codex` | POST `/v1/responses`, `store=false` | Wrap the function in namespace `lab` | The returned item retains separate `namespace` and `name` fields |
| `opencode` | POST `/v1/chat/completions` | Ask for one explanatory sentence before calling | One structured call with the same argument |
| `chat` | POST `/v1/chat/completions` | Ask for two calls in one turn | Blue and green, different call IDs, either order |
| `llama-cpp` | POST `/v1/chat/completions` | Ask for two calls in one turn with parallel calls enabled in all four probes | Blue and green, different call IDs, either order |

Only `llama-cpp` adds `parallel_tool_calls: true` to the chat payload. This flag is held constant across the control and variant. A one-call variant is `UNEXPECTED` and duplicate call IDs are `DUPLICATE_ID`. The synthetic `llama-reused-id` case changes only the variant stream. Both evidence formats accept the new profile; the synthetic source is valid only for a matching single run. No previous agent or example changes meaning.

These labels name experiments. They do not establish that a specific client release emits exactly these bodies. No installed agent is launched.

## Observation policy

- Maximum response body per request is 1 MiB. The deadline is 15 s from request creation, or the whole number of seconds from 1 to 600 given with `--timeout`. The deadline is not stored in the evidence; mention a changed value when you share a bundle. Requests are sequential with no retry or redirect. The first request may also have to load the model.
- A non-200 response is classified by HTTP status before inspecting representation headers. For HTTP 200 require exactly one `Content-Type` field matching `application/json` or `text/event-stream` for the request. Compare the media type case-insensitively, ignoring parameters. Accept either no `Content-Encoding` or a single `identity` value (case-insensitive). Reject missing or conflicting media types, duplicate fields and unsupported content encodings as `200 / FORMAT` before buffering the body. Do not decompress or guess a format.
- The client decodes UTF-8 strictly after bounded buffering. Exactly 1 MiB is allowed; an additional byte yields `0 / SIZE`. An SSE frame needs a blank line. Comments are ignored and consecutive data lines are joined. Chunk boundaries do not affect the split.
- Chat expects one choice at index zero. Assemble tool fragments by index, concatenate argument text and check IDs. The required terminal marker is `[DONE]` after a finish reason. Ignore chunks with an empty `choices` list, such as usage or filter notices.
- Responses compares added items, argument deltas, argument completion, item completion and the final summary. Validate `output_index` and `item_id`. The selected strict subset requires `response.completed` and accepts a single optional trailing `[DONE]`.
- Use the first decisive observation per slot. An object in place of a serialized argument string is `ARG_TYPE`. Broken JSON or a non-object is `ARG_JSON`. Wrong values or duplicate color keys cannot pass. Never assume that text markers are executable.
- Signal IDs, observed boundaries and display text live in [src/signals.ts](src/signals.ts). No autocorrection, tool dispatch, prompt capture, client installation scan or issue submission.

### T07 clarifications

- A nonempty final SSE comment line can lack its own newline. Pending data still needs a blank dispatch boundary.
- For Chat, preserve a fully dispatched API error even after an earlier delta when the terminator is absent. A `tool_calls` finish without any calls is a `FINISH` mismatch. Plain `stop` without calls remains `NO_CALL` or `MARKUP_ONLY`.
- For Responses, all streamed output types share one index space. Reusing an added index or item ID yields `INDEX_COLLISION`. Each observed addition requires one matching completion. A completion without an addition, a reordered or missing item, or a changed type or ID at completion or in the final summary yields `STREAM_ORDER`.
- A function call may be in progress when added. At item completion or in the final output, `in_progress` and `incomplete` yield `INCOMPLETE`, even if the response itself is completed. A call status of `completed` or an omitted status is supported; other explicit values yield `FORMAT`.
- All existing evidence formats and exit codes remain unchanged. Replay assesses saved signals and cannot recompute wire details that were never stored. Rerun old experiments to apply new wire checks.

### T11 clarifications

- In a Chat delta, `null` for `id` or `role` means the field was omitted, and so does an empty `id`. A call whose ID was only ever empty is still `MISSING_ID`. An empty `type`, `name` or `role` is `FORMAT`, because the pinned OpenAI Node or Vercel client rejects each of them.
- A `null` `type` or `name` in a Chat delta is `FORMAT` in a probe. The OpenAI Node stream helper rejects both when the request declares a strict tool, as every probe does. It accepts them without a strict tool, so `inspect` answers REVIEW. Version 0.1.0 counted them as omitted. `OK` is still not a promise that every client accepts the stream.
- By the end of a Chat stream each call needs the type `function`. An explicit role other than `assistant` is `FORMAT` in JSON and streams; `null` counts as omitted in both.
- A Responses response ID may be omitted, as in reduced fixtures. If present it must be a nonempty string, or the signal is `FORMAT`. Since 0.2.0 this also applies to a JSON body. All lifecycle events that carry one must agree. If any output item was streamed, the final output lists exactly the streamed items; an extra or missing item is `STREAM_ORDER`. The empty-summary exception from T08 still applies.
- Header count is not limited separately from header bytes, so a late duplicate `Content-Type` cannot be hidden.
- A reader that closes the output pipe early does not change the exit code and produces no message. Evidence files are read once, up to 8192 bytes.

### T04 clarification

- In a Responses stream, a delta for output text, refusal or reasoning text needs an earlier `response.content_part.added` for the same output and content index. A reasoning summary delta needs `response.reasoning_summary_part.added` for the same summary index. Otherwise the signal is `STREAM_ORDER`, because a pinned SDK rejects the stream. See [the live run](docs/LIVE_VALIDATION.md).
- Text parts belong to an active output item. The item ID and output index must agree. Duplicate openings, unknown parents and deltas after part or item completion produce `STREAM_ORDER`. Item completion can implicitly close a part. These are local consistency rules. Client tolerance varies.

### T08 · terminal argument evidence

For Responses, a nonempty argument string accumulated before completion must match the final argument snapshot exactly. Do not extend a prefix, append a snapshot, or replace a conflicting delta. A mismatch is `STREAM_ORDER`. Empty fragments do not contribute bytes. If the first nonempty arguments arrive at `function_call_arguments.done` or only at `output_item.done`, compare every available snapshot for that item and check call identity, status and argument shape. Report `DONE_ONLY` (unknown, REVIEW in isolation), not OK and not proof of a broken client.

Item completion and the terminal response remain required. An empty final output array is reviewable only when **all** observed items are completed, contiguous, snapshot-only calls. Inspect their terminal items without dispatching anything. Mixed omissions, partial summaries, changed IDs and conflicting arguments remain failures. These rules do not apply to Chat: concatenate fragments by tool index and require valid serialized arguments when the finish reason claims tool calls.

## Evidence contract

A minimal example with a rejected variant follows. The four rows have positional meaning. Their ordinals are part of v1.

```json
{
  "schema": "tct/1",
  "source": "local",
  "agent": "codex",
  "rows": [
    {"http": 200, "code": "OK"},
    {"http": 200, "code": "OK"},
    {"http": 400, "code": "HTTP"},
    {"http": 400, "code": "HTTP"}
  ]
}
```

Keys are closed at both levels. Source is `local` or an example name matching its declared profile. Status 0 is reserved for local transport limits. The HTTP signal carries an integer status in 100–599 other than 200. All other signals require 200. Reject bundles over 8192 bytes, nonregular files, unknown versions and unexpected values. A bundle is an observation summary and may be hand-authored. It cannot prove origin.

### Single-run verdict precedence for doctor and replay

| Order | Rule | Result | Exit |
|---|---|---|---:|
| 1 | Four OK signals | PASS | 0 |
| 2 | No HTTP 200 response | BLOCKED | 2 |
| 3 | At least one protocol, stream or profile violation, or both controls pass and a variant returns HTTP 400/422 | FAIL | 1 |
| 4 | Remaining ambiguous observations, including content-only output or partial timeouts | REVIEW | 3 |

Invalid input and file errors exit 2 with a fixed message. Successful `demo` and `report` commands exit 0 even for a sample that illustrates failure. The demo is successful when it renders that scenario. Differences are based on signal and HTTP status, not a byte-for-byte comparison.

## Repeated comparisons · T01 · implemented

Only `doctor` accepts `--runs N`, at most once. N must be one ASCII digit from 1 through 5. Default and explicit 1 preserve single-run behavior byte for byte. Reject invalid values before opening a connection. For N greater than one, perform N sequential groups in the same order with the same model and port. Include blocked groups. Do not retry. Bound total attempts to 4N.

For N > 1, `--json` and `bundle.json` use the closed wrapper `{"schema":"tct/series-1","runs":[...]}`. Each element is a full validated `tct/1` bundle with source `local`. Require 2–5 groups in execution order and one profile. No nested series, free text, derived summaries or endpoints. The 8192-byte limit applies to the entire file.

Doctor, replay and report compute the summary from the validated groups. Markdown shows PASS, FAIL, REVIEW and BLOCKED counts divided by N and a histogram of (HTTP status, signal) pairs per slot, including status 0 for transport limits. The first matching rule determines the verdict. Exit codes below apply to doctor and replay; a successfully rendered report exits 0.

| Rule in order | Verdict | Exit |
|---|---|---:|
| All groups blocked | BLOCKED | 2 |
| All groups pass | PASS | 0 |
| Every group fails with exactly the same ordered four (status, code) pairs | REPEATABLE | 1 |
| At least one group fails and the preceding rules did not match | INTERMITTENT | 3 |
| All other mixtures | REVIEW | 3 |

A mixed outcome cannot prove sampling variance. The issue draft includes the counts and the rerun command with `--runs N`. Demo remains a single-run teaching tool.
