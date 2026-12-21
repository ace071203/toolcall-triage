# 왜 로컬 도구 호출 진단부터 시작하나

2026년 12월 21일 · 1차 보고서 3~5장과 2차 보고서 5~13장을 비교한 설계 기록

## 결론

첫 버전은 **같은 서버에서 간단한 요청과 에이전트에 가까운 요청의 차이를 보여 주고, 다른 개발자가 확인할 수 있는 리포트를 만드는 CLI**로 좁혔다. 사용자가 실제로 이 파일을 유지관리자와 공유할 가치를 느끼는지는 아직 검증해야 한다.

| 판단 항목 | 1차 제안 | 2차 보고서와 이번 결정 |
|---|---|---|
| 중심 기능 | 일반 호환성 검사와 공개 표 | 단순 호출은 되는데 특정 요청이 실패하는 순간을 분리 |
| 복구 프록시 | 후보 4위, 결합 검토 | 2차 요약과 본문이 다르다. 12장의 명세에 따라 자동 교정과 전달 프록시는 제외 |
| 증거 | 오류 사례와 저장소 수 | 직접 만든 합성 검사와 확인한 이슈를 분리. 실사용과 수요는 미검증 |
| 언어 | Python | TypeScript. 우선 Node 내장 기능만 사용하고 실제 SDK 대조는 다음 과제로 분리 |
| 재현 | 원본 요청·응답 저장 | 공개용 파일은 판정에 필요한 식별자와 숫자로 제한. 서버에서 다시 생성한 원문 대조는 별도 실험 |
| 이름 | callcheck 등 | [Local AI Doctor](https://pypi.org/project/local-ai-doctor/)와 [AgentRepro](https://github.com/bhanuprakashvangala/AgentRepro)는 이미 사용 중이다. Tool Call Triage는 임시명이다. 등록 가능 여부와 상표는 미확인 |

2차 보고서 자체 점수는 에이전트 진단 72점, 기존 프로젝트 기여 70점, 검사기와 프록시 결합 48점이다. 1차 보고서와 배점이 달라 점수 차이로 시장 성장이나 하락을 해석하지 않았다. 보고서의 순위는 공모 선정 가능성과 관계없다.

## 재확인한 자료와 사용 범위

| 원문 | 관찰한 내용 | 이 프로젝트에 반영한 방식 |
|---|---|---|
| [Ollama #18284](https://github.com/ollama/ollama/issues/18284) · [Codex #23186](https://github.com/openai/codex/issues/23186) | 네임스페이스가 합쳐지거나 요청이 거절되는 사례다. 첫 이슈는 중복으로 종료됐다. | `namespace-flat`과 `namespace-rejected`로 서로 다른 증상을 분리했다. 현재 버전의 결함으로 단정하지 않는다. |
| [Ollama #18530](https://github.com/ollama/ollama/issues/18530) · [변경 제안 #19764](https://github.com/ollama/ollama/pull/19764) | 최초 보고의 Ollama는 0.34.2다. 0.40.16은 후속 실험에서 사용했다. | `markup-only`에서 설명문 뒤의 예시 문자열을 실제 호출로 해석하지 않는다. 특정 릴리스에서 해결됐다는 표시는 보류한다. |
| [Ollama #16212](https://github.com/ollama/ollama/issues/16212) | 작성자가 [잘못 등록했다고 밝혔다](https://github.com/ollama/ollama/issues/16212#issuecomment-4481072951). 독립적인 근거로 사용하지 않는다. | [T08](../REAL_WORLD_CASES.md)은 [#15457](https://github.com/ollama/ollama/issues/15457)을 근거로 한 인덱스에 서로 다른 ID가 등장하는 상황을 검사한다. |
| [llama.cpp #27966](https://github.com/ggml-org/llama.cpp/issues/27966) · [#20198](https://github.com/ggml-org/llama.cpp/issues/20198) | 서로 다른 호출이 같은 ID를 쓰거나 함수 인자가 객체로 전송된 사례다. | `reused-id`와 `object-args`를 분리했다. |
| [CanIToolCall](https://github.com/redd34/canitoolcall) · [CompatCanary](https://github.com/CognizenOrg/compatcanary) | 기존 도구도 파서 재생, 실시간 검사, 스트리밍, CI 및 리포트 일부를 제공한다. | 전체 도구 목록을 늘리기 전에 요청 변경 한 가지가 진단에 얼마나 도움이 되는지 본다. |

위 링크는 문제의 출처다. 예제는 직접 만든 가상 함수와 응답만 사용했다. 코드 실행으로 해당 깃허브 이슈를 재현했다는 뜻은 아니다. 보고서에 언급된 `leadfoot59/llm-tool-call-doctor`의 기능과 보급 수치는 별도로 확인할 수 없어 경쟁 판정의 근거에서 뺐다.

## 확인이 더 필요한 가설

1. 실제 코딩 에이전트가 보내는 요청 형태와 최소 실험의 차이를 공개 소스 버전별로 기록해야 한다. 현재 프로필에는 MCP 세션, 사용자 설정과 실제 SDK가 없다.
2. HTTP 200에서 코드가 달라도 모델의 샘플링 변동 때문일 수 있다. 다음 작업은 별도 실행들의 결과를 다시 조립할 수 있도록 보존한다.
3. 공개용 요약으로는 실제 서버의 내부 파싱 과정을 재현할 수 없다. 유지관리자에게 필요한 정보가 무엇인지 실제 피드백을 받아 결정한다.

## 구현 참고 자료

- [함수 도구의 네임스페이스와 스트리밍](https://developers.openai.com/api/docs/guides/function-calling)
- [Responses API 이벤트](https://developers.openai.com/api/reference/resources/responses/streaming-events)
- [Ollama의 OpenAI 호환 경로](https://docs.ollama.com/api/openai-compatibility)
- [SSE 이벤트 경계](https://html.spec.whatwg.org/multipage/server-sent-events.html)
- [Node.js TypeScript 실행](https://nodejs.org/api/typescript.html)
- [Codex 저장소 지침](https://developers.openai.com/codex/guides/agents-md/)
