// Lenswalk by WebforAI — Main Application Controller
import { PRESETS, findPresetByUrl } from './data/presets.js?v=20261221b';
import { normalizePublicUrl, fetchLiveDocument, fetchLiveScreenshot } from './engine/fetcher.js?v=20261221b';
import { parseDocument, byteLength } from './engine/parser.js?v=20261221b';
import { optimizeForWebforAI } from './engine/optimizer.js?v=20261221b';
import { analyzeTokens } from './engine/tokenizer.js?v=20261221b';
import { extractMachineFacts, auditReadability } from './engine/auditor.js?v=20261221b';
import { runAgentSide, runBatchBenchmark } from './engine/agent.js?v=20261221b';
import { sliceScreenshotIntoScenes } from './ui/visual-stage.js?v=20261221b';
import { renderDualPanels } from './ui/panels.js?v=20261221b';
import {
  renderVerdictShowcase,
  renderBurialMap,
  renderTokenAndCostSection,
  renderAuditSection,
  renderBatchBenchmarkSection,
  renderVisionLogSection,
} from './ui/analytics.js?v=20261221b';
import { DemoDirector } from './ui/demo.js?v=20261221b';

const $ = (id) => document.getElementById(id);

const MODE_META = {
  cockpit: {
    titleHtml: 'AI가 귀사의 웹을 어떻게 읽는지<br><strong>실시간 A/B로 직접 확인하세요</strong>',
    pageTitle: '통합 A/B 비교',
    lead: '기존 웹(A)과 WebforAI 최적화 웹(B)을 시각 스캔·구조화 스키마·토큰 비용·AI 질문 추론으로 한 화면에서 비교합니다.',
  },
  agent: {
    titleHtml: '동일한 고객 질문에<br><strong>두 AI 에이전트가 답하는 과정</strong>',
    pageTitle: 'AI 에이전트 비교',
    lead: '같은 검색 필터와 마감·규정 검증 도구를 양쪽에 적용해 근거 매몰 위치와 오안내 위험을 정밀 대조합니다.',
  },
  llm: {
    titleHtml: '대형 LLM 입력 토큰과<br><strong>월간 AI 비용 격차를 확인하세요</strong>',
    pageTitle: 'LLM 토큰·비용 분석',
    lead: 'GPT-5/4o · GPT-4 · Claude Sonnet 5.5 · Gemini 기준 원본 HTML·본문·Vision 토큰과 월간 비용을 계산합니다.',
  },
  read: {
    titleHtml: '기계 판독성과 8축 감사로<br><strong>AI 검색 누락 원인을 진단합니다</strong>',
    pageTitle: '기계 판독성 비교',
    lead: '10대 핵심 사실 추출 위치(§ID)와 Schema.org JSON-LD 완결성을 감사하고 WebforAI 구조화 코드를 즉시 생성합니다.',
  },
  vision: {
    titleHtml: '화면 스크롤 시각 인식 vs<br><strong>WebforAI 구조화 직접 조회</strong>',
    pageTitle: '시각 인식 비교',
    lead: 'Computer-Use 시각 에이전트의 뷰포트 스캔·Vision 토큰 소모와 WebforAI 구조화 문서 조회를 실시간 대조합니다.',
  },
};

function readInitialMode() {
  const m = new URLSearchParams(location.search).get('mode');
  return MODE_META[m] ? m : 'cockpit';
}

const state = {
  mode: readInitialMode(),
  presetId: 'hongyuan',
  isLive: false,
  docA: null,
  parsedA: null,
  factsA: null,
  agentA: null,
  docB: null,
  parsedB: null,
  factsB: null,
  agentB: null,
  profile: null,
  tokens: null,
  audit: null,
  scenes: null,
  batchResults: null,
  abortCtrl: null,
  uiState: {
    bTab: 'card',
    sceneIndex: 0,
    itemIndex: -1,
    showOverlay: true,
    factCategory: '',
    monthlyVisits: 100000,
    costModelId: 'o200k',
    costMode: 'vision',
  },
  demoState: { active: false },
};

const demoDirector = new DemoDirector((ds) => {
  state.demoState = ds;
  renderDemoBanner();
  renderPanelsAndAnalytics(true);
});

