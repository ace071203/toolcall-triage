# 개발 작업과 완료 기준

작업 번호는 개발 순서를 뜻한다. 완료 표시는 실제로 검증한 범위에만 적용한다. 첫 공개 전까지의 기록이며, 외부 기여는 초안으로만 남겼다. [변경 기록](../../CHANGELOG.md)과 [개발 지침](../../AGENTS.md)을 함께 확인한다.

## T00 · 완료 · 비교 가능한 진단 한 번

- [x] `codex`, `opencode`, `chat` 실험마다 대조·변형 요청을 JSON과 SSE로 한 번씩 비교한다.
- [x] 네트워크 없는 예시 12종, 저장된 결과 예시 3종, 실제 루프백 HTTP 테스트를 제공한다.
- [x] 제어할 수 없는 응답 본문을 내보내지 않고 `bundle.json`과 `issue.md`를 생성한다.
- [x] 기존 디렉터리 덮어쓰기, 알 수 없는 키, 잘못된 버전과 외부 주소를 거부한다.
- [x] `npm test`에서 단위 테스트와 임시 서버 테스트를 함께 실행한다.

## T01 · 완료 · 같은 조건으로 반복 실행

**사용자 질문**　같은 설정으로 다시 실행해도 같은 현상이 나오나?

- [x] 기존 36개 테스트를 유지하고 [CLI 테스트](../../tests/cli.test.ts)에 실패 사례부터 추가했다.
- [x] `src/cli.ts`에서 단일 비교를 분리하고 `doctor --runs N`을 검증한 뒤 순차 실행한다.
- [x] `src/series.ts`가 기존 `validate`와 `assess`로 각 실행을 검증하고 묶음 판정과 통계를 계산한다.
- [x] JSON에는 관측값만 보존하고 `replay`와 `report`에서 판정, 유형별 건수와 요청별 분포를 다시 계산한다.
- [x] 도움말, README, [SPEC.md](../../SPEC.md)와 아키텍처 설명을 갱신했다. 검증 범위는 합성 응답과 임시 루프백 서버다.

| 필수 검증 | 합격 조건 |
|---|---|
| 옵션 생략과 `--runs 1` | 같은 입력에서 기존 번들, 보고서, 종료 코드가 동일 |
| `--runs 0`, `6`, `1.5`, `02`, `--runs` 누락값 | 종료 2, 서버가 받은 요청 0개 |
| `--runs 5` | 정확히 20회 POST, 최대 동시 요청 1개, 도구 실행 0회 |
| 성공 1회와 동일 조건의 실패 1회 | `INTERMITTENT`, 종료 3, 두 실행의 네 관측값을 모두 보존 |
| 동일 실패 3회 | `REPEATABLE`, 종료 1 |
| 서로 다른 실패 2회 | `INTERMITTENT`, 종료 3 |
| 전부 성공, 전부 연결 불가, 성공과 보류의 혼합 | 각각 `PASS/0`, `BLOCKED/2`, `REVIEW/3` |
| 손상된 묶음, 다른 프로필 혼합, 중첩, 자유 텍스트 | 모두 거부하고 입력 내용은 출력하지 않음 |
| 파일 재생 | 새 요청 없이 같은 판정과 통계 복원. 이슈 초안에도 N과 결과 분포가 표시됨 |

## T02 · 완료 · 정적 검사와 배포 기반

- [x] 개발용 TypeScript 5.9.3과 Node 타입 24.19.5를 고정하고 lockfile을 갱신했다. 직접 실행과 기본 테스트에는 설치가 필요 없다.
- [x] `strict`, `noEmit`, `allowImportingTsExtensions`, `erasableSyntaxOnly`로 소스·테스트·개발 검사를 확인했다.
- [x] 로컬 검증 명령을 수동 CI에 반영했다. 원격 CI는 실행하지 않았다.
- [x] `npm run test:pack`으로 임시 오프라인 설치와 원본 데모 출력 일치를 검증했다. 패키지는 비공개다.

## T03 · 완료 · 클라이언트 요청 형식 비교

- [x] [비교표](CODEX-COMPARISON.md)에 Codex rust-v0.179.0의 커밋과 경로를 기록했다.
- [x] 공개 요청 생성 코드와 합성 프로필의 구조만 비교했다.
- [x] `npm run test:sdk`로 openai 7.80.0의 SSE 디코더와 로컬 검증기에 같은 합성 응답 세 가지를 입력했다.
- [x] `synthetic`, `source-reviewed`, `client-tested`를 분리했다. 전체 클라이언트는 미검증이다.

## T04 · 완료(2026-12-22) · 실제 로컬 서버 한 조합 검증

**소유자 승인으로 Ollama와 `qwen3:1.7b` 한 조합을 검증했다.** 결과는 [LIVE_VALIDATION.md](../LIVE_VALIDATION.md)에 있다. 다른 모델 다운로드와 원격 모델 실행은 별도 승인이 필요하다.

- [x] 로컬 Ollama와 도구 호출을 지원하는 모델 한 개를 선택했다. 소유자 지시에 따라 버전과 모델 이름을 공개 문서에 기록했다. 응답 원문은 저장소에 넣지 않았다.
- [x] 기본 호출, `opencode`의 설명 문장 변형, `codex`의 네임스페이스 변형을 나눠 확인한다. 제어 요청이 실패하면 변형만의 문제로 분류하지 않는다.
- [x] [로컬 확인 절차](LOCAL-CHECK.md)에 모의실험과 미실행 항목을 분리했다. 설치된 로컬 후보가 도구 지원을 표시하지 않아 실모델 생성은 보류했다. 다운로드·원격 모델 호출은 하지 않았다.
- [x] 임시 HTTP 서버에서 두 경로 모두 변형 요청을 422로 고정하고 대조군 전체 통과(FAIL), 전체 불가(BLOCKED), 일부만 통과(REVIEW)를 구분했다.

