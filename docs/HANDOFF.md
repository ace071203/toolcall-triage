# Developer handoff: T09 to T10

**Checkpoint: 2026-12-21.** The last implementation commit is `3ae12a0` on `main`. Before this documentation change, the working tree was clean and local HEAD, `origin/main` and GitHub's private `toolcall-triage` main branch agreed. This is a dated checkpoint, not a promise about the next checkout. Run `git status -sb` and `git log -3 --oneline` before editing. Follow [the shared workflow](../AGENTS.md#private-project-workflow) to verify the actual remote before pushing.

**Next work:** extend the offline client comparison, not the live model experiment. Read [CLAUDE.md](../CLAUDE.md) for the command sequence and [TASKS.md](../TASKS.md) for acceptance history. The proposed phases below are not completed tasks or authorization to publish.

## What shipped in the private repository

| Task | Verified scope | Reference |
|---|---|---|
| T01 | Added `doctor --runs 1..5`. One run keeps the original evidence; repeated runs classify stable and intermittent failures. Replay and report recompute the statistics. | `7266312` · [series](../src/series.ts) |
| T02 | Pinned a strict no-emit TypeScript check and a separate compiled package check. Hosted checks are manual. | `d74a23d` · [pack check](../checks/pack.ts) |
| T03 | Compared a pinned Codex request builder with the synthetic profile and tested an SDK event decoder. This did not launch Codex. | `3be1a35` · [source comparison](CODEX-COMPARISON.md) |
| T04 | **Live run deferred.** Added loopback controls for variant rejection, then header, byte-limit, timeout and redirect regressions. | `7753d3d`, `9e29ce8` · [local procedure](LOCAL-CHECK.md) |
| T05 | Isolated an index collision across SSE events. Related reports already existed, so the contribution remains a local draft. | `edb568f` · [draft](INDEX-COLLISION-DRAFT.md) |
| T06 | Added the `llama-cpp` profile and a duplicate-ID demo with parallel calls enabled. This is not live server certification. | `a367ba2` · [profiles](../src/profiles.ts) |
| T07 | Reserved output before requests, checked item identity and completion across stream boundaries, and tested the installed Windows command from a real offline tarball. | `6326dcc` · [regressions](../tests/t07.test.ts) |
| T08 | Reconstructed seven historical incidents with four controls. Distinguished completion-only arguments from conflicting snapshots; added three demos. | `ccdc803`, `2c493d8` · [cases](REAL_WORLD_CASES.md) |
| T09 | Compared real consumer final objects for 15 fixed inputs across four pinned configurations. Added a separate Markdown/JSON lab. | `999ad64`, `3ae12a0` · [matrix and setup](CLIENT_COMPATIBILITY.md) |

### Why T04 is still open

The earlier readiness check found no installed local candidate advertising tool support. The owner chose to defer rather than download a model or substitute a remote one. Do not run live inference as part of onboarding or T10. The mock tests establish how controls affect a verdict; they say nothing about which models work. Only the owner can reopen the [separate live procedure](LOCAL-CHECK.md).

## Decisions that matter when changing code

1. **Keep evidence separate from conclusions.** The [product CLI](../src/cli.ts) orders slots as control JSON, control SSE, variant JSON, variant SSE. Each run is sequential. The profiles are `codex` (Responses namespace), `opencode` (introductory sentence requested), `chat` (two calls) and `llama-cpp` (explicit parallel flag). Parallel tool calls do not mean concurrent HTTP requests.
2. **Keep existing imports readable.** [Single runs](../src/report.ts) use `tct/1`; two to five local runs of one profile use `tct/series-1`. A failure is repeatable only if every run fails with the same ordered status/signal pairs. Any other series containing a failure is intermittent. Replay has no original bodies, so it cannot apply a new wire check retroactively. See [SPEC.md](../SPEC.md) before changing fields, ordering or exits.
3. **Separate wire evidence from consumer fidelity.** The [wire validator](../src/wire.ts) can report `DONE_ONLY` for consistent terminal-only arguments (REVIEW in isolation). It does not repair a conflicting prefix. The lab instead compares declared input values with the client's final object. Preserving a duplicate ID or truncated string is a match, not proof of validity. Its `tct/clients-1` output is not replay input.
4. **Keep SDKs out of the runtime.** The [fixture builder and comparator](../checks/clients/cases.ts) adds a common envelope to the reduced T08 examples. The [server](../checks/clients/server.ts) serves the same body for a case to every consumer. [Node](../checks/clients/node.ts) and [Python](../checks/clients/consumer.py) use real finalizers; the [lab CLI](../checks/clients/cli.ts) renders bounded observations. No SDK needs to be added to `src/` for an adapter.

