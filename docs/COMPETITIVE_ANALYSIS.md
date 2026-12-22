# Where the comparison fits

Source review, 2026-12-21, extended on 2026-12-22 after an outside review found missing projects. Links pin the default-branch revisions returned by GitHub during review, not moving release claims. This was a reading of documentation and relevant code, not a benchmark of those projects. A feature outside these paths is **unverified**, not necessarily missing.

| Project and revision | What the reviewed path measures | Overlap and distinction |
|---|---|---|
| [canitoolcall](https://github.com/redd34/canitoolcall/blob/6e43d2b24f021ae9444ef61c1f87dd42e7f599e4/README.md) | Its [runner](https://github.com/redd34/canitoolcall/blob/6e43d2b24f021ae9444ef61c1f87dd42e7f599e4/src/canitoolcall/runner.py) sends fixtures to isolated engine parser workers. The project also documents a live probe and read-only agent access to matrix data. | Closest methodological overlap: provenance, offline replay and real parsers. Its engine comparison starts with model output and tokens. T09 starts **after** serialization, with the response consumed by SDKs. |
| [CompatCanary](https://github.com/CognizenOrg/compatcanary/blob/177765cd85ab10bb2c0b1a9c28a16a442d64dc99/README.md) | [Probes](https://github.com/CognizenOrg/compatcanary/blob/177765cd85ab10bb2c0b1a9c28a16a442d64dc99/src/probes.js) check Chat chunks, completion markers, function arguments, structured output and Responses endpoints. | Strong overlap with endpoint smoke checks. Our question is what survives in the consumer's final object, not just what arrived. |
| [llmprobe](https://github.com/ddalcu/llmprobe/blob/d7adaec98676531fc5a4841e471d81fb79b1a481/README.md) | Separates implemented surfaces, normative conformance and model ability. Its [suite](https://github.com/ddalcu/llmprobe/blob/d7adaec98676531fc5a4841e471d81fb79b1a481/src/conformance/index.ts) registers Chat, Responses and Messages adapters and shares checks across surfaces. | Keep its distinction between coverage and correctness. T09 reports observations rather than a provider compliance score. |
| [willitcall](https://github.com/devYRPauli/willitcall/blob/c0e48415b190ec546a39b4c5d50ba7d44caaf7b6/README.md) | The [runner](https://github.com/devYRPauli/willitcall/blob/c0e48415b190ec546a39b4c5d50ba7d44caaf7b6/crates/wic-core/src/runner.rs) scores scenario responses with stack and sampling metadata. | Similar matrix and parallel-call focus. We remove generation variance by serving the same bytes to different consumers. |
| [Cuesheet](https://github.com/gmoustakas/cuesheet/blob/f54d4225a06f4a8712bbe81a30dd0b0cb8b528b1/README.md) | Its [HTTP transport](https://github.com/gmoustakas/cuesheet/blob/f54d4225a06f4a8712bbe81a30dd0b0cb8b528b1/src/cuesheet/transport.py) records and replays SDK traffic, including streaming chunks. | Repeatable SDK inputs are not novel. T09 uses authored reductions instead of recording traffic, and compares field-level outcomes. |
| [llm-mock](https://github.com/piyook/llm-mock/blob/6f0b8677ecf6795da03445cb9cac14ab04a79ab4/README.md) | Local simulation and replay, including [Responses streaming](https://github.com/piyook/llm-mock/blob/6f0b8677ecf6795da03445cb9cac14ab04a79ab4/src/api/responses/api.ts), delays and errors. | A local mock alone is not a differentiator. The T09 server only serves a closed set of fixtures; there is no recording or forwarding path. |

## Projects the first review missed

For these four, the README was read, plus the named files. The revisions are pinned in the same way.

| Project and revision | What it does | Overlap and distinction |
|---|---|---|
| [toolcall-conformance](https://github.com/LeeGyeongPil/toolcall-conformance/blob/570fa4bef9e46bc072df3db922079ca18a787e19/README.md) | Runs 11 tool-call checks against a server, including `tool_choice`, a round trip and raw evidence. Its [SDK check](https://github.com/LeeGyeongPil/toolcall-conformance/blob/570fa4bef9e46bc072df3db922079ca18a787e19/src/toolcall_conformance/checks/sdk.py) sends the request a second time through one official client. | **The closest overlap with `doctor`, with a wider set of checks.** Our differences are Responses streams, `inspect` for a response saved elsewhere, and five client setups compared on the same bytes instead of a new generation. |
| [openai-compatibility-tester](https://github.com/beranekio/openai-compatibility-tester/blob/ef96044bc046faf2e03346f7bd35ae38ff1a1377/README.md) | Calls an endpoint through the official Go SDK, for use in CI. | Much wider API surface. It reports whether one SDK accepts the endpoint, not what several SDKs return. |
| [Open Responses](https://github.com/openresponses/openresponses/blob/dce9ddb91921427c2ba06901c7dfaf0cc7056799/README.md) | A specification based on the Responses API, with its own compliance tests. | A specification with tests carries more authority than our local consistency rules. Prefer it for conformance questions. |
| [llm-interceptor](https://github.com/chouzz/llm-interceptor/blob/6d16249a7484c5e8be8b1e3d3287ad8a8f9a8335/README.md) | Captures the traffic between coding agents and their APIs through a proxy. | It shows real agent traffic, which we never record. It can be a source for a body to `inspect`. |

## A claim we can test

The [recorded matrix](CLIENT_COMPATIBILITY.md) now supports the claim: identical bodies produced different calls in clients that all returned without an error, and one version pair shows a fix.

A useful distinction is the **combination** of public incident provenance, a common HTTP body, pinned client finalizers, and separate call-count, argument, identity and termination evidence. This review does not establish market exclusivity. The test is whether identical input reveals a difference that an endpoint score would hide.

For example, [the completion-only case](REAL_WORLD_CASES.md) has usable final item events but an empty summary. Counting decoded events, validating a provider response, and inspecting the client's final calls answer different questions. Conversely a consumer that faithfully retains a duplicate ID has not established that routing is safe. Keep both observations rather than ranking the client by a single pass rate.
