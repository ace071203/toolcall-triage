# Release notes: 0.1.0 (draft, not published)

Tool Call Triage helps you find out whether a missing or broken tool call was malformed on the wire or lost by the client.

**What you can do**

- See 16 broken and healthy responses offline with `demo`.
- Compare a simple and a harder request on your own local server with `doctor`, and repeat it up to five times.
- Save evidence without prompts, arguments or model names, and turn it into an issue draft with `report`.
- Look up how five pinned SDK setups handled 15 identical responses with `clients`. No SDK or Python is needed.

**One finding.** For a stream whose arguments arrive only at completion, Pydantic AI 2.54.0 returned two calls without arguments and 2.55.0 returned both intact. The OpenAI Node and Python helpers returned no calls when the server's final summary was empty, which is what that summary said. None of them raised an error.

**Know the limits.** Fixtures are written by hand, and the matrix was recorded on Windows. One local server and one small model were [tested live](LIVE_VALIDATION.md); no full agent was run. Profiles named after agents are small experiments, and the project is not affiliated with any product it names.

Requires Node.js 24.12 or later. No runtime dependencies.