## Verification baseline

Run the [six local commands](../CLAUDE.md#local-verification) before and after changes. Windows baseline: Node 24.19.0, npm 11.17.0, TypeScript 5.9.3 and Python 3.11.9. See [verification history](VERIFICATION.md) for earlier counts.

| Check | Expected at handoff |
|---|---|
| Core | 102 passed, including disposable HTTP servers |
| Default demo | Intentional FAIL / FLAT_NAME, exit 0; `node src/cli.ts replay examples/namespace-flat/bundle.json` exits 1 |
| TypeScript | Strict no-emit check passes independently of Node's loader |
| SDK | Five checks pass, including decoder-level observations |
| Package | 13 installed files; six installed demos match source output |
| Client lab | Five checks pass, including JSON/Markdown agreement and a missing-environment guard |

**112 tests, not 172.** The 60 matrix rows are observations within the lab, not additional tests. The input set is seven reconstructions, four controls and four synthetic variations. At T09 the four configurations produced 42 input matches, 10 call-count differences, five argument differences and three exceptions. This distribution is a baseline, not a target to optimize.

## Important limits and troubleshooting

- **Version choice:** both Pydantic AI 2.54.0 and 2.55.0 use OpenAI Python 3.26.0. The original report's 3.24.0 pin does not meet the newer extra's requirement. The standalone Python SDK comparison uses the 2.55.0 environment. OpenAI Node is pinned to 7.80.0.
- **Missing environments:** `TCT_CLIENT_ENVS` points to the parent of the two version directories, not a Python executable. A missing environment produces unverified rows and lab exit 3; the full regression suite must fail if required measurements are absent. A harness failure (exit 2) is not a client rejection. The [manual workflow](../.github/workflows/test.yml) omits this Python-dependent suite.
- **A useful first reproduction:** inspect `pydantic-9996` next to `full-summary`. With an empty summary both OpenAI finalizers returned zero calls. Filling just the summary restored two. Pydantic AI 2.54.0 retained IDs but lost arguments in both cases; 2.55.0 preserved both. Decoded events and final objects are different evidence.
- **Comparison limits:** the lab compares calls in fixture order. A reordered pair may appear changed. Identical bodies do not imply identical request payloads or network chunking. The product's `opencode` experiment checks the structured call, not the order of explanatory prose.
- **Unverified:** no full agent session, current provider defect, live model or production capture was established. The T09 lab was run on Windows, not Linux or macOS. Vercel AI SDK and LangChain were reviewed, not executed. See [related projects](COMPETITIVE_ANALYSIS.md) for the scope of the comparison.

## Proposed T10–T13 sequence

| Phase | First change | Acceptance evidence |
|---|---|---|
| T10 · Vercel AI SDK | Add a failing control for a pinned OpenAI provider adapter. Feed the existing loopback server through the actual provider rather than a mock language model. | A passing control and measured malformed case, a record of unsupported surfaces, and no change to existing consumer rows or installed package contents. |
| T11 · LangChain | Exercise a pinned OpenAI integration. Inspect invalid tool calls as well as accepted calls. | Distinguish rejected, discarded and invalid calls with controls for missing identity and truncated arguments. Keep raw exception text private. |
| T12 · Version regressions | Compare two pinned releases of one adapter against identical bodies. Start with the known Pydantic pair. | Detect the #9996 change without treating missing rows, unsupported cases or fixture revisions as regressions. Include an unchanged control. |
| T13 · Reproduction drafts | Produce a local, reviewable case summary linking provenance, wire signal and observed consumer behavior. | A developer can reproduce it offline. Tests reject sensitive fields and unsupported versions. No automatic upstream submission. |

Before expanding the matrix, review [the current assertions](../checks/clients/compare.test.ts). They assume four configurations and three Python-backed result sets when the environments are absent. Extend the expected coverage explicitly rather than dropping the count check. Agree on any new public schema before changing the existing one.
