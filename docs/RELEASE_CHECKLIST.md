# Release checklist

For the first public release, `0.1.0`. A checked box was verified on the release candidate. An open box needs the owner or can only happen at release time.

## Ready in the repository

- [x] Version, changelog and [release notes draft](RELEASE_NOTES_0.1.0.md)
- [x] Apache 2.0 license text and package metadata. The package has no runtime dependencies, so it redistributes no third-party code.
- [x] Development dependencies carry MIT, ISC, Apache-2.0, BSD-3-Clause/AFL-2.1 or similar permissive licenses. They are not shipped.
- [x] The real tarball installs offline into an empty project, and its commands match the checkout
- [x] No credential patterns or personal paths in tracked files or Git history
- [x] Contribution, support, security and conduct documents, and issue templates
- [x] `"private": true` still blocks an accidental `npm publish`

## Owner decisions

- [ ] Approve making the repository public. Git history and [internal development records](internal/TASKS.md) become public with it.
- [ ] Decide whether `docs/internal/` stays. Removing it later does not remove it from history.
- [ ] Confirm the name. The npm registry returned no package called `toolcall-triage` on 2026-12-22. That is not a reservation, and trademarks were not checked.
- [ ] Choose who holds the npm package and the copyright line, if one is wanted
- [ ] Decide whether the deferred live server check must happen before release

## On release day

1. [ ] Make the repository public.
2. [ ] Enable **Settings → Security → Private vulnerability reporting**. Confirm that the Security tab shows **Report a vulnerability**, then update [SECURITY.md](../SECURITY.md).
3. [ ] Create the labels used by the templates: `bug`, `enhancement`, `compatibility`, `good first issue`.
4. [ ] Set the description and topics below.
5. [ ] Run the manual workflow once and read the result. It covers Linux without the Python clients. Check the billing terms first.
6. [ ] Remove `"private": true`, and update `checks/pack.ts`, which asserts it.
7. [ ] Run every command in [Verification](#verification) again from a fresh clone.
8. [ ] Tag `v0.1.0`, publish to npm with two-factor authentication, and create the GitHub release.
9. [ ] Install the published package in an empty folder and run `npx toolcall-triage demo namespace-flat`.
10. [ ] Replace the preview note and the clone instructions in the README with the npm command.

If something is wrong after publishing, deprecate the version and release a fix. Do not reuse a version number.

## Repository profile

**Description:** Find out whether a tool call was malformed on the wire or lost by the client. Offline demos, a local endpoint check and a recorded SDK comparison.

**Topics:** `tool-calling` `function-calling` `openai-compatible` `llm` `sse` `debugging` `compatibility` `local-llm` `cli` `typescript`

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

Write down each report as confirmed, not reproduced or out of scope. Stars, downloads and page views say little about usefulness. If nobody reports anything in 30 days, that is a result too: improve how the project explains itself before adding clients. Longer review points are in the [original plan](internal/ROADMAP-2026-12.ko.md) (Korean).

### Regular maintenance

- **When a report arrives:** check it for private data first, then reproduce it with the smallest body.
- **About once a month:** run `npm audit`, look at releases of the pinned clients and decide whether a new version is worth measuring. Update one client at a time and record the matrix again.
- **Every release:** run the full verification list, update the changelog and check that old `tct/1` and `tct/series-1` files still open.
- **If maintenance stops:** say so at the top of the README and archive the repository.
