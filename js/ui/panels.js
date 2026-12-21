// Enterprise SaaS Dual Comparison Panels: Arm A (Legacy Web) vs Arm B (WebforAI Structured Hub).

import { createVisualStage, renderDomXray } from './visual-stage.js';

const fmtKB = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(2)} MB` : `${(b / 1024).toFixed(1)} KB`);

function copyWithFeedback(text, btn) {
  const orig = btn.textContent;
  navigator.clipboard
    .writeText(text)
    .then(() => {
      btn.textContent = '복사 완료';
      setTimeout(() => (btn.textContent = orig), 1500);
    })
    .catch(() => {
      btn.textContent = '복사 실패';
      setTimeout(() => (btn.textContent = orig), 1500);
    });
}

function renderAnswerAndRisks(armResult, armIndex, onInspect) {
  const box = document.createElement('div');
  box.className = 'answer-box';

  const head = document.createElement('div');
  head.className = 'answer-head';
  head.innerHTML = `
    <span>${armIndex === 1 ? 'WebforAI 근거 검증 답변' : '기존 웹 기반 AI 답변'}</span>
    <span class="mono" style="opacity:0.85">${armResult.method}</span>
  `;
  box.appendChild(head);

  if (armResult.calc) {
    const calc = document.createElement('div');
    calc.className = 'calc-pill';
    calc.textContent = `시각·규정 검증 · ${armResult.calc}`;
    box.appendChild(calc);
  }

  const p = document.createElement('div');
  p.className = 'answer-text';
  p.textContent = armResult.answer;
  box.appendChild(p);

  if (armResult.warning) {
    const w = document.createElement('div');
    w.className = 'risk-item high';
    w.innerHTML = `<strong>연락처·정보 혼선 경고</strong><span></span>`;
    w.querySelector('span').textContent = armResult.warning;
    box.appendChild(w);
  }

  if (armResult.evidence?.length) {
    const cites = document.createElement('div');
    cites.className = 'cite-row';
    for (const ev of armResult.evidence) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cite-btn';
      btn.innerHTML = `<strong>§${ev.id}</strong> <span></span>`;
      btn.querySelector('span').textContent = ev.text.slice(0, 72);
      btn.onclick = () => onInspect?.(armIndex, ev.id);
      cites.appendChild(btn);
    }
    box.appendChild(cites);
  }

  if (armResult.risk?.flags?.length) {
    const rl = document.createElement('div');
    rl.className = 'risk-list';
    for (const f of armResult.risk.flags.slice(0, 2)) {
      const item = document.createElement('div');
      item.className = `risk-item ${f.level}`;
      item.innerHTML = `<strong></strong><span></span>`;
      item.querySelector('strong').textContent = f.title;
      item.querySelector('span').textContent = f.desc;
      rl.appendChild(item);
    }
    box.appendChild(rl);
  }

  return box;
}

function renderWebforAITabs({ docB, parsedB, docA, parsedA, profile, activeTab, onTabChange, onInspect, onDownload }) {
  const wrap = document.createElement('div');
  wrap.style.display = 'grid';
  wrap.style.gap = '12px';

  const tabs = [
    ['card', 'AI 구조화 뷰'],
    ['jsonld', 'JSON-LD 스키마'],
    ['markdown', 'Markdown · llms.txt'],
    ['diff', '노이즈 제거 Diff'],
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
    const card = document.createElement('div');
    card.className = 'entity-card';

    const head = document.createElement('div');
    head.className = 'entity-head';
    head.innerHTML = `
      <div>
        <h4></h4>
        <div class="cat"></div>
      </div>
      <span class="schema-badge">@type: ${profile.schemaType}${profile.faqs.length ? ' + FAQPage' : ''}</span>
    `;
    head.querySelector('h4').textContent = profile.name;
    head.querySelector('.cat').textContent = `${profile.categoryKo} · 핵심 사실 최상단 즉시 배치`;
    card.appendChild(head);

    const chips = document.createElement('div');
    chips.className = 'entity-chips';
    const chipItems = [
      profile.location && ['위치', profile.location],
      profile.directPhone && ['직통 문의', profile.directPhone],
      profile.capacity && ['수용 규모', profile.capacity],
      profile.price && ['가격', profile.price.slice(0, 42)],
    ].filter(Boolean);
    for (const [k, v] of chipItems) {
      const c = document.createElement('span');
      c.className = 'e-chip';
      c.innerHTML = `<b>${k}</b> <span></span>`;
      c.querySelector('span').textContent = v;
      chips.appendChild(c);
    }
    if (chips.childElementCount) card.appendChild(chips);

    if (profile.operations.length) {
      const ops = document.createElement('div');
      ops.className = 'ops-list';
      for (const op of profile.operations.slice(0, 4)) {
        const row = document.createElement('div');
        row.className = 'ops-item';
        row.innerHTML = `<span></span><span class="lineage-pill">원문 §${op.ids[0]}</span>`;
        row.firstElementChild.textContent = op.text;
        ops.appendChild(row);
      }
      card.appendChild(ops);
    }

    if (profile.exceptions.length) {
      const exList = document.createElement('div');
      exList.className = 'exc-list';
      for (const ex of profile.exceptions.slice(0, 3)) {
        const row = document.createElement('div');
        row.className = 'exc-item';
        row.innerHTML = `<span></span><span class="lineage-pill">예외 규정</span>`;
        row.firstElementChild.textContent = ex.text;
        exList.appendChild(row);
      }
      card.appendChild(exList);
    }

    if (profile.faqs.length) {
      const faqList = document.createElement('div');
      faqList.className = 'faq-mini-list';
      for (const f of profile.faqs.slice(0, 2)) {
        const item = document.createElement('div');
        item.className = 'faq-mini';
        item.innerHTML = `<div class="fq"></div><div class="fa"></div>`;
        item.querySelector('.fq').textContent = 'Q. ' + f.q;
        item.querySelector('.fa').textContent = 'A. ' + f.a;
        faqList.appendChild(item);
      }
      card.appendChild(faqList);
    }
    pane.appendChild(card);
  } else if (activeTab === 'jsonld') {
    const code = document.createElement('div');
    code.className = 'code-panel';
    code.innerHTML = `
      <div class="code-bar">
        <span class="mono">application/ld+json · Schema.org 자동 생성</span>
        <div style="display:flex;gap:6px">
          <button type="button" class="mini-btn" data-act="copy">복사</button>
          <button type="button" class="mini-btn" data-act="dl">저장</button>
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
    const combined = `${docB.raw}\n\n---\n# [보조 정비] llms.txt 인덱스 예시\n${docB.llmsTxt}`;
    code.innerHTML = `
      <div class="code-bar">
        <span class="mono">WebforAI Markdown (${fmtKB(docB.size)}) + llms.txt</span>
        <div style="display:flex;gap:6px">
          <button type="button" class="mini-btn" data-act="copy-md">MD 복사</button>
          <button type="button" class="mini-btn" data-act="copy-llms">llms.txt 복사</button>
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
    diff.className = 'entity-card';
    diff.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
        <strong style="color:var(--ink)">노이즈 ${parsedA.telemetry.noiseRowCount}개 구절 제거 · 핵심 사실 100% 보존</strong>
        <span class="schema-badge">용량 -${reductionPct}%</span>
      </div>
      <div class="risk-list">
        <div class="risk-item warn">
          <strong>제거된 A 노이즈 (${docB.removedRows}개 구절 · ${fmtKB(effectiveA)} → ${fmtKB(docB.size)})</strong>
          <span>글로벌 네비게이션 메뉴, 중복 버튼, 계열사·법무 푸터, 장식성 문구, 비구조 HTML 마크업</span>
        </div>
        <div class="risk-item ok">
          <strong>정규화된 B 핵심 구조 (${parsedB.rows.length}개 핵심 구절)</strong>
          <span>엔티티 정체성 · 직통 연락처 단일화 · 운영 및 입장·주문 마감 분리 표기 · 예외 규정 · JSON-LD FAQPage</span>
        </div>
      </div>
      <button type="button" class="btn-pill-outline" style="justify-self:start;font-size:12.5px" data-act="lineage">줄별 원문 대조(§ID) 보기 →</button>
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

  // --- ARM A CARD ---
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
            ['파싱·추출 시간', `${(parsedA.parseMs + factsA.extractMs).toFixed(1)} ms`],
            ['문서 크기', fmtKB(effectiveA)],
            ['첫 핵심 사실', factsA.firstCoreFactRow ? `§${factsA.firstCoreFactRow}` : '—'],
            ['추출 값', `${factsA.count}개`],
          ]
        : [
            ['에이전트 탐색', aTimeLabel],
            ['문서 크기', fmtKB(effectiveA)],
            ['노이즈 비율', `${parsedA.telemetry.noisePct}%`],
            ['첫 핵심 사실', factsA.firstCoreFactRow ? `§${factsA.firstCoreFactRow}` : '—'],
          ];

  const aBadgeClass = isDemoRunning && !aDoneDemo ? 'scanning' : 'warn';
  const aBadgeText = isDemoRunning ? (aDoneDemo ? '탐색 완료 (지연)' : '스캔 진행 중') : `노이즈 ${parsedA.telemetry.noisePct}%`;

  cardA.innerHTML = `
    <div class="arm-head">
      <div class="arm-title">
        <span class="arm-badge-letter">A</span>
        <div>
          <h3>기존 웹 (Legacy HTML)</h3>
          <div class="sub">${docA.format} · ${docA.via}</div>
        </div>
      </div>
      <span class="status-chip ${aBadgeClass}">${aBadgeText}</span>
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
      b.innerHTML = `<span class="pos">§${f.rowId}</span><span></span><span class="cat">${f.categoryLabel}</span>`;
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
      waitBox.className = 'answer-box';
      waitBox.innerHTML = `
        <div class="answer-head"><span>에이전트 A 탐색 진행 중</span><span class="mono">${demoState.clockA.toFixed(1)}초</span></div>
        <div class="answer-text" style="color:var(--muted)">상단 글로벌 메뉴 노이즈와 이미지를 순차 스크롤하며 근거를 탐색하고 있습니다...</div>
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
      <div class="code-bar"><span class="mono">A · LLM 1차 검색 입력 프롬프트 (${tokens.primary.aPrompt} tok)</span><button type="button" class="mini-btn" data-act="cp">복사</button></div>
      <pre></pre>
    `;
    code.querySelector('pre').textContent = tokens.promptA;
    code.querySelector('[data-act="cp"]').onclick = (e) => copyWithFeedback(tokens.promptA, e.currentTarget);
    bodyA.appendChild(code);
  }

  const footA = document.createElement('div');
  footA.className = 'arm-foot';
  footA.innerHTML = `
    <span>${parsedA.rows.length}개 구절 · JSON-LD ${parsedA.telemetry.jsonLdTypes.length ? parsedA.telemetry.jsonLdTypes.join(', ') : '없음'}</span>
    <div class="foot-actions">
      <button type="button" class="mini-btn" data-act="rows">읽은 구절</button>
      <button type="button" class="mini-btn" data-act="raw">원문 HTML</button>
    </div>
  `;
  footA.querySelector('[data-act="rows"]').onclick = () => onInspect?.(0, null, 'rows');
  footA.querySelector('[data-act="raw"]').onclick = () => onInspect?.(0, null, 'raw');
  cardA.append(bodyA, footA);

  // --- ARM B CARD ---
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
          ['시각 토큰 필요량', '0 tok'],
          ['문서 크기', fmtKB(docB.size)],
        ]
      : mode === 'read'
        ? [
            ['파싱·추출 시간', `${(parsedB.parseMs + factsB.extractMs).toFixed(1)} ms`],
            ['문서 크기', fmtKB(docB.size)],
            ['첫 핵심 사실', factsB.firstCoreFactRow ? `§${factsB.firstCoreFactRow}` : '§2'],
            ['추출 값', `${factsB.count}개`],
          ]
        : [
            ['에이전트 조회', bTimeLabel],
            ['문서 크기', fmtKB(docB.size)],
            ['신호 밀도 (SNR)', `${parsedB.telemetry.htmlSignalPct}%`],
            ['첫 핵심 사실', factsB.firstCoreFactRow ? `§${factsB.firstCoreFactRow}` : '§2'],
          ];

  cardB.innerHTML = `
    <div class="arm-head">
      <div class="arm-title">
        <span class="arm-badge-letter">B</span>
        <div>
          <h3>AI 최적화 웹 (WebforAI)</h3>
          <div class="sub">${docB.via} · JSON-LD + Semantic MD</div>
        </div>
      </div>
      <span class="status-chip ok">${bDoneDemo ? `${agentB.projectedAgentSec}초 선착 완료` : `신호 밀도 ${parsedB.telemetry.htmlSignalPct}%`}</span>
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
      b.innerHTML = `<span class="pos">§${f.rowId}</span><span></span><span class="cat">${f.categoryLabel}</span>`;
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
      <div class="code-bar"><span class="mono">B · WebforAI 구조화 입력 프롬프트 (${tokens.primary.bPrompt} tok)</span><button type="button" class="mini-btn" data-act="cp">복사</button></div>
      <pre></pre>
    `;
    code.querySelector('pre').textContent = tokens.promptB;
    code.querySelector('[data-act="cp"]').onclick = (e) => copyWithFeedback(tokens.promptB, e.currentTarget);
    bodyB.appendChild(code);
  }

  const footB = document.createElement('div');
  footB.className = 'arm-foot';
  footB.innerHTML = `
    <span>${parsedB.rows.length}개 핵심 구절 · 노이즈 0건 · 원문 §ID 추적 연결</span>
    <div class="foot-actions">
      <button type="button" class="mini-btn" data-act="source">원문 대조</button>
      <button type="button" class="mini-btn" data-act="pack">WebforAI 코드 저장</button>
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
