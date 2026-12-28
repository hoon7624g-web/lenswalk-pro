// Lenswalk by WebforAI — Main Application Controller
import { PRESETS } from './data/presets.js?v=lens6';
import { createVirtualHotelDoc, VIRTUAL_HOTEL_ID } from './data/virtual-demo.js?v=lens6';
import { normalizePublicUrl, collectComparison, captureWebsite, serverBase } from './engine/fetcher.js?v=lens6';
import { parseDocument, byteLength } from './engine/parser.js?v=lens6';
import { optimizeForWebforAI } from './engine/optimizer.js?v=lens6';
import { hostOf, originOf } from './engine/external.js?v=lens6';
import { preparedPages } from './data/josun-palace.js?v=lens6';
import { discoverSubpages, pagesFromFindings, readSources, sourceList } from './engine/gather.js?v=lens6';
import {
  buildFootnoteWikiDoc,
  discoverByName,
  discoverOnServer,
  research,
  researchOnServer,
  serverReady,
} from './engine/research.js?v=lens6';
import { buildDataset, buildPage } from './engine/page.js?v=lens6';
import { askHundred } from './engine/hundred.js?v=lens6';
import {
  applyReviewToDocB,
  buildNotConfirmedList,
  buildStandard30Diagnostics,
  evaluateFiveGates,
  extractStructuredRules,
  formatDiagnosticCsv,
} from './engine/whitepaper.js?v=lens6';
import { buildTopicPackage } from './engine/zip.js?v=lens6';
import { diffFactRecords, getLatestSiteSnapshot, saveSiteSnapshot } from './engine/notebook.js?v=lens6';
import { formatMultiBranchCsv, parseBranchUrls, runMultiBranchAudit } from './engine/batch.js?v=lens6';
import { computeVisualAnatomy } from './engine/visual-metrics.js?v=lens6';
import { describeQuestionPipeline, ORIGINS, suggestQuestions } from './engine/questions.js?v=lens6';
import { analyzeTokens } from './engine/tokenizer.js?v=lens6';
import { extractMachineFacts, auditReadability } from './engine/auditor.js?v=lens6';
import { computeScorecard } from './engine/scorecard.js?v=lens6';
import { runPreIndexBenchmark } from './engine/lab.js?v=lens6';
import { runAgentSide, runBatchBenchmark } from './engine/agent.js?v=lens6';
import { renderDualPanels } from './ui/panels.js?v=lens6';
import { renderSimpleReport } from './ui/simple-report.js?v=lens6';
import { openReviewWorkbench } from './ui/workbench.js?v=lens6';
import { renderMultiBranchReport } from './ui/multibranch.js?v=lens6';
import { downloadMultiBranchCardPng, downloadSummaryCardPng } from './ui/share-card.js?v=lens6';
import {
  renderVerdictShowcase,
  renderBurialMap,
  renderTokenAndCostSection,
  renderAuditSection,
  renderBatchBenchmarkSection,
  renderVisionLogSection,
} from './ui/analytics.js?v=lens6';
import { DemoDirector } from './ui/demo.js?v=lens6';

const $ = (id) => document.getElementById(id);

import { icon, mountIcons } from './ui/icons.js?v=lens6';
import { createLab } from './ui/lab.js?v=lens6';
import { createWalkthrough, walkthroughFor } from './ui/walkthrough.js?v=lens6';
const MODE_META = {
  cockpit: [
    'AI 웹 판독 비교',
    '기존 웹과 AI 최적화 웹에서 같은 질문의 답을 찾는 과정을 비교합니다.',
    'A/B 시뮬레이션',
  ],
  agent: [
    'AI 에이전트',
    '두 문서에서 같은 질문의 근거를 찾고, 답변을 직접 평가해 보세요.',
    '에이전트 탐색 기록',
  ],
  llm: [
    '토큰·비용 분석',
    '문서 형식에 따른 모델별 입력 토큰과 월간 예상 비용을 비교합니다.',
    '예상 입력량 비교',
  ],
  read: [
    '기계 판독성',
    '핵심 정보의 위치와 누락된 항목을 확인하고 구조화 데이터를 내려받으세요.',
    '문서 구조 비교',
  ],
  vision: [
    '시각 인식',
    '화면을 한 장면씩 읽는 과정과 구조화된 문서에서 답을 찾는 과정을 비교합니다.',
    '화면 탐색 시뮬레이션',
  ],
};

function readInitialMode() {
  const m = new URLSearchParams(location.search).get('mode');
  return Object.hasOwn(MODE_META, m) ? m : 'cockpit';
}

