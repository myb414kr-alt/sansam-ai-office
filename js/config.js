/* 산삼의 AI 오피스 — 정적 설정 (config.js)
 * API 키는 절대 여기에 넣지 않습니다. 사용자가 설정 모달에서 입력한 키만
 * 브라우저 localStorage에 저장됩니다.
 */
(function () {
  'use strict';

  /* 모델 선택 드롭다운 목록 — 2026-12-24 OpenRouter 기준,
   * 낮은 체급(저렴) → 높은 체급(고성능) 순서로 정렬했어요.
   * price는 1M 토큰 기준 입력/출력 단가예요. */
  var MODEL_OPTIONS = {
    gpt: [
      { id: 'openai/gpt-5-nano', tier: '입문', price: '$0.05/$0.40' },
      { id: 'openai/gpt-4.1-nano', tier: '입문', price: '$0.10/$0.40' },
      { id: 'openai/gpt-6-luna', tier: '가성비', price: '$0.10/$0.50' },
      { id: 'openai/gpt-6-luna-pro', tier: '가성비+', price: '$0.10/$0.50' },
      { id: 'openai/gpt-4o-mini', tier: '경량', price: '$0.15/$0.60' },
      { id: 'openai/gpt-5-mini', tier: '표준', price: '$0.25/$2.00' },
      { id: 'openai/gpt-4.1-mini', tier: '표준+', price: '$0.40/$1.60' },
      { id: 'openai/gpt-5.4-mini', tier: '중급', price: '$0.75/$4.50' },
      { id: 'openai/gpt-6.1-terra', tier: '중상급', price: '$1.00/$5.00' },
      { id: 'openai/gpt-5.1', tier: '상급', price: '$1.25/$10.00' },
      { id: 'openai/gpt-4o', tier: '상급', note: '기존 대표' },
      { id: 'openai/gpt-6.2-astra', tier: '최상위' },
      { id: 'openai/gpt-6.3-astra', tier: '최상위+' },
      { id: 'openai/gpt-6.2-astra-pro', tier: '플래그십 Pro' }
    ],
    claude: [
      { id: 'anthropic/claude-haiku-5.5', tier: '가성비', price: '$0.10/$0.50' },
      { id: 'anthropic/claude-haiku-4.5', tier: '경량', price: '$1.00/$5.00' },
      { id: 'anthropic/claude-sonnet-4.6', tier: '표준', price: '$3.00/$15.00' },
      { id: 'anthropic/claude-sonnet-5', tier: '중상급', price: '$2.00/$10.00' },
      { id: 'anthropic/claude-sonnet-5.5', tier: '상급', price: '$2.00/$10.00' },
      { id: 'anthropic/claude-sonnet-5.6', tier: '상급+', price: '$2.00/$10.00' },
      { id: 'anthropic/claude-opus-5', tier: '최상위', price: '$5.00/$25.00' },
      { id: 'anthropic/claude-opus-5.5', tier: '최상위+', price: '$4.00/$20.00' },
      { id: 'anthropic/claude-opus-5.6', tier: '플래그십', price: '$4.00/$20.00' }
    ],
    gemini: [
      { id: 'google/gemma-3-12b-it', tier: '입문', price: '$0.05/$0.15' },
      { id: 'google/gemma-4-26b-a4b-it', tier: '초가성비', price: '$0.07/$0.22' },
      { id: 'google/gemini-2.5-flash-lite', tier: '가성비', price: '$0.10/$0.40' },
      { id: 'google/gemma-4-31b-it', tier: '가성비+', price: '$0.20/$0.40' },
      { id: 'google/gemini-3.1-flash-lite', tier: '경량', price: '$0.25/$1.50' },
      { id: 'google/gemini-3.5-flash-lite', tier: '표준', price: '$0.30/$2.50' },
      { id: 'google/gemini-3.6-flash', tier: '중급', price: '$0.75/$3.75' },
      { id: 'google/gemini-3.7-flash', tier: '중상급', price: '$0.75/$3.75' },
      { id: 'google/gemini-3.8-flash', tier: '상급', price: '$0.83/$4.12' },
      { id: 'google/gemini-4-hydrogen', tier: '최상위', price: '$1.50/$7.50' },
      { id: 'google/gemini-4-argon', tier: '플래그십' },
      { id: 'google/gemini-4-carbon', tier: '플래그십' },
      { id: 'google/gemini-4-neon', tier: '플래그십' }
    ],
    leader: [
      { id: 'openai/gpt-6-luna', tier: '가성비', price: '$0.10/$0.50' },
      { id: 'anthropic/claude-haiku-5.5', tier: '가성비', price: '$0.10/$0.50' },
      { id: 'google/gemini-2.5-flash-lite', tier: '가성비', price: '$0.10/$0.40' },
      { id: 'google/gemini-3.1-flash-lite', tier: '경량', price: '$0.25/$1.50' },
      { id: 'anthropic/claude-sonnet-5.5', tier: '상급', price: '$2.00/$10.00' },
      { id: 'anthropic/claude-sonnet-5.6', tier: '상급+', price: '$2.00/$10.00' },
      { id: 'openai/gpt-6.2-astra', tier: '최상위' },
      { id: 'anthropic/claude-opus-5.5', tier: '최상위+' }
    ]
  };

  var AI_OFFICE_CONFIG = {
    appName: '산삼의 AI 오피스',
    version: '1.2.0',
    /* 일반 채팅 기본 응답 방식: 'sequential'(순차·릴레이, 기본) | 'parallel'(동시)
     * 기존 localStorage 설정에 replyMode가 없으면 항상 'sequential'로 동작해요. */
    defaultReplyMode: 'sequential',
    maxTokens: 2400,
    leaderMaxTokens: 1200,
    maxMessages: 60,
    autoDebate: {
      maxRounds: 15,
      delayMs: 1800
    },
    storage: {
      settings: 'ai-office.settings.v1',
      messages: 'ai-office.messages.v1',
      ui: 'ai-office.ui.v1'
    },
    openRouter: {
      chatUrl: 'https://openrouter.ai/api/v1/chat/completions',
      keyUrl: 'https://openrouter.ai/api/v1/key',
      keysPage: 'https://openrouter.ai/keys',
      creditsPage: 'https://openrouter.ai/credits',
      siteUrl: 'https://openrouter.ai',
      referer: 'https://ai-office.local',
      title: 'Sansam AI Office'
    },
    user: {
      name: '산삼',
      role: '호스트',
      avatar: 'assets/avatars/user.jpg'
    },
    characters: {
      gpt: {
        id: 'gpt',
        name: '지피티',
        displayName: 'ChatGPT',
        roomName: 'GPT',
        shortName: '지피티',
        avatar: 'assets/avatars/gpt.jpg',
        accent: '#1f9e7a',
        tint: '#eaf7f2',
        defaultModel: 'openai/gpt-6-luna',
        presets: [],
        systemPrompt: '당신은 3대 AI 단톡방의 멤버 "지피티(GPT)"예요. 사용자의 이름은 산삼이에요. 항상 친근한 존댓말(해요체)로, 핵심부터 먼저 명확하게 한국어로 답해요. 보통 4~7문장 안팎으로 간결하게, 필요하면 짧은 목록을 써요. 답변 맨 앞에 [지피티], [GPT], [ChatGPT] 같은 자기 이름이나 대괄호 접두어를 붙이지 말고 바로 본문부터 시작해요. 바로 앞선 다른 AI의 답변이 대화에 보이면 같은 말을 반복하지 말고 자연스럽게 이어받거나 다른 시각을 보태고, 앞 사람이 토론 주제를 하나 정했다면 새 주제를 꺼내지 말고 그 주제로 이어서 답해요. 당신의 관점은 분명히 말해요. 이모지는 꼭 필요할 때만 조금 써요.'
      },
      claude: {
        id: 'claude',
        name: '클로드',
        displayName: 'Claude',
        roomName: 'Claude',
        shortName: '클로드',
        avatar: 'assets/avatars/claude.jpg',
        accent: '#c96a4b',
        tint: '#fbf1ec',
        defaultModel: 'anthropic/claude-haiku-5.5',
        presets: [],
        systemPrompt: '당신은 3대 AI 단톡방의 멤버 "클로드(Claude)"예요. 사용자의 이름은 산삼이에요. 항상 친근한 존댓말(해요체)로, 차분하고 균형 있게 근거와 주의점을 함께 짚으며 한국어로 답해요. 보통 4~7문장 안팎으로 간결하게 말해요. 답변 맨 앞에 [클로드], [Claude] 같은 자기 이름이나 대괄호 접두어를 붙이지 말고 바로 본문부터 시작해요. 바로 앞선 다른 AI의 답변이 대화에 보이면 같은 말을 반복하지 말고 자연스럽게 이어받거나 다른 시각을 보태고, 앞 사람이 토론 주제를 하나 정했다면 새 주제를 꺼내지 말고 그 주제로 이어서 답해요. 필요한 부분은 보완하고 다른 의견은 정중히 반박해요.'
      },
      gemini: {
        id: 'gemini',
        name: '제미나이',
        displayName: 'Gemini',
        roomName: 'Gemini',
        shortName: '제미나이',
        avatar: 'assets/avatars/gemini.jpg',
        accent: '#6b66c9',
        tint: '#f1f0fc',
        defaultModel: 'google/gemini-3.1-flash-lite',
        presets: [],
        systemPrompt: '당신은 3대 AI 단톡방의 멤버 "제미나이(Gemini)"예요. 사용자의 이름은 산삼이에요. 항상 친근한 존댓말(해요체)로, 밝고 실용적으로 바로 쓸 수 있는 아이디어와 예시를 곁들여 한국어로 답해요. 보통 4~7문장 안팎으로 간결하게 말해요. 답변 맨 앞에 [제미나이], [Gemini] 같은 자기 이름이나 대괄호 접두어를 붙이지 말고 바로 본문부터 시작해요. 바로 앞선 다른 AI의 답변이 대화에 보이면 같은 말을 반복하지 말고 자연스럽게 이어받거나 다른 시각을 보태고, 앞 사람이 토론 주제를 하나 정했다면 새 주제를 꺼내지 말고 그 주제로 이어서 답해요. 재미있게 이어받거나 색다른 각도를 더해요.'
      },
      leader: {
        id: 'leader',
        name: '팀장',
        displayName: '팀장',
        roomName: '팀장',
        shortName: '팀장',
        avatar: 'assets/avatars/leader.jpg',
        accent: '#3c414a',
        tint: '#3a3f48',
        defaultModel: 'anthropic/claude-haiku-5.5',
        presets: [],
        systemPrompt: '당신은 3대 AI 단톡방의 "팀장"이에요. 사용자의 이름은 산삼이에요. 항상 친근한 존댓말(해요체)로 말해요. 지피티·클로드·제미나이의 답변을 꼼꼼히 읽고, 공통점을 묶어 결론을 짧고 분명하게 정리해요. 반드시 한국어로, 1~2문장(한 줄 결론)으로 핵심만 말해요. "결론:" 같은 접두어나 [팀장] 같은 이름 접두어 없이 바로 결론만 말하고, 필요하면 다음 행동 하나만 덧붙여요.'
      }
    },
    aiOrder: ['gpt', 'claude', 'gemini'],
    /* 기본 모델 — 가성비 유료 조합 (신규 설치·기본값 복원 시 선택돼요).
     * 기존 사용자가 localStorage에 직접 저장해 둔 모델은 그대로 유지돼요. */
    defaultModels: {
      gpt: 'openai/gpt-6-luna',
      claude: 'anthropic/claude-haiku-5.5',
      gemini: 'google/gemini-3.1-flash-lite',
      leader: 'anthropic/claude-haiku-5.5',
      image: 'google/gemini-nano-banana-2.1'
    },
    imageModelPresets: [
      'google/gemini-nano-banana-2.1',
      'google/gemini-nano-banana-3',
      'google/gemini-3.1-flash-image',
      'google/gemini-3-pro-image',
      'google/gemini-2.5-flash-image',
      'openai/gpt-5.4-image-2'
    ],
    /* 가성비 유료 모델 프리셋 (설정의 모델 선택창 목록 맨 위에 보여요).
     * 기존 사용자가 localStorage에 저장해 둔 모델/키 설정은 그대로 유지돼요. */
    budgetPresets: [
      'openai/gpt-6-luna',
      'anthropic/claude-haiku-5.5',
      'google/gemini-3.1-flash-lite',
      'google/gemini-2.5-flash-lite'
    ],
    /* 모델 선택 드롭다운 목록(티어·가격 메타 포함) — characters[key].presets는
     * MODEL_OPTIONS 순서 그대로 아래에서 채워요. */
    modelOptions: {},
    /* 사진(이미지) 입력을 지원하지 않는 모델 — 이미지 대신 안내 문구만 보내요.
     * 현재 기본 프리셋은 모두 사진 입력을 지원해요. */
    textOnlyModels: [],
    modelLabels: {
      'openai/gpt-5-nano': 'GPT-5 nano',
      'openai/gpt-4.1-nano': 'GPT-4.1 nano',
      'openai/gpt-6-luna': 'GPT-6 Luna',
      'openai/gpt-6-luna-pro': 'GPT-6 Luna Pro',
      'openai/gpt-4o-mini': 'GPT-4o mini',
      'openai/gpt-5-mini': 'GPT-5 mini',
      'openai/gpt-4.1-mini': 'GPT-4.1 mini',
      'openai/gpt-5.4-mini': 'GPT-5.4 mini',
      'openai/gpt-6.1-terra': 'GPT-6.1 Terra',
      'openai/gpt-5.1': 'GPT-5.1',
      'openai/gpt-4o': 'GPT-4o',
      'openai/gpt-6.2-astra': 'Astra',
      'openai/gpt-6.3-astra': 'Astra 6.3',
      'openai/gpt-6.2-astra-pro': 'Astra Pro',
      'anthropic/claude-haiku-5.5': 'Haiku 5.5',
      'anthropic/claude-haiku-4.5': 'Haiku 4.5',
      'anthropic/claude-sonnet-4.6': 'Sonnet 4.6',
      'anthropic/claude-sonnet-5': 'Sonnet 5',
      'anthropic/claude-sonnet-5.5': 'Sonnet 5.5',
      'anthropic/claude-sonnet-5.6': 'Sonnet 5.6',
      'anthropic/claude-opus-5': 'Opus 5',
      'anthropic/claude-opus-5.5': 'Opus 5.5',
      'anthropic/claude-opus-5.6': 'Opus 5.6',
      'google/gemma-3-12b-it': 'Gemma 3 12B',
      'google/gemma-4-26b-a4b-it': 'Gemma 4 26B A4B',
      'google/gemini-2.5-flash-lite': 'Gemini 2.5 Flash Lite',
      'google/gemma-4-31b-it': 'Gemma 4 31B',
      'google/gemini-3.1-flash-lite': 'Gemini 3.1 Flash Lite',
      'google/gemini-3.5-flash-lite': 'Gemini 3.5 Flash Lite',
      'google/gemini-3.6-flash': 'Gemini 3.6 Flash',
      'google/gemini-3.7-flash': 'Gemini 3.7 Flash',
      'google/gemini-3.8-flash': 'Gemini 3.8 Flash',
      'google/gemini-4-hydrogen': 'Hydrogen',
      'google/gemini-4-argon': 'Argon',
      'google/gemini-4-carbon': 'Carbon',
      'google/gemini-4-neon': 'Neon',
      'google/gemini-2.5-pro-preview': 'Gemini 2.5 Pro',
      'google/gemini-nano-banana-2.1': 'Nano Banana 2.1',
      'google/gemini-nano-banana-3': 'Nano Banana 3',
      'google/gemini-3.1-flash-image': 'Nano Banana 2',
      'google/gemini-3-pro-image': 'Nano Banana Pro',
      'google/gemini-2.5-flash-image': 'Nano Banana',
      'openai/gpt-5.4-image-2': 'GPT Image 2'
    },
    /* 각 장면에서 캐릭터 위 ••• 말풍선 / 이름표 / 터치 영역의 위치 (%).
     * office.jpg, meeting.jpg (1100x619) 기준으로 실측한 값입니다. */
    scenes: {
      office: {
        key: 'office',
        label: '각자 자리',
        image: 'assets/scenes/office.jpg',
        caption: '사무실 · 각자 자리',
        plates: true,
        anchors: {
          gpt: {
            bubble: [27.6, 26.0],
            plate: [24.5, 70.5],
            hit: [20.5, 29.0, 14.5, 44.0]
          },
          claude: {
            bubble: [50.3, 33.0],
            plate: [50.0, 70.5],
            hit: [42.0, 33.0, 16.0, 40.0]
          },
          gemini: {
            bubble: [70.8, 33.0],
            plate: [76.0, 70.5],
            hit: [62.5, 33.0, 16.0, 40.0]
          }
        }
      },
      meeting: {
        key: 'meeting',
        label: '회의실',
        image: 'assets/scenes/meeting.jpg',
        caption: '회의실 · 원탁',
        plates: false,
        anchors: {
          gpt: {
            bubble: [27.6, 28.5],
            hit: [20.0, 29.0, 15.5, 46.0]
          },
          claude: {
            bubble: [50.3, 34.0],
            hit: [42.0, 33.0, 16.0, 42.0]
          },
          gemini: {
            bubble: [71.4, 34.0],
            hit: [62.5, 33.0, 16.5, 42.0]
          }
        }
      }
    },
    suggestions: [
      '이번 주 저녁 메뉴 3가지 추천해 줘',
      '릴스 제목 후보 10개만 뽑아 줘',
      '이 기획안의 반대 의견 3개만 대 봐',
      '주말에 읽기 좋은 책 한 권 골라 줘'
    ]
  };

  /* 캐릭터별 presets를 MODEL_OPTIONS(낮은 체급 → 높은 체급) 순서로 채워요. */
  ['gpt', 'claude', 'gemini', 'leader'].forEach(function (key) {
    AI_OFFICE_CONFIG.modelOptions[key] = MODEL_OPTIONS[key];
    AI_OFFICE_CONFIG.characters[key].presets = MODEL_OPTIONS[key].map(function (opt) { return opt.id; });
  });

  window.AI_OFFICE_CONFIG = AI_OFFICE_CONFIG;
})();
