# 🏢 산삼의 AI 오피스 — 3대 AI 단톡방

지피티(GPT) · 클로드(Claude) · 제미나이(Gemini)가 한 방에서 **순서대로 이어서** 답하고(기본은 순차·릴레이, 설정에서 동시로 전환),
**⚔️ 토론**으로 서로 반박하며, **🎩 팀장**이 마지막에 한 줄로 정리해 주는
모바일 우선 웹앱(PWA) + Capacitor Android APK 패키지예요.

- 🖥️ **각자 자리 / ⭕ 회의실** 3D 디오라마 전환 (평범하고 깔끔한 모던 오피스)
- 🔄 **순차(릴레이) 응답이 기본** — 고른 AI가 매번 랜덤 순서로 한 명씩 답하고, 바로 앞 AI의 답변까지 읽고 이어서 말해요. ⚙️ 설정 → 응답 방식에서 **동시(병렬)**로 바꿀 수 있어요.
- ⚔️ **토론 모드** — 발화 순서는 매번 랜덤, 역할(찬성 → 반대 → 중재) 자동 배정
- 🔁 **무제한 자동 토론** — 1라운드가 끝나면 자동으로 다음 라운드 진행 (최대 15라운드 후 자동 정지, ⏹ 정지 버튼)
- 🎩 **팀장(기본 OFF)** — 답변/토론이 끝난 뒤 마지막에 1회 한 줄 총괄 (진회색 말풍선)
- 🎨 **이미지 생성** (`google/gemini-nano-banana-2.1`) · 📎 사진 첨부(800px JPEG 압축) · 🔗 링크 미리보기
- 💾 최근 **60건** 대화 자동 저장 · 🗑️ 초기화 · 드래그/버튼으로 채팅창 크기 조절
- 🔑 **API 키는 앱에 없음** — ⚙️ 설정에서 직접 넣고 `localStorage`에만 저장
- 💸 설정 모델 선택 드롭다운은 **저렴한 순 → 고성능 순** 정렬 (티어·가격·모델명 표시, 직접 입력 지원). 기본 모델은 가성비 조합(`openai/gpt-6-luna`, `anthropic/claude-haiku-5.5`, `google/gemini-2.5-flash-lite`)이에요.

## 빠르게 열어 보기

```bash
# 이 폴더에서
python3 -m http.server 5173
# 브라우저에서 http://localhost:5173 열기
```

앱을 연 뒤 **⚙️ 설정**에서 OpenRouter API 키를 넣어요.
(키 만들기: openrouter.ai → Keys · 크레딧: Credits, 1회 $5부터)

## APK 만들기

[README-APK.md](README-APK.md)에 세 가지 방법을 자세히 정리했어요.

1. **PWA** — 크롬에서 "홈 화면에 추가 / 앱 설치"
2. **PWABuilder** — 주소만 넣으면 APK 다운로드
3. **GitHub Actions** — 이 저장소를 올리면 `Build Debug APK` 워크플로가
   디버그 APK를 자동으로 만들어 Artifacts로 올려 줘요.

## 폴더 구조

```
index.html · css/style.css · js/config.js · js/app.js
assets/scenes/{office,meeting}.jpg · assets/avatars/*.jpg · assets/icons/*
manifest.json · sw.js
package.json · capacitor.config.json · scripts/build-capacitor-web.mjs
.github/workflows/build-apk.yml · README-APK.md
```

## 출처

원본 기획·프롬프트 가이드: **@ssaengcho** — "피클로 나만의 3대 AI 단톡방 미니앱 만들기"
