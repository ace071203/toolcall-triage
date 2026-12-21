# Developer handoff

**Checkpoint: 2026-12-22.** T01–T13 are complete except the live check in T04. Run `git status -sb` and `git log -3 --oneline` before editing. Follow [the shared workflow](../../AGENTS.md#private-project-workflow) to verify the remote before pushing.

**Next work:** the owner decisions and release-day steps in the [release checklist](../RELEASE_CHECKLIST.md). Nothing here authorizes publishing. Counts in the T09 sections are historical; the latest are in the [verification record](VERIFICATION.md).

## What shipped in the private repository

| Task | Verified scope | Reference |
|---|---|---|
| T01 | Added `doctor --runs 1..5`. One run keeps the original evidence; repeated runs classify stable and intermittent failures. Replay and report recompute the statistics. | `7266312` · [series](../../src/series.ts) |
| T02 | Pinned a strict no-emit TypeScript check and a separate compiled package check. Hosted checks are manual. | `d74a23d` · [pack check](../../checks/pack.ts) |
| T03 | Compared a pinned Codex request builder with the synthetic profile and tested an SDK event decoder. This did not launch Codex. | `3be1a35` · [source comparison](CODEX-COMPARISON.md) |
| T04 | **Live run deferred.** Added loopback controls for variant rejection, then header, byte-limit, timeout and redirect regressions. | `7753d3d`, `9e29ce8` · [local procedure](LOCAL-CHECK.md) |
| T05 | Isolated an index collision across SSE events. Related reports already existed, so the contribution remains a local draft. | `edb568f` · [draft](INDEX-COLLISION-DRAFT.md) |
| T06 | Added the `llama-cpp` profile and a duplicate-ID demo with parallel calls enabled. This is not live server certification. | `a367ba2` · [profiles](../../src/profiles.ts) |
| T07 | Reserved output before requests, checked item identity and completion across stream boundaries, and tested the installed Windows command from a real offline tarball. | `6326dcc` · [regressions](../../tests/t07.test.ts) |
| T08 | Reconstructed seven historical incidents with four controls. Distinguished completion-only arguments from conflicting snapshots; added three demos. | `ccdc803`, `2c493d8` · [cases](../REAL_WORLD_CASES.md) |
| T09 | Compared real consumer final objects for 15 fixed inputs across four pinned configurations. Added a separate Markdown/JSON lab. | `999ad64`, `3ae12a0` · [matrix and setup](../CLIENT_COMPATIBILITY.md) |

### Why T04 is still open

The earlier readiness check found no installed local candidate advertising tool support. The owner chose to defer rather than download a model or substitute a remote one. Do not run live inference as part of onboarding. The mock tests establish how controls affect a verdict; they say nothing about which models work. Only the owner can reopen the [separate live procedure](LOCAL-CHECK.md).

## Decisions that matter when changing code

1. **Keep evidence separate from conclusions.** The [product CLI](../../src/cli.ts) orders slots as control JSON, control SSE, variant JSON, variant SSE. Each run is sequential. The profiles are `codex` (Responses namespace), `opencode` (introductory sentence requested), `chat` (two calls) and `llama-cpp` (explicit parallel flag). Parallel tool calls do not mean concurrent HTTP requests.
2. **Keep existing imports readable.** [Single runs](../../src/report.ts) use `tct/1`; two to five local runs of one profile use `tct/series-1`. A failure is repeatable only if every run fails with the same ordered status/signal pairs. Any other series containing a failure is intermittent. Replay has no original bodies, so it cannot apply a new wire check retroactively. See [SPEC.md](../../SPEC.md) before changing fields, ordering or exits.
3. **Separate wire evidence from consumer fidelity.** The [wire validator](../../src/wire.ts) can report `DONE_ONLY` for consistent terminal-only arguments (REVIEW in isolation). It does not repair a conflicting prefix. The lab instead compares declared input values with the client's final object. Preserving a duplicate ID or truncated string is a match, not proof of validity. Its `tct/clients-1` output is not replay input.
4. **Keep SDKs out of the runtime.** The [fixture builder and comparator](../../checks/clients/cases.ts) adds a common envelope to the reduced T08 examples. The [server](../../checks/clients/server.ts) serves the same body for a case to every consumer. [Node](../../checks/clients/node.ts) and [Python](../../checks/clients/consumer.py) use real finalizers; the [lab CLI](../../checks/clients/cli.ts) renders bounded observations. No SDK needs to be added to `src/` for an adapter.

## Verification baseline

Run the [six local commands](../../CLAUDE.md#local-verification) before and after changes. Windows baseline: Node 24.19.0, npm 11.17.0, TypeScript 5.9.3 and Python 3.11.9. See [verification history](VERIFICATION.md) for earlier counts.

| Check | Expected at 0.1.0 |
|---|---|
| Core | 117 tests: all pass on Linux; on Windows 116 pass and one Linux-only test is skipped |
| Default demo | Intentional FAIL / FLAT_NAME, exit 0; `node src/cli.ts replay examples/namespace-flat/bundle.json` exits 1 |
| TypeScript | Strict no-emit check passes independently of Node's loader |
| SDK | Six checks pass, including decoder-level observations and the Node stream helper |
| Package | 16 installed files; six demos and the recorded matrix match source output |
| Client lab | 13 checks pass on Windows, including a comparison of a new measurement with `src/recorded.json` |

**Matrix rows are observations, not tests.** 75 rows: 53 matched, 10 call-count differences, six argument differences, one identity difference and five rejections. The first 60 are byte-identical to T09. This distribution is a baseline, not a target to optimize.

## Important limits and troubleshooting

- **Version choice:** both Pydantic AI 2.54.0 and 2.55.0 use OpenAI Python 3.26.0. The original report's 3.24.0 pin does not meet the newer extra's requirement. The standalone Python SDK comparison uses the 2.55.0 environment. OpenAI Node is pinned to 7.80.0.
- **Missing environments:** `TCT_CLIENT_ENVS` points to the parent of the two version directories, not a Python executable. A missing environment produces unverified rows and lab exit 3; the full regression suite must fail if required measurements are absent. A harness failure (exit 2) is not a client rejection. The [manual workflow](../../.github/workflows/test.yml) omits this Python-dependent suite.
- **A useful first reproduction:** inspect `pydantic-9996` next to `full-summary`. With an empty summary both OpenAI finalizers returned zero calls. Filling just the summary restored two. Pydantic AI 2.54.0 retained IDs but lost arguments in both cases; 2.55.0 preserved both. Decoded events and final objects are different evidence.
- **Comparison limits:** the lab compares calls in fixture order. A reordered pair may appear changed. Identical bodies do not imply identical request payloads or network chunking. The product's `opencode` experiment checks the structured call, not the order of explanatory prose.
- **Unverified:** no full agent session, current provider defect, live model or production capture was established. The T09 lab was run on Windows, not Linux or macOS. LangChain was reviewed, not executed. See [related projects](../COMPETITIVE_ANALYSIS.md) for the scope of the comparison.

## T10–T13 as delivered

The owner redefined these phases on 2026-12-21. The earlier proposal (Vercel, LangChain, version changes, reproduction drafts) was folded into T10, and LangChain moved to the [roadmap](../../ROADMAP.md).

| Phase | Scope | Where |
|---|---|---|
| T10 | Specific errors, `--version`, terminal view, Vercel AI SDK, wire signal and attribution, version changes, recorded matrix, public documentation | [src](../../src/), [lab](../../checks/clients/) |
| T11 | Independent reviews by Claude and Codex, fixes and regression tests | [verification](VERIFICATION.md) |
| T12 | Release candidate | [checklist](../RELEASE_CHECKLIST.md) |
| T13 | Community files and contributor guides | [CONTRIBUTING](../../CONTRIBUTING.md) |

### Working with two agents

- Claude leads, decides and integrates. Codex implements bounded tasks and reviews independently. One agent owns a file at a time.
- Delegate with model `gpt-6.3-astra` only. The checkout has an untracked `.codex/config.toml` that sets the model and `high` reasoning effort. Codex CLI 0.154.0 rejected the model with ChatGPT sign-in; 0.179.0 works.
- Update Codex from PowerShell, not Git Bash: the installer needs Windows `tar`.
- The plugin can report completion while the Codex thread is still editing. Confirm `task_complete` in the session log before touching the same files.
- The Codex sandbox may be unable to read the Python environments. Run the full client suite outside it.
- Keep the automatic review gate off.
