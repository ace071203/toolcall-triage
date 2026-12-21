# Responses profile: three levels of evidence

## Source-reviewed

Reference: [Codex rust-v0.179.0](https://github.com/openai/codex/releases/tag/rust-v0.179.0), commit `def35dcf1e9d26e96d542cbe87d9db15d088cb6b`. Reviewed the ordinary, non-Lite, non-replay path of `build_responses_request_base` in
[codex-rs/core/src/client.rs, tool selection](https://github.com/openai/codex/blob/def35dcf1e9d26e96d542cbe87d9db15d088cb6b/codex-rs/core/src/client.rs#L1394-L1426)
and [request construction](https://github.com/openai/codex/blob/def35dcf1e9d26e96d542cbe87d9db15d088cb6b/codex-rs/core/src/client.rs#L1501-L1523).
This is a comparison of request builders, not a capture of serialized traffic.

| Field | Reviewed Codex path | Synthetic codex profile |
|---|---|---|
| input | Sequence of typed items | One string |
| tools | Derived from the current tool set | One function or one namespace containing it |
| tool_choice | auto | required |
| parallel_tool_calls | Explicit flag | Absent |
| store | false | false |
| stream | true | false and true as a pair |
| stream_options, include, text, cache options | Builder supports additional fields | Absent |

## Synthetic and client-tested

Run `npm run test:sdk` after the development install. [The comparison](../../checks/sdk.test.ts) passes the same synthetic SSE body to [openai 7.80.0](https://www.npmjs.com/package/openai/v/7.80.0) via `Stream.fromSSEResponse` and to the local validator. No API client, network, credentials or agent process is involved. The SDK column reports decoded final fields, not successful dispatch.

| Synthetic variant | Client-tested SDK decoder | Local signal |
|---|---|---|
| healthy | Separate namespace and name | OK |
| namespace-flat | Joined name | FLAT_NAME |
| summary-drift | Separate fields in final event | STREAM_ORDER |

The last fixture changes a call ID between item completion and the final summary. Decoding an event does not check that relationship. These results do not certify Codex support or establish a provider defect.