const state = {
  mode: readInitialMode(),
  presetId: 'palace',
  isLive: false,
  docA: null,
  parsedA: null,
  factsA: null,
  agentA: null,
  docB: null,
  rawDocB: null,
  parsedB: null,
  factsB: null,
  agentB: null,
  profile: null,
  tokens: null,
  audit: null,
  scorecard: null,
  hundred: null,
  fiveGates: null,
  visualAnatomy: null,
  snapshotDiff: null,
  multiBranchReport: null,
  preIndex: null,
  scenes: null,
  review: null,
  kindPicked: null, // the kind of business the visitor chose
  reading: '', // what is still being read after the first result is on the screen
  capturing: false,
  fresh: null, // questions that got their answer with the last pages read
  liveNotes: [],
  batchResults: null,
  abortCtrl: null,
  simpleUi: {
    sceneIdx: 0,
  },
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

const demoDirector = new DemoDirector(tick);

function downloadText(filename, content, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function downloadBinary(filename, bytes, mime = 'application/zip') {
  const blob = new Blob([bytes], { type: mime });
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
  if (!Object.hasOwn(MODE_META, nextMode)) return;
  demoDirector.stop();
  state.mode = nextMode;
  document.body.dataset.mode = nextMode;
  $('moreMetrics').hidden = nextMode !== 'cockpit';
  if (updateUrl) {
    const u = new URL(location.href);
    u.searchParams.set('mode', nextMode);
    if (location.protocol !== 'file:') history.replaceState(null, '', u);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }
  for (const btn of document.querySelectorAll('.mode-tab')) {
    const active = btn.dataset.mode === nextMode;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', active);
    if (active && updateUrl && btn.parentElement.scrollWidth > btn.parentElement.clientWidth)
      btn.scrollIntoView({ block: 'nearest', inline: 'center' });
  }
  const [title, lead, stage] = MODE_META[nextMode];
  $('modeHeading').textContent = title;
  $('modeLead').textContent = lead;
  $('stageTitle').textContent = stage;
  document.title = 'Lenswalk Pro · ' + title;
  renderAll();
}
const scrollToStage = () =>
  $('comparison').scrollIntoView({
    block: 'start',
    behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
  });

function playComparison() {
  if (!['cockpit', 'vision'].includes(state.mode)) {
    scrollToStage();
    $('panelsMount').animate(
      [
        { opacity: 0.25, transform: 'translateY(8px)' },
        { opacity: 1, transform: 'none' },
      ],
      { duration: 350 },
    );
    return;
  }
  state.uiState.bTab = 'card';
  state.uiState.showOverlay = true;
  demoDirector.start(state);
  scrollToStage();
}

function startOrStopDemo() {
  if (state.demoState.active) {
    if (demoDirector.running) demoDirector.pause();
    else {
      if (demoDirector.position === 8000) scrollToStage();
      demoDirector.play();
    }
    return;
  }
  if (!['cockpit', 'vision'].includes(state.mode)) setMode('cockpit');
  runLiveAnalysis();
}

// `task` may be a function that picks the question from the finished wiki.
function computeAll({ docA, suppliedDocB = null, task, preset = null, customScenes = null, review = null, kind = null }) {
  const parsedA = parseDocument(docA);
  const factsA = extractMachineFacts(parsedA);

  let docB, rawDocB, parsedB, profile;
  if (suppliedDocB) {
    parsedB = parseDocument(suppliedDocB);
    const own = optimizeForWebforAI(suppliedDocB, parsedB);
    profile = { ...own.profile, supplied: true };
    const blocks = parsedB.telemetry.jsonLdBlocks;
    const jsonLd = blocks.length === 1 ? blocks[0] : blocks.length ? blocks : null;
    docB = {
      ...suppliedDocB,
      supplied: true,
      profile,
      jsonLd,
      jsonLdString: jsonLd ? JSON.stringify(jsonLd, null, 2) : '이 문서에서 JSON-LD를 찾지 못했습니다.',
      llmsTxt: '',
      removedRows: Math.max(0, parsedA.rows.length - parsedB.rows.length),
    };
    rawDocB = docB;
  } else {
    const opt = optimizeForWebforAI(docA, parsedA);
    rawDocB = opt.docB;
    docB = opt.docB;
    parsedB = opt.parsedB;
    profile = opt.profile;
  }

  if (typeof task === 'function') task = task(docB);
  const hundred = askHundred({ parsedA, parsedB, docB, profile, kind });
  if (!suppliedDocB) {
    rawDocB.notConfirmed = buildNotConfirmedList(hundred);
    docB = review ? applyReviewToDocB(rawDocB, review) : rawDocB;
  }

  const factsB = extractMachineFacts(parsedB);
  const scenes = customScenes || preset?.scenes || null;

  const agentA = runAgentSide({ armIndex: 0, doc: docA, parsed: parsedA, task, profile, scenes });
  const agentB = runAgentSide({ armIndex: 1, doc: docB, parsed: parsedB, task, profile, scenes });

  const tokens = analyzeTokens({ docA, parsedA, docB, parsedB, agentA, agentB, task, scenes });
  const audit = auditReadability({ docA, parsedA, factsA, docB, parsedB, factsB, profile });
  const scorecard = computeScorecard({
    docA,
    parsedA,
    factsA,
    docB,
    parsedB,
    factsB,
    profile,
    audit,
    scenes,
    preset,
  });
  const fiveGates = evaluateFiveGates({ docA, parsedA, factsA, docB, parsedB, scorecard, hundred, profile });
  const visualAnatomy = computeVisualAnatomy({ docA, parsedA, docB, parsedB });
  const preIndex = runPreIndexBenchmark({
    docA,
    parsedA,
    docB,
    presetId: preset?.id || null,
    isLive: !preset,
    limit: 0,
  });
  // While other pages are still being read, what they hold would look deleted.
  const prevSnap = state.reading ? null : getLatestSiteSnapshot(docA.url);
  const snapshotDiff =
    prevSnap?.dataset && !suppliedDocB
      ? {
          ...diffFactRecords(prevSnap.dataset, buildDataset(docB)),
          prevDate: new Date(prevSnap.savedAt).toISOString().slice(0, 10),
        }
      : null;

  Object.assign(state, {
    docA,
    parsedA,
    factsA,
    agentA,
    docB,
    rawDocB,
    parsedB,
    factsB,
    agentB,
    profile,
    tokens,
    audit,
    scorecard,
    hundred,
    fiveGates,
    visualAnatomy,
    snapshotDiff,
    multiBranchReport: null,
    preIndex,
    scenes,
    batchResults: null,
    review,
    kindPicked: kind,
  });
}

function loadPreset(presetId) {
  stopReading();
  demoDirector.stop();
  stopSimpleDemo();
  showError('');
  showStatus('');
  const preset = PRESETS.find((p) => p.id === presetId) || PRESETS[0];
  $('fetchNotice').hidden = true;
  state.presetId = preset.id;
  state.isLive = false;
  state.liveNotes = [];
  state.captureIssue = null;
  state.documentOnly = false;
  state.simpleUi = { sceneIdx: 0 };
  state.uiState.sceneIndex = 0;
  state.uiState.itemIndex = -1;
  state.uiState.factCategory = '';
  state.uiState.bTab = 'card';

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
    realLiveBytes:
      preset.id === 'hongyuan' ? preset.realLiveStats.jinaHtmlBytes : preset.sourceBytes || byteLength(preset.html),
    realLiveDomNodes: preset.realLiveStats?.domNodes || null,
    format: 'HTML',
    via: preset.capturedAt,
    checkedAt: preset.checkedAt || '',
    external: preset.external,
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
  if (task !== state.agentA?.task)
    state.questionOrigin =
      (state.docB?.entries && suggestQuestions(state.docB, state.docA.proposed).find((x) => x.q === task)?.origin) ||
      'typed';
  demoDirector.stop();
  stopSimpleDemo();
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

function setBusy(ctrl) {
  state.abortCtrl = ctrl;
  const busy = Boolean(ctrl);
  $('runLiveBtn').innerHTML = busy
    ? icon('circle-stop') + '<span>중단</span>'
    : icon('play') + '<span>비교 시작</span>';
  $('runLiveBtn').classList.toggle('stop', busy);
  for (const node of document.querySelectorAll(
    '.workspace button:not(#runLiveBtn),.workspace input,#demoBtn,#demoFooterBtn',
  ))
    node.disabled = busy;
  if (busy) $('statusBanner').scrollIntoView({ block: 'center' });
}
async function runLiveAnalysis(forceFetch = false) {
  if (state.abortCtrl) {
    state.abortCtrl.abort();
    return;
  }
  demoDirector.stop();
  showError('');
  let urlA,
    urlB = '';
  try {
    urlA = normalizePublicUrl($('urlInput').value);
    if (!$('bUrlRow').hidden && $('bUrlInput').value.trim()) urlB = normalizePublicUrl($('bUrlInput').value);
  } catch (e) {
    showError(e.message);
    return;
  }
  const task =
    $('taskInput').value.trim() || '이 페이지의 핵심 운영 정보와 주의사항을 근거와 함께 요약해 주세요.';
  $('urlInput').value = urlA;
  if (urlB) $('bUrlInput').value = urlB;
  // Reuse the last document only for an exact address match.
  if (
    !forceFetch &&
    !state.captureIssue &&
    state.docA.url === urlA &&
    (state.docB.supplied ? state.docB.url : '') === urlB
  ) {
    rerunQuestionOnly(task);
    playComparison();
    return;
  }
  const ctrl = new AbortController();
  showStatus('공개 페이지를 읽고 있습니다…');
  setBusy(ctrl);
  try {
    const existing = !forceFetch && urlA === state.docA.url && state.isLive ? state.docA : null;
    const { first, second, shot } = await collectComparison(urlA, urlB, ctrl.signal, showStatus, existing);
    ctrl.signal.throwIfAborted();
    // A refreshed page keeps the outside information that was added to it.
    if (state.isLive && first.url === state.docA.url)
      Object.assign(first, { external: state.docA.external, proposed: state.docA.proposed });
    applyDocument(first, second, task, shot);
    showStatus('');
    playComparison();
  } catch (e) {
    showError(
      ctrl.signal.aborted
        ? '수집을 중단했습니다. 이전 결과를 유지합니다.'
        : e.message + ' 이전 결과를 유지합니다.',
    );
  } finally {
    setBusy(null);
    showStatus('');
  }
}

async function triggerLiveScreenshot() {
  if (!state.docA || state.abortCtrl) return;
  if (document.body.classList.contains('theater')) {
    if (document.fullscreenElement) await document.exitFullscreen();
    document.body.classList.remove('theater');
  }
  demoDirector.stop();
  showError('');
  const ctrl = new AbortController();
  showStatus('공개 페이지 화면을 캡처합니다…');
  setBusy(ctrl);
  try {
    const shot = await captureWebsite(state.docA.url, ctrl.signal);
    ctrl.signal.throwIfAborted();
    if (!shot.scenes) throw new Error(shot.error || '텍스트 전용 문서입니다.');
    state.captureIssue = null;
    state.scenes = shot.scenes;
    Object.assign(state.uiState, { sceneIndex: 0, itemIndex: -1 });
    state.batchResults = null;
    rerunQuestionOnly(state.agentA.task);
    scrollToStage();
  } catch (e) {
    showError(ctrl.signal.aborted ? '캡처를 중단했습니다.' : e.message);
  } finally {
    setBusy(null);
    showStatus('');
  }
}

function sourceLink({ url, title, checkedAt }) {
  const a = document.createElement('a');
  a.className = 'source-link';
  a.href = url;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  a.textContent = (title ? title + ' · ' : '') + hostOf(url) + (title ? '' : new URL(url).pathname) + (checkedAt ? ' · 확인일 ' + checkedAt : '');
  return a;
}

function openInspector(armIndex, highlightRowId = null, initialView = 'rows') {
  const isB = armIndex === 1;
  const doc = isB ? state.docB : state.docA;
  const parsed = isB ? state.parsedB : state.parsedA;
  if (!doc || !parsed) return;

  if (demoDirector.running) demoDirector.pause();
  let view = initialView === 'source' && !doc.lineage ? 'rows' : initialView;
  $('inspectTitle').textContent = isB ? 'B · 비교 문서' : 'A · 기존 웹 원문';

  const views = [
    ['rows', `읽은 구절 (${parsed.rows.length})`],
    ['raw', doc.format + ' 원문'],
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
        div.innerHTML = `<b>B ${row.id}행 ← ${row.external ? originOf(row.external) : srcRef || '—'}</b><div></div>`;
        div.lastElementChild.textContent = row.text;
        if (row.external)
          div.append(...[row.external, ...(row.external.also || []).map((url) => ({ url }))].map(sourceLink));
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
    const [symbol, label] = {
      hongyuan: ['utensils', '조선 팰리스 홍연'],
      travel: ['plane', '규슈 온천 여행'],
      dental: ['stethoscope', '서울탑플란트치과'],
      gunsan: ['landmark', '군산 근대역사박물관'],
      palace: ['bed-double', '조선 팰리스 서울 강남'],
    }[p.id];
    b.innerHTML = icon(symbol, 15) + label;
    b.title = p.name;
    b.setAttribute('aria-pressed', b.classList.contains('active'));
    b.onclick = () => loadPreset(p.id);
    strip.appendChild(b);
  }
}

function renderQuickQuestions(preset) {
  const strip = $('quickQStrip');
  strip.replaceChildren();
  const own = !preset && samePage() && !state.docB?.supplied && state.docB?.entries;
  const questions = preset?.quickTasks || (own && suggestQuestions(state.docB, state.docA.proposed).map((x) => x.q)) || [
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
    b.onclick = () => {
      $('taskInput').value = q;
      if (samePage()) rerunQuestionOnly(q);
    };
    strip.appendChild(b);
  }
}

function renderDemoBanner() {
  const ds = state.demoState;
  $('demoBanner').hidden = !ds.active;
  $('comparison').classList.toggle('playing', Boolean(ds.active));
  $('comparison').classList.toggle('paused', Boolean(ds.active && !ds.running));
  $('comparison').classList.toggle('finished', ds.step === 2);
  const label = !ds.active
    ? '8초 자동 시연'
    : ds.running
      ? '일시정지'
      : ds.progress === 1
        ? '다시 재생'
        : '계속 재생';
  if ($('demoBtnText').textContent !== label || !$('demoIcon').firstChild) {
    $('demoIcon').innerHTML = icon(ds.running ? 'pause' : ds.progress === 1 ? 'rotate-ccw' : 'play', 14);
    $('demoBtnText').textContent = label;
  }
  if (ds.active) {
    if ($('demoHeadline').textContent !== ds.headline) $('demoHeadline').textContent = ds.headline;
    $('counter').textContent = (ds.progress * 8).toFixed(1) + ' / 8s';
    $('seek').value = ds.progress * 8000;
  }
}

function showFinding(ds) {
  const box = $('takeaway');
  box.hidden = ds.step !== 2;
  if (box.hidden) return;
  box.innerHTML =
    icon('sparkles', 20) +
    '<div><strong></strong><p></p></div><button>근거 보기 ' +
    icon('arrow-right', 14) +
    '</button>';
  const a = state.agentA,
    b = state.agentB;
  const left = a.evidence[0],
    right = b.evidence[0];
  const same = a.answer === b.answer && b.calc;
  const delta = state.tokens.primary.rawReductionPct;
  const where =
    left && right
      ? '첫 근거 A ' + left.id + '행 → B ' + right.id + '행'
      : 'A ' + (left ? '근거 발견' : '근거 없음') + ' · B ' + (right ? '근거 발견' : '근거 없음');
  box.querySelector('strong').textContent =
    where +
    '   ·   입력 토큰 ' +
    Math.abs(delta) +
    '% ' +
    (delta > 0 ? '감소 예상' : delta < 0 ? '증가 예상' : '변화');
  box.querySelector('p').textContent = same
    ? b.answer
    : !left && !right
      ? a.near?.length || b.near?.length
        ? '답을 확정할 근거가 없어 가까운 구절만 표시했습니다.'
        : '두 문서에서 관련 구절을 찾지 못했습니다.'
      : '두 문서에서 찾은 구절과 답변을 대조해 보세요.';
  const go = box.querySelector('button');
  go.hidden = !left && !right;
  go.onclick = () =>
    openInspector(right ? 1 : 0, (right || left).id, right && state.docB.lineage ? 'source' : 'rows');
}

let detailMovie;
function syncDetailMovie(ds) {
  if (!ds.active) {
    detailMovie?.pause();
    detailMovie = null;
    return;
  }
  const plane = document.querySelector('.arm-a .stage-plane');
  if (!plane) return;
  if (!detailMovie) {
    const clip = walkthroughFor(state, PRESETS);
    if (!clip) return;
    detailMovie = createWalkthrough(clip, state.scenes[0].image);
  }
  detailMovie.sync(plane, ds, demoDirector.speed);
  if (detailMovie.available && !plane.dataset.movie) {
    plane.dataset.movie = 'true';
    plane.closest('.browser-frame').querySelector('.chrome-zoom').onclick = () => {
      if (demoDirector.running) demoDirector.pause();
      detailMovie?.enlarge();
    };
  }
}

function tick(ds) {
  const prev = state.demoState;
  if (ds.step !== prev.step || !ds.active) showFinding(ds);
  state.demoState = ds;
  renderDemoBanner();
  if (
    !ds.active ||
    prev.step !== ds.step ||
    (state.scenes?.length && (prev.sceneIndex !== ds.sceneIndex || prev.itemIndex !== ds.itemIndex))
  ) {
    const holdB = ds.active && prev.active && ds.step === prev.step && ds.step !== 2;
    renderPanelsAndAnalytics(true, holdB);
    if (ds.step > 0 && !holdB) {
      const pane = document.querySelector('.data-pane');
      const hit = pane?.querySelector('.hit');
      if (hit && hit.offsetTop > pane.clientHeight - 50)
        pane.scrollTop = hit.offsetTop - pane.clientHeight / 2;
    }
  }
  syncDetailMovie(ds);
  if (!ds.active) return;
  for (const side of ['a', 'b']) {
    const card = document.querySelector('.arm-' + side);
    const ratio = side === 'a' ? ds.aRatio : ds.bRatio;
    card.style.setProperty('--progress', ratio * 100 + '%');
    if (side === 'a')
      card.style.setProperty('--scan', (ratio * (state.scenes?.length || 4) - ds.sceneIndex) * 100 + '%');
    const dd = card.querySelectorAll('.arm-metrics dd');
    dd[0].textContent = (side === 'a' ? ds.clockA.toFixed(1) : ds.clockB.toFixed(2)) + '초';
    dd[1].textContent = Math.round(ratio * state.tokens.primary[side + 'Raw']).toLocaleString('ko-KR');
    if (dd[1].textContent.length > 7) dd[1].classList.add('dense');
    const stream = card.querySelector('.xray-stream');
    if (stream) {
      const end = stream.querySelector('.focus-row')?.offsetTop;
      stream.scrollTop =
        ratio *
        (end == null
          ? stream.scrollHeight - stream.clientHeight
          : Math.max(0, end - stream.clientHeight / 2));
    }
  }
}

function renderPanelsAndAnalytics(panelsOnly = false, holdB = false) {
  if (!state.docA || !state.docB) return;

  const badge = $('sourceBadge');
  badge.classList.toggle('live', state.isLive);
  $('sourceBadgeText').textContent = state.isLive ? '수집 문서' : '예시 데이터';
  badge.title = state.docA.via;
  $('resultContext').textContent =
    (state.isLive ? state.docA.url : PRESETS.find((p) => p.id === state.presetId)?.name) +
    '  ·  ' +
    state.agentA.task;
  $('resultContext').classList.toggle(
    'stale',
    !samePage() || $('taskInput').value.trim() !== state.agentA.task,
  );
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
      }),
    );
  }

  const preset = PRESETS.find((p) => p.id === state.presetId) || null;

  const dual = renderDualPanels({
    holdB,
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
      demoDirector.stop();
      Object.assign(state.uiState, patch);
      renderPanelsAndAnalytics(true);
    },
    onCaptureLive: triggerLiveScreenshot,
    captureIssue: state.captureIssue,
    onBTabChange: (tab) => {
      demoDirector.stop();
      state.uiState.bTab = tab;
      renderPanelsAndAnalytics(true);
    },
    onGrade: (armIndex, val) => {
      const target = armIndex === 0 ? state.agentA : state.agentB;
      target.grade = target.grade === val ? null : val;
      renderPanelsAndAnalytics(true);
    },
    onDownload: (name, text) => downloadText(name, text),
  });
  if (holdB && document.querySelector('.arm-a .stage-plane')) {
    // Avoid restarting the image and metric animations on each recognition cue.
    const current = document.querySelector('.arm-a');
    const plane = current.querySelector('.stage-plane');
    const image = plane.querySelector('img');
    const next = dual.querySelector('.stage-plane img');
    if (image.src !== next.src) {
      image.replaceWith(next);
      current.querySelector('.stage-viewport').style.aspectRatio =
        dual.querySelector('.stage-viewport').style.aspectRatio;
      for (const selector of ['.stage-controls', '.filmstrip']) {
        const replacement = dual.querySelector(selector);
        if (replacement) current.querySelector(selector).replaceWith(replacement);
      }
      mountIcons(current);
    }
    plane.querySelector('.bbox')?.remove();
    const box = dual.querySelector('.bbox');
    if (box) plane.appendChild(box);
    current.querySelector('.scene-caption').textContent = dual.querySelector('.scene-caption').textContent;
  } else if (holdB) {
    document.querySelector('.arm-a').replaceWith(dual.firstElementChild);
    mountIcons(document.querySelector('.arm-a'));
  } else {
    $('panelsMount').replaceChildren(dual);
    mountIcons(dual);
  }
  if (panelsOnly) return;

  const analytics = $('analyticsMount');
  analytics.replaceChildren();
  const auditMount = $('auditMount');
  auditMount.replaceChildren();

  if (['cockpit', 'read', 'agent'].includes(state.mode)) {
    analytics.appendChild(
      renderBurialMap({
        onInspect: openInspector,
        parsedA: state.parsedA,
        factsA: state.factsA,
        parsedB: state.parsedB,
        factsB: state.factsB,
      }),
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
        onSelectQuestion: (q) => {
          rerunQuestionOnly(q);
          scrollToStage();
        },
      }),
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
      }),
    );
  }

  if (state.mode === 'vision') {
    const vLog = renderVisionLogSection({
      scenes: state.scenes,
      onSelectSceneItem: (sceneIndex, itemIndex) => {
        demoDirector.stop();
        state.uiState.sceneIndex = sceneIndex;
        state.uiState.itemIndex = itemIndex;
        renderPanelsAndAnalytics(true);
        $('panelsMount').scrollIntoView({ behavior: 'smooth', block: 'start' });
      },
      onExportCsv: (items) => {
        const header = ['장면', '시각(s)', '유형', '라벨', '인식내용'];
        const rows = items.map((it) => [it.sceneIndex + 1, it.time, it.type, it.label, it.value]);
        const csv = [header, ...rows]
          .map((r) =>
            r
              .map(
                (v) =>
                  `"${String(v)
                    .replace(/^[\s]*[=+@-]/, (m) => "'" + m)
                    .replaceAll('"', '""')}"`,
              )
              .join(','),
          )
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
        docB: state.docB,
        preset,
        mode: state.mode,
        uiState: state.uiState,
        onCategoryFilter: (cat) => {
          state.uiState.factCategory = cat;
          renderPanelsAndAnalytics(false);
        },
        onInspect: openInspector,
        onDownload: (name, text) => downloadText(name, text, 'application/json;charset=utf-8'),
      }),
    );
    $('auditBand').hidden = false;
  } else {
    $('auditBand').hidden = true;
  }
}

