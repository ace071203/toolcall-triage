# Changelog

## Unreleased

### T02 — Development checks

- Pinned TypeScript and Node types for strict, no-emit checking. Preserved the install-free CLI and core suite.
- Fixed the exact-key validator's inferred type and added a temporary compiled-install smoke test. The manual workflow runs the same checks.

### T01 — Repeat comparisons

- Added `doctor --runs 1..5` and offline replay and reporting for `tct/series-1`. Single comparisons retain `tct/1`.
- Added repeatable and intermittent verdicts, run counts and per-slot frequencies. Covered all outcomes with synthetic and loopback tests.
- Established private, reviewed feature commits and manual-only hosted checks.
