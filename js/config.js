/* 산삼의 AI 오피스 — 정적 설정 (config.js)
 * API 키는 절대 여기에 넣지 않습니다. 사용자가 설정 모달에서 입력한 키만
 * 브라우저 localStorage에 저장됩니다.
 */
(function () {
  'use strict';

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
        defaultModel: 'openai/gpt-6.2-astra',
        presets: [
          'openai/gpt-6-luna',
          'openai/gpt-6.2-astra',
          'openai/gpt-6.3-astra',
          'openai/gpt-6.2-astra-pro',
          'openai/gpt-4o-mini',
          'openai/gpt-4o'
        ],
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
        defaultModel: 'anthropic/claude-opus-5.5',
        presets: [
          'anthropic/claude-haiku-5.5',
          'anthropic/claude-opus-5.5',
          'anthropic/claude-opus-5.6',
          'anthropic/claude-sonnet-5.5',
          'anthropic/claude-sonnet-5.6',
          'anthropic/claude-opus-5'
        ],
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
        defaultModel: 'google/gemini-4-hydrogen',
        presets: [
          'google/gemini-3.1-flash-lite',
          'google/gemini-2.5-flash-lite',
          'google/gemini-4-hydrogen',
          'google/gemini-4-neon',
          'google/gemini-4-carbon',
          'google/gemini-4-argon'
        ],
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
        defaultModel: 'anthropic/claude-sonnet-5.5',
        presets: [
          'anthropic/claude-haiku-5.5',
          'anthropic/claude-sonnet-5.5',
          'anthropic/claude-sonnet-5.6',
          'anthropic/claude-opus-5.5',
          'openai/gpt-6-luna',
          'openai/gpt-6.2-astra'
        ],
        systemPrompt: '당신은 3대 AI 단톡방의 "팀장"이에요. 사용자의 이름은 산삼이에요. 항상 친근한 존댓말(해요체)로 말해요. 지피티·클로드·제미나이의 답변을 꼼꼼히 읽고, 공통점을 묶어 결론을 짧고 분명하게 정리해요. 반드시 한국어로, 1~2문장(한 줄 결론)으로 핵심만 말해요. "결론:" 같은 접두어나 [팀장] 같은 이름 접두어 없이 바로 결론만 말하고, 필요하면 다음 행동 하나만 덧붙여요.'
      }
    },
    aiOrder: ['gpt', 'claude', 'gemini'],
    defaultModels: {
      gpt: 'openai/gpt-6.2-astra',
      claude: 'anthropic/claude-opus-5.5',
      gemini: 'google/gemini-4-hydrogen',
      leader: 'anthropic/claude-sonnet-5.5',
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
    /* 가성비 유료 모델 프리셋 (설정의 모델 입력칸 목록 맨 위에 보여요).
     * 기존 사용자가 localStorage에 저장해 둔 모델/키 설정은 그대로 유지돼요. */
    budgetPresets: [
      'openai/gpt-6-luna',
      'anthropic/claude-haiku-5.5',
      'google/gemini-3.1-flash-lite',
      'google/gemini-2.5-flash-lite'
    ],
    /* 사진(이미지) 입력을 지원하지 않는 모델 — 이미지 대신 안내 문구만 보내요.
     * 현재 기본 프리셋은 모두 사진 입력을 지원해요. */
    textOnlyModels: [],
    modelLabels: {
      'openai/gpt-6-luna': 'GPT-6 Luna',
      'anthropic/claude-haiku-5.5': 'Haiku 5.5',
      'google/gemini-3.1-flash-lite': 'Gemini 3.1 Flash Lite',
      'google/gemini-2.5-flash-lite': 'Gemini 2.5 Flash Lite',
      'openai/gpt-6.2-astra': 'Astra',
      'openai/gpt-6.3-astra': 'Astra 6.3',
      'openai/gpt-6.2-astra-pro': 'Astra Pro',
      'openai/gpt-4o-mini': 'GPT-4o mini',
      'openai/gpt-4o': 'GPT-4o',
      'anthropic/claude-opus-5.5': 'Opus 5.5',
      'anthropic/claude-opus-5.6': 'Opus 5.6',
      'anthropic/claude-sonnet-5.5': 'Sonnet 5.5',
      'anthropic/claude-sonnet-5.6': 'Sonnet 5.6',
      'anthropic/claude-opus-5': 'Opus 5',
      'google/gemini-4-hydrogen': 'Hydrogen',
      'google/gemini-4-neon': 'Neon',
      'google/gemini-4-carbon': 'Carbon',
      'google/gemini-4-argon': 'Argon',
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

  window.AI_OFFICE_CONFIG = AI_OFFICE_CONFIG;
})();