function renderAll() {
  renderHeroPresets();
  if (!$('publicView').hidden && $('lab').hidden) renderSimpleView();
  if ($('detailView').hidden) return;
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
  $('resultContext').classList.toggle(
    'stale',
    !samePage() || $('taskInput').value.trim() !== state.agentA.task,
  );
};

$('analyzeForm').onsubmit = (e) => {
  e.preventDefault();
  runLiveAnalysis();
};

function samePage() {
  return (
    state.docA?.url === $('urlInput').value.trim() &&
    (state.docB?.supplied ? state.docB.url : '') === ($('bUrlRow').hidden ? '' : $('bUrlInput').value.trim())
  );
}
function closeMenus() {
  for (const btn of document.querySelectorAll('.popup > button')) {
    btn.setAttribute('aria-expanded', 'false');
    $(btn.getAttribute('aria-controls')).hidden = true;
  }
}
document.addEventListener('click', (e) => {
  const control = e.target.closest('.popup > button');
  const shouldOpen = control?.getAttribute('aria-expanded') === 'false';
  closeMenus();
  if (shouldOpen) {
    control.setAttribute('aria-expanded', 'true');
    $(control.getAttribute('aria-controls')).hidden = false;
  }
});
document.addEventListener('focusin', (e) => {
  if (!e.target.closest('.popup')) closeMenus();
});
$('analyzeForm').addEventListener('input', () => {
  demoDirector.stop();
  $('resultContext').classList.toggle(
    'stale',
    !samePage() || $('taskInput').value.trim() !== state.agentA.task,
  );
  $('fetchNotice').hidden = samePage();
  renderQuickQuestions(samePage() ? PRESETS.find((p) => p.id === state.presetId) : null);
  for (const p of document.querySelectorAll('.preset-pill'))
    p.classList.toggle('active', samePage() && p.getAttribute('aria-pressed') === 'true');
  showError('');
});
$('refreshUrl').onclick = () => runLiveAnalysis(true);
$('cancelFetchBtn').onclick = () => state.abortCtrl?.abort();
$('dismissError').onclick = () => showError('');
$('demoBtn').onclick = startOrStopDemo;
$('demoFooterBtn').onclick = () => {
  demoDirector.stop();
  startOrStopDemo();
};
$('stopDemoBtn').onclick = () => demoDirector.stop();
$('speedBtn').onclick = () => {
  const speeds = [0.5, 1, 1.5, 2];
  demoDirector.speed = speeds[(speeds.indexOf(demoDirector.speed) + 1) % speeds.length];
  $('speedBtn').textContent = demoDirector.speed + '×';
};
$('seek').oninput = (e) => demoDirector.seek(+e.target.value);
$('fullscreenBtn').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else if (document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen();
    else document.body.classList.toggle('theater');
  } catch {
    document.body.classList.toggle('theater');
  }
  scrollToStage();
};
document.addEventListener('fullscreenchange', () => {
  if ($('detailView').hidden) return;
  document.body.classList.toggle('theater', Boolean(document.fullscreenElement));
  $('fullscreenBtn').innerHTML = icon(document.fullscreenElement ? 'minimize' : 'maximize');
  scrollToStage();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && demoDirector.running) demoDirector.pause();
  if (document.hidden && simpleDirector?.running) simpleDirector.pause();
});
$('printBtn').onclick = () => {
  demoDirector.stop();
  window.print();
};
// 접어 둔 근거까지 인쇄와 PDF에 담고, 끝나면 원래대로 접는다.
let openedForPrint = [];
window.addEventListener('beforeprint', () => {
  openedForPrint = [...document.querySelectorAll('#simpleResult details:not([open])')];
  for (const d of openedForPrint) d.open = true;
});
window.addEventListener('afterprint', () => {
  for (const d of openedForPrint) d.open = false;
  openedForPrint = [];
});
$('exportAllBtn').onclick = () => {
  if (!state.docA) return;
  const payload = {
    tool: 'Lenswalk Pro by WebforAI',
    exportedAt: new Date().toISOString(),
    live: state.isLive,
    urlA: state.docA.url,
    urlB: state.docB.url,
    task: state.agentA.task,
    source: state.docA.via,
    capture: state.isLive
      ? { frames: state.scenes?.length || 0, issue: state.captureIssue || null }
      : undefined,
    suppliedB: Boolean(state.docB.supplied),
    questionOrigin: state.isLive ? ORIGINS[state.questionOrigin] || ORIGINS.typed : undefined,
    externalSources: (state.docB.external || []).map((e) => ({ text: e.text, note: e.note, ...e.source })),
    simulation: true,
    results: [state.agentA, state.agentB],
    summary: {
      sizeA: state.docA.realLiveBytes || state.docA.size,
      sizeB: state.docB.size,
      burialA: state.factsA.firstCoreFactRow,
      burialB: state.factsB.firstCoreFactRow,
      auditScoreA: state.audit.overallA,
      auditScoreB: state.audit.overallB,
      scorecardA: state.scorecard?.totalA ?? null,
      scorecardB: state.scorecard?.totalB ?? null,
      gradeA: state.scorecard?.gradeA?.letter ?? null,
      gradeB: state.scorecard?.gradeB?.letter ?? null,
      internalConflicts: state.docB.internalConflicts || [],
    },
    scorecard: state.scorecard,
    preIndexBenchmark: state.preIndex,
    tokens: state.tokens.perModel,
    monthlyCostEstimate: {
      visits: state.uiState.monthlyVisits,
      basis: state.uiState.costMode,
      ...state.tokens.computeMonthlyCost(
        state.uiState.monthlyVisits,
        state.uiState.costModelId,
        state.uiState.costMode,
      ),
    },
    benchmark: state.batchResults,
    audit: state.audit.axes,
    webforaiArtifacts: {
      jsonLd: state.docB.jsonLd,
      format: state.docB.format,
      [state.docB.format === 'Markdown' ? 'markdown' : 'raw']: state.docB.raw,
      llmsTxt: state.docB.llmsTxt,
    },
  };
  downloadText(
    `webforai-lenswalk-${new Date().toISOString().slice(0, 10)}.json`,
    JSON.stringify(payload, null, 2),
    'application/json;charset=utf-8',
  );
};

