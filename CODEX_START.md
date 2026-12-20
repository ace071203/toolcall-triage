# Tool Call Triage · Codex 시작 안내

**첫 목표는 같은 현상이 반복되는지 확인하는 거야.** 이 폴더에는 이미 실행 가능한 도구와 테스트가 있어. 새 프로젝트를 만들 필요 없이 이어서 작업하면 돼.

## 1. 프로젝트 열기

압축을 풀고 `AGENTS.md`와 `package.json`이 함께 있는 `toolcall-triage` 폴더를 Codex에서 열어. 아래 요청을 그대로 보내면 돼. GitHub 계정 연결이나 저장소 공개는 필요 없어.

## 2. 첫 요청

```text
이 폴더의 Tool Call Triage를 이어서 개발해 줘. 답변은 한국어로 해 줘.

AGENTS.md, SPEC.md, ARCHITECTURE.md, TASKS.md의 T01과 ROADMAP.md를 읽고,
현재 변경 사항을 보존해. Node.js 24.12 이상에서 npm test와 npm run demo로
기준 동작을 확인해. 데모의 FLAT_NAME은 의도한 진단이야.

이번 작업은 T01 한 가지야. doctor에 --runs 1~5를 추가하고, 같은 비교를
여러 번 실행했을 때 반복되는 현상과 간헐적인 현상을 구분해 줘.
단일 실행의 tct/1, 기존 종료 코드와 출력, 기존 예제는 그대로 유지해.
다중 실행 형식과 판정 우선순위는 SPEC.md의 ‘다음 변경’ 절을 따라.
실패하는 테스트부터 작성한 뒤 구현하고, replay와 report까지 연결해.
임시 루프백 서버로 검증해. 외부 API, 실제 모델, 키, 계정 설정은 필요 없어.

계획에 그치지 말고 테스트와 설명서 갱신까지 끝내 줘.
자동 교정, 프록시, 도구 실행, 외부 전송, 게시, push는 이번 범위에서 제외해.
마지막에 변경 파일, 실행한 명령과 결과, 남은 제약, 다음 작업을 정리해 줘.
```

## 3. 결과 읽기

| 확인할 것 | 기대 결과 |
|---|---|
| `npm test` | 초기 버전의 36개 테스트가 모두 통과하고 새 테스트가 추가됨 |
| `npm run demo` | 대조 요청 두 개는 `OK`, 변형 두 개는 `FLAT_NAME`. 예제 자체의 종료 코드는 0 |
| `node src/cli.ts demo parallel-ok` | 네 요청 모두 `OK` |
| `node src/cli.ts demo markup-only` | `REVIEW`. 텍스트를 함수로 실행하지 않음 |
| 처음 실행할 변경 | 한 번 성공하고 한 번 실패한 결과를 모두 보존하며 `INTERMITTENT`로 표시 |

## 현재 검증 범위

Node.js 24.24.0에서 합성 응답과 임시 로컬 HTTP 서버로 검증했어. 유료 API, GPU, npm 패키지 설치가 없어도 돼. 실제 Ollama 및 Qwen 모델, 설치된 코딩 에이전트, 정적 타입 검사, 원격 GitHub Actions 실행은 아직 검증하지 않았어. 서버에 접근하는 `doctor`는 주소와 모델을 직접 지정할 때만 실행돼.

기존 조사와 달라진 판단은 `docs/DECISIONS.ko.md`, 전체 일정은 `ROADMAP.md`에 정리했어.
