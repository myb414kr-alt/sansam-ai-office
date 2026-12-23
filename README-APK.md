# 📱 Roundtable — APK 만들기 & 설치 가이드

지피티(GPT) · 클로드(Claude) · 제미나이(Gemini)가 원탁 회의실에서 답하고, 서로 토론하고,
팀장이 한 줄로 정리해 주는 **3대 AI 원탁 회의실** 웹앱이에요. (v1.4.2) 이 폴더 하나로
① 크롬 PWA 설치, ② PWABuilder로 APK 뽑기, ③ GitHub Actions로 APK 자동 빌드
세 가지 방법을 모두 쓸 수 있어요.

> 🔑 **API 키는 앱에 들어 있지 않아요.** 앱을 열고 오른쪽 위 ⚙️ **설정**에서
> 본인의 OpenRouter API 키를 넣으면 돼요. 키는 그 기기의 브라우저 `localStorage`에만
> 저장되고, OpenRouter(`openrouter.ai`)로만 전송돼요.

> ℹ️ **v1.4.2 업데이트 안내** — 메시지 입력창 옆에 🎤 무료 음성 입력 버튼을 추가했어요. Web Speech API로 한국어(`ko-KR`) 음성을 받아 적고, 듣는 중에는 버튼이 빨간 펄스로 강조돼요. 음성인식을 지원하지 않는 환경이나 마이크 권한이 없는 경우에는 친절한 안내 토스트만 보여 줘요. `전체` 버튼은 기존대로 3명 AI만 토글하고 팀장은 개별 토글해요.
>
> ℹ️ **v1.4.1 업데이트 안내** — 지피티·클로드·제미나이가 팀장의 한 줄 총괄도 대화 맥락으로 읽도록 고쳤어요(팀장 발언은 `[팀장]`으로 표시). 팀장 모델 드롭다운은 OpenAI·Anthropic·Google 모델을 빼고 독립 모델 11종(저렴 → 고성능, 기본 `upstage/solar-mini-4-5`)으로 바꿨어요.
>
> ℹ️ **v1.4.0 업데이트 안내** — ⚙️ 설정 → 🗣️ **말투**에서 10종 말투 프리셋(친근한 존댓말 기본, 편한 반말, 시크·직설, 귀엽고 발랄, 논리·진지, 사극 말투, 전라도 사투리, 중2병·애니 대사, 할머니·할아버지, 뉴스 앵커)을 고를 수 있어요. 전체 말투와 함께 AI별(지피티·클로드·제미나이·팀장) 말투를 따로 고를 수도 있어요. 원탁 그림을 터치해서 AI를 고르는 기능은 없앴고, AI 선택은 아래 칩 버튼으로만 해요. 말하는 중 모션(발광 파동 링 · 말풍선 바운스)은 그대로예요. 회의실 배경과 AI 아바타 3종은 최종 확정된 미니어처 3D 사무실 디오라마 아트워크로 새로 바뀌었어요.
>
> ℹ️ **v1.3.2 업데이트 안내** — 앱 이름이 **Roundtable**로 바뀌었어요. 패키지 ID(`com.sansam.aioffice`)는 그대로라서
> 기존 앱 위에 덮어쓰기 설치하면 저장해 둔 API 키·모델·대화가 그대로 유지돼요.
> v1.3.2에서는 회의실 그림 위 **이름표**를 지우고, **`크게 보기`·`저장하기` 버튼**을 없앴어요. 말하는 중 모션(발광 파동 링 · 말풍선 바운스)과 머그컵 시그니처 마크 회의실 그림은 그대로예요. HTTP 402 오류에는 OpenRouter가 알려 준 실제 원인도 함께 표시돼요.

---

## 0. 먼저 준비할 것 — OpenRouter API 키