$('learnBtn').onclick = $('privacy').onclick = $('guideBtn').onclick = () => $('guideModal').showModal();
$('closeGuide').onclick = () => $('guideModal').close();
$('closeInspect').onclick = () => $('inspectModal').close();
$('contactBtn').onclick = () => $('contactModal').showModal();
$('contactTopBtn').onclick = () => $('contactModal').showModal();
$('closeContact').onclick = () => $('contactModal').close();

document.addEventListener('keydown', (e) => {
  if ($('detailView').hidden || document.querySelector('dialog[open]')) return;
  if (e.key === 'Escape') {
    closeMenus();
    if (!document.fullscreenElement) document.body.classList.remove('theater');
  }
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === 'f' || e.key === 'F') {
    $('fullscreenBtn').click();
  } else if (e.key === 'Escape' && state.demoState?.active) {
    demoDirector.stop();
  }
});

// Other pages and the picture of the screen arrive after the first result. Each arrival draws the report
// again, so what the visitor opened, typed and was looking at is put back.
function keepPlace(draw) {
  const root = $('simpleResult');
  const plain = (node) => (node.closest('.rs-sec')?.id || '') + '|' + node.tagName + '|' + node.textContent.replace(/[\d,]+/g, '').trim();
  const nameOf = (d) => plain(d.querySelector('summary') || d);
  const opened = new Set([...root.querySelectorAll('details[open]')].map(nameOf));
  const line = (document.querySelector('.topline')?.offsetHeight || 0) + 16;
  // The section around the middle of the screen stays where it is.
  const topOf = (node) => node.getBoundingClientRect().top;
  const at = topOf(root) < line && [...root.querySelectorAll('.rs-sec')].filter((s) => topOf(s) < innerHeight / 2).pop();
  const place = at && { id: at.id, top: topOf(at) };
  const ask = root.querySelector('#stageCompare input');
  const typed = ask && ask.value !== state.agentA?.task ? ask.value : null;
  const active = root.contains(document.activeElement) ? document.activeElement : null;
  const focus = active && { ask: active === ask, id: active.id, name: plain(active), caret: active === ask ? active.selectionStart : 0 };
  draw();
  for (const d of root.querySelectorAll('details')) if (opened.has(nameOf(d))) d.open = true;
  const field = root.querySelector('#stageCompare input');
  if (typed !== null && field) field.value = typed;
  if (focus) {
    const node = focus.ask
      ? field
      : (focus.id && $(focus.id)) || [...root.querySelectorAll('button, a, summary, select')].find((x) => plain(x) === focus.name);
    node?.focus({ preventScroll: true });
    if (focus.ask) field?.setSelectionRange(focus.caret, focus.caret);
  }
  const moved = place && $(place.id) ? topOf($(place.id)) - place.top : 0;
  if (Math.abs(moved) > 1) window.scrollBy({ top: moved, behavior: 'instant' });
}

let reader = null; // stops the pages that are still being read behind a result
function stopReading() {
  reader?.abort();
  reader = null;
  state.reading = '';
  state.capturing = false;
}

// `reading` says that other pages of this site are still on their way.
function applyDocument(docA, suppliedDocB, task, shot, reading = '') {
  if (!reading) stopReading();
  state.reading = reading;
  state.capturing = Boolean(reading);
  state.fresh = null;
  if (!suppliedDocB && !docA.external) docA.external = preparedPages(docA.url);
  computeAll({ docA, suppliedDocB, task, customScenes: shot.scenes });
  task = state.agentA.task;
  state.questionOrigin =
    (state.docB.entries && suggestQuestions(state.docB, docA.proposed).find((x) => x.q === task)?.origin) || 'typed';
  state.captureIssue = shot.error;
  state.documentOnly = shot.documentOnly;
  $('fetchNotice').hidden = true;
  state.isLive = true;
  state.presetId = '';
  Object.assign(state.uiState, { sceneIndex: 0, itemIndex: -1, factCategory: '', bTab: 'card' });
  $('urlInput').value = docA.url;
  if (suppliedDocB) $('bUrlInput').value = suppliedDocB.url;
  $('taskInput').value = task;
  renderPresets();
  renderQuickQuestions(null);
  renderAll();
}
// Curated 4 one-click presets shown directly below the hero URL input
const HERO_PRESETS = [
  ['palace', 'bed-double', '조선 팰리스 서울 강남'],
  ['hongyuan', 'utensils', '더 그레이트 홍연'],
  ['dental', 'stethoscope', '서울탑플란트치과'],
  ['gunsan', 'landmark', '군산 근대역사박물관'],
];

function loadVirtualHotelDemo(scroll = true) {
  stopReading();
  demoDirector.stop();
  stopSimpleDemo();
  showError('');
  showStatus('');
  const docA = createVirtualHotelDoc();
  state.liveNotes = [
    '시연을 위해 페이지끼리 다른 값(물빛역 도보 6분과 16분)과 채팅 위젯을 일부러 넣었습니다.',
  ];
  state.simpleUi = { sceneIdx: 0 };
  applyDocument(docA, null, '반려동물과 함께 묵을 수 있나요?', {
    scenes: null,
    error: null,
    documentOnly: true,
  });
  state.isLive = false;
  state.presetId = VIRTUAL_HOTEL_ID;
  renderHeroPresets();
  renderSimpleView();
  if (scroll) scrollToView($('simpleResult'));
}

function renderHeroPresets() {
  const wrap = $('heroPresetChips');
  if (!wrap) return;
  wrap.replaceChildren();
  for (const [id, sym, label] of HERO_PRESETS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'hero-preset-chip' + (!state.isLive && state.presetId === id ? ' active' : '');
    btn.innerHTML = icon(sym, 14) + label;
    btn.setAttribute('aria-pressed', String(!state.isLive && state.presetId === id));
    btn.onclick = () => runExample(id, true, true);
    wrap.appendChild(btn);
  }
}

let simpleMovie = null;
const simpleDirector = new DemoDirector(tickSimpleDemo);

// 기존 웹 미리보기의 화면과 아래 문구를 같은 번호로 맞춘다.
function showSimpleScene(index) {
  const total = state.scenes?.length || 0;
  if (!total) return null;
  const idx = Math.max(0, Math.min(total - 1, index || 0));
  const scene = state.scenes[idx];
  const img = $('srShotImgA');
  if (img && img.getAttribute('src') !== scene.image) {
    img.src = scene.image;
    img.alt = scene.title || `화면 ${idx + 1}`;
  }
  const cnt = $('srShotCounter');
  if (cnt) cnt.textContent = `화면 ${idx + 1} / ${total}`;
  return scene;
}

function stopSimpleDemo() {
  if (simpleDirector.active) {
    simpleDirector.stop();
    showSimpleScene(state.simpleUi?.sceneIdx);
  }
  if (simpleMovie) {
    simpleMovie.pause();
    simpleMovie = null;
  }
  const stage = $('srShotStageA');
  stage?.querySelector('video.walkthrough')?.remove();
  const box = $('srShotBoxA');
  if (box) box.hidden = true;
  const scan = $('srShotScanA');
  if (scan) scan.hidden = true;
  const bar = $('srPlayBar');
  if (bar) bar.hidden = true;
  const btn = $('srPlayBtn');
  if (btn) {
    btn.classList.remove('is-playing');
    btn.innerHTML = icon('play', 15) + '<span>8초 시연 재생</span>';
  }
  document.querySelector('.sr-col-a')?.classList.remove('is-scanning', 'is-done');
  document.querySelector('.sr-col-b')?.classList.remove('is-scanning', 'is-done');
}

function startOrToggleSimpleDemo() {
  if (!state.docA || !state.docB) return;
  if (simpleDirector.active) {
    if (simpleDirector.running) simpleDirector.pause();
    else simpleDirector.play();
    return;
  }
  const clip = walkthroughFor(state, PRESETS);
  if (clip && state.scenes?.length) {
    simpleMovie = createWalkthrough(clip, state.scenes[0].image);
  } else {
    simpleMovie = null;
  }
  simpleDirector.start(state);
}

function tickSimpleDemo(ds) {
  const bar = $('srPlayBar');
  const btn = $('srPlayBtn');
  if (!bar || !btn) return;
  if (!ds.active) {
    bar.hidden = true;
    btn.classList.remove('is-playing');
    btn.innerHTML = icon('play', 15) + '<span>8초 시연 재생</span>';
    return;
  }
  bar.hidden = false;
  const done = ds.progress >= 1;
  btn.classList.toggle('is-playing', ds.running);
  btn.innerHTML =
    icon(ds.running ? 'pause' : done ? 'rotate-ccw' : 'play', 15) +
    '<span>' +
    (ds.running ? '시연 일시정지' : done ? '8초 시연 다시 보기' : '시연 계속 재생') +
    '</span>';
  $('srPlayHeadline').textContent = ds.headline;
  $('srPlayClock').textContent = `${(ds.progress * 8).toFixed(1)} / 8.0s`;
  $('srPlaySeek').value = String(Math.round(ds.progress * 8000));
  $('srPlaySpeed').textContent = `${simpleDirector.speed}×`;

  const tokA = Math.round(ds.aRatio * (state.tokens?.primary?.aRaw || 0)).toLocaleString('ko-KR');
  const tokB = Math.round(ds.bRatio * (state.tokens?.primary?.bRaw || 0)).toLocaleString('ko-KR');
  const liveA = $('srLiveA');
  const liveB = $('srLiveB');
  if (liveA) {
    liveA.querySelector('.sr-meter-sec').textContent = ds.clockA.toFixed(1) + '초';
    liveA.querySelector('.sr-meter-tok').textContent = tokA + ' 토큰';
    liveA.querySelector('.sr-meter-st').textContent =
      ds.aRatio >= 1 ? (state.agentA.evidence.length ? '근거 확인' : '근거 없음') : `화면 ${ds.sceneIndex + 1} 탐색 중`;
    liveA.classList.toggle('done', ds.aRatio >= 1);
  }
  if (liveB) {
    liveB.querySelector('.sr-meter-sec').textContent = ds.clockB.toFixed(state.agentB.projectedAgentSec < 1 ? 2 : 1) + '초';
    liveB.querySelector('.sr-meter-tok').textContent = tokB + ' 토큰';
    liveB.querySelector('.sr-meter-st').textContent =
      ds.bRatio >= 1 ? (state.agentB.evidence.length ? '근거 즉시 확인' : '탐색 종료') : '읽는 중';
    liveB.classList.toggle('done', ds.bRatio >= 1);
  }

  document.querySelector('.sr-col-a')?.classList.toggle('is-scanning', ds.aRatio < 1);
  document.querySelector('.sr-col-a')?.classList.toggle('is-done', ds.aRatio >= 1);
  document.querySelector('.sr-col-b')?.classList.toggle('is-done', ds.bRatio >= 1);

  const stage = $('srShotStageA');
  if (!stage) return;
  if (simpleMovie?.available) {
    simpleMovie.sync(stage, ds, simpleDirector.speed);
    const box = $('srShotBoxA');
    const scan = $('srShotScanA');
    if (box) box.hidden = true;
    if (scan) scan.hidden = true;
    const cnt = $('srShotCounter');
    if (cnt) cnt.textContent = done ? '실제 화면 시연 완료' : '실제 화면 시연 재생 중';
  } else if (state.scenes?.length) {
    const scene = showSimpleScene(ds.sceneIndex);
    const box = $('srShotBoxA');
    const item = scene?.items?.[ds.itemIndex];
    if (box) {
      box.hidden = !item;
      if (item && scene.width && scene.height) {
        const [x, y, w, h] = item.box;
        Object.assign(box.style, {
          left: `${(x / scene.width) * 100}%`,
          top: `${(y / scene.height) * 100}%`,
          width: `${(w / scene.width) * 100}%`,
          height: `${(h / scene.height) * 100}%`,
        });
      }
    }
    const scan = $('srShotScanA');
    if (scan) {
      scan.hidden = done;
      scan.style.top = `${((ds.aRatio * state.scenes.length) % 1) * 100}%`;
    }
  }
}

