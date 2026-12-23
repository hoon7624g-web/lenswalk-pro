// Unified 3-Stage Single-Scroll Diagnosis & AI Wiki Report View.
// Stage 1: document form and structure check (4 pillars, 100 points) + live robots.txt check + top issues & intra-site conflicts
// Stage 2: Interactive Q&A Bar + Side-by-Side Comparison (A Existing Web vs B 2-Tab AI Wiki / Developer Code)
// Stage 3: 3 Clean CTAs (HTML Save, PDF Print, WebforAI Inquiry) + Developer Export & Expert Links

import { icon, mountIcons } from './icons.js?v=lens6';
import { hostOf, originOf } from '../engine/external.js?v=lens6';
import { botsByRole } from '../engine/crawler.js?v=lens6';
import { buildDataset, buildPage } from '../engine/page.js?v=lens6';
import { describeQuestionPipeline, suggestQuestions } from '../engine/questions.js?v=lens6';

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
  // Size and tokens of B are those of the scored document, the saved HTML for a generated wiki.
  const sizeB = scorecard.measuredB.size;
  const tokA = tokens?.primary?.aRaw || 0;
  const tokB = scorecard.measuredB.tokens;
  const tokDiff = tokA ? Math.round(((tokA - tokB) / tokA) * 1000) / 10 : 0;

  const head = document.createElement('div');
  head.className = 'sr-stage-head';
  head.innerHTML = `
    <div>
      <span class="sr-kicker">STEP 1 · 문서 형식·구조 점검 100점 + AI 검색 봇 접근 별도 점검</span>
      <h3>문서 형식·구조 점검표 (A/B 동일 기준)</h3>
    </div>
    <button type="button" class="sr-link-btn" data-act="guide">측정 기준 보기</button>
  `;
  head.querySelector('[data-act="guide"]').onclick = () => callbacks.onOpenGuide?.();
  sec.appendChild(head);

  const scope = document.createElement('p');
  scope.className = 'sr-score-scope';
  scope.textContent =
    '이 점수는 문서를 기계가 읽기 쉬운 형식과 구조로 만들었는지 봅니다. AI 답변의 정확도나 검색 노출을 뜻하지 않습니다. ' +
    (docB.supplied ? 'B는 입력한 비교 문서를 채점합니다.' : 'B는 실제로 저장되는 위키 HTML을 기존 웹과 같은 규칙으로 채점합니다.');
  sec.appendChild(scope);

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
      <p class="sr-grade-meta tnum">${docB.supplied ? '문서' : '저장 HTML'} ${fmtKB(sizeB)} · 예상 입력 ${fmtInt(tokB)} 토큰${!docB.supplied ? ' · 자동 생성' : ''}</p>
    </div>
  `;
  sec.appendChild(hero);

  // Horizontal comparison bars, one per pillar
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
    if (p.basis) {
      const basis = document.createElement('p');
      basis.className = 'sr-pillar-basis';
      basis.textContent = p.basis;
      row.querySelector('.sr-pillar-top').after(basis);
    }
    row.querySelector('.sr-note-a').textContent = '기존: ' + p.aSummary;
    row.querySelector('.sr-note-b').textContent = (docB.supplied ? '비교: ' : '위키: ') + p.bSummary;
    pillarsWrap.appendChild(row);
  }
  sec.appendChild(pillarsWrap);

  // Separate Server Crawler Gate (never awards fake points to unpublished draft B or unmeasured presets)
  const gate = scorecard.crawlerGate;
  if (gate) {
    const gateBox = document.createElement('div');
    gateBox.className = `sr-gate-row st-${gate.a.status}`;
    gateBox.innerHTML = `
      <div class="sr-gate-top">
        <strong>AI 검색 봇 접근 (별도 점검 · 문서 100점과 분리)</strong>
        <span class="sr-gate-pill st-${gate.a.status}">${
          gate.a.status === 'fail'
            ? `AI 검색 봇 차단 (${gate.a.blockedCount}종)`
            : gate.a.status === 'pass'
              ? 'AI 검색 봇 허용'
              : gate.a.status === 'warn'
                ? '일부 보완 필요'
                : '실시간 URL 입력 시 점검'
        }</span>
      </div>
      <div class="sr-pillar-notes">
        <span class="sr-note-a"></span>
        <span class="sr-note-b"></span>
      </div>
    `;
    gateBox.querySelector('.sr-note-a').textContent = '기존 웹: ' + gate.a.summary;
    gateBox.querySelector('.sr-note-b').textContent = (docB.supplied ? '비교 웹: ' : '위키 B: ') + gate.b.summary;
    sec.appendChild(gateBox);
  }

  // Live robots.txt strip, search bots first (whenever live crawler data was probed)
  if (scorecard.crawler) {
    const c = scorecard.crawler;
    const strip = document.createElement('div');
    strip.className = 'sr-crawler-box';
    const { search, training, blockedSearch, blockedTraining } = botsByRole(c);
    strip.innerHTML = `
      <div class="sr-crawler-head">
        <strong>실시간 AI 크롤러 접근 점검 (${hostOf(docA.url)})</strong>
        <span class="sr-crawler-state ${blockedSearch.length ? 'is-bad' : 'is-ok'}">${
          blockedSearch.length ? `AI 검색 봇 ${blockedSearch.length}종 차단` : `AI 검색 봇 ${search.length}종 허용`
        }</span>
      </div>
      <div class="sr-bot-chips"></div>
    `;
    const chips = strip.querySelector('.sr-bot-chips');
    for (const bot of [...search, ...training]) {
      const forTraining = bot.role === 'training';
      const chip = document.createElement('span');
      chip.className = `sr-bot-chip ${bot.allowed ? 'ok' : forTraining ? 'muted' : 'bad'}`;
      chip.title = [bot.label, bot.rule].filter(Boolean).join(' · ');
      chip.textContent = `${bot.name} ${bot.allowed ? '허용' : '차단'}${forTraining ? ' (학습용)' : ''}`;
      chips.appendChild(chip);
    }
    const smChip = document.createElement('span');
    smChip.className = `sr-bot-chip aux ${c.hasSitemap ? 'ok' : 'muted'}`;
    smChip.textContent = `sitemap.xml ${c.hasSitemap ? '있음' : '없음'}`;
    chips.appendChild(smChip);

    const llmsChip = document.createElement('span');
    llmsChip.className = 'sr-bot-chip aux muted';
    llmsChip.title = 'Google 공식 안내에 따라 llms.txt는 검색 배점에서 제외하며 참고 정보로만 표시합니다.';
    llmsChip.textContent = `llms.txt ${c.hasLlms ? '있음' : '없음'} (참고 · 배점 제외)`;
    chips.appendChild(llmsChip);
    if (blockedTraining.length) {
      const note = document.createElement('p');
      note.className = 'sr-crawler-note';
      note.textContent = `안내 · ${blockedTraining.map((b) => b.name).join(', ')}은 모델 학습 등에 쓰이는 봇입니다. 이 봇만 차단해도 AI 검색 수집과는 별개이므로 감점하지 않습니다.`;
      strip.appendChild(note);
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
      <span class="sr-kicker">STEP 2 · 질문 비교 &amp; For Human / For Agent 체험</span>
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

  // Transparent 3-step Question Extraction & Filtering Pipeline (differentiation vs black-box competitors)
  if (!docB.supplied && docB.entries) {
    const suggestedMeta = suggestQuestions(docB, docA.proposed);
    const pipe = describeQuestionPipeline(docB, suggestedMeta);
    if (pipe.length) {
      const pipeDetails = document.createElement('details');
      pipeDetails.className = 'sr-pipe-drop';
      pipeDetails.innerHTML = `<summary>${icon('list-filter', 14)}<span>이 사이트의 AI 예상 질문 추출·필터링 3단계 과정 보기</span></summary><ol class="sr-pipe-list"></ol>`;
      const ol = pipeDetails.querySelector('.sr-pipe-list');
      for (const item of pipe) {
        const li = document.createElement('li');
        const st = document.createElement('strong');
        st.textContent = item.step;
        const sp = document.createElement('span');
        sp.textContent = item.detail;
        li.append(st, sp);
        ol.appendChild(li);
      }
      qaBar.appendChild(pipeDetails);
    }
  }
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
            ? `<div class="sr-tab-switch" role="tablist" aria-label="For Human / For Agent 보기 전환">
                <button type="button" role="tab" data-tab="wiki" class="${activeTab === 'wiki' ? 'active' : ''}" aria-selected="${activeTab === 'wiki'}">For Human · 위키</button>
                <button type="button" role="tab" data-tab="code" class="${activeTab === 'code' ? 'active' : ''}" aria-selected="${activeTab === 'code'}">For Agent · 기계 데이터</button>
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
          markdown: {
            label: 'Markdown 원문',
            text: docB.raw || '',
            file: `webforai-${hostOf(docB.url)}.md`,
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

function renderPreIndexStage(state, callbacks) {
  const { preIndex, docB, parsedA, parsedB, scorecard } = state;
  const sec = document.createElement('section');
  sec.className = 'sr-stage sr-preindex-stage';
  sec.id = 'stagePreIndex';
  if (!preIndex) return sec;

  const ansN = Math.max(1, preIndex.answerableCount);
  const unN = preIndex.unanswerableCount;
  const topicN = preIndex.topicCount || 10;
  const varN = preIndex.variantCount || 10;
  const hitPctA = Math.round((preIndex.scores[0] / ansN) * 100);
  const hitPctB = Math.round((preIndex.scores[1] / ansN) * 100);
  const top1PctA = Math.round((preIndex.top1[0] / ansN) * 100);
  const top1PctB = Math.round((preIndex.top1[1] / ansN) * 100);
  const curLimit = preIndex.limit || 0;
  const { bWins = 0, ties = 0, aWins = 0 } = preIndex.breakdown || {};
  const hasExtra = (preIndex.bExtraCount || 0) > 0;

  const head = document.createElement('div');
  head.className = 'sr-stage-head';
  head.innerHTML = `
    <div>
      <span class="sr-kicker">STEP 3 · 규칙 기반 사전 검증 (Pre-Index Rule Check)</span>
      <h3>핵심 주제 ${topicN}개 × ${varN}가지 표현 (${ansN}조합) + 답 없는 질문 ${unN}건 대조</h3>
    </div>
    <div class="sr-bench-controls">
      <div class="sr-tab-switch" role="group" aria-label="사전 검증 판독 범위">
        <button type="button" data-limit="0" class="${curLimit === 0 ? 'active' : ''}" aria-pressed="${curLimit === 0}">문서 전체</button>
        <button type="button" data-limit="20" class="${curLimit === 20 ? 'active' : ''}" aria-pressed="${curLimit === 20}">상위 20구절</button>
      </div>
      <button type="button" class="sr-link-btn" data-act="open-lab">AI 실험실에서 상세 보기 →</button>
    </div>
  `;
  for (const b of head.querySelectorAll('[data-limit]')) {
    b.onclick = () => callbacks.onBenchmarkLimitChange?.(Number(b.dataset.limit));
  }
  head.querySelector('[data-act="open-lab"]').onclick = () => callbacks.onOpenLab?.();
  sec.appendChild(head);

  // Explicit comparison condition disclosure (Aggregation vs Same-Content Formatting)
  const condBox = document.createElement('div');
  condBox.className = `sr-cond-box ${hasExtra ? 'is-extra' : 'is-same'}`;
  condBox.innerHTML = hasExtra
    ? `<strong>비교 조건 안내 (정보 통합 포함):</strong> 기존 웹(A)은 메인 1페이지만, 위키(B)는 공식 하위 페이지·외부 출처 <strong>${preIndex.bExtraCount}건</strong>을 합친 상태입니다. 아래 정답 수 차이는 '형식 변환'만이 아니라 <strong>'흩어진 정보를 한곳에 모은 효과'</strong>가 크게 반영된 결과입니다.`
    : `<strong>비교 조건 안내 (동일 본문 비교):</strong> 기존 웹(A)과 위키(B)의 본문 정보량이 동일합니다. 문서 전체를 읽으면 규칙 기반 정답 수가 동점으로 나올 수 있으며, 구조화 차이는 <strong>'상위 20구절 제한'·문서 경량화·토큰 절감</strong>에서 주로 나타납니다.`;
  sec.appendChild(condBox);

  // 4 Quantitative Pre-Index Metric Cards
  const kpis = document.createElement('div');
  kpis.className = 'sr-bench-kpis tnum';
  const sameHit = preIndex.scores[0] === preIndex.scores[1];
  const sameTop1 = preIndex.top1[0] === preIndex.top1[1];
  kpis.innerHTML = `
    <div class="sr-bench-kpi">
      <span>답변 근거 확인 (${topicN}주제 · ${ansN}조합)</span>
      <strong><em class="${sameHit ? 'is-ok-neutral' : 'is-a'}">${preIndex.scores[0]}</em> → <em class="is-b">${preIndex.scores[1]}건</em></strong>
      <small>기본 주제 ${preIndex.topicScores?.[0] ?? '-'}/${topicN} → ${preIndex.topicScores?.[1] ?? '-'}/${topicN} · ${hitPctA}% → ${hitPctB}%</small>
    </div>
    <div class="sr-bench-kpi">
      <span>1위 근거 적중률 (Top-1)</span>
      <strong><em class="${sameTop1 ? 'is-ok-neutral' : 'is-a'}">${preIndex.top1[0]}</em> → <em class="is-b">${preIndex.top1[1]}건</em></strong>
      <small>기존 ${top1PctA}% → 위키 ${top1PctB}% (자체 검색 규칙 기준)</small>
    </div>
    <div class="sr-bench-kpi">
      <span>답 없는 질문 정상 보류</span>
      <strong><em class="${preIndex.refusal[0] === unN ? 'is-ok-neutral' : 'is-a'}">${preIndex.refusal[0]}/${unN}</em> → <em class="is-b">${preIndex.refusal[1]}/${unN}건</em></strong>
      <small>문서에 없는 정보는 추측하지 않고 보류</small>
    </div>
    <div class="sr-bench-kpi">
      <span>문서 경량화 · 검색 속도</span>
      <strong><em class="is-b">${preIndex.metrics.byteReductionPct > 0 ? '-' + preIndex.metrics.byteReductionPct + '%' : preIndex.metrics.byteReductionPct + '%'}</em></strong>
      <small>중앙값 ${preIndex.metrics.medianMs[0]}ms → ${preIndex.metrics.medianMs[1]}ms · ${preIndex.metrics.rows[0]}→${preIndex.metrics.rows[1]}행</small>
    </div>
  `;
  sec.appendChild(kpis);

  // Unbiased representative cases with full outcome distribution (bWins / ties / aWins)
  if (preIndex.highlights.length) {
    const listWrap = document.createElement('div');
    listWrap.className = 'sr-bench-cases';
    listWrap.innerHTML = `
      <div class="sr-cases-head">
        <span class="sr-sub-title" style="margin:0">기본 ${topicN}개 주제 대조 결과 (클릭 시 STEP 2에서 바로 확인)</span>
        <span class="sr-dist-pill tnum">위키 우세 ${bWins} · 동점 ${ties} · 기존 우세 ${aWins}</span>
      </div>
      <div class="sr-case-list"></div>
    `;
    const list = listWrap.querySelector('.sr-case-list');
    const stLabel = (st, top1) => (st === 'hit' ? (top1 ? '1위 근거 확인' : '근거 확인') : st === 'part' ? '부분 확인' : '근거 누락');
    for (const h of preIndex.highlights) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sr-case-row';
      btn.innerHTML = `
        <span class="sr-case-q"></span>
        <span class="sr-case-badges">
          <em class="sr-case-pill ${h.aStatus === 'hit' ? 'ok' : 'miss'}">기존: ${stLabel(h.aStatus, h.aTop1)}</em>
          <span aria-hidden="true">→</span>
          <em class="sr-case-pill ${h.bStatus === 'hit' ? 'ok' : 'miss'}">위키: ${stLabel(h.bStatus, h.bTop1)}</em>
          ${h.outcome === 'tie' ? '<em class="sr-case-pill tie">동점</em>' : ''}
        </span>
      `;
      btn.querySelector('.sr-case-q').textContent = h.question;
      btn.onclick = () => callbacks.onJumpToQuestion?.(h.question);
      list.appendChild(btn);
    }
    sec.appendChild(listWrap);
  }

  // Grounded External Evidence & What NOT to Claim
  const scopeNote = document.createElement('div');
  scopeNote.className = 'sr-scope-note';
  scopeNote.innerHTML = `
    <strong>이 수치의 해석 기준 및 외부 공식 근거</strong>
    <ul>
      <li><strong>사전 규칙 검증의 한계:</strong> 위 결과는 Lenswalk 자체 검색 규칙의 측정값이며, 실제 상용 AI(ChatGPT·Claude·Gemini)의 답변 정확도나 검색 색인 보장을 뜻하지 않습니다.</li>
      <li><strong>JS 없는 본문 근거:</strong> 주요 AI 크롤러 다수가 자바스크립트를 실행하지 않는다는 조사 결과가 있습니다 (<a href="https://vercel.com/blog/the-rise-of-the-ai-crawler" target="_blank" rel="noopener noreferrer">Vercel AI 크롤러 조사, 2024 ↗</a>).</li>
      <li><strong>출처·수치 명시 근거:</strong> 인용·통계 정보를 보강할 때 생성형 검색 가시성이 높아진다는 연구 보고가 있습니다 (<a href="https://arxiv.org/abs/2311.09735" target="_blank" rel="noopener noreferrer">GEO 논문 arXiv:2311.09735 ↗</a> · 분야별 편차 존재).</li>
      <li><strong>주의할 주장 (Google 공식 안내):</strong> <a href="https://developers.google.com/search/docs/appearance/ai-features" target="_blank" rel="noopener noreferrer">Google AI 기능 안내 ↗</a>는 AI용 별도 파일이나 <code>llms.txt</code>가 불필요(<code>llms.txt</code> 무시)하다고 밝힙니다. 따라서 <code>For Agent</code> 뷰와 <code>llms.txt</code>는 구조 시연·에이전트 연동 보조 도구이며, 검색 노출 증가 근거로 주장하지 않습니다.</li>
      <li><strong>색인 후 실측 방법:</strong> 배포 후 실제 AI 검색 노출·클릭은 사이트 소유자 권한으로 <a href="https://developers.google.com/search/blog/2026/12/search-generative-ai-insights" target="_blank" rel="noopener noreferrer">Google Search Console AI 보고서 ↗</a>에서 확인할 수 있습니다.</li>
    </ul>
  `;
  sec.appendChild(scopeNote);

  // 5 Design Principles (grounded without overclaiming)
  const snrA = Math.round(parsedA?.telemetry?.htmlSignalPct || 0);
  const snrB = scorecard?.measuredB?.signalPct ?? Math.round(parsedB?.telemetry?.htmlSignalPct || 0);
  const intCount = scorecard?.internalConflicts?.length || 0;
  const extCount = scorecard?.externalConflicts?.length || 0;

  const rationale = document.createElement('div');
  rationale.className = 'sr-rationale';
  rationale.innerHTML = `
    <div class="sr-sub-title">적용된 5가지 정리 원칙</div>
    <div class="sr-principle-grid">
      <div class="sr-principle">
        <b>01 잡음 제거 · 본문 집중</b>
        <p>메뉴·푸터 ${docB.removedRows || 0}행을 제거해 본문 비율을 ${snrA}% → ${snrB}%로 정리했습니다.</p>
      </div>
      <div class="sr-principle">
        <b>02 항목 원자화 · 조건 분리</b>
        <p>영업시간·입장 마감·연령·요금 조건을 한 문장에 뭉치지 않고 개별 항목으로 분리했습니다.</p>
      </div>
      <div class="sr-principle">
        <b>03 상충 수치 투명 표기</b>
        <p>내부 충돌 ${intCount}건·외부 상충 ${extCount}건을 감추지 않고 출처 대조·공식 우선으로 표기했습니다.</p>
      </div>
      <div class="sr-principle">
        <b>04 JS 없는 순수 HTML</b>
        <p>자바스크립트 없이 본문을 바로 읽히게 하고, 시연·연동용 For Human / For Agent 전환을 제공합니다.</p>
      </div>
      <div class="sr-principle">
        <b>05 미확인 질문 보류 원칙</b>
        <p>문서에 없는 질문(${unN}건 시험)은 억지 답변 대신 보류해 오안내 위험을 줄입니다.</p>
      </div>
    </div>
  `;
  sec.appendChild(rationale);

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
        <span class="sr-kicker">STEP 4 · WebforAI 표준 구축 공정 &amp; 바로 활용하기</span>
        <h3>맞춤 외주가 아닌 4단계 표준 공정으로 AI 세컨드 홈페이지를 구축합니다</h3>
      </div>
    </div>
    <ol class="sr-process-strip">
      <li><span>01</span><strong>문서 형식·구조 사전 점검</strong><small>AI 검색 봇 차단·내부 수치 충돌·판독 구조 자동 점검</small></li>
      <li><span>02</span><strong>AI 위키 · API 자동 구축</strong><small>JS 없는 순수 HTML + JSON-LD 세컨드 홈페이지</small></li>
      <li><span>03</span><strong>사전 A/B 비교 검증</strong><small>규칙 기반 대조 + 실제 AI 3조건 비교로 근거 확인</small></li>
      <li><span>04</span><strong>배포 · Search Console 추적</strong><small>원문 변경 갱신 및 색인 후 AI 노출·클릭 실측</small></li>
    </ol>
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
        <span><strong>진단 리포트 PDF 저장</strong><small>형식·구조 점검표 · 개선 포인트 인쇄</small></span>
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
      본 형식·구조 점검표는 공개 HTML·JSON-LD·규칙 기반 질문 검색 결과를 바탕으로 자동 산출됩니다. AEO 항목은 근거 행이 반환됐는지만 세며 정답 여부는 채점하지 않습니다. 실제 AI 검색 플랫폼의 답변 정확도나 노출 순위를 보장하지 않습니다. 입력 토큰은 추정치입니다.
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
  wrap.appendChild(renderPreIndexStage(state, callbacks));
  wrap.appendChild(renderActionStage(state, callbacks));

  mountIcons(wrap);
  return wrap;
}
