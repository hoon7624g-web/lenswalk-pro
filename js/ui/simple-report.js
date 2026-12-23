// Unified 3-Stage Single-Scroll Diagnosis & AI Wiki Report View.
// Stage 1: WebforAI 5-Pillar 100-Point Scorecard + Live 6-Bot robots.txt + Top Issues & Intra-Site Conflicts
// Stage 2: Interactive Q&A Bar + Side-by-Side Comparison (A Existing Web vs B 2-Tab AI Wiki / Developer Code)
// Stage 3: 3 Clean CTAs (HTML Save, PDF Print, WebforAI Inquiry) + Developer Export & Expert Links

import { icon, mountIcons } from './icons.js?v=lens6';
import { hostOf, originOf } from '../engine/external.js?v=lens6';
import { buildDataset, buildPage } from '../engine/page.js?v=lens6';
import { suggestQuestions } from '../engine/questions.js?v=lens6';

const fmtKB = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(2)} MB` : `${(b / 1024).toFixed(1)} KB`);
const fmtInt = (n) => Math.round(Number(n) || 0).toLocaleString('ko-KR');

function copyBtnFeedback(text, btn) {
  const orig = btn.textContent;
  Promise.resolve()
    .then(() => navigator.clipboard.writeText(text))
    .then(() => {
      btn.textContent = '복사됨';
      setTimeout(() => (btn.textContent = orig), 1500);
    })
    .catch(() => {
      btn.textContent = '복사 실패';
      setTimeout(() => (btn.textContent = orig), 1500);
    });
}

function openSceneDialog(scenes, startIdx, host) {
  let idx = Math.max(0, Math.min(scenes.length - 1, startIdx));
  const dialog = document.createElement('dialog');
  dialog.className = 'frame-viewer';
  dialog.setAttribute('aria-label', '기존 웹 화면 확대');
  dialog.innerHTML =
    '<div><strong></strong><button type="button" aria-label="닫기">' +
    icon('x', 20) +
    '</button></div><img alt=""/><div><button type="button" aria-label="이전 화면">' +
    icon('chevron-left', 18) +
    '</button><span></span><button type="button" aria-label="다음 화면">' +
    icon('chevron-right', 18) +
    '</button></div>';
  dialog.querySelector('strong').textContent = host || '기존 웹 화면';
  const [close, prev, next] = dialog.querySelectorAll('button');
  const img = dialog.querySelector('img');
  const counter = dialog.querySelector('span');
  const draw = () => {
    const s = scenes[idx];
    img.src = s.image;
    img.alt = s.title || `화면 ${idx + 1}`;
    counter.textContent = `${idx + 1} / ${scenes.length}`;
    prev.disabled = idx === 0;
    next.disabled = idx === scenes.length - 1;
  };
  prev.onclick = () => {
    idx = Math.max(0, idx - 1);
    draw();
  };
  next.onclick = () => {
    idx = Math.min(scenes.length - 1, idx + 1);
    draw();
  };
  close.onclick = () => dialog.close();
  dialog.onclick = (e) => {
    if (e.target === dialog) dialog.close();
  };
  dialog.onclose = () => dialog.remove();
  draw();
  document.body.append(dialog);
  dialog.showModal();
}

function renderScoreStage(state, callbacks) {
  const { scorecard, docA, docB, profile, tokens, isLive } = state;
  const sec = document.createElement('section');
  sec.className = 'sr-stage sr-score-stage';
  sec.id = 'stageScore';

  const sizeA = docA.realLiveBytes || docA.size;
  const sizeB = docB.size;
  const tokA = tokens?.primary?.aRaw || 0;
  const tokB = tokens?.primary?.bRaw || 0;
  const tokDiff = tokens?.primary?.rawReductionPct ?? 0;

  const head = document.createElement('div');
  head.className = 'sr-stage-head';
  head.innerHTML = `
    <div>
      <span class="sr-kicker">STEP 1 · WebforAI 5대 기준 100점 진단</span>
      <h3>AI 검색 친화성 성적표</h3>
    </div>
    <button type="button" class="sr-link-btn" data-act="guide">측정 기준 보기</button>
  `;
  head.querySelector('[data-act="guide"]').onclick = () => callbacks.onOpenGuide?.();
  sec.appendChild(head);

  // Score hero: A vs B
  const hero = document.createElement('div');
  hero.className = 'sr-score-hero';
  hero.innerHTML = `
    <div class="sr-grade-card is-a tone-${scorecard.gradeA.tone}">
      <div class="sr-grade-top">
        <span class="sr-side-tag">A · 기존 웹</span>
        <span class="sr-grade-pill tone-${scorecard.gradeA.tone}">${scorecard.gradeA.label}</span>
      </div>
      <div class="sr-grade-main">
        <span class="sr-grade-letter tone-${scorecard.gradeA.tone}">${scorecard.gradeA.letter}</span>
        <div class="sr-score-num tnum"><strong>${scorecard.totalA}</strong><span>/ 100점</span></div>
      </div>
      <p class="sr-grade-meta tnum">문서 ${fmtKB(sizeA)} · 예상 입력 ${fmtInt(tokA)} 토큰${isLive ? '' : ' · 예시'}</p>
    </div>
    <div class="sr-score-bridge">
      <div class="sr-delta-pill${scorecard.delta >= 0 ? ' up' : ''}">
        ${scorecard.delta >= 0 ? '+' : ''}${scorecard.delta}점 ${scorecard.delta >= 0 ? '향상' : '변화'}
      </div>
      <span class="sr-bridge-arrow" aria-hidden="true">${icon('arrow-right', 20)}</span>
      ${tokDiff > 0 ? `<span class="sr-tok-pill tnum">입력 토큰 ${tokDiff}% 절감</span>` : ''}
    </div>
    <div class="sr-grade-card is-b tone-${scorecard.gradeB.tone}">
      <div class="sr-grade-top">
        <span class="sr-side-tag is-b">${docB.supplied ? 'B · 비교 문서' : 'B · AI 최적화 데이터 위키'}</span>
        <span class="sr-grade-pill tone-${scorecard.gradeB.tone}">${scorecard.gradeB.label}</span>
      </div>
      <div class="sr-grade-main">
        <span class="sr-grade-letter tone-${scorecard.gradeB.tone}">${scorecard.gradeB.letter}</span>
        <div class="sr-score-num tnum"><strong>${scorecard.totalB}</strong><span>/ 100점</span></div>
      </div>
      <p class="sr-grade-meta tnum">문서 ${fmtKB(sizeB)} · 예상 입력 ${fmtInt(tokB)} 토큰${!docB.supplied ? ' · 자동 생성' : ''}</p>
    </div>
  `;
  sec.appendChild(hero);

  // 5-Pillar Horizontal Comparison Bars
  const pillarsWrap = document.createElement('div');
  pillarsWrap.className = 'sr-pillars';
  for (const p of scorecard.pillars) {
    const row = document.createElement('div');
    row.className = 'sr-pillar-row';
    const pctA = Math.round((p.aScore / p.max) * 100);
    const pctB = Math.round((p.bScore / p.max) * 100);
    row.innerHTML = `
      <div class="sr-pillar-top">
        <strong class="sr-pillar-name"></strong>
        <div class="sr-pillar-scores tnum">
          <span class="sr-p-a st-${p.statusA}">기존 ${p.aScore}<small>/${p.max}</small></span>
          <span class="sr-p-arrow" aria-hidden="true">→</span>
          <span class="sr-p-b st-${p.statusB}">${docB.supplied ? '비교' : '위키'} ${p.bScore}<small>/${p.max}</small></span>
        </div>
      </div>
      <div class="sr-bar-pair" aria-hidden="true">
        <div class="sr-bar-track"><div class="sr-bar-fill is-a st-${p.statusA}" style="width:${pctA}%"></div></div>
        <div class="sr-bar-track"><div class="sr-bar-fill is-b" style="width:${pctB}%"></div></div>
      </div>
      <div class="sr-pillar-notes">
        <span class="sr-note-a"></span>
        <span class="sr-note-b"></span>
      </div>
    `;
    row.querySelector('.sr-pillar-name').textContent = p.name;
    row.querySelector('.sr-note-a').textContent = '기존: ' + p.aSummary;
    row.querySelector('.sr-note-b').textContent = (docB.supplied ? '비교: ' : '위키: ') + p.bSummary;
    pillarsWrap.appendChild(row);
  }
  sec.appendChild(pillarsWrap);

  // Live 6-Bot robots.txt Strip (whenever live crawler data was probed)
  if (scorecard.crawler) {
    const c = scorecard.crawler;
    const strip = document.createElement('div');
    strip.className = 'sr-crawler-box';
    const blockedCount = c.blockedBots?.length || 0;
    strip.innerHTML = `
      <div class="sr-crawler-head">
        <strong>실시간 AI 크롤러 접근 점검 (${hostOf(docA.url)})</strong>
        <span class="sr-crawler-state ${blockedCount ? 'is-bad' : 'is-ok'}">${
          blockedCount ? `AI 봇 ${blockedCount}종 차단` : '주요 AI 봇 6종 허용'
        }</span>
      </div>
      <div class="sr-bot-chips"></div>
    `;
    const chips = strip.querySelector('.sr-bot-chips');
    for (const bot of c.bots || []) {
      const chip = document.createElement('span');
      chip.className = `sr-bot-chip ${bot.allowed ? 'ok' : 'bad'}`;
      chip.title = `${bot.label} · ${bot.rule}`;
      chip.textContent = `${bot.name} ${bot.allowed ? '허용' : '차단'}`;
      chips.appendChild(chip);
    }
    for (const [label, ok] of [
      ['sitemap.xml', c.hasSitemap],
      ['llms.txt', c.hasLlms],
    ]) {
      const chip = document.createElement('span');
      chip.className = `sr-bot-chip aux ${ok ? 'ok' : 'muted'}`;
      chip.textContent = `${label} ${ok ? '있음' : '없음'}`;
      chips.appendChild(chip);
    }
    sec.appendChild(strip);
  }

  // Intra-site Numeric / Policy Conflict Spotlight (if detected!)
  if (scorecard.internalConflicts.length) {
    const cBox = document.createElement('div');
    cBox.className = 'sr-conflict-spotlight';
    cBox.innerHTML = `
      <div class="sr-conflict-head">
        ${icon('triangle-alert', 17)}
        <strong>같은 사이트 하위 페이지 간 수치·규정 충돌 ${scorecard.internalConflicts.length}건 감지</strong>
      </div>
      <p class="sr-conflict-lead">공식 페이지끼리 수치가 서로 다르면 AI가 질문마다 엉뚱한 숫자를 인용합니다. 아래 항목의 공식 원문을 통일해 주세요.</p>
      <div class="sr-conflict-list"></div>
    `;
    const list = cBox.querySelector('.sr-conflict-list');
    for (const ic of scorecard.internalConflicts) {
      const row = document.createElement('div');
      row.className = 'sr-conflict-item';
      const subj = document.createElement('strong');
      subj.textContent = ic.subject;
      const vals = document.createElement('div');
      vals.className = 'sr-conflict-vals';
      ic.values.forEach((v, idx) => {
        if (idx > 0) {
          const vs = document.createElement('span');
          vs.className = 'sr-vs';
          vs.textContent = 'vs';
          vals.appendChild(vs);
        }
        const tag = v.url && /^https?:\/\//i.test(v.url) ? document.createElement('a') : document.createElement('span');
        tag.className = 'sr-val-chip';
        if (tag.tagName === 'A') {
          tag.href = v.url;
          tag.target = '_blank';
          tag.rel = 'noopener noreferrer';
        }
        tag.textContent = `${v.label}: ${v.value}`;
        vals.appendChild(tag);
      });
      row.append(subj, vals);
      list.appendChild(row);
    }
    sec.appendChild(cBox);
  }

  // Top Actionable Issues
  if (scorecard.topIssues.length) {
    const issuesBox = document.createElement('div');
    issuesBox.className = 'sr-issues';
    issuesBox.innerHTML = `<div class="sr-sub-title">핵심 개선 포인트 Top ${scorecard.topIssues.length}</div><div class="sr-issue-grid"></div>`;
    const grid = issuesBox.querySelector('.sr-issue-grid');
    for (const item of scorecard.topIssues) {
      const card = document.createElement('div');
      card.className = `sr-issue-card sev-${item.severity}`;
      card.innerHTML = `
        <div class="sr-issue-top">
          <span class="sr-sev-dot" aria-hidden="true"></span>
          <span class="sr-issue-pillar"></span>
        </div>
        <h4></h4>
        <p class="sr-issue-detail"></p>
        <p class="sr-issue-fix"></p>
      `;
      card.querySelector('.sr-issue-pillar').textContent = item.pillar;
      card.querySelector('h4').textContent = item.title;
      card.querySelector('.sr-issue-detail').textContent = item.detail;
      card.querySelector('.sr-issue-fix').textContent = '해결 방법 · ' + item.fix;
      grid.appendChild(card);
    }
    sec.appendChild(issuesBox);
  }

  return sec;
}

function renderAnswerBox(agent, armIndex, onInspect) {
  const box = document.createElement('div');
  box.className = `sr-answer ${armIndex === 1 ? 'is-b' : 'is-a'}`;
  const hasEv = (agent.evidence?.length || 0) > 0;
  box.innerHTML = `
    <div class="sr-ans-head">
      <span class="sr-ans-badge ${hasEv ? 'ok' : 'none'}">${hasEv ? '근거 확인' : '답변 보류'}</span>
      <span class="sr-ans-method"></span>
    </div>
    <div class="sr-ans-text"></div>
    <div class="sr-ans-cites"></div>
  `;
  box.querySelector('.sr-ans-method').textContent = agent.method || '';
  box.querySelector('.sr-ans-text').textContent = agent.answer || '';

  const cites = box.querySelector('.sr-ans-cites');
  const rows = hasEv ? agent.evidence : agent.near || [];
  for (const ev of rows.slice(0, 3)) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'sr-cite-chip';
    const prefix = ev.external ? `${originOf(ev.external)} (${hostOf(ev.external.url)})` : hasEv ? `근거 ${ev.id}행` : `참고 ${ev.id}행`;
    btn.textContent = `${prefix} · ${ev.text.slice(0, 44)}${ev.text.length > 44 ? '…' : ''}`;
    btn.onclick = () => onInspect?.(armIndex, ev.id, armIndex === 1 ? 'source' : 'rows');
    cites.appendChild(btn);
  }
  if (!cites.childElementCount) cites.hidden = true;

  if (agent.warning) {
    const warn = document.createElement('p');
    warn.className = 'sr-ans-warn';
    warn.textContent = agent.warning;
    box.appendChild(warn);
  }
  return box;
}

function renderCompareStage(state, preset, callbacks) {
  const { docA, parsedA, agentA, docB, parsedB, agentB, scenes, simpleUi } = state;
  const sec = document.createElement('section');
  sec.className = 'sr-stage sr-compare-stage';
  sec.id = 'stageCompare';

  const head = document.createElement('div');
  head.className = 'sr-stage-head';
  head.innerHTML = `
    <div>
      <span class="sr-kicker">STEP 2 · 질문 비교 & AI 위키 체험</span>
      <h3>고객 질문으로 기존 웹과 AI 위키를 나란히 비교해 보세요</h3>
    </div>
    <button type="button" id="srPlayBtn" class="sr-play-btn" data-act="play-demo">
      ${icon('play', 15)}<span>8초 시연 재생</span>
    </button>
  `;
  head.querySelector('[data-act="play-demo"]').onclick = () => callbacks.onToggleDemo?.();
  sec.appendChild(head);

  // Interactive Question Bar
  const qaBar = document.createElement('div');
  qaBar.className = 'sr-qa-bar';
  const curQ = agentA?.task || '';
  const suggested =
    preset?.quickTasks ||
    (!docB.supplied && docB.entries ? suggestQuestions(docB, docA.proposed).map((x) => x.q) : null) || [
      '이 페이지의 핵심 운영시간과 마감 조건을 알려 주세요.',
      '대표 전화번호와 위치, 이용 규정을 알려 주세요.',
      '이 페이지의 핵심 내용을 요약해 주세요.',
    ];

  const chipsWrap = document.createElement('div');
  chipsWrap.className = 'sr-q-chips';
  for (const q of suggested.slice(0, 4)) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'sr-q-chip' + (curQ === q ? ' active' : '');
    btn.textContent = q.replace(/\s*근거와 함께 알려 주세요\.$/, '');
    btn.setAttribute('aria-pressed', String(curQ === q));
    btn.onclick = () => callbacks.onAskQuestion?.(q);
    chipsWrap.appendChild(btn);
  }

  const qForm = document.createElement('form');
  qForm.className = 'sr-q-form';
  qForm.innerHTML = `
    <input type="text" class="sr-q-input" maxlength="220" aria-label="직접 질문 입력" placeholder="이 사이트에 궁금한 점을 직접 물어보세요 (예: 주차 무료인가요? 몇 시까지 입장 가능한가요?)" />
    <button type="submit" class="sr-q-submit">질문 비교</button>
  `;
  const qInput = qForm.querySelector('input');
  qInput.value = curQ;
  qForm.onsubmit = (e) => {
    e.preventDefault();
    const val = qInput.value.trim();
    if (val) callbacks.onAskQuestion?.(val);
  };
  qaBar.append(chipsWrap, qForm);
  sec.appendChild(qaBar);

  // Inline 8-Second Interactive Playback Bar (shown when user plays the walkthrough/simulation)
  const playBar = document.createElement('div');
  playBar.id = 'srPlayBar';
  playBar.className = 'sr-play-bar';
  playBar.hidden = true;
  playBar.innerHTML = `
    <div class="sr-play-top">
      <strong id="srPlayHeadline" aria-live="polite">두 문서를 동시에 읽고 있습니다</strong>
      <div class="sr-play-ctrls">
        <span id="srPlayClock" class="tnum">0.0 / 8.0s</span>
        <button type="button" id="srPlaySpeed" title="재생 속도 변경">1×</button>
        <button type="button" id="srPlayClose" aria-label="시연 닫기">${icon('x', 15)}</button>
      </div>
    </div>
    <input type="range" id="srPlaySeek" min="0" max="8000" step="10" value="0" aria-label="8초 시연 재생 위치" />
    <div class="sr-play-meters tnum">
      <div id="srLiveA" class="sr-meter is-a">
        <span class="sr-meter-lbl">A · 기존 웹</span>
        <strong class="sr-meter-sec">0.0초</strong>
        <span class="sr-meter-tok">0 토큰</span>
        <em class="sr-meter-st">대기 중</em>
      </div>
      <div id="srLiveB" class="sr-meter is-b">
        <span class="sr-meter-lbl">${docB.supplied ? 'B · 비교 문서' : 'B · AI 위키'}</span>
        <strong class="sr-meter-sec">0.00초</strong>
        <span class="sr-meter-tok">0 토큰</span>
        <em class="sr-meter-st">대기 중</em>
      </div>
    </div>
  `;
  playBar.querySelector('#srPlaySeek').oninput = (e) => callbacks.onSeekDemo?.(Number(e.target.value));
  playBar.querySelector('#srPlaySpeed').onclick = () => callbacks.onSpeedDemo?.();
  playBar.querySelector('#srPlayClose').onclick = () => callbacks.onStopDemo?.();
  sec.appendChild(playBar);

  // Side-by-Side 2-Column Grid
  const grid = document.createElement('div');
  grid.className = 'sr-compare-grid';

  // Left: A (Existing Web)
  const colA = document.createElement('article');
  colA.className = 'sr-col sr-col-a';
  const evA = agentA.evidence?.[0];
  colA.innerHTML = `
    <div class="sr-col-head">
      <div class="sr-col-title">
        <span class="sr-badge-ltr">A</span>
        <div>
          <h4>기존 웹사이트</h4>
          <span class="sr-col-sub tnum">${hostOf(docA.url)} · ${parsedA.rows.length}행</span>
        </div>
      </div>
      <div class="sr-col-tools">
        <span class="sr-row-pill ${evA ? 'ok' : 'none'}">${evA ? `첫 근거 ${evA.id}행` : '근거 없음'}</span>
        <button type="button" class="sr-mini-btn" data-act="inspect-a">원문</button>
      </div>
    </div>
  `;
  colA.querySelector('[data-act="inspect-a"]').onclick = () => callbacks.onInspect?.(0, evA?.id || null, 'rows');
  colA.appendChild(renderAnswerBox(agentA, 0, callbacks.onInspect));

  const previewA = document.createElement('div');
  previewA.className = 'sr-preview sr-preview-a';
  if (scenes?.length) {
    const idx = Math.max(0, Math.min(scenes.length - 1, simpleUi.sceneIdx || 0));
    const s = scenes[idx];
    previewA.innerHTML = `
      <div class="sr-preview-bar">
        <span id="srShotCounter">화면 캡처 ${idx + 1} / ${scenes.length}</span>
        <div class="sr-preview-nav">
          <button type="button" data-act="prev" ${idx === 0 ? 'disabled' : ''}>이전</button>
          <button type="button" data-act="next" ${idx === scenes.length - 1 ? 'disabled' : ''}>다음</button>
          <button type="button" data-act="zoom">크게 보기</button>
        </div>
      </div>
      <div class="sr-shot-frame" id="srShotFrameA">
        <div class="sr-shot-stage" id="srShotStageA">
          <img id="srShotImgA" src="${s.image}" alt="${s.title || '기존 웹 캡처'}" loading="lazy" />
          <div class="sr-bbox" id="srShotBoxA" hidden></div>
          <div class="sr-scan" id="srShotScanA" hidden></div>
        </div>
      </div>
    `;
    previewA.querySelector('[data-act="prev"]').onclick = () => callbacks.onSceneChange?.(idx - 1);
    previewA.querySelector('[data-act="next"]').onclick = () => callbacks.onSceneChange?.(idx + 1);
    previewA.querySelector('[data-act="zoom"]').onclick = () => {
      if (callbacks.onEnlargeStage?.()) return;
      openSceneDialog(scenes, idx, hostOf(docA.url));
    };
  } else {
    previewA.innerHTML = `
      <div class="sr-preview-bar">
        <span>원문 텍스트 미리보기 (${parsedA.rows.length}행)</span>
        ${state.captureIssue ? '<button type="button" data-act="retry-shot">화면 캡처 재시도</button>' : ''}
      </div>
      <div class="sr-text-excerpt"></div>
    `;
    const ex = previewA.querySelector('.sr-text-excerpt');
    for (const row of parsedA.rows.slice(0, 12)) {
      const line = document.createElement('div');
      line.className = 'sr-excerpt-row' + (evA?.id === row.id ? ' hit' : '');
      line.innerHTML = `<small class="tnum">${String(row.id).padStart(2, '0')}</small><span></span>`;
      line.querySelector('span').textContent = row.text;
      ex.appendChild(line);
    }
    const retry = previewA.querySelector('[data-act="retry-shot"]');
    if (retry) retry.onclick = () => callbacks.onCaptureLive?.();
  }
  colA.appendChild(previewA);

  // Right: B (Auto-generated AI Wiki — ONLY 2 tabs!)
  const colB = document.createElement('article');
  colB.className = 'sr-col sr-col-b';
  const evB = agentB.evidence?.[0];
  const activeTab = docB.supplied ? 'code' : simpleUi.bTab || 'wiki';
  colB.innerHTML = `
    <div class="sr-col-head">
      <div class="sr-col-title">
        <span class="sr-badge-ltr is-b">B</span>
        <div>
          <h4>${docB.supplied ? '비교 대상 웹페이지' : 'AI 최적화 데이터 위키'}</h4>
          <span class="sr-col-sub tnum">${docB.supplied ? hostOf(docB.url) : `순수 HTML · ${parsedB.rows.length}행`}</span>
        </div>
      </div>
      <div class="sr-col-tools">
        <span class="sr-row-pill ${evB ? 'ok' : 'none'}">${evB ? `첫 근거 ${evB.id}행` : '근거 없음'}</span>
        ${
          !docB.supplied
            ? `<div class="sr-tab-switch" role="tablist" aria-label="AI 위키 보기 방식">
                <button type="button" role="tab" data-tab="wiki" class="${activeTab === 'wiki' ? 'active' : ''}" aria-selected="${activeTab === 'wiki'}">AI 최적화 홈페이지</button>
                <button type="button" role="tab" data-tab="code" class="${activeTab === 'code' ? 'active' : ''}" aria-selected="${activeTab === 'code'}">개발자 코드</button>
              </div>`
            : ''
        }
      </div>
    </div>
  `;
  for (const btn of colB.querySelectorAll('[data-tab]')) {
    btn.onclick = () => callbacks.onBTabChange?.(btn.dataset.tab);
  }
  colB.appendChild(renderAnswerBox(agentB, 1, callbacks.onInspect));

  const previewB = document.createElement('div');
  previewB.className = 'sr-preview sr-preview-b';

  if (activeTab === 'wiki' && !docB.supplied) {
    const html = buildPage(docB);
    previewB.innerHTML = `
      <div class="sr-preview-bar">
        <span>JavaScript 없는 순수 HTML 위키</span>
        <div class="sr-preview-nav">
          <button type="button" data-act="lineage">줄별 출처 대조</button>
          <button type="button" data-act="dl-html">HTML 저장</button>
        </div>
      </div>
      <iframe class="sr-wiki-frame" title="AI 최적화 데이터 위키 미리보기" sandbox="allow-popups"></iframe>
    `;
    previewB.querySelector('iframe').srcdoc = html.replace('<head>', '<head>\n<base target="_blank">');
    previewB.querySelector('[data-act="lineage"]').onclick = () => callbacks.onInspect?.(1, evB?.id || null, 'source');
    previewB.querySelector('[data-act="dl-html"]').onclick = () => callbacks.onDownloadHtml?.();
  } else {
    const codeKind = docB.supplied ? 'raw' : simpleUi.codeKind || 'jsonld';
    const payloads = docB.supplied
      ? { raw: { label: docB.format || '원문', text: docB.raw, file: `compare-${hostOf(docB.url)}.txt` } }
      : {
          jsonld: { label: 'JSON-LD', text: docB.jsonLdString || '', file: `schema-${hostOf(docB.url)}.jsonld` },
          llms: { label: 'llms.txt', text: docB.llmsTxt || '', file: `llms-${hostOf(docB.url)}.txt` },
          dataset: {
            label: 'dataset.json',
            text: JSON.stringify(buildDataset(docB), null, 2),
            file: `webforai-${hostOf(docB.url)}-dataset.json`,
          },
        };
    const active = payloads[codeKind] || Object.values(payloads)[0];
    previewB.innerHTML = `
      <div class="sr-preview-bar">
        <div class="sr-code-pills"></div>
        <div class="sr-preview-nav">
          <button type="button" data-act="copy">복사</button>
          <button type="button" data-act="save">저장</button>
        </div>
      </div>
      <pre class="sr-code-pre"></pre>
    `;
    const pills = previewB.querySelector('.sr-code-pills');
    for (const [k, item] of Object.entries(payloads)) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'sr-code-pill' + (k === codeKind ? ' active' : '');
      b.textContent = item.label;
      b.onclick = () => callbacks.onCodeKindChange?.(k);
      pills.appendChild(b);
    }
    previewB.querySelector('.sr-code-pre').textContent = active.text;
    previewB.querySelector('[data-act="copy"]').onclick = (e) => copyBtnFeedback(active.text, e.currentTarget);
    previewB.querySelector('[data-act="save"]').onclick = () => {
      if (codeKind === 'jsonld') callbacks.onDownloadJsonLd?.();
      else if (codeKind === 'llms') callbacks.onDownloadLlms?.();
      else if (codeKind === 'dataset') callbacks.onDownloadDataset?.();
      else callbacks.onDownloadRaw?.(active.file, active.text);
    };
  }
  colB.appendChild(previewB);

  grid.append(colA, colB);
  sec.appendChild(grid);
  return sec;
}

function renderActionStage(state, callbacks) {
  const { docB } = state;
  const sec = document.createElement('section');
  sec.className = 'sr-stage sr-action-stage';
  sec.id = 'stageAction';
  sec.innerHTML = `
    <div class="sr-stage-head">
      <div>
        <span class="sr-kicker">STEP 3 · 바로 활용하기</span>
        <h3>만들어진 AI 위키와 진단 리포트를 지금 바로 내려받으세요</h3>
      </div>
    </div>
    <div class="sr-cta-row">
      ${
        !docB.supplied
          ? `<button type="button" class="sr-cta sr-cta-primary" data-act="html">
              ${icon('download', 18)}
              <span><strong>AI 위키 HTML 저장</strong><small>자바스크립트 없는 단독 홈페이지</small></span>
            </button>`
          : ''
      }
      <button type="button" class="sr-cta sr-cta-outline" data-act="pdf">
        ${icon('file-text', 18)}
        <span><strong>진단 리포트 PDF 저장</strong><small>100점 성적표 · 개선 포인트 인쇄</small></span>
      </button>
      <button type="button" class="sr-cta sr-cta-accent" data-act="contact">
        ${icon('arrow-up-right', 18)}
        <span><strong>WebforAI 심층 진단 문의</strong><small>5대 AI 플랫폼 실제 인용 실측</small></span>
      </button>
    </div>
    <div class="sr-sub-actions">
      <details class="sr-dev-drop">
        <summary>개발자용 파일 내려받기 ${icon('chevron-down', 14)}</summary>
        <div class="sr-dev-links">
          ${!docB.supplied ? '<button type="button" data-act="dataset">dataset.json</button>' : ''}
          ${!docB.supplied ? '<button type="button" data-act="llms">llms.txt</button>' : ''}
          ${!docB.supplied ? '<button type="button" data-act="jsonld">schema.jsonld</button>' : ''}
          <button type="button" data-act="fulljson">전체 진단 JSON</button>
        </div>
      </details>
      <div class="sr-power-links">
        <button type="button" data-act="expert">전문가 5모드 상세 분석 ${icon('arrow-right', 14)}</button>
        <button type="button" data-act="lab">AI 고객 실험실 ${icon('arrow-right', 14)}</button>
      </div>
    </div>
    <p class="sr-footnote">
      본 100점 성적표는 공개 HTML·robots.txt·JSON-LD·규칙 기반 질문 검색 결과를 바탕으로 자동 산출되며, 실제 AI 검색 플랫폼의 노출 순위를 보장하지 않습니다. 입력 토큰은 추정치입니다.
    </p>
  `;

  const bind = (act, fn) => {
    const el = sec.querySelector(`[data-act="${act}"]`);
    if (el) el.onclick = () => fn?.();
  };
  bind('html', callbacks.onDownloadHtml);
  bind('pdf', callbacks.onPrint);
  bind('contact', callbacks.onOpenContact);
  bind('dataset', callbacks.onDownloadDataset);
  bind('llms', callbacks.onDownloadLlms);
  bind('jsonld', callbacks.onDownloadJsonLd);
  bind('fulljson', callbacks.onDownloadFullJson);
  bind('expert', callbacks.onOpenExpert);
  bind('lab', callbacks.onOpenLab);

  return sec;
}

export function renderSimpleReport(state, preset, callbacks) {
  const wrap = document.createElement('div');
  wrap.className = 'front-wrap sr-wrap';

  if (!state.docA || !state.docB || !state.scorecard) return wrap;

  const { docA, docB, profile, isLive } = state;
  const totalFacts = (docB.entries?.length || 0) + (docB.external?.length || 0);
  const sourceUrls = new Set([docA.url, ...(docB.external || []).map((e) => e.source?.url)].filter(Boolean));

  // Header summary strip
  const top = document.createElement('div');
  top.className = 'sr-header';
  top.innerHTML = `
    <div class="sr-header-main">
      <div class="sr-header-badges">
        <span class="sr-mode-pill ${isLive ? 'is-live' : ''}">${isLive ? '실시간 URL 진단' : `예시 체험 · ${preset?.industry || profile.categoryKo}`}</span>
        <span class="sr-cat-pill">${profile.categoryKo}</span>
        ${docA.checkedAt ? `<span class="sr-date-pill">확인일 ${docA.checkedAt}</span>` : ''}
      </div>
      <h2 id="simpleResultTitle" tabindex="-1"></h2>
      <div class="sr-header-meta">
        <a class="sr-host-link" target="_blank" rel="noopener noreferrer"></a>
        <span class="tnum">· 정리 사실 ${totalFacts}건 · 참조 출처 ${sourceUrls.size}곳</span>
      </div>
    </div>
    <div class="sr-header-actions">
      <button type="button" class="sr-top-btn" data-act="pdf">${icon('file-text', 15)} PDF 저장</button>
      ${!docB.supplied ? `<button type="button" class="sr-top-btn primary" data-act="html">${icon('download', 15)} AI 위키 저장</button>` : ''}
    </div>
  `;
  top.querySelector('h2').textContent = profile.name;
  const hostA = top.querySelector('.sr-host-link');
  hostA.href = docA.url;
  hostA.textContent = hostOf(docA.url) + ' ↗';
  top.querySelector('[data-act="pdf"]').onclick = () => callbacks.onPrint?.();
  const topHtml = top.querySelector('[data-act="html"]');
  if (topHtml) topHtml.onclick = () => callbacks.onDownloadHtml?.();
  wrap.appendChild(top);

  if (state.liveNotes?.length) {
    const notes = document.createElement('ul');
    notes.className = 'sr-live-notes';
    for (const n of state.liveNotes) {
      const li = document.createElement('li');
      li.textContent = n;
      notes.appendChild(li);
    }
    wrap.appendChild(notes);
  }

  wrap.appendChild(renderScoreStage(state, callbacks));
  wrap.appendChild(renderCompareStage(state, preset, callbacks));
  wrap.appendChild(renderActionStage(state, callbacks));

  mountIcons(wrap);
  return wrap;
}
