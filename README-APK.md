# 📱 산삼의 AI 오피스 — APK 만들기 & 설치 가이드

지피티(GPT) · 클로드(Claude) · 제미나이(Gemini)가 한 방에서 답하고, 서로 토론하고,
팀장이 한 줄로 정리해 주는 **3대 AI 단톡방** 웹앱이에요. 이 폴더 하나로
① 크롬 PWA 설치, ② PWABuilder로 APK 뽑기, ③ GitHub Actions로 APK 자동 빌드
세 가지 방법을 모두 쓸 수 있어요.

> 🔑 **API 키는 앱에 들어 있지 않아요.** 앱을 열고 오른쪽 위 ⚙️ **설정**에서
> 본인의 OpenRouter API 키를 넣으면 돼요. 키는 그 기기의 브라우저 `localStorage`에만
> 저장되고, OpenRouter(`openrouter.ai`)로만 전송돼요.

---

## 0. 먼저 준비할 것 — OpenRouter API 키

1. [openrouter.ai](https://openrouter.ai)에 접속해서 가입/로그인해요.
2. 오른쪽 위 프로필 → **Keys** → **Create Key**로 새 키를 만들고 복사해요.
3. **Credits**에서 크레딧을 충전해요. 1회 **$5부터**이고, 카드 수수료(약 $0.80)가
   붙어 실제 결제는 **$5.80 정도**예요. 짧은 대화는 $5로도 꽤 오래 써요.
4. 앱 오른쪽 위 **⚙️ 설정** → API 키 칸에 붙여넣고 **저장**을 눌러요.
   (설정의 **키 확인** 버튼으로 키가 유효한지 바로 확인할 수 있어요.)

### 기본 모델 (설정에서 언제든 바꿀 수 있어요)

| 역할 | 기본 모델 ID | 표시 이름 |
| --- | --- | --- |
| 지피티 (GPT) | `openai/gpt-6.2-astra` | Astra |
| 클로드 (Claude) | `anthropic/claude-opus-5.5` | Opus 5.5 |
| 제미나이 (Gemini) | `google/gemini-4-hydrogen` | Hydrogen |
| 팀장 (총괄 1회) | `anthropic/claude-sonnet-5.5` | Sonnet 5.5 |
| 이미지 생성 | `google/gemini-nano-banana-2.1` | Nano Banana 2.1 |

모델 ID는 OpenRouter 모델 목록의 `회사/모델명` 형식 그대로예요. 설정에서 직접 입력하거나
목록에서 고를 수 있어요. (예: `openai/gpt-6.3-astra`, `anthropic/claude-sonnet-5.6`,
`google/gemini-4-neon`, `google/gemini-nano-banana-3`)

> 이미지 생성은 채팅 모델과 따로 **이미지 전용 모델**로 호출해요. 결과는 800px JPEG로
> 압축해서 채팅에 저장돼요.

### 🆓 결제 없이 무료로 먼저 테스트하기 (잔액 $0 키)

OpenRouter는 **크레딧을 충전하지 않은 $0 잔액 키**로도 `:free` 모델을 테스트할 수 있어요.
(무료 티어 요청 한도가 있어서 답이 조금 느리거나 가끔 한도에 걸릴 수 있어요.)

1. openrouter.ai → **Keys**에서 새 키를 만들어요. (Credits 충전은 안 해도 돼요.)
2. 앱 **⚙️ 설정 → 🤖 모델 선택**에서 **🆓 무료 모델 적용** 버튼을 한 번 누르고 **저장**해요.
   아래 무료 모델이 자동으로 채워져요. (목록에서 직접 골라도 돼요.)

| 역할 | 무료 테스트 모델 ID | 비고 |
| --- | --- | --- |
| 지피티 (GPT) | `nvidia/nemotron-3-ultra-550b-a55b:free` | 텍스트 전용 |
| 클로드 (Claude) | `google/gemma-4-31b-it:free` | 사진 입력 가능 |
| 제미나이 (Gemini) | `z-ai/glm-5.3:free` | 텍스트 전용 |
| 팀장 (총괄 1회) | `openrouter/free` | 무료 모델 자동 선택 라우터 · 사진 입력 가능 |

- **이미지 생성은 무료 모델이 없어요.** `🎨 이미지` 모드는 유료 크레딧이 필요할 수 있어요.
  (무료로는 채팅·토론·팀장 기능을 먼저 써 볼 수 있어요.)
- 무료 모델 중 일부( Nemotron·GLM )는 사진을 볼 수 없어서, 사진을 첨부하면 그 모델에는
  사진 대신 안내 문구만 전달돼요. 사진은 Gemma 4·Free Router 또는 유료 모델에서 잘 돼요.
- 무료 한도에 걸리면(429) 잠시 기다렸다가 다시 보내거나, 유료 크레딧을 $5 충전하고
  **모델 기본값으로** 버튼을 눌러 원래 유료 모델로 돌아가면 돼요.

---

## 방법 ① — 크롬 홈 화면에 추가 (PWA, 가장 간단)

PWA는 서버 주소(https)가 있어야 설치돼요. GitHub Pages로 공짜로 올리는 걸 추천해요.

1. GitHub에 새 저장소(예: `ai-office`)를 만들고 이 폴더의 파일을 올려요.
2. 저장소 **Settings → Pages** → Source를 **Deploy from a branch** →
   Branch `main` / `/ (root)`로 저장해요.
3. 몇 분 뒤 `https://<내아이디>.github.io/ai-office/` 주소로 열려요.
4. **휴대폰 크롬**에서 그 주소를 열고, 오른쪽 위 **⋮ 메뉴 → 앱 설치** 또는
   **홈 화면에 추가**를 눌러요.
5. 홈 화면의 **AI 오피스** 아이콘을 누르면 주소창 없이 앱처럼 열려요.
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

- **🖥️ 각자 자리 / ⭕ 회의실** — 방 이미지를 전환해요. 캐릭터를 터치해도 해당 AI가 켜지고 꺼져요.
- **칩 줄 (`✦ 전체`, `● Astra`, `● Opus 5.5`, `● Hydrogen`, `🎩 팀장`, `⚔️ 토론`, `🎨 이미지`)**
  - `전체`는 세 AI만 모두 켜요. **팀장은 안 들어가요.** (팀장은 기본 OFF)
  - 각 칩은 모델 이름을 보여주고, 켜지면 ✓ 표시가 붙어요.
  - `⚔️ 토론` — 고른 AI들이 서로 비판·반박해요. **발화 순서는 매번 랜덤**이에요.
  - `🎨 이미지` — 켜고 보내면 이미지 생성 모델로 그림을 만들어요.
  - `🎩 팀장` — 켜면 AI 답변(또는 토론)이 끝난 뒤 **마지막에 1회** 한 줄 결론을 정리해요.
    채팅에만 진회색 말풍선으로 등장하고 방 그림에는 없어요.
- **채팅창 크기** — 방 아래 ▲/▼ 버튼을 누르거나, 핸들을 위아래로 끌어 크게/작게 볼 수 있어요.
- **저장** — 최근 **60건**의 대화가 이 기기에 저장돼요. 🗑️ 초기화 버튼으로 지울 수 있어요.
- **사진 첨부 / 링크 미리보기** — + 버튼으로 사진 첨부(800px JPEG로 자동 압축), 링크를 붙여넣으면
  도메인 미리보기 카드가 함께 붙어요. 이미지를 누르면 크게 볼 수 있어요.
- **설정 ⚙️** — API 키, 모델 5종(지피티·클로드·제미나이·팀장·이미지) 변경, 키 유효성 확인.
  **🆓 무료 모델 적용** 버튼을 누르면 잔액 $0 키로도 테스트할 수 있는 `:free` 모델 조합이 채워져요.

---

## 파일 구조

```
ai-group-chat-apk/
├── index.html                  앱 화면
├── css/style.css               크린 모던 오피스 테마
├── js/config.js                캐릭터·모델·장면 좌표·프롬프트 설정
├── js/app.js                   채팅·병렬 호출·토론·팀장·이미지·저장 로직
├── assets/
│   ├── scenes/office.jpg       사무실(각자 자리) 3D 디오라마
│   ├── scenes/meeting.jpg      회의실(원탁) 3D 디오라마
│   ├── avatars/                gpt·claude·gemini·leader·user 아바타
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
| "크레딧이 부족해요" | openrouter.ai → **Credits**에서 $5 이상 충전하거나, 설정의 **🆓 무료 모델 적용**으로 `:free` 모델을 써 보세요. |
| "선택한 모델을 찾을 수 없어요" | ⚙️ 설정에서 모델 ID를 확인해요. 기본값으로 되돌리면 바로 돼요. |
| 이미지가 안 나와요 | 설정의 **이미지 생성 모델**이 `google/gemini-nano-banana-2.1` 같은 이미지 지원 모델인지 확인해요. |
| 자동 빌드가 실패해요 | Actions 로그에서 실패한 단계를 확인해요. `android/` 폴더가 저장소에 커밋돼 있으면 지우고 다시 실행해 보세요. |
| APK 설치가 막혀요 | 안드로이드 설정 → 보안 → **출처를 알 수 없는 앱 설치**에서 파일 관리자/크롬을 허용해요. |

---

## 출처

- 원본 기획·프롬프트 가이드: **@ssaengcho** — "피클로 나만의 3대 AI 단톡방 미니앱 만들기"
  (공유 및 활용 시 출처 표기를 유지해 주세요.)
- 이 앱은 산삼님을 위해 그 가이드를 독립 웹앱 + APK 패키지로 다시 만든 것이에요.