1. [openrouter.ai](https://openrouter.ai)에 접속해서 가입/로그인해요.
2. 오른쪽 위 프로필 → **Keys** → **Create Key**로 새 키를 만들고 복사해요.
3. **Credits**에서 크레딧을 충전해요. 1회 **$5부터**이고, 카드 수수료(약 $0.80)가
   붙어 실제 결제는 **$5.80 정도**예요. 짧은 대화는 $5로도 꽤 오래 써요.
4. 앱 오른쪽 위 **⚙️ 설정** → API 키 칸에 붙여넣고 **저장**을 눌러요.
   (설정의 **키 확인** 버튼으로 키가 유효한지 바로 확인할 수 있어요.)

### 기본 모델 — 가성비 유료 조합 (설정에서 언제든 바꿀 수 있어요)

설치 직후 기본으로 선택되어 있는 모델이에요. 설정의 모델 선택 드롭다운에서 목록을 고르거나
맨 아래 **✏️ 직접 입력…**으로 바꿀 수 있어요. (기존에 저장해 둔 모델은 그대로 유지돼요.)

| 역할 | 기본 모델 ID | 표시 이름 |
| --- | --- | --- |
| 지피티 (GPT) | `openai/gpt-6-luna` | GPT-6 Luna |
| 클로드 (Claude) | `anthropic/claude-haiku-5.5` | Haiku 5.5 |
| 제미나이 (Gemini) | `google/gemini-2.5-flash-lite` | Gemini 2.5 Flash Lite |
| 팀장 (총괄 1회) | `upstage/solar-mini-4-5` | Solar Mini 4.5 |
| 이미지 생성 | `google/gemini-nano-banana-2.1` | Nano Banana 2.1 |

모델 ID는 OpenRouter 모델 목록의 `회사/모델명` 형식 그대로예요. 설정의 모델 선택 드롭다운은
**저렴한(낮은 체급) → 고성능(높은 체급)** 순서로 정렬되어 있고, 각 항목에 티어·1M 토큰 기준
입/출력 가격·모델명이 함께 보여요.

> 이미지 생성은 채팅 모델과 따로 **이미지 전용 모델**로 호출해요. 결과는 800px JPEG로
> 압축해서 채팅에 저장돼요.

### 💸 가성비 유료 모델 프리셋

설정의 모델 선택 드롭다운 맨 위(저렴한 순서)에 가성비 좋은 유료 모델이 미리 들어 있어요.
목록에서 고르거나, 목록에 없는 모델은 **직접 입력…**으로 넣으면 돼요.
(기존에 저장해 둔 API 키·모델 설정은 그대로 유지돼요.)

| 역할 | 가성비 프리셋 모델 ID |
| --- | --- |
| 지피티 (GPT) | `openai/gpt-6-luna` |
| 클로드 (Claude) | `anthropic/claude-haiku-5.5` |
| 제미나이 (Gemini) | `google/gemini-3.1-flash-lite` · `google/gemini-2.5-flash-lite` |
| 팀장 (총괄 1회) | `upstage/solar-mini-4-5` |

> 팀장 모델 드롭다운에는 OpenAI·Anthropic·Google(Big 3)을 뺀 독립 모델 11종이
> 저렴 → 고성능 순으로 들어 있어요. (한국어 특화 `upstage/solar-mini-4-5`가 기본값)

> 모델이 응답을 길게 이어가다 잘리지 않도록 토큰 한도를 넉넉하게(일반 2400 · 팀장 1200) 잡아 두었어요.

---

## 방법 ① — 크롬 홈 화면에 추가 (PWA, 가장 간단)

PWA는 서버 주소(https)가 있어야 설치돼요. GitHub Pages로 공짜로 올리는 걸 추천해요.

1. GitHub에 새 저장소(예: `ai-office`)를 만들고 이 폴더의 파일을 올려요.
2. 저장소 **Settings → Pages** → Source를 **Deploy from a branch** →
   Branch `main` / `/ (root)`로 저장해요.
3. 몇 분 뒤 `https://<내아이디>.github.io/ai-office/` 주소로 열려요.
4. **휴대폰 크롬**에서 그 주소를 열고, 오른쪽 위 **⋮ 메뉴 → 앱 설치** 또는
   **홈 화면에 추가**를 눌러요.
5. 홈 화면의 **Roundtable** 아이콘을 누르면 주소창 없이 앱처럼 열려요.
   (오프라인일 때도 앱 껍데기는 열리고, 답변만 인터넷이 필요해요.)

> PC에서 먼저 확인하고 싶으면 이 폴더에서 `python3 -m http.server 5173`을 실행하고
> `http://localhost:5173`을 열면 돼요. (단 PWA 설치는 https 또는 localhost에서만 돼요.)

---

## 방법 ② — PWABuilder로 APK 뽑기 (코딩 없이)

1. 방법 ①처럼 웹앱을 https 주소에 올려요. (GitHub Pages 주소 등)
2. [pwabuilder.com](https://www.pwabuilder.com)에 접속해 그 주소를 넣고 **Start**를 눌러요.
3. **Android** 카드를 눌러 패키지 이름(예: `com.sansam.aioffice`)과 앱 이름을 정해요.
4. **Package for Android → Download**로 APK(또는 AAB)를 받아요.
   서명은 PWABuilder가 테스트용 키를 자동으로 만들어 줘요.
5. 받은 APK 파일을 휴대폰으로 옮겨서 탭 → "출처를 알 수 없는 앱 설치"를 허용하면 설치돼요.

> PWABuilder는 웹앱을 감싸는 **신뢰할 수 있는 웹 액티비티(TWA)** 방식이라
> 업데이트는 웹사이트만 고치면 자동으로 반영돼요. 설정에 넣은 API 키도 그대로 유지돼요.

---

## 방법 ③ — GitHub에 올려서 자동 APK 빌드 받기 (Capacitor + GitHub Actions)

이 폴더에는 `capacitor.config.json`, `package.json`, `.github/workflows/build-apk.yml`이
들어 있어서, GitHub에 올리기만 하면 **디버그 APK**가 자동으로 만들어져요.

### 순서

1. GitHub에 새 저장소를 만들고 이 폴더의 내용을 **전부** 올려요.
   (`.github` 폴더와 `.gitignore`도 꼭 포함!)
2. 저장소 위쪽 **Actions** 탭 → **Build Debug APK** 워크플로가 자동으로 돌아요.
   (`workflow_dispatch`로 수동 실행도 가능해요.)
3. 몇 분 뒤 초록색 체크가 뜨면, 그 실행을 눌러 아래 **Artifacts**에서
   **`sansam-ai-office-debug-apk`**를 다운로드해요. (zip 안에 `app-debug.apk`가 있어요.)
4. zip을 풀어 `app-debug.apk`를 휴대폰으로 옮기고 탭 → 설치해요.
   - 안드로이드가 "출처를 알 수 없는 앱"을 막으면, 요청하는 앱(파일 관리자/크롬)에 대해
     설치를 한 번 허용해 주면 돼요.
   - 이 APK는 **디버그(테스트용)** 라서 Play Store에 올릴 수는 없어요. 개인 설치용으로는 충분해요.

### 워크플로가 하는 일

```
npm install
npm run build:web        # index.html·manifest.json·sw.js·css·js·assets → www/
npx cap add android      # android/ 폴더 생성 (최초 1회)
npx cap sync android     # www/ 파일을 안드로이드 앱에 복사
./gradlew assembleDebug  # android/app/build/outputs/apk/debug/app-debug.apk 생성
→ Artifacts 업로드
```

- Node **24** 이상( Capacitor 9 요구사항), JDK **21**, Android SDK가 필요해요.
  워크플로가 자동으로 설치해요.
- `android/` 폴더는 `.gitignore`에 넣어 두었어요. 워크플로가 매번 새로 만들어요.

### 내 컴퓨터에서 직접 빌드하고 싶다면

준비물: Node.js 24+, JDK 21, Android Studio(또는 Android SDK + Gradle)

```bash
npm install
npm run build:web
npx cap add android      # 최초 1회
npx cap sync android
cd android && ./gradlew assembleDebug
# 결과: android/app/build/outputs/apk/debug/app-debug.apk
```

Android Studio로 열려면: `npx cap open android`

---

## 앱 사용법 한눈에 보기

- **⭕ 원탁 회의실** — 방은 원탁 회의실 하나로 고정이에요. AI 선택은 아래 칩 버튼으로만 해요(그림 터치 선택 없음). 답변을 만드는 중에는 캐릭터 주변에 테마 색 발광 파동 링이 퍼지고 말풍선이 통통 바운스해요.
- **칩 줄 (`✦ 전체`, 모델 칩(예: `● GPT-6 Luna`), `🎩 팀장`, `⚔️ 토론`, `🔁 무제한`, `🎨 이미지`)**
  - `전체`는 세 AI만 모두 켭니다. **팀장은 안 들어가요.** (팀장은 기본 OFF) 다시 누르면 전체 해제되고, 하나라도 꺼져 있으면 다시 전체 선택해요.
  - 각 칩은 모델 이름을 보여주고, 켜지면 ✓ 표시가 붙어요.
  - **응답 방식** — 기본은 **순차(릴레이)**: 고른 AI가 매번 랜덤 순서로 한 명씩 답하고, 앞 AI가 고른 토론 주제나 답변을 읽고 이어서 말해요. ⚙️ 설정 → 응답 방식에서 **동시(빠름)**로 바꿀 수 있어요.
  - `⚔️ 토론` — 고른 AI들이 **발화 순서는 매번 랜덤**으로 한 주제로 토론해요. 기본은 **자유 토론**(역할 배정 없이 각자 자기 생각대로 말하되, 앞 발언과 똑같은 말만 반복하지 않고 다른 시각·보완점·반론을 하나씩 보태요). ⚙️ 설정 → **토론 방식**에서 **찬반 역할 배정**(1번째 찬성·옹호 → 2번째 반대·비판 → 3번째 중재·핵심 반론)으로 바꿀 수 있어요.
  - `🔁 무제한` — 켜면 1라운드가 끝난 뒤 약 1.8초 쉬고 자동으로 다음 라운드를 이어가요. 실행 중에는 **⏹ 정지** 버튼이 뜨고, 새 메시지를 보내면 자동으로 멈춰요. **안전 상한 15라운드**에 닿으면 자동 일시정지해요.
  - `🎨 이미지` — 켜고 보내면 이미지 생성 모델로 그림을 만들어요.
  - `🎩 팀장` — 켜면 AI 답변(또는 토론)이 끝난 뒤 **마지막에 1회** 한 줄 결론을 정리해요.
    채팅에만 진회색 말풍선으로 등장하고 방 그림에는 없어요.
- **채팅창 크기** — 방 아래 ▲/▼ 버튼을 누르거나, 핸들을 위아래로 끌어 크게/작게 볼 수 있어요.
- **저장** — 최근 **60건**의 대화가 이 기기에 저장돼요. 🗑️ 초기화 버튼으로 지울 수 있어요.
- **사진 첨부 / 링크 미리보기** — + 버튼으로 사진 첨부(800px JPEG로 자동 압축), 링크를 붙여넣으면
  도메인 미리보기 카드가 함께 붙어요.
- **설정 ⚙️** — API 키, 응답 방식(순차·릴레이 기본 / 동시), 토론 방식(자유 토론 기본 / 찬반 역할 배정), 모델 선택 드롭다운 4종(지피티·클로드·제미나이·팀장 — 저렴한 순 → 고성능 순, 직접 입력 지원), 이미지 모델, 키 유효성 확인.
  기본 모델은 가성비 조합(`openai/gpt-6-luna`, `anthropic/claude-haiku-5.5`, `google/gemini-2.5-flash-lite`)이고, 팀장 기본 모델은 `upstage/solar-mini-4-5`예요.

---

## 파일 구조

```
ai-group-chat-apk/
├── index.html                  앱 화면
├── css/style.css               크린 모던 오피스 테마
├── js/config.js                캐릭터·모델·장면 좌표·프롬프트 설정
├── js/app.js                   채팅·병렬 호출·토론·팀장·이미지·저장 로직
├── assets/
│   ├── scenes/meeting.jpg      원탁 회의실 (미니어처 3D 사무실 디오라마 최종 확정 아트워크, v1.4.0)
│   ├── avatars/                gpt·claude·gemini·leader·user 아바타 (v1.3.0 리뉴얼)
│   └── icons/                  PWA/앱 아이콘 (192·512·maskable·apple)
├── manifest.json               PWA 매니페스트
├── sw.js                       오프라인 앱 셸 캐시
├── package.json                Capacitor / 스크립트
├── capacitor.config.json       Capacitor 설정 (webDir: www)
├── scripts/build-capacitor-web.mjs
├── .github/workflows/build-apk.yml
└── README-APK.md
```

---

## 문제 해결

| 증상 | 해결 |
| --- | --- |
| "API 키가 올바르지 않거나 만료됐어요" | ⚙️ 설정에서 키를 다시 붙여넣고 **키 확인**을 눌러 보세요. |
| "크레딧이 부족해요" | openrouter.ai → **Credits**에서 $5 이상 충전한 뒤 다시 시도해 주세요. |
| "선택한 모델을 찾을 수 없어요" | ⚙️ 설정에서 모델 ID를 확인해요. 기본값으로 되돌리면 바로 돼요. |
| 이미지가 안 나와요 | 설정의 **이미지 생성 모델**이 `google/gemini-nano-banana-2.1` 같은 이미지 지원 모델인지 확인해요. |
| 자동 빌드가 실패해요 | Actions 로그에서 실패한 단계를 확인해요. `android/` 폴더가 저장소에 커밋돼 있으면 지우고 다시 실행해 보세요. |
| APK 설치가 막혀요 | 안드로이드 설정 → 보안 → **출처를 알 수 없는 앱 설치**에서 파일 관리자/크롬을 허용해요. |

---

## 출처

- 원본 기획·프롬프트 가이드: **@ssaengcho** — "피클로 나만의 3대 AI 단톡방 미니앱 만들기"
  (공유 및 활용 시 출처 표기를 유지해 주세요.)
- 이 앱은 산삼님을 위해 그 가이드를 독립 웹앱 + APK 패키지로 다시 만든 것이에요.
- v1.3.0 아트워크(회의실 배경·아바타 5종)는 기존 캐릭터를 베끼지 않은 **오리지널 손그림 수채화**예요.
