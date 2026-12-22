# Release checklist

For `0.2.0`, with the record of the first public release, `0.1.0`. A checked box was verified. An open box still needs the owner.

## Ready in the repository

- [x] Version, changelog and [release notes](RELEASE_NOTES_0.2.0.md). The [notes for 0.1.0](RELEASE_NOTES_0.1.0.md) stay as they were.
- [x] Apache 2.0 license text and package metadata. The package has no runtime dependencies, so it redistributes no third-party code.
- [x] Development dependencies carry MIT, ISC, Apache-2.0, BSD-3-Clause/AFL-2.1 or similar permissive licenses. They are not shipped.
- [x] The real tarball installs offline into an empty project, and its commands match the checkout
- [x] No credential patterns or personal paths in tracked files or Git history
- [x] Internal planning notes removed. Technical records stay in [docs/internal](internal/HANDOFF.md).
- [x] Contribution, support, security and conduct documents, and issue templates
- [x] [Live check](LIVE_VALIDATION.md) with one local server and model

## Owner decisions

- [x] Make the repository public. Approved and done on 2026-12-22, with the full Git history.
- [x] Publish 0.1.0 to npm from the account `ace071203`. Approved on 2026-12-22. Trademarks were not checked.
- [x] Push `main`, tag `v0.2.0`, create the GitHub release and publish 0.2.0 to npm. Approved and done on 2026-12-22. The published file is identical to the verified one, and `npx` ran it from the npm registry with an empty cache on Windows and Ubuntu.

## Repository settings

Set on 2026-12-22, when the repository became public.

- [x] Private vulnerability reporting is on, and the Security page shows **Report a vulnerability** to signed-out visitors.
- [x] Secret scanning and push protection are on.
- [x] The `Protect main` ruleset blocks force pushes and deletion, with no bypass.
- [x] Actions use a read-only token, and workflows from all external contributors need approval. The only workflow starts by hand.
- [x] Dependabot alerts are on. Automatic update pull requests are off.
- [x] The labels used by the issue forms, the description and the topics below exist.

## Release

- [x] The date of 0.2.0 is set in the changelog. Correct it if the release happens on another day.
- [ ] Run the manual workflow and read the result. It covers Linux without the Python clients. It has not run on GitHub yet and needs the owner's approval.

For each version, run every command in [Verification](#verification) from a fresh clone. Tag that commit, then create the GitHub release from its release notes. Links in the notes point to the tag.

### npm

- [x] The package is publishable, and the README shows the `npx` commands.
- [x] `npm publish --dry-run` lists only the expected files. The three README commands ran from a clean cache against a disposable local registry.

For each version:

1. Sign in with an npm account that uses two-factor authentication. **npm publishes the account's email address with every version, and later changes do not remove it.**
2. Commit and push first, because the npm page takes its banner and links from the repository.
3. Run `npm publish`. npm can take a few minutes to show the version after it accepts the upload; do not publish again. Then run `npx toolcall-triage demo namespace-flat` in an empty folder and check the package page.

If something is wrong after publishing, deprecate the version and release a fix. Do not reuse a version number.

## Repository profile

**Description:** Check a local LLM server's tool calls and compare how OpenAI, Pydantic AI and Vercel SDKs handle the same test responses. No runtime dependencies.

**Topics:** `tool-calling` `function-calling` `openai-compatible` `llm` `local-llm` `ollama` `llama-cpp` `sse` `streaming` `debugging` `compatibility` `cli` `typescript` `nodejs`

## Verification

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm test
npm run typecheck
npm run test:sdk
npm run test:pack
npm run test:clients
npm run demo
npm run --silent clients
npm run --silent clients -- --json
```

## After release

### First 30 days: learn before adding features

The question is whether the tool helps someone find the failing side faster. Listen where people already are, in public GitHub issues. Do not contact people directly, add telemetry or ask for private logs.

| What to look at | How | What it would change |
|---|---|---|
| Can a new user finish the quick start? | Issues about setup, Windows, Node versions | Fix the README or error message first |
| Which question did the output answer? | Ask reporters two things: what were you trying to find out, and which line helped? | Wording and the next-step text |
| Wrong verdicts | Bug reports with an edited body | A paired regression case, before any new feature |
| Missing clients or versions | Compatibility reports | Order of the [roadmap](../ROADMAP.md) |

Write down each report as confirmed, not reproduced or out of scope. Stars, downloads and page views say little about usefulness. If nobody reports anything in 30 days, that is a result too: improve how the project explains itself before adding clients.

### Regular maintenance

- **When a report arrives:** check it for private data first, then reproduce it with the smallest body.
- **About once a month:** run `npm audit`, look at releases of the pinned clients and decide whether a new version is worth measuring. Update one client at a time and record the matrix again.
- **Every release:** run the full verification list, update the changelog and check that old `tct/1` and `tct/series-1` files still open.
- **If maintenance stops:** say so at the top of the README and archive the repository.