function downloadText(filename, content, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function showStatus(msg) {
  $('statusText').textContent = msg;
  $('statusBanner').hidden = !msg;
}

function showError(msg) {
  $('errorText').textContent = msg;
  $('errorBanner').hidden = !msg;
}

function setMode(nextMode, updateUrl = true) {
  if (!MODE_META[nextMode]) return;
  state.mode = nextMode;
  if (updateUrl) {
    const u = new URL(location.href);
    if (nextMode === 'cockpit') u.searchParams.delete('mode');
    else u.searchParams.set('mode', nextMode);
    history.replaceState(null, '', u);
  }
  document.querySelectorAll('#modeNav .mode-tab').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.mode === nextMode);
  });
  $('modeHeading').innerHTML = MODE_META[nextMode].titleHtml;
  $('modeLead').textContent = MODE_META[nextMode].lead;
  document.title = `WebforAI Lenswalk · ${MODE_META[nextMode].pageTitle}`;
  renderAll();
}

function startOrStopDemo() {
  if (state.demoState?.active) {
    demoDirector.stop();
    return;
  }
  if (state.mode !== 'cockpit' && state.mode !== 'vision') {
    setMode('cockpit');
  }
  $('verdictMount').scrollIntoView({ behavior: 'smooth', block: 'start' });
  demoDirector.start({
    agentA: state.agentA,
    agentB: state.agentB,
    scenes: state.scenes,
  });
}

function computeAll({ docA, suppliedDocB = null, task, preset = null, customScenes = null }) {
  const parsedA = parseDocument(docA);
  const factsA = extractMachineFacts(parsedA);

  let docB, parsedB, profile;
  if (suppliedDocB) {
    parsedB = parseDocument(suppliedDocB);
    const autoRef = optimizeForWebforAI(docA, parsedA);
    profile = autoRef.profile;
    docB = {
      ...suppliedDocB,
      via: `별도 지정 B URL (${suppliedDocB.via})`,
      profile,
      jsonLd: autoRef.docB.jsonLd,
      jsonLdString: autoRef.docB.jsonLdString,
      llmsTxt: autoRef.docB.llmsTxt,
      removedRows: Math.max(0, parsedA.rows.length - parsedB.rows.length),
    };
  } else {
    const opt = optimizeForWebforAI(docA, parsedA);
    docB = opt.docB;
    parsedB = opt.parsedB;
    profile = opt.profile;
  }

  const factsB = extractMachineFacts(parsedB);
  const scenes = customScenes || preset?.scenes || null;

  const agentA = runAgentSide({ armIndex: 0, doc: docA, parsed: parsedA, task, profile, scenes });
  const agentB = runAgentSide({ armIndex: 1, doc: docB, parsed: parsedB, task, profile, scenes });

  const tokens = analyzeTokens({ docA, parsedA, docB, parsedB, agentA, agentB, task, scenes });
  const audit = auditReadability({ docA, parsedA, factsA, docB, parsedB, factsB, profile });

  Object.assign(state, {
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
    audit,
    scenes,
    batchResults: null,
  });
}

function loadPreset(presetId) {
  demoDirector.stop();
  showError('');
  showStatus('');
  const preset = PRESETS.find((p) => p.id === presetId) || PRESETS[0];
  state.presetId = preset.id;
  state.isLive = false;
  state.uiState.sceneIndex = 0;
  state.uiState.itemIndex = -1;
  state.uiState.factCategory = '';

  $('urlInput').value = preset.url;
  $('bUrlInput').value = '';
  $('bUrlRow').hidden = true;
  $('togglePairBtn').textContent = '+ B 주소 지정';
  $('togglePairBtn').setAttribute('aria-expanded', 'false');
  $('taskInput').value = preset.defaultTask;

  const docA = {
    url: preset.url,
    raw: preset.html,
    size: byteLength(preset.html),
    realLiveBytes: preset.realLiveStats?.jinaHtmlBytes || byteLength(preset.html),
    realLiveDomNodes: preset.realLiveStats?.domNodes || null,
    format: 'HTML',
    via: preset.capturedAt,
    live: false,
  };

  computeAll({ docA, task: preset.defaultTask, preset });
  renderPresets();
  renderQuickQuestions(preset);
  renderAll();
}

