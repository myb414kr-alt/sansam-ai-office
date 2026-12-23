# ⭕ Roundtable — 3대 AI 원탁 회의실

지피티(GPT) · 클로드(Claude) · 제미나이(Gemini)가 원탁 회의실 한 곳에 둘러앉아 **순서대로 이어서** 답하고(기본은 순차·릴레이, 설정에서 동시로 전환),
**⚔️ 토론**으로 서로 다른 시각을 나누며, **🎩 팀장**이 마지막에 한 줄로 정리해 주는
모바일 우선 웹앱(PWA) + Capacitor Android 앱이에요. (v1.3.2)

- ⭕ **원탁 회의실 하나로 고정** — 민트 토끼 지피티 · 코랄 곰 클로드 · 라벤더 고양이 제미나이 · 하늘색 후드 호스트가 원탁에 모여 있어요. 머그컵마다 각 AI의 시그니처 마크(소용돌이 꽃매듭 · 햇살 별빛 · 4각 반짝이)가 새겨져 있어요.
- ✨ **말하는 중 모션** — 답변을 생성하는 AI 자리에 테마 색 파스텔 발광 파동 링(Audio Halo)이 퍼지고, 말풍선이 통통 바운스해요. (`prefers-reduced-motion`에서는 정지)
- 🔄 **순차(릴레이) 응답이 기본** — 고른 AI가 매번 랜덤 순서로 한 명씩 답하고, 바로 앞 AI의 답변까지 읽고 이어서 말해요. ⚙️ 설정 → 응답 방식에서 **동시(병렬)**로 바꿀 수 있어요.
- ⚔️ **토론 모드** — 기본은 **자유 토론**: 역할 배정 없이 각자 자기 생각대로 말하되, 앞 발언자와 똑같은 말만 반복하지 않고 **다른 시각이나 보완점·반론**을 하나씩 보태요. ⚙️ 설정 → **토론 방식**에서 **찬반 역할 배정**(찬성 → 반대 → 중재)으로 바꿀 수 있어요.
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
assets/scenes/meeting.jpg · assets/avatars/*.jpg · assets/icons/*
manifest.json · sw.js
package.json · capacitor.config.json · scripts/build-capacitor-web.mjs
.github/workflows/build-apk.yml · README-APK.md
```

## 버전 기록

- **v1.3.2** — 회의실 그림 위 이름표 제거, `크게 보기`·`저장하기` 버튼(방 확대·라이트박스·생성 이미지 저장 버튼) 제거, HTTP 402 오류에 OpenRouter가 알려 준 실제 원인(`detail`) 표시.
- **v1.3.1** — 머그컵 시그니처 마크 버전 회의실 아트워크 확정, 말하는 중 모션 추가(발광 파동 링 · 이름표/말풍선 바운스 · 3줄 음파 바, `prefers-reduced-motion` 대응).
- **v1.3.0** — 앱 이름 `Roundtable`로 리브랜딩, 원탁 회의실 아트워크·아바타 리뉴얼(오리지널 먼작귀 감성 수채화 + AI 헤드셋, 아바타에 시그니처 핀), 토론 방식 선택(자유 토론 기본 / 찬반 역할 배정), `각자 자리` 방 전환 제거(원탁 회의실 고정). `appId`(`com.sansam.aioffice`)와 `localStorage` 키는 그대로 유지.
- **v1.2.0** — 순차(릴레이) 응답 기본값, 모델 선택 드롭다운(저렴→고성능), 가성비 기본 모델 조합.
- **v1.1.0** — 전체 버튼 토글 수정, max_tokens 상향, `[이름]` 접두어 제거, 토론 역할 자동 배정, 무제한 자동 토론.

## 출처

원본 기획·프롬프트 가이드: **@ssaengcho** — "피클로 나만의 3대 AI 단톡방 미니앱 만들기"
