// Agency-Crafted Executive Analytics Components.
// Pure Pretendard tabular-nums typography, restrained dot indicators, zero AI pill bloat.

import { FACT_CATEGORIES } from '../engine/auditor.js';

const fmtKB = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(2)} MB` : `${(b / 1024).toFixed(1)} KB`);
const esc = (s) =>
  String(s ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

export function renderVerdictShowcase({ docA, parsedA, factsA, agentA, docB, parsedB, factsB, agentB, profile, tokens, audit, onStartDemo, onPrint }) {
  const realBytesA = docA.realLiveBytes || docA.size;
  const sizeDropPct = Math.round(((realBytesA - docB.size) / Math.max(1, realBytesA)) * 100);
  const speedup = Math.round((agentA.projectedAgentSec / Math.max(0.05, agentB.projectedAgentSec)) * 10) / 10;

  const wrap = document.createElement('section');
  wrap.className = 'verdict-showcase';
  wrap.setAttribute('aria-label', 'A/B 핵심 실증 요약');
  wrap.innerHTML = `
    <div class="verdict-top">
      <div class="verdict-brand">
        <span class="verdict-entity-pill">${esc(profile.name)}</span>
        <span class="verdict-sub">${esc(profile.categoryKo)} · ${docA.live ? 'LIVE 실시간 수집 결과' : '실측 캡처 기반 비교'}</span>
      </div>
      <div class="verdict-actions">
        <button type="button" class="btn-dark-ghost" data-act="pdf">PDF 리포트</button>
        <button type="button" class="btn-dark-white" data-act="demo">
          <svg class="ico" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M4 3.2v9.6L12.5 8 4 3.2z"/></svg>
          8초 자동 시연
        </button>
      </div>
    </div>
    <div class="verdict-kpis">
      <div class="vkpi">
        <div class="vkpi-label">AI 에이전트 탐색 속도</div>
        <div class="vkpi-val-row">
          <span class="vkpi-big">${speedup}<span class="vkpi-unit">배</span></span>
          <span class="vkpi-delta">단축</span>
        </div>
        <div class="vkpi-meta">기존 ${agentA.projectedAgentSec}초 → WebforAI ${agentB.projectedAgentSec}초</div>
      </div>
      <div class="vkpi">
        <div class="vkpi-label">입력 토큰 절감 (GPT-5/4o)</div>
        <div class="vkpi-val-row">
          <span class="vkpi-big">${tokens.primary.rawReductionPct}<span class="vkpi-unit">%</span></span>
          <span class="vkpi-delta">절감</span>
        </div>
        <div class="vkpi-meta">${tokens.primary.aRaw.toLocaleString('ko-KR')} → ${tokens.primary.bRaw.toLocaleString('ko-KR')} 토큰</div>
      </div>
      <div class="vkpi">
        <div class="vkpi-label">핵심 정보 발견 순서</div>
        <div class="vkpi-val-row">
          <span class="vkpi-big">${factsA.firstCoreFactRow || '?'}<span style="font-weight:400;color:#52525b;margin:0 6px;font-size:24px">→</span>${factsB.firstCoreFactRow || 2}<span class="vkpi-unit">행</span></span>
          <span class="vkpi-delta">-${sizeDropPct}% 용량</span>
        </div>
        <div class="vkpi-meta">${fmtKB(realBytesA)} → ${fmtKB(docB.size)} 경량화</div>
      </div>
      <div class="vkpi">
        <div class="vkpi-label">8축 AI 판독 준비도</div>
        <div class="vkpi-val-row">
          <span class="vkpi-big">${audit.overallB}<span class="vkpi-unit">점</span></span>
          <span class="vkpi-delta">+${audit.overallB - audit.overallA}점</span>
        </div>
        <div class="vkpi-meta">기존 웹 ${audit.overallA}점 · 정보 밀도 ${parsedA.telemetry.htmlSignalPct}% → ${parsedB.telemetry.htmlSignalPct}%</div>
      </div>
    </div>
  `;

  wrap.querySelector('[data-act="demo"]').onclick = onStartDemo;
  wrap.querySelector('[data-act="pdf"]').onclick = onPrint;
  return wrap;
}

export function renderBurialMap({ parsedA, factsA, parsedB, factsB }) {
  const card = document.createElement('section');
  card.className = 'saas-card';
  const totalA = Math.max(1, parsedA.rows.length);
  const totalB = Math.max(1, parsedB.rows.length);
  const noisePctA = Math.min(82, Math.round((parsedA.telemetry.noiseRowCount / totalA) * 100));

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
        <div class="burial-track-label">B · WebforAI (${totalB}행)</div>
        <div class="burial-track" data-track="b"></div>
        <div class="burial-stat" style="color:var(--ok-dark)">${factsB.firstCoreFactRow || 2}번째 행</div>
      </div>
    </div>
    <p style="font-size:12.5px;color:var(--muted);margin-top:14px">
      빗금 구간은 AI 크롤러가 본문에 도달하기 전 강제로 통과해야 하는 상단 메뉴·헤더 영역입니다. 각 막대에 마우스를 올리면 해당 정보와 행 번호를 확인할 수 있습니다.
    </p>
  `;

  const trackA = card.querySelector('[data-track="a"]');
  for (const f of factsA.coreFacts.slice(0, 24)) {
    const pin = document.createElement('span');
    pin.className = 'burial-pin a';
    pin.style.left = `${Math.max(2, Math.min(98, f.depthPct))}%`;
    pin.title = `기존 웹 ${f.rowId}행 (${f.depthPct}% 지점) · ${f.categoryLabel}: ${f.value}`;
    trackA.appendChild(pin);
  }
  const trackB = card.querySelector('[data-track="b"]');
  for (const f of factsB.coreFacts.slice(0, 24)) {
    const pin = document.createElement('span');
    pin.className = 'burial-pin b';
    pin.style.left = `${Math.max(2, Math.min(98, f.depthPct))}%`;
    pin.title = `WebforAI ${f.rowId}행 (${f.depthPct}% 지점) · ${f.categoryLabel}: ${f.value}`;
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
      <h3>주요 LLM 토큰 절감 및 월간 API 비용 시뮬레이터</h3>
      <div class="meta">브라우저 내 인코딩 계산 · 유료 API 호출 없이 주요 4대 모델 기준 입력량과 예상 비용을 비교합니다.</div>
    </div>
    <button type="button" class="text-action" data-act="save-tok">토큰 리포트 JSON 저장 →</button>
  `;
  head.querySelector('[data-act="save-tok"]').onclick = () =>
    onDownload?.('lenswalk-token-analysis.json', JSON.stringify({ perModel: tokens.perModel, vision: tokens.vision }, null, 2));
  wrap.appendChild(head);

  const grid = document.createElement('div');
  grid.className = 'bento-4';
  tokens.perModel.forEach((m, idx) => {
    const el = document.createElement('article');
    el.className = 'bento-card';
    el.innerHTML = `
      <span class="bento-num">0${idx + 1}</span>
      <div>
        <h4>${esc(m.name)}</h4>
        <span class="enc">${esc(m.encoding)} · $${m.inputPricePer1M}/1M</span>
      </div>
      <div class="tok-line">
        <span>원본 전체</span>
        <span>${m.aRaw.toLocaleString('ko-KR')} → ${m.bRaw.toLocaleString('ko-KR')}</span>
        <span class="delta">-${m.rawReductionPct}%</span>
      </div>
      <div class="tok-line">
        <span>추출 본문</span>
        <span>${m.aBody.toLocaleString('ko-KR')} → ${m.bBody.toLocaleString('ko-KR')}</span>
        <span class="delta">-${m.bodyReductionPct}%</span>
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
        <option value="vision" ${costMode === 'vision' ? 'selected' : ''}>시각 인식 + 본문 (${(tokens.vision.total + tokens.primary.aBody).toLocaleString('ko-KR')} 토큰)</option>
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
        <small>WebforAI 월간 입력 비용</small>
        <strong style="color:var(--ink)">₩${res.krwB.toLocaleString('ko-KR')}</strong>
        <small class="tnum">$${res.usdB.toFixed(2)} · 1회 ${res.tokB.toLocaleString('ko-KR')} 토큰</small>
      </div>
      <div class="cost-box save">
        <small>월간 절감액 (연간 ₩${(res.savedKrw * 12).toLocaleString('ko-KR')})</small>
        <strong>-₩${res.savedKrw.toLocaleString('ko-KR')} (${res.savedPct}%)</strong>
        <small class="tnum">매월 $${res.savedUsd.toFixed(2)} 절감 · 환율 ₩1,420/$ 기준</small>
      </div>
    </div>
  `;

  sim.querySelector('input[type="range"]').oninput = (e) => onCostChange?.({ monthlyVisits: Number(e.target.value) });
  sim.querySelector('[data-sel="model"]').onchange = (e) => onCostChange?.({ costModelId: e.target.value });
  sim.querySelector('[data-sel="basis"]').onchange = (e) => onCostChange?.({ costMode: e.target.value });
  wrap.appendChild(sim);

  return wrap;
}

export function renderAuditSection({ audit, preset, mode, uiState, onCategoryFilter, onInspect, onDownload }) {
  const wrap = document.createElement('div');

  const heading = document.createElement('div');
  heading.className = 'band-heading';
  heading.innerHTML = `
    <h2>8축 AI 기술 판독성 감사로<br><strong>누락 원인을 정확히 진단합니다</strong></h2>
    <p>추상적인 점수가 아니라 실제 HTML 구조·Schema.org JSON-LD·예외 규정 노출 상태를 항목별로 검증합니다.</p>
  `;
  wrap.appendChild(heading);

  const card = document.createElement('section');
  card.className = 'saas-card';

  const head = document.createElement('div');
  head.className = 'card-head';
  head.innerHTML = `
    <div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap">
      <h3>기술 감사 매트릭스</h3>
      <span class="dot-status ${audit.overallA < 55 ? 'scanning' : 'warn'}" style="animation:none"><i></i>기존 홈페이지 ${audit.overallA}점</span>
      <span class="dot-status ok"><i></i>WebforAI ${audit.overallB}점</span>
    </div>
    <button type="button" class="text-action" data-act="dl-audit">감사 결과 JSON 저장 →</button>
  `;
  head.querySelector('[data-act="dl-audit"]').onclick = () =>
    onDownload?.('lenswalk-readiness-audit.json', JSON.stringify(audit, null, 2));
  card.appendChild(head);

  if (preset?.realLiveStats?.actualLdJsonIssue) {
    const callout = document.createElement('div');
    callout.className = 'audit-finding';
    callout.innerHTML = `<strong>핵심 실측 진단</strong>${esc(preset.realLiveStats.actualLdJsonIssue)}`;
    card.appendChild(callout);
  }

  const tblWrap = document.createElement('div');
  tblWrap.className = 'data-table-wrap';
  tblWrap.innerHTML = `
    <table class="data-table">
      <thead>
        <tr>
          <th>점검 항목</th>
          <th>A · 기존 홈페이지</th>
          <th>B · WebforAI</th>
          <th>진단 해설</th>
        </tr>
      </thead>
      <tbody>
        ${audit.axes
          .map(
            (x) => `
          <tr>
            <td><strong>${esc(x.name)}</strong></td>
            <td><span class="td-status ${x.aStatus}"><i></i>${esc(x.aVal.replaceAll('§', '') + (x.aVal.startsWith('§') ? '' : ''))}</span></td>
            <td><span class="td-status ${x.bStatus}"><i></i>${esc(x.bVal.replaceAll('§', ''))}</span></td>
            <td style="color:var(--ink-dim)">${esc(x.note.replaceAll('§', ''))}</td>
          </tr>
        `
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
      <h3>10대 핵심 사실 추출 대조표 (공통 ${audit.commonCount}건)</h3>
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

    const rows = uiState.factCategory ? audit.factPairs.filter((p) => p.category === uiState.factCategory) : audit.factPairs;
    const pairWrap = document.createElement('div');
    pairWrap.className = 'data-table-wrap';
    pairWrap.innerHTML = `
      <table class="data-table">
        <thead>
          <tr><th>분류</th><th>추출된 사실 값</th><th>기존 웹 위치</th><th>WebforAI 위치</th></tr>
        </thead>
        <tbody></tbody>
      </table>
    `;
    const tbody = pairWrap.querySelector('tbody');
    for (const p of rows.slice(0, 60)) {
      const tr = document.createElement('tr');
      tr.style.cursor = 'pointer';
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
        <h3>실전 고객 질문 4종 일괄 벤치마크</h3>
        <div class="meta">실제 고객이 AI에 묻는 4가지 질문으로 기존 웹과 WebforAI의 근거 위치·답변 안정성을 동시에 비교합니다.</div>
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
            <th>WebforAI 근거 위치</th>
            <th>WebforAI 검증 답변 요약</th>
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
        <td><span class="td-status ${r.a.risk.riskScore > 50 ? 'fail' : 'warn'}"><i></i>${r.burialA || '?'}행 · 위험 ${r.a.risk.riskScore}</span></td>
        <td><span class="td-status pass"><i></i>${r.burialB || 2}행 · 위험 ${r.b.risk.riskScore}</span></td>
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
    (s.items || []).map((it, iIdx) => ({ ...it, sceneIndex: sIdx, itemIndex: iIdx, sceneTitle: s.title }))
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
