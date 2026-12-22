# Roadmap

No dates are promised. An item moves up when a reproducible report shows that it would have helped someone.

## Next

- **Saved responses in the client comparison.** `inspect` checks the format only. Reading the same file with the SDKs a user has installed would show which client loses a call. A saved file has no expected result, so the output could say that clients differ, not which one is right.
- **A second live server.** [One server and one small model](docs/LIVE_VALIDATION.md) were tested. Another server would show which findings are specific to it.
- **Live responses in the client matrix.** The unopened reasoning part was found by SDKs, not by the validator. Add a reduced, invented version as a matrix case.
- **Second version pair.** The version comparison covers one known change in Pydantic AI. A second client with an unchanged and a changed case would test the classifier on something it was not built around.
- **Linux and macOS results.** The client matrix was recorded on Windows only.

## Later

- **LangChain OpenAI integration.** It keeps invalid calls in a separate collection, so an adapter must read both collections before reporting a loss.
- **Node.js 22 support for the installed CLI.** The package ships compiled JavaScript, but only 24.12 and later is tested.
- **More wire surfaces** such as custom tools or Anthropic Messages, once a public incident needs them.

## Not planned

- Repairing or executing tool calls, proxying traffic, or recording prompts and responses.
- Ranking clients or models by a single score.
- Submitting reports to other projects automatically.

Suggestions belong in [GitHub Issues](CONTRIBUTING.md#report-a-problem). Include the smallest response body that shows the problem, with private values replaced.
