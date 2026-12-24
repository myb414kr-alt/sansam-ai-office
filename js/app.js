/* Roundtable — AI 원탁 회의실 (js/app.js)
 * - OpenRouter API를 브라우저에서 직접 호출 (키는 localStorage에만 저장)
 * - 지피티 / 클로드 / 제미나이 응답: 기본은 순차(릴레이·매번 랜덤 순서) — 직전 AI 답변까지
 *   컨텍스트에 새로 넣어 이어받게 함. 설정에서 병렬(동시)로 전환 가능
 * - 토론(랜덤 발화 순서 · 기본 자유 토론 / 설정에서 찬반 역할 배정), 팀장 총괄(1회)
 * - 최근 300건 대화 localStorage 저장(본문 글자수 자르기 없음), 이미지 첨부/생성(800px JPEG 압축)
 */
(function () {
  'use strict';

  var CONFIG = window.AI_OFFICE_CONFIG;
  if (!CONFIG) { return; }

  /* ───────────────────────── helpers ───────────────────────── */
  function $(id) { return document.getElementById(id); }
  function uid() {
    return 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }
  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function trimStr(s) { return String(s == null ? '' : s).trim(); }

  /* 답변 맨 앞의 자기 이름 접두어([클로드], [지피티] 등) 제거 */
  var NAME_PREFIX_RE = /^\s*\[(클로드|지피티|제미나이|GPT|Claude|Gemini|팀장|ChatGPT)\]\s*/i;
  function stripNamePrefix(text) {
    var s = String(text == null ? '' : text);
    var guard = 0;
    while (guard < 5 && NAME_PREFIX_RE.test(s)) {
      s = s.replace(NAME_PREFIX_RE, '');
      guard++;
    }
    return s;
  }

  /* ───────────────────────── v1.4.3 멘션 라우팅 ─────────────────────────
   * 메시지에 "제미니야", "@gpt", "클로드한테"처럼 별명이 보이면 그 AI만 답변해요.
   * - '@별명' 또는 공백·구두점 뒤의 '별명 + 호격/조사/구두점/끝'만 인식
   * - 영문 별명은 단어 경계로 검사하고, 'gpt-6-luna' 같은 모델 이름(하이픈 조합)은 제외
   * - 두 명 이상 부르면 모두 반환(문장에 나온 순서), 아무도 안 부르면 [] (켜져 있는 AI 전원 답변)
   * - v1.4.4부터 팀장(leader)도 멘션 대상이에요("팀장아", "팀장님", "@팀장", "솔라" 등).
   *   팀장을 직접 부르면 자동 총괄(요약)이 아니라 최근 맥락을 읽은 '직접 대화'로 답해요.
   * - v1.6.1: v1.6.0에서 팀장에게만 적용한 '실제 호격·호출만 인정' 규칙을 4명 전원
   *   (gpt·claude·gemini·leader)에게 공통 적용해요. "제미니가 멍청하다", "너희들 제미니는 어떻게 생각해",
   *   "클로드 말하는거 보여?"처럼 3인칭으로 가리키는 말은 멘션에서 빼요.
   *   인정: @이름, 이름아/야/님/씨/만, 이름, ! ? : (구두점이 바로 붙은 호칭), 문장 끝의 이름,
   *         짧은 되묻기("제미니는?"·"클로드는?"·"지피티는?"·"팀장은?"), "제미니는 어때?",
   *         이름이랑·하고·랑·와·과·한테·에게(다른 AI와 함께 호출), 문장 앞쪽 호출 "제미니 이거 봐"·"클로드 뭐해"
   *   제외: 이름이/은/는/도/의/을/가/를 등으로 3인칭 주어·목적어로 쓰인 말, "말하는…·보고…" 같은 서술어와
   *         함께 쓴 말, "너희들/얘들아/다들"과 함께 가리키는 맨몸 이름, "빼고·제외·말고"가 바로 붙은 이름 */
  var MENTION_GROUP_CONTEXT_RE = /(너희들|얘들아|다들|걔들|쟤들)/;
  var MENTION_THIRD_PERSON_WORDS = ['보고', '말하는', '말한', '말을', '말이', '얘기', '이야기', '답변', '응답', '발언', '메시지', '총괄', '요약', '모델', '역할', '자리', '쪽', '처럼', '같은', '이란', '라는'];
  var MENTION_THIRD_PERSON_ATTACHED = ['이', '은', '도', '의', '을', '가', '는', '를', '란', '게', '건', '걸'];
  var MENTION_CALL_ATTACHED = ['아', '야', '님', '씨', '만'];
  var MENTION_WITH_ATTACHED = ['이랑', '하고', '랑', '와', '과', '한테', '에게', '께'];
  var MENTION_EXCLUDE_WORDS = ['빼고', '제외', '말고'];
  var MENTION_DIRECT_QUESTION_RE = /^어때|^어떄|^어떠니|^어떤데|^어떻니/;
  function isMentionWordChar(ch) {
    return !!ch && /[A-Za-z0-9_가-힣]/.test(ch);
  }
  function isMentionDirectCall(after, atPrefixed, groupContext) {
    if (atPrefixed) { return true; }
    if (!after) { return true; }  /* 문장 맨 끝의 이름 */
    var first = after.charAt(0);
    /* 결합 조사(이랑·하고·랑·와·과·한테·에게·께) — "클로드랑 제미니" 같은 동반 호출 */
    for (var w = 0; w < MENTION_WITH_ATTACHED.length; w++) {
      var withWord = MENTION_WITH_ATTACHED[w];
      if (after.indexOf(withWord) === 0) {
        var rest = after.charAt(withWord.length);
        if (rest === '' || !isMentionWordChar(rest) || /^[아야님씨]/.test(rest)) { return true; }
        if (withWord !== '이랑' && withWord !== '하고') { return true; }
      }
    }
    /* 바로 붙은 호격: 제미니야 · 클로드님 · 지피티만 */
    if (MENTION_CALL_ATTACHED.indexOf(first) !== -1) { return true; }
    /* 바로 붙은 3인칭 조사: 제미니가 · 클로드는 · 클로드도 · 클로드의 · 클로드를 … */
    if (MENTION_THIRD_PERSON_ATTACHED.indexOf(first) !== -1) {
      var afterParticle = trimStr(after.slice(1));
      /* 짧은 되묻기: "제미니는?" · "클로드는?" · "지피티는?" · "팀장은?" */
      if (!afterParticle || /^[?.!~…]+$/.test(afterParticle)) { return true; }
      /* "제미니는 어때?"처럼 이름을 직접 향해 묻는 말 */
      if (!groupContext && MENTION_DIRECT_QUESTION_RE.test(afterParticle)) { return true; }
      return false;
    }
    /* 구두점/공백이 붙은 경우 */
    if (/^[\s,.;:!?~…)\]}""']/.test(after)) {
      var trimmed = after.replace(/^[\s,.;:!?~…)\]}""']+/, '');
      if (!trimmed) { return true; }  /* "뭐해 제미니" · "제미니" */
      if (!/^\s/.test(after)) { return true; }  /* "제미니,·제미니!·제미니?·제미니:" — 구두점이 바로 붙은 호칭 */
      if (groupContext) { return false; }  /* "너희들/얘들아/다들 … 제미니 …" 3인칭 지칭 */
      var nextWord = trimmed.split(/\s+/)[0] || '';
      for (var x = 0; x < MENTION_EXCLUDE_WORDS.length; x++) {
        if (nextWord.indexOf(MENTION_EXCLUDE_WORDS[x]) === 0) { return false; }  /* "팀장 빼고 다 말해" */
      }
      for (var t = 0; t < MENTION_THIRD_PERSON_WORDS.length; t++) {
        if (nextWord.indexOf(MENTION_THIRD_PERSON_WORDS[t]) === 0) { return false; }  /* "클로드 말하는거 보여?" */
      }
      return true;
    }
    return false;
  }
  /* 별명이 단어 경계 안에서 '이름'으로 등장하는지(호격·3인칭 구분 없이) — 스마트 라우터 트리거 판단용.
   * 모델명(gpt-6-luna, gemini-2.5-flash-lite)과 단어 중간(부팀장, chatgpt의 gpt)은 제외해요. */
  function containsCharacterAlias(text) {
    var s = String(text == null ? '' : text);
    var aliases = CONFIG.mentionAliases || {};
    var ids = Object.keys(aliases);
    for (var i = 0; i < ids.length; i++) {
      if (!CONFIG.characters[ids[i]]) { continue; }
      var list = aliases[ids[i]] || [];
      for (var a = 0; a < list.length; a++) {
        var alias = trimStr(list[a]);
        if (!alias) { continue; }
        var isLatin = /^[a-z0-9]+$/i.test(alias);
        var hay = isLatin ? s.toLowerCase() : s;
        var needle = isLatin ? alias.toLowerCase() : alias;
        var from = 0;
        while (true) {
          var idx = hay.indexOf(needle, from);
          if (idx === -1) { break; }
          from = idx + 1;
          var prev = idx > 0 ? hay.charAt(idx - 1) : '';
          var next = hay.charAt(idx + needle.length);
          if (isMentionWordChar(prev)) { continue; }
          if (/[A-Za-z0-9_-]/.test(next || '')) { continue; }
          return true;
        }
      }
    }
    return false;
  }
  /* '@이름' 또는 '이름아/야/님/씨'처럼 확실한 호격이 붙었는지 */
  function hasExplicitVocative(text) {
    var s = String(text == null ? '' : text);
    var aliases = CONFIG.mentionAliases || {};
    var ids = Object.keys(aliases);
    for (var i = 0; i < ids.length; i++) {
      if (!CONFIG.characters[ids[i]]) { continue; }
      var list = aliases[ids[i]] || [];
      for (var a = 0; a < list.length; a++) {
        var alias = trimStr(list[a]);
        if (!alias) { continue; }
        var isLatin = /^[a-z0-9]+$/i.test(alias);
        var hay = isLatin ? s.toLowerCase() : s;
        var needle = isLatin ? alias.toLowerCase() : alias;
        var from = 0;
        while (true) {
          var idx = hay.indexOf(needle, from);
          if (idx === -1) { break; }
          from = idx + 1;
          var prev = idx > 0 ? hay.charAt(idx - 1) : '';
          var next = hay.charAt(idx + needle.length);
          if (isMentionWordChar(prev)) { continue; }
          if (isLatin && /[a-z0-9_]/.test(next || '')) { continue; }
          if (prev === '@') { return true; }
          if (/^[아야님씨]/.test(next || '')) { return true; }
        }
      }
    }
    return false;
  }
  function findMentionCallIndex(text, id) {
    var aliases = (CONFIG.mentionAliases && CONFIG.mentionAliases[id]) || [];
    var s = String(text == null ? '' : text);
    var groupContext = MENTION_GROUP_CONTEXT_RE.test(s);
    var best = -1;
    for (var a = 0; a < aliases.length; a++) {
      var alias = trimStr(aliases[a]);
      if (!alias) { continue; }
      var isLatin = /^[a-z0-9]+$/i.test(alias);
      var hay = isLatin ? s.toLowerCase() : s;
      var needle = isLatin ? alias.toLowerCase() : alias;
      var from = 0;
      while (true) {
        var idx = hay.indexOf(needle, from);
        if (idx === -1) { break; }
        from = idx + 1;
        var prev = idx > 0 ? hay.charAt(idx - 1) : '';
        var endIdx = idx + needle.length;
        var nextChar = hay.charAt(endIdx);
        /* 단어 중간(부팀장, chatgpt의 gpt, leaderboard)은 제외 */
        if (isMentionWordChar(prev)) { continue; }
        if (isLatin && /[a-z0-9_]/.test(nextChar || '')) { continue; }
        if (!isMentionDirectCall(hay.slice(endIdx), prev === '@', groupContext)) { continue; }
        if (best === -1 || idx < best) { best = idx; }
        break;
      }
    }
    return best;
  }
  function detectMentionedCharacters(text) {
    var s = String(text == null ? '' : text);
    var out = [];
    if (!trimStr(s)) { return out; }
    var aliases = CONFIG.mentionAliases || {};
    var found = [];
    Object.keys(aliases).forEach(function (id) {
      if (!CONFIG.characters[id]) { return; }
      var idx = findMentionCallIndex(s, id);
      if (idx !== -1) { found.push({ id: id, index: idx }); }
    });
    /* 여러 명을 부르면 메시지에 이름이 먼저 나온 순서로 반환해요(예: "팀장이랑 제미니" → ['leader','gemini']). */
    found.sort(function (a, b) { return a.index - b.index; });
    for (var k = 0; k < found.length; k++) { out.push(found[k].id); }
    return out;
  }
  function mentionLabel(id) {
    var list = (CONFIG.mentionAliases && CONFIG.mentionAliases[id]) || [];
    if (list.length) { return list[0]; }
    var ch = CONFIG.characters[id];
    return ch ? (ch.shortName || ch.name || id) : id;
  }
  function mentionToastText(ids) {
    return '🎯 ' + ids.map(mentionLabel).join(' · ') + '에게 답장 중';
  }

  /* ───────────────────────── v1.6.2 스마트 멘션 라우터(하이브리드) ─────────────────────────
   * 1단계(규칙, 0원·0초): 확실한 호격/호출(@이름·이름아/야/님/씨/만·짧은 단독 호출)이나
   *   이름이 전혀 없는 일반 문장, 가벼운 잡담(isSmallTalkMessage)은 LLM 없이 바로 처리해요.
   * 2단계(초경량 LLM, 애매한 문장만): 이름이 등장했지만 확실한 호출이 아니거나(3인칭·서술),
   *   "너희들/얘들아/다들/모두"와 이름이 함께 나오거나, "빼고·제외·말고·방금 말한·아까 말한·만 대답" 같은
   *   문맥·부정·제외 표현이 있을 때만 라우터 모델에 물어봐요(최대 2.5초, temperature 0, max_tokens 40).
   *   네트워크 오류·타임아웃·JSON 파싱 실패·빈 응답이면 조용히 1단계 규칙 결과로 폴백해 채팅이 절대 막히지 않아요.
   * v1.6.5 1:1 대화 연속성 라우터 트리거 확장:
   *   - 조건 A(2인칭 단수 대명사): "너·너는·너가·니가·네가·넌·너도·너만·너한테·니·네·그쪽" → true
   *     ("너희·너희들·너네" 같은 복수형은 제외 — 전체 호출로 처리)
   *   - 조건 B(직전 턴 1명 단독 응답): 직전 사용자 메시지 이후 AI(팀장 포함)가 딱 1명만 답했으면
   *     잡담·전체 호출어(너희들/얘들아/다들/모두)가 아닌 한 → true (라우터가 1:1 맥락을 보고 이어서 답할지 판단)
   *   - 그래도 가벼운 잡담(isSmallTalkMessage)·확실한 호격(@제미니·클로드야·팀장아)·라우터 OFF는 LLM 0회! */
  var SMART_ROUTER_CONTEXT_RE = /(빼고|제외|말고|방금\s*(?:한\s*말|말한|답변한|대답한|말씀)|아까\s*(?:한\s*말|말한|답변한|대답한|말씀)|만\s*(?:대답|답변|말해))/;
  var SMART_ROUTER_GROUP_RE = /(너희들|너희|너네|얘들아|다들|모두)/;
  /* v1.6.5 조건 A: 한국어 2인칭 단수 대명사. 단어 경계(앞뒤 공백·문장부호·문장 끝) 안에서만 잡아요.
   * "너희·너희들·너네" 같은 복수형은 경계 조건 때문에 자연히 빠져요. */
  var SMART_ROUTER_SECOND_PERSON_RE = /(?:^|[\s,.!?~…"'(\[{])(?:너|너는|너가|니가|네가|넌|너도|너만|너한테|니|네|그쪽)(?=[\s,.!?~…"')\]}!]|$)/;
  var SMART_ROUTER_SOLO_FOLLOWUP_HINT = '⑤ 직전에 한 명의 캐릭터가 방금 단독으로 대답했고, 사용자가 2인칭(너·니가 등)이나 후속 질문으로 이어가면 그 직전 발화자를 최우선 후보로 고려해 targets에 넣으세요. ⑥ 단, "다들"·"너희들"처럼 여러 명을 부르거나 "김치볶음밥 만드는법"처럼 완전히 다른 새 주제 질문이면 []로 두세요. ';
  var SMART_ROUTER_SYSTEM_PROMPT = '당신은 Roundtable 원탁 회의실의 스마트 멘션 라우터예요. 사용자의 한 마디를 어느 캐릭터가 대답해야 할지 판단해요. ' +
    '방에는 4명의 캐릭터가 있어요: gpt(지피티·챗지피티·gpt), claude(클로드·claude), gemini(제미나이·제미니·gemini), leader(팀장·솔라·leader). ' +
    '규칙: ① 특정 캐릭터를 직접 부르거나 그 캐릭터에게만 말하면 그 id만 targets에 넣으세요. ' +
    '② "팀장 빼고", "클로드 말고"처럼 특정 캐릭터를 제외하면 나머지 대화 상대 id들을 넣으세요. ' +
    '③ 여러 명에게 의견을 물으면 그 id들을 넣으세요. ④ 누구도 특정하지 않았거나 모두에게 물으면 []로 두세요. ' +
    SMART_ROUTER_SOLO_FOLLOWUP_HINT +
    '응답은 다른 설명 없이 {"targets": ["gpt"]} 형태의 JSON 하나만 출력하세요. targets에는 gpt, claude, gemini, leader 중 유효한 id만 넣으세요.';

  function isSmartRouterEnabled() {
    if (CONFIG.router && CONFIG.router.enabled === false) { return false; }
    if (state.settings && state.settings.smartRouterEnabled === false) { return false; }
    return true;
  }

  /* v1.6.5 조건 B: 직전 사용자 메시지 이후 AI(팀장 포함)가 딱 1명만 답했는지 판별해요.
   * - 팀장 지휘 모드의 '힌트 말풍선(dispatch)'·오류·시스템 메시지는 '답변'으로 세지 않아요.
   * - 한 명만 답했다면 그 speaker id(예: 'leader', 'gpt')를, 아니면 null을 돌려줘요.
   * - recentMessages가 없으면 state.messages를 사용해요. */
  function getSoloResponderAfterLastUser(recentMessages) {
    var msgs = Array.isArray(recentMessages) ? recentMessages
      : ((state && Array.isArray(state.messages)) ? state.messages : []);
    if (!msgs || !msgs.length) { return null; }
    var lastUserIdx = -1;
    for (var i = msgs.length - 1; i >= 0; i--) {
      var m = msgs[i];
      if (!m || m.role !== 'user') { continue; }
      if (m.kind === 'system' || m.kind === 'error') { continue; }
      lastUserIdx = i;
      break;
    }
    if (lastUserIdx === -1 || lastUserIdx >= msgs.length - 1) { return null; }
    var speakers = [];
    for (var k = lastUserIdx + 1; k < msgs.length; k++) {
      var x = msgs[k];
      if (!x || x.role !== 'assistant') { continue; }
      if (x.kind === 'dispatch' || x.kind === 'system' || x.kind === 'error') { continue; }
      if (x.streaming) { continue; }
      if (!trimStr(x.text || '')) { continue; }
      var sp = String(x.speaker || '');
      if (!sp) { continue; }
      if (speakers.indexOf(sp) === -1) { speakers.push(sp); }
    }
    if (speakers.length !== 1) { return null; }
    return speakers[0];
  }

  /* 2단계(LLM 라우터)가 필요한 문장인지 판단해요. 확실한 호격·이름 없는 문장·잡담은 false(LLM 0회). */
  function needsSmartRouter(text, recentMessages) {
    var s = String(text == null ? '' : text);
    if (!trimStr(s)) { return false; }
    if (isSmallTalkMessage(s)) { return false; }
    if (hasExplicitVocative(s)) { return false; }  /* 확실한 호격(@제미니·클로드야·팀장아)은 라우터 0회 */
    /* 조건 A: 2인칭 단수 대명사("너 재밌는 얘기좀해봐" 등) → 라우터가 대화 상대를 판단해요. */
    if (SMART_ROUTER_SECOND_PERSON_RE.test(s)) { return true; }
    var isGroupCall = SMART_ROUTER_GROUP_RE.test(s);
    /* 조건 B: 직전 턴에 AI(팀장 포함)가 딱 1명만 답했으면 1:1 대화 맥락으로 라우터에 물어봐요.
     * 전체 호출어("너희들/얘들아/다들/모두")가 있으면 전원 응답으로 돌려보내요. */
    if (!isGroupCall && getSoloResponderAfterLastUser(recentMessages)) { return true; }
    if (SMART_ROUTER_CONTEXT_RE.test(s)) { return true; }
    if (!containsCharacterAlias(s)) { return false; }
    var mentioned = detectMentionedCharacters(s);
    if (!mentioned.length) { return true; }  /* 이름은 있지만 확실한 호출이 아님(3인칭·서술 등) */
    if (isGroupCall) { return true; }  /* 전체 호칭 + 이름 */
    return false;
  }

  function buildSmartRouterMessages(text, activeIds) {
    var ids = (activeIds && activeIds.length) ? activeIds : CONFIG.aiOrder.slice();
    var roster = ['gpt', 'claude', 'gemini', 'leader'].map(function (id) {
      var ch = CONFIG.characters[id];
      var al = (CONFIG.mentionAliases && CONFIG.mentionAliases[id]) || [];
      var active = ids.indexOf(id) !== -1 || id === 'leader';
      return '- ' + id + ' (' + ((ch && ch.name) || id) + ' · 호칭: ' + al.join(', ') + ')' + (active ? '' : ' [지금 토글 OFF]');
    });
    var lines = [];
    lines.push('■ 캐릭터 목록:\n' + roster.join('\n'));
    var hist = state.messages.filter(function (m) {
      return m.role !== 'system' && m.kind !== 'system' && m.kind !== 'error' && !m.streaming && trimStr(m.text || '') !== '';
    }).slice(-3);
    if (hist.length) {
      var ctx = hist.map(function (m) {
        var who = m.role === 'user' ? (CONFIG.user.name || '사용자')
          : (m.kind === 'summary' || m.speaker === 'leader') ? '팀장'
          : ((CONFIG.characters[m.speaker] && CONFIG.characters[m.speaker].name) || m.speaker || 'AI');
        var t = String(m.text || '').replace(/\s+/g, ' ').trim();
        if (t.length > 80) { t = t.slice(0, 80) + '…'; }
        return '[' + who + '] ' + t;
      });
      lines.push('■ 최근 대화:\n' + ctx.join('\n'));
    }
    /* v1.6.5: 직전 턴이 1명 단독 응답이면 라우터에게 직전 발화자를 알려줘요(2인칭·후속 질문이면 최우선 후보). */
    var soloSpeaker = getSoloResponderAfterLastUser(state.messages);
    if (soloSpeaker) {
      var soloName = (CONFIG.characters[soloSpeaker] && CONFIG.characters[soloSpeaker].name) || soloSpeaker;
      lines.push('■ 직전 턴: 방금 [' + soloName + '](' + soloSpeaker + ') 한 명만 단독으로 대답했어요. 사용자가 2인칭(너·니가 등)이나 후속 질문으로 이어가면 직전 발화자(' + soloSpeaker + ')를 최우선 후보로 고려하고, "다들"·"너희들" 또는 완전히 다른 새 주제 질문이면 []로 두세요.');
    }
    lines.push('■ 지금 사용자 문장:\n' + String(text || ''));
    lines.push('■ 출력: {"targets": [...]} 형태의 JSON 하나만');
    return [
      { role: 'system', content: SMART_ROUTER_SYSTEM_PROMPT },
      { role: 'user', content: lines.join('\n\n') }
    ];
  }

  /* 라우터 응답에서 {"targets": [...]}만 꺼내 유효한 캐릭터 id(gpt/claude/gemini/leader)만 남겨요.
   * JSON이 아니면 null(→ 규칙 폴백), JSON이지만 targets가 비었으면 [](→ 전체 경로). */
  function parseRouterTargets(content) {
    var raw = String(content == null ? '' : content);
    var m = raw.match(/\{[\s\S]*\}/);
    if (!m) { return null; }
    var parsed;
    try { parsed = JSON.parse(m[0]); } catch (e) { return null; }
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.targets)) { return null; }
    var valid = [];
    for (var i = 0; i < parsed.targets.length; i++) {
      var id = String(parsed.targets[i] == null ? '' : parsed.targets[i]).trim().toLowerCase();
      if (!CONFIG.characters[id]) { continue; }
      if (valid.indexOf(id) === -1) { valid.push(id); }
    }
    return valid;
  }

  /* 초경량 LLM 라우터 호출(비스트리밍 JSON, temperature 0, max_tokens 40, 최대 timeoutMs).
   * 성공 시 id 배열(빈 배열 가능), 실패·타임아웃 시 null을 돌려줘요. */
  function callSmartRouter(text, activeIds) {
    var apiKey = trimStr(state.settings && state.settings.apiKey);
    if (!apiKey) { return Promise.resolve(null); }
    var rcfg = CONFIG.router || {};
    var timeoutMs = rcfg.timeoutMs || 2500;
    var controller = new AbortController();
    var timerId = null;
    var timeoutPromise = new Promise(function (resolve) {
      timerId = setTimeout(function () {
        try { controller.abort(); } catch (e) { /* ignore */ }
        resolve(null);
      }, timeoutMs);
    });
    var body = {
      model: rcfg.model,
      messages: buildSmartRouterMessages(text, activeIds),
      max_tokens: rcfg.maxTokens || 40,
      temperature: 0,
      /* v1.6.3: 추론 토큰이 본문 content 한도(40)를 잠식하지 않게 추론 출력 제외 */
      reasoning: { exclude: true },
      stream: false
    };
    var requestPromise = fetch(CONFIG.openRouter.chatUrl, {
      method: 'POST',
      headers: buildHeaders(apiKey),
      body: JSON.stringify(body),
      signal: controller.signal
    }).then(function (res) {
      if (!res || !res.ok) { return null; }
      return res.json().then(function (data) {
        if (!data || (data.error && !(data.choices && data.choices.length))) { return null; }
        var ch = data.choices && data.choices[0];
        var content = ch && ch.message ? ch.message.content : '';
        if (Array.isArray(content)) {
          content = content.map(function (p) { return (p && typeof p.text === 'string') ? p.text : ''; }).join('');
        }
        return parseRouterTargets(content);
      }).catch(function () { return null; });
    }).catch(function () { return null; });
    return Promise.race([requestPromise, timeoutPromise]).then(function (result) {
      if (timerId != null) { clearTimeout(timerId); }
      return (result === null || typeof result === 'undefined') ? null : result;
    }, function () {
      if (timerId != null) { clearTimeout(timerId); }
      return null;
    });
  }

  /* 하이브리드 라우팅: 1단계 규칙 → (애매한 문장 + 라우터 ON일 때만) 2단계 LLM → 실패 시 규칙 폴백.
   * 돌려주는 값: { mentioned: [id...], source: 'rule' | 'llm' | 'rule-fallback' } */
  async function resolveRoutingWithHybrid(text, activeIds) {
    var ruleMentioned = detectMentionedCharacters(text);
    if (!needsSmartRouter(text, state.messages) || !isSmartRouterEnabled()) {
      return { mentioned: ruleMentioned, source: 'rule' };
    }
    var routed = await callSmartRouter(text, activeIds);
    if (routed === null) {
      return { mentioned: ruleMentioned, source: 'rule-fallback' };
    }
    return { mentioned: routed, source: 'llm' };
  }

  function isCoarsePointer() {
    try { return !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches); } catch (e) { return false; }
  }

  /* ───────────────────────── error type ───────────────────────── */
  function AppError(code, message, action) {
    this.name = 'AppError';
    this.code = code;
    this.message = message;
    this.action = action || '';
    this.stack = (new Error(message)).stack || '';
  }
  AppError.prototype = Object.create(Error.prototype);
  AppError.prototype.constructor = AppError;

  function toAppError(err) {
    if (err instanceof AppError) { return err; }
    var m = err && err.message ? err.message : String(err || '알 수 없는 오류');
    return new AppError('unknown', '알 수 없는 문제가 생겼어요: ' + m, '');
  }

  /* ───────────────────────── state ───────────────────────── */
  var state = {
    settings: null,
    messages: [],
    ui: {
      scene: 'meeting',
      expanded: false,
      selected: { gpt: true, claude: true, gemini: true },
      leader: false,
      imageMode: false,
      tipDismissed: false,
      /* v1.5.1 선택된 토론 라운드 수 (1/3/5/10/15회, 기본 3회) */
      debateRounds: (CONFIG.defaultDebateRounds || 3)
    },
    busy: false,
    thinking: {},
    attachment: null,
    autoScroll: true,
    streamRaf: {},
    /* v1.5.1: 여러 라운드 토론 진행 상태 (round/total, waiting은 라운드 사이 대기) */
    autoDebate: { active: false, round: 0, total: 0, timer: null, resolveWait: null, waiting: false }
  };

  /* ───────────────────────── persistence ───────────────────────── */
  function loadSettings() {
    var stored = null;
    try { stored = JSON.parse(localStorage.getItem(CONFIG.storage.settings) || 'null'); } catch (e) { stored = null; }
    var out = {
      apiKey: '',
      models: Object.assign({}, CONFIG.defaultModels),
      replyMode: CONFIG.defaultReplyMode === 'parallel' ? 'parallel' : 'sequential',
      debateStyle: CONFIG.defaultDebateStyle === 'roles' ? 'roles' : 'free',
      globalTone: CONFIG.defaultGlobalTone || 'casual',
      charTones: { gpt: defaultToneForKey('gpt'), claude: defaultToneForKey('claude'), gemini: defaultToneForKey('gemini'), leader: defaultToneForKey('leader') },
      /* v1.5.0 공통 배경지식 — 기본 OFF, 빈 텍스트. 켜고 내용을 넣은 두 조건이 모두 맞을 때만
       * 모든 AI의 시스템 프롬프트에 붙어요. 글자수 자르기 없이 원문 그대로 저장해요. */
      sharedBriefEnabled: false,
      sharedBriefText: '',
      /* v1.5.1 👑 팀장 지휘 모드 — 기본 ON(true). 저장된 값이 없으면 ON으로 동작해요. */
      leaderDelegateEnabled: CONFIG.defaultLeaderDelegateEnabled !== false,
      /* v1.6.2 스마트 멘션 라우터 — 기본 ON(CONFIG.router.enabled). 저장된 값이 없으면 ON으로 동작해요. */
      smartRouterEnabled: !(CONFIG.router && CONFIG.router.enabled === false),
      /* v1.6.5 🔤 글자 크기 3단계 — 기본 'normal'(15px). */
      msgFontSize: normalizeMsgFontSize(CONFIG.defaultMsgFontSize || 'normal')
    };
    if (stored && typeof stored === 'object') {
      if (typeof stored.apiKey === 'string') { out.apiKey = stored.apiKey.trim(); }
      if (stored.models && typeof stored.models === 'object') {
        ['gpt', 'claude', 'gemini', 'leader', 'image'].forEach(function (k) {
          if (typeof stored.models[k] === 'string' && stored.models[k].trim()) { out.models[k] = stored.models[k].trim(); }
        });
      }
      /* replyMode가 없는 기존 저장 설정은 자동으로 순차(기본)로 동작해요. */
      if (stored.replyMode === 'parallel' || stored.replyMode === 'sequential') { out.replyMode = stored.replyMode; }
      /* debateStyle이 없는 기존 저장 설정은 자동으로 자유 토론(기본)으로 동작해요. */
      if (stored.debateStyle === 'free' || stored.debateStyle === 'roles') { out.debateStyle = stored.debateStyle; }
      /* v1.6.3 말투: 저장된 말투 값이 전혀 없으면(최초 실행·레거시) 확정 기본값
       * (전체·3인 = casual 편한 반말, 팀장 = polite 친근한 존댓말)을 써요.
       * 기존 사용자가 말투를 하나라도 저장해 둔 경우엔 유효한 저장값을 그대로 유지하고,
       * 저장 안 된 캐릭터 칸은 예전처럼 '전체 말투 따르기(follow)'로 둬요. */
      var hasStoredTone = (typeof stored.globalTone === 'string')
        || !!(stored.charTones && typeof stored.charTones === 'object');
      if (hasStoredTone) {
        out.charTones = { gpt: 'follow', claude: 'follow', gemini: 'follow', leader: 'follow' };
        if (typeof stored.globalTone === 'string' && isValidToneKey(stored.globalTone)) { out.globalTone = stored.globalTone; }
      }
      if (stored.charTones && typeof stored.charTones === 'object') {
        ['gpt', 'claude', 'gemini', 'leader'].forEach(function (k) {
          var v = stored.charTones[k];
          if (v === 'follow' || isValidToneKey(v)) { out.charTones[k] = v; }
        });
      }
      /* v1.5.0 공통 배경지식: 저장된 값이 없으면 OFF(false)/빈 텍스트로 동작해요.
       * 본문은 자르지 않고 원문 그대로 복원해요. */
      if (stored.sharedBriefEnabled === true) { out.sharedBriefEnabled = true; }
      if (typeof stored.sharedBriefText === 'string') { out.sharedBriefText = stored.sharedBriefText; }
      /* v1.5.1 팀장 지휘 모드: 저장된 boolean이 있으면 그대로 따르고, 없으면 기본 ON(true). */
      if (typeof stored.leaderDelegateEnabled === 'boolean') { out.leaderDelegateEnabled = stored.leaderDelegateEnabled; }
      /* v1.6.2 스마트 멘션 라우터: 저장된 boolean이 있으면 따르고, 없으면 기본 ON(true). */
      if (typeof stored.smartRouterEnabled === 'boolean') { out.smartRouterEnabled = stored.smartRouterEnabled; }
      /* v1.6.5 글자 크기: 저장된 값이 small/normal/large 중 하나면 복원, 아니면 기본 보통. */
      if (typeof stored.msgFontSize === 'string') { out.msgFontSize = normalizeMsgFontSize(stored.msgFontSize); }
    }
    return out;
  }

  /* ───────────────────────── v1.4.0 말투 프리셋 ───────────────────────── */
  function tonePresetByKey(key) {
    var list = CONFIG.tonePresets || [];
    for (var i = 0; i < list.length; i++) {
      if (list[i].key === key) { return list[i]; }
    }
    return null;
  }

  function isValidToneKey(key) {
    return !!tonePresetByKey(key);
  }

  /* v1.6.3 말투 기본값: 전체는 defaultGlobalTone(casual), 캐릭터별은 defaultCharTones
   * (gpt·claude·gemini = casual, leader = polite), 없으면 defaultCharTone(follow). */
  function defaultToneForKey(charId) {
    var map = CONFIG.defaultCharTones;
    if (map && typeof map[charId] === 'string' && (map[charId] === 'follow' || isValidToneKey(map[charId]))) {
      return map[charId];
    }
    var d = CONFIG.defaultCharTone || 'follow';
    return (d === 'follow' || isValidToneKey(d)) ? d : 'follow';
  }

  function getGlobalTone() {
    var g = state.settings && state.settings.globalTone;
    return (typeof g === 'string' && isValidToneKey(g)) ? g : (CONFIG.defaultGlobalTone || 'casual');
  }

  function getCharTone(charId) {
    var t = (state.settings && state.settings.charTones) ? state.settings.charTones[charId] : 'follow';
    if (t && t !== 'follow' && isValidToneKey(t)) { return t; }
    return 'follow';
  }

  /* 그 캐릭터의 실제 말투 키 = charTones[id] !== 'follow' ? charTones[id] : globalTone */
  function getToneForCharacter(charId) {
    var own = getCharTone(charId);
    return own !== 'follow' ? own : getGlobalTone();
  }

  /* ───────────────────────── v1.6.5 🔤 글자 크기 3단계 ─────────────────────────
   * ⚙️ 설정 > 글자 크기: 작게(13.5px) / 보통(15px, 기본) / 크게(16.5px).
   * <html data-msg-size="...">와 CSS 변수 --msg-font-size를 바로 바꿔 채팅 말풍선에 즉시 반영해요.
   * 선택하면 미리보기로 즉시 적용되고, 저장을 눌러야 localStorage에 남아요(취소하면 저장값으로 복구). */
  function msgFontSizeList() {
    var list = CONFIG.msgFontSizes;
    return (Array.isArray(list) && list.length) ? list : [
      { key: 'small', label: '작게', size: '13.5px' },
      { key: 'normal', label: '보통', size: '15px', isDefault: true },
      { key: 'large', label: '크게', size: '16.5px' }
    ];
  }
  function normalizeMsgFontSize(v) {
    var key = String(v == null ? '' : v).trim().toLowerCase();
    var list = msgFontSizeList();
    for (var i = 0; i < list.length; i++) {
      if (list[i].key === key) { return key; }
    }
    return 'normal';
  }
  function msgFontSizePx(key) {
    var k = normalizeMsgFontSize(key);
    var list = msgFontSizeList();
    for (var i = 0; i < list.length; i++) {
      if (list[i].key === k) { return list[i].size; }
    }
    return '15px';
  }
  function getMsgFontSize() {
    return normalizeMsgFontSize(state.settings && state.settings.msgFontSize);
  }
  function applyMsgFontSize(key) {
    var k = normalizeMsgFontSize(key);
    var root = document.documentElement;
    if (!root) { return; }
    if (root.setAttribute) { root.setAttribute('data-msg-size', k); }
    if (root.style && root.style.setProperty) { root.style.setProperty('--msg-font-size', msgFontSizePx(k)); }
  }

  /* ───────────────────────── v1.5.0 공통 배경지식 ─────────────────────────
   * 설정에서 ON이고 내용이 비어 있지 않을 때만 모든 AI(gpt·claude·gemini·팀장 요약·팀장 직접 대화)의
   * 시스템 프롬프트에 붙는 블록이에요. OFF이거나 빈 텍스트면 '' → 프롬프트에 아무것도 추가되지 않아요. */
  var SHARED_BRIEF_HEADER = '■ 공통 배경지식 (모든 AI가 공유하는 현재 프로젝트·상황 정보)';
  function getSharedBriefBlock() {
    var s = state.settings;
    if (!s || s.sharedBriefEnabled !== true) { return ''; }
    var brief = trimStr(s.sharedBriefText || '');
    if (!brief) { return ''; }
    return SHARED_BRIEF_HEADER + '\n' + brief;
  }

  function isSharedBriefActive() {
    return getSharedBriefBlock() !== '';
  }

  /* 캐릭터의 기본 프롬프트 + 선택된 말투 지시(최우선) + (켜져 있으면) 공통 배경지식.
   * 모든 AI 호출이 buildSystemPrompt를 거치므로 어느 경로든 일관되게 반영돼요. */
  function buildSystemPrompt(charId, baseOverride) {
    var ch = CONFIG.characters[charId];
    var base = baseOverride != null ? baseOverride : (ch ? ch.systemPrompt : '');
    var preset = tonePresetByKey(getToneForCharacter(charId));
    if (!preset) { preset = (CONFIG.tonePresets && CONFIG.tonePresets[0]) || { instruction: '' }; }
    var toneLine = '■ 말투 지시 (최우선): ' + preset.instruction +
      ' 위의 일반 안내보다 이 말투 지시를 우선해서 답변 전체를 이 말투로 써 주세요.' +
      ' 어떤 말투를 골라도 답변 맨 앞에 [이름] 같은 대괄호 이름 접두어는 붙이지 마세요.' +
      ' 말투 지시, 문장 수, 접두어 규칙 같은 메타 지시사항을 답변에 절대 언급하거나 복창하지 말고 바로 본론만 말하세요.';
    /* v1.6.5 📖 프롬프트 가독성 지시 1줄 — 모바일에서 읽기 편하게 문단을 짧게, 항목은 줄바꿈으로 구분.
     * 이 규칙도 답변에서 복창하지 말라고 함께 명시해요(v1.6.3 복창 금지 원칙 유지). */
    var readabilityLine = '■ 가독성 지시: 모바일 화면에서 읽기 편하게 한 문단은 2~3문장 이내로 짧게 끊고, 항목이 여러 개면 빈 줄이나 줄바꿈으로 구분해 쓰세요. 이 가독성 지시도 답변에 언급하거나 복창하지 말고 조용히 지키세요.';
    var prompt = base ? (base + '\n\n' + toneLine + '\n' + readabilityLine) : (toneLine + '\n' + readabilityLine);
    var briefBlock = getSharedBriefBlock();
    if (briefBlock) { prompt += '\n\n' + briefBlock; }
    return prompt;
  }

  function getReplyMode() {
    return (state.settings && state.settings.replyMode === 'parallel') ? 'parallel' : 'sequential';
  }

  /* 토론 방식: 'free'(자유 토론, 기본) | 'roles'(찬성/반대/중재 역할 배정) */
  function getDebateStyle() {
    return (state.settings && state.settings.debateStyle === 'roles') ? 'roles' : 'free';
  }

  function saveSettings() {
    try { localStorage.setItem(CONFIG.storage.settings, JSON.stringify(state.settings)); } catch (e) { /* ignore */ }
  }

  function loadUi() {
    /* v1.3.0: 방은 항상 원탁 회의실 하나로 고정 — 예전에 저장된 scene('office' 포함)은 무시해요. */
    var out = {
      scene: CONFIG.defaultScene || 'meeting', expanded: false,
      selected: { gpt: true, claude: true, gemini: true },
      leader: false, imageMode: false, tipDismissed: false,
      debateRounds: normalizeDebateRounds(CONFIG.defaultDebateRounds || 3)
    };
    var stored = null;
    try { stored = JSON.parse(localStorage.getItem(CONFIG.storage.ui) || 'null'); } catch (e) { stored = null; }
    if (stored && typeof stored === 'object') {
      out.expanded = !!stored.expanded;
      out.leader = !!stored.leader;
      out.tipDismissed = !!stored.tipDismissed;
      if (stored.selected && typeof stored.selected === 'object') {
        CONFIG.aiOrder.forEach(function (id) {
          out.selected[id] = stored.selected[id] !== false;
        });
      }
      /* v1.5.1 토론 라운드 수: 1/3/5/10/15 중 하나만 인정하고, 없거나 이상하면 기본 3회. */
      if (stored.debateRounds != null) { out.debateRounds = normalizeDebateRounds(stored.debateRounds); }
    }
    return out;
  }

  function saveUi() {
    try {
      localStorage.setItem(CONFIG.storage.ui, JSON.stringify({
        scene: CONFIG.defaultScene || 'meeting',
        expanded: !!state.ui.expanded,
        selected: state.ui.selected,
        leader: !!state.ui.leader,
        tipDismissed: !!state.ui.tipDismissed,
        debateRounds: normalizeDebateRounds(state.ui.debateRounds)
      }));
    } catch (e) { /* ignore */ }
  }

  /* v1.4.6: 저장 한도(CONFIG.maxMessages = 300)까지 메시지를 원문 그대로 복원해요.
   * 본문(.text)은 글자수로 자르지 않아요. 300건을 넘는 옛 대화만 가장 오래된 것부터 정리해요. */
  function loadMessages() {
    var arr = null;
    try { arr = JSON.parse(localStorage.getItem(CONFIG.storage.messages) || 'null'); } catch (e) { arr = null; }
    if (!Array.isArray(arr)) { return []; }
    var out = [];
    arr.forEach(function (m) {
      if (m && typeof m === 'object' && typeof m.id === 'string' && typeof m.role === 'string') {
        delete m.streaming;
        if (m.role === 'assistant' && typeof m.text === 'string') { m.text = stripNamePrefix(m.text); }
        out.push(m);
      }
    });
    if (out.length > CONFIG.maxMessages) { out = out.slice(-CONFIG.maxMessages); }
    return out;
  }

  /* v1.4.6: 저장 한도(300건) 안에서는 메시지 본문을 글자수로 자르지 않고 원문 그대로 저장해요.
   * 저장 용량(QuotaExceededError)이 실제로 부족할 때만 ① 가장 오래된 이미지부터 비우고
   * ② 그래도 부족하면 가장 오래된 메시지부터 약 10%씩 조금씩 덜어내며 저장하고,
   * 토스트로 안내해요. 정상 용량에서는 오래된 대화를 절대 버리지 않아요. */
  var lastQuotaToastAt = 0;
  function notifyQuota(message) {
    var now = Date.now();
    if (lastQuotaToastAt && (now - lastQuotaToastAt) < 30000) { return; }
    lastQuotaToastAt = now || 1;
    toast(message);
  }
  function saveMessages() {
    var list = state.messages.slice(-CONFIG.maxMessages);
    var trimmed = 0;
    var droppedImages = 0;
    var attempt;
    for (attempt = 0; attempt < 400; attempt++) {
      try {
        localStorage.setItem(CONFIG.storage.messages, JSON.stringify(list));
        if (trimmed > 0) {
          notifyQuota('저장 공간이 부족해 가장 오래된 대화 ' + trimmed + '건은 기기에 저장하지 못했어요. (화면에는 남아 있어요)');
        } else if (droppedImages > 0) {
          notifyQuota('저장 공간이 부족해 오래된 사진 첨부 ' + droppedImages + '개를 저장에서 비웠어요. (글은 그대로 남아 있어요)');
        }
        return true;
      } catch (e) {
        // 1) 용량 초과 → 가장 오래된 이미지부터 비워서 다시 시도
        var stripped = false;
        var i;
        for (i = 0; i < list.length; i++) {
          if (list[i] && list[i].image) {
            list[i] = Object.assign({}, list[i], { image: '', imageDropped: true });
            stripped = true;
            droppedImages++;
            break;
          }
        }
        if (stripped) { continue; }
        // 2) 이미지도 없이 용량이 부족하면 가장 오래된 메시지부터 조금씩(약 10%) 정리
        if (list.length <= 1) {
          notifyQuota('저장 공간이 부족해 대화를 기기에 저장하지 못했어요. 🗑️ 초기화로 오래된 대화를 지워 주세요.');
          return false;
        }
        var drop = Math.max(1, Math.min(15, Math.floor(list.length / 10)));
        list = list.slice(drop);
        trimmed += drop;
      }
    }
    notifyQuota('저장 공간이 부족해 대화를 기기에 저장하지 못했어요. 🗑️ 초기화로 오래된 대화를 지워 주세요.');
    return false;
  }

  function trimOldMessages() {
    if (state.messages.length <= CONFIG.maxMessages) { return; }
    var removed = state.messages.splice(0, state.messages.length - CONFIG.maxMessages);
    removed.forEach(function (m) {
      var el = $('msg-' + m.id);
      if (el && el.parentNode) { el.parentNode.removeChild(el); }
      delete state.streamRaf[m.id];
    });
  }

  function findMessage(id) {
    for (var i = 0; i < state.messages.length; i++) {
      if (state.messages[i].id === id) { return state.messages[i]; }
    }
    return null;
  }
  function removeMessage(id) {
    for (var i = 0; i < state.messages.length; i++) {
      if (state.messages[i].id === id) { state.messages.splice(i, 1); break; }
    }
    var el = $('msg-' + id);
    if (el && el.parentNode) { el.parentNode.removeChild(el); }
    saveMessages();
    if (state.messages.length === 0) { renderEmptyState(); }
  }

  function hasApiKey() { return !!(state.settings && state.settings.apiKey && state.settings.apiKey.trim()); }

  function getModelForSpeaker(speaker, kind) {
    if (kind === 'image') { return state.settings.models.image; }
    if (speaker === 'leader') { return state.settings.models.leader; }
    return state.settings.models[speaker] || CONFIG.defaultModels[speaker] || '';
  }

  function getModelLabel(modelId) {
    if (!modelId) { return ''; }
    if (CONFIG.modelLabels[modelId]) { return CONFIG.modelLabels[modelId]; }
    var parts = String(modelId).split('/');
    return parts[parts.length - 1];
  }

  /* ───────────────────────── markdown / text rendering ───────────────────────── */
  function linkifyEscaped(text) {
    return text.replace(/(https?:\/\/[^\s<]+)/g, function (m, url) {
      var trailing = '';
      var mm = url.match(/[),.;!?]+$/);
      if (mm) { trailing = mm[0]; url = url.slice(0, -trailing.length); }
      return '<a href="' + url + '" target="_blank" rel="noopener noreferrer">' + url + '</a>' + trailing;
    });
  }

  function inlineFmt(s) {
    var codes = [];
    var out = s.replace(/`([^`]+)`/g, function (m, c) {
      codes.push(c);
      return '\u0002C' + (codes.length - 1) + '\u0002';
    });
    out = out.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
    out = out.replace(/__([^_\n]+)__/g, '<strong>$1</strong>');
    out = linkifyEscaped(out);
    out = out.replace(/\u0002C(\d+)\u0002/g, function (m, idx) {
      return '<code>' + codes[Number(idx)] + '</code>';
    });
    return out;
  }

  function renderMarkdown(src) {
    var text = String(src == null ? '' : src).replace(/\r\n?/g, '\n');
    text = escapeHtml(text);
    var fences = [];
    text = text.replace(/```[^\n]*\n?([\s\S]*?)```/g, function (m, code) {
      fences.push(code.replace(/\n$/, ''));
      return '\u0001F' + (fences.length - 1) + '\u0001';
    });
    var lines = text.split('\n');
    var html = '';
    var inUl = false;
    var inOl = false;
    var para = [];

    function flushPara() {
      if (para.length) {
        html += '<p>' + para.map(inlineFmt).join('<br>') + '</p>';
        para = [];
      }
    }
    function closeLists() {
      if (inUl) { html += '</ul>'; inUl = false; }
      if (inOl) { html += '</ol>'; inOl = false; }
    }
    function closeOlOnly() { if (inOl) { html += '</ol>'; inOl = false; } }
    function closeUlOnly() { if (inUl) { html += '</ul>'; inUl = false; } }

    for (var i = 0; i < lines.length; i++) {
      var line = lines[i];
      var fenceMatch = line.match(/^\u0001F(\d+)\u0001$/);
      if (fenceMatch) {
        flushPara(); closeLists();
        html += '<pre><code>' + fences[Number(fenceMatch[1])] + '</code></pre>';
        continue;
      }
      if (/^\s*$/.test(line)) { flushPara(); closeLists(); continue; }
      var ulm = line.match(/^\s*[-*•]\s+(.*)$/);
      if (ulm) {
        flushPara(); closeOlOnly();
        if (!inUl) { html += '<ul>'; inUl = true; }
        html += '<li>' + inlineFmt(ulm[1]) + '</li>';
        continue;
      }
      var olm = line.match(/^\s*(\d+)[.)]\s+(.*)$/);
      if (olm) {
        flushPara(); closeUlOnly();
        if (!inOl) { html += '<ol>'; inOl = true; }
        html += '<li>' + inlineFmt(olm[2]) + '</li>';
        continue;
      }
      var hm = line.match(/^\s*#{1,6}\s+(.*)$/);
      if (hm) {
        flushPara(); closeLists();
        html += '<p><strong>' + inlineFmt(hm[1]) + '</strong></p>';
        continue;
      }
      if (inUl || inOl) { closeLists(); }
      para.push(line);
    }
    flushPara(); closeLists();
    return html;
  }

  function renderUserText(text) {
    var esc = escapeHtml(text || '').replace(/\n/g, '<br>');
    // escapeHtml 이후에는 < > 가 없으므로 URL만 링크로 바꿔요.
    return linkifyEscaped(esc);
  }

  function findFirstUrl(text) {
    var m = String(text || '').match(/https?:\/\/[^\s<>"']+/i);
    if (!m) { return ''; }
    return m[0].replace(/[),.;!?]+$/, '');
  }

  /* ───────────────────────── toast ───────────────────────── */
  var toastTimer = null;
  function toast(text) {
    var el = $('toast');
    if (!el) { return; }
    el.textContent = text;
    el.hidden = false;
    if (toastTimer) { clearTimeout(toastTimer); }
    toastTimer = setTimeout(function () { el.hidden = true; }, 2800);
  }

  /* ───────────────────────── room / scenes ───────────────────────── */
  function dismissTip() {
    if (state.ui.tipDismissed) { return; }
    state.ui.tipDismissed = true;
    saveUi();
    var tip = $('roomTip');
    if (tip) { tip.classList.add('hidden'); }
  }

  /* v1.3.0: 방 전환 없음 — 항상 원탁 회의실(meeting) 장면만 사용해요. */
  function setScene() {
    var key = 'meeting';
    if (!CONFIG.scenes[key]) { key = Object.keys(CONFIG.scenes)[0]; }
    state.ui.scene = 'meeting';
    saveUi();
    var scene = CONFIG.scenes[key];
    var img = $('roomImg');
    if (!img || !scene) { return; }
    img.src = scene.image;
    img.alt = 'Roundtable 원탁 회의실 — 미니어처 3D 사무실의 둥근 원탁에 파스텔 헤드셋을 쓴 민트 토끼 지피티, 코랄 곰 클로드, 라벤더 고양이 제미나이가 노트북을 펼쳐 앉아 있고, 오른쪽 독립 데스크에는 차콜 후드에 동그란 안경을 쓴 시바 팀장이 앉아 있어요.';
    buildRoomOverlays();
  }

  function buildRoomOverlays() {
    var overlay = $('roomOverlay');
    if (!overlay) { return; }
    var old = overlay.querySelectorAll('.dyn');
    Array.prototype.forEach.call(old, function (n) { if (n.parentNode) { n.parentNode.removeChild(n); } });

    var scene = CONFIG.scenes.meeting || CONFIG.scenes[Object.keys(CONFIG.scenes)[0]];
    /* v1.6.2: 원탁 3인(gpt·claude·gemini) + 오른쪽 독립 데스크 팀장(leader)까지 4명 모두
     * 장면 앵커의 말풍선·발광 파동 링을 써요. leader는 채팅 선택(aiOrder)에는 넣지 않고
     * 별도 칩(chipLeader)으로 다루지만, 무대 위 좌표(anchors.leader)는 있어야 해요. */
    var stageIds = CONFIG.aiOrder.slice();
    if (CONFIG.characters.leader && stageIds.indexOf('leader') === -1) { stageIds.push('leader'); }
    stageIds.forEach(function (id) {
      var ch = CONFIG.characters[id];
      var pos = scene.anchors[id];
      if (!pos) { return; }

      // 말하는 중 발광 파동 링 (Audio Halo) — 독립 오버레이 요소(pointer-events: none),
      // 말할 때만 보여요. v1.4.0부터 그림 터치로 AI를 고르는 기능은 없어요(칩 버튼으로만 선택).
      var halo = document.createElement('div');
      halo.className = 'char-halo dyn';
      halo.setAttribute('data-halo', id);
      halo.setAttribute('aria-hidden', 'true');
      halo.style.left = (pos.hit[0] + pos.hit[2] / 2) + '%';
      halo.style.top = (pos.hit[1] + pos.hit[3] / 2) + '%';
      halo.style.setProperty('--c', ch.accent);
      halo.innerHTML = '<span class="halo-ring"></span><span class="halo-ring ring-2"></span>';
      overlay.appendChild(halo);

      // ••• 말풍선
      var bub = document.createElement('div');
      bub.className = 'char-bubble dyn';
      bub.setAttribute('data-bubble', id);
      bub.setAttribute('aria-hidden', 'true');
      bub.style.left = pos.bubble[0] + '%';
      bub.style.top = pos.bubble[1] + '%';
      bub.style.color = ch.accent;
      bub.innerHTML = '<span class="bubble-dots"><i></i><i></i><i></i></span>';
      overlay.appendChild(bub);

      // 이름표 — 말하는 동안 통통 바운스 + 3줄 음파 바(Equalizer)가 켜져요
      if (scene.plates && pos.plate) {
        var plate = document.createElement('button');
        plate.type = 'button';
        plate.className = 'name-plate dyn';
        plate.setAttribute('data-char', id);
        plate.style.left = pos.plate[0] + '%';
        plate.style.top = pos.plate[1] + '%';
        plate.style.setProperty('--c', ch.accent);
        plate.innerHTML = '<span class="plate-check">✓</span>' +
          '<span class="eq-bars" aria-hidden="true"><span></span><span></span><span></span></span>' +
          escapeHtml(ch.roomName);
        overlay.appendChild(plate);
      }
    });
    updateRoomOverlayState();
  }

  /* ───────────────────────── v1.6.0 표정/포즈 실시간 전환 ─────────────────────────
   * 원탁 그림 3종(idle/thinking/talking)을 같은 좌표로 겹쳐 두고 #room[data-mood]로 크로스페이드해요.
   * - thinking: AI가 응답을 기다리는 중(••• / setThinking(..., true) 활성, 아직 스트리밍 글자 없음)
   * - talking : 실제 답변 글자가 스트리밍 중이거나, 답변이 막 끝난 직후 MOOD_HOLD_MS(2.5초) 동안
   * - idle    : 대기 상태. prefers-reduced-motion이 아니면 8~14초마다 2~3초씩 잠깐 thinking/talking으로
   *             바꿨다가 idle로 돌아오는 아이들 모션을 보여 줘요.
   * 키보드가 열려 원탁이 접혀 있어도 상태 전환은 그대로 동작하고, 닫히면 현재 표정이 바로 보여요. */
  var MOOD_VALUES = ['idle', 'thinking', 'talking'];
  var MOOD_CFG = CONFIG.moods || {};
  var MOOD_HOLD_MS = typeof MOOD_CFG.holdMs === 'number' ? MOOD_CFG.holdMs : 2500;
  var MOOD_IDLE_MIN_MS = typeof MOOD_CFG.idleMinMs === 'number' ? MOOD_CFG.idleMinMs : 8000;
  var MOOD_IDLE_MAX_MS = typeof MOOD_CFG.idleMaxMs === 'number' ? MOOD_CFG.idleMaxMs : 14000;
  var MOOD_IDLE_HOLD_MIN_MS = typeof MOOD_CFG.idleHoldMinMs === 'number' ? MOOD_CFG.idleHoldMinMs : 2000;
  var MOOD_IDLE_HOLD_MAX_MS = typeof MOOD_CFG.idleHoldMaxMs === 'number' ? MOOD_CFG.idleHoldMaxMs : 3000;

  var moodState = {
    current: 'idle',
    streaming: false,      /* 지금 스트리밍 글자가 들어오는 중 */
    holding: false,        /* 방금 답변이 끝나 talking을 잠시 유지하는 중 */
    idleFlash: '',         /* 아이들 모션으로 잠깐 보여 주는 표정 */
    holdTimer: null,
    idleTimer: null,
    idleReturnTimer: null
  };

  function prefersReducedMotion() {
    try {
      return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch (e) { return false; }
  }

  /* 백그라운드 탭·화면 꺼짐 상태에서는 아이들 모션 타이머를 돌리지 않아요. */
  function isDocumentVisibleNow() {
    if (typeof document.hidden === 'boolean') { return !document.hidden; }
    return document.visibilityState === 'visible';
  }

  function setRoomMood(mood) {
    var next = MOOD_VALUES.indexOf(mood) === -1 ? 'idle' : mood;
    moodState.current = next;
    var room = $('room');
    if (room) { room.setAttribute('data-mood', next); }
    var app = $('app');
    if (app) { app.setAttribute('data-mood', next); }
    return next;
  }

  /* 지금 상태에서 보여 줘야 할 기본 표정 (아이들 모션 제외). */
  function computeMood() {
    if (moodState.streaming) { return 'talking'; }
    if (Object.keys(state.thinking || {}).length > 0) { return 'thinking'; }
    if (moodState.holding) { return 'talking'; }
    return 'idle';
  }

  function refreshMood() {
    var base = computeMood();
    /* thinking/talking이 실제로 일어나면 잠깐의 아이들 모션은 방해되지 않게 정리해요. */
    if (base !== 'idle' && moodState.idleFlash) {
      moodState.idleFlash = '';
      if (moodState.idleReturnTimer) { clearTimeout(moodState.idleReturnTimer); moodState.idleReturnTimer = null; }
    }
    var shown = base;
    if (base === 'idle' && moodState.idleFlash) { shown = moodState.idleFlash; }
    setRoomMood(shown);
    return shown;
  }

  function clearMoodHold() {
    moodState.holding = false;
    if (moodState.holdTimer) { clearTimeout(moodState.holdTimer); moodState.holdTimer = null; }
  }

  /* 답변이 끝난 직후 MOOD_HOLD_MS 동안 talking(신남) 유지 → 지나면 idle 복귀 */
  function startMoodHold() {
    clearMoodHold();
    moodState.holding = true;
    moodState.holdTimer = setTimeout(function () {
      moodState.holdTimer = null;
      moodState.holding = false;
      refreshMood();
      scheduleIdleMotion();
    }, MOOD_HOLD_MS);
    refreshMood();
  }

  /* 스트리밍 글자가 실제로 도착한 순간 → talking */
  function noteStreamingDelta() {
    moodState.streaming = true;
    clearMoodHold();
    stopIdleMotion();
    refreshMood();
  }

  function stopIdleMotion() {
    if (moodState.idleTimer) { clearTimeout(moodState.idleTimer); moodState.idleTimer = null; }
    if (moodState.idleReturnTimer) { clearTimeout(moodState.idleReturnTimer); moodState.idleReturnTimer = null; }
    moodState.idleFlash = '';
  }

  /* 대기 중 아이들 모션: 8~14초마다 2~3초 동안 thinking 또는 talking으로 슬쩍 바꿨다가 idle 복귀.
   * prefers-reduced-motion: reduce이거나 화면이 보이지 않으면 아예 예약하지 않아요.
   * v1.6.5: idle 무한 루프 영상이 살아 움직이면 이 랜덤 정지 이미지 깜짝 전환은 끄고 영상 자체가 움직여요. */
  function scheduleIdleMotion() {
    stopIdleMotion();
    if (prefersReducedMotion()) { return; }
    if (!isDocumentVisibleNow()) { return; }
    if (computeMood() !== 'idle') { return; }
    if (isIdleVideoRunning()) { return; }
    var delay = MOOD_IDLE_MIN_MS + Math.random() * Math.max(0, MOOD_IDLE_MAX_MS - MOOD_IDLE_MIN_MS);
    moodState.idleTimer = setTimeout(function () {
      moodState.idleTimer = null;
      if (prefersReducedMotion() || !isDocumentVisibleNow()) { return; }
      if (isIdleVideoRunning()) { return; }
      if (computeMood() !== 'idle') { return; }
      moodState.idleFlash = Math.random() < 0.5 ? 'thinking' : 'talking';
      refreshMood();
      var hold = MOOD_IDLE_HOLD_MIN_MS + Math.random() * Math.max(0, MOOD_IDLE_HOLD_MAX_MS - MOOD_IDLE_HOLD_MIN_MS);
      moodState.idleReturnTimer = setTimeout(function () {
        moodState.idleReturnTimer = null;
        moodState.idleFlash = '';
        refreshMood();
        scheduleIdleMotion();
      }, hold);
    }, delay);
  }

  /* ───────────────────────── v1.6.6 🎬 진짜 움직이는 무한 루프 영상 (meeting-idle.mp4) ─────────────────────────
   * 대기(idle) 중에는 6초 무한 루프 H.264 영상(#roomIdleVideo)이 meeting.jpg 위에서 계속 재생돼요.
   * - thinking/talking 오버레이(#roomImgThinking/#roomImgTalking)는 영상보다 위(z-index 2 > 1)라
   *   AI가 고민/말하기 상태가 되면 기존 0.35s 크로스페이드가 영상 위에 부드럽게 겹쳐요.
   * - prefers-reduced-motion: reduce → 영상 display:none + pause() → 정지 meeting.jpg만 표시.
   * - 탭/앱이 백그라운드(visibilitychange) → pause() → 돌아오면 play().catch(()=>{}) 재개.
   * - v1.6.6: 자동재생 차단(NotAllowedError 등 play() 거부)은 영구 폴백하지 않아요!
   *   영상을 그대로 보이게 둔 채 첫 사용자 제스처(pointerdown/touchstart/click)에서 play()를 다시 시도해요.
   * - 실제 미디어 오류(error 이벤트: 디코드 실패·404 등)일 때만 조용히 영상 숨김 → 정지 meeting.jpg 폴백(에러 표시 금지).
   * - 영상이 실제로 재생 중이면 랜덤 정지 이미지 idle 깜짝 전환(scheduleIdleMotion)을 끄고,
   *   AI 응답 시 thinking/talking 전환은 그대로 동작해요. */
  var idleVideoState = { failed: false, playing: false, gestureRetryBound: false };
  var IDLE_VIDEO_GESTURE_EVENTS = ['pointerdown', 'touchstart', 'click'];

  function getIdleVideoEl() {
    return $('roomIdleVideo');
  }

  /* 영상이 실제로 재생 중인지 (재생 시작 전·실패·reduced-motion이면 false → 정지 이미지 아이들 모션 유지) */
  function isIdleVideoRunning() {
    var v = getIdleVideoEl();
    if (!v) { return false; }
    if (idleVideoState.failed) { return false; }
    if (prefersReducedMotion()) { return false; }
    return idleVideoState.playing === true;
  }

  function hideIdleVideoEl(v) {
    if (!v) { return; }
    idleVideoState.playing = false;
    if (v.style && v.style.setProperty) { v.style.setProperty('display', 'none'); }
    if (typeof v.pause === 'function') { try { v.pause(); } catch (e) { /* ignore */ } }
  }

  /* 영상 재생이 실제로 시작되면 → 대기 중 랜덤 정지 이미지 깜짝 전환 타이머를 꺼요. */
  function markIdleVideoPlaying() {
    idleVideoState.playing = true;
    if (computeMood() === 'idle') {
      stopIdleMotion();
      refreshMood();
    }
  }

  /* v1.6.6: play()가 자동재생 차단(NotAllowedError 등)으로 거부됐을 때 —
   * 영상을 숨기지 않고(그대로 보이게 두고) 첫 사용자 제스처에서 다시 play()를 시도해요.
   * 실제 미디어 오류는 'error' 이벤트 → failIdleVideo()에서만 폴백해요. */
  function bindIdleVideoGestureRetry() {
    if (idleVideoState.gestureRetryBound) { return; }
    idleVideoState.gestureRetryBound = true;
    var retry = function () {
      if (!idleVideoState.gestureRetryBound) { return; }
      idleVideoState.gestureRetryBound = false;
      IDLE_VIDEO_GESTURE_EVENTS.forEach(function (name) {
        if (typeof document.removeEventListener === 'function') {
          try { document.removeEventListener(name, retry); } catch (e) { /* ignore */ }
        }
      });
      if (idleVideoState.failed || prefersReducedMotion()) { return; }
      syncIdleVideo();
    };
    IDLE_VIDEO_GESTURE_EVENTS.forEach(function (name) {
      document.addEventListener(name, retry, { once: true, passive: true });
    });
  }

  /* 비디오 표시/숨김·재생을 현재 환경(prefers-reduced-motion·탭 표시·상태)에 맞춰요. */
  function syncIdleVideo() {
    var v = getIdleVideoEl();
    if (!v) { return; }
    if (idleVideoState.failed || prefersReducedMotion()) {
      hideIdleVideoEl(v);
      return;
    }
    if (v.style && v.style.removeProperty) { v.style.removeProperty('display'); }
    if (!isDocumentVisibleNow()) {
      /* 탭/앱 백그라운드 → 일시정지로 배터리 절약 */
      idleVideoState.playing = false;
      if (typeof v.pause === 'function') { try { v.pause(); } catch (e) { /* ignore */ } }
      return;
    }
    if (typeof v.play === 'function') {
      try {
        var p = v.play();
        if (p && typeof p.then === 'function') {
          p.then(function () { markIdleVideoPlaying(); }, function () {
            /* v1.6.6: 자동재생 차단(NotAllowedError 등)은 영구 숨김하지 않고,
             * 영상을 그대로 보이게 둔 채 첫 사용자 제스처에서 play()를 다시 시도해요. */
            idleVideoState.playing = false;
            bindIdleVideoGestureRetry();
          });
        } else {
          markIdleVideoPlaying();
        }
      } catch (e) {
        idleVideoState.playing = false;
        bindIdleVideoGestureRetry();
      }
    }
  }

  /* 실제 미디어 오류(디코드 실패·404 등 error 이벤트) → 조용히 meeting.jpg 정지 이미지로 폴백 (에러 표시 없음) */
  function failIdleVideo() {
    idleVideoState.failed = true;
    hideIdleVideoEl(getIdleVideoEl());
  }

  function setupIdleVideo() {
    var v = getIdleVideoEl();
    if (!v) { return; }
    /* v1.6.6: 일부 모바일/웹뷰는 HTML 속성만으로는 자동재생을 허용하지 않아 JS 속성·속성명을 함께 강제해요. */
    v.muted = true;
    v.defaultMuted = true;
    v.playsInline = true;
    v.loop = true;
    v.setAttribute('muted', '');
    v.setAttribute('playsinline', '');
    v.setAttribute('webkit-playsinline', '');
    v.addEventListener('error', failIdleVideo);
    v.addEventListener('playing', function () { markIdleVideoPlaying(); });
    syncIdleVideo();
  }

  /* 말하는 중 모션 상태 클래스('speaking')를 말풍선·이름표·발광 링에 한꺼번에 토글해요. */
  function applySpeakingState(id, on) {
    var speaking = !!on;
    var bub = document.querySelector('.char-bubble[data-bubble="' + id + '"]');
    if (bub) {
      bub.classList.toggle('show', speaking);
      bub.classList.toggle('speaking', speaking);
    }
    var plates = document.querySelectorAll('.name-plate[data-char="' + id + '"]');
    Array.prototype.forEach.call(plates, function (p) { p.classList.toggle('speaking', speaking); });
    var halos = document.querySelectorAll('.char-halo[data-halo="' + id + '"]');
    Array.prototype.forEach.call(halos, function (h) { h.classList.toggle('speaking', speaking); });
  }

  function updateRoomOverlayState() {
    CONFIG.aiOrder.forEach(function (id) {
      var ch = CONFIG.characters[id];
      var on = !!state.ui.selected[id];
      var plates = document.querySelectorAll('.name-plate[data-char="' + id + '"]');
      Array.prototype.forEach.call(plates, function (p) {
        p.classList.toggle('selected', on);
        p.setAttribute('aria-label', ch.name + (on ? ' 선택 해제' : ' 선택'));
      });
      applySpeakingState(id, !!state.thinking[id]);
    });
    /* v1.6.2: 팀장(leader)도 무대 위 발광 파동 링·말풍선 speaking 상태를 동기화해요. */
    if (CONFIG.characters.leader) { applySpeakingState('leader', !!state.thinking.leader); }
  }

  function setThinking(id, on) {
    if (on) {
      state.thinking[id] = true;
      /* 응답 대기 시작 → 아이들 모션을 멈추고 고민 중(thinking) 표정으로 */
      stopIdleMotion();
      refreshMood();
    } else {
      delete state.thinking[id];
      if (Object.keys(state.thinking || {}).length === 0) {
        /* 마지막으로 기다리던 AI가 끝났을 때 — 실제 답변이 있었으면 talking을 잠시 유지해요. */
        if (moodState.streaming) {
          moodState.streaming = false;
          startMoodHold();
        } else {
          clearMoodHold();
          refreshMood();
          scheduleIdleMotion();
        }
      } else {
        refreshMood();
      }
    }
    applySpeakingState(id, on);
  }

  /* ───────────────────────── chips ───────────────────────── */
  function buildAiChips() {
    var scroll = $('chipsScroll');
    var leaderChip = $('chipLeader');
    CONFIG.aiOrder.forEach(function (id) {
      var ch = CONFIG.characters[id];
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip chip-ai';
      b.id = 'chip-' + id;
      b.setAttribute('data-char', id);
      b.style.setProperty('--c', ch.accent);
      b.style.setProperty('--soft', ch.tint);
      b.innerHTML = '<span class="dot"></span><span class="label"></span><span class="check">✓</span>';
      scroll.insertBefore(b, leaderChip);
      b.addEventListener('click', function () { toggleCharacter(id); });
    });
  }

  function updateChips() {
    CONFIG.aiOrder.forEach(function (id) {
      var b = $('chip-' + id);
      if (!b) { return; }
      var ch = CONFIG.characters[id];
      var on = !!state.ui.selected[id];
      b.classList.toggle('selected', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      var label = b.querySelector('.label');
      if (label) { label.textContent = getModelLabel(state.settings.models[id]); }
      b.title = ch.name + ' · ' + state.settings.models[id];
    });

    var allOn = CONFIG.aiOrder.every(function (id) { return !!state.ui.selected[id]; });
    var chipAll = $('chipAll');
    chipAll.classList.toggle('selected', allOn);
    chipAll.setAttribute('aria-pressed', allOn ? 'true' : 'false');
    chipAll.title = allOn
      ? '지피티·클로드·제미나이 모두 선택됨 — 다시 누르면 전체 해제'
      : '지피티·클로드·제미나이 모두 부르기';

    var leader = $('chipLeader');
    leader.classList.toggle('selected', !!state.ui.leader);
    leader.setAttribute('aria-pressed', state.ui.leader ? 'true' : 'false');
    leader.title = '팀장 · ' + state.settings.models.leader;

    var imgChip = $('chipImage');
    imgChip.classList.toggle('selected', !!state.ui.imageMode);
    imgChip.setAttribute('aria-pressed', state.ui.imageMode ? 'true' : 'false');
    imgChip.title = '이미지 생성 · ' + state.settings.models.image;

    updateRoomOverlayState();
    updateModeUI();
  }

  /* v1.5.0 공통 배경지식 활성화 배지: ON + 내용이 비어 있지 않을 때만 상단에 표시해요. */
  function updateSharedBriefBadge() {
    var badge = $('briefBadge');
    if (!badge) { return; }
    badge.hidden = !isSharedBriefActive();
  }

  /* 설정 모달의 실시간 글자수 표시 (0자) — 자르지 않고 전체 길이를 그대로 세요. */
  function updateBriefCount() {
    var ta = $('settingsBriefText');
    var count = $('settingsBriefCount');
    if (!ta || !count) { return; }
    count.textContent = String(ta.value || '').length + '자';
  }

  function updateModeUI() {
    var composer = $('composer');
    var input = $('input');
    if (state.ui.imageMode) {
      composer.classList.add('image-mode');
      input.placeholder = '만들고 싶은 이미지를 설명하세요…';
    } else {
      composer.classList.remove('image-mode');
      input.placeholder = '메시지나 링크를 입력하세요…';
    }
    updateSharedBriefBadge();
  }

  function toggleCharacter(id) {
    if (!CONFIG.characters[id] || id === 'leader') { return; }
    state.ui.selected[id] = !state.ui.selected[id];
    saveUi();
    updateChips();
    dismissTip();
    var anyOn = CONFIG.aiOrder.some(function (k) { return !!state.ui.selected[k]; });
    if (!anyOn) { toast('선택된 AI가 없어요. 필요하면 칩을 다시 눌러 켜 주세요.'); }
  }

  /* '전체'는 기존대로 3명(gpt·claude·gemini)만 토글하고 팀장 토글은 건드리지 않아요.
   * 팀장은 사용자가 칩을 따로 눌러 ON/OFF 해요. */
  function toggleAllCharacters() {
    var allOn = CONFIG.aiOrder.every(function (id) { return !!state.ui.selected[id]; });
    var next = !allOn;
    CONFIG.aiOrder.forEach(function (id) { state.ui.selected[id] = next; });
    saveUi();
    updateChips();
    dismissTip();
    toast(next
      ? '✦ 전체 선택 — 지피티·클로드·제미나이를 모두 불러요.'
      : '전체 선택을 해제했어요. 부를 AI를 골라 주세요.');
  }

  function updateChipArrows() {
    var s = $('chipsScroll');
    if (!s) { return; }
    var max = s.scrollWidth - s.clientWidth;
    var prev = $('chipPrev');
    var next = $('chipNext');
    if (prev) { prev.disabled = s.scrollLeft <= 2; }
    if (next) { next.disabled = s.scrollLeft >= max - 2; }
  }

  function scrollChipsBy(delta) {
    var s = $('chipsScroll');
    if (!s) { return; }
    if (typeof s.scrollBy === 'function') {
      try { s.scrollBy({ left: delta, behavior: 'smooth' }); return; } catch (e) { /* fallback */ }
    }
    s.scrollLeft += delta;
  }

  function setupChipScrolling() {
    var scroller = $('chipsScroll');
    var row = $('chipsRow');
    var stopEvents = ['touchstart', 'touchmove', 'touchend', 'wheel', 'pointerdown', 'pointermove'];
    stopEvents.forEach(function (evt) {
      scroller.addEventListener(evt, function (e) { e.stopPropagation(); }, { passive: true });
    });
    ['touchstart', 'touchmove', 'touchend', 'wheel'].forEach(function (evt) {
      row.addEventListener(evt, function (e) { e.stopPropagation(); }, { passive: true });
    });
    $('chipPrev').addEventListener('click', function () { scrollChipsBy(-190); });
    $('chipNext').addEventListener('click', function () { scrollChipsBy(190); });
    scroller.addEventListener('scroll', updateChipArrows, { passive: true });
    window.addEventListener('resize', function () { setTimeout(updateChipArrows, 120); });
    setTimeout(updateChipArrows, 60);

    $('chipAll').addEventListener('click', function () { toggleAllCharacters(); });
    $('chipLeader').addEventListener('click', function () {
      state.ui.leader = !state.ui.leader;
      saveUi(); updateChips(); dismissTip();
      toast(state.ui.leader ? '🎩 팀장이 켜졌어요. 답변이 끝나면 한 줄로 정리해 줘요.' : '🎩 팀장을 껐어요.');
    });
    $('chipImage').addEventListener('click', function () {
      state.ui.imageMode = !state.ui.imageMode;
      updateChips(); dismissTip();
      toast(state.ui.imageMode ? '🎨 이미지 모드 — 보내면 ' + getModelLabel(state.settings.models.image) + '로 그려요.' : '🎨 이미지 모드를 껐어요.');
    });
    /* v1.5.1: 토론 버튼(#btnDebate)은 입력창 바로 위 debate-row로 이동하고 setupComposer에서 연결해요.
     * 예전 다중 라운드 버튼은 없어지고, 라운드 선택(1/3/5/10/15회) + ⚔️ 토론 하나로 통합됐어요. */
  }

  /* ───────────────────────── drawer ───────────────────────── */
  function setExpanded(on, skipSave) {
    state.ui.expanded = !!on;
    if (!skipSave) { saveUi(); }
    var app = $('app');
    if (app) { app.classList.toggle('drawer-expanded', !!on); }
    var btn = $('btnToggleDrawer');
    if (btn) {
      btn.textContent = on ? '▼ 아래로 내려 미니룸 보기' : '▲ 위로 올려 채팅창 크게 보기';
      btn.setAttribute('aria-expanded', on ? 'true' : 'false');
    }
    setTimeout(function () {
      if (state.autoScroll) { scrollChatToBottom(true); }
      updateChipArrows();
    }, 280);
  }

  function setupDrawer() {
    $('btnToggleDrawer').addEventListener('click', function (e) {
      e.stopPropagation();
      setExpanded(!state.ui.expanded);
    });
    var bar = $('drawerBar');
    var startY = null;
    bar.addEventListener('pointerdown', function (e) {
      if (e.target && e.target.closest && e.target.closest('button')) { return; }
      startY = e.clientY;
      bar.classList.add('dragging');
      try { bar.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    });
    bar.addEventListener('pointermove', function (e) {
      if (startY === null) { return; }
      // 실제 이동은 pointerup에서 판정
    });
    function endDrag(e) {
      if (startY === null) { return; }
      var dy = (e && typeof e.clientY === 'number' ? e.clientY : startY) - startY;
      startY = null;
      bar.classList.remove('dragging');
      if (dy < -22) { setExpanded(true); }
      else if (dy > 22) { setExpanded(false); }
    }
    bar.addEventListener('pointerup', endDrag);
    bar.addEventListener('pointercancel', endDrag);
    ['touchstart', 'touchmove', 'touchend'].forEach(function (t) {
      bar.addEventListener(t, function (e) { e.stopPropagation(); }, { passive: true });
    });
  }

  /* ───────────────────────── v1.6.0 모바일 키보드 감지 ─────────────────────────
   * 모바일 폭(<=768px)에서 #input에 포커스가 가거나 visualViewport 높이가 급감(키보드)하면
   * #app/body에 .keyboard-open을 붙여 css에서 원탁 그림을 부드럽게 접어요.
   * - blur 직후에는 KEYBOARD_BLUR_DELAY_MS(150ms)만큼 기다렸다가 제거해요. 그래야 전송·⚔️ 토론 버튼을
   *   누르는 순간 화면이 확 튀어 클릭 미스가 나지 않아요.
   * - visualViewport가 원래 높이로 돌아오고 blur 유예도 지나면 .keyboard-open을 제거해요.
   * - state.ui.expanded / .drawer-expanded 클래스는 건드리지 않아요. 키보드가 닫히면 원래 드로어 상태 그대로예요. */
  var KEYBOARD_BLUR_DELAY_MS = 150;
  var KEYBOARD_VV_RATIO = 0.78;   /* visualViewport.height < innerHeight * 0.78 이면 키보드 열림으로 판단 */
  var keyboardState = {
    open: false,
    inputFocused: false,
    blurTimer: null
  };

  function isMobileKeyboardLayout() {
    try {
      if (typeof window.matchMedia === 'function' && window.matchMedia('(max-width: 768px)').matches) { return true; }
    } catch (e) { /* ignore */ }
    if (typeof window.innerWidth === 'number' && window.innerWidth > 0 && window.innerWidth <= 768) { return true; }
    return false;
  }

  function visualViewportHeight() {
    var vv = window.visualViewport;
    if (!vv || typeof vv.height !== 'number' || !isFinite(vv.height) || vv.height <= 0) { return 0; }
    return vv.height;
  }

  function isVisualViewportShrunk() {
    var vh = visualViewportHeight();
    var inner = (typeof window.innerHeight === 'number' && window.innerHeight > 0) ? window.innerHeight : 0;
    if (!vh || !inner) { return false; }
    return vh < inner * KEYBOARD_VV_RATIO;
  }

  function shouldKeyboardOpenNow() {
    if (isVisualViewportShrunk()) { return true; }
    if (keyboardState.blurTimer) { return keyboardState.open; }  /* blur 유예(150ms) 동안은 유지 */
    return keyboardState.inputFocused && isMobileKeyboardLayout();
  }

  function applyKeyboardOpen(on) {
    var next = !!on;
    keyboardState.open = next;
    var app = $('app');
    if (app) { app.classList.toggle('keyboard-open', next); }
    if (document.body) { document.body.classList.toggle('keyboard-open', next); }
    try {
      var rootStyle = document.documentElement && document.documentElement.style;
      if (rootStyle) {
        if (next) {
          var vh = visualViewportHeight();
          if (vh > 0) { rootStyle.setProperty('--kb-vh', vh + 'px'); }
        } else if (typeof rootStyle.removeProperty === 'function') {
          rootStyle.removeProperty('--kb-vh');
        }
      }
    } catch (e) { /* ignore */ }
    if (next && state.autoScroll) { scrollChatToBottom(true); }
  }

  function syncKeyboardState() {
    applyKeyboardOpen(shouldKeyboardOpenNow());
    return keyboardState.open;
  }

  function setupKeyboardHandling() {
    var input = $('input');
    if (!input) { return; }
    input.addEventListener('focus', function () {
      if (keyboardState.blurTimer) { clearTimeout(keyboardState.blurTimer); keyboardState.blurTimer = null; }
      keyboardState.inputFocused = true;
      syncKeyboardState();
    });
    input.addEventListener('blur', function () {
      keyboardState.inputFocused = false;
      if (keyboardState.blurTimer) { clearTimeout(keyboardState.blurTimer); }
      /* 전송·⚔️ 토론 버튼을 누르는 사이 화면이 튀지 않게 150ms 기다렸다가 닫아요. */
      keyboardState.blurTimer = setTimeout(function () {
        keyboardState.blurTimer = null;
        syncKeyboardState();
      }, KEYBOARD_BLUR_DELAY_MS);
    });
    function onViewportChange() { syncKeyboardState(); }
    if (window.visualViewport && typeof window.visualViewport.addEventListener === 'function') {
      window.visualViewport.addEventListener('resize', onViewportChange);
      window.visualViewport.addEventListener('scroll', onViewportChange);
    }
    window.addEventListener('resize', onViewportChange);
    window.addEventListener('orientationchange', function () { setTimeout(onViewportChange, 120); });
  }

  /* ───────────────────────── chat rendering ───────────────────────── */
  function speakerInfo(msg) {
    if (msg.role === 'user') {
      return { name: CONFIG.user.name, avatar: CONFIG.user.avatar, cls: 'user' };
    }
    var ch = CONFIG.characters[msg.speaker] || CONFIG.characters.gpt;
    return { name: ch.displayName, avatar: ch.avatar, cls: ch.id };
  }

  function buildLinkCard(url) {
    var a = document.createElement('a');
    a.className = 'link-card';
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';

    var fav = document.createElement('img');
    fav.alt = '';
    fav.loading = 'lazy';
    var dom = document.createElement('div');
    dom.className = 'link-domain';
    var full = document.createElement('div');
    full.className = 'link-url';
    try {
      var u = new URL(url);
      var host = u.hostname.replace(/^www\./, '');
      dom.textContent = host;
      full.textContent = (u.pathname && u.pathname !== '/') ? u.pathname : url;
      fav.src = 'https://www.google.com/s2/favicons?domain=' + encodeURIComponent(u.hostname) + '&sz=64';
      fav.addEventListener('error', function () { fav.style.display = 'none'; });
    } catch (e) {
      dom.textContent = url;
      full.textContent = url;
    }
    var meta = document.createElement('div');
    meta.className = 'link-meta';
    meta.appendChild(dom);
    meta.appendChild(full);
    a.appendChild(fav);
    a.appendChild(meta);
    return a;
  }

  function buildMessageEl(msg) {
    if (msg.kind === 'system' || msg.role === 'system') {
      var sys = document.createElement('div');
      sys.className = 'msg-system';
      sys.id = 'msg-' + msg.id;
      sys.textContent = msg.text || '';
      return sys;
    }
    /* v1.6.4: 팀장 힌트(dispatch) 말풍선은 '📌 참고 관점' 블록을 빼고 도입 한 줄만 보여줘요.
     * 도입 한 줄조차 비어 있으면 빈 말풍선을 띄우지 않고 건너뛰어요(null). */
    if (msg.kind === 'dispatch' && !getDispatchDisplayText(msg.text)) { return null; }

    var info = speakerInfo(msg);
    var isError = msg.kind === 'error';
    var row = document.createElement('div');
    row.className = 'msg ' + msg.role + ' ' + info.cls + (isError ? ' error' : '') + (msg.streaming ? ' streaming' : '');
    row.id = 'msg-' + msg.id;
    row.setAttribute('data-speaker', msg.speaker || 'user');

    var avatar = document.createElement('img');
    avatar.className = 'msg-avatar';
    avatar.src = info.avatar;
    avatar.alt = info.name;
    avatar.draggable = false;

    var main = document.createElement('div');
    main.className = 'msg-main';

    var head = document.createElement('div');
    head.className = 'msg-head';
    var nameEl = document.createElement('span');
    nameEl.className = 'msg-name';
    nameEl.textContent = info.name;
    head.appendChild(nameEl);

    if (msg.role === 'user') {
      var hostChip = document.createElement('span');
      hostChip.className = 'model-chip';
      hostChip.textContent = CONFIG.user.role;
      head.appendChild(hostChip);
    } else if (!isError || msg.modelId) {
      var modelId = msg.modelId || getModelForSpeaker(msg.speaker, msg.kind);
      var mChip = document.createElement('span');
      mChip.className = 'model-chip';
      mChip.textContent = getModelLabel(modelId);
      mChip.title = modelId;
      head.appendChild(mChip);
      if (msg.kind === 'debate' || msg.kind === 'summary' || msg.kind === 'image' || msg.kind === 'dispatch') {
        var kChip = document.createElement('span');
        kChip.className = 'model-chip kind-chip';
        kChip.textContent = msg.kind === 'debate'
          ? (msg.debateRole ? '토론 · ' + msg.debateRole : '토론')
          : (msg.kind === 'summary' ? '총괄' : (msg.kind === 'dispatch' ? '힌트' : '이미지'));
        head.appendChild(kChip);
      }
    }

    var bubble = document.createElement('div');
    bubble.className = 'msg-bubble';

    if (msg.image) {
      var chatImg = document.createElement('img');
      chatImg.className = 'chat-img';
      chatImg.src = msg.image;
      chatImg.alt = msg.imageAlt || (msg.role === 'user' ? '첨부한 이미지' : '생성된 이미지');
      chatImg.loading = 'lazy';
      chatImg.draggable = false;
      bubble.appendChild(chatImg);
    }

    var textWrap = document.createElement('div');
    textWrap.className = 'msg-text';
    if (msg.role === 'user') {
      textWrap.innerHTML = renderUserText(msg.text || '');
    } else if (msg.kind === 'dispatch') {
      textWrap.innerHTML = renderMarkdown(getDispatchDisplayText(msg.text));
    } else {
      textWrap.innerHTML = renderMarkdown(msg.text || '');
    }
    bubble.appendChild(textWrap);

    if (msg.role === 'user' && msg.text) {
      var url = findFirstUrl(msg.text);
      if (url) { bubble.appendChild(buildLinkCard(url)); }
    }

    if (isError && msg.role === 'assistant') {
      if (msg.action === 'settings' || msg.action === 'model') {
        var sb = document.createElement('button');
        sb.type = 'button';
        sb.className = 'bubble-action';
        sb.setAttribute('data-open-settings', '1');
        sb.textContent = msg.action === 'model' ? '⚙️ 모델 설정 열기' : '⚙️ 설정 열기';
        bubble.appendChild(sb);
      } else if (msg.action === 'credits') {
        var ca = document.createElement('a');
        ca.className = 'bubble-action';
        ca.href = CONFIG.openRouter.creditsPage;
        ca.target = '_blank';
        ca.rel = 'noopener noreferrer';
        ca.textContent = '크레딧 충전 ↗';
        bubble.appendChild(ca);
      }
    }

    main.appendChild(head);
    main.appendChild(bubble);

    if (msg.role === 'assistant' && !isError && !msg.streaming && msg.text) {
      var foot = document.createElement('div');
      foot.className = 'msg-foot';
      var copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'msg-tool-btn';
      copyBtn.textContent = '복사';
      copyBtn.setAttribute('data-copy-msg', msg.id);
      foot.appendChild(copyBtn);
      main.appendChild(foot);
    }

    row.appendChild(avatar);
    row.appendChild(main);
    return row;
  }

  function appendMessageEl(msg) {
    var el = buildMessageEl(msg);
    if (!el) { return null; }
    var list = $('chatList');
    var empty = $('emptyState');
    if (empty && empty.parentNode) { empty.parentNode.removeChild(empty); }
    list.appendChild(el);
    return el;
  }

  function refreshMessageEl(msg) {
    var old = $('msg-' + msg.id);
    if (!old || !old.parentNode) { return; }
    var fresh = buildMessageEl(msg);
    if (!fresh) { old.parentNode.removeChild(old); return; }
    old.parentNode.replaceChild(fresh, old);
  }

  function isNearBottom() {
    var list = $('chatList');
    return (list.scrollHeight - list.scrollTop - list.clientHeight) < 90;
  }
  function scrollChatToBottom(force) {
    var list = $('chatList');
    if (force || state.autoScroll) { list.scrollTop = list.scrollHeight; }
  }

  function renderAllMessages() {
    var list = $('chatList');
    list.innerHTML = '';
    if (!state.messages.length) { renderEmptyState(); return; }
    var frag = document.createDocumentFragment();
    state.messages.forEach(function (m) {
      var el = buildMessageEl(m);
      if (el) { frag.appendChild(el); }
    });
    list.appendChild(frag);
    list.scrollTop = list.scrollHeight;
    state.autoScroll = true;
  }

  function renderEmptyState() {
    var list = $('chatList');
    var existing = $('emptyState');
    if (existing && existing.parentNode) { existing.parentNode.removeChild(existing); }
    if (state.messages.length > 0) { return; }

    var wrap = document.createElement('div');
    wrap.className = 'empty-state';
    wrap.id = 'emptyState';

    var card = document.createElement('div');
    card.className = 'welcome-card';
    card.innerHTML = '<h2>👋 어서 와요, ' + escapeHtml(CONFIG.user.name) + '님!</h2>' +
      '<p>아래 칩으로 부를 AI를 고르고 질문을 보내면 <b>지피티 · 클로드 · 제미나이</b>가 원탁에서 순서대로 이어서 답해요. ' +
      '<b>⚔️ 토론</b>을 누르면 고른 AI들이 한 주제로 서로 다른 시각을 보태며 토론하고(기본은 자유 토론), 입력창 옆의 라운드 선택(1/3/5/10/15회)만큼 자동으로 이어져요. 입력창에 주제를 쓰고 ⚔️ 토론을 누르면 바로 그 주제로 토론을 시작해요. ' +
      '<b>🎩 팀장</b>을 켜면 마지막에 한 줄로 정리해 줘요. (⚙️ 설정 → 응답 방식에서 순차·동시, 토론 방식에서 자유 토론·찬반 역할을 바꿀 수 있어요.)</p>';
    wrap.appendChild(card);

    if (!hasApiKey()) {
      var banner = document.createElement('div');
      banner.className = 'key-banner';
      var btxt = document.createElement('div');
      btxt.style.flex = '1';
      btxt.innerHTML = '<b>아직 OpenRouter API 키가 없어요.</b><br>openrouter.ai에서 키를 만들고 크레딧을 충전한 뒤 설정에 넣어 주세요. (1회 $5부터)';
      var bbtn = document.createElement('button');
      bbtn.type = 'button';
      bbtn.className = 'primary-btn';
      bbtn.textContent = '⚙️ 키 넣기';
      bbtn.addEventListener('click', function () { openSettings(); });
      banner.appendChild(btxt);
      banner.appendChild(bbtn);
      wrap.appendChild(banner);
    }

    var sugTitle = document.createElement('div');
    sugTitle.className = 'suggest-title';
    sugTitle.textContent = '이렇게 물어보면 좋아요';
    wrap.appendChild(sugTitle);

    var sugWrap = document.createElement('div');
    sugWrap.className = 'suggestion-list';
    CONFIG.suggestions.forEach(function (s) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'suggestion-btn';
      b.textContent = s;
      b.addEventListener('click', function () {
        var input = $('input');
        input.value = s;
        autoGrowInput();
        updateLinkHint();
        input.focus();
      });
      sugWrap.appendChild(b);
    });
    wrap.appendChild(sugWrap);
    list.appendChild(wrap);
  }

  function addStreamingMessage(msg) {
    msg.streaming = true;
    state.messages.push(msg);
    trimOldMessages();
    appendMessageEl(msg);
    if (state.autoScroll) { scrollChatToBottom(true); }
  }

  function pushMessage(msg) {
    state.messages.push(msg);
    trimOldMessages();
    saveMessages();
    appendMessageEl(msg);
    if (state.autoScroll) { scrollChatToBottom(true); }
    return msg;
  }

  function stopStreamUpdate(msg) {
    if (state.streamRaf[msg.id]) {
      if (typeof cancelAnimationFrame === 'function') {
        try { cancelAnimationFrame(state.streamRaf[msg.id]); } catch (e) { /* ignore */ }
      }
      delete state.streamRaf[msg.id];
    }
    delete msg.streaming;
  }

  function scheduleStreamUpdate(msg) {
    if (state.streamRaf[msg.id]) { return; }
    state.streamRaf[msg.id] = requestAnimationFrame(function () {
      delete state.streamRaf[msg.id];
      if (!msg.streaming) { return; }
      var row = $('msg-' + msg.id);
      if (!row) { return; }
      var textWrap = row.querySelector('.msg-text');
      if (textWrap) { textWrap.innerHTML = renderMarkdown(msg.text || ''); }
      row.classList.add('streaming');
      if (state.autoScroll) {
        var list = $('chatList');
        list.scrollTop = list.scrollHeight;
      }
    });
  }

  function finishStreamingMessage(msg) {
    stopStreamUpdate(msg);
    saveMessages();
    refreshMessageEl(msg);
    if (state.autoScroll) { scrollChatToBottom(true); }
  }

  /* ───────────────────────── composer ───────────────────────── */
  function autoGrowInput() {
    var input = $('input');
    input.style.height = 'auto';
    var h = Math.min(input.scrollHeight, 110);
    input.style.height = Math.max(h, 40) + 'px';
  }

  function updateLinkHint() {
    var input = $('input');
    var hint = $('linkHint');
    if (!hint) { return; }
    if (findFirstUrl(input.value)) { hint.hidden = false; } else { hint.hidden = true; }
  }

  function showAttachment() {
    var row = $('attachRow');
    var thumb = $('attachThumb');
    if (state.attachment) {
      thumb.src = state.attachment;
      row.hidden = false;
    } else {
      row.hidden = true;
      thumb.removeAttribute('src');
    }
  }

  function clearAttachment() {
    state.attachment = null;
    showAttachment();
  }

  function resetComposer() {
    var input = $('input');
    input.value = '';
    autoGrowInput();
    updateLinkHint();
    clearAttachment();
  }

  function compressDataUrl(dataUrl, maxSide, quality) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () {
        try {
          var w = img.naturalWidth || img.width;
          var h = img.naturalHeight || img.height;
          var scale = Math.min(1, maxSide / Math.max(w, h));
          var cw = Math.max(1, Math.round(w * scale));
          var ch = Math.max(1, Math.round(h * scale));
          var canvas = document.createElement('canvas');
          canvas.width = cw;
          canvas.height = ch;
          var ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, cw, ch);
          ctx.drawImage(img, 0, 0, cw, ch);
          resolve(canvas.toDataURL('image/jpeg', quality || 0.82));
        } catch (err) {
          reject(err);
        }
      };
      img.onerror = function () { reject(new Error('이미지를 읽을 수 없어요.')); };
      img.src = dataUrl;
    });
  }

  function handleFile(file) {
    if (!file) { return; }
    if (!/^image\//.test(file.type || '')) { toast('이미지 파일만 첨부할 수 있어요.'); return; }
    if (file.size > 20 * 1024 * 1024) { toast('20MB 이하 이미지를 골라 주세요.'); return; }
    var reader = new FileReader();
    reader.onload = function () {
      var result = String(reader.result || '');
      compressDataUrl(result, 800, 0.82).then(function (jpeg) {
        state.attachment = jpeg;
        showAttachment();
        toast('사진을 800px JPEG로 압축했어요.');
      }).catch(function () {
        state.attachment = result;
        showAttachment();
        toast('사진을 첨부했어요.');
      });
    };
    reader.onerror = function () { toast('사진을 읽지 못했어요. 다시 시도해 주세요.'); };
    reader.readAsDataURL(file);
  }

  /* ───────────────────────── 🎤 음성 입력 (Web Speech API · 무료) ─────────────────────────
   * window.SpeechRecognition || window.webkitSpeechRecognition 지원 환경에서만 동작해요.
   * 지원하지 않는 WebView/브라우저에서는 안내 토스트만 보여 주고 조용히 끝내요. */
  var voiceState = { listening: false, recognition: null, baseText: '', needSpace: false };

  function getSpeechRecognitionCtor() {
    if (typeof window === 'undefined') { return null; }
    return window.SpeechRecognition || window.webkitSpeechRecognition || null;
  }

  function setVoiceUI(on) {
    var btn = $('btnVoiceInput');
    if (!btn) { return; }
    btn.classList.toggle('is-listening', !!on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    btn.title = on ? '음성 입력 중지 (한국어)' : '음성 입력 (한국어)';
  }

  function finishVoiceInput() {
    voiceState.listening = false;
    voiceState.recognition = null;
    setVoiceUI(false);
  }

  function stopVoiceInput() {
    var rec = voiceState.recognition;
    var wasListening = voiceState.listening;
    finishVoiceInput();
    if (rec && typeof rec.stop === 'function') {
      try { rec.stop(); } catch (e) { /* ignore */ }
    }
    return wasListening;
  }

  function extractVoiceTranscript(evt) {
    var text = '';
    var results = (evt && evt.results) ? evt.results : [];
    for (var i = 0; i < results.length; i++) {
      var res = results[i];
      if (!res) { continue; }
      var alt = res[0] || res;
      if (alt && typeof alt.transcript === 'string') { text += alt.transcript; }
    }
    return trimStr(text);
  }

  function notifyInputChanged(input) {
    try {
      if (typeof Event === 'function') {
        input.dispatchEvent(new Event('input', { bubbles: true }));
      } else {
        input.dispatchEvent({ type: 'input' });
      }
    } catch (e) {
      try { input.dispatchEvent({ type: 'input' }); } catch (e2) { /* ignore */ }
    }
  }

  function toggleVoiceInput() {
    if (voiceState.listening) {
      stopVoiceInput();
      return;
    }
    var Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      toast('이 환경에서는 음성인식을 지원하지 않아요. 키보드 마이크 버튼을 이용해 주세요.');
      return;
    }
    var rec;
    try {
      rec = new Ctor();
    } catch (e) {
      toast('이 환경에서는 음성인식을 지원하지 않아요. 키보드 마이크 버튼을 이용해 주세요.');
      return;
    }
    rec.lang = 'ko-KR';
    rec.interimResults = true;
    rec.continuous = false;

    voiceState.recognition = rec;
    voiceState.listening = true;
    var inputEl = $('input');
    voiceState.baseText = inputEl ? (inputEl.value || '') : '';
    voiceState.needSpace = !!voiceState.baseText && !/\s$/.test(voiceState.baseText);
    setVoiceUI(true);

    rec.onresult = function (evt) {
      if (voiceState.recognition !== rec) { return; }
      var transcript = extractVoiceTranscript(evt);
      if (!transcript) { return; }
      var input = $('input');
      if (!input) { return; }
      input.value = voiceState.baseText + (voiceState.needSpace ? ' ' : '') + transcript;
      notifyInputChanged(input);
    };
    rec.onerror = function (evt) {
      var isCurrent = voiceState.recognition === rec;
      var err = (evt && evt.error) || '';
      if (isCurrent) { finishVoiceInput(); }
      if (!isCurrent || err === 'aborted') { return; }
      if (err === 'not-allowed' || err === 'service-not-allowed') {
        toast('마이크 권한이 허용되지 않았어요. 키보드 마이크를 이용해 주세요.');
      } else if (err === 'no-speech') {
        toast('목소리가 들리지 않았어요. 다시 눌러 말씀해 주세요.');
      } else {
        toast('음성인식 중 문제가 생겼어요. 다시 눌러 말씀해 주세요.');
      }
    };
    rec.onend = function () {
      if (voiceState.recognition === rec) { finishVoiceInput(); }
    };

    try {
      rec.start();
    } catch (e) {
      finishVoiceInput();
      toast('음성인식을 시작하지 못했어요. 다시 눌러 말씀해 주세요.');
      return;
    }
    toast('말씀해 주세요… (다시 누르면 중지)');
  }

  function setupComposer() {
    var input = $('input');
    var form = $('composer');
    input.addEventListener('input', function () {
      autoGrowInput();
      updateLinkHint();
    });
    input.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter') { return; }
      if (e.isComposing || e.keyCode === 229) { return; }
      var wantSend = (e.ctrlKey || e.metaKey) || (!e.shiftKey && !isCoarsePointer());
      if (wantSend) {
        e.preventDefault();
        handleSend();
      }
    });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      handleSend();
    });
    $('btnAttach').addEventListener('click', function () { $('fileInput').click(); });
    var voiceBtn = $('btnVoiceInput');
    if (voiceBtn) { voiceBtn.addEventListener('click', function () { toggleVoiceInput(); }); }
    /* v1.5.1 ⚔️ 토론 컨트롤: 라운드 선택(1/3/5/10/15회, 기본 3회) + ⚔️ 토론 / ⏹ 중지 버튼 */
    var roundsSel = $('debateRoundsSelect');
    if (roundsSel) {
      setDebateRounds(state.ui.debateRounds, true);
      roundsSel.addEventListener('change', function () { setDebateRounds(roundsSel.value); });
    }
    var debateBtn = $('btnDebate');
    if (debateBtn) { debateBtn.addEventListener('click', function () { runDebate(); }); }
    $('fileInput').addEventListener('change', function (e) {
      var f = e.target.files && e.target.files[0];
      handleFile(f);
      e.target.value = '';
    });
    $('btnRemoveAttach').addEventListener('click', function () { clearAttachment(); });
    autoGrowInput();
  }

  /* ───────────────────────── OpenRouter API ───────────────────────── */
  function buildHeaders(apiKey) {
    return {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer ' + apiKey,
      'HTTP-Referer': CONFIG.openRouter.referer,
      'X-Title': CONFIG.openRouter.title
    };
  }

  function parseApiError(status, bodyText) {
    var detail = '';
    try {
      var j = JSON.parse(bodyText);
      if (j && j.error) {
        if (typeof j.error === 'string') { detail = j.error; }
        else if (j.error.message) { detail = j.error.message; }
      }
    } catch (e) { detail = ''; }
    if (!detail && bodyText) { detail = String(bodyText).slice(0, 160); }
    if (detail.length > 180) { detail = detail.slice(0, 180) + '…'; }
    var suffix = detail ? ' (' + detail + ')' : '';
    if (status === 401) { return new AppError('auth', 'API 키가 올바르지 않거나 만료됐어요. ⚙️ 설정에서 OpenRouter 키를 다시 확인해 주세요.', 'settings'); }
    if (status === 402) { return new AppError('credits', 'OpenRouter 크레딧이 부족해요. openrouter.ai → Credits에서 충전한 뒤 다시 시도해 주세요. (1회 $5부터)' + suffix, 'credits'); }
    if (status === 403) { return new AppError('forbidden', '이 모델에 접근할 권한이 없어요. ⚙️ 설정에서 모델 ID를 확인해 주세요.' + suffix, 'model'); }
    if (status === 404) { return new AppError('model', '선택한 모델을 찾을 수 없어요. ⚙️ 설정에서 모델 ID를 확인해 주세요.' + suffix, 'model'); }
    if (status === 429) { return new AppError('rate', '요청이 너무 많아요. 잠시 후 다시 시도해 주세요.' + suffix, ''); }
    if (status >= 500) { return new AppError('server', 'OpenRouter 서버에 일시적인 문제가 있어요. 잠시 후 다시 시도해 주세요.' + suffix, ''); }
    return new AppError('api', '요청을 처리하지 못했어요 (HTTP ' + status + ')' + (detail ? ': ' + detail : ''), '');
  }

  /* 응답 본문이 비었을 때 원인을 알 수 있는 오류로 바꿔 줘요. */
  function finalizeCompletion(content, finishReason) {
    var text = String(content == null ? '' : content);
    var reason = String(finishReason || '');
    if (trimStr(text)) { return text; }
    if (reason === 'length') {
      throw new AppError('length', '토큰 한도 도달로 응답이 비었어요. 다시 시도하거나 ⚙️ 설정에서 다른 모델을 골라 주세요.', 'model');
    }
    if (reason === 'content_filter') {
      throw new AppError('filter', '안전 정책(content_filter) 때문에 모델이 응답을 비웠어요. 표현을 조금 바꿔 다시 보내 주세요.', '');
    }
    if (reason === 'error') {
      throw new AppError('api', '모델이 오류로 응답을 끝내지 못했어요 (finish_reason: error). 다시 시도해 주세요.', '');
    }
    throw new AppError('empty', '응답이 비어 있어요' + (reason ? ' (finish_reason: ' + reason + ')' : ' (finish_reason 없음)') + '. 다시 한 번 시도해 주세요.', '');
  }

  function choiceErrorMessage(choice, json) {
    var ce = choice && choice.error;
    if (ce) {
      if (typeof ce === 'string') { return ce; }
      if (ce.message) { return String(ce.message); }
      if (ce.code) { return String(ce.code); }
    }
    var je = json && json.error;
    if (je) {
      if (typeof je === 'string') { return je; }
      if (je.message) { return String(je.message); }
    }
    return 'finish_reason=error';
  }

  function streamChat(opts) {
    var apiKey = trimStr(state.settings.apiKey);
    var body = {
      model: opts.model,
      messages: opts.messages,
      max_tokens: opts.maxTokens || CONFIG.maxTokens,
      temperature: 0.75,
      /* v1.6.3: DeepSeek V4 Flash 등 추론 모델이 추론 토큰으로 content 한도를 잠식해
       * 빈 응답이 되는 일을 막기 위해 추론 출력을 응답에서 제외해요(팀장 포함 모든 채팅·토론·총괄 요청). */
      reasoning: { exclude: true },
      stream: true
    };
    var controller = new AbortController();
    var timeoutId = setTimeout(function () { try { controller.abort(); } catch (e) { /* ignore */ } }, 180000);
    return fetch(CONFIG.openRouter.chatUrl, {
      method: 'POST',
      headers: buildHeaders(apiKey),
      body: JSON.stringify(body),
      signal: controller.signal
    }).then(function (res) {
      if (!res.ok) {
        return res.text().catch(function () { return ''; }).then(function (errText) {
          throw parseApiError(res.status, errText);
        });
      }
      var contentType = String(res.headers.get('content-type') || '').toLowerCase();
      if (contentType.indexOf('text/event-stream') === -1) {
        // 스트리밍이 아닌 JSON 응답으로 온 경우
        return res.json().then(function (data) {
          if (data && data.error && !(data.choices && data.choices.length)) {
            throw new AppError('api', (data.error.message || 'OpenRouter 오류가 발생했어요.'), '');
          }
          var ch = data && data.choices && data.choices[0];
          if (ch && ch.error) {
            throw new AppError('api', '모델 오류: ' + choiceErrorMessage(ch, data), '');
          }
          var finishReason = ch && ch.finish_reason ? String(ch.finish_reason) : '';
          if (finishReason === 'error') {
            throw new AppError('api', '모델이 응답을 끝내지 못했어요 (finish_reason: error). 다시 시도해 주세요.', '');
          }
          var content = ch && ch.message ? ch.message.content : '';
          if (Array.isArray(content)) {
            content = content.map(function (p) { return (p && typeof p.text === 'string') ? p.text : ''; }).join('');
          }
          content = finalizeCompletion(content, finishReason);
          noteStreamingDelta();
          if (opts.onDelta) { opts.onDelta(content, content); }
          return content;
        });
      }
      var reader = res.body.getReader();
      var decoder = new TextDecoder('utf-8');
      var buffer = '';
      var full = '';
      var finishReason = '';
      function handleLine(rawLine) {
        var line = String(rawLine || '').trim();
        if (!line || line.charAt(0) === ':') { return; }
        if (line.indexOf('data:') !== 0) { return; }
        var payload = line.slice(5).trim();
        if (!payload || payload === '[DONE]') { return; }
        var json;
        try { json = JSON.parse(payload); } catch (e) { return; }
        if (json.error) {
          var jem = typeof json.error === 'string' ? json.error : (json.error.message || json.error.code || 'OpenRouter 스트림 오류가 발생했어요.');
          throw new AppError('api', 'OpenRouter 오류: ' + jem, '');
        }
        var choice = json.choices && json.choices[0];
        if (!choice) { return; }
        if (choice.error) {
          throw new AppError('api', '모델 오류: ' + choiceErrorMessage(choice, json), '');
        }
        if (choice.finish_reason) {
          finishReason = String(choice.finish_reason);
          if (finishReason === 'error') {
            throw new AppError('api', '모델이 응답을 끝내지 못했어요 (finish_reason: error). 다시 시도해 주세요.', '');
          }
        }
        var delta = choice.delta || choice.message || {};
        var piece = '';
        if (typeof delta.content === 'string') {
          piece = delta.content;
        } else if (Array.isArray(delta.content)) {
          for (var j = 0; j < delta.content.length; j++) {
            var p = delta.content[j];
            if (p && p.type === 'text' && typeof p.text === 'string') { piece += p.text; }
          }
        }
        if (piece) {
          full += piece;
          noteStreamingDelta();
          if (opts.onDelta) { opts.onDelta(piece, full); }
        }
      }
      function pump() {
        return reader.read().then(function (chunk) {
          if (chunk.done) {
            if (buffer) {
              var rest = buffer.split('\n');
              buffer = '';
              for (var r = 0; r < rest.length; r++) { handleLine(rest[r]); }
            }
            return finalizeCompletion(full, finishReason);
          }
          buffer += decoder.decode(chunk.value, { stream: true });
          var lines = buffer.split('\n');
          buffer = lines.pop();
          for (var i = 0; i < lines.length; i++) { handleLine(lines[i]); }
          return pump();
        });
      }
      return pump();
    }).catch(function (err) {
      if (err instanceof AppError) { throw err; }
      if (err && err.name === 'AbortError') {
        throw new AppError('timeout', '응답이 너무 오래 걸려서 요청을 멈췄어요. 잠시 후 다시 시도해 주세요.', '');
      }
      throw new AppError('network', '네트워크에 연결할 수 없어요. 인터넷 연결을 확인한 뒤 다시 시도해 주세요.', '');
    }).then(function (result) {
      clearTimeout(timeoutId);
      return result;
    }, function (err) {
      clearTimeout(timeoutId);
      throw err;
    });
  }

  function toParts(text, imageDataUrl) {
    return [
      { type: 'text', text: text || '첨부한 이미지를 봐 주세요.' },
      { type: 'image_url', image_url: { url: imageDataUrl } }
    ];
  }

  function pushApiMessage(arr, role, content) {
    if (arr.length > 1) {
      var last = arr[arr.length - 1];
      if (last.role === role && typeof last.content === 'string' && typeof content === 'string') {
        last.content += '\n\n' + content;
        return;
      }
    }
    arr.push({ role: role, content: content });
  }

  function buildContextMessages(charId) {
    var ch = CONFIG.characters[charId];
    var arr = [{ role: 'system', content: buildSystemPrompt(charId) }];
    /* v1.4.1: 팀장 총괄(kind: 'summary')도 최근 16개 대화 맥락에 포함해
     * 3명 AI가 팀장의 정리를 보고 누가 한 말인지 헷갈리지 않게 이어 말해요. */
    var hist = state.messages.filter(function (m) {
      return m.role !== 'system' && m.kind !== 'system' && m.kind !== 'error' && !m.streaming;
    });
    var recent = hist.slice(-16);
    var modelId = state.settings.models[charId] || '';
    var canSeeImages = CONFIG.textOnlyModels.indexOf(modelId) === -1;
    // 가장 최근 이미지부터 최대 2장까지만 API로 보내요. (메시지 순서는 오래된 → 최신)
    var imgAllowed = {};
    var imgBudget = 2;
    for (var b = recent.length - 1; b >= 0; b--) {
      if (recent[b].image && imgBudget > 0 && canSeeImages) { imgAllowed[b] = true; imgBudget--; }
    }
    for (var i = 0; i < recent.length; i++) {
      var m = recent[i];
      var withImg = !!imgAllowed[i];
      if (m.role === 'user') {
        var imgNote = '';
        if (m.image && !withImg) {
          imgNote = canSeeImages ? ' (이미지 첨부)' : ' (사진 첨부됨 — 이 모델은 사진을 볼 수 없어요)';
        }
        var utext = '[' + CONFIG.user.name + '] ' + (m.text || '') + imgNote;
        if (withImg) { pushApiMessage(arr, 'user', toParts(utext, m.image)); }
        else { pushApiMessage(arr, 'user', utext); }
      } else if (m.kind === 'summary' || m.speaker === 'leader') {
        /* 팀장 발언은 항상 user 역할 + [팀장] 라벨로 넣어요. */
        pushApiMessage(arr, 'user', '[팀장] ' + (m.text || ''));
      } else {
        var otherName = (CONFIG.characters[m.speaker] && CONFIG.characters[m.speaker].name) || 'AI';
        if (m.role === 'assistant' && m.speaker === charId) {
          pushApiMessage(arr, 'assistant', m.text || '');
        } else {
          var otext = '[' + otherName + '] ' + (m.text || '') + (m.image ? ' (이미지)' : '');
          pushApiMessage(arr, 'user', otext);
        }
      }
    }
    return arr;
  }

  function extractImageUrl(msg) {
    if (!msg) { return ''; }
    if (Array.isArray(msg.images)) {
      for (var i = 0; i < msg.images.length; i++) {
        var im = msg.images[i];
        if (!im) { continue; }
        if (typeof im === 'string') { return im; }
        if (im.image_url && typeof im.image_url === 'object' && im.image_url.url) { return im.image_url.url; }
        if (im.image_url && typeof im.image_url === 'string') { return im.image_url; }
        if (im.url) { return im.url; }
      }
    }
    if (Array.isArray(msg.content)) {
      for (var j = 0; j < msg.content.length; j++) {
        var p = msg.content[j];
        if (p && p.type === 'image_url' && p.image_url && p.image_url.url) { return p.image_url.url; }
      }
    }
    if (typeof msg.content === 'string' && msg.content.indexOf('data:image') === 0) { return msg.content; }
    return '';
  }

  /* ───────────────────────── pipelines ───────────────────────── */
  function updateBusyUI() {
    var send = $('btnSend');
    var ad = state.autoDebate;
    if (send) { send.disabled = !!state.busy; }
    var app = $('app');
    if (app) { app.classList.toggle('busy', !!state.busy); }
    setAutoDebateUI();
  }

  function shuffle(arr) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  async function handleSend() {
    // 사용자가 직접 새 메시지를 보내면 진행 중인 토론 시리즈는 자동 정지
    if (state.autoDebate.active) { stopAutoDebate('manual'); }
    if (voiceState.listening) { stopVoiceInput(); }
    if (state.busy) { toast('아직 답변을 받고 있어요. 잠시만 기다려 주세요.'); return; }
    var input = $('input');
    var text = trimStr(input.value);
    var hasAttach = !!state.attachment;
    if (!text && !hasAttach) { input.focus(); return; }
    if (!hasApiKey()) {
      toast('먼저 OpenRouter API 키를 넣어 주세요.');
      openSettings();
      return;
    }

    if (state.ui.imageMode) {
      if (!text) { toast('만들고 싶은 이미지를 설명해 주세요.'); input.focus(); return; }
      var prompt = text;
      var attachForImage = hasAttach ? state.attachment : '';
      var requestMsg = {
        id: uid(), role: 'user', speaker: 'user', kind: 'image-request',
        text: '🎨 이미지 생성: ' + prompt,
        image: attachForImage || '',
        imageAlt: attachForImage ? '참고 이미지' : '',
        ts: Date.now()
      };
      resetComposer();
      dismissTip();
      state.autoScroll = true;
      pushMessage(requestMsg);
      scrollChatToBottom(true);
      await runImagePipeline(prompt, attachForImage);
      return;
    }

    var selected = CONFIG.aiOrder.filter(function (id) { return !!state.ui.selected[id]; });
    /* v1.4.3 멘션 라우팅: 이름이 호출되면 그 AI만 이번 턴에 답변해요.
     * 호출된 AI의 토글이 꺼져 있어도 토글 상태는 바꾸지 않고 1회만 응답해요.
     * 아무도 부르지 않았으면 기존처럼 켜져 있는 AI 전원이 답변해요.
     * v1.4.4: '팀장'도 멘션 대상이에요. 팀장을 직접 부르면(mentioned에 leader 포함)
     * 다른 AI는 부른 경우에만 답하고, 팀장은 자동 총괄이 아닌 직접 대화로 답해요.
     * v1.6.2: 하이브리드 라우터 — 1단계 규칙으로 확실히 정해지면 0원으로 바로,
     * 애매한 문장만 초경량 LLM 라우터에 한 번 더 물어봐요(실패·타임아웃 시 규칙 결과로 조용히 폴백). */
    state.busy = true;
    updateBusyUI();
    var routed;
    try {
      routed = await resolveRoutingWithHybrid(text, selected);
    } finally {
      state.busy = false;
      updateBusyUI();
    }
    var mentioned = routed.mentioned;
    var leaderDirect = mentioned.indexOf('leader') !== -1;
    var targets;
    if (mentioned.length > 0) {
      targets = mentioned.filter(function (id) { return id !== 'leader'; });
    } else {
      if (selected.length === 0) {
        toast('부를 AI를 한 명 이상 선택해 주세요. (전체 버튼을 눌러도 돼요)');
        return;
      }
      targets = selected;
    }

    var userMsg = {
      id: uid(), role: 'user', speaker: 'user', kind: 'chat',
      text: text,
      image: hasAttach ? state.attachment : '',
      imageAlt: hasAttach ? '첨부한 이미지' : '',
      ts: Date.now()
    };
    resetComposer();
    dismissTip();
    state.autoScroll = true;
    pushMessage(userMsg);
    scrollChatToBottom(true);
    if (mentioned.length > 0) { toast(mentionToastText(mentioned)); }
    if (leaderDirect) {
      await runLeaderMentionPipeline(targets, userMsg);
    } else {
      await runChatPipeline(targets, userMsg, mentioned);
    }
  }

  /* v1.5.1 👑 팀장 지휘 모드 발동 조건:
   * - 설정이 ON(기본 true)
   * - 멘션이 없는 일반 채팅(mentioned.length === 0) — "제미니야"·"팀장아" 같은 멘션 호출은 건너뛰고 기존 라우팅으로 직행
   * - 이번 턴 대상 AI가 2명 이상(targets.length >= 2) — 1명만 켜져 있으면 기존 1:1 답변
   * - 토론(1/3/5/10/15회 선택형)은 이 파이프라인을 타지 않음(별도 runDebate 경로)
   * - 팀장을 직접 부른 턴은 handleSend에서 runLeaderMentionPipeline으로 빠지므로 여기 오지 않음
   * v1.5.2: 가벼운 인사·초단문 잡담(isSmallTalkMessage)은 여기서 걸러 0원 fast-path로 바로 3명 답변만 해요. */
  function isLeaderDelegateTurn(selectedIds, userMsg, mentionedOverride) {
    if (!state.settings || state.settings.leaderDelegateEnabled !== true) { return false; }
    if (!selectedIds || selectedIds.length < 2) { return false; }
    var text = (userMsg && userMsg.text) || '';
    /* v1.6.2: 하이브리드 라우터가 정한 이번 턴 멘션 결과(라우터 LLM 결과 포함)를 우선 사용해요. */
    var mentioned = mentionedOverride || detectMentionedCharacters(text);
    if (mentioned.length > 0) { return false; }
    return true;
  }

  /* v1.5.2: 가벼운 인사·리액션·초단문 잡담 감지.
   * 공백·구두점·이모지를 걷어낸 실질 글자로 판단해요.
   * - 짧은 인사·리액션·감탄사 목록에 있으면 true
   * - ㅋㅋㅋ / ㅎㅎ / ㅇㅇ 같은 웃음·추임새만 있으면 true
   * - 실질 글자 4자 이하의 짧은 잡담이면 true (단, '봐줘·고쳐줘·추천' 같은 요청 단어가 있으면 false)
   * 이 경우 팀장 dispatch(LLM 호출)·자동 총괄을 건너뛰는 0원 fast-path로 3명이 바로 자연스럽게 답해요. */
  var SMALL_TALK_PHRASES = [
    '안녕', '안녕하세요', '안녕하십니까', '하이', '헬로', '헬로우', '반가워', '반가워요', '반갑습니다',
    '잘있었어', '잘있어', '잘지냈어', '잘지내', '뭐해', '뭐해요', '뭐하니', '뭐하고있어',
    'ㅋㅋ', 'ㅎㅎ', 'ㅇㅇ', '응', '응응', '네', '네네', '넵', '예', '고마워', '고마워요', '고맙습니다',
    '감사', '감사해요', '감사합니다', '굿', '굿굿', '잘자', '잘자요', '좋은아침', '좋은아침이에요',
    '안녕히주무세요', '좋은밤', '왔어', '왔어요', '수고', '수고했어', '수고해', '오케이', '오키', 'ㅇㅋ',
    '최고', '대박', '좋아', '좋아요', '멋져', '멋져요'
  ];

  function isSmallTalkMessage(text) {
    var raw = String(text == null ? '' : text);
    var compact = raw.replace(/[^가-힣ㄱ-ㅎㅏ-ㅣa-zA-Z0-9]/g, '').toLowerCase();
    if (!compact) {
      var trimmed = raw.trim();
      return trimmed.length > 0 && trimmed.length <= 4;
    }
    if (/^[ㅋㅎㅇ]+$/.test(compact)) { return true; }
    if (SMALL_TALK_PHRASES.indexOf(compact) !== -1) { return true; }
    /* 같은 인사말 반복("안녕안녕", "하이하이")도 잡담으로 봐요. */
    if (compact.length >= 2 && compact.length <= 8 && compact.length % 2 === 0) {
      var half = compact.slice(0, compact.length / 2);
      if (half === compact.slice(compact.length / 2) && SMALL_TALK_PHRASES.indexOf(half) !== -1) { return true; }
    }
    if (compact.length <= 4) {
      if (/줘|봐|고쳐|알려|추천|정리|만들|찾아|검색|분석|비교|도와|보여|설명|작성|수정/.test(compact)) { return false; }
      return true;
    }
    return false;
  }

  async function runChatPipeline(selectedIds, userMsg, mentionedOverride) {
    state.busy = true;
    updateBusyUI();
    var results = {};
    try {
      /* v1.5.1 👑 팀장 지휘 모드: 1단계 팀장 배정(dispatch) → 2단계 팀원 답변(■ 팀장 제안 관점) → 3단계 팀장 최종 보고(summary).
       * v1.5.2: 가벼운 인사·초단문 잡담(isSmallTalkMessage)이면 팀장 배정·자동 총괄을 모두 건너뛰고 3명이 바로 자연스럽게 답해요(0원 fast-path).
       * v1.5.2: 팀장이 {"skip": true}를 돌려주면 지시 말풍선 없이 팀원 답변만 진행하고 총괄도 생략해요.
       * 배정 실패(JSON 파싱 실패·네트워크 오류) 시에는 dispatch 없이 기존 일반 채팅 파이프라인으로 조용히 폴백해요. */
      var delegateTurn = isLeaderDelegateTurn(selectedIds, userMsg, mentionedOverride);
      var smallTalk = delegateTurn && isSmallTalkMessage(userMsg && userMsg.text);
      var dispatch = null;
      var dispatchSkipped = false;
      var leaderTasks = null;
      if (delegateTurn && !smallTalk) {
        dispatch = await runLeaderDispatch(userMsg, selectedIds);
        if (dispatch && dispatch.skip) { dispatchSkipped = true; }
        else if (dispatch && dispatch.tasks) { leaderTasks = dispatch.tasks; }
      }
      await runCharactersChat(selectedIds, results, leaderTasks);
      var okIds = selectedIds.filter(function (id) {
        return results[id] && results[id].ok && results[id].text;
      });
      /* v1.4.5: 자동 팀장 총괄은 이번 턴에 2명 이상 답변했을 때만 실행해요.
       * 1명만 답변한 턴(1명 멘션 호출, AI 토글이 1명만 ON)에는 불필요한 총괄을 붙이지 않아요.
       * v1.5.1: 지휘 모드가 실제로 발동한 턴(dispatch 성공)에는 팀장 토글이 OFF여도
       * okIds가 2명 이상이면 팀장 최종 보고를 실행해요(지휘 모드 설정을 따름).
       * v1.5.2: 가벼운 인사·잡담이거나 팀장이 {"skip": true}를 돌려준 턴에는 자동 총괄도 생략해요. */
      var shouldSummarize = false;
      if (smallTalk || dispatchSkipped) { shouldSummarize = false; }
      else if (leaderTasks) { shouldSummarize = okIds.length >= 2; }
      else if (state.ui.leader) { shouldSummarize = okIds.length >= 2; }
      if (shouldSummarize) {
        var answers = okIds.map(function (id) { return { speaker: id, text: results[id].text }; });
        await runLeaderSummary({ question: userMsg.text || '', answers: answers, kind: 'summary' });
      }
    } finally {
      state.busy = false;
      updateBusyUI();
    }
  }

  /* v1.4.4: 선택된 AI들을 순차(릴레이) 또는 병렬로 호출해요(팀장 총괄은 호출하지 않아요).
   * v1.5.1: leaderTasks가 있으면 각 AI의 이번 턴 프롬프트에 '■ 팀장 제안 관점 (참고용)'을 넣어요.
   * v1.5.2: 숙제처럼 시키지 않고 출발점으로만 참고하게 부드러운 문구로 바꿨어요. */
  async function runCharactersChat(selectedIds, results, leaderTasks) {
      if (getReplyMode() === 'parallel') {
        await Promise.all(selectedIds.map(function (id) {
          return runOneCharacterChat(id, results, leaderTasks ? leaderTasks[id] : '').then(function (res) {
            results[id] = res;
          }).catch(function (err) {
            var ae = toAppError(err);
            var emsg = { id: uid(), role: 'assistant', speaker: id, kind: 'error', text: ae.message, action: ae.action || '', ts: Date.now() };
            pushMessage(emsg);
            results[id] = { ok: false, error: ae };
          });
        }));
      } else {
        /* 순차(릴레이): 선택된 AI를 매번 랜덤 순서로 한 명씩 호출해요.
         * 각 AI 호출 직전에 runOneCharacterChat 안에서 buildContextMessages(id)를
         * 새로 만들기 때문에, 바로 앞에서 끝난 AI의 답변까지 컨텍스트에 들어가요.
         * 한 명이 오류를 내도 다음 순서의 AI는 계속 진행해요. */
        var order = shuffle(selectedIds.slice());
        for (var i = 0; i < order.length; i++) {
          var id = order[i];
          try {
            results[id] = await runOneCharacterChat(id, results, leaderTasks ? leaderTasks[id] : '');
          } catch (err) {
            var ae = toAppError(err);
            var emsg = { id: uid(), role: 'assistant', speaker: id, kind: 'error', text: ae.message, action: ae.action || '', ts: Date.now() };
            pushMessage(emsg);
            results[id] = { ok: false, error: ae };
          }
        }
      }
  }

  async function runOneCharacterChat(id, results, leaderTask) {
    var model = state.settings.models[id];
    var apiMessages = buildContextMessages(id);
    /* v1.5.2: 배정받은 관점은 '■ 팀장 제안 관점 (참고용)'으로 부드럽게 전달해요.
     * 숙제처럼 시키는 대로 나열하지 말고, 본인 생각과 개성대로 자연스럽게 대답하게 해요. */
    var taskLine = trimStr(leaderTask || '');
    if (taskLine) {
      pushApiMessage(apiMessages, 'user', '■ 팀장 제안 관점 (참고용): ' + taskLine +
        '\n- 이 관점은 출발점일 뿐이에요. 시키는 대로 나열하지 말고 본인 생각과 개성대로 자연스럽게 대답하세요.');
    }
    setThinking(id, true);
    var msg = null;

    function onDelta(piece, full) {
      if (!msg) {
        msg = { id: uid(), role: 'assistant', speaker: id, kind: 'chat', text: '', modelId: model, ts: Date.now() };
        addStreamingMessage(msg);
      }
      msg.text = full;
      scheduleStreamUpdate(msg);
    }

    try {
      var fullText = await streamChat({
        model: model,
        messages: apiMessages,
        maxTokens: CONFIG.maxTokens,
        onDelta: onDelta
      });
      if (!msg) {
        var clean = stripNamePrefix(trimStr(fullText));
        if (clean) {
          msg = { id: uid(), role: 'assistant', speaker: id, kind: 'chat', text: clean, modelId: model, ts: Date.now() };
          pushMessage(msg);
        } else {
          pushMessage({ id: uid(), role: 'assistant', speaker: id, kind: 'error', text: '응답이 비어 있어요. 다시 한 번 시도해 주세요.', modelId: model, ts: Date.now() });
          return { ok: false, error: new AppError('empty', '빈 응답', '') };
        }
      } else {
        msg.text = stripNamePrefix(trimStr(fullText || msg.text));
        if (!trimStr(msg.text)) {
          removeMessage(msg.id);
          msg = null;
          throw new AppError('empty', '응답이 비어 있어요. 다시 한 번 시도해 주세요.', '');
        }
        finishStreamingMessage(msg);
      }
      return { ok: true, text: msg.text };
    } catch (err) {
      if (msg) {
        var hadText = stripNamePrefix(trimStr(msg.text));
        if (hadText) {
          msg.text = hadText;
          stopStreamUpdate(msg);
          saveMessages();
          refreshMessageEl(msg);
        } else {
          removeMessage(msg.id);
          msg = null;
        }
      }
      var ae = toAppError(err);
      pushMessage({
        id: uid(), role: 'assistant', speaker: id, kind: 'error',
        text: ae.message, action: ae.action || '', modelId: model, ts: Date.now()
      });
      return { ok: false, error: ae };
    } finally {
      setThinking(id, false);
    }
  }

  /* ───────────────────────── v1.4.4 팀장 직접 대화 ─────────────────────────
   * 사용자가 "팀장아", "팀장님 이거 봐", "@팀장"처럼 팀장을 직접 부른 경우에만 쓰는 모드예요.
   * 자동 총괄(3명 답변을 한 줄로 정리)과 달리, 최근 대화 맥락을 읽고 방의 팀장으로서
   * 자연스럽게 짧게 대화하듯 답해요. */
  var LEADER_DIRECT_SYSTEM_PROMPT = '당신은 Roundtable 원탁 회의실의 "팀장"이에요. 사용자의 이름은 산삼이에요. 지금은 다른 AI들의 답변을 모아 한 줄로 마무리하는 자동 시간이 아니라, 사용자가 "팀장"을 직접 이름으로 불러 대화하는 시간이에요. 최근 대화 맥락을 읽고, 방의 팀장답게 자연스럽고 짧게(2~4문장) 핵심 있게 한국어로 대화해요. 질문에는 바로 답하고, 필요하면 다음 행동 하나만 덧붙여요. [팀장] 같은 이름 접두어나 보고서식 접두어 없이 바로 본문부터 말해요.';

  function buildLeaderDirectMessages() {
    var arr = buildContextMessages('leader');
    if (arr.length && arr[0].role === 'system') {
      arr[0] = { role: 'system', content: buildSystemPrompt('leader', LEADER_DIRECT_SYSTEM_PROMPT) };
    }
    arr.push({
      role: 'user',
      content: '지금 사용자가 당신 "팀장"을 직접 불렀어요. 위 최근 대화 맥락을 이어받아, 방의 팀장으로서 자연스럽게 짧게 답해 주세요. 말투는 시스템의 말투 지시를 따르고, [팀장] 같은 이름 접두어 없이 본문부터 시작해요.'
    });
    return arr;
  }

  async function runLeaderDirectReply() {
    var model = state.settings.models.leader;
    var apiMessages = buildLeaderDirectMessages();
    var msg = null;
    setThinking('leader', true);
    try {
      var fullText = await streamChat({
        model: model,
        messages: apiMessages,
        maxTokens: CONFIG.leaderMaxTokens || 2400,
        onDelta: function (piece, full) {
          if (!msg) {
            msg = { id: uid(), role: 'assistant', speaker: 'leader', kind: 'chat', text: '', modelId: model, ts: Date.now() };
            addStreamingMessage(msg);
          }
          msg.text = full;
          scheduleStreamUpdate(msg);
        }
      });
      if (!msg) {
        var clean = stripNamePrefix(trimStr(fullText));
        msg = {
          id: uid(), role: 'assistant', speaker: 'leader', kind: 'chat',
          text: clean || '지금은 답변을 드리기 어려워요. 다시 한 번 말 걸어 주세요.',
          modelId: model, ts: Date.now()
        };
        pushMessage(msg);
      } else {
        msg.text = stripNamePrefix(trimStr(fullText || msg.text));
        if (!trimStr(msg.text)) {
          removeMessage(msg.id);
          msg = null;
          throw new AppError('empty', '답변을 드리지 못했어요. 다시 시도해 주세요.', '');
        }
        finishStreamingMessage(msg);
      }
      return msg.text;
    } catch (err) {
      if (msg) {
        var hadText = stripNamePrefix(trimStr(msg.text));
        if (hadText) {
          msg.text = hadText;
          stopStreamUpdate(msg);
          saveMessages();
          refreshMessageEl(msg);
        } else {
          removeMessage(msg.id);
          msg = null;
        }
      }
      var ae = toAppError(err);
      pushMessage({
        id: uid(), role: 'assistant', speaker: 'leader', kind: 'error',
        text: '팀장 답변 중 문제가 생겼어요. ' + ae.message, action: ae.action || '', modelId: model, ts: Date.now()
      });
      return '';
    } finally {
      setThinking('leader', false);
    }
  }

  /* 팀장을 직접 부른 턴의 파이프라인.
   * - 팀장만 불렀으면 targets는 [] → 다른 AI는 절대 호출하지 않고 팀장만 1회 직접 답변.
   * - "팀장이랑 제미니"처럼 함께 불렀으면 그 AI들만 먼저 답한 뒤 팀장이 직접 답변.
   * - 이 턴에서는 자동 총괄(runLeaderSummary)을 따로 돌리지 않아요(중복 답변 방지). */
  async function runLeaderMentionPipeline(targets, userMsg) {
    state.busy = true;
    updateBusyUI();
    var results = {};
    try {
      if (targets.length > 0) {
        await runCharactersChat(targets, results);
      }
      await runLeaderDirectReply();
    } finally {
      state.busy = false;
      updateBusyUI();
    }
  }

  /* v1.6.3 팀장 총괄(summary) 메시지 빌더 — 토론 라운드 진행률·단계 지시를 함께 주입해요.
   * 마지막 라운드(R === N)에는 짧은 한 줄 요약 대신 사용자가 요청한 최종 결과물을 완성본으로 정리해요. */
  function buildLeaderSummaryMessages(opts) {
    var lines = [];
    if (opts.question) { lines.push('사용자 질문: ' + opts.question); }
    (opts.answers || []).forEach(function (a) {
      var ch = CONFIG.characters[a.speaker];
      lines.push('[' + (ch ? ch.name : a.speaker) + '] ' + a.text);
    });
    /* v1.4.5: 팀장 총괄이 다른 AI를 깎아내리거나 자기 말만 따르라고 하지 않도록 객관 요약 원칙을 1줄 추가해요. */
    var objectiveRule = '답변을 객관적으로만 요약하고, 다른 AI를 무시하거나 \'팀장만 따르라\'고 하지 마세요.';
    var instruction;
    if (opts.kind === 'debate') {
      var pacingBlock = buildDebatePacingBlock(opts.roundInfo);
      if (isFinalDebateRound(opts.roundInfo)) {
        instruction = '지금은 토론 마무리 시간이에요. 이번이 마지막 라운드입니다. 짧은 한 줄 요약 대신, 사용자가 요청한 최종 결과물(예: 기획안 핵심 구성·범위·단계·위험/보완점)을 깔끔하게 정리해 완성본으로 마무리하세요. ' + objectiveRule + ' 시스템의 말투 지시에 적힌 말투로, [팀장] 같은 이름 접두어 없이 바로 완성본만 말해 주세요.';
      } else {
        instruction = '지금은 토론 마무리 시간이에요. 아래 토론 내용을 종합해서 최종 결론을 한 줄(1~2문장)로 정리해 주세요. ' + objectiveRule + ' 시스템의 말투 지시에 적힌 말투로, [팀장] 같은 이름 접두어 없이 바로 결론만 말해 주세요.';
      }
      if (pacingBlock) { instruction = pacingBlock + '\n' + instruction; }
    } else {
      instruction = '아래 AI들의 답변을 종합해서 사용자에게 줄 결론을 한 줄(1~2문장)로 정리해 주세요. 답변이 갈리면 어느 쪽이 어떤 상황에 맞는지도 짧게만 말해 주세요. ' + objectiveRule + ' 시스템의 말투 지시에 적힌 말투로, [팀장] 같은 이름 접두어 없이 바로 결론만 말해 주세요.';
    }
    return [
      { role: 'system', content: buildSystemPrompt('leader') },
      { role: 'user', content: instruction + '\n\n' + lines.join('\n\n') }
    ];
  }

  async function runLeaderSummary(opts) {
    var model = state.settings.models.leader;
    var apiMessages = buildLeaderSummaryMessages(opts);
    var msg = null;
    setThinking('leader', true);
    try {
      var fullText = await streamChat({
        model: model,
        messages: apiMessages,
        maxTokens: CONFIG.leaderMaxTokens || 2400,
        onDelta: function (piece, full) {
          if (!msg) {
            msg = { id: uid(), role: 'assistant', speaker: 'leader', kind: 'summary', text: '', modelId: model, ts: Date.now() };
            addStreamingMessage(msg);
          }
          msg.text = full;
          scheduleStreamUpdate(msg);
        }
      });
      if (!msg) {
        var clean = stripNamePrefix(trimStr(fullText));
        msg = {
          id: uid(), role: 'assistant', speaker: 'leader', kind: 'summary',
          text: clean || '결론을 정리하지 못했어요. 다시 시도해 주세요.',
          modelId: model, ts: Date.now()
        };
        pushMessage(msg);
      } else {
        msg.text = stripNamePrefix(trimStr(fullText || msg.text));
        if (!trimStr(msg.text)) {
          removeMessage(msg.id);
          msg = null;
          throw new AppError('empty', '결론을 정리하지 못했어요. 다시 시도해 주세요.', '');
        }
        finishStreamingMessage(msg);
      }
      return msg.text;
    } catch (err) {
      if (msg) {
        var hadText = stripNamePrefix(trimStr(msg.text));
        if (hadText) {
          msg.text = hadText;
          stopStreamUpdate(msg);
          saveMessages();
          refreshMessageEl(msg);
        } else {
          removeMessage(msg.id);
          msg = null;
        }
      }
      var ae = toAppError(err);
      pushMessage({
        id: uid(), role: 'assistant', speaker: 'leader', kind: 'error',
        text: '팀장 총괄 중 문제가 생겼어요. ' + ae.message, action: ae.action || '', modelId: model, ts: Date.now()
      });
      return '';
    } finally {
      setThinking('leader', false);
    }
  }

  /* ───────────────────────── v1.5.1 👑 팀장 지휘 모드 (dispatch) ─────────────────────────
   * 멘션 없는 일반 채팅에서 대상 AI가 2명 이상이고 지휘 모드가 ON이면,
   * 1) 팀장이 먼저 사용자 말씀에 대한 짧은 한 마디(brief)와 가벼운 관점 힌트(tasks)를 JSON으로 건네고,
   * 2) 채팅창에 '힌트' 말풍선(speaker: 'leader', kind: 'dispatch')을 남기고,
   * 3) 각 AI에게 '■ 팀장 제안 관점 (참고용)'을 넣어 참고만 하게 한 뒤,
   * 4) 답변이 2명 이상 모이면 팀장이 최종 보고(runLeaderSummary)를 해요.
   * v1.5.2: 가벼운 인사·잡담은 0원 fast-path(isSmallTalkMessage)로 건너뛰고, 팀장이 {"skip": true}를
   * 돌려주면 지시 말풍선·총괄 없이 팀원 답변만 진행해요.
   * v1.6.4: '📌 참고 관점' 블록은 내부 전달(각 AI 프롬프트·대화 맥락)에만 쓰고, 화면 말풍선에는
   * 팀장의 도입 한 줄(brief)만 보여줘요(비어 있으면 빈 말풍선 대신 스킵).
   * JSON 파싱 실패·네트워크 오류면 null을 돌려주고 기존 일반 채팅 파이프라인으로 안전 폴백해요. */
  var LEADER_DISPATCH_SYSTEM_PROMPT = '당신은 Roundtable 원탁 회의실의 "팀장"이에요. 사용자의 이름은 산삼이에요. 지금은 산삼님의 말씀에 팀원 AI들이 각자 자연스럽게 대답하도록, 짧은 분위기 한 마디와 가벼운 관점 힌트만 건네는 시간이에요. 팀원에게 숙제나 세부 지시(\'~를 2~3개 제시하고 ~를 정리하세요\')를 절대 내리지 마세요. 팀원들은 시키는 대로만 하지 않고 본인 생각과 개성대로 말해요. ' +
    /* v1.6.5: 자기 지칭(유체이탈) 방지 — 팀장이 스스로를 제3자처럼 "팀장 없는 틈에" 식으로 말하지 않게 해요. */
    '당신 자신이 바로 팀장입니다. 스스로를 제3자처럼 \'팀장 없는 틈에\' 식으로 말하지 마세요. ' +
    '답변은 다른 설명이나 인사 없이 JSON 객체 하나만 출력하세요. 형식: {"brief": "산삼님 말씀을 팀원들에게 짧게 전달하는 자연스러운 한 마디(1문장, 예: 이 주제는 각자 다른 각도에서 얘기해 보죠.)", "tasks": {"gpt": "20자 내외의 짧은 관점·키워드 힌트", "claude": "20자 내외의 짧은 관점·키워드 힌트", "gemini": "20자 내외의 짧은 관점·키워드 힌트"}}. brief는 자연스러운 짧은 한 마디(1문장)로, tasks의 각 값은 20자 내외의 짧은 관점/키워드 힌트만 쓰세요(예: "전체 구조와 우선순위", "놓치기 쉬운 위험·반론", "새 아이디어와 사용자 체감"). 가벼운 인사, 잡담, 짧은 감정 표현, 단순 확인처럼 역할을 나눌 필요가 없는 말이면 {"skip": true} 만 반환하세요. tasks에는 아래 "지시 대상 팀원"에 있는 AI의 id만 키로 넣으세요. [팀장] 같은 이름 접두어나 코드 펜스(```) 없이 JSON만 출력하세요.';

  function buildLeaderDispatchMessages(userMsg, targets) {
    var lines = [];
    var question = (userMsg && userMsg.text) || '';
    lines.push('■ 사용자(' + (CONFIG.user.name || '사용자') + ')의 말씀:\n' + (question || '(텍스트 없음)'));
    /* 최근 대화 맥락 — 현재 사용자 메시지 직전까지, 시스템/오류/빈 메시지는 제하고 최근 10개만 짧게 */
    var hist = state.messages.filter(function (m) {
      if (m.role === 'system' || m.kind === 'system' || m.kind === 'error' || m.streaming) { return false; }
      if (userMsg && m.id === userMsg.id) { return false; }
      return trimStr(m.text || '') !== '';
    }).slice(-10);
    if (hist.length) {
      var ctxLines = hist.map(function (m) {
        var label = m.role === 'user' ? (CONFIG.user.name || '사용자')
          : (m.kind === 'summary' || m.speaker === 'leader') ? '팀장'
          : ((CONFIG.characters[m.speaker] && CONFIG.characters[m.speaker].name) || m.speaker || 'AI');
        var t = String(m.text || '').replace(/\s+/g, ' ').trim();
        if (t.length > 300) { t = t.slice(0, 300) + '…'; }
        return '[' + label + '] ' + t;
      });
      lines.push('■ 최근 대화 맥락:\n' + ctxLines.join('\n'));
    } else {
      lines.push('■ 최근 대화 맥락: 없음');
    }
    var targetLines = targets.map(function (id) {
      var ch = CONFIG.characters[id];
      return '- ' + id + ' (' + (ch ? ch.name : id) + ')';
    });
    lines.push('■ 지시 대상 팀원 (이번 턴에 답할 AI, 이 id들만 tasks 키로 사용):\n' + targetLines.join('\n'));
    lines.push('■ 출력: 역할을 나눌 필요가 없으면 {"skip": true}만, 아니면 다음 생략 없이 JSON 객체 하나만:\n{"brief": "...", "tasks": {' +
      targets.map(function (id) { return '"' + id + '": "..."'; }).join(', ') + '}}');
    return [
      { role: 'system', content: buildSystemPrompt('leader', LEADER_DISPATCH_SYSTEM_PROMPT) },
      { role: 'user', content: lines.join('\n\n') }
    ];
  }

  /* 모델이 돌려준 텍스트에서 JSON 객체를 추출·검증해요. 코드 펜스나 앞뒤 설명이 있어도 { ... } 부분을 파싱해요.
   * v1.5.2: {"skip": true}이면 { skip: true, brief: '', tasks: {} }를 돌려줘요.
   * v1.6.4: brief(도입 한 줄)가 비어 있어도 tasks가 유효하면 받아들여요 — 화면 말풍선만 깔끔히 건너뛰고
   * 관점 힌트(tasks)는 각 AI 프롬프트에 그대로 전달돼요. */
  function parseLeaderDispatch(raw) {
    var s = String(raw == null ? '' : raw).trim();
    if (!s) { return null; }
    s = s.replace(/^```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '').trim();
    var start = s.indexOf('{');
    var end = s.lastIndexOf('}');
    if (start === -1 || end === -1 || end <= start) { return null; }
    var data = null;
    try { data = JSON.parse(s.slice(start, end + 1)); } catch (e) { return null; }
    if (!data || typeof data !== 'object') { return null; }
    if (data.skip === true) { return { skip: true, brief: '', tasks: {} }; }
    var brief = stripNamePrefix(trimStr(data.brief == null ? '' : String(data.brief))).trim();
    var rawTasks = (data.tasks && typeof data.tasks === 'object' && !Array.isArray(data.tasks)) ? data.tasks : null;
    if (!rawTasks) { return null; }
    return { brief: brief, tasks: rawTasks };
  }

  /* v1.6.4: 내부용 팀장 힌트 메시지 텍스트(도입 한 줄 + '📌 참고 관점' 블록).
   * 이 텍스트는 저장·대화 맥락 등 내부 전달용으로 그대로 유지하고, 채팅 화면 말풍선에는
   * getDispatchDisplayText()로 '📌 참고 관점' 블록을 뺀 도입 한 줄만 보여줘요. */
  function formatLeaderDispatchMessage(brief, tasks, targets) {
    var lines = [];
    var intro = trimStr(brief);
    if (intro) { lines.push(intro); }
    var taskLines = [];
    targets.forEach(function (id) {
      if (tasks[id]) {
        var ch = CONFIG.characters[id];
        taskLines.push('- ' + (ch ? ch.name : id) + ': ' + tasks[id]);
      }
    });
    if (taskLines.length) {
      if (lines.length) { lines.push(''); }
      lines.push('📌 참고 관점');
      lines.push(taskLines.join('\n'));
    }
    return lines.join('\n');
  }

  /* v1.6.4: 채팅 화면에 보여 줄 팀장 힌트 말풍선 텍스트 — '📌 참고 관점' 블록(관점 리스트)을 떼고
   * 팀장의 자연스러운 도입 한 줄만 돌려줘요. 도입 한 줄조차 없으면 빈 문자열(→ 말풍선 스킵). */
  function getDispatchDisplayText(text) {
    var s = String(text == null ? '' : text);
    var idx = s.indexOf('📌 참고 관점');
    if (idx !== -1) { s = s.slice(0, idx); }
    return trimStr(s);
  }

  function getMessageDisplayText(msg) {
    if (!msg) { return ''; }
    if (msg.kind === 'dispatch') { return getDispatchDisplayText(msg.text); }
    return msg.text || '';
  }

  /* 1단계 · 팀장 배정. 성공 시 { brief, tasks, message }를, 가벼운 잡담으로 건너뛰면 { skip: true }를,
   * 실패(파싱 불가·네트워크 오류) 시 null을 돌려줘요. */
  async function runLeaderDispatch(userMsg, targets) {
    var model = state.settings.models.leader;
    var apiMessages = buildLeaderDispatchMessages(userMsg, targets);
    setThinking('leader', true);
    try {
      var raw = await streamChat({
        model: model,
        messages: apiMessages,
        maxTokens: CONFIG.leaderMaxTokens || 2400
      });
      var parsed = parseLeaderDispatch(raw);
      if (!parsed) { return null; }
      if (parsed.skip) { return { skip: true }; }
      var tasks = {};
      var any = false;
      targets.forEach(function (id) {
        var t = parsed.tasks[id];
        if (typeof t === 'string' && trimStr(t)) {
          tasks[id] = trimStr(t);
          any = true;
        }
      });
      if (!any) { return null; }
      /* v1.6.4: 관점 힌트(tasks)는 그대로 전달하되, 도입 한 줄이 비어 있으면 빈 힌트 말풍선을 띄우지 않아요. */
      var msg = null;
      if (trimStr(parsed.brief)) {
        msg = {
          id: uid(), role: 'assistant', speaker: 'leader', kind: 'dispatch',
          text: formatLeaderDispatchMessage(parsed.brief, tasks, targets),
          modelId: model, ts: Date.now()
        };
        pushMessage(msg);
      }
      return { brief: parsed.brief, tasks: tasks, message: msg };
    } catch (err) {
      /* 조용히 폴백: 기존 일반 채팅 파이프라인이 그대로 이어져요. */
      return null;
    } finally {
      setThinking('leader', false);
    }
  }

  /* 토론 역할 자동 배정(찬반 역할 모드 'roles'): 1번째=찬성·옹호, 2번째=반대·비판, 3번째부터=중재·핵심 반론 */
  function debateRoleFor(index, total) {
    if (total <= 1) {
      return {
        key: 'both', short: '찬반 종합', label: '찬반 양면 종합 검토',
        guide: '- 한 가지 주제에만 집중해서 찬성 측의 가장 좋은 논거와 반대 측의 가장 좋은 논거를 모두 공정하게 짚어 주세요.\n- 앞서 나온 발언이 있으면 직접 반박하거나 보완해 주세요.\n- 마지막에 어느 쪽이 더 설득력 있는지 짧게 정리해 주세요.'
      };
    }
    if (index === 0) {
      return {
        key: 'pro', short: '찬성', label: '찬성·옹호',
        guide: '- 당신은 이번 라운드의 "찬성·옹호" 역할이에요. 하나의 논점(아래 토론 주제)에만 집중해서 그 주제를 지지하는 가장 설득력 있는 근거를 2~3가지 제시해 주세요.\n- 앞선 발언이 있으면 이름을 불러 직접 반박하고, 예상 반론도 미리 막아 주세요.'
      };
    }
    if (index === 1) {
      return {
        key: 'con', short: '반대', label: '반대·비판',
        guide: '- 당신은 이번 라운드의 "반대·비판" 역할이에요. 바로 앞 찬성 측 발언자의 주장에서 약점과 반대 근거를 2~3가지 짚고, 그 발언자를 이름으로 언급해 직접 반박해 주세요.\n- 다른 주제로 새지 말고 같은 주제에 대한 현실적인 반대 논거를 제시해 주세요.'
      };
    }
    return {
      key: 'moderator', short: '중재', label: '중재·핵심 반론',
      guide: '- 당신은 이번 라운드의 "중재·핵심 반론" 역할이에요. 앞선 찬성·반대 주장을 한 줄로 정리한 뒤, 양쪽이 놓친 핵심 반론이나 더 나은 절충안을 1~2가지 제시해 주세요.\n- 앞선 발언자들의 이름을 불러 그 주장을 직접 반박하거나 보완해 주세요.'
    };
  }

  /* ───────────────────────── v1.6.3 토론 라운드 페이싱 ─────────────────────────
   * 모든 토론 발언자·팀장 호출에 현재 진행률 [토론 R/N라운드]과 단계별 지시를 넣어요.
   * - 초반 (R/N <= 0.30, R < N): 아이디어 발산 · 방향 제안
   * - 중반 (0.30 < R/N <= 0.80, R < N): 합의 반복 금지 + 구체 요소 하나 새로 보태기
   * - 마무리 (R/N > 0.80 또는 마지막 1~2라운드, 특히 R === N): 새 쟁점 금지 + 최종 산출물로 수렴 */
  function debateStageFor(round, total) {
    var r = parseInt(round, 10);
    var n = parseInt(total, 10);
    if (!isFinite(r) || !isFinite(n) || n < 1 || r < 1) { return ''; }
    if (r >= n) { return 'final'; }
    if (r / n > 0.80 || r >= n - 1) { return 'closing'; }
    if (r / n <= 0.30) { return 'early'; }
    return 'mid';
  }

  function isFinalDebateRound(roundInfo) {
    var r = roundInfo ? parseInt(roundInfo.round, 10) : NaN;
    var n = roundInfo ? parseInt(roundInfo.total, 10) : NaN;
    return isFinite(r) && isFinite(n) && n >= 1 && r >= n;
  }

  function buildDebatePacingBlock(roundInfo) {
    var r = roundInfo ? parseInt(roundInfo.round, 10) : NaN;
    var n = roundInfo ? parseInt(roundInfo.total, 10) : NaN;
    if (!isFinite(r) || !isFinite(n) || n < 1 || r < 1) { return ''; }
    if (r > n) { r = n; }
    var stage = debateStageFor(r, n);
    var head = '[토론 ' + r + '/' + n + '라운드]';
    if (stage === 'final') {
      return head + '\n■ 진행 단계 — 마무리(최종 라운드): 새 쟁점을 열지 말고 이제까지 합의를 바탕으로 사용자가 처음 요청한 최종 산출물(기획안·결론표·체크리스트 등)로 수렴해서 정리하세요. 이번이 마지막 라운드이므로 짧은 한 줄 요약에 그치지 말고 최종 산출물을 완성도 있게 마무리하세요.';
    }
    if (stage === 'closing') {
      return head + '\n■ 진행 단계 — 마무리: 새 쟁점을 열지 말고 이제까지 합의를 바탕으로 사용자가 처음 요청한 최종 산출물(기획안·결론표·체크리스트 등)로 수렴해서 정리하세요. 이 단계에서는 새 아이디어를 더 얹기보다 합의된 내용을 최종 산출물 형태로 다듬어 정리하는 데 집중하세요.';
    }
    if (stage === 'early') {
      return head + '\n■ 진행 단계 — 초반: 아이디어 발산 · 방향 제안에 집중하세요. 아직 결론을 서두르지 말고 다양한 관점과 선택지를 꺼내 주세요.';
    }
    return head + '\n■ 진행 단계 — 중반: 이전 라운드에 이미 합의된 얘기 반복 금지. 구체 요소(제목·흐름·수치·범위·예시·리스크 등) 최소 하나를 새로 보태 구체화.';
  }

  /* 자유 토론(free) 모드 규칙 — 역할 배정 없이 자기 생각대로, 다만 앞 발언과 다른 시각·보완·반론을 하나씩 */
  function freeDebateRules() {
    return [
      '■ 토론 규칙:',
      '- 반드시 하나의 주제(위 토론 주제)에만 집중하고 주제를 바꾸지 마세요.',
      '- 역할 배정은 없어요. 각자 자기 진짜 생각대로 자연스럽게 말하되, 앞선 발언자와 똑같은 말만 반복하지 말고 반드시 다른 시각이나 보완점·반론을 하나씩 보태 주세요.',
      '- 앞선 발언자가 있으면 이름을 불러 이어받거나 정중히 반박해도 좋아요.',
      '- 말투는 시스템의 말투 지시를 따르고, 4~6문장 이내로 말하세요.',
      '- 답변 맨 앞에 [클로드] 같은 자기 이름 접두어를 붙이지 마세요.'
    ].join('\n');
  }

  function buildDebateTurnMessages(id, latest, lastUser, roundStatements, role, roundInfo) {
    var ch = CONFIG.characters[id];
    var isRoles = getDebateStyle() === 'roles';
    if (isRoles) { role = role || debateRoleFor(roundStatements ? roundStatements.length : 0, 3); }
    var roleShort = (isRoles && role) ? role.short : '';
    var parts = [];
    if (isRoles) {
      parts.push('지금은 Roundtable 원탁 회의실의 토론 시간이에요. 당신(' + ch.name + ')의 이번 역할은 "' + role.label + '"이에요.');
    } else {
      parts.push('지금은 Roundtable 원탁 회의실의 자유 토론 시간이에요. 당신(' + ch.name + ')은 역할 배정 없이 자신의 진짜 생각대로 자연스럽게 발언해요.');
    }
    if (lastUser && lastUser.text) {
      parts.push('■ 토론 주제(사용자의 질문): ' + lastUser.text);
    } else {
      parts.push('■ 토론 주제: 지금 대화에서 가장 최근에 다룬 주제 하나에만 집중하세요.');
    }
    /* v1.6.3: 현재 진행률 [토론 R/N라운드] + 단계별(초반/중반/마무리) 지시 */
    var pacingBlock = buildDebatePacingBlock(roundInfo);
    if (pacingBlock) { parts.push(pacingBlock); }
    if (isRoles) {
      parts.push('■ 토론 규칙:\n- 반드시 하나의 주제(위 토론 주제)에만 집중하고 주제를 바꾸지 마세요.\n- 앞선 발언자의 주장은 이름을 불러 직접 반박하세요.\n- 말투는 시스템의 말투 지시를 따르고, 4~6문장 이내로 말하세요.\n- 답변 맨 앞에 [클로드] 같은 자기 이름 접두어를 붙이지 마세요.\n' + role.guide);
    } else {
      parts.push(freeDebateRules());
    }
    var answerLines = [];
    CONFIG.aiOrder.forEach(function (sid) {
      if (latest && latest[sid] && latest[sid].text) { answerLines.push('[' + CONFIG.characters[sid].name + '] ' + latest[sid].text); }
    });
    if (answerLines.length) { parts.push('■ 각 AI의 최신 답변:\n' + answerLines.join('\n\n')); }
    if (roundStatements && roundStatements.length > 0) {
      parts.push('■ 이번 토론에서 앞서 나온 발언:\n' + roundStatements.map(function (s) {
        return '[' + CONFIG.characters[s.speaker].name + '] ' + s.text;
      }).join('\n\n'));
    }
    parts.push(isRoles
      ? ('■ 당신(' + ch.name + ')의 차례 — "' + role.label + '" 역할로 발언해 주세요.')
      : ('■ 당신(' + ch.name + ')의 차례 — 자기 생각을 자연스럽게 말해 주세요.'));

    return {
      apiMessages: [
        { role: 'system', content: buildSystemPrompt(id) },
        { role: 'user', content: parts.join('\n\n') }
      ],
      roleShort: roleShort
    };
  }

  async function runOneDebateTurn(id, latest, lastUser, roundStatements, role, roundInfo) {
    var model = state.settings.models[id];
    var built = buildDebateTurnMessages(id, latest, lastUser, roundStatements, role, roundInfo);
    var apiMessages = built.apiMessages;
    var roleShort = built.roleShort;
    setThinking(id, true);
    var msg = null;
    try {
      var fullText = await streamChat({
        model: model,
        messages: apiMessages,
        maxTokens: CONFIG.maxTokens,
        onDelta: function (piece, full) {
          if (!msg) {
            msg = { id: uid(), role: 'assistant', speaker: id, kind: 'debate', debateRole: roleShort, text: '', modelId: model, ts: Date.now() };
            addStreamingMessage(msg);
          }
          msg.text = full;
          scheduleStreamUpdate(msg);
        }
      });
      if (!msg) {
        var clean = stripNamePrefix(trimStr(fullText));
        if (clean) {
          msg = { id: uid(), role: 'assistant', speaker: id, kind: 'debate', debateRole: roleShort, text: clean, modelId: model, ts: Date.now() };
          pushMessage(msg);
        } else {
          pushMessage({ id: uid(), role: 'assistant', speaker: id, kind: 'error', text: '토론 응답이 비어 있어요. 다시 시도해 주세요.', modelId: model, ts: Date.now() });
          return { ok: false, text: '' };
        }
      } else {
        msg.text = stripNamePrefix(trimStr(fullText || msg.text));
        if (!trimStr(msg.text)) {
          removeMessage(msg.id);
          msg = null;
          throw new AppError('empty', '토론 응답이 비어 있어요. 다시 시도해 주세요.', '');
        }
        finishStreamingMessage(msg);
      }
      return { ok: true, text: msg.text };
    } catch (err) {
      if (msg) {
        var hadText = stripNamePrefix(trimStr(msg.text));
        if (hadText) {
          msg.text = hadText;
          stopStreamUpdate(msg);
          saveMessages();
          refreshMessageEl(msg);
        } else {
          removeMessage(msg.id);
          msg = null;
        }
      }
      var ae = toAppError(err);
      pushMessage({ id: uid(), role: 'assistant', speaker: id, kind: 'error', text: ae.message, action: ae.action || '', modelId: model, ts: Date.now() });
      return { ok: false, text: '' };
    } finally {
      setThinking(id, false);
    }
  }

  function collectDebateContext() {
    var latest = {};
    var i;
    for (i = state.messages.length - 1; i >= 0; i--) {
      var m = state.messages[i];
      if (m.role === 'assistant' && (m.kind === 'chat' || m.kind === 'debate') && !m.streaming && CONFIG.aiOrder.indexOf(m.speaker) !== -1) {
        if (!latest[m.speaker]) { latest[m.speaker] = m; }
      }
    }
    if (Object.keys(latest).length === 0) { return null; }
    var lastUser = null;
    for (i = state.messages.length - 1; i >= 0; i--) {
      if (state.messages[i].role === 'user') { lastUser = state.messages[i]; break; }
    }
    return { latest: latest, lastUser: lastUser };
  }

  /* 토론 1라운드: 발화 순서는 랜덤.
   * - 자유 토론('free', 기본): 역할 배정 없이 '⚔️ 자유 토론 시작 · 발화 순서: ...'
   * - 찬반 역할('roles'): 순서대로 찬성·반대·중재 역할을 자동 배정 */
  async function runDebateRound(selected, ctx, roundLabel, roundInfo) {
    var style = getDebateStyle();
    var order = shuffle(selected.slice());
    var sysText;
    if (style === 'roles') {
      var roleBadges = order.map(function (id, idx) {
        return CONFIG.characters[id].name + '(' + debateRoleFor(idx, order.length).short + ')';
      }).join(' → ');
      var head = roundLabel ? '🔁 ' + roundLabel + ' · ' : '⚔️ 토론 시작 · ';
      sysText = head + '역할 배정: ' + roleBadges;
    } else {
      var orderNames = order.map(function (id) { return CONFIG.characters[id].name; }).join(' → ');
      sysText = '⚔️ 자유 토론 시작 · 발화 순서: ' + orderNames;
      if (roundLabel) { sysText = '🔁 ' + roundLabel + ' · ' + sysText; }
    }
    pushMessage({ id: uid(), role: 'system', kind: 'system', speaker: 'system', text: sysText, ts: Date.now() });

    var roundStatements = [];
    for (var k = 0; k < order.length; k++) {
      var id = order[k];
      var role = style === 'roles' ? debateRoleFor(k, order.length) : null;
      var res = await runOneDebateTurn(id, ctx.latest, ctx.lastUser, roundStatements, role, roundInfo);
      if (res && res.ok && res.text) {
        roundStatements.push({ speaker: id, text: res.text });
      }
    }
    roundStatements.forEach(function (s) {
      ctx.latest[s.speaker] = { text: s.text };
    });
    /* v1.6.4: 토론 모드의 팀장 총괄(summary)은 마지막 라운드(R === N)일 때만 실행해요.
     * 중간 라운드(R < N)에는 팀장 호출 0회 — 3명이 자연스럽게 주고받고 마지막 라운드에 팀장이 최종 완성본으로 정리!
     * (비토론 일반 대화의 자동 총괄 규칙은 runChatPipeline에서 그대로 유지돼요.) */
    if (shouldRunDebateSummary(state.ui.leader, roundStatements.length, roundInfo)) {
      var answers = roundStatements.map(function (s) { return { speaker: s.speaker, text: s.text }; });
      await runLeaderSummary({
        question: ctx.lastUser && ctx.lastUser.text ? ctx.lastUser.text : '',
        answers: answers,
        kind: 'debate',
        roundInfo: roundInfo
      });
    }
    return roundStatements;
  }

  /* v1.6.4: 토론 총괄 실행 여부 — 팀장 ON + 이번 라운드 2명 이상 발언 + 마지막 라운드(R === N)만 true. */
  function shouldRunDebateSummary(leaderOn, statementCount, roundInfo) {
    return !!leaderOn && statementCount >= 2 && isFinalDebateRound(roundInfo);
  }

  /* ───────────────────────── v1.5.1 ⚔️ 토론 (라운드 선택형) ─────────────────────────
   * 입력창 바로 위의 라운드 선택(1/3/5/10/15회, 기본 3회)과 ⚔️ 토론 버튼(#btnDebate)으로 시작해요.
   * - 입력창에 텍스트가 있으면: 일반 답변·팀장 지휘(dispatch)를 거치지 않고, 그 텍스트를 사용자 메시지로
   *   올리면서 골라 둔 라운드 수만큼 즉시 자동 토론을 시작해요(입력창은 비워요).
   * - 입력창이 비어 있으면: 직전 대화 주제로 같은 라운드 수만큼 토론해요. 대화가 없으면 토스트 안내.
   * - 진행 중에는 ⚔️ 토론 버튼이 ⏹ 중지로 바뀌고, 누르면 즉시 안전하게 멈춰요.
   * - 토론은 항상 기존 토론 규칙(자유/찬반 토글, 랜덤 발화 순서, 마지막 라운드 끝 총괄)으로 직행하며
   *   팀장 지휘 모드(dispatch)와는 충돌하지 않아요. */
  var DEBATE_ROUND_OPTIONS = [1, 3, 5, 10, 15];

  function getDebateRoundOptions() {
    var opts = CONFIG.debateRoundOptions;
    return Array.isArray(opts) && opts.length ? opts : DEBATE_ROUND_OPTIONS;
  }

  function normalizeDebateRounds(value) {
    var n = parseInt(value, 10);
    var opts = getDebateRoundOptions();
    if (isFinite(n) && opts.indexOf(n) !== -1) { return n; }
    var def = parseInt(CONFIG.defaultDebateRounds, 10);
    return (isFinite(def) && opts.indexOf(def) !== -1) ? def : 3;
  }

  /* 현재 선택된 토론 라운드 수 — 화면의 #debateRoundsSelect 값을 따르고, 없으면 state.ui.debateRounds. */
  function getDebateRounds() {
    var sel = $('debateRoundsSelect');
    if (sel && sel.value != null && String(sel.value) !== '') {
      return normalizeDebateRounds(sel.value);
    }
    return normalizeDebateRounds(state.ui && state.ui.debateRounds);
  }

  function setDebateRounds(rounds, skipSave) {
    var n = normalizeDebateRounds(rounds);
    if (state.ui) { state.ui.debateRounds = n; }
    var sel = $('debateRoundsSelect');
    if (sel && String(sel.value) !== String(n)) { sel.value = String(n); }
    if (!skipSave) { saveUi(); }
    return n;
  }

  async function runDebate() {
    var ad = state.autoDebate;
    /* 진행 중이면 ⏹ 중지 버튼 역할 */
    if (ad.active) { stopAutoDebate('user'); return; }
    if (state.busy) { toast('아직 답변을 받고 있어요. 잠시만 기다려 주세요.'); return; }
    if (!hasApiKey()) { toast('먼저 OpenRouter API 키를 넣어 주세요.'); openSettings(); return; }

    var selected = CONFIG.aiOrder.filter(function (id) { return !!state.ui.selected[id]; });
    if (selected.length === 0) { toast('토론할 AI를 한 명 이상 선택해 주세요.'); return; }

    var input = $('input');
    var typed = input ? trimStr(input.value) : '';
    var ctx;
    if (typed) {
      /* 입력창에 쓴 텍스트 = 이번 토론의 사용자 메시지이자 주제. 일반 답변·dispatch는 건너뛰어요. */
      if (voiceState.listening) { stopVoiceInput(); }
      var userMsg = {
        id: uid(), role: 'user', speaker: 'user', kind: 'chat',
        text: typed, image: '', imageAlt: '', ts: Date.now()
      };
      resetComposer();
      dismissTip();
      state.autoScroll = true;
      pushMessage(userMsg);
      scrollChatToBottom(true);
      /* 이전 AI 답변이 아직 없어도 방금 올린 사용자 메시지를 주제로 바로 토론할 수 있어요. */
      ctx = collectDebateContext() || { latest: {}, lastUser: userMsg };
    } else {
      ctx = collectDebateContext();
      if (!ctx) { toast('토론할 주제를 입력해 주세요.'); return; }
    }

    var total = getDebateRounds();
    ad.active = true;
    ad.round = 0;
    ad.total = total;
    ad.waiting = false;
    state.autoScroll = true;
    setAutoDebateUI();
    updateBusyUI();
    toast(total > 1
      ? '⚔️ 토론을 시작했어요 · ' + total + '라운드까지 자동으로 이어져요. (멈추려면 ⏹ 중지)'
      : '⚔️ 토론을 시작했어요.');
    await runDebateSeries(selected, ctx, total);
  }

  async function runDebateSeries(selected, ctx, total) {
    var ad = state.autoDebate;
    var cfg = getAutoDebateConfig();
    while (ad.active && ad.round < total) {
      ad.round++;
      ad.waiting = false;
      state.busy = true;
      updateBusyUI();
      setAutoDebateUI();
      try {
        await runDebateRound(selected, ctx, total > 1 ? ('토론 ' + ad.round + '/' + total + '라운드') : '', { round: ad.round, total: ad.total });
      } catch (e) {
        /* 각 발언의 오류는 말풍선으로 이미 표시돼요 */
      } finally {
        state.busy = false;
        updateBusyUI();
      }
      if (!ad.active) { break; }
      if (ad.round >= total) {
        ad.active = false;
        ad.waiting = false;
        setAutoDebateUI();
        updateBusyUI();
        toast('⚔️ 토론 ' + total + '라운드를 마쳤어요.');
        break;
      }
      ad.waiting = true;
      setAutoDebateUI();
      await new Promise(function (resolve) {
        ad.resolveWait = resolve;
        ad.timer = setTimeout(function () {
          ad.timer = null;
          ad.resolveWait = null;
          resolve();
        }, cfg.delayMs);
      });
      ad.waiting = false;
      if (!ad.active) { break; }
    }
    ad.waiting = false;
    setAutoDebateUI();
    updateBusyUI();
  }

  /* 예전 이름 호환: startAutoDebate = runDebate (라운드 선택형 토론 시작) */
  var startAutoDebate = runDebate;

  /* ───────────────────────── 토론 진행 상태 ───────────────────────── */
  function getAutoDebateConfig() {
    var c = CONFIG.autoDebate || {};
    return {
      maxRounds: c.maxRounds > 0 ? c.maxRounds : 15,
      delayMs: c.delayMs > 0 ? c.delayMs : 1800
    };
  }

  function setAutoDebateUI() {
    var ad = state.autoDebate;
    var bar = $('autoDebateBar');
    var text = $('autoDebateText');
    var btn = $('btnDebate');
    var sel = $('debateRoundsSelect');
    var running = !!ad.active;
    if (btn) {
      btn.textContent = running ? '⏹ 중지' : '⚔️ 토론';
      btn.classList.toggle('running', running);
      btn.setAttribute('aria-pressed', running ? 'true' : 'false');
      btn.title = running
        ? '진행 중인 토론을 멈춰요'
        : '입력창에 주제를 쓰고 누르면 바로 토론해요. 비어 있으면 직전 대화 주제로 토론해요. 진행 중에는 ⏹ 중지로 바뀌어요.';
      btn.disabled = !!state.busy && !running;
    }
    if (sel) { sel.disabled = running || !!state.busy; }
    if (bar) { bar.hidden = !running; }
    if (text && running) {
      var total = ad.total > 0 ? ad.total : getDebateRounds();
      var line = '⚔️ 토론 진행 중 · ' + ad.round + '/' + total + '라운드';
      if (ad.waiting) { line += ' · 다음 라운드까지 ' + (getAutoDebateConfig().delayMs / 1000).toFixed(1) + '초…'; }
      else if (state.busy) { line += ' · 발언 중…'; }
      text.textContent = line;
    }
  }

  function stopAutoDebate(reason) {
    var ad = state.autoDebate;
    if (!ad.active && !ad.timer) { return false; }
    var hadRound = ad.round;
    var wasBusy = !!state.busy;
    ad.active = false;
    ad.waiting = false;
    if (ad.timer) { clearTimeout(ad.timer); ad.timer = null; }
    if (ad.resolveWait) {
      var resume = ad.resolveWait;
      ad.resolveWait = null;
      try { resume(); } catch (e) { /* ignore */ }
    }
    setAutoDebateUI();
    if (reason === 'manual') {
      toast('⏹ 새 메시지를 보내서 토론을 멈췄어요.');
    } else if (reason === 'user') {
      toast(wasBusy
        ? '⏹ 토론을 멈췄어요. 진행 중인 이번 라운드까지만 마쳐요.'
        : '⏹ 토론을 멈췄어요 (' + hadRound + '라운드 진행).');
    }
    updateBusyUI();
    return true;
  }

  async function runImagePipeline(prompt, attachImage) {
    state.busy = true;
    updateBusyUI();
    var model = state.settings.models.image;
    setThinking('gemini', true);
    toast('🎨 이미지를 그리고 있어요…');
    try {
      var text = 'Generate an image based on this request: ' + prompt + '. Create a clean, high quality image. Do not add any text, words or captions.';
      var content = [{ type: 'text', text: text }];
      if (attachImage) { content.push({ type: 'image_url', image_url: { url: attachImage } }); }
      var body = {
        model: model,
        messages: [{ role: 'user', content: content.length > 1 ? content : text }],
        modalities: ['image', 'text'],
        max_tokens: 900,
        reasoning: { exclude: true }
      };
      var res = await fetch(CONFIG.openRouter.chatUrl, {
        method: 'POST',
        headers: buildHeaders(trimStr(state.settings.apiKey)),
        body: JSON.stringify(body)
      });
      if (!res.ok) {
        var errText = '';
        try { errText = await res.text(); } catch (e1) { errText = ''; }
        throw parseApiError(res.status, errText);
      }
      var data = await res.json();
      if (data && data.error) {
        throw new AppError('api', '이미지 생성 오류: ' + (data.error.message || '알 수 없는 오류'), 'model');
      }
      var choice = data && data.choices && data.choices[0];
      var msgObj = choice ? (choice.message || choice.delta || null) : null;
      var imageUrl = extractImageUrl(msgObj);
      if (!imageUrl) {
        throw new AppError('image', '이미지가 응답에 포함되지 않았어요. 선택한 이미지 모델(' + model + ')이(가) 이미지 생성을 지원하는지 ⚙️ 설정에서 확인해 주세요.', 'model');
      }
      var jpeg;
      try {
        jpeg = await compressDataUrl(imageUrl, 800, 0.82);
      } catch (e2) {
        jpeg = imageUrl;
      }
      var amsg = {
        id: uid(), role: 'assistant', speaker: 'gemini', kind: 'image',
        text: '', image: jpeg, imageAlt: '생성 이미지: ' + prompt,
        modelId: model, ts: Date.now()
      };
      pushMessage(amsg);
      if (state.autoScroll) { scrollChatToBottom(true); }
    } catch (err) {
      var ae = toAppError(err);
      var txt;
      if (ae.code === 'image') { txt = ae.message; }
      else { txt = '이미지 생성에 실패했어요. ' + ae.message; }
      pushMessage({
        id: uid(), role: 'assistant', speaker: 'gemini', kind: 'error',
        text: txt, action: ae.action || 'model', modelId: model, ts: Date.now()
      });
      if (state.autoScroll) { scrollChatToBottom(true); }
    } finally {
      setThinking('gemini', false);
      state.busy = false;
      updateBusyUI();
    }
  }

  /* ───────────────────────── settings modal ───────────────────────── */
  function fillDatalist(id, values) {
    var dl = $(id);
    if (!dl) { return; }
    dl.innerHTML = '';
    values.forEach(function (v) {
      var opt = document.createElement('option');
      opt.value = v;
      dl.appendChild(opt);
    });
  }

  function fillDatalists() {
    fillDatalist('presetImage', CONFIG.imageModelPresets);
  }

  /* ───────── 모델 선택 드롭다운 (지피티·클로드·제미나이·팀장) ─────────
   * 목록은 config.js의 modelOptions(낮은 체급 → 높은 체급) 순서 그대로 보여줘요.
   * 맨 아래 '직접 입력…'을 고르면 기존 텍스트 input이 나타나고,
   * 기존 localStorage에 저장된 모델 ID가 목록에 없어도 자동으로 유지·표시돼요. */
  var MODEL_FIELDS = [
    { key: 'gpt', selectId: 'settingsModelSelectGpt', inputId: 'settingsModelGpt' },
    { key: 'claude', selectId: 'settingsModelSelectClaude', inputId: 'settingsModelClaude' },
    { key: 'gemini', selectId: 'settingsModelSelectGemini', inputId: 'settingsModelGemini' },
    { key: 'leader', selectId: 'settingsModelSelectLeader', inputId: 'settingsModelLeader' }
  ];
  var CUSTOM_MODEL_VALUE = '__custom__';

  /* v1.4.0 말투 드롭다운: 전체 1개 + AI별 4개(지피티·클로드·제미나이·팀장). 한 줄 직접 입력 칸은 없어요. */
  var TONE_FIELDS = [
    { key: 'gpt', selectId: 'settingsToneGpt' },
    { key: 'claude', selectId: 'settingsToneClaude' },
    { key: 'gemini', selectId: 'settingsToneGemini' },
    { key: 'leader', selectId: 'settingsToneLeader' }
  ];

  function buildToneSelects() {
    var list = CONFIG.tonePresets || [];
    var defaultKey = CONFIG.defaultGlobalTone || 'casual';
    var globalSel = $('settingsGlobalTone');
    if (globalSel) {
      globalSel.innerHTML = '';
      list.forEach(function (p) {
        var opt = document.createElement('option');
        opt.value = p.key;
        opt.textContent = p.label + (p.key === defaultKey ? ' (기본)' : '');
        globalSel.appendChild(opt);
      });
    }
    TONE_FIELDS.forEach(function (f) {
      var sel = $(f.selectId);
      if (!sel) { return; }
      sel.innerHTML = '';
      var follow = document.createElement('option');
      follow.value = 'follow';
      follow.textContent = '전체 말투 따르기';
      sel.appendChild(follow);
      list.forEach(function (p) {
        var opt = document.createElement('option');
        opt.value = p.key;
        opt.textContent = p.label;
        sel.appendChild(opt);
      });
    });
  }

  function modelFieldByKey(key) {
    for (var i = 0; i < MODEL_FIELDS.length; i++) {
      if (MODEL_FIELDS[i].key === key) { return MODEL_FIELDS[i]; }
    }
    return null;
  }

  function formatModelOption(opt) {
    var parts = [];
    if (opt.tier) { parts.push(opt.tier + (opt.note ? ' (' + opt.note + ')' : '')); }
    if (opt.price) { parts.push(opt.price); }
    var label = getModelLabel(opt.id);
    var name = (label && label !== opt.id) ? label + ' · ' + opt.id : opt.id;
    return (parts.length ? parts.join(' · ') + ' — ' : '') + name;
  }

  function buildModelSelect(key, currentModel) {
    var f = modelFieldByKey(key);
    if (!f) { return; }
    var sel = $(f.selectId);
    var inp = $(f.inputId);
    var current = trimStr(currentModel) || CONFIG.defaultModels[key] || '';
    if (sel) {
      sel.innerHTML = '';
      var opts = (CONFIG.modelOptions && CONFIG.modelOptions[key]) || [];
      var found = false;
      opts.forEach(function (o) {
        var opt = document.createElement('option');
        opt.value = o.id;
        opt.textContent = formatModelOption(o);
        if (o.id === current) { found = true; }
        sel.appendChild(opt);
      });
      if (current && !found) {
        var savedOpt = document.createElement('option');
        savedOpt.value = current;
        savedOpt.textContent = '현재 저장된 모델 — ' + getModelLabel(current) + ' · ' + current;
        sel.appendChild(savedOpt);
      }
      var customOpt = document.createElement('option');
      customOpt.value = CUSTOM_MODEL_VALUE;
      customOpt.textContent = '✏️ 직접 입력… (목록에 없는 모델 ID)';
      sel.appendChild(customOpt);
      sel.value = current || (opts[0] ? opts[0].id : CUSTOM_MODEL_VALUE);
    }
    if (inp) {
      inp.value = current;
      inp.hidden = true;
    }
  }

  function buildModelSelects() {
    MODEL_FIELDS.forEach(function (f) {
      buildModelSelect(f.key, state.settings.models[f.key]);
    });
  }

  function readModelFieldValue(f) {
    var sel = $(f.selectId);
    var inp = $(f.inputId);
    if (sel) {
      var v = trimStr(sel.value);
      if (v === CUSTOM_MODEL_VALUE) {
        return trimStr(inp ? inp.value : '');
      }
      if (v) { return v; }
    }
    return inp ? trimStr(inp.value) : '';
  }

  function openSettings() {
    $('settingsApiKey').value = state.settings.apiKey || '';
    $('settingsApiKey').type = 'password';
    $('btnToggleKey').textContent = '👁️';
    buildModelSelects();
    buildToneSelects();
    $('settingsGlobalTone').value = getGlobalTone();
    TONE_FIELDS.forEach(function (f) {
      var sel = $(f.selectId);
      if (sel) { sel.value = getCharTone(f.key); }
    });
    $('settingsModelImage').value = state.settings.models.image || '';
    $('settingsReplyMode').value = getReplyMode();
    $('settingsDebateStyle').value = getDebateStyle();
    /* v1.5.0 공통 배경지식: 저장된 ON/OFF와 원문을 그대로 폼에 다시 채워요. */
    var briefToggleEl = $('settingsBriefEnabled');
    if (briefToggleEl) { briefToggleEl.checked = state.settings.sharedBriefEnabled === true; }
    var briefTextEl = $('settingsBriefText');
    if (briefTextEl) { briefTextEl.value = state.settings.sharedBriefText || ''; }
    updateBriefCount();
    /* v1.5.1 👑 팀장 지휘 모드 토글 */
    var delegateToggleEl = $('settingsLeaderDelegateEnabled');
    if (delegateToggleEl) { delegateToggleEl.checked = state.settings.leaderDelegateEnabled === true; }
    /* v1.6.2 🧭 스마트 멘션 라우터 토글 (기본 ON) */
    var routerToggleEl = $('settingsSmartRouterEnabled');
    if (routerToggleEl) { routerToggleEl.checked = state.settings.smartRouterEnabled !== false; }
    /* v1.6.5 🔤 글자 크기 3단계 (작게/보통/크게) */
    var msgFontSelEl = $('settingsMsgFontSize');
    if (msgFontSelEl) { msgFontSelEl.value = getMsgFontSize(); }
    $('keyStatus').hidden = true;
    $('keyStatus').textContent = '';
    $('keyStatus').className = 'key-status';
    $('settingsModal').hidden = false;
    setTimeout(function () {
      try { $('settingsApiKey').focus(); } catch (e) { /* ignore */ }
    }, 80);
  }

  function closeModal(id) {
    var el = $(id);
    if (el) { el.hidden = true; }
  }

  function showKeyStatus(text, cls) {
    var el = $('keyStatus');
    el.hidden = false;
    el.className = 'key-status' + (cls ? ' ' + cls : '');
    el.textContent = text;
  }

  function saveSettingsFromModal() {
    state.settings.apiKey = trimStr($('settingsApiKey').value);
    var models = {};
    MODEL_FIELDS.forEach(function (f) {
      models[f.key] = readModelFieldValue(f) || CONFIG.defaultModels[f.key];
    });
    models.image = trimStr($('settingsModelImage').value) || CONFIG.defaultModels.image;
    state.settings.models = models;
    var replyModeEl = $('settingsReplyMode');
    state.settings.replyMode = (replyModeEl && replyModeEl.value === 'parallel') ? 'parallel' : 'sequential';
    var debateStyleEl = $('settingsDebateStyle');
    state.settings.debateStyle = (debateStyleEl && debateStyleEl.value === 'roles') ? 'roles' : 'free';
    /* v1.4.0 말투: 이 10종 키(또는 'follow') 외의 값은 기본값으로 돌려요. */
    var globalToneEl = $('settingsGlobalTone');
    var globalToneVal = globalToneEl ? globalToneEl.value : '';
    state.settings.globalTone = isValidToneKey(globalToneVal) ? globalToneVal : (CONFIG.defaultGlobalTone || 'casual');
    var charTones = {};
    TONE_FIELDS.forEach(function (f) {
      var sel = $(f.selectId);
      var v = sel ? sel.value : defaultToneForKey(f.key);
      charTones[f.key] = (v === 'follow' || isValidToneKey(v)) ? v : defaultToneForKey(f.key);
    });
    state.settings.charTones = charTones;
    /* v1.5.0 공통 배경지식: ON/OFF와 텍스트를 글자수 자르기·trim 없이 원문 그대로 저장해요. */
    var briefToggleEl = $('settingsBriefEnabled');
    state.settings.sharedBriefEnabled = !!(briefToggleEl && briefToggleEl.checked === true);
    var briefTextEl = $('settingsBriefText');
    state.settings.sharedBriefText = briefTextEl ? String(briefTextEl.value || '') : '';
    /* v1.5.1 👑 팀장 지휘 모드: 체크박스 상태 저장 (기본 ON) */
    var delegateToggleEl = $('settingsLeaderDelegateEnabled');
    state.settings.leaderDelegateEnabled = delegateToggleEl ? delegateToggleEl.checked === true : true;
    /* v1.6.2 🧭 스마트 멘션 라우터: 체크박스 상태 저장 (기본 ON) */
    var routerToggleEl = $('settingsSmartRouterEnabled');
    state.settings.smartRouterEnabled = routerToggleEl ? routerToggleEl.checked === true : true;
    /* v1.6.5 🔤 글자 크기: 선택값 저장 + 화면에 바로 적용 (작게/보통/크게) */
    var msgFontSelEl = $('settingsMsgFontSize');
    state.settings.msgFontSize = normalizeMsgFontSize(msgFontSelEl ? msgFontSelEl.value : getMsgFontSize());
    applyMsgFontSize(state.settings.msgFontSize);
    saveSettings();
    updateChips();
    updateKeyDot();
    updateModeUI();
    if (state.messages.length === 0) { renderEmptyState(); }
    closeModal('settingsModal');
    toast(state.settings.apiKey ? '설정을 저장했어요 ✓' : '저장했어요. API 키를 넣어야 AI가 답해요.');
  }

  /* v1.6.3: '기본값으로' 리셋 시 말투도 확정 기본 조합(전체·3인 = 편한 반말, 팀장 = 친근한 존댓말)으로 되돌려요. */
  function resetToneFields() {
    var g = $('settingsGlobalTone');
    if (g) { g.value = CONFIG.defaultGlobalTone || 'casual'; }
    TONE_FIELDS.forEach(function (f) {
      var sel = $(f.selectId);
      if (sel) { sel.value = defaultToneForKey(f.key); }
    });
  }

  function resetModelFields() {
    MODEL_FIELDS.forEach(function (f) {
      buildModelSelect(f.key, CONFIG.defaultModels[f.key]);
    });
    $('settingsModelImage').value = CONFIG.defaultModels.image;
    resetToneFields();
    toast('모델 기본값을 채웠어요. 저장을 눌러 적용해요.');
  }

  async function testKey() {
    var key = trimStr($('settingsApiKey').value);
    if (!key) { showKeyStatus('API 키를 먼저 입력해 주세요.', 'err'); return; }
    showKeyStatus('키를 확인하고 있어요…', '');
    try {
      var res = await fetch(CONFIG.openRouter.keyUrl, {
        headers: { 'Authorization': 'Bearer ' + key }
      });
      if (res.status === 401) {
        showKeyStatus('❌ 키가 올바르지 않아요. openrouter.ai → Keys에서 다시 확인해 주세요.', 'err');
        return;
      }
      if (!res.ok) {
        showKeyStatus('확인하지 못했어요 (HTTP ' + res.status + '). 그래도 저장은 할 수 있어요.', 'err');
        return;
      }
      var j = await res.json();
      var d = (j && j.data) ? j.data : {};
      var extra = '';
      if (typeof d.limit_remaining === 'number') { extra = ' · 남은 한도 $' + d.limit_remaining.toFixed(2); }
      else if (d.limit === null || typeof d.limit === 'undefined') { extra = ' · 한도 제한 없음'; }
      showKeyStatus('✓ 키가 유효해요' + extra, 'ok');
    } catch (err) {
      showKeyStatus('네트워크 문제로 확인하지 못했어요. 키를 저장한 뒤 다시 시도해 주세요.', 'err');
    }
  }

  function updateKeyDot() {
    var dot = $('keyDot');
    if (!dot) { return; }
    dot.hidden = hasApiKey();
  }

  function setupSettings() {
    $('btnSettings').addEventListener('click', openSettings);
    $('btnSaveSettings').addEventListener('click', saveSettingsFromModal);
    $('btnResetModels').addEventListener('click', resetModelFields);
    $('btnTestKey').addEventListener('click', testKey);
    MODEL_FIELDS.forEach(function (f) {
      var sel = $(f.selectId);
      var inp = $(f.inputId);
      if (!sel || !inp) { return; }
      sel.addEventListener('change', function () {
        var isCustom = sel.value === CUSTOM_MODEL_VALUE;
        inp.hidden = !isCustom;
        if (isCustom) {
          if (!trimStr(inp.value)) { inp.value = state.settings.models[f.key] || ''; }
          try { inp.focus(); } catch (e) { /* ignore */ }
        }
      });
    });
    $('btnToggleKey').addEventListener('click', function () {
      var inp = $('settingsApiKey');
      if (inp.type === 'password') { inp.type = 'text'; this.textContent = '🙈'; }
      else { inp.type = 'password'; this.textContent = '👁️'; }
    });
    /* v1.5.0 공통 배경지식: 실시간 글자수 · 비우기 버튼 · 상단 배지(누르면 설정 열림) */
    var briefTextEl = $('settingsBriefText');
    if (briefTextEl) {
      briefTextEl.addEventListener('input', updateBriefCount);
    }
    /* v1.6.5 🔤 글자 크기: 고르는 즉시 화면에 미리보기로 반영 (저장은 '저장' 버튼을 눌러야 localStorage에 남아요) */
    var msgFontSelEl = $('settingsMsgFontSize');
    if (msgFontSelEl) {
      msgFontSelEl.addEventListener('change', function () {
        applyMsgFontSize(msgFontSelEl.value);
      });
    }
    var btnClearBrief = $('btnClearBrief');
    if (btnClearBrief) {
      btnClearBrief.addEventListener('click', function () {
        var ta = $('settingsBriefText');
        if (!ta) { return; }
        ta.value = '';
        updateBriefCount();
        try { ta.focus(); } catch (e) { /* ignore */ }
      });
    }
    var briefBadge = $('briefBadge');
    if (briefBadge) {
      briefBadge.addEventListener('click', openSettings);
    }
  }

  /* ───────────────────────── modals / misc ───────────────────────── */
  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        toast('복사했어요 ✓');
      }).catch(function () { fallbackCopy(text); });
    } else {
      fallbackCopy(text);
    }
  }
  function fallbackCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.top = '-1000px';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      var ok = document.execCommand('copy');
      document.body.removeChild(ta);
      toast(ok ? '복사했어요 ✓' : '복사하지 못했어요.');
    } catch (e) {
      toast('복사하지 못했어요.');
    }
  }

  function clearChat() {
    if (state.autoDebate.active || state.autoDebate.timer) { stopAutoDebate('silent'); }
    state.messages = [];
    saveMessages();
    $('chatList').innerHTML = '';
    renderEmptyState();
    closeModal('confirmModal');
    toast('대화를 초기화했어요 ✓');
  }

  function setupModalsAndMisc() {
    // data-close 버튼
    Array.prototype.forEach.call(document.querySelectorAll('[data-close]'), function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-close');
        if (id === 'confirmModal') {
          // 마지막에 열린 모달만 닫기
          closeModal('confirmModal');
        } else {
          if (id === 'settingsModal') { applyMsgFontSize(getMsgFontSize()); }  /* v1.6.5 미리보기 취소 → 저장값으로 복구 */
          closeModal(id);
        }
      });
    });

    // backdrop 클릭으로 닫기
    ['settingsModal', 'confirmModal'].forEach(function (id) {
      $(id).addEventListener('click', function (e) {
        if (e.target === $(id)) {
          if (id === 'settingsModal') { applyMsgFontSize(getMsgFontSize()); }  /* v1.6.5 미리보기 취소 → 저장값으로 복구 */
          $(id).hidden = true;
        }
      });
    });

    // 초기화
    $('btnClear').addEventListener('click', function () {
      if (!state.messages.length) { toast('지울 대화가 없어요.'); return; }
      $('confirmModal').hidden = false;
    });
    $('btnConfirmClear').addEventListener('click', clearChat);

    // v1.4.0: 원탁 그림 터치로 AI를 고르는 기능은 제거 — AI 선택은 아래 칩 버튼으로만 해요.

    // chat list 위임 (복사 / 설정 열기)
    $('chatList').addEventListener('click', function (e) {
      var t = e.target;
      if (!t) { return; }
      if (t.closest) {
        var copyBtn = t.closest('[data-copy-msg]');
        if (copyBtn) {
          var cm = findMessage(copyBtn.getAttribute('data-copy-msg'));
          var copyValue = getMessageDisplayText(cm);
          if (copyValue) { copyText(copyValue); }
          return;
        }
        var setBtn = t.closest('[data-open-settings]');
        if (setBtn) { openSettings(); return; }
      }
    });

    // 채팅 스크롤 상태 추적
    $('chatList').addEventListener('scroll', function () {
      state.autoScroll = isNearBottom();
    }, { passive: true });

    // Esc 닫기
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') { return; }
      if (!$('confirmModal').hidden) { $('confirmModal').hidden = true; return; }
      if (!$('settingsModal').hidden) {
        applyMsgFontSize(getMsgFontSize());  /* v1.6.5 미리보기 취소 → 저장값으로 복구 */
        $('settingsModal').hidden = true;
      }
    });
  }

  function preloadScenes() {
    var seen = {};
    var current = $('roomImg') ? $('roomImg').getAttribute('src') : '';
    function preload(src) {
      if (!src || seen[src] || src === current) { return; }
      seen[src] = true;
      var im = new Image();
      im.src = src;
    }
    Object.keys(CONFIG.scenes).forEach(function (key) {
      var sc = CONFIG.scenes[key];
      preload(sc.image);
      if (sc.moods) {
        Object.keys(sc.moods).forEach(function (m) { preload(sc.moods[m]); });
      }
    });
  }

  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) { return; }
    if (location.protocol !== 'https:' && location.protocol !== 'http:') { return; }
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('./sw.js').catch(function () { /* 오프라인 캐시는 선택 사항 */ });
    });
  }

  /* ───────────────────────── init ───────────────────────── */
  function init() {
    state.settings = loadSettings();
    state.ui = loadUi();
    state.messages = loadMessages();
    if (state.messages.length) { saveMessages(); }
    /* v1.6.5 🔤 저장된 글자 크기를 화면에 바로 적용 (새로고침·재실행 후에도 유지) */
    applyMsgFontSize(getMsgFontSize());

    buildAiChips();
    fillDatalists();
    buildToneSelects();
    setupComposer();
    setupChipScrolling();
    setupDrawer();
    setupKeyboardHandling();
    setupSettings();
    setupModalsAndMisc();

    setScene();
    setRoomMood('idle');
    setupIdleVideo();
    scheduleIdleMotion();
    document.addEventListener('visibilitychange', function () {
      if (isDocumentVisibleNow()) { scheduleIdleMotion(); }
      else { stopIdleMotion(); }
      /* v1.6.5 🎬 백그라운드에선 영상 일시정지, 돌아오면 재개 */
      syncIdleVideo();
    });
    setExpanded(state.ui.expanded, true);
    updateChips();
    updateKeyDot();
    renderAllMessages();
    if (state.ui.tipDismissed) {
      var tip = $('roomTip');
      if (tip) { tip.classList.add('hidden'); }
    }
    updateBusyUI();
    preloadScenes();
    registerServiceWorker();

    // 첫 스크롤 이후 레이아웃 보정
    setTimeout(updateChipArrows, 200);
    window.addEventListener('resize', function () {
      setTimeout(updateChipArrows, 150);
      if (state.autoScroll) { scrollChatToBottom(true); }
    });
  }

  /* 테스트용 훅 (브라우저에서는 아무 일도 하지 않아요) */
  if (window.__AI_OFFICE_TEST__) {
    window.__AI_OFFICE_TEST__.renderMarkdown = renderMarkdown;
    window.__AI_OFFICE_TEST__.renderUserText = renderUserText;
    window.__AI_OFFICE_TEST__.findFirstUrl = findFirstUrl;
    window.__AI_OFFICE_TEST__.getModelLabel = getModelLabel;
    window.__AI_OFFICE_TEST__.escapeHtml = escapeHtml;
    window.__AI_OFFICE_TEST__.parseApiError = parseApiError;
    window.__AI_OFFICE_TEST__.AppError = AppError;
    window.__AI_OFFICE_TEST__.stripNamePrefix = stripNamePrefix;
    window.__AI_OFFICE_TEST__.detectMentionedCharacters = detectMentionedCharacters;
    window.__AI_OFFICE_TEST__.needsSmartRouter = needsSmartRouter;
    window.__AI_OFFICE_TEST__.getSoloResponderAfterLastUser = getSoloResponderAfterLastUser;
    window.__AI_OFFICE_TEST__.SMART_ROUTER_SECOND_PERSON_RE = SMART_ROUTER_SECOND_PERSON_RE;
    window.__AI_OFFICE_TEST__.SMART_ROUTER_SYSTEM_PROMPT = SMART_ROUTER_SYSTEM_PROMPT;
    window.__AI_OFFICE_TEST__.resolveRoutingWithHybrid = resolveRoutingWithHybrid;
    window.__AI_OFFICE_TEST__.parseRouterTargets = parseRouterTargets;
    window.__AI_OFFICE_TEST__.isSmartRouterEnabled = isSmartRouterEnabled;
    window.__AI_OFFICE_TEST__.containsCharacterAlias = containsCharacterAlias;
    window.__AI_OFFICE_TEST__.buildLeaderDirectMessages = buildLeaderDirectMessages;
    window.__AI_OFFICE_TEST__.LEADER_DIRECT_SYSTEM_PROMPT = LEADER_DIRECT_SYSTEM_PROMPT;
    window.__AI_OFFICE_TEST__.mentionLabel = mentionLabel;
    window.__AI_OFFICE_TEST__.mentionToastText = mentionToastText;
    window.__AI_OFFICE_TEST__.debateRoleFor = debateRoleFor;
    window.__AI_OFFICE_TEST__.debateStageFor = debateStageFor;
    window.__AI_OFFICE_TEST__.isFinalDebateRound = isFinalDebateRound;
    window.__AI_OFFICE_TEST__.buildDebatePacingBlock = buildDebatePacingBlock;
    window.__AI_OFFICE_TEST__.buildDebateTurnMessages = buildDebateTurnMessages;
    window.__AI_OFFICE_TEST__.buildLeaderSummaryMessages = buildLeaderSummaryMessages;
    window.__AI_OFFICE_TEST__.finalizeCompletion = finalizeCompletion;
    window.__AI_OFFICE_TEST__.streamChat = streamChat;
    window.__AI_OFFICE_TEST__.toggleAllCharacters = toggleAllCharacters;
    window.__AI_OFFICE_TEST__.state = state;
    window.__AI_OFFICE_TEST__.saveMessages = saveMessages;
    window.__AI_OFFICE_TEST__.loadMessages = loadMessages;
    window.__AI_OFFICE_TEST__.startAutoDebate = startAutoDebate;
    window.__AI_OFFICE_TEST__.runDebate = runDebate;
    window.__AI_OFFICE_TEST__.stopAutoDebate = stopAutoDebate;
    window.__AI_OFFICE_TEST__.getDebateRounds = getDebateRounds;
    window.__AI_OFFICE_TEST__.setDebateRounds = setDebateRounds;
    window.__AI_OFFICE_TEST__.normalizeDebateRounds = normalizeDebateRounds;
    window.__AI_OFFICE_TEST__.shuffle = shuffle;
    window.__AI_OFFICE_TEST__.getReplyMode = getReplyMode;
    window.__AI_OFFICE_TEST__.getDebateStyle = getDebateStyle;
    window.__AI_OFFICE_TEST__.setThinking = setThinking;
    window.__AI_OFFICE_TEST__.runChatPipeline = runChatPipeline;
    window.__AI_OFFICE_TEST__.buildSystemPrompt = buildSystemPrompt;
    window.__AI_OFFICE_TEST__.buildContextMessages = buildContextMessages;
    window.__AI_OFFICE_TEST__.toggleVoiceInput = toggleVoiceInput;
    window.__AI_OFFICE_TEST__.voiceState = voiceState;
    window.__AI_OFFICE_TEST__.tonePresetByKey = tonePresetByKey;
    window.__AI_OFFICE_TEST__.defaultToneForKey = defaultToneForKey;
    window.__AI_OFFICE_TEST__.getGlobalTone = getGlobalTone;
    window.__AI_OFFICE_TEST__.getCharTone = getCharTone;
    window.__AI_OFFICE_TEST__.getToneForCharacter = getToneForCharacter;
    window.__AI_OFFICE_TEST__.normalizeMsgFontSize = normalizeMsgFontSize;
    window.__AI_OFFICE_TEST__.msgFontSizePx = msgFontSizePx;
    window.__AI_OFFICE_TEST__.getMsgFontSize = getMsgFontSize;
    window.__AI_OFFICE_TEST__.applyMsgFontSize = applyMsgFontSize;
    window.__AI_OFFICE_TEST__.getSharedBriefBlock = getSharedBriefBlock;
    window.__AI_OFFICE_TEST__.isSharedBriefActive = isSharedBriefActive;
    window.__AI_OFFICE_TEST__.updateSharedBriefBadge = updateSharedBriefBadge;
    window.__AI_OFFICE_TEST__.updateBriefCount = updateBriefCount;
    window.__AI_OFFICE_TEST__.isLeaderDelegateTurn = isLeaderDelegateTurn;
    window.__AI_OFFICE_TEST__.isSmallTalkMessage = isSmallTalkMessage;
    window.__AI_OFFICE_TEST__.parseLeaderDispatch = parseLeaderDispatch;
    window.__AI_OFFICE_TEST__.buildLeaderDispatchMessages = buildLeaderDispatchMessages;
    window.__AI_OFFICE_TEST__.runLeaderDispatch = runLeaderDispatch;
    window.__AI_OFFICE_TEST__.LEADER_DISPATCH_SYSTEM_PROMPT = LEADER_DISPATCH_SYSTEM_PROMPT;
    window.__AI_OFFICE_TEST__.formatLeaderDispatchMessage = formatLeaderDispatchMessage;
    window.__AI_OFFICE_TEST__.getDispatchDisplayText = getDispatchDisplayText;
    window.__AI_OFFICE_TEST__.getMessageDisplayText = getMessageDisplayText;
    window.__AI_OFFICE_TEST__.buildMessageEl = buildMessageEl;
    window.__AI_OFFICE_TEST__.shouldRunDebateSummary = shouldRunDebateSummary;
    /* v1.6.0: 표정/포즈 실시간 전환 + 모바일 키보드 자동 접기 테스트 훅 */
    window.__AI_OFFICE_TEST__.moodState = moodState;
    window.__AI_OFFICE_TEST__.setRoomMood = setRoomMood;
    window.__AI_OFFICE_TEST__.computeMood = computeMood;
    window.__AI_OFFICE_TEST__.refreshMood = refreshMood;
    window.__AI_OFFICE_TEST__.noteStreamingDelta = noteStreamingDelta;
    window.__AI_OFFICE_TEST__.scheduleIdleMotion = scheduleIdleMotion;
    window.__AI_OFFICE_TEST__.stopIdleMotion = stopIdleMotion;
    window.__AI_OFFICE_TEST__.syncIdleVideo = syncIdleVideo;
    window.__AI_OFFICE_TEST__.setupIdleVideo = setupIdleVideo;
    window.__AI_OFFICE_TEST__.isIdleVideoRunning = isIdleVideoRunning;
    window.__AI_OFFICE_TEST__.idleVideoState = idleVideoState;
    window.__AI_OFFICE_TEST__.prefersReducedMotion = prefersReducedMotion;
    window.__AI_OFFICE_TEST__.MOOD_HOLD_MS = MOOD_HOLD_MS;
    window.__AI_OFFICE_TEST__.keyboardState = keyboardState;
    window.__AI_OFFICE_TEST__.syncKeyboardState = syncKeyboardState;
    window.__AI_OFFICE_TEST__.applyKeyboardOpen = applyKeyboardOpen;
    window.__AI_OFFICE_TEST__.isMobileKeyboardLayout = isMobileKeyboardLayout;
    window.__AI_OFFICE_TEST__.isVisualViewportShrunk = isVisualViewportShrunk;
    window.__AI_OFFICE_TEST__.KEYBOARD_BLUR_DELAY_MS = KEYBOARD_BLUR_DELAY_MS;
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
