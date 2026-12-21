// Agency-Grade Flat Dual Comparison Panels: A (기존 홈페이지) vs B (WebforAI 최적화).
// Zero nested pastel boxes — pure editorial typography, hairline dividers, and crisp human Korean labels.

import { createVisualStage, renderDomXray } from './visual-stage.js?v=20261221b';

const fmtKB = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(2)} MB` : `${(b / 1024).toFixed(1)} KB`);

function copyWithFeedback(text, btn) {
  const orig = btn.textContent;
  navigator.clipboard
    .writeText(text)
    .then(() => {
      btn.textContent = '복사됨';
      setTimeout(() => (btn.textContent = orig), 1500);
    })
    .catch(() => {
      btn.textContent = '복사 실패';
      setTimeout(() => (btn.textContent = orig), 1500);
    });
}

function renderAnswerAndRisks(armResult, armIndex, onInspect) {
  const sec = document.createElement('div');
  sec.className = 'answer-section';

  const kicker = document.createElement('div');
  kicker.className = 'answer-kicker';
  kicker.innerHTML = `
    <span class="k-title">${armIndex === 1 ? 'WebforAI 근거 검증 답변' : '기존 웹 기반 AI 답변'}</span>
    <span class="k-method">${armResult.method}</span>
  `;
  sec.appendChild(kicker);

  const prose = document.createElement('div');
  prose.className = 'answer-prose';
  prose.textContent = armResult.answer;
  sec.appendChild(prose);

  // Clean inline metadata line (no bulky boxed pills!)
  if (armResult.calc || armResult.evidence?.length) {
    const metaLine = document.createElement('div');
    metaLine.className = 'answer-meta-line';
    if (armResult.calc) {
      const calc = document.createElement('span');
      calc.className = 'calc-inline';
      calc.textContent = armResult.calc;
      metaLine.appendChild(calc);
    }
    if (armResult.evidence?.length) {
      for (const ev of armResult.evidence.slice(0, 2)) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'cite-link';
        btn.textContent = `근거 ${ev.id}행 · ${ev.text.slice(0, 56)}${ev.text.length > 56 ? '…' : ''}`;
        btn.onclick = () => onInspect?.(armIndex, ev.id);
        metaLine.appendChild(btn);
      }
    }
    sec.appendChild(metaLine);
  }

  // Minimal dot-prefixed diagnostic notes (zero nested pastel rectangles!)
  const notes = [];
  if (armResult.warning) {
    notes.push({ level: 'high', title: '연락처 혼선 경고', desc: armResult.warning });
  }
  if (armResult.risk?.flags?.length) {
    notes.push(...armResult.risk.flags.slice(0, 2));
  }
  if (notes.length) {
    const list = document.createElement('div');
    list.className = 'diag-notes';
    for (const n of notes) {
      const row = document.createElement('div');
      row.className = `diag-note ${n.level}`;
      row.innerHTML = `<span class="d-dot" aria-hidden="true"></span><div><strong></strong><span></span></div>`;
      row.querySelector('strong').textContent = n.title;
      row.querySelector('span:last-child').textContent = n.desc;
      list.appendChild(row);
    }
    sec.appendChild(list);
  }

  return sec;
}

function renderWebforAITabs({ docB, parsedB, docA, parsedA, profile, activeTab, onTabChange, onInspect, onDownload }) {
  const wrap = document.createElement('div');
  wrap.style.display = 'grid';
  wrap.style.gap = '16px';

  const tabs = [
    ['card', '구조화 데이터'],
    ['jsonld', 'JSON-LD'],
    ['markdown', 'Markdown · llms.txt'],
    ['diff', '노이즈 비교'],
  ];

  const bar = document.createElement('div');
  bar.className = 'subtabs';
  for (const [key, label] of tabs) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'subtab' + (activeTab === key ? ' active' : '');
    b.textContent = label;
    b.onclick = () => onTabChange?.(key);
    bar.appendChild(b);
  }
  wrap.appendChild(bar);

  const pane = document.createElement('div');

  if (activeTab === 'card') {
    const sheet = document.createElement('div');
    sheet.className = 'entity-sheet';

    const head = document.createElement('div');
    head.className = 'entity-sheet-head';
    head.innerHTML = `
      <div>
        <h4></h4>
        <p class="entity-cat" style="font-size:12.5px;color:var(--muted);margin-top:3px"></p>
      </div>
      <span class="schema-tag">${profile.schemaType}${profile.faqs.length ? ' · FAQPage' : ''}</span>
    `;
    head.querySelector('h4').textContent = profile.name;
    head.querySelector('.entity-cat').textContent = profile.categoryKo;
    sheet.appendChild(head);

    const rows = document.createElement('div');
    rows.className = 'prop-rows';

    const addProp = (key, val, refText = '', isAlert = false) => {
      if (!val) return;
      const r = document.createElement('div');
      r.className = 'prop-row';
      r.innerHTML = `<span class="prop-key"></span><span class="prop-val${isAlert ? ' alert' : ''}"></span><span class="prop-ref"></span>`;
      r.children[0].textContent = key;
      r.children[1].textContent = val;
      r.children[2].textContent = refText;
      rows.appendChild(r);
    };

    if (profile.location) addProp('위치', profile.location);
    if (profile.directPhone) addProp('직통 문의', profile.directPhone);
    if (profile.capacity) addProp('수용 규모', profile.capacity);
    if (profile.price) addProp('가격', profile.price.slice(0, 52));

    for (const op of profile.operations.slice(0, 3)) {
      const lbl = /점심|중식/.test(op.text) ? '점심 운영' : /저녁|야간/.test(op.text) ? '저녁 운영' : '운영 정보';
      addProp(lbl, op.text, `원문 ${op.ids[0]}행`);
    }

    for (const ex of profile.exceptions.slice(0, 2)) {
      const isDress = /복장|dress/i.test(ex.text);
      const isNotice = /예약|변경/.test(ex.text);
      const lbl = isDress ? '복장 규정' : isNotice ? '예약 공지' : '주의 규정';
      const cleaned = ex.text
        .replace(/^\*\s*/, '')
        .replace(/^복장 규정\s*\(([^)]+)\)\s*·\s*/i, '$1 · ');
      addProp(lbl, cleaned, isNotice ? '운영 공지' : '주의 사항', true);
    }

    sheet.appendChild(rows);

    if (profile.faqs.length) {
      const faq = document.createElement('div');
      faq.className = 'faq-clean';
      faq.innerHTML = `<div class="faq-clean-label">AI 답변 직결 FAQ (${profile.faqs.length}건 자동 구조화)</div>`;
      for (const f of profile.faqs.slice(0, 2)) {
        const item = document.createElement('div');
        item.className = 'faq-row';
        item.innerHTML = `<div class="fq"></div><div class="fa"></div>`;
        item.querySelector('.fq').textContent = `Q. ${f.q}`;
        item.querySelector('.fa').textContent = f.a;
        faq.appendChild(item);
      }
      sheet.appendChild(faq);
    }

    pane.appendChild(sheet);
  } else if (activeTab === 'jsonld') {
    const code = document.createElement('div');
    code.className = 'code-panel';
    code.innerHTML = `
      <div class="code-bar">
        <span class="code-font">application/ld+json</span>
        <div style="display:flex;gap:6px">
          <button type="button" data-act="copy">복사</button>
          <button type="button" data-act="dl">저장</button>
        </div>
      </div>
      <pre></pre>
    `;
    code.querySelector('pre').textContent = docB.jsonLdString;
    code.querySelector('[data-act="copy"]').onclick = (e) => copyWithFeedback(docB.jsonLdString, e.currentTarget);
    code.querySelector('[data-act="dl"]').onclick = () => onDownload?.('webforai-schema.jsonld', docB.jsonLdString);
    pane.appendChild(code);
  } else if (activeTab === 'markdown') {
    const code = document.createElement('div');
    code.className = 'code-panel';
    const combined = `${docB.raw}\n\n---\n# [보조 정비] llms.txt 인덱스\n${docB.llmsTxt}`;
    code.innerHTML = `
      <div class="code-bar">
        <span class="code-font">Semantic Markdown (${fmtKB(docB.size)}) + llms.txt</span>
        <div style="display:flex;gap:6px">
          <button type="button" data-act="copy-md">MD 복사</button>
          <button type="button" data-act="copy-llms">llms.txt 복사</button>
        </div>
      </div>
      <pre></pre>
    `;
    code.querySelector('pre').textContent = combined;
    code.querySelector('[data-act="copy-md"]').onclick = (e) => copyWithFeedback(docB.raw, e.currentTarget);
    code.querySelector('[data-act="copy-llms"]').onclick = (e) => copyWithFeedback(docB.llmsTxt, e.currentTarget);
    pane.appendChild(code);
  } else {
    const effectiveA = docA.realLiveBytes || docA.size;
    const reductionPct = Math.round(((effectiveA - docB.size) / Math.max(1, effectiveA)) * 100);
    const diff = document.createElement('div');
    diff.className = 'entity-sheet';
    diff.innerHTML = `
      <div class="entity-sheet-head">
        <h4>노이즈 ${parsedA.telemetry.noiseRowCount}행 제거 · 핵심 사실 보존</h4>
        <span class="schema-tag">용량 -${reductionPct}%</span>
      </div>
      <div class="prop-rows">
        <div class="prop-row">
          <span class="prop-key">제거된 노이즈</span>
          <span class="prop-val">글로벌 메뉴, 중복 버튼, 계열사·법무 푸터, 비구조 마크업 (${docB.removedRows}행 제거)</span>
          <span class="prop-ref">${fmtKB(effectiveA)}</span>
        </div>
        <div class="prop-row">
          <span class="prop-key">정규화 결과</span>
          <span class="prop-val">엔티티 정체성 · 직통 연락처 단일화 · 운영 및 마감 규정 분리 · JSON-LD FAQPage (${parsedB.rows.length}행)</span>
          <span class="prop-ref">${fmtKB(docB.size)}</span>
        </div>
      </div>
      <div style="margin-top:14px">
        <button type="button" class="text-action" data-act="lineage">줄별 원문 대조 열기 →</button>
      </div>
    `;
    diff.querySelector('[data-act="lineage"]').onclick = () => onInspect?.(1, null, 'source');
    pane.appendChild(diff);
  }

  wrap.appendChild(pane);
  return wrap;
}