### 실모델과 독립적인 회귀 검사

- [x] [전송 테스트](../../tests/transport.test.ts)에서 중복·누락 헤더, 미지원 인코딩, 1 MiB 경계, UTF-8·줄바꿈 분할, 중단·시간 초과와 리다이렉트 차단을 검증한다.
- [x] [CLI 테스트](../../tests/cli.test.ts)에서 잘못된 헤더가 있는 정상 본문의 오판을 방지하고, 저장·재생·이슈 초안에서 판정과 비공개 정보 제외를 확인한다.

## T05 · 초안 완료 · 기존 프로젝트에 유용한 사례 남기기

- [x] Ollama의 인덱스 관련 이슈 세 건과 기여 지침을 [검토 초안](INDEX-COLLISION-DRAFT.md)에 연결했다.
- [x] 서로 다른 두 이벤트의 인덱스만 바꾼 합성 회귀 테스트를 추가했다. 서버에서 재현했다는 뜻은 아니다.
- [x] 유사 보고가 있어 새 이슈나 PR을 제출하지 않았다. 외부 기여는 별도 승인 대상이다.

## T06 · 프로필 구현 완료 · 다음 버전 후보

- [x] [사용자 보고](https://github.com/ggml-org/llama.cpp/issues/27966)를 참고해 llama.cpp의 병렬 호출 ID 검사를 우선했다. `llama-cpp` 프로필과 합성 데모를 추가했다. 실제 서버 호환성은 미검증이다.
- 보류: 유지관리자의 별도 요청이 없는 재사용 GitHub Action, 다중 턴 비교, 버전별 지식 표는 추가하지 않았다.
- [x] [비공개 검토 기록](VERIFICATION.md)에서 임시 이름, 라이선스 문서, 패키지 포함 파일과 테스트를 확인했다. 공개·배포 승인이나 이름 사용 권리 확인을 뜻하지 않는다.

## T07 · 완료 · 호출 완료 판정과 Windows 설치 검증

- [x] 출력 폴더를 미리 확보한다. 사용할 수 없는 경로는 첫 요청 전에 거절한다.
- [x] 미완료 호출, 출력 인덱스 충돌 및 종류 변경, 오류 이벤트, 종료 사유, 주석 처리를 테스트한다.
- [x] 실제 npm 압축 파일을 임시 폴더에 오프라인으로 설치하고 명령과 포함 파일을 검증한다.
- [x] 메시지 완료 순서, 최종 요약의 ID 변경과 항목 누락을 추가로 검증했다. 미완료 호출은 정상 처리하지 않고 저장 및 재생에서도 보류한다.
- [x] Windows에서 설치한 `toolcall-triage.cmd`의 데모 3개를 소스와 비교했다. [검증 기록](VERIFICATION.md)을 갱신했다. T04 실모델 검증은 별개로 보류한다.

## T08 · Public incident regressions · complete

- [x] Distinguish Responses arguments first seen at completion from conflicting partial streams. Keep the result uncertain, not a pass.
- [x] Pair [seven historical reconstructions](../REAL_WORLD_CASES.md) with passing controls, offline demos and linked source notes. Separate reports from synthetic tests and live captures.
- [x] Check incomplete and conflicting arguments, valid splits, replay, reporting, the offline SDK decoder and the installed CLI. Record [Windows results](VERIFICATION.md).
- T04 remains deferred. These checks do not establish current live compatibility.

## T09 · Cross-client compatibility · complete

- [x] Review [related projects](../COMPETITIVE_ANALYSIS.md) and compare the Node SDK's final objects with declared input fields, independently of the wire verdict.
- [x] Compare OpenAI Python 3.26.0 and Pydantic AI 2.54.0/2.55.0 with the same response bodies. Record CLI, JSON and Markdown [results and limitations](../CLIENT_COMPATIBILITY.md).
- [x] Exercise 15 inputs across four pinned configurations, including an alternate final summary and interleaved calls. Keep development environments outside the runtime. Vercel AI SDK and LangChain were reviewed but not run; T04 remains deferred.

## T10 · Core features and user experience

- [x] Each invalid input has its own fixed message and fix. `--version`, installed command name, 80-column help, and a wrapped terminal view with a next step. Piped Markdown, JSON and drafts are byte-identical to T09.
- [x] The Vercel AI SDK runs through its real OpenAI provider. A missing `status` in the shared envelope first rejected a correct control; fixing the fixture left the other 60 observations unchanged.
- [x] The lab reports the wire signal, attribution, a summary per client and changes between versions.
- [x] `clients` prints the recorded matrix offline. Recorded and measured output are labeled, and a test compares them.
- [x] English public documents, Korean user guide, internal records in this folder, logo and banner. A test checks every relative link.

## T11 · Independent quality review

- [x] Claude and Codex reviewed separately. Findings and fixes are in the [verification record](VERIFICATION.md).

## T12 · Release candidate

- [x] Version 0.1.0, changelog, release notes draft, package metadata, name lookup and [release checklist](../RELEASE_CHECKLIST.md). The package stays private and nothing was published.

## T13 · Community

- [x] Contribution, security, support and conduct guides, issue and pull request templates, first tasks. GitHub private vulnerability reporting is the only private channel.

The [developer handoff](HANDOFF.md) explains how to continue.
