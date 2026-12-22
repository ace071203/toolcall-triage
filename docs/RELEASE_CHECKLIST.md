# Release checklist

For the first public release, `0.1.0`. A checked box was verified on the release candidate. An open box needs the owner or can only happen at release time.

## Ready in the repository

- [x] Version, changelog and [release notes](RELEASE_NOTES_0.1.0.md)
- [x] Apache 2.0 license text and package metadata. The package has no runtime dependencies, so it redistributes no third-party code.
- [x] Development dependencies carry MIT, ISC, Apache-2.0, BSD-3-Clause/AFL-2.1 or similar permissive licenses. They are not shipped.
- [x] The real tarball installs offline into an empty project, and its commands match the checkout
- [x] No credential patterns or personal paths in tracked files or Git history
- [x] Internal planning notes removed. Technical records stay in [docs/internal](internal/HANDOFF.md).
- [x] Contribution, support, security and conduct documents, and issue templates
- [x] `"private": true` still blocks an accidental `npm publish`
- [x] [Live check](LIVE_VALIDATION.md) with one local server and model

## Owner decisions

- [ ] Approve making the repository public. Git history becomes public with it, including planning notes that were later deleted and the co-author lines.
- [ ] Confirm the name. The npm registry returned no package called `toolcall-triage` on 2026-12-22. That is not a reservation, and trademarks were not checked.
- [ ] Decide whether and when to publish to npm, and who holds the package.

## Right after the repository becomes public

Do steps 1 to 3 before you share the link.

1. [ ] **Private vulnerability reporting.** Enable it in the security section of the repository settings. Open the Security tab while signed out of the owner account, or ask someone else to, and confirm that **Report a vulnerability** is shown.
2. [ ] **SECURITY.md.** Only after step 1 works, replace the first section with: "Open the **Security** tab and choose **Report a vulnerability**. Do not post details in a public issue. There is no guaranteed response time. Only the latest release receives fixes."
3. [ ] **Secret scanning and push protection.** Confirm that both are on.
4. [ ] **Branch rule for `main`.** Block force pushes and deletion.
5. [ ] **Actions.** Keep the default token read-only and require approval for workflows from outside contributors. The only workflow starts by hand.
6. [ ] **Labels.** Create `compatibility`. Check that `bug`, `enhancement` and `good first issue` exist. The issue forms use the first three.
7. [ ] **Profile.** Set the description and topics below. Turn off the wiki and projects if you do not use them.
8. [ ] **Rendering.** Check the README banner, the Korean guide and all three issue forms while signed out.
9. [ ] **Dependabot alerts.** Turn them on for the development dependencies.

## Release

1. [ ] Run the manual workflow once and read the result. It covers Linux without the Python clients.
2. [ ] Run every command in [Verification](#verification) again from a fresh clone.
3. [ ] Set the date of 0.1.0 in the changelog.
4. [ ] Tag `v0.1.0`, then create the GitHub release from the [release notes](RELEASE_NOTES_0.1.0.md). Their links work only once the tag exists.

If you also publish to npm:

1. [ ] Remove `"private": true`, and update `checks/pack.ts`, which asserts it.
2. [ ] Publish with two-factor authentication. Then install the package in an empty folder and run `npx toolcall-triage demo namespace-flat`.
3. [ ] Replace the preview note and the clone instructions in the README with the npm command.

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