function rerunQuestionOnly(newTask) {
  const task = String(newTask || '').trim();
  if (!task || !state.docA) return;
  $('taskInput').value = task;
  state.agentA = runAgentSide({
    armIndex: 0,
    doc: state.docA,
    parsed: state.parsedA,
    task,
    profile: state.profile,
    scenes: state.scenes,
  });
  state.agentB = runAgentSide({
    armIndex: 1,
    doc: state.docB,
    parsed: state.parsedB,
    task,
    profile: state.profile,
    scenes: state.scenes,
  });
  state.tokens = analyzeTokens({
    docA: state.docA,
    parsedA: state.parsedA,
    docB: state.docB,
    parsedB: state.parsedB,
    agentA: state.agentA,
    agentB: state.agentB,
    task,
    scenes: state.scenes,
  });
  renderQuickQuestions(PRESETS.find((p) => p.id === state.presetId));
  renderAll();
}

async function runLiveAnalysis() {
  if (state.abortCtrl) {
    state.abortCtrl.abort();
    return;
  }
  demoDirector.stop();
  showError('');

  let urlA, urlB = '';
  try {
    urlA = normalizePublicUrl($('urlInput').value);
    if (!$('bUrlRow').hidden && $('bUrlInput').value.trim()) {
      urlB = normalizePublicUrl($('bUrlInput').value);
    }
  } catch (e) {
    showError(e.message);
    return;
  }

  const task = $('taskInput').value.trim() || '이 페이지의 핵심 운영 정보와 주의사항을 근거와 함께 요약해 주세요.';
  const ctrl = new AbortController();
  state.abortCtrl = ctrl;
  $('runLiveBtn').textContent = '수집 중단';
  $('runLiveBtn').classList.add('stop');

  try {
    showStatus(`${new URL(urlA).hostname} 원문 실시간 수집 중...`);
    const docA = await fetchLiveDocument(urlA, ctrl.signal, showStatus);
    let suppliedB = null;
    if (urlB) {
      showStatus(`B 주소(${new URL(urlB).hostname}) 동시 수집 중...`);
      suppliedB = await fetchLiveDocument(urlB, ctrl.signal, showStatus);
    }
    showStatus('DOM 파싱 · WebforAI 3단계 구조화 · 토큰/감사 계산 중...');
    const matchedPreset = findPresetByUrl(urlA);
    state.isLive = true;
    state.presetId = matchedPreset?.id || '';
    state.uiState.sceneIndex = 0;
    state.uiState.itemIndex = -1;

    computeAll({
      docA,
      suppliedDocB: suppliedB,
      task,
      preset: matchedPreset,
      customScenes: matchedPreset?.scenes || null,
    });
    renderPresets();
    renderQuickQuestions(matchedPreset);
    renderAll();
    showStatus('');
  } catch (err) {
    showError(ctrl.signal.aborted ? '실시간 분석을 중단했습니다.' : err.message || '실시간 페이지를 분석할 수 없습니다.');
    showStatus('');
  } finally {
    state.abortCtrl = null;
    $('runLiveBtn').textContent = '실시간 분석';
    $('runLiveBtn').classList.remove('stop');
  }
}

async function triggerLiveScreenshot() {
  if (!state.docA) return;
  showError('');
  const ctrl = new AbortController();
  try {
    showStatus('실시간 페이지 렌더링 스크린샷 캡처 중...');
    const shot = await fetchLiveScreenshot(state.docA.url, ctrl.signal, showStatus);
    showStatus(`캡처 완료 (${(shot.bytes / 1024).toFixed(0)} KB) · 뷰포트 분할 중...`);
    const scenes = await sliceScreenshotIntoScenes(shot.blob, state.docA.url);
    state.scenes = scenes;
    state.uiState.sceneIndex = 0;
    state.uiState.itemIndex = -1;
    state.tokens = analyzeTokens({
      docA: state.docA,
      parsedA: state.parsedA,
      docB: state.docB,
      parsedB: state.parsedB,
      agentA: state.agentA,
      agentB: state.agentB,
      task: $('taskInput').value.trim(),
      scenes,
    });
    showStatus('');
    renderAll();
  } catch (err) {
    showStatus('');
    showError(err.message || '실시간 화면 캡처에 실패했습니다.');
  }
}