function renderSimpleView() {
  const mount = $('simpleResult');
  if (!mount) return;
  stopSimpleDemo();
  if (state.multiBranchReport) {
    const mbNode = renderMultiBranchReport(state.multiBranchReport, {
      onDownloadCsv: () =>
        downloadText(
          `webforai-multibranch-${new Date().toISOString().slice(0, 10)}.csv`,
          formatMultiBranchCsv(state.multiBranchReport),
          'text/csv;charset=utf-8',
        ),
      onDownloadPng: () => downloadMultiBranchCardPng(state.multiBranchReport),
      onDownloadJson: () =>
        downloadText(
          `webforai-multibranch-${new Date().toISOString().slice(0, 10)}.json`,
          JSON.stringify(
            {
              ...state.multiBranchReport,
              branches: state.multiBranchReport.branches.map(({ docA, ...rest }) => rest),
            },
            null,
            2,
          ),
          'application/json;charset=utf-8',
        ),
      onOpenBranch: (branch) => {
        state.multiBranchReport = null;
        if (branch.presetId) {
          loadPreset(branch.presetId);
        } else if (branch.docA) {
          const preview = optimizeForWebforAI(branch.docA, parseDocument(branch.docA)).docB;
          const q = suggestQuestions(preview)[0]?.q || '이 페이지의 핵심 운영 정보와 주의사항을 알려 주세요.';
          applyDocument(branch.docA, null, q, { scenes: null, error: null, documentOnly: true });
        }
        renderSimpleView();
        scrollToView($('simpleResult'));
      },
      onBackSingle: () => {
        state.multiBranchReport = null;
        if (!state.docA) loadPreset('palace');
        else renderSimpleView();
        scrollToView($('simpleResult'));
      },
    });
    mount.replaceChildren(mbNode);
    return;
  }
  if (!state.docA || !state.docB || !state.scorecard) return;
  const preset = !state.isLive ? PRESETS.find((p) => p.id === state.presetId) || null : null;
  const host = hostOf(state.docA.url) || 'site';
  const build30 = () =>
    buildStandard30Diagnostics({
      docA: state.docA,
      docB: state.docB,
      profile: state.profile,
      hundred: state.hundred,
      gates: state.fiveGates,
    });
  const doDownloadZip = () => {
    const pkg = buildTopicPackage(state.docB);
    downloadBinary(`webforai-${host}-wiki-package.zip`, pkg.zipBytes, 'application/zip');
  };
  const doDownloadHtml = () =>
    downloadText('webforai-' + host + '.html', buildPage(state.docB), 'text/html;charset=utf-8');
  const node = renderSimpleReport(state, preset, {
    onAskQuestion: (q) => rerunQuestionOnly(q),
    onSceneChange: (idx) => {
      state.simpleUi.sceneIdx = Math.max(0, Math.min((state.scenes?.length || 1) - 1, idx));
      renderSimpleView();
    },
    onToggleDemo: () => startOrToggleSimpleDemo(),
    onSeekDemo: (ms) => simpleDirector.seek(ms),
    onSpeedDemo: () => {
      const speeds = [0.5, 1, 1.5, 2];
      simpleDirector.speed = speeds[(speeds.indexOf(simpleDirector.speed) + 1) % speeds.length];
      if ($('srPlaySpeed')) $('srPlaySpeed').textContent = `${simpleDirector.speed}×`;
    },
    onStopDemo: () => stopSimpleDemo(),
    onEnlargeStage: () => {
      if (simpleMovie?.available && simpleDirector.active) {
        if (simpleDirector.running) simpleDirector.pause();
        simpleMovie.enlarge();
        return true;
      }
      return false;
    },
    onCaptureLive: async () => {
      if (state.abortCtrl) return;
      const ctrl = new AbortController();
      state.abortCtrl = ctrl;
      try {
        const shot = await captureWebsite(state.docA.url, ctrl.signal);
        ctrl.signal.throwIfAborted();
        if (!shot.scenes) throw new Error(shot.error || '화면 캡처를 지원하지 않는 문서입니다.');
        state.captureIssue = null;
        state.scenes = shot.scenes;
        state.simpleUi.sceneIdx = 0;
        rerunQuestionOnly(state.agentA.task);
      } catch (e) {
        if (!ctrl.signal.aborted) showHeroError(e.message);
      } finally {
        if (state.abortCtrl === ctrl) state.abortCtrl = null;
      }
    },
    onInspect: (armIndex, rowId, view) => openInspector(armIndex, rowId, view),
    onDownloadHtml: doDownloadHtml,
    onDownloadZip: doDownloadZip,
    onDownloadPng: () => downloadSummaryCardPng(state),
    onDownloadDataset: () =>
      downloadText(
        'webforai-' + host + '-dataset.json',
        JSON.stringify(buildDataset(state.docB), null, 2),
        'application/json;charset=utf-8',
      ),
    onDownloadRules: () => {
      const rules = extractStructuredRules(state.docB);
      downloadText(
        'webforai-' + host + '-rules.json',
        JSON.stringify(
          { schema: 'webforai-rules/v1', entity: state.profile?.name || host, count: rules.length, rules },
          null,
          2,
        ),
        'application/json;charset=utf-8',
      );
    },
    onDownload30Csv: () =>
      downloadText(`webforai-${host}-30q-diagnostic.csv`, formatDiagnosticCsv(build30()), 'text/csv;charset=utf-8'),
    onDownload30Json: () =>
      downloadText(
        `webforai-${host}-30q-diagnostic.json`,
        JSON.stringify(build30(), null, 2),
        'application/json;charset=utf-8',
      ),
    onOpenWorkbench: () => {
      // Pages still on their way may hold the answers, so nothing is called missing before they are read.
      if (state.docB.supplied || state.reading) return;
      openReviewWorkbench({
        docB: state.rawDocB || state.docB,
        previous: state.review,
        onApply: (review) => {
          state.review = review;
          state.docB = applyReviewToDocB(state.rawDocB || state.docB, review);
          state.scorecard = computeScorecard({
            docA: state.docA,
            parsedA: state.parsedA,
            factsA: state.factsA,
            docB: state.docB,
            parsedB: state.parsedB,
            factsB: state.factsB,
            profile: state.profile,
            audit: state.audit,
            scenes: state.scenes,
            preset,
          });
          state.fiveGates = evaluateFiveGates({
            docA: state.docA,
            parsedA: state.parsedA,
            factsA: state.factsA,
            docB: state.docB,
            parsedB: state.parsedB,
            scorecard: state.scorecard,
            hundred: state.hundred,
            profile: state.profile,
          });
          state.visualAnatomy = computeVisualAnatomy({
            docA: state.docA,
            parsedA: state.parsedA,
            docB: state.docB,
            parsedB: state.parsedB,
          });
          renderSimpleView();
        },
        onDownloadHtml: doDownloadHtml,
        onDownloadZip: doDownloadZip,
      });
    },
    onSaveSnapshot: () => {
      if (!state.docA || state.docB?.supplied) return;
      const ds = buildDataset(state.docB);
      saveSiteSnapshot(state.docA.url, {
        dataset: ds,
        scoreA: state.scorecard.totalA,
        scoreB: state.scorecard.totalB,
        hundredA: state.hundred?.a ?? null,
        hundredB: state.hundred?.b ?? null,
      });
      state.snapshotDiff = {
        added: [],
        removed: [],
        changed: [],
        unchangedCount: (ds.facts?.length || 0) + (ds.sameSiteFacts?.length || 0) + (ds.externalFacts?.length || 0),
        prevDate: new Date().toISOString().slice(0, 10),
      };
      renderSimpleView();
    },
    onKindChange: (nextKind) => {
      if (!state.docA) return;
      state.kindPicked = nextKind;
      const nextHundred = askHundred({
        parsedA: state.parsedA,
        parsedB: state.parsedB,
        docB: state.docB,
        profile: state.profile,
        kind: nextKind,
      });
      state.hundred = nextHundred;
      // A list that a person has checked stays as it is.
      if (!state.docB.supplied && !state.docB.review) state.docB.notConfirmed = buildNotConfirmedList(nextHundred);
      state.fiveGates = evaluateFiveGates({
        docA: state.docA,
        parsedA: state.parsedA,
        factsA: state.factsA,
        docB: state.docB,
        parsedB: state.parsedB,
        scorecard: state.scorecard,
        hundred: nextHundred,
        profile: state.profile,
      });
      keepPlace(renderAll);
    },
    onDownloadLlms: () => downloadText('llms-' + host + '.txt', state.docB.llmsTxt || '', 'text/plain;charset=utf-8'),
    onDownloadJsonLd: () =>
      downloadText('schema-' + host + '.jsonld', state.docB.jsonLdString || '', 'application/ld+json;charset=utf-8'),
    onDownloadFullJson: () => $('exportAllBtn').click(),
    onPrint: () => window.print(),
    onOpenContact: () => $('contactModal').showModal(),
    onOpenExpert: () => openDetail('cockpit', true, true),
    onOpenLab: () => openLab(true, 'tests'),
    onOpenGuide: () => $('guideModal').showModal(),
  });
  mount.replaceChildren(node);
}

const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const entry = $('entry');
let pending = null;
let heroPending = null;

function scrollToView(node) {
  if (!node) return;
  const header = document.querySelector('.topline')?.offsetHeight || 0;
  const y = node.getBoundingClientRect().top + window.scrollY - header - 12;
  window.scrollTo({ top: Math.max(0, y), behavior: reduced.matches ? 'instant' : 'smooth' });
}

