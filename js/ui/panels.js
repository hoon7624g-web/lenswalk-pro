// Agency-Grade Flat Dual Comparison Panels: A (기존 홈페이지) vs B (WebforAI 최적화).
// Zero nested pastel boxes — pure editorial typography, hairline dividers, and crisp human Korean labels.

import { icon } from './icons.js?v=lens6';
import { operationLabel } from '../engine/optimizer.js?v=lens6';
import { hostOf, originOf } from '../engine/external.js?v=lens6';
import { buildDataset, buildPage } from '../engine/page.js?v=lens6';
import { createVisualStage, renderDomXray } from './visual-stage.js?v=lens6';

const fmtKB = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(2)} MB` : `${(b / 1024).toFixed(1)} KB`);

function copyWithFeedback(text, btn) {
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

function renderAnswerAndRisks(armResult, armIndex, onInspect) {
  const sec = document.createElement('div');
  sec.className = 'answer-section';

  const kicker = document.createElement('div');
  kicker.className = 'answer-kicker';
  kicker.innerHTML = `
    <span class="k-title">${armIndex === 1 ? '비교 문서 답변' : '기존 웹 답변'}</span>
    <span class="k-method">${armResult.method}</span>
  `;
  sec.appendChild(kicker);

  const prose = document.createElement('div');
  prose.className = 'answer-prose';
  prose.textContent = armResult.answer;
  sec.appendChild(prose);

  // Clean inline metadata line (no bulky boxed pills!)
  // Without a firm answer the closest rows can still be opened in the source.
  const cited = armResult.evidence?.length ? armResult.evidence : armResult.near || [];
  if (armResult.calc || cited.length) {
    const metaLine = document.createElement('div');
    metaLine.className = 'answer-meta-line';
    if (armResult.calc) {
      const calc = document.createElement('span');
      calc.className = 'calc-inline';
      calc.textContent = armResult.calc;
      metaLine.appendChild(calc);
    }
    if (cited.length) {
      for (const ev of cited) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'cite-link';
        btn.textContent = `${ev.external ? originOf(ev.external) + ' ' + hostOf(ev.external.url) : armResult.evidence?.length ? '근거' : '가까운 구절'} ${ev.id}행 · ${ev.text.slice(0, 56)}${ev.text.length > 56 ? '…' : ''}`;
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

function renderWebforAITabs({
  agentB,
  docB,
  parsedB,
  docA,
  parsedA,
  profile,
  activeTab,
  onTabChange,
  onInspect,
  onDownload,
}) {
  const wrap = document.createElement('div');
  wrap.className = 'structured';
  wrap.style.display = 'grid';
  wrap.style.gap = '16px';

  const tabs = [
    ['card', '핵심 정보'],
    ['jsonld', 'JSON-LD'],
    ['markdown', docB.supplied ? '원본' : 'Markdown'],
    ['diff', '구조 비교'],
  ];

  const bar = document.createElement('div');
  bar.className = 'subtabs';
  if (docB.supplied && !docB.jsonLd) tabs.splice(1, 1);
  if (!docB.supplied) tabs.splice(1, 0, ['page', '홈페이지']);
  for (const [key, label] of tabs) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'subtab' + (activeTab === key ? ' active' : '');
    b.textContent = label;
    b.setAttribute('aria-pressed', activeTab === key);
    b.onclick = () => onTabChange?.(key);
    bar.appendChild(b);
  }
  wrap.appendChild(bar);

  const pane = document.createElement('div');
  pane.className = 'data-pane';

  if (activeTab === 'card') {
    const sheet = document.createElement('div');
    sheet.className = 'entity-sheet';

    const head = document.createElement('div');
    head.className = 'entity-sheet-head';
    head.innerHTML = `
      <div><h4></h4>
        <p class="entity-cat" style="font-size:12.5px;color:var(--muted);margin-top:3px"></p>
      </div>
      <span class="schema-tag">${profile.schemaType}${profile.faqs.length && !docB.supplied ? ' · FAQPage' : ''}</span>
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
      const symbol =
        {
          위치: 'map-pin',
          '직통 문의': 'phone',
          '수용 규모': 'users',
          '점심 운영': 'sun',
          '저녁 운영': 'moon',
          '야간 운영': 'moon',
          '운영 정보': 'clock-3',
          가격: 'coins',
          '예약 공지': 'calendar-days',
        }[key] || 'info';
      r.children[0].innerHTML = icon(symbol, 15) + key;
      r.children[1].textContent = val.replace(/^(점심|저녁) 매일 /, '매일 ').replaceAll(' | ', '  ·  ');
      const source = refText.match(/(\d+)행/);
      if (source) {
        const link = document.createElement('button');
        link.className = 'prop-ref';
        link.type = 'button';
        link.textContent = refText;
        link.onclick = () => onInspect(docB.supplied ? 1 : 0, +source[1]);
        r.children[2].replaceWith(link);
      }
      r.children[2].textContent = refText;
      const match = agentB.evidence.some(
        (row) =>
          (source && (docB.supplied ? row.id === +source[1] : row.sourceIds?.includes(+source[1]))) ||
          (val.length > 3 && row.text.includes(val)),
      );
      if (match) r.classList.add('hit');
      r.style.setProperty('--row', rows.children.length);
      rows.appendChild(r);
    };

    if (profile.location) addProp('위치', profile.location);
    if (profile.directPhone) addProp('직통 문의', profile.directPhone);
    if (profile.capacity) addProp('수용 규모', profile.capacity);
    if (profile.price) addProp('가격', profile.price.slice(0, 52));

    for (const op of profile.operations) {
      addProp(operationLabel(op.text), op.text, `${docB.supplied ? 'B' : 'A'} ${op.ids[0]}행`);
    }

    for (const ex of profile.exceptions) {
      const isDress = /복장|dress/i.test(ex.text);
      const isNotice = /예약|변경/.test(ex.text);
      const lbl = isDress ? '복장 규정' : isNotice ? '예약 공지' : '주의 규정';
      const cleaned = ex.text.replace(/^\*\s*/, '').replace(/^복장 규정\s*\(([^)]+)\)\s*·\s*/i, '$1 · ');
      addProp(lbl, cleaned, (docB.supplied ? 'B ' : 'A ') + ex.ids[0] + '행', true);
    }

    if (!rows.children.length) {
      for (const row of parsedB.rows.slice(0, 10)) addProp(row.id + '행', row.text);
    }
    sheet.appendChild(rows);

    if (profile.faqs.length && !docB.supplied) {
      const faq = document.createElement('div');
      faq.className = 'faq-clean';
      faq.innerHTML = `<div class="faq-clean-label">자주 묻는 질문 (${profile.faqs.length})</div>`;
      for (const f of profile.faqs) {
        const item = document.createElement('div');
        item.className = 'faq-row';
        item.innerHTML = `<div class="fq"></div><div class="fa"></div>`;
        item.querySelector('.fq').textContent = `Q. ${f.q}`;
        item.querySelector('.fa').textContent = f.a;
        faq.appendChild(item);
      }
      sheet.appendChild(faq);
    }

    if (docB.internalConflicts?.length && !docB.supplied) {
      const box = document.createElement('div');
      box.className = 'faq-clean conflict-clean';
      box.innerHTML = `<div class="faq-clean-label">같은 사이트 내부 수치 충돌 감지 (${docB.internalConflicts.length}건 · 원문 정비 필요)</div>`;
      for (const c of docB.internalConflicts.slice(0, 6)) {
        const item = document.createElement('div');
        item.className = 'faq-row';
        item.innerHTML = `<div class="fq conflict-q"></div><div class="fa"></div>`;
        item.querySelector('.fq').textContent = `${c.subject} · ${c.note}`;
        item.querySelector('.fa').textContent = c.values.map((v) => `${v.label}: ${v.value}`).join('  vs  ');
        box.appendChild(item);
      }
      sheet.appendChild(box);
    }

    if (docB.conflicts?.length && !docB.supplied) {
      const box = document.createElement('div');
      box.className = 'faq-clean conflict-clean';
      box.innerHTML = `<div class="faq-clean-label">외부 출처 상충 감지 (${docB.conflicts.length}건 · 공식 우선)</div>`;
      for (const c of docB.conflicts.slice(0, 6)) {
        const item = document.createElement('div');
        item.className = 'faq-row';
        item.innerHTML = `<div class="fq conflict-q"></div><div class="fa"></div>`;
        item.querySelector('.fq').textContent = `${c.conflict.note} · ${hostOf(c.source?.url || '') || '외부 출처'}`;
        item.querySelector('.fa').textContent = c.text;
        box.appendChild(item);
      }
      sheet.appendChild(box);
    }

    pane.appendChild(sheet);
  } else if (activeTab === 'page' && !docB.supplied) {
    const html = buildPage(docB);
    const code = document.createElement('div');
    code.className = 'code-panel';
    code.innerHTML = `
      <div class="code-bar">
        <span class="code-font">HTML · 자바스크립트 없음</span>
        <button type="button" data-act="dl">저장</button>
      </div>
      <iframe class="made-page" title="AI 최적화 홈페이지" sandbox="allow-popups"></iframe>
    `;
    code.querySelector('iframe').srcdoc = html.replace('<head>', '<head>\n<base target="_blank">');
    code.querySelector('[data-act="dl"]').onclick = () => onDownload?.('webforai-' + hostOf(docB.url) + '.html', html);
    pane.appendChild(code);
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
    code.querySelector('[data-act="copy"]').onclick = (e) =>
      copyWithFeedback(docB.jsonLdString, e.currentTarget);
    code.querySelector('[data-act="dl"]').onclick = () =>
      onDownload?.('webforai-schema.jsonld', docB.jsonLdString);
    pane.appendChild(code);
  } else if (activeTab === 'markdown') {
    const code = document.createElement('div');
    code.className = 'code-panel';
    const combined = docB.supplied
      ? docB.raw
      : `${docB.raw}\n\n---\n# [보조 정비] llms.txt 인덱스\n${docB.llmsTxt}`;
    code.innerHTML = `
      <div class="code-bar">
        <span class="code-font">${docB.format} · ${fmtKB(docB.size)}</span>
        <div style="display:flex;gap:6px">
          <button type="button" data-act="copy-md">문서 복사</button>
          <button type="button" data-act="copy-llms">llms.txt 복사</button>
        </div>
      </div>
      <pre></pre>
    `;
    code.querySelector('pre').textContent = combined;
    code.querySelector('[data-act="copy-llms"]').hidden = !!docB.supplied;
    code.querySelector('[data-act="copy-md"]').onclick = (e) => copyWithFeedback(docB.raw, e.currentTarget);
    code.querySelector('[data-act="copy-llms"]').onclick = (e) =>
      copyWithFeedback(docB.llmsTxt, e.currentTarget);
    pane.appendChild(code);
  } else {
    const effectiveA = docA.realLiveBytes || docA.size;
    const reductionPct = Math.round(((effectiveA - docB.size) / Math.max(1, effectiveA)) * 100);
    const diff = document.createElement('div');
    diff.className = 'entity-sheet';
    diff.innerHTML = `
      <div class="entity-sheet-head">
        <h4>구절 수와 용량</h4>
        <span class="schema-tag">${reductionPct > 0 ? '-' : '+'}${Math.abs(reductionPct)}%</span>
      </div>
      <div class="prop-rows">
        <div class="prop-row"><span class="prop-key">기존 웹</span><span class="prop-val">전체 ${parsedA.rows.length}행 · 메뉴 및 하단 ${parsedA.telemetry.noiseRowCount}행</span><span>${fmtKB(effectiveA)}</span></div>
        <div class="prop-row"><span class="prop-key">비교 문서</span><span class="prop-val">전체 ${parsedB.rows.length}행 · 메뉴 및 하단 ${parsedB.telemetry.noiseRowCount}행</span><span>${fmtKB(docB.size)}</span></div>
      </div>
      <button type="button" class="text-action" data-act="lineage">${docB.supplied ? 'B 문서 열기' : '줄별 원문 대조 열기'} →</button>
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
  const aDoneDemo = isDemoRunning && demoState.aRatio === 1;
  const effectiveA = docA.realLiveBytes || docA.size;
  const fmt = (v) => v.toLocaleString('ko-KR');
  function arm(isB) {
    const card = document.createElement('section');
    const parsed = isB ? parsedB : parsedA;
    const agent = isB ? agentB : agentA;
    const facts = isB ? factsB : factsA;
    const raw = isB ? tokens.primary.bRaw : tokens.primary.aRaw;
    const size = ['hard-drive', '문서 크기', fmtKB(isB ? docB.size : effectiveA)];
    const first = [
      'file-search',
      '첫 핵심 정보',
      facts.firstCoreFactRow ? facts.firstCoreFactRow + '행' : '—',
    ];
    const metrics =
      mode === 'llm'
        ? [
            ['layers-3', '문서 토큰', fmt(raw)],
            ['file-text', '본문 토큰', fmt(isB ? tokens.primary.bBody : tokens.primary.aBody)],
            ['scan-eye', '시각 토큰', (isB ? docB : docA).format === 'HTML' ? fmt(tokens.vision.total) : '0'],
            size,
          ]
        : mode === 'read'
          ? [
              ['timer', '파싱·추출', (parsed.parseMs + facts.extractMs).toFixed(2) + ' ms'],
              ['scan-text', '추출 정보', facts.count + '건'],
              first,
              size,
            ]
          : [
              ['clock-3', '탐색 시간', agent.projectedAgentSec + '초'],
              ['layers-3', '입력 토큰', fmt(raw)],
              ['file-search', '답변 근거', agent.evidence[0]?.id ? agent.evidence[0].id + '행' : '—'],
              size,
            ];
    const done = isB ? bDoneDemo : aDoneDemo;
    const name = isB ? (docB.supplied ? '지정한 웹' : 'AI 최적화 웹') : '기존 웹';
    const kind = isB ? (docB.supplied ? docB.format : 'WebforAI') : docA.format;
    card.className =
      'arm-card arm-' + (isB ? 'b' : 'a') + (isDemoRunning ? (done ? ' resolved' : ' resolving') : '');
    card.innerHTML = `
      <div class="arm-head">
        <div class="arm-title">
          <span class="arm-badge-letter">${isB ? 'B' : 'A'}</span>
          <h3>${name}</h3><span class="kind">${kind}</span>
        </div>
        ${
          isDemoRunning
            ? `<span class="read-state">${icon(done ? 'circle-check' : 'scan-line', 16)} ${done ? '탐색 완료' : '탐색 중'}</span>`
            : `<button class="view-doc">${icon(isB ? 'code-xml' : 'file-text', 16)}${isB ? '문서 보기' : '원문 보기'}</button>`
        }
      </div>
      <dl class="arm-metrics">
        ${metrics.map(([symbol, k, v]) => `<div><dt>${icon(symbol, 14)}${k}</dt><dd class="${v.length > 9 ? 'tight' : v.length > 7 ? 'dense' : ''}">${v}</dd></div>`).join('')}
      </dl>`;
    const open = card.querySelector('.view-doc');
    if (open) open.onclick = () => onInspect(isB ? 1 : 0, null, 'raw');
    return card;
  }
  const cardA = arm(false);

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
      if (ctx.captureIssue) {
        const notice = document.createElement('p');
        notice.className = 'capture-notice';
        notice.textContent = ctx.captureIssue + ' 아래는 원문 텍스트입니다.';
        bodyA.appendChild(notice);
      }
      bodyA.appendChild(renderDomXray(parsedA, factsA, agentA.evidence, docA.format));
    } else {
      bodyA.appendChild(stageRes.element);
      if (mode === 'vision' && scenes?.length > 1) {
        const strip = document.createElement('div');
        strip.className = 'filmstrip';
        scenes.forEach((sc, idx) => {
          const tb = document.createElement('button');
          tb.type = 'button';
          tb.className =
            'thumb-btn' +
            (idx === (isDemoRunning ? demoState.sceneIndex : uiState.sceneIndex) ? ' active' : '');
          tb.innerHTML = `<img src="${sc.image}" alt="${sc.title}"><span>0${idx + 1}</span>`;
          tb.onclick = () => onSceneChange?.({ sceneIndex: idx, itemIndex: -1 });
          strip.appendChild(tb);
        });
        bodyA.appendChild(strip);
      }
    }
  }

  if (mode === 'read') {
    bodyA.appendChild(renderDomXray(parsedA, factsA, [], docA.format));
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
        <div class="answer-kicker"><span class="k-title">질문에 맞는 근거를 찾고 있습니다</span></div><div class="skeleton"></div>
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
      <button type="button" class="text-action" data-act="raw">원문 ${docA.format}</button>
    </div>
  `;
  footA.querySelector('[data-act="rows"]').onclick = () => onInspect?.(0, null, 'rows');
  footA.querySelector('[data-act="raw"]').onclick = () => onInspect?.(0, null, 'raw');
  cardA.append(bodyA, footA);

  // --- ARM B ---
  if (ctx.holdB) {
    grid.append(cardA);
    return grid;
  }
  const cardB = arm(true);
  const bodyB = document.createElement('div');
  bodyB.className = 'arm-body';

  if (mode === 'cockpit' || mode === 'vision' || mode === 'read') {
    bodyB.appendChild(
      renderWebforAITabs({
        agentB,
        docB,
        parsedB,
        docA,
        parsedA,
        profile,
        activeTab: uiState.bTab || 'card',
        onTabChange: onBTabChange,
        onInspect,
        onDownload,
      }),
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
    if (isDemoRunning && !bDoneDemo) {
      const skeleton = document.createElement('div');
      skeleton.className = 'skeleton';
      bodyB.appendChild(skeleton);
    } else bodyB.appendChild(renderAnswerAndRisks(agentB, 1, onInspect));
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
      <div class="code-bar"><span class="code-font">B · 1차 검색 입력 프롬프트 (${tokens.primary.bPrompt} tok)</span><button type="button" data-act="cp">복사</button></div>
      <pre></pre>
    `;
    code.querySelector('pre').textContent = tokens.promptB;
    code.querySelector('[data-act="cp"]').onclick = (e) => copyWithFeedback(tokens.promptB, e.currentTarget);
    bodyB.appendChild(code);
  }

  const footB = document.createElement('div');
  footB.className = 'arm-foot';
  footB.innerHTML = `
    <span class="tnum">총 ${parsedB.rows.length}행 · ${docB.supplied ? '직접 지정' : '자동 구조화'}</span>
    <div class="foot-actions">
      <button type="button" class="text-action" data-act="source">${docB.supplied ? '읽은 구절' : '원문 대조'}</button>
      <button type="button" class="text-action" data-act="pack">${docB.supplied ? 'B 문서 저장' : 'WebforAI 코드 저장'}</button>
    </div>
  `;
  footB.querySelector('[data-act="source"]').onclick = () => onInspect?.(1, null, 'source');
  footB.querySelector('[data-act="pack"]').onclick = () =>
    onDownload?.(
      docB.supplied ? 'document-b.json' : 'webforai-dataset-' + (hostOf(docB.url) || 'page') + '.json',
      JSON.stringify(
        docB.supplied
          ? {
              url: docB.url,
              entity: profile.name,
              schemaType: profile.schemaType,
              jsonLd: docB.jsonLd,
              format: docB.format,
              raw: docB.raw,
            }
          : {
              ...buildDataset(docB),
              markdown: docB.raw,
              llmsTxt: docB.llmsTxt,
            },
        null,
        2,
      ),
    );
  cardB.append(bodyB, footB);

  grid.append(cardA, cardB);
  return grid;
}