function openInspector(armIndex, highlightRowId = null, initialView = 'rows') {
  const isB = armIndex === 1;
  const doc = isB ? state.docB : state.docA;
  const parsed = isB ? state.parsedB : state.parsedA;
  if (!doc || !parsed) return;

  let view = initialView;
  $('inspectTitle').textContent = isB ? 'B · WebforAI 구조화 문서 인스펙터' : 'A · 기존 웹 원문 인스펙터';

  const views = [
    ['rows', `읽은 구절 (${parsed.rows.length})`],
    ['raw', isB ? 'Markdown 원문' : '원본 HTML'],
  ];
  if (isB && doc.lineage) views.push(['source', '줄별 원문 대조']);

  const renderModalBody = () => {
    const tabsEl = $('inspectTabs');
    tabsEl.replaceChildren();
    for (const [k, label] of views) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'soft-btn' + (view === k ? ' on' : '');
      b.textContent = label;
      b.onclick = () => {
        view = k;
        renderModalBody();
      };
      tabsEl.appendChild(b);
    }

    const body = $('inspectBody');
    body.replaceChildren();
    let focusEl = null;

    if (view === 'raw') {
      const pre = document.createElement('pre');
      pre.style.cssText = 'font:12px/1.65 var(--code);white-space:pre-wrap;color:var(--ink-2)';
      pre.textContent = doc.raw;
      body.appendChild(pre);
    } else if (view === 'source' && doc.lineage) {
      for (const row of parsed.rows) {
        const hit = highlightRowId ? row.id === highlightRowId : false;
        const div = document.createElement('div');
        div.className = 'inspect-line' + (hit ? ' hit' : '');
        const srcRef = (row.sourceIds || []).map((id) => `A ${id}행`).join(', ');
        div.innerHTML = `<b>B ${row.id}행 ← ${srcRef || '—'}</b><div></div>`;
        div.lastElementChild.textContent = row.text;
        body.appendChild(div);
        if (hit && !focusEl) focusEl = div;

        for (const sid of row.sourceIds || []) {
          const orig = doc.sourceRows?.[sid - 1];
          if (orig) {
            const sub = document.createElement('div');
            sub.className = 'inspect-line';
            sub.style.opacity = '0.72';
            sub.innerHTML = `<b style="color:var(--warn)">원문 ${sid}행 (${orig.kind})</b><div></div>`;
            sub.lastElementChild.textContent = orig.text;
            body.appendChild(sub);
          }
        }
      }
    } else {
      for (const row of parsed.rows) {
        const hit = highlightRowId ? row.id === highlightRowId : false;
        const div = document.createElement('div');
        div.className = 'inspect-line' + (hit ? ' hit' : '');
        const tagColor = row.nav || row.footer ? 'var(--muted)' : isB ? 'var(--ok-dark)' : 'var(--warn)';
        div.innerHTML = `<b style="color:${tagColor}">${row.id}행 · ${row.kind}</b><div></div>`;
        div.lastElementChild.textContent = row.text;
        body.appendChild(div);
        if (hit && !focusEl) focusEl = div;
      }
    }
    if (focusEl) requestAnimationFrame(() => focusEl.scrollIntoView({ block: 'center' }));
  };

  renderModalBody();
  $('inspectModal').showModal();
}

function renderPresets() {
  const strip = $('presetStrip');
  strip.replaceChildren();
  for (const p of PRESETS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'preset-pill' + (!state.isLive && state.presetId === p.id ? ' active' : '');
    b.innerHTML = `<small>${p.badge}</small><span>${p.name}</span>`;
    b.onclick = () => loadPreset(p.id);
    strip.appendChild(b);
  }
}

function renderQuickQuestions(preset) {
  const strip = $('quickQStrip');
  strip.replaceChildren();
  const questions = preset?.quickTasks || [
    '이 페이지의 핵심 운영시간과 마감 조건을 근거와 함께 알려 주세요.',
    '대표 전화번호와 위치, 이용 제한 규정을 알려 주세요.',
    '이 페이지의 핵심 내용을 근거와 함께 요약해 주세요.',
  ];
  const curQ = $('taskInput').value.trim();
  for (const q of questions) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'q-chip' + (curQ === q ? ' active' : '');
    b.textContent = q;
    b.title = q;
    b.onclick = () => rerunQuestionOnly(q);
    strip.appendChild(b);
  }
}

function renderDemoBanner() {
  const ds = state.demoState;
  const banner = $('demoBanner');
  const btn = $('demoBtn');
  const lbl = $('demoBtnText');
  if (ds?.active) {
    banner.hidden = false;
    $('demoHeadline').textContent = ds.headline;
    $('demoSubline').textContent = ds.subline;
    $('demoBar').style.width = `${ds.progress}%`;
    if (lbl) lbl.textContent = '시연 중지';
    btn.classList.add('running');
  } else {
    banner.hidden = true;
    if (lbl) lbl.textContent = '8초 자동 시연';
    btn.classList.remove('running');
  }
}