function moveTo(hash = '', mode = '') {
  const url = new URL(location.href);
  if (mode) url.searchParams.set('mode', mode);
  else url.searchParams.delete('mode');
  url.hash = hash;
  if (url.href !== location.href) {
    try {
      history.pushState(null, '', url);
    } catch {
      /* file URL preview */
    }
  }
}

function showPage(detail, live = false) {
  if (!$('lab').hidden) lab.close();
  $('labLink')?.removeAttribute('aria-current');
  state.abortCtrl?.abort();
  document.body.classList.remove('theater');
  demoDirector.stop();
  stopSimpleDemo();
  closeFrontNav();
  closeMenus();
  $('publicView').hidden = detail;
  $('detailView').hidden = !detail;
  document.body.classList.toggle('front-page', !detail);
  document.body.classList.toggle('live-page', !detail && live);
  $('welcome').hidden = false;
  $('simpleResult').hidden = false;
  $('faq').hidden = false;
  if (!detail) document.title = live ? 'AI 검색 진단 결과 · Lenswalk' : 'Lenswalk · AI 검색 진단 & 데이터 위키';
}

function showEditor(open) {
  $('analyzeForm').hidden = !open;
  $('editQuery').setAttribute('aria-expanded', open);
  $('editQuery').innerHTML =
    icon(open ? 'chevron-down' : 'sliders-horizontal', 15) + (open ? '입력창 접기' : '분석 조건 수정');
}
$('editQuery').onclick = () => showEditor($('analyzeForm').hidden);

function openDetail(mode, write = true, fromResult = false) {
  if (write) moveTo('', mode);
  showPage(true);
  showEditor(!fromResult);
  setMode(mode, false);
  window.scrollTo({ top: 0, behavior: 'instant' });
  $('modeHeading').focus({ preventScroll: true });
}

function runExample(id = 'palace', scroll = true, write = true) {
  if (write) moveTo('#demo/' + id);
  showPage(false);
  loadPreset(id);
  if (scroll) scrollToView($('simpleResult'));
}

function showLanding(target = '') {
  showPage(false);
  if (!state.docA) loadPreset('palace');
  else renderAll();
  if (target === '#faq') scrollToView($('faq'));
  else if (target === '#result' && state.isLive) scrollToView($('simpleResult'));
  else {
    window.scrollTo({ top: 0, behavior: 'instant' });
    $('mainQuestion').focus({ preventScroll: true });
  }
}

function navigate() {
  if (entry.open) entry.close();
  const mode = new URLSearchParams(location.search).get('mode');
  if (location.hash === '#lab' || location.hash === '#models')
    openLab(false, location.hash === '#models' ? 'models' : 'tests');
  else if (Object.hasOwn(MODE_META, mode)) openDetail(mode, false);
  else if (location.hash === '#result' && state.isLive) {
    showPage(false, true);
    renderAll();
    scrollToView($('simpleResult'));
  } else if (location.hash.startsWith('#demo/')) {
    const id = location.hash.slice(6);
    runExample(id, true, false);
  } else if (location.hash === '#demo') runExample(state.presetId || 'palace', true, false);
  else showLanding(location.hash);
}

function closeFrontNav() {
  $('mobileMenu').setAttribute('aria-expanded', 'false');
  $('frontNav').classList.remove('open');
}
$('mobileMenu').onclick = () => {
  const open = $('frontNav').classList.toggle('open');
  $('mobileMenu').setAttribute('aria-expanded', open);
};
document.addEventListener('click', (e) => {
  if (!e.target.closest('#mobileMenu')) closeFrontNav();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeFrontNav();
});
document.querySelectorAll('[data-home], .site-header .brand').forEach(
  (b) =>
    (b.onclick = (e) => {
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      moveTo();
      showLanding();
    }),
);
document.querySelectorAll('[data-tour]').forEach(
  (b) =>
    (b.onclick = () => {
      if (!$('lab').hidden) showPage(false);
      if (!state.docA) loadPreset('palace');
      scrollToView($('simpleResult'));
    }),
);
$('frontNav').querySelector('a').onclick = (e) => {
  e.preventDefault();
  moveTo('#faq');
  if (!$('lab').hidden) showLanding('#faq');
  else scrollToView($('faq'));
};
document.querySelectorAll('[data-how]').forEach((b) => (b.onclick = () => $('guideModal').showModal()));
document.querySelectorAll('[data-contact]').forEach((b) => (b.onclick = () => $('contactModal').showModal()));
const overviewModal = $('overviewModal');
const overviewFilm = $('overviewFilm');
if ($('heroVideoTrigger') && overviewModal && overviewFilm) {
  $('heroVideoTrigger').onclick = () => {
    stopSimpleDemo();
    overviewFilm.currentTime = 0;
    overviewModal.showModal();
    overviewFilm.play().catch(() => {});
  };
  $('closeOverview').onclick = () => overviewModal.close();
  overviewModal.onclick = (e) => {
    if (e.target === overviewModal) overviewModal.close();
  };
  overviewModal.onclose = () => {
    overviewFilm.pause();
  };
}
$('toolsLink').onclick = () => openDetail('cockpit');
$('detailHome').onclick = () => {
  moveTo(state.isLive ? '#result' : '#demo');
  showPage(false, state.isLive);
  renderAll();
  scrollToView($('simpleResult'));
};
$('moreMetrics').onclick = () => {
  const open = $('moreMetrics').getAttribute('aria-expanded') !== 'true';
  $('moreMetrics').setAttribute('aria-expanded', open);
  $('moreMetrics').innerHTML = (open ? '세부 지표 접기' : '세부 지표 보기') + icon('chevron-down', 16);
  $('extraMetrics').classList.toggle('collapsed', !open);
};

function openEntryDialog() {
  state.abortCtrl?.abort();
  $('entryError').hidden = true;
  draft = null;
  if (!state.isLive && !$('entryUrl').value) $('entryTask').value = '';
  showStage();
  serverSearch ??= serverReady(serverBase());
  syncResearchOption();
  entry.showModal();
  $('entryUrl').focus();
}

const lab = createLab({
  state,
  presets: PRESETS,
  pick: loadPreset,
  download: downloadText,
  submitUrl: () => openEntryDialog(),
  back: (task, source) => {
    if (source && source.doc !== state.docA) {
      if (source.preset) loadPreset(source.preset);
      else applyDocument(source.doc, source.other, task, { error: '기록에는 화면이 저장되지 않습니다.' });
    }
    if (task) rerunQuestionOnly(task);
    moveTo(state.isLive ? '#result' : '#demo');
    showPage(false, state.isLive);
    renderAll();
    scrollToView($('simpleResult'));
  },
});

function openLab(write = true, target = 'tests', caseInput) {
  if (write) moveTo(target === 'models' ? '#models' : '#lab');
  showPage(false);
  $('welcome').hidden = $('simpleResult').hidden = $('faq').hidden = true;
  $('labLink')?.setAttribute('aria-current', 'page');
  document.title = 'AI 고객 실험실 · Lenswalk';
  lab.open(target, caseInput);
}
document
  .querySelectorAll('[data-lab]')
  .forEach((b) => (b.onclick = () => openLab(true, b.dataset.lab || 'tests')));

// ─── Inline Hero Form (Zero-Modal 1-Click Diagnosis & AI Wiki Generation) ───
function showHeroError(msg) {
  $('heroError').textContent = msg || '';
  $('heroError').hidden = !msg;
}
function showHeroStatus(msg) {
  $('heroStatusText').textContent = msg || '';
  $('heroStatus').hidden = !msg;
}
function setHeroBusy(active) {
  for (const id of ['heroUrl', 'heroPair', 'heroSources', 'heroSubpages', 'heroResearch', 'heroKey']) {
    if ($(id)) $(id).disabled = active;
  }
  $('heroSubmit').disabled = active;
  $('heroSubmit').innerHTML = active
    ? '진단 및 위키 생성 중…'
    : '무료 AI 진단 &amp; 위키 생성' + icon('arrow-right', 18);
  if (!active) showHeroStatus('');
}

let serverSearch;
async function syncHeroResearchOption() {
  const on = $('heroResearch').checked;
  if (!on) {
    $('heroServerNote').hidden = $('heroKeyRow').hidden = true;
    $('heroKey').required = false;
    return;
  }
  const ready = await (serverSearch ??= serverReady(serverBase()));
  const stillOn = $('heroResearch').checked;
  $('heroServerNote').hidden = !stillOn || !ready;
  $('heroKeyRow').hidden = !stillOn || ready;
  $('heroKey').required = stillOn && !ready;
}
$('heroResearch').onchange = syncHeroResearchOption;
$('heroCancel').onclick = () => heroPending?.abort();

$('heroForm').onsubmit = async (e) => {
  e.preventDefault();
  if (heroPending) return;
  showHeroError('');
  let url, other = '', urls = [];
  try {
    url = normalizePublicUrl($('heroUrl').value);
    const pairRaw = $('heroPair').value.trim();
    if (pairRaw) other = normalizePublicUrl(pairRaw);
    if (!other) urls = sourceList($('heroSources').value, url);
  } catch (err) {
    showHeroError(err.message);
    $('heroUrl').focus();
    return;
  }
  const ctrl = new AbortController();
  heroPending = ctrl;
  setHeroBusy(true);
  stopReading();
  const options = {
    subpages: $('heroSubpages').checked,
    doResearch: $('heroResearch').checked,
    key: $('heroKey').value,
  };
  let shown = null; // the document already on the screen
  const progress = (msg) => {
    if (heroPending === ctrl) showHeroStatus(msg);
    else if (shown && state.docA === shown && state.reading && state.reading !== msg) {
      state.reading = msg;
      if ($('rsReading')) $('rsReading').textContent = msg;
    }
  };
  // The question that shows the wiki best, chosen again when more pages are in.
  const pick = (doc) => (docB) =>
    (docB.entries && suggestQuestions(docB, doc.proposed)[0]?.q) || '이 페이지의 핵심 운영 정보와 주의사항을 근거와 함께 요약해 주세요.';
  const show = (first, second, shot, notes, reading = '') => {
    state.liveNotes = notes;
    state.simpleUi = { sceneIdx: 0 };
    applyDocument(first, second, pick(first), shot, reading);
    $('bUrlInput').value = second?.url || '';
    $('bUrlRow').hidden = !second;
    $('togglePairBtn').textContent = second ? '− B 주소 닫기' : '+ B 주소 지정';
    $('togglePairBtn').setAttribute('aria-expanded', String(!!second));
    $('heroKey').value = '';
    $('heroUrl').value = url;
    moveTo('#result');
    showPage(false, true);
    renderAll();
    scrollToView($('simpleResult'));
  };
  let extra = null;
  let chosen = ''; // the question picked for the visitor, until they ask their own
  const have = { shot: null, notes: [] };
  const update = (part) => {
    Object.assign(have, part);
    if (ctrl.signal.aborted || state.docA !== shown) return;
    const own = state.agentA.task !== chosen;
    const before = new Set(state.hundred.items.filter((x) => x.b).map((x) => x.q));
    state.liveNotes = have.notes;
    state.captureIssue = have.shot?.error;
    state.documentOnly = have.shot?.documentOnly;
    stopSimpleDemo();
    demoDirector.stop();
    keepPlace(() => {
      computeAll({
        docA: shown,
        task: own ? state.agentA.task : pick(shown),
        customScenes: have.shot?.scenes || null,
        review: state.review,
        kind: state.kindPicked,
      });
      if (!own) {
        chosen = $('taskInput').value = state.agentA.task;
        state.questionOrigin = suggestQuestions(state.docB, shown.proposed).find((x) => x.q === chosen)?.origin || 'typed';
      }
      state.fresh = new Set(state.hundred.items.filter((x) => x.b && !before.has(x.q)).map((x) => x.q));
      renderQuickQuestions(null);
      renderAll();
    });
    state.fresh = null;
  };
  const early = (first, crawler) => {
    const more = addExternal(first, urls, ctrl.signal, progress, {
      ...options,
      onPages: (notes) => update({ notes }),
    });
    extra = Promise.all([more, crawler]).then(([notes, probe]) => {
      if (probe) first.crawler = probe;
      if (state.docA === shown) state.reading = '';
      update({ notes });
      return notes;
    });
    extra.catch(() => {});
    show(first, null, {}, [], '같은 사이트의 안내 페이지를 더 읽고 있습니다…');
    chosen = state.agentA.task;
    shown = first;
    reader = ctrl;
    heroPending = null;
    setHeroBusy(false);
  };
  try {
    progress('공개 페이지를 읽고 AI 크롤러 설정(robots.txt)을 점검하고 있습니다…');
    const { first, second, shot } = await collectComparison(url, other, ctrl.signal, progress, null, early);
    if (shown) {
      if (state.docA === shown) state.capturing = false;
      update({ shot });
      await extra;
      if (reader === ctrl) reader = null;
      return;
    }
    const notes = second ? [] : await addExternal(first, urls, ctrl.signal, progress, options);
    ctrl.signal.throwIfAborted();
    show(first, second, shot, notes);
  } catch (err) {
    if (shown && state.docA === shown) {
      // The result on the screen stands without the pages that did not come.
      state.reading = '';
      state.capturing = false;
      if (ctrl.signal.aborted) keepPlace(renderAll);
      else update({});
    }
    if (heroPending !== ctrl) return;
    showHeroError(ctrl.signal.aborted ? '수집을 중단했습니다.' : err.message);
  } finally {
    if (heroPending === ctrl) {
      heroPending = null;
      setHeroBusy(false);
    }
  }
};

