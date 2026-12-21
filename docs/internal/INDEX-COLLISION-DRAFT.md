# Review draft: distinct streamed calls sharing an index

**Evidence update:** The author withdrew #16212. See the [source review](../REAL_WORLD_CASES.md) for #15457 and its follow-up.

**Disposition: related reports already exist. Do not open another issue.** This is a synthetic regression idea, not a reproduction against a current server. No issue, comment or pull request was submitted.

## Prior art and scope

A search of Ollama issues for streaming, tool calls and index found [#15457](https://github.com/ollama/ollama/issues/15457), [#15497](https://github.com/ollama/ollama/issues/15497) and [#16212](https://github.com/ollama/ollama/issues/16212). Their environments and parser paths need not be equivalent. The [contribution guide](https://github.com/ollama/ollama/blob/main/CONTRIBUTING.md) favors focused fixes and prior discussion of substantial changes. This draft proposes only a test condition. Check existing coverage and consult maintainers before adapting it upstream.

## Minimal test

From the project root on Node 24.12+:

```sh
node --test tests/index-collision.test.ts
node src/cli.ts demo index-conflict
```

The [standalone test](../../tests/index-collision.test.ts) sends two complete synthetic calls in separate in-memory SSE events. Both use the same declared function but have distinct identities. The choice, finish reason and terminal boundary are fixed. Only the second tool index changes.

| Input indices | Expected | Observed locally |
|---|---|---|
| 0 then 1 | Two distinguishable calls | OK |
| 0 then 0 | Reject conflicting identities | INDEX_COLLISION |

The built-in demo covers a different layout: both first fragments appear in one event. Its JSON variant passes and its SSE variant fails. Neither test exercises a server's emission code. A server-side test would need to assert distinct emitted indices on the relevant parser path; do not infer a parser defect from this consumer check.
