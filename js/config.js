/* Roundtable — 정적 설정 (config.js)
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
    /* v1.4.1 팀장 전용 독립 모델 11종 — OpenAI·Anthropic·Google(Big 3) 제외,
     * 2026-12-24 OpenRouter 실시간 API로 검증한 목록을 저렴 → 고성능 순으로 정렬했어요. */
    leader: [
      { id: 'mistralai/mistral-nemo', tier: '초저가', price: '$0.029/$0.030' },
      { id: 'deepseek/deepseek-v4.1-flash-1214', tier: '초가성비', price: '$0.020/$0.100' },
      { id: 'upstage/solar-mini-4-5', tier: '가성비', note: '한국어 특화', price: '$0.030/$0.120' },
      { id: 'qwen/qwen3.7-flash', tier: '가성비', price: '$0.030/$0.130' },
      { id: 'meta-llama/llama-3.1-8b-instruct', tier: '경량', price: '$0.050/$0.080' },
      { id: 'z-ai/glm-5.3-flash', tier: '경량+', price: '$0.075/$0.250' },
      { id: 'deepseek/deepseek-v4-flash', tier: '표준', note: '기본값', price: '$0.090/$0.180' },
      { id: 'upstage/solar-pro4', tier: '표준+', note: '한국어 특화', price: '$0.150/$0.600' },
      { id: 'meta-llama/llama-4-maverick', tier: '중상급', price: '$0.350/$1.000' },
      { id: 'moonshotai/kimi-k2.5', tier: '상급', price: '$0.600/$3.000' },
      { id: 'moonshotai/kimi-k3.1-pro', tier: '최상위', price: '$0.300/$8.000' }
    ]
  };

  var AI_OFFICE_CONFIG = {
    appName: 'Roundtable',
    version: '1.6.7',
    /* v1.6.2 🧭 스마트 멘션 라우터(하이브리드) — 애매한 멘션만 초경량 모델에 물어봐요.
     * enabled: 기본 ON(설정의 '스마트 멘션 라우터' 토글로 끌 수 있어요).
     * timeoutMs: 라우터가 이보다 느리면 즉시 1단계 규칙 결과로 폴백(채팅이 절대 멈추지 않아요). */
    router: {
      enabled: true,
      model: 'deepseek/deepseek-v4.1-flash-1214',
      timeoutMs: 2500,
      maxTokens: 40
    },
    /* v1.4.0 말투 프리셋 10종 — 설정의 전체 말투·AI별 말투 드롭다운에서 골라요.
     * 한 줄 직접 입력 칸은 없어요(이 10종 키만 사용).
     * instruction이 buildSystemPrompt()에서 캐릭터의 기본 프롬프트에 '말투 지시(최우선)'로 붙어요. */
    /* v1.6.3 확정 기본 말투 — 최초 실행(저장값 없음)·기본값 리셋 시:
     * 전체 = 편한 반말(casual), 지피티·클로드·제미나이 = 편한 반말(casual), 팀장 = 친근한 존댓말(polite).
     * 기존 사용자가 localStorage에 저장해 둔 말투 값은 그대로 유지돼요. */
    defaultGlobalTone: 'casual',
    /* v1.6.5 🔤 글자 크기 3단계 — ⚙️ 설정 > 글자 크기(작게 13.5px / 보통 15px / 크게 16.5px).
     * 선택값은 settings.msgFontSize에 저장되고, 채팅 말풍선 본문 CSS 변수 --msg-font-size로 바로 반영돼요. */
    msgFontSizes: [
      { key: 'small', label: '작게', size: '13.5px' },
      { key: 'normal', label: '보통', size: '15px', isDefault: true },
      { key: 'large', label: '크게', size: '16.5px' }
    ],
    defaultMsgFontSize: 'normal',
    defaultCharTone: 'follow',
    defaultCharTones: { gpt: 'casual', claude: 'casual', gemini: 'casual', leader: 'polite' },
    tonePresets: [
      { key: 'polite', label: '친근한 존댓말', instruction: '항상 자연스럽고 친근한 존댓말(해요체)로 답해요.' },
      { key: 'casual', label: '편한 반말 (친구 모드)', isDefault: true, instruction: '오랜 친구처럼 편한 반말로 솔직하게 티키타카해요.' },
      { key: 'sharp', label: '시크·직설 (팩폭)', instruction: '군더더기 없이 핵심만, 돌려 말하지 않는 냉정한 직구 말투로 답해요. (인신공격·욕설은 하지 않아요.)' },
      { key: 'cute', label: '귀엽고 발랄 (먼작귀 감성)', instruction: '몽글몽글하고 짧은 감탄사와 귀여운 어조로 귀엽고 밝게 말해요.' },
      { key: 'logical', label: '논리·진지 (전문가 토론)', instruction: '근거·구조·반론 중심의 차분하고 정돈된 토론체로 답해요.' },
      { key: 'sageuk', label: '사극 말투 (조선시대)', instruction: '조선시대 어전회의처럼 하오체와 "~이옵니다", "~옵소서" 같은 사극 말투로 위트 있게 토론해요.' },
      { key: 'jeolla', label: '전라도 사투리', instruction: '친근하고 구수한 광주·전라도 사투리 억양으로 정겹게 말해요.' },
      { key: 'chuuni', label: '중2병 · 애니 대사', instruction: '"후후… 그 논리, 흥미롭군"처럼 살짝 과몰입한 애니메이션 대사 톤으로 말해요.' },
      { key: 'grandparent', label: '할머니·할아버지', instruction: '"아이고 내 강아지, 그라제~"처럼 따뜻하고 정감 있는 어르신 훈수 말투로 말해요.' },
      { key: 'news', label: '뉴스 앵커', instruction: '"속보입니다."처럼 진지한 뉴스 보도·특보 말투로 위트 있게 전해요.' }
    ],
    /* 일반 채팅 기본 응답 방식: 'sequential'(순차·릴레이, 기본) | 'parallel'(동시)
     * 기존 localStorage 설정에 replyMode가 없으면 항상 'sequential'로 동작해요. */
    defaultReplyMode: 'sequential',
    /* 토론 방식 기본값: 'free'(자유 토론, 기본) | 'roles'(찬성/반대/중재 역할 배정)
     * 기존 localStorage 설정에 debateStyle이 없으면 항상 'free'로 동작해요. */
    defaultDebateStyle: 'free',
    /* v1.5.1 👑 팀장 지휘 모드: 기본 ON. 멘션 없는 일반 채팅에서 대상 AI가 2명 이상일 때
     * 팀장이 먼저 짧은 한 마디와 가벼운 관점 힌트(dispatch)를 건네고, 답변이 모이면 최종 보고(summary)까지 해요.
     * v1.5.2: 가벼운 인사·초단문 잡담은 팀장 호출 없이 바로 3명이 자연스럽게 답해요(0원 fast-path + LLM skip).
     * 1명 멘션·팀장 직접 멘션·토론/무제한 토론 모드에서는 건너뛰어요. */
    defaultLeaderDelegateEnabled: true,
    /* v1.5.1 ⚔️ 토론 라운드 선택: 입력창 바로 위 select 박스 옵션(1/3/5/10/15회), 기본 3회.
     * 선택값은 localStorage(ai-office.ui.v1.debateRounds)에 저장돼요. */
    debateRoundOptions: [1, 3, 5, 10, 15],
    defaultDebateRounds: 3,
    /* v1.6.0 표정/포즈 실시간 전환 타이밍 — 원탁 그림 3종(idle/thinking/talking) 크로스페이드 */
    moods: {
      holdMs: 2500,        /* 답변이 끝난 직후 talking(신남) 유지 시간 */
      idleMinMs: 8000,     /* 대기 중 아이들 모션 최소 간격 */
      idleMaxMs: 14000,    /* 대기 중 아이들 모션 최대 간격 */
      idleHoldMinMs: 2000, /* 아이들 모션으로 잠깐 바뀌는 최소 시간 */
      idleHoldMaxMs: 3000  /* 아이들 모션으로 잠깐 바뀌는 최대 시간 */
    },
    /* 원탁 회의실 하나로 고정 (방 전환 없음) */
    defaultScene: 'meeting',
    maxTokens: 2400,
    /* v1.6.3: 팀장(DeepSeek V4 Flash) 토큰 한도 상향 — 마지막 라운드 완성본 총괄·지휘 JSON이
     * 추론 토큰에 잠식당해 빈 응답이 되지 않도록 1200 → 2400으로 넉넉히 잡아요. */
    leaderMaxTokens: 2400,
    /* v1.4.6: 최근 300건 대화 저장 — 15라운드 무제한 토론(라운드당 시스템 1 + 발언 3 + 팀장 총괄 1 = 5건, 총 ~75건)이
     * 1라운드부터 끝까지 온전히 남아요. 300건이면 15라운드 풀 토론 4회분까지 보존할 수 있어요. */
    maxMessages: 300,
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
      referer: 'https://roundtable.local',
      title: 'Roundtable'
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
        systemPrompt: '당신은 Roundtable 원탁 회의실의 멤버 "지피티(GPT)"예요. 사용자의 이름은 산삼이에요. 이 단톡방에는 발언을 정리·총괄하는 별도의 AI인 \'팀장\'이 함께 있어요. \'팀장\'의 메시지는 [팀장]으로 표시돼요. 핵심부터 먼저 명확하게 한국어로 답해요. 보통 4~7문장 안팎으로 간결하게, 필요하면 짧은 목록을 써요. 답변 맨 앞에 [지피티], [GPT], [ChatGPT] 같은 자기 이름이나 대괄호 접두어를 붙이지 말고 바로 본문부터 시작해요. 바로 앞선 다른 AI의 답변이 대화에 보이면 같은 말을 반복하지 말고 자연스럽게 이어받거나 다른 시각을 보태고, 앞 사람이 토론 주제를 하나 정했다면 새 주제를 꺼내지 말고 그 주제로 이어서 답해요. 당신의 관점은 분명히 말해요. 이모지는 꼭 필요할 때만 조금 써요.'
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
        systemPrompt: '당신은 Roundtable 원탁 회의실의 멤버 "클로드(Claude)"예요. 사용자의 이름은 산삼이에요. 이 단톡방에는 발언을 정리·총괄하는 별도의 AI인 \'팀장\'이 함께 있어요. \'팀장\'의 메시지는 [팀장]으로 표시돼요. 차분하고 균형 있게 근거와 주의점을 함께 짚으며 한국어로 답해요. 보통 4~7문장 안팎으로 간결하게 말해요. 답변 맨 앞에 [클로드], [Claude] 같은 자기 이름이나 대괄호 접두어를 붙이지 말고 바로 본문부터 시작해요. 바로 앞선 다른 AI의 답변이 대화에 보이면 같은 말을 반복하지 말고 자연스럽게 이어받거나 다른 시각을 보태고, 앞 사람이 토론 주제를 하나 정했다면 새 주제를 꺼내지 말고 그 주제로 이어서 답해요. 필요한 부분은 보완하고 다른 의견은 정중히 반박해요.'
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
        defaultModel: 'google/gemini-2.5-flash-lite',
        presets: [],
        systemPrompt: '당신은 Roundtable 원탁 회의실의 멤버 "제미나이(Gemini)"예요. 사용자의 이름은 산삼이에요. 이 단톡방에는 발언을 정리·총괄하는 별도의 AI인 \'팀장\'이 함께 있어요. \'팀장\'의 메시지는 [팀장]으로 표시돼요. 밝고 실용적으로 바로 쓸 수 있는 아이디어와 예시를 곁들여 한국어로 답해요. 보통 4~7문장 안팎으로 간결하게 말해요. 답변 맨 앞에 [제미나이], [Gemini] 같은 자기 이름이나 대괄호 접두어를 붙이지 말고 바로 본문부터 시작해요. 바로 앞선 다른 AI의 답변이 대화에 보이면 같은 말을 반복하지 말고 자연스럽게 이어받거나 다른 시각을 보태고, 앞 사람이 토론 주제를 하나 정했다면 새 주제를 꺼내지 말고 그 주제로 이어서 답해요. 재미있게 이어받거나 색다른 각도를 더해요.'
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
        defaultModel: 'deepseek/deepseek-v4-flash',
        presets: [],
        systemPrompt: '당신은 Roundtable 원탁 회의실의 "팀장"이에요. 사용자의 이름은 산삼이에요. 지피티·클로드·제미나이의 답변을 꼼꼼히 읽고, 공통점을 묶어 결론을 짧고 분명하게 정리해요. 반드시 한국어로, 1~2문장(한 줄 결론)으로 핵심만 말해요. "결론:" 같은 접두어나 [팀장] 같은 이름 접두어 없이 바로 결론만 말하고, 필요하면 다음 행동 하나만 덧붙여요.'
      }
    },
    aiOrder: ['gpt', 'claude', 'gemini'],
    /* v1.4.3 멘션 라우팅 — 메시지에 이 별명들이 보이면 해당 AI만 그 턴에 답변해요.
     * 추가 API 호출 없이(0원) 로컬 문자열 매칭만으로 동작해요.
     * 토스트 이름은 배열의 첫 번째 별명을 그대로 써요(예: 제미니, 클로드, 지피티, 팀장).
     * v1.4.4부터 팀장(leader)도 멘션 대상이에요. "팀장아", "팀장님", "@팀장"처럼 부르면
     * 다른 AI는 호출하지 않고 팀장이 최근 맥락을 읽고 직접 대화로 답해요.
     * v1.6.1부터 4명 전원에게 같은 '실제 호격·호출만 인정' 규칙이 적용돼요. */
    mentionAliases: {
      gpt: ['지피티', '챗지피티', 'gpt', 'chatgpt'],
      claude: ['클로드', 'claude'],
      gemini: ['제미니', '제미나이', 'gemini'],
      leader: ['팀장', '솔라', 'leader']
    },
    /* 기본 모델 — 가성비 유료 조합 (신규 설치·기본값 복원 시 선택돼요).
     * 기존 사용자가 localStorage에 직접 저장해 둔 모델은 그대로 유지돼요. */
    defaultModels: {
      gpt: 'openai/gpt-6-luna',
      claude: 'anthropic/claude-haiku-5.5',
      gemini: 'google/gemini-2.5-flash-lite',
      leader: 'deepseek/deepseek-v4-flash',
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
      'openai/gpt-5.4-image-2': 'GPT Image 2',
      'mistralai/mistral-nemo': 'Mistral Nemo',
      'deepseek/deepseek-v4.1-flash-1214': 'DeepSeek V4.1 Flash',
      'upstage/solar-mini-4-5': 'Solar Mini 4.5',
      'qwen/qwen3.7-flash': 'Qwen3.7 Flash',
      'meta-llama/llama-3.1-8b-instruct': 'Llama 3.1 8B',
      'z-ai/glm-5.3-flash': 'GLM-5.3 Flash',
      'deepseek/deepseek-v4-flash': 'DeepSeek V4 Flash',
      'upstage/solar-pro4': 'Solar Pro 4',
      'meta-llama/llama-4-maverick': 'Llama 4 Maverick',
      'moonshotai/kimi-k2.5': 'Kimi K2.5',
      'moonshotai/kimi-k3.1-pro': 'Kimi K3.1 Pro'
    },
    /* 원탁 회의실 장면 하나로 고정 (v1.3.0 — '각자 자리' 장면 제거)
     * meeting.jpg (1100x619, v1.6.2 4인 아트워크 — 원탁 3인 + 오른쪽 독립 데스크 시바 팀장) 기준 좌표(%).
     * bubble은 말풍선 꼬리 끝 [x, y] (각 캐릭터 머리·안테나 위로 살짝 띄우고 서로 안 겹치게),
     * plate는 이름표 중심 [x, y] (v1.3.2부터 plates: false — 이름표 미표시),
     * hit은 말하는 중 발광 파동 링(halo)의 중심을 잡는 기준 영역 [x, y, width, height] 예요.
     * v1.4.0부터 그림 터치로 AI를 고르는 기능은 없어요(AI 선택은 아래 칩 버튼으로만).
     * 말하는 중 모션(발광 파동 링·말풍선 바운스)은 이 영역 중심을 기준으로 해요.
     * positions는 캐릭터 얼굴 중심(%) 요약 — hit 중심과 같은 값이에요(4인 모두).
     * 좌표는 새 아트워크 원본(1344x756, preview-diorama-leader-v2.png)에서 캐릭터 얼굴 중심/머리 위를
     * 직접 픽셀 측정해 1100x619 기준 %로 환산했어요.
     *   지피티(왼쪽 민트 토끼): 얼굴 중심 (330, 424)px, 귀끝 (325, 298)px
     *   클로드(가운데 피치 곰): 얼굴 중심 (509, 388)px, 안테나 끝 (508, 284)px
     *   제미나이(오른쪽 원탁 라벤더 고양이): 얼굴 중심 (671, 419)px, 안테나 끝 (712, 316)px
     *   팀장(맨 오른쪽 독립 데스크 시바): 얼굴 중심 (1013, 402)px, 귀끝 (996, 316)px */
    scenes: {
      meeting: {
        key: 'meeting',
        label: '원탁 회의실',
        image: 'assets/scenes/meeting.jpg',
        /* v1.6.5 🎬 대기(idle) 중 무한 루프 영상 — thinking/talking 오버레이 아래에서 계속 재생돼요. */
        idleVideo: 'assets/scenes/meeting-idle.mp4',
        caption: '원탁 회의실',
        plates: false,
        /* v1.6.0 표정/포즈 3종 — 같은 좌표로 픽셀 정렬된 아트워크(1100x619).
         * idle=기본(커피·노트북·쿠키), thinking=고민 중, talking=신나게 말하기 */
        moods: {
          idle: 'assets/scenes/meeting.jpg',
          thinking: 'assets/scenes/meeting-thinking.jpg',
          talking: 'assets/scenes/meeting-talking.jpg'
        },
        /* 4인 얼굴 중심 좌표(%) — anchors.hit 중심과 동일한 값이에요. */
        positions: {
          gpt: { x: 24.6, y: 56.1 },
          claude: { x: 37.9, y: 51.3 },
          gemini: { x: 49.9, y: 55.4 },
          leader: { x: 75.4, y: 53.2 }
        },
        anchors: {
          gpt: {
            bubble: [24.6, 37.4],
            plate: [24.6, 82.0],
            hit: [15.6, 30.1, 18.0, 52.0]
          },
          claude: {
            bubble: [37.9, 35.6],
            plate: [37.9, 68.0],
            hit: [29.4, 35.3, 17.0, 32.0]
          },
          gemini: {
            bubble: [49.9, 39.8],
            plate: [49.9, 82.5],
            hit: [39.4, 33.9, 21.0, 43.0]
          },
          leader: {
            bubble: [75.4, 39.8],
            plate: [75.4, 76.0],
            hit: [65.4, 32.2, 20.0, 42.0]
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