// 고급 설정에서 여는 다른 시작 방법: 상호명으로 위키 만들기, 여러 지점 비교
let fnPending = null;
let batchPending = null;

function setHeroMode(mode) {
  const forms = { url: $('heroForm'), footnote: $('footnoteForm'), batch: $('batchForm') };
  for (const [key, form] of Object.entries(forms)) {
    if (form) form.hidden = key !== mode;
  }
  if (mode === 'footnote') {
    (serverSearch ??= serverReady(serverBase())).then((ready) => {
      if ($('fnKeyRow')) $('fnKeyRow').hidden = ready;
      if ($('fnKey')) $('fnKey').required = !ready;
    });
  }
}
document.querySelectorAll('[data-hero-mode]').forEach((btn) => {
  btn.onclick = () => {
    const mode = btn.dataset.heroMode;
    setHeroMode(mode);
    $({ url: 'heroUrl', footnote: 'fnName', batch: 'batchUrls' }[mode]).focus();
  };
});
$('heroVirtual').onclick = () => loadVirtualHotelDemo();

// Phase 3: Store-name Footnote Wiki Discovery (#footnoteForm)
function showFnError(msg) {
  $('fnError').textContent = msg || '';
  $('fnError').hidden = !msg;
}
function showFnStatus(msg) {
  $('fnStatusText').textContent = msg || '';
  $('fnStatus').hidden = !msg;
}
function setFnBusy(active) {
  for (const id of ['fnName', 'fnRegion', 'fnKey', 'fnSubmit']) {
    if ($(id)) $(id).disabled = active;
  }
  $('fnSubmit').innerHTML = active ? '공개 출처 조사 중…' : '각주위키 만들기' + icon('arrow-right', 18);
  if (!active) showFnStatus('');
}
if ($('fnCancel')) $('fnCancel').onclick = () => fnPending?.abort();
if ($('footnoteForm')) {
  $('footnoteForm').onsubmit = async (e) => {
    e.preventDefault();
    if (fnPending) return;
    showFnError('');
    const name = $('fnName').value.trim();
    const region = $('fnRegion').value.trim();
    if (!name) {
      showFnError('상호명 또는 지점명을 입력하세요.');
      $('fnName').focus();
      return;
    }
    const ctrl = new AbortController();
    stopReading();
    fnPending = ctrl;
    setFnBusy(true);
    const progress = (msg) => {
      if (fnPending === ctrl) showFnStatus(msg);
    };
    try {
      const ready = await (serverSearch ??= serverReady(serverBase()));
      const found = ready
        ? await discoverOnServer({ base: serverBase(), name, region, signal: ctrl.signal, progress })
        : await discoverByName({ name, region, key: $('fnKey').value, signal: ctrl.signal, progress });
      ctrl.signal.throwIfAborted();
      if (!found.facts.length && !found.officialUrl) {
        throw new Error('출처가 확인된 공개 정보를 찾지 못했습니다. 지역명이나 지점명을 함께 넣어 다시 시도하세요.');
      }
      let first = null;
      let shot = { scenes: null, error: null, documentOnly: true };
      const notes = [];
      if (found.officialUrl) {
        progress(`공식 페이지(${hostOf(found.officialUrl)})를 수집하고 출처를 대조하고 있습니다…`);
        try {
          const collected = await collectComparison(found.officialUrl, '', ctrl.signal, progress);
          first = collected.first;
          shot = collected.shot;
          notes.push(`상호명 조사로 공식 페이지(${hostOf(found.officialUrl)})를 찾고 공개 출처 ${found.facts.length}건을 보강했습니다.`);
        } catch {
          // Official page fetch blocked/failed -> build citation-backed Footnote Wiki directly
        }
      }
      if (!first) {
        first = buildFootnoteWikiDoc({
          name,
          region,
          officialUrl: found.officialUrl,
          facts: found.facts,
          questions: found.questions,
        });
        notes.push(`상호명 공개 출처 조사로 출처 URL이 확인된 사실 ${found.facts.length}건을 각주위키로 정리했습니다.`);
      }
      const extPages = pagesFromFindings(found.facts);
      if (extPages.length) first.external = [...(first.external || []), ...extPages];
      if (found.questions.length) first.proposed = found.questions;

      const previewDocB = optimizeForWebforAI(first, parseDocument(first)).docB;
      const defaultQ =
        suggestQuestions(previewDocB, first.proposed)[0]?.q || '이 업체의 위치, 연락처, 운영시간을 알려 주세요.';
      state.liveNotes = notes;
      state.simpleUi = { sceneIdx: 0 };
      applyDocument(first, null, defaultQ, shot);
      $('fnKey').value = '';
      moveTo('#result');
      showPage(false, true);
      renderAll();
      scrollToView($('simpleResult'));
    } catch (err) {
      if (fnPending !== ctrl) return;
      showFnError(ctrl.signal.aborted ? '조사를 중단했습니다.' : err.message);
    } finally {
      if (fnPending === ctrl) {
        fnPending = null;
        setFnBusy(false);
      }
    }
  };
}

// Phase 3: Franchise Multi-Branch Bulk Diagnostic (#batchForm + 1-click sample demo)
function showBatchError(msg) {
  $('batchError').textContent = msg || '';
  $('batchError').hidden = !msg;
}
function showBatchStatus(msg) {
  $('batchStatusText').textContent = msg || '';
  $('batchStatus').hidden = !msg;
}
function setBatchBusy(active) {
  for (const id of ['batchUrls', 'batchSubmit', 'batchDemoBtn']) {
    if ($(id)) $(id).disabled = active;
  }
  $('batchSubmit').innerHTML = active ? '다지점 점검 중…' : '다지점 일괄 진단' + icon('arrow-right', 18);
  if (!active) showBatchStatus('');
}
if ($('batchCancel')) $('batchCancel').onclick = () => batchPending?.abort();
if ($('batchDemoBtn')) {
  $('batchDemoBtn').onclick = async () => {
    if (batchPending) return;
    stopReading();
    showBatchError('');
    const demoIds = ['palace', 'hongyuan', 'dental', 'gunsan'];
    const items = demoIds
      .map((id) => PRESETS.find((p) => p.id === id))
      .filter(Boolean)
      .map((p) => ({
        url: p.url,
        label: p.name,
        preset: p,
        docA: {
          url: p.url,
          raw: p.html,
          size: byteLength(p.html),
          realLiveBytes: p.id === 'hongyuan' ? p.realLiveStats.jinaHtmlBytes : p.sourceBytes || byteLength(p.html),
          format: 'HTML',
          via: p.capturedAt,
          checkedAt: p.checkedAt || '',
          external: p.external,
          live: false,
        },
      }));
    const report = await runMultiBranchAudit(items);
    state.multiBranchReport = report;
    showPage(false, false);
    renderSimpleView();
    scrollToView($('simpleResult'));
  };
}
if ($('batchForm')) {
  $('batchForm').onsubmit = async (e) => {
    e.preventDefault();
    if (batchPending) return;
    showBatchError('');
    let urls;
    try {
      urls = parseBranchUrls($('batchUrls').value, 10);
    } catch (err) {
      showBatchError(err.message);
      $('batchUrls').focus();
      return;
    }
    if (urls.length < 2) {
      showBatchError('비교할 공개 웹페이지 주소를 2개 이상(최대 10개) 줄바꿈으로 입력하세요.');
      $('batchUrls').focus();
      return;
    }
    const ctrl = new AbortController();
    stopReading();
    batchPending = ctrl;
    setBatchBusy(true);
    try {
      const report = await runMultiBranchAudit(urls, {
        collectDoc: async (u, sig) => {
          const { first } = await collectComparison(u, '', sig);
          return first;
        },
        signal: ctrl.signal,
        onProgress: (msg) => {
          if (batchPending === ctrl) showBatchStatus(msg);
        },
        concurrency: 2,
      });
      ctrl.signal.throwIfAborted();
      state.multiBranchReport = report;
      showPage(false, true);
      renderSimpleView();
      scrollToView($('simpleResult'));
    } catch (err) {
      if (batchPending !== ctrl) return;
      showBatchError(ctrl.signal.aborted ? '다지점 점검을 중단했습니다.' : err.message);
    } finally {
      if (batchPending === ctrl) {
        batchPending = null;
        setBatchBusy(false);
      }
    }
  };
}

// ─── Lab Entry Dialog (preserved cleanly for #lab custom-site tests) ───
function updateCriteria() {
  const needed = !$('lab').hidden && !!$('entryTask').value.trim();
  $('labCriteria').hidden = !needed;
  $('lxReference').required = needed;
  $('lxReference').setCustomValidity(
    needed &&
      !$('lxReference')
        .value.split('|')
        .some((t) => t.trim())
      ? '기준어를 입력하세요.'
      : '',
  );
}
$('entryTask').addEventListener('input', updateCriteria);
$('lxReference').addEventListener('input', updateCriteria);

