# Tool Call Triage for Claude Code

@AGENTS.md

[AGENTS.md](AGENTS.md) is the shared source of truth. **Start here** covers coding and review conventions, **Product boundaries** governs network and evidence handling, and **Private project workflow** governs commits, authentication and pushes. Apply those rules to the current task. Edit shared rules there, not here.

Read the [developer handoff](docs/internal/HANDOFF.md) before changing code. The original [Codex prompt](docs/internal/CODEX_START.md) and the [first sprint plan](docs/internal/ROADMAP-2026-12.ko.md) are historical, not instructions to restart T01. T04 was completed on 2026-12-22; see [live validation](docs/LIVE_VALIDATION.md). A new download or live run needs the owner's approval.

## Which layer are you changing?

Tool Call Triage helps developers distinguish a malformed tool-call response from a client that consumes it differently.

- **Product:** [src/](src/) implements `demo`, `doctor`, `replay` and `report`. It compares control and variant requests in JSON and SSE, then summarizes single or repeated runs. See [architecture](ARCHITECTURE.md) and [contracts](SPEC.md).
- **Regression inputs:** [tests/](tests/) contains core and loopback tests, including [T08 fixtures](tests/fixtures/t08/). [examples/](examples/) contains stable evidence and drafts, not raw responses.
- **Development only:** [checks/](checks/) covers packaging, SDK decoding and the [cross-client lab](checks/clients/). Start new consumer adapters here, not in the installed CLI. [docs/](docs/) records provenance, limits and results.

## Local verification

Run from the repository root. The first two commands need only Node 24.12+ and npm. For the remaining checks use the Node development setup in [AGENTS.md](AGENTS.md) and the two isolated Python environments in the [client guide](docs/CLIENT_COMPATIBILITY.md#development-setup).

```sh
npm test
npm run demo
npm run typecheck
npm run test:sdk
npm run test:pack
npm run test:clients
```

Compare results to the [handoff baseline](docs/internal/HANDOFF.md#verification-baseline). Inspect the actual matrix with `npm run --silent clients` or `npm run --silent clients -- --json`. A completed comparison is not a verdict that all clients behaved correctly.

## Before committing

Check `git status -sb` and review `git diff --cached` and `git diff --cached --check`. Use the [private workflow](AGENTS.md#private-project-workflow) for each feature. The local client suite is separate from the manual hosted workflow; do not trigger a remote run.
