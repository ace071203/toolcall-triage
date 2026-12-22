# Tool Call Triage 한국어 안내

**로컬 서버의 도구 호출을 검사하고, 같은 시험 응답을 SDK마다 어떻게 처리하는지 비교하는 CLI입니다.**

`inspect`는 저장해 둔 응답에서 깨진 이벤트와 필드를 찾습니다. `doctor`는 로컬 서버에 시험 요청을 보내 응답 형식을 검사합니다. `clients`는 고정된 입력 15개를 SDK 구성 5개로 미리 측정한 결과를 보여 줍니다. 내 서버의 응답을 SDK로 보내지는 않습니다. 로컬 모델 서버, 게이트웨이, SDK, 코딩 에이전트를 다루는 개발자를 위한 도구입니다.

> 초기 버전입니다. 결과는 대부분 직접 만든 예제에서 얻었습니다. 실제 모델은 Ollama와 `qwen3:1.7b` 한 조합만 [검증했습니다(영문)](../LIVE_VALIDATION.md). 문서에 나오는 다른 제품과 제휴 관계가 없습니다.

## 시작하기

Node.js 24.12 이상만 있으면 됩니다. API 키, GPU, Python은 필요 없습니다.

```sh
npx toolcall-triage demo namespace-flat
npx toolcall-triage clients
```

저장소를 복제했다면 `npx toolcall-triage` 대신 `node src/cli.ts`를 쓰세요. 설치 없이 똑같이 동작합니다.

첫 명령은 일부러 실패하는 예제를 보여 줍니다. 예제를 정상적으로 출력했으므로 종료 코드는 0입니다. 두 번째 명령은 저장된 SDK 비교표를 보여 주며, 그 자리에서 다시 측정하지는 않습니다.

## 저장한 응답에서 깨진 위치 찾기

```sh
curl -sN http://127.0.0.1:11434/v1/responses -H "Content-Type: application/json" -d @request.json -o response.sse
npx toolcall-triage inspect response.sse
```

어떤 도구를 쓴 응답이든 검사할 수 있습니다. 몇 번째 이벤트의 몇 번째 줄, 어느 필드가 어떤 규칙을 어겼는지 알려 줍니다. 네트워크에 연결하지 않고, 파일에 있던 값은 출력하지 않습니다.

`REVIEW`는 파일만으로는 판단할 수 없으니 보낸 요청과 비교하라는 뜻입니다. Windows PowerShell에서는 `curl.exe`를 쓰고 `-o`로 저장하세요. `>`로 저장하면 인코딩이 바뀝니다.

## 내 로컬 서버 확인하기

도구 호출을 지원하는 로컬 모델을 쓰세요. 게이트웨이는 요청을 외부로 보내 비용이 생길 수 있습니다.

```sh
npx toolcall-triage doctor --agent chat --base-url http://127.0.0.1:11434/v1 --model YOUR_MODEL --out run-01
npx toolcall-triage report run-01/bundle.json
```

모델이 느리거나 처음 로딩 중이면 `--timeout 60`을 추가하세요. 기본 제한은 요청당 15초입니다.

| 종료 코드 | 판정 | 다음에 할 일 |
|---|---|---|
| 0 | PASS | 기준 결과로 보관합니다. |
| 1 | FAIL, REPEATABLE | OK가 아닌 첫 요청부터 봅니다. |
| 2 | BLOCKED 또는 잘못된 입력 | 포트, 모델, 경로와 오류 메시지를 확인합니다. |
| 3 | REVIEW, INTERMITTENT | 원인을 단정하기 전에 `--runs 3`으로 반복합니다. |

## 비교표 읽기

- `kept`: 호출, 인자, ID, 종료 사유가 입력과 같습니다. 실행해도 안전하다는 뜻은 아닙니다.
- `0/2`: 보낸 호출 2개 중 0개를 돌려받았습니다.
- `args`, `id`: 인자나 호출 ID가 사라지거나 바뀌었습니다.
- `rejected`: 클라이언트가 오류를 냈습니다.
- `*`: 클라이언트가 경고하거나 잘못된 호출로 표시했습니다.

직접 다시 측정하려면 개발 의존성과 Python 환경이 필요합니다. [설정 방법(영문)](../CLIENT_COMPATIBILITY.md#development-setup)을 참고하세요.

## 개인정보

`doctor`는 지정한 `127.0.0.1` 포트에만 연결합니다. 인증정보를 읽지 않고, 돌려받은 도구를 실행하지 않습니다. 저장 파일에는 상태 코드와 신호 이름만 남습니다.

문제를 알릴 때는 [기여 안내(영문)](../../CONTRIBUTING.md#report-a-problem)의 민감정보 제거 방법을 먼저 확인하세요. 보안 문제는 [보안 안내(영문)](../../SECURITY.md)를 따르세요.

자세한 내용: [동작 명세](../../SPEC.md) · [실제 장애 사례](../REAL_WORLD_CASES.md) · [로드맵](../../ROADMAP.md)