let draft = null;
function entryStage() {
  if (!$('lab').hidden || !$('entrySecond').hidden) return 'direct';
  return draft ? 'ready' : 'make';
}
function showStage() {
  const stage = entryStage();
  const twoPages = !$('entrySecond').hidden;
  $('entryMake').hidden = stage === 'ready';
  $('entrySubpagesBox').hidden = $('entryResearchBox').hidden = $('entryMore').hidden = twoPages;
  $('entryReady').hidden = stage !== 'ready';
  $('entryAsk').hidden = stage === 'make';
  $('entryNote').hidden = $('entryAdvanced').hidden = stage === 'ready';
  $('entryTitle').textContent =
    stage === 'ready' ? draft.docB.profile.name : twoPages ? '두 페이지 비교하기' : 'AI 최적화 홈페이지 만들기';
  $('entryLead').textContent =
    stage === 'ready'
      ? 'AI가 읽기 쉽게 텍스트로 정리한 홈페이지입니다.'
      : twoPages
        ? '두 웹페이지에서 같은 질문의 답을 찾습니다.'
        : '페이지의 정보를 텍스트로 정리한 뒤 같은 질문으로 비교합니다.';
  $('entrySubmit').innerHTML =
    (stage === 'make' ? 'AI 최적화 홈페이지 만들기' : $('lab').hidden ? '비교 시작' : '실험 시작') +
    icon('arrow-right', 18);
  updateCriteria();
}
function entryBusy(active) {
  for (const id of ['entryUrl', 'entryPair', 'entryTask', 'entryAdvanced', 'lxReference', 'entrySources', 'entrySubpages', 'entryResearch', 'entryKey'])
    $(id).disabled = active;
  if (active) $('entrySubmit').innerHTML = '수집 중단' + icon('circle-stop', 18);
  else showStage();
  $('entryStatus').hidden = !active;
  entry.setAttribute('aria-busy', active);
}
function showDraft({ first, notes }) {
  const { docB } = draft;
  const own = docB.entries.length;
  const site = docB.external.filter((e) => e.source.same).length;
  const hosts = [...new Set(docB.external.filter((e) => !e.source.same).map((e) => hostOf(e.source.url)))];
  const conflicts = (docB.conflicts || []).length + (docB.internalConflicts || []).length;
  $('madeSummary').textContent =
    '기존 페이지 정보 ' + own + '개' +
    (site ? '  ·  같은 사이트의 다른 페이지 ' + site + '개' : '') +
    (hosts.length ? '  ·  외부 정보 ' + (docB.external.length - site) + '개 (' + hosts.join(', ') + ')' : '') +
    (conflicts ? '  ·  충돌 ' + conflicts + '건 감지' : '');
  $('madeNotes').replaceChildren(
    ...notes.map((note) => Object.assign(document.createElement('li'), { textContent: note })),
  );
  $('madeNotes').hidden = !notes.length;
  $('madePage').srcdoc = buildPage(docB).replace('<head>', '<head>\n<base target="_blank">');
  const suggested = suggestQuestions(docB, first.proposed);
  const pipeline = describeQuestionPipeline(docB, suggested);
  $('madePipeline').replaceChildren(
    ...pipeline.map(({ step, detail }) => {
      const li = document.createElement('li');
      const strong = document.createElement('strong');
      strong.textContent = step;
      li.append(strong, ' ', detail);
      return li;
    }),
  );
  $('madePipeline').hidden = !pipeline.length;
  const chips = suggested.map(({ q, origin }) => {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.append(q, Object.assign(document.createElement('small'), { textContent: ORIGINS[origin] }));
    chip.setAttribute('aria-pressed', 'false');
    chip.onclick = () => {
      $('entryTask').value = q;
      markChip();
    };
    chip.dataset.q = q;
    return chip;
  });
  $('madeQuestions').replaceChildren(...chips);
  showStage();
  $('entryForm').scrollTop = 0;
}
function markChip() {
  for (const chip of $('madeQuestions').children)
    chip.setAttribute('aria-pressed', chip.dataset.q === $('entryTask').value.trim());
}
$('entryTask').addEventListener('input', markChip);
$('madeSave').onclick = () =>
  downloadText('webforai-' + hostOf(draft.first.url) + '.html', buildPage(draft.docB), 'text/html;charset=utf-8');
$('madeJson').onclick = () =>
  downloadText(
    'webforai-' + hostOf(draft.first.url) + '-dataset.json',
    JSON.stringify(buildDataset(draft.docB), null, 2),
    'application/json;charset=utf-8',
  );
$('madeLlms').onclick = () =>
  downloadText('llms-' + hostOf(draft.first.url) + '.txt', draft.docB.llmsTxt || '', 'text/plain;charset=utf-8');
$('madeLd').onclick = () =>
  downloadText(
    'schema-' + hostOf(draft.first.url) + '.jsonld',
    draft.docB.jsonLdString || '',
    'application/ld+json;charset=utf-8',
  );
$('madeBack').onclick = () => {
  draft = null;
  $('entryTask').value = '';
  $('entryError').hidden = true;
  showStage();
  $('entryUrl').focus();
};

async function syncResearchOption() {
  const on = $('entryResearch').checked;
  if (!on) {
    $('entryServerNote').hidden = $('entryKeyRow').hidden = true;
    $('entryKey').required = false;
    return;
  }
  const ready = await (serverSearch ??= serverReady(serverBase()));
  const stillOn = $('entryResearch').checked;
  $('entryServerNote').hidden = !stillOn || !ready;
  $('entryKeyRow').hidden = !stillOn || ready;
  $('entryKey').required = stillOn && !ready;
}
$('entryResearch').onchange = syncResearchOption;

async function addExternal(first, urls, signal, progress, opts = null) {
  const useSubpages = opts ? opts.subpages : Boolean($('entrySubpages')?.checked);
  const useResearch = opts ? opts.doResearch : Boolean($('entryResearch')?.checked);
  const apiKey = opts ? opts.key : $('entryKey').value;

  const parsed = parseDocument(first);
  const { docB } = optimizeForWebforAI(first, parsed);
  const manualSet = new Set(urls);
  const ready = preparedPages(first.url);
  const found =
    !ready && useSubpages && first.format === 'HTML'
      ? discoverSubpages(first.raw, first.url, 3).filter((x) => !manualSet.has(x.url))
      : [];
  const [{ pages, skipped }, sub] = await Promise.all([
    readSources(urls, docB.profile, signal, progress),
    readSources(found.map((x) => x.url), docB.profile, signal, progress, '같은 사이트의 안내 페이지'),
  ]);
  const notes = skipped.map(({ url, reason }) => hostOf(url) + ' · ' + reason);
  if (ready) {
    pages.unshift(...ready);
    notes.unshift(ready[0].checkedAt + '에 미리 조사한 공식 하위 페이지와 외부 출처 ' + ready.length + '곳의 정보를 더했습니다.');
  } else if (sub.pages.length) {
    // The menu calls a page what visitors know it by.
    for (const page of sub.pages) page.menu = found.find((x) => x.url === page.url)?.title;
    pages.unshift(...sub.pages);
    notes.unshift('같은 사이트의 안내 페이지 ' + sub.pages.length + '곳을 함께 읽었습니다.');
  }
  if (useResearch) {
    // A web search takes longer than reading pages, so the pages are shown first.
    if (pages.length) first.external = [...pages];
    opts?.onPages?.([...notes]);
    try {
      const request = { name: docB.profile.name, url: first.url, known: docB.raw, signal, progress };
      const found = (await (serverSearch ??= serverReady(serverBase())))
        ? await researchOnServer({ ...request, base: serverBase() })
        : await research({ ...request, key: apiKey });
      pages.push(...pagesFromFindings(found.facts));
      first.proposed = found.questions;
      if (!found.facts.length) notes.push('AI 웹 검색에서 출처가 있는 새 정보를 찾지 못했습니다.');
    } catch (e) {
      signal.throwIfAborted();
      notes.push('AI 웹 검색 · ' + e.message);
    }
  }
  if (pages.length) first.external = pages;
  return notes;
}

$('closeEntry').onclick = () => entry.close();
entry.onclose = () => {
  pending?.abort();
  pending = draft = null;
  entryBusy(false);
  $('entryKey').value = '';
  $('madePage').removeAttribute('srcdoc');
};
entry.onclick = (e) => {
  if (e.target === entry) entry.close();
};
$('entryAdvanced').onclick = () => {
  const open = $('entrySecond').hidden;
  $('entrySecond').hidden = !open;
  $('entryPair').required = open;
  $('entryAdvanced').textContent = open ? 'AI 최적화 홈페이지 만들기로 돌아가기' : '두 주소 직접 비교하기';
  showStage();
  $('entryAdvanced').setAttribute('aria-expanded', open);
  if (open) $('entryPair').focus();
};
$('entryForm').onsubmit = async (e) => {
  e.preventDefault();
  if (pending) {
    pending.abort();
    return;
  }
  $('entryError').hidden = true;
  const ctrl = new AbortController();
  pending = ctrl;
  try {
    const url = normalizePublicUrl($('entryUrl').value);
    const other = $('entrySecond').hidden ? '' : normalizePublicUrl($('entryPair').value);
    const task = $('entryTask').value.trim() || '이 페이지의 핵심 내용을 근거와 함께 요약해 주세요.';
    const stage = entryStage();
    const urls = other || stage === 'ready' ? [] : sourceList($('entrySources').value, url);
    const progress = (msg) => {
      if (pending === ctrl) $('entryStatus').textContent = msg;
    };
    let made = draft;
    if (stage !== 'ready') {
      entryBusy(true);
      progress('공개 페이지를 읽고 있습니다…');
      const { first, second, shot } = await collectComparison(url, other, ctrl.signal, progress);
      const notes = second ? [] : await addExternal(first, urls, ctrl.signal, progress);
      ctrl.signal.throwIfAborted();
      made = { first, pair: second, shot, notes };
      if (stage === 'make') {
        made.docB = optimizeForWebforAI(first, parseDocument(first)).docB;
        draft = made;
        showDraft(made);
        return;
      }
    }
    const { first, pair, shot, notes = [] } = made;
    state.liveNotes = notes;
    state.simpleUi = { sceneIdx: 0 };
    applyDocument(first, pair, task, shot);
    $('bUrlInput').value = pair?.url || '';
    $('bUrlRow').hidden = !pair;
    $('togglePairBtn').textContent = pair ? '− B 주소 닫기' : '+ B 주소 지정';
    $('togglePairBtn').setAttribute('aria-expanded', String(!!pair));
    showError('');
    entry.close();
    if (!$('lab').hidden) {
      openLab(
        false,
        'tests',
        $('entryTask').value.trim()
          ? {
              custom: true,
              role: '직접 작성',
              question: task,
              expected: $('lxReference')
                .value.split('|')
                .map((t) => t.trim())
                .filter(Boolean),
            }
          : null,
      );
      return;
    }
    moveTo('#result');
    showPage(false, true);
    renderAll();
    scrollToView($('simpleResult'));
  } catch (error) {
    if (ctrl !== pending) return;
    $('entryError').textContent = ctrl.signal.aborted ? '수집을 중단했습니다.' : error.message;
    $('entryError').hidden = false;
  } finally {
    if (ctrl === pending) {
      pending = null;
      entryBusy(false);
    }
  }
};

window.addEventListener('popstate', navigate);
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
mountIcons();
loadPreset('palace');
navigate();