function renderPanelsAndAnalytics(panelsOnly = false) {
  if (!state.docA || !state.docB) return;

  const badge = $('sourceBadge');
  badge.classList.toggle('live', state.isLive);
  $('sourceBadgeText').textContent = state.isLive
    ? `LIVE 실시간 실측 · ${state.docA.via}`
    : `실측 스냅샷 · ${state.docA.via}`;

  if (!panelsOnly) {
    $('verdictMount').replaceChildren(
      renderVerdictShowcase({
        docA: state.docA,
        parsedA: state.parsedA,
        factsA: state.factsA,
        agentA: state.agentA,
        docB: state.docB,
        parsedB: state.parsedB,
        factsB: state.factsB,
        agentB: state.agentB,
        profile: state.profile,
        tokens: state.tokens,
        audit: state.audit,
        onStartDemo: startOrStopDemo,
        onPrint: () => window.print(),
      })
    );
  }

  const preset = PRESETS.find((p) => p.id === state.presetId) || null;

  $('panelsMount').replaceChildren(
    renderDualPanels({
      mode: state.mode,
      docA: state.docA,
      parsedA: state.parsedA,
      factsA: state.factsA,
      agentA: state.agentA,
      docB: state.docB,
      parsedB: state.parsedB,
      factsB: state.factsB,
      agentB: state.agentB,
      profile: state.profile,
      tokens: state.tokens,
      scenes: state.scenes,
      uiState: state.uiState,
      demoState: state.demoState,
      onInspect: openInspector,
      onSceneChange: (patch) => {
        Object.assign(state.uiState, patch);
        renderPanelsAndAnalytics(true);
      },
      onCaptureLive: triggerLiveScreenshot,
      onBTabChange: (tab) => {
        state.uiState.bTab = tab;
        renderPanelsAndAnalytics(true);
      },
      onGrade: (armIndex, val) => {
        const target = armIndex === 0 ? state.agentA : state.agentB;
        target.grade = target.grade === val ? null : val;
        renderPanelsAndAnalytics(true);
      },
      onDownload: (name, text) => downloadText(name, text),
    })
  );

  if (panelsOnly) return;

  const analytics = $('analyticsMount');
  analytics.replaceChildren();
  const auditMount = $('auditMount');
  auditMount.replaceChildren();

  if (['cockpit', 'read', 'agent'].includes(state.mode)) {
    analytics.appendChild(
      renderBurialMap({
        parsedA: state.parsedA,
        factsA: state.factsA,
        parsedB: state.parsedB,
        factsB: state.factsB,
      })
    );
  }

  if (state.mode === 'agent') {
    analytics.appendChild(
      renderBatchBenchmarkSection({
        preset,
        batchResults: state.batchResults,
        onRunBatch: () => {
          const tasks = preset?.quickTasks || [
            $('taskInput').value.trim(),
            '대표 연락처와 위치 정보를 알려 주세요.',
            '운영시간 및 마감·예외 규정을 알려 주세요.',
            '페이지 핵심 정보를 근거와 함께 요약해 주세요.',
          ];
          state.batchResults = runBatchBenchmark({
            docA: state.docA,
            parsedA: state.parsedA,
            docB: state.docB,
            parsedB: state.parsedB,
            tasks,
            profile: state.profile,
            scenes: state.scenes,
          });
          renderPanelsAndAnalytics(false);
        },
        onSelectQuestion: (q) => rerunQuestionOnly(q),
      })
    );
  }

  if (state.mode === 'cockpit' || state.mode === 'llm') {
    analytics.appendChild(
      renderTokenAndCostSection({
        tokens: state.tokens,
        uiState: state.uiState,
        onCostChange: (patch) => {
          Object.assign(state.uiState, patch);
          renderPanelsAndAnalytics(false);
        },
        onDownload: (name, text) => downloadText(name, text, 'application/json;charset=utf-8'),
      })
    );
  }

  if (state.mode === 'vision') {
    const vLog = renderVisionLogSection({
      scenes: state.scenes,
      onSelectSceneItem: (sceneIndex, itemIndex) => {
        state.uiState.sceneIndex = sceneIndex;
        state.uiState.itemIndex = itemIndex;
        renderPanelsAndAnalytics(true);
        $('panelsMount').scrollIntoView({ behavior: 'smooth', block: 'start' });
      },
      onExportCsv: (items) => {
        const header = ['장면', '시각(s)', '유형', '라벨', '인식내용'];
        const rows = items.map((it) => [it.sceneIndex + 1, it.time, it.type, it.label, it.value]);
        const csv = [header, ...rows]
          .map((r) => r.map((v) => `"${String(v).replaceAll('"', '""')}"`).join(','))
          .join('\r\n');
        downloadText('lenswalk-vision-log.csv', '\ufeff' + csv, 'text/csv;charset=utf-8');
      },
    });
    if (vLog) analytics.appendChild(vLog);
  }

  $('analyticsBand').hidden = !analytics.childElementCount;

  if (state.mode === 'cockpit' || state.mode === 'read') {
    auditMount.appendChild(
      renderAuditSection({
        audit: state.audit,
        preset,
        mode: state.mode,
        uiState: state.uiState,
        onCategoryFilter: (cat) => {
          state.uiState.factCategory = cat;
          renderPanelsAndAnalytics(false);
        },
        onInspect: openInspector,
        onDownload: (name, text) => downloadText(name, text, 'application/json;charset=utf-8'),
      })
    );
    $('auditBand').hidden = false;
  } else {
    $('auditBand').hidden = true;
  }
}

