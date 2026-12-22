# Changelog

## 0.2.0 (2026-12-22)

Adds one command. Existing commands, evidence files and exit codes keep working; only the fixes below change a result.

### Added

- `inspect FILE` checks a Chat Completions or Responses body that you saved, with any tools. It names the event, line, field and rule that broke, and prints no value from the file.

### Fixed

- A Chat stream that sends `null` as the function name or type in a later event is now `FORMAT` in `doctor` instead of `OK`. The pinned OpenAI Node helper rejects it for the strict tool that the probe declares.
- A Responses JSON body with an empty ID or one that is not a string is now `FORMAT`, as the specification already said and as streams already did.
- A malformed content part in a Responses message is `FORMAT`, also after a part with tool-like text.

### Documentation

- The comparison with related projects now includes four tools that the first review missed.

## 0.1.0 (2026-12-22)

First public release. The npm package adds install instructions and package metadata to the `v0.1.0` tag; its behavior is the same.

### Added

- `clients [--json]` prints the client matrix recorded with this release. It works offline and needs no SDK or Python. `npm run clients` still measures again in a checkout, and the two are labeled differently.
- Vercel AI SDK 7.1.17 in the client lab, through its real OpenAI provider. The earlier 60 observations are unchanged; 15 were added.
- The lab output now names the wire signal of each input, separates malformed server output from client loss, summarizes each client and lists changes between two versions of one client.
- `--version`, and a short view with a next step when the CLI runs in a terminal. `NO_COLOR` is respected.
- Contribution, security, support and conduct guides, issue templates, a Korean user guide, a logo and a banner.
- `doctor --timeout 1-600` sets the deadline per request. The default stays 15 seconds, and the terminal view explains a slow first answer.
- [Live validation](docs/LIVE_VALIDATION.md) with one real local server and model.

### Changed

- The probe no longer tells the model that its tool is never executed. A real model declined to call it for that reason.
- Each kind of invalid input now has its own message and fix. Exit codes are unchanged, and input is still never repeated.
- An installed package prints `toolcall-triage` in help and issue drafts instead of the checkout command.
- Public documentation is in English. Technical development records are in [docs/internal](docs/internal/TASKS.md); early planning notes were removed.

### Fixed

- Chat streams that repeat `id` as an empty string, or send a chunk with no choices, no longer fail. The pinned OpenAI Node helper accepts them. An empty function name is now `FORMAT` instead of `INDEX_COLLISION`.
- Chat streams without a function type or with a wrong role no longer pass. Neither do Responses streams with an invalid response ID, two different response IDs, or items that appear only in the summary.
- Responses streams that send text or reasoning deltas without opening the part no longer pass. A live server sent them, and a pinned SDK rejected them. Reopened parts, unknown parents and deltas after completion are rejected too.
- Closing the output pipe early no longer prints a stack trace with local paths.
- `--out` always writes to the folder it created, also through a linked parent. Evidence files are read once with a fixed limit.
- Many response headers can no longer hide a second `Content-Type`.
- The client lab refuses startup proxy settings, serves and describes the same bytes, and does not blame a client for repeating an empty server summary.

Rerun saved experiments to apply the new checks. `tct/1`, `tct/series-1`, piped output of existing demos and `--json` keep their format.

## Development history

Work before the first release, by internal task number.

### Developer handoff

- Added a [Claude Code entry point](CLAUDE.md) and [T09 checkpoint](docs/internal/HANDOFF.md). Clarified the distinction between the product CLI and the development-only client lab.

### T09 — Cross-client observations

- Added a [development-only loopback comparison](docs/CLIENT_COMPATIBILITY.md) using OpenAI Node 7.80.0, OpenAI Python 3.26.0 and Pydantic AI 2.54.0/2.55.0. Reused seven historical cases and four controls; added four synthetic variations.
- Added Markdown and JSON field comparisons, separate handling for absent environments, and checks for the completion-only argument fix. No changes to the installed CLI or existing evidence formats.

### T08 — Public incident regressions

- Added `DONE_ONLY` for Responses arguments first seen at completion. Consistent terminal snapshots warrant review; partial or conflicting deltas still fail.
- Paired [seven historical reports](docs/REAL_WORLD_CASES.md) with offline controls and independent JSON/SSE reconstructions. Added `finish-stop`, `missing-id` and `done-only` demos alongside four existing examples.
- Checked interleaved Chat fragments, incomplete arguments, parallel snapshots in the offline SDK decoder, and all three new demos through the installed CLI.

### T07 — Completion checks and installed CLI

- Prevent unfinished Responses calls from passing. Track streamed outputs across item types and verify that completed items retain their identities in the final summary.
- Distinguish Chat API errors and contradictory finish reasons. Accept trailing SSE comments without accepting incomplete data frames.
- Reserve a new output directory after argument validation and before any requests.
- Pack a compiled CLI, install the actual private tarball offline and compare three installed command outputs with source demos.

### HTTP validation and mock coverage

- Reject ambiguous HTTP 200 media types and unsupported content encodings before reading the body. A stalled body no longer masks a wrong media type as a timeout.
- Extended mock coverage for partial controls, redirects, split UTF-8 and SSE boundaries, byte limits, interrupted bodies and offline reporting. Live T04 model verification remains deferred.

### T06 — llama.cpp profile

- Added `llama-cpp` for explicit parallel calls and `demo llama-reused-id` for an offline identity mismatch. Generic Chat payloads remain unchanged.
- Limited the private source package preview to the runtime, manifest, license and user-facing documentation. No package was published.

### T05 — Regression draft

- Added a two-event index collision test with a passing control. Linked existing reports and contribution guidance instead of filing a duplicate issue.

### T04 — Local readiness

- Added independent loopback checks for control failures on the explanation and namespace routes. Documented the local procedure. A live comparison is pending a suitable installed local model.

### T03 — Client comparison

- Compared a pinned Codex request builder with the synthetic profile. Added separate offline checks of the pinned OpenAI Node SSE decoder on three synthetic streams, not an installed agent.

### T02 — Development checks

- Pinned TypeScript and Node types for strict, no-emit checking. Preserved the install-free CLI and core suite.
- Fixed the exact-key validator's inferred type and added a temporary compiled-install smoke test. The manual workflow runs the same checks.

### T01 — Repeat comparisons

- Added `doctor --runs 1..5` and offline replay and reporting for `tct/series-1`. Single comparisons retain `tct/1`.
- Added repeatable and intermittent verdicts, run counts and per-slot frequencies. Covered all outcomes with synthetic and loopback tests.
- Established private, reviewed feature commits and manual-only hosted checks.