export function renderDualPanels(ctx) {
  const {
    mode,
    docA,
    parsedA,
    factsA,
    agentA,
    docB,
    parsedB,
    factsB,
    agentB,
    profile,
    tokens,
    scenes,
    uiState,
    demoState,
    onInspect,
    onSceneChange,
    onCaptureLive,
    onBTabChange,
    onGrade,
    onDownload,
  } = ctx;

  const grid = document.createElement('div');
  grid.className = 'ab-grid';

  const isDemoRunning = Boolean(demoState?.active);
  const bDoneDemo = isDemoRunning && demoState.step >= 1;
  const aDoneDemo = isDemoRunning && demoState.step >= 4;
  const effectiveA = docA.realLiveBytes || docA.size;

  // --- ARM A ---
  const cardA = document.createElement('section');
  cardA.className = 'arm-card arm-a';

  const aTimeLabel = isDemoRunning
    ? `${demoState.clockA.toFixed(1)}초`
    : mode === 'read'
      ? `${(parsedA.parseMs + factsA.extractMs).toFixed(1)} ms`
      : mode === 'llm'
        ? `${tokens.primary.aRaw.toLocaleString('ko-KR')}`
        : `${agentA.projectedAgentSec}초`;

  const aMetricLabels =
    mode === 'llm'
      ? [
          ['원본 HTML 토큰', `${tokens.primary.aRaw.toLocaleString('ko-KR')}`],
          ['본문 텍스트 토큰', `${tokens.primary.aBody.toLocaleString('ko-KR')}`],
          ['시각 토큰(스크롤)', `${tokens.vision.total.toLocaleString('ko-KR')}`],
          ['문서 크기', fmtKB(effectiveA)],
        ]
      : mode === 'read'
        ? [
            ['파싱·추출', `${(parsedA.parseMs + factsA.extractMs).toFixed(1)} ms`],
            ['문서 크기', fmtKB(effectiveA)],
            ['첫 핵심 정보', factsA.firstCoreFactRow ? `${factsA.firstCoreFactRow}번째` : '—'],
            ['추출 값', `${factsA.count}건`],
          ]
        : [
            ['에이전트 탐색', aTimeLabel],
            ['문서 크기', fmtKB(effectiveA)],
            ['비본문 노이즈', `${parsedA.telemetry.noisePct}%`],
            ['첫 핵심 정보', factsA.firstCoreFactRow ? `${factsA.firstCoreFactRow}번째` : '—'],
          ];

  const aDotCls = isDemoRunning && !aDoneDemo ? 'scanning' : 'warn';
  const aDotText = isDemoRunning ? (aDoneDemo ? '탐색 완료 (지연)' : '화면 스캔 중') : `비본문 노이즈 ${parsedA.telemetry.noisePct}%`;

  cardA.innerHTML = `
    <div class="arm-head">
      <div class="arm-title">
        <span class="arm-badge-letter">A</span>
        <div>
          <h3>기존 홈페이지</h3>
          <div class="sub">${docA.format} 원문 · ${docA.via}</div>
        </div>
      </div>
      <span class="dot-status ${aDotCls}"><i></i>${aDotText}</span>
    </div>
    <dl class="arm-metrics">
      ${aMetricLabels.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}
    </dl>
  `;

  const bodyA = document.createElement('div');
  bodyA.className = 'arm-body';

  if (mode === 'cockpit' || mode === 'vision') {
    const stageRes = createVisualStage({
      scenes,
      url: docA.url,
      state: {
        sceneIndex: isDemoRunning ? demoState.sceneIndex : uiState.sceneIndex,
        itemIndex: isDemoRunning ? demoState.itemIndex : uiState.itemIndex,
        showOverlay: uiState.showOverlay,
        scanning: isDemoRunning && !aDoneDemo,
      },
      onCaptureLive,
      onSceneChange,
    });
    if (stageRes.isXray) {
      bodyA.appendChild(stageRes.element);
      bodyA.appendChild(renderDomXray(parsedA, factsA));
    } else {
      bodyA.appendChild(stageRes.element);
      if (mode === 'vision' && scenes?.length > 1) {
        const strip = document.createElement('div');
        strip.className = 'filmstrip';
        scenes.forEach((sc, idx) => {
          const tb = document.createElement('button');
          tb.type = 'button';
          tb.className = 'thumb-btn' + (idx === (isDemoRunning ? demoState.sceneIndex : uiState.sceneIndex) ? ' active' : '');
          tb.innerHTML = `<img src="${sc.image}" alt="${sc.title}"><span>0${idx + 1}</span>`;
          tb.onclick = () => onSceneChange?.({ sceneIndex: idx, itemIndex: -1 });
          strip.appendChild(tb);
        });
        bodyA.appendChild(strip);
      }
    }
  }

  if (mode === 'read') {
    bodyA.appendChild(renderDomXray(parsedA, factsA));
    const chips = document.createElement('div');
    chips.className = 'fact-chips';
    const filteredA = uiState.factCategory
      ? factsA.facts.filter((f) => f.category === uiState.factCategory)
      : factsA.facts;
    for (const f of filteredA.slice(0, 48)) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'fact-pill';
      b.innerHTML = `<span class="pos">${f.rowId}행</span><span></span><span class="cat">${f.categoryLabel}</span>`;
      b.children[1].textContent = f.value;
      b.onclick = () => onInspect?.(0, f.rowId);
      chips.appendChild(b);
    }
    bodyA.appendChild(chips);
  }

  if (mode === 'agent') {
    const trace = document.createElement('ol');
    trace.className = 'trace-list';
    for (const item of agentA.log) {
      const li = document.createElement('li');
      li.className = 'trace-item';
      li.innerHTML = `<time>${item.ms} ms</time><div><strong></strong><p></p></div>`;
      li.querySelector('strong').textContent = item.name;
      li.querySelector('p').textContent = item.detail;
      trace.appendChild(li);
    }
    bodyA.appendChild(trace);
  }

  if (mode === 'cockpit' || mode === 'agent' || mode === 'vision') {
    if (!isDemoRunning || aDoneDemo) {
      bodyA.appendChild(renderAnswerAndRisks(agentA, 0, onInspect));
    } else {
      const waitBox = document.createElement('div');
      waitBox.className = 'answer-section';
      waitBox.innerHTML = `
        <div class="answer-kicker"><span class="k-title">에이전트 A 탐색 진행 중</span><span class="k-method tnum">${demoState.clockA.toFixed(1)}초</span></div>
        <div class="answer-prose" style="color:var(--muted)">상단 글로벌 메뉴 노이즈와 이미지를 순차 스크롤하며 근거를 탐색하고 있습니다.</div>
      `;
      bodyA.appendChild(waitBox);
    }
  }

  if (mode === 'agent') {
    const g = document.createElement('div');
    g.className = 'grade-bar';
    for (const [k, label] of [
      ['correct', '정답'],
      ['wrong', '오답·누락'],
      ['risk', '혼선 위험'],
    ]) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'grade-btn' + (agentA.grade === k ? ' picked' : '');
      b.textContent = label;
      b.onclick = () => onGrade?.(0, k);
      g.appendChild(b);
    }
    bodyA.appendChild(g);
  }

  if (mode === 'llm') {
    const code = document.createElement('div');
    code.className = 'code-panel';
    code.innerHTML = `
      <div class="code-bar"><span class="code-font">A · 1차 검색 입력 프롬프트 (${tokens.primary.aPrompt} tok)</span><button type="button" data-act="cp">복사</button></div>
      <pre></pre>
    `;
    code.querySelector('pre').textContent = tokens.promptA;
    code.querySelector('[data-act="cp"]').onclick = (e) => copyWithFeedback(tokens.promptA, e.currentTarget);
    bodyA.appendChild(code);
  }

  const footA = document.createElement('div');
  footA.className = 'arm-foot';
  footA.innerHTML = `
    <span class="tnum">총 ${parsedA.rows.length}행 · 감지 스키마 ${parsedA.telemetry.jsonLdTypes.length ? parsedA.telemetry.jsonLdTypes.length + '종' : '없음'}</span>
    <div class="foot-actions">
      <button type="button" class="text-action" data-act="rows">읽은 구절</button>
      <button type="button" class="text-action" data-act="raw">원문 HTML</button>
    </div>
  `;
  footA.querySelector('[data-act="rows"]').onclick = () => onInspect?.(0, null, 'rows');
  footA.querySelector('[data-act="raw"]').onclick = () => onInspect?.(0, null, 'raw');
  cardA.append(bodyA, footA);

  // --- ARM B ---
  const cardB = document.createElement('section');
  cardB.className = 'arm-card arm-b' + (bDoneDemo ? ' winner-glow' : '');

  const bTimeLabel = isDemoRunning
    ? `${demoState.clockB.toFixed(2)}초`
    : mode === 'read'
      ? `${(parsedB.parseMs + factsB.extractMs).toFixed(1)} ms`
      : mode === 'llm'
        ? `${tokens.primary.bRaw.toLocaleString('ko-KR')}`
        : `${agentB.projectedAgentSec}초`;

  const bMetricLabels =
    mode === 'llm'
      ? [
          ['구조화 문서 토큰', `${tokens.primary.bRaw.toLocaleString('ko-KR')}`],
          ['원본 대비 절감', `-${tokens.primary.rawReductionPct}%`],
          ['시각 토큰 필요량', '0'],
          ['문서 크기', fmtKB(docB.size)],
        ]
      : mode === 'read'
        ? [
            ['파싱·추출', `${(parsedB.parseMs + factsB.extractMs).toFixed(1)} ms`],
            ['문서 크기', fmtKB(docB.size)],
            ['첫 핵심 정보', factsB.firstCoreFactRow ? `${factsB.firstCoreFactRow}번째` : '2번째'],
            ['추출 값', `${factsB.count}건`],
          ]
        : [
            ['에이전트 조회', bTimeLabel],
            ['문서 크기', fmtKB(docB.size)],
            ['핵심 정보 밀도', `${parsedB.telemetry.htmlSignalPct}%`],
            ['첫 핵심 정보', factsB.firstCoreFactRow ? `${factsB.firstCoreFactRow}번째` : '2번째'],
          ];

  cardB.innerHTML = `
    <div class="arm-head">
      <div class="arm-title">
        <span class="arm-badge-letter">B</span>
        <div>
          <h3>WebforAI 최적화</h3>
          <div class="sub">구조화 엔티티 · Schema.org · Markdown</div>
        </div>
      </div>
      <span class="dot-status ok"><i></i>${bDoneDemo ? `${agentB.projectedAgentSec}초 선착 완료` : `정보 밀도 ${parsedB.telemetry.htmlSignalPct}%`}</span>
    </div>
    <dl class="arm-metrics">
      ${bMetricLabels.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}
    </dl>
  `;

  const bodyB = document.createElement('div');
  bodyB.className = 'arm-body';

  if (mode === 'cockpit' || mode === 'vision' || mode === 'read') {
    bodyB.appendChild(
      renderWebforAITabs({
        docB,
        parsedB,
        docA,
        parsedA,
        profile,
        activeTab: uiState.bTab || 'card',
        onTabChange: onBTabChange,
        onInspect,
        onDownload,
      })
    );
  }

  if (mode === 'read') {
    const chips = document.createElement('div');
    chips.className = 'fact-chips';
    const filteredB = uiState.factCategory
      ? factsB.facts.filter((f) => f.category === uiState.factCategory)
      : factsB.facts;
    for (const f of filteredB.slice(0, 48)) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'fact-pill';
      b.innerHTML = `<span class="pos">${f.rowId}행</span><span></span><span class="cat">${f.categoryLabel}</span>`;
      b.children[1].textContent = f.value;
      b.onclick = () => onInspect?.(1, f.rowId);
      chips.appendChild(b);
    }
    bodyB.appendChild(chips);
  }

  if (mode === 'agent') {
    const trace = document.createElement('ol');
    trace.className = 'trace-list';
    for (const item of agentB.log) {
      const li = document.createElement('li');
      li.className = 'trace-item';
      li.innerHTML = `<time>${item.ms} ms</time><div><strong></strong><p></p></div>`;
      li.querySelector('strong').textContent = item.name;
      li.querySelector('p').textContent = item.detail;
      trace.appendChild(li);
    }
    bodyB.appendChild(trace);
  }

  if (mode === 'cockpit' || mode === 'agent' || mode === 'vision') {
    bodyB.appendChild(renderAnswerAndRisks(agentB, 1, onInspect));
  }

  if (mode === 'agent') {
    const g = document.createElement('div');
    g.className = 'grade-bar';
    for (const [k, label] of [
      ['correct', '정답'],
      ['wrong', '오답·누락'],
      ['cited', '근거 일치'],
    ]) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'grade-btn' + (agentB.grade === k ? ' picked' : '');
      b.textContent = label;
      b.onclick = () => onGrade?.(1, k);
      g.appendChild(b);
    }
    bodyB.appendChild(g);
  }

  if (mode === 'llm') {
    const code = document.createElement('div');
    code.className = 'code-panel';
    code.innerHTML = `
      <div class="code-bar"><span class="code-font">B · WebforAI 입력 프롬프트 (${tokens.primary.bPrompt} tok)</span><button type="button" data-act="cp">복사</button></div>
      <pre></pre>
    `;
    code.querySelector('pre').textContent = tokens.promptB;
    code.querySelector('[data-act="cp"]').onclick = (e) => copyWithFeedback(tokens.promptB, e.currentTarget);
    bodyB.appendChild(code);
  }

  const footB = document.createElement('div');
  footB.className = 'arm-foot';
  footB.innerHTML = `
    <span class="tnum">핵심 ${parsedB.rows.length}행 · 노이즈 0건 · 원문 행 번호 추적 연결</span>
    <div class="foot-actions">
      <button type="button" class="text-action" data-act="source">원문 대조</button>
      <button type="button" class="text-action" data-act="pack">WebforAI 코드 저장</button>
    </div>
  `;
  footB.querySelector('[data-act="source"]').onclick = () => onInspect?.(1, null, 'source');
  footB.querySelector('[data-act="pack"]').onclick = () =>
    onDownload?.(
      'webforai-package.json',
      JSON.stringify(
        {
          url: docB.url,
          entity: profile.name,
          schemaType: profile.schemaType,
          jsonLd: docB.jsonLd,
          markdown: docB.raw,
          llmsTxt: docB.llmsTxt,
        },
        null,
        2
      )
    );
  cardB.append(bodyB, footB);

  grid.append(cardA, cardB);
  return grid;
}