function renderAll() {
  renderDemoBanner();
  renderPanelsAndAnalytics(false);
}

// Event Bindings
document.querySelectorAll('#modeNav .mode-tab').forEach((btn) => {
  btn.onclick = () => setMode(btn.dataset.mode);
});

$('togglePairBtn').onclick = () => {
  const open = $('bUrlRow').hidden;
  $('bUrlRow').hidden = !open;
  $('togglePairBtn').textContent = open ? '− B 주소 닫기' : '+ B 주소 지정';
  $('togglePairBtn').setAttribute('aria-expanded', String(open));
  if (open) $('bUrlInput').focus();
};

$('analyzeForm').onsubmit = (e) => {
  e.preventDefault();
  runLiveAnalysis();
};

$('taskInput').addEventListener('change', () => {
  rerunQuestionOnly($('taskInput').value);
});

$('cancelFetchBtn').onclick = () => state.abortCtrl?.abort();
$('demoBtn').onclick = startOrStopDemo;
$('demoFooterBtn').onclick = startOrStopDemo;
$('stopDemoBtn').onclick = () => demoDirector.stop();
$('fullscreenBtn').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    showError('현재 브라우저 환경에서 전체 화면을 지원하지 않습니다.');
  }
};

$('printBtn').onclick = () => window.print();
$('exportAllBtn').onclick = () => {
  if (!state.docA) return;
  const payload = {
    tool: 'WebforAI Lenswalk',
    exportedAt: new Date().toISOString(),
    live: state.isLive,
    urlA: state.docA.url,
    urlB: state.docB.url,
    task: $('taskInput').value.trim(),
    summary: {
      sizeA: state.docA.realLiveBytes || state.docA.size,
      sizeB: state.docB.size,
      burialA: state.factsA.firstCoreFactRow,
      burialB: state.factsB.firstCoreFactRow,
      auditScoreA: state.audit.overallA,
      auditScoreB: state.audit.overallB,
    },
    tokens: state.tokens.perModel,
    audit: state.audit.axes,
    webforaiArtifacts: {
      jsonLd: state.docB.jsonLd,
      markdown: state.docB.raw,
      llmsTxt: state.docB.llmsTxt,
    },
  };
  downloadText(`webforai-lenswalk-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(payload, null, 2), 'application/json;charset=utf-8');
};

$('guideBtn').onclick = () => $('guideModal').showModal();
$('closeGuide').onclick = () => $('guideModal').close();
$('closeInspect').onclick = () => $('inspectModal').close();
$('contactBtn').onclick = () => $('contactModal').showModal();
$('contactTopBtn').onclick = () => $('contactModal').showModal();
$('closeContact').onclick = () => $('contactModal').close();

document.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
  if (e.key === 'f' || e.key === 'F') {
    $('fullscreenBtn').click();
  } else if (e.key === 'Escape' && state.demoState?.active) {
    demoDirector.stop();
  }
});

// Boot with real Hong Yuan benchmark immediately
loadPreset('hongyuan');
setMode(state.mode, false);
