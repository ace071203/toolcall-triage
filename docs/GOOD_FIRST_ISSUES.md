# Good first issues

Open tasks taken from known limits. They are candidates, not issues that users have filed.

| Task | Why it matters | Done when |
|---|---|---|
| Run the client matrix on Linux or macOS | The recorded matrix comes from Windows only | `npm run test:clients` passes, and the platform and any difference are written down |
| Show one case in `clients` | The matrix has 15 cases and no way to filter | `clients pydantic-9996` prints one case; an unknown name exits 2 without repeating it |
| Add a control with mixed text and tool output in Responses | Text and calls share one index space, which few fixtures exercise | A passing control and one variation with a wrong index are tested |
| Test a call split into one-character argument deltas | Current splits are coarse | A generated stream gives `OK` in the validator and in every client |
| Translate the short user guide | Only English and [Korean](ko/README.md) exist | A translated `docs/<language>/README.md` passes the link test |

See [CONTRIBUTING.md](../CONTRIBUTING.md) before you start.
