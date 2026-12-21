# Contributing

Thanks for helping. The most useful contribution is a small response body that one client handles differently from another, or that the CLI judges wrongly.

## Report a problem

Open a GitHub issue and pick a template. Before you post:

1. Replace every ID, argument value, model name, host, path and message with invented ones. Keep the structure: field names, event order, indices and finish reasons.
2. Remove API keys, cookies, `Authorization` headers, prompts, user names and home directories. If a key was ever in the text, revoke it; deleting the text is not enough.
3. Prefer `bundle.json` over raw traffic. It holds only status codes and signal names.
4. Say where the body came from: captured and edited, copied from a public issue, or written by hand.

Security problems do not belong in a public issue. See [SECURITY.md](SECURITY.md).

## Set up

You need Node.js 24.12 or later. The CLI and core tests need no install:

```sh
npm test
npm run demo
```

For type checks, SDK checks and packaging:

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run typecheck
npm run test:sdk
npm run test:pack
```

Only the full client comparison needs Python 3.11 and two virtual environments. Follow the [setup in the client guide](docs/CLIENT_COMPATIBILITY.md#development-setup), then run `npm run test:clients`. If you cannot run it, say so in the pull request.

## Make a change

- Start with a failing test. Include a control that passes both before and after.
- Keep the change small. Code, comments and diagnostics are in English.
- The runtime has no dependencies. SDKs stay in `devDependencies` and in [checks/](checks/).
- `tct/1` and `tct/series-1` files from earlier versions must keep working. A contract change needs an update to [SPEC.md](SPEC.md) and its tests.
- Error messages are fixed strings. Never print an argument, path, response body or exception text.
- Tests use loopback servers only. Do not call a provider or a model.

[ARCHITECTURE.md](ARCHITECTURE.md) explains which module does what. [AGENTS.md](AGENTS.md) holds the same rules for coding agents.

### Add a regression case

1. Add the smallest body that shows the symptom to `tests/fixtures/`. Use the `echo_color` tool and invented IDs. Git ignores `*.sse` to prevent accidental captures, so add a reviewed fixture with `git add -f`.
2. Pair it with an existing passing control in [tests/public-cases.test.ts](tests/public-cases.test.ts), and state the expected signal.
3. Describe the source in [docs/REAL_WORLD_CASES.md](docs/REAL_WORLD_CASES.md): what was reported, on which version, and what your reduction leaves out. A closed issue is not proof of a fix.
4. To include it in the client matrix, add a `sample` in [checks/clients/cases.ts](checks/clients/cases.ts) and record the matrix again.

### Add a client

1. Pin an exact version in `devDependencies`, or in the Python requirements.
2. Write an adapter beside [vercel.ts](checks/clients/vercel.ts). Send requests to the shared loopback server through the client's real parser, not through a mock model.
3. Return the final calls, finish reason, and whether the client warned about or flagged a call. Map only parse and validation failures to `rejected`. A network or setup failure must throw.
4. Make all four controls match before you interpret any other row. If a control fails, suspect the fixture or adapter first.
5. Register the client in `clients`, extend the expected rows in the tests, then run `npm run clients:record`. Existing rows must not change.

## Pull requests

Describe the behavior before and after, list the commands you ran, and name what you did not test. By contributing you agree that your work is licensed under [Apache 2.0](LICENSE).

## Versions and maintenance

- Releases follow semantic versioning. Before 1.0, a minor release may change the CLI; the changelog says so. Evidence formats carry their own version in `schema`.
- Client pins are updated deliberately, together with a newly recorded matrix. Results for an old version are not claims about a new one.
- Each release supports the Node.js range in `package.json`. Only the latest release receives fixes.
- This is a small project. Reviews happen when a maintainer has time, and there is no guaranteed response time.

Looking for a first task? See [good first issues](docs/GOOD_FIRST_ISSUES.md).
