import { icon } from './icons.js?v=lens6';
// Agency-Crafted Executive Analytics Components.
// Pure Pretendard tabular-nums typography, restrained dot indicators, zero AI pill bloat.

import { FACT_CATEGORIES } from '../engine/auditor.js?v=lens6';
import { botsByRole } from '../engine/crawler.js?v=lens6';

const esc = (s) =>
  String(s ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

export function renderVerdictShowcase({ docA, agentA, docB, agentB, tokens, audit }) {
  const wrap = document.createElement('section');
  wrap.className = 'summary';
  const pct = (a, b) => ((a - b) / Math.max(0.001, a)) * 100;
  const series = [
    ['예상 탐색 시간', agentA.projectedAgentSec, agentB.projectedAgentSec, '초', 'clock-3'],
    ['예상 입력 토큰', tokens.primary.aRaw, tokens.primary.bRaw, '개', 'layers-3'],
    ['문서 크기', (docA.realLiveBytes || docA.size) / 1024, docB.size / 1024, ' KB', 'hard-drive'],
    ['판독성 점수', audit.overallA, audit.overallB, '점', 'gauge'],
  ];
  const display = (n) => n.toLocaleString('ko-KR', { maximumFractionDigits: 2 });
  wrap.innerHTML = series
    .map(([label, a, b, unit, symbol], i) => {
      const diff = i === 3 ? b - a : -pct(a, b);
      const max = Math.max(1, a, b);
      return `<div>
      <header>${icon(symbol, 16)} ${label}</header>
      <strong>${diff > 0 ? '+' : ''}${display(+diff.toFixed(1))}${i === 3 ? '점' : '%'}</strong>
      <div class="mini-row"><span>A</span><i style="--w:${(a / max) * 100}%"></i><span>${display(a)}${unit}</span></div>
      <div class="mini-row"><span>B</span><i style="--w:${(b / max) * 100}%"></i><span>${display(b)}${unit}</span></div>
    </div>`;
    })
    .join('');
  return wrap;
}

export function renderBurialMap({ parsedA, factsA, parsedB, factsB, onInspect }) {
  const card = document.createElement('section');
  card.className = 'saas-card';
  const totalA = Math.max(1, parsedA.rows.length);
  const totalB = Math.max(1, parsedB.rows.length);
  const noisePctA = Math.min(100, Math.round((parsedA.telemetry.noiseRowCount / totalA) * 100));

  card.innerHTML = `
    <div class="card-head">
      <div>
        <h3>핵심 정보 발견 위치 비교</h3>
        <div class="meta">문서 처음(0%)부터 끝(100%) 구간 중 위치·전화·운영시간·마감 규정이 실제로 등장하는 위치를 비교합니다.</div>
      </div>
    </div>
    <div class="burial-viz">
      <div class="burial-track-row">
        <div class="burial-track-label">A · 기존 홈페이지 (${totalA}행)</div>
        <div class="burial-track" data-track="a">
          <div class="burial-noise-zone" style="width:${noisePctA}%" title="상단 글로벌 메뉴·헤더 노이즈 구간"></div>
        </div>
        <div class="burial-stat" style="color:var(--warn)">${factsA.firstCoreFactRow || '?'}번째 행</div>
      </div>
      <div class="burial-track-row">
        <div class="burial-track-label">B · 비교 문서 (${totalB}행)</div>
        <div class="burial-track" data-track="b"></div>
        <div class="burial-stat" style="color:var(--ok-dark)">${factsB.firstCoreFactRow || '—'}번째 행</div>
      </div>
    </div>
    <p style="font-size:12.5px;color:var(--muted);margin-top:14px">
      빗금은 메뉴와 하단 영역이 차지하는 비율입니다. 색이 있는 막대를 누르면 해당 구절이 열립니다.
    </p>
  `;

  const trackA = card.querySelector('[data-track="a"]');
  for (const f of factsA.coreFacts.slice(0, 24)) {
    const pin = document.createElement('button');
    pin.className = 'burial-pin a';
    pin.style.left = `${Math.max(2, Math.min(98, f.depthPct))}%`;
    pin.title = `기존 웹 ${f.rowId}행 (${f.depthPct}% 지점) · ${f.categoryLabel}: ${f.value}`;
    pin.setAttribute('aria-label', pin.title);
    pin.onclick = () => onInspect(0, f.rowId);
    trackA.appendChild(pin);
  }
  const trackB = card.querySelector('[data-track="b"]');
  for (const f of factsB.coreFacts.slice(0, 24)) {
    const pin = document.createElement('button');
    pin.className = 'burial-pin b';
    pin.style.left = `${Math.max(2, Math.min(98, f.depthPct))}%`;
    pin.title = `비교 문서 ${f.rowId}행 (${f.depthPct}% 지점) · ${f.categoryLabel}: ${f.value}`;
    pin.setAttribute('aria-label', pin.title);
    pin.onclick = () => onInspect(1, f.rowId);
    trackB.appendChild(pin);
  }
  return card;
}

export function renderTokenAndCostSection({ tokens, uiState, onCostChange, onDownload }) {
  const wrap = document.createElement('section');
  wrap.className = 'saas-card';

  const head = document.createElement('div');
  head.className = 'card-head';
  head.innerHTML = `
    <div>
      <h3>모델별 토큰과 월간 비용</h3>
      <div class="meta">모델별 가중치와 예시 단가로 계산합니다. 실제 모델 사용량 및 청구액과 차이가 있을 수 있습니다.</div>
    </div>
    <button type="button" class="text-action" data-act="save-tok">토큰 리포트 JSON 저장 →</button>
  `;
  head.querySelector('[data-act="save-tok"]').onclick = () =>
    onDownload?.(
      'lenswalk-token-analysis.json',
      JSON.stringify({ perModel: tokens.perModel, vision: tokens.vision }, null, 2),
    );
  wrap.appendChild(head);

  const grid = document.createElement('div');
  grid.className = 'bento-4';
  tokens.perModel.forEach((m, idx) => {
    const delta = (p) => (p < 0 ? '+' : '') + -p + '%';
    const el = document.createElement('article');
    el.className = 'bento-card';
    el.innerHTML = `
      <span class="bento-num">0${idx + 1}</span>
      <div>
        <h4>${esc(m.name)}</h4>
        <span class="enc">${esc(m.encoding)} · $${m.inputPricePer1M}/1M${m.longPrompt ? ` (${m.longPrompt.over / 10_000}만 토큰 초과 $${m.longPrompt.inputPricePer1M})` : ''}</span>
      </div>
      <div class="tok-line">
        <span>원본 전체</span>
        <span>${m.aRaw.toLocaleString('ko-KR')} → ${m.bRaw.toLocaleString('ko-KR')}</span>
        <span class="delta">${delta(m.rawReductionPct)}</span>
      </div>
      <div class="tok-line">
        <span>추출 본문</span>
        <span>${m.aBody.toLocaleString('ko-KR')} → ${m.bBody.toLocaleString('ko-KR')}</span>
        <span class="delta">${delta(m.bodyReductionPct)}</span>
      </div>
      <div class="tok-line">
        <span>1차 검색 입력</span>
        <span>${m.aPrompt.toLocaleString('ko-KR')} → ${m.bPrompt.toLocaleString('ko-KR')}</span>
        <span class="delta">${m.promptReductionPct >= 0 ? '-' + m.promptReductionPct : '+' + Math.abs(m.promptReductionPct)}%</span>
      </div>
    `;
    grid.appendChild(el);
  });
  wrap.appendChild(grid);

  const visits = uiState.monthlyVisits || 100000;
  const modelId = uiState.costModelId || 'o200k';
  const costMode = uiState.costMode || 'vision';
  const res = tokens.computeMonthlyCost(visits, modelId, costMode);

  const sim = document.createElement('div');
  sim.className = 'cost-sim';
  sim.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
      <strong style="font-size:15px">월간 AI 에이전트 · 검색 봇 조회 규모별 비용 시뮬레이션</strong>
      <span class="tnum" style="font-weight:700;font-size:14px">월 ${visits.toLocaleString('ko-KR')}회 페이지 조회 기준</span>
    </div>
    <div class="cost-controls">
      <input type="range" min="10000" max="1000000" step="10000" value="${visits}" aria-label="월간 AI 조회 횟수">
      <select data-sel="model" aria-label="LLM 모델 선택">
        ${tokens.perModel.map((m) => `<option value="${m.id}" ${m.id === modelId ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}
      </select>
      <select data-sel="basis" aria-label="비교 기준 선택">
        <option value="vision" ${costMode === 'vision' ? 'selected' : ''}>시각 인식 + 본문 (${(tokens.vision.total + tokens.perModel.find((m) => m.id === modelId).aBody).toLocaleString('ko-KR')} 토큰)</option>
        <option value="raw" ${costMode === 'raw' ? 'selected' : ''}>크롤러 원본 HTML 전체</option>
        <option value="body" ${costMode === 'body' ? 'selected' : ''}>HTML 본문 추출 텍스트</option>
      </select>
    </div>
    <div class="cost-outputs">
      <div class="cost-box">
        <small>기존 홈페이지 월간 입력 비용</small>
        <strong style="color:var(--warn)">₩${res.krwA.toLocaleString('ko-KR')}</strong>
        <small class="tnum">$${res.usdA.toFixed(2)} · 1회 ${res.tokA.toLocaleString('ko-KR')} 토큰</small>
      </div>
      <div class="cost-box">
        <small>비교 문서 월간 입력 비용</small>
        <strong style="color:var(--ink)">₩${res.krwB.toLocaleString('ko-KR')}</strong>
        <small class="tnum">$${res.usdB.toFixed(2)} · 1회 ${res.tokB.toLocaleString('ko-KR')} 토큰</small>
      </div>
      <div class="cost-box save">
        <small>월간 차액 (연간 ₩${(res.savedKrw * 12).toLocaleString('ko-KR')})</small>
        <strong>₩${res.savedKrw.toLocaleString('ko-KR')} (${res.savedPct}%)</strong>
        <small class="tnum">매월 $${res.savedUsd.toFixed(2)} 차이 · 환율 ₩1,420/$ 기준</small>
      </div>
    </div>
  `;

  const range = sim.querySelector('input[type="range"]');
  range.oninput = () => {
    const value = Number(range.value);
    const next = tokens.computeMonthlyCost(value, modelId, costMode);
    sim.querySelector('.tnum').textContent = '월 ' + value.toLocaleString('ko-KR') + '회 페이지 조회 기준';
    const outputs = sim.querySelectorAll('.cost-box');
    for (const [i, side] of ['A', 'B'].entries()) {
      outputs[i].querySelector('strong').textContent = '₩' + next['krw' + side].toLocaleString('ko-KR');
      outputs[i].querySelector('.tnum').textContent =
        '$' +
        next['usd' + side].toFixed(2) +
        ' · 1회 ' +
        next['tok' + side].toLocaleString('ko-KR') +
        ' 토큰';
    }
    outputs[2].querySelector('small').textContent =
      '월간 차액 (연간 ₩' + (next.savedKrw * 12).toLocaleString('ko-KR') + ')';
    outputs[2].querySelector('strong').textContent =
      '₩' + next.savedKrw.toLocaleString('ko-KR') + ' (' + next.savedPct + '%)';
    outputs[2].querySelector('.tnum').textContent =
      '매월 $' + next.savedUsd.toFixed(2) + ' 차이 · 환율 ₩1,420/$ 기준';
    uiState.monthlyVisits = value;
  };
  sim.querySelector('[data-sel="model"]').onchange = (e) => onCostChange?.({ costModelId: e.target.value });
  sim.querySelector('[data-sel="basis"]').onchange = (e) => onCostChange?.({ costMode: e.target.value });
  wrap.appendChild(sim);

  return wrap;
}

export function renderAuditSection({
  audit,
  docB,
  preset,
  mode,
  uiState,
  onCategoryFilter,
  onInspect,
  onDownload,
}) {
  const wrap = document.createElement('div');

  const card = document.createElement('section');
  card.className = 'saas-card';

  const head = document.createElement('div');
  head.className = 'card-head';
  head.innerHTML = `
    <div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap">
      <h3>판독성 진단 · 8개 항목${docB.supplied ? '' : ' (B는 위키 텍스트 기준)'}</h3>
      <span class="dot-status ${audit.overallA < 55 ? 'warn' : 'ok'}" style="animation:none"><i></i>기존 홈페이지 ${audit.overallA}점</span>
      <span class="dot-status ${audit.overallB < 55 ? 'warn' : 'ok'}"><i></i>비교 문서 ${audit.overallB}점</span>
    </div>
    <button type="button" class="text-action" data-act="dl-audit">감사 결과 JSON 저장 →</button>
  `;
  head.querySelector('[data-act="dl-audit"]').onclick = () =>
    onDownload?.('lenswalk-readiness-audit.json', JSON.stringify(audit, null, 2));
  card.appendChild(head);

  if (preset?.scenes && preset?.realLiveStats?.actualLdJsonIssue) {
    const callout = document.createElement('div');
    callout.className = 'audit-finding';
    callout.innerHTML = `<strong>예시 원문 진단</strong>${esc(preset.realLiveStats.actualLdJsonIssue)}`;
    card.appendChild(callout);
  }

  if (audit.crawler) {
    const c = audit.crawler;
    const box = document.createElement('div');
    box.className = 'audit-finding crawler-audit';
    const files = [
      `robots.txt ${c.hasRobots ? '확인' : '미발견'}`,
      `sitemap.xml ${c.hasSitemap ? '확인' : '미발견'}`,
      `llms.txt ${c.hasLlms ? '확인' : '미발견'}`,
    ].join(' · ');
    const { search, training, blockedSearch, blockedTraining } = botsByRole(c);
    const headline = blockedSearch.length
      ? `AI 검색 봇 차단 감지 (${blockedSearch.map((b) => b.name).join(', ')})`
      : 'AI 검색 봇 차단 규칙 없음';
    const note = blockedTraining.length
      ? ` · 학습용 봇 ${blockedTraining.map((b) => b.name).join(', ')} 차단은 검색 노출과 별개이며 감점하지 않습니다.`
      : '';
    const botHtml = [...search, ...training]
      .map(
        (b) =>
          `<span class="bot-chip ${b.allowed ? 'ok' : b.role === 'training' ? '' : 'warn'}" title="${esc(b.label)} · ${esc(b.rule || '')}">${esc(b.name)} <b>${b.allowed ? '허용' : '차단'}${b.role === 'training' ? ' · 학습용' : ''}</b></span>`,
      )
      .join('');
    box.innerHTML = `<strong>${esc(headline)}</strong><span>${esc(files + note)}</span><div class="bot-strip">${botHtml}</div>`;
    card.appendChild(box);
  }

  const tblWrap = document.createElement('div');
  tblWrap.className = 'data-table-wrap';
  tblWrap.innerHTML = `
    <table class="data-table">
      <thead>
        <tr>
          <th>점검 항목</th>
          <th>A · 기존 홈페이지</th>
          <th>B · 비교 문서</th>
          <th>진단 해설</th>
        </tr>
      </thead>
      <tbody>
        ${audit.axes
          .map(
            (x) => `
          <tr>
            <td><strong>${esc(x.name)}</strong></td>
            <td><span class="td-status ${x.aStatus}"><i></i>${esc(x.aVal.replaceAll('§', ''))}</span></td>
            <td><span class="td-status ${x.bStatus}"><i></i>${esc(x.bVal.replaceAll('§', ''))}</span></td>
            <td style="color:var(--ink-dim)">${esc(x.note.replaceAll('§', ''))}</td>
          </tr>
        `,
          )
          .join('')}
      </tbody>
    </table>
  `;
  card.appendChild(tblWrap);

  if (mode === 'read') {
    const subHead = document.createElement('div');
    subHead.className = 'card-head';
    subHead.style.marginTop = '28px';
    subHead.innerHTML = `
      <h3>추출 정보 대조표 (공통 ${audit.commonCount}건)</h3>
      <div style="display:flex;gap:5px;flex-wrap:wrap" data-cats></div>
    `;
    const catsWrap = subHead.querySelector('[data-cats]');
    const allBtn = document.createElement('button');
    allBtn.type = 'button';
    allBtn.className = 'soft-btn' + (!uiState.factCategory ? ' on' : '');
    allBtn.textContent = '전체';
    allBtn.onclick = () => onCategoryFilter?.('');
    catsWrap.appendChild(allBtn);

    for (const c of FACT_CATEGORIES) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'soft-btn' + (uiState.factCategory === c.key ? ' on' : '');
      b.textContent = c.label;
      b.onclick = () => onCategoryFilter?.(c.key);
      catsWrap.appendChild(b);
    }
    card.appendChild(subHead);

    const rows = uiState.factCategory
      ? audit.factPairs.filter((p) => p.category === uiState.factCategory)
      : audit.factPairs;
    const pairWrap = document.createElement('div');
    pairWrap.className = 'data-table-wrap';
    pairWrap.innerHTML = `
      <table class="data-table">
        <thead>
          <tr><th>분류</th><th>추출된 사실 값</th><th>기존 웹 위치</th><th>비교 문서 위치</th></tr>
        </thead>
        <tbody></tbody>
      </table>
    `;
    const tbody = pairWrap.querySelector('tbody');
    for (const p of rows.slice(0, 60)) {
      const tr = document.createElement('tr');
      tr.style.cursor = 'pointer';
      tr.tabIndex = 0;
      tr.onkeydown = (e) => {
        if (e.key === 'Enter') tr.click();
      };
      tr.onclick = () => onInspect?.(p.bRow ? 1 : 0, p.bRow || p.aRow);
      tr.innerHTML = `
        <td style="color:var(--muted);font-size:12.5px">${esc(p.categoryLabel)}</td>
        <td><strong>${esc(p.value)}</strong></td>
        <td class="tnum" style="color:var(--warn)">${p.aRow ? `${p.aRow}행 (${p.aDepth}%)` : '미추출'}</td>
        <td class="tnum" style="color:var(--ok-dark)">${p.bRow ? `${p.bRow}행 (${p.bDepth}%)` : '푸터·중복 제외'}</td>
      `;
      tbody.appendChild(tr);
    }
    card.appendChild(pairWrap);
  }

  wrap.appendChild(card);
  return wrap;
}

export function renderBatchBenchmarkSection({ batchResults, onRunBatch, onSelectQuestion }) {
  const card = document.createElement('section');
  card.className = 'saas-card';
  card.innerHTML = `
    <div class="card-head">
      <div>
        <h3>질문 4개 한 번에 비교하기</h3>
        <div class="meta">질문을 선택하면 양쪽의 답변과 근거를 볼 수 있습니다.</div>
      </div>
      <button type="button" class="btn-pill-black" data-act="run-batch">4종 질문 일괄 실행</button>
    </div>
  `;
  card.querySelector('[data-act="run-batch"]').onclick = onRunBatch;

  if (batchResults?.length) {
    const wrap = document.createElement('div');
    wrap.className = 'data-table-wrap';
    wrap.innerHTML = `
      <table class="data-table">
        <thead>
          <tr>
            <th>고객 질문</th>
            <th>기존 웹 근거 위치</th>
            <th>비교 문서 근거 위치</th>
            <th>비교 문서 검증 답변 요약</th>
          </tr>
        </thead>
        <tbody></tbody>
      </table>
    `;
    const tbody = wrap.querySelector('tbody');
    for (const r of batchResults) {
      const tr = document.createElement('tr');
      tr.style.cursor = 'pointer';
      tr.onclick = () => onSelectQuestion?.(r.task);
      tr.innerHTML = `
        <td><strong>${esc(r.task)}</strong></td>
        <td><span class="td-status ${r.burialA ? 'pass' : 'warn'}"><i></i>${r.burialA || '?'}행</span></td>
        <td><span class="td-status ${r.burialB ? 'pass' : 'warn'}"><i></i>${r.burialB || '—'}행</span></td>
        <td style="color:var(--ink-dim);font-size:13px">${esc(r.b.answer.replace(/\n/g, ' ').slice(0, 110))}</td>
      `;
      tbody.appendChild(tr);
    }
    card.appendChild(wrap);
  }
  return card;
}

export function renderVisionLogSection({ scenes, onSelectSceneItem, onExportCsv }) {
  if (!scenes?.length) return null;
  const allItems = scenes.flatMap((s, sIdx) =>
    (s.items || []).map((it, iIdx) => ({ ...it, sceneIndex: sIdx, itemIndex: iIdx, sceneTitle: s.title })),
  );
  if (!allItems.length) return null;

  const card = document.createElement('section');
  card.className = 'saas-card';
  card.innerHTML = `
    <div class="card-head">
      <div>
        <h3>시각 인식 타임라인 기록 (${allItems.length}건 · 총 ${(scenes.length * 1105).toLocaleString('ko-KR')} 시각 토큰)</h3>
        <div class="meta">각 항목을 클릭하면 상단 브라우저 화면의 해당 인식 위치로 바로 이동합니다.</div>
      </div>
      <button type="button" class="text-action" data-act="csv">기록 CSV 저장 →</button>
    </div>
    <div class="data-table-wrap">
      <table class="data-table">
        <thead><tr><th>장면</th><th>시각</th><th>분류</th><th>인식된 내용</th></tr></thead>
        <tbody></tbody>
      </table>
    </div>
  `;
  card.querySelector('[data-act="csv"]').onclick = () => onExportCsv?.(allItems);

  const tbody = card.querySelector('tbody');
  for (const it of allItems) {
    const tr = document.createElement('tr');
    tr.style.cursor = 'pointer';
    tr.tabIndex = 0;
    tr.onkeydown = (e) => {
      if (e.key === 'Enter') tr.click();
    };
    tr.onclick = () => onSelectSceneItem?.(it.sceneIndex, it.itemIndex);
    const cls = it.type === 'exception' ? 'fail' : it.type === 'fact' ? 'pass' : 'warn';
    tr.innerHTML = `
      <td class="tnum">0${it.sceneIndex + 1}</td>
      <td class="tnum">${it.time.toFixed(1)}초</td>
      <td><span class="td-status ${cls}"><i></i>${esc(it.label)}</span></td>
      <td>${esc(it.value)}</td>
    `;
    tbody.appendChild(tr);
  }
  return card;
}
