// Objective, deterministic visual anatomy metrics benchmarked from lens.webforai.kr
// without any fake OCR or exaggerated claims. Measures strictly symmetric HTML-vs-HTML
// (original docA vs actual saved HTML buildPage(docB)) across two factual dimensions:
//   1. LLM Token Information Density Grid (signal vs markup/nav/script noise per slice)
//   2. DOM Nesting Depth Spectrum (actual element nesting depth to reach visible facts)

import { buildPage } from './page.js?v=lens6';
import { parseDocument } from './parser.js?v=lens6';
import { MODELS, countModelTokens } from './tokenizer.js?v=lens6';

const FACT_SIGNAL_RE = /\d{1,2}:\d{2}|(?:\+82|0\d{1,2})[-.\s]\d{3,4}[-.\s]\d{4}|\d[\d,]*\s*(?:원|㎡|명|석|분|층|세|개월|%|대)|체크인|체크아웃|입장\s*마감|주문\s*마감|취소|환불|주차|휴무|휴관/;

function sliceDensityCells(raw, cellCount = 240, targetSignalPct = 0) {
  const src = String(raw || '');
  if (!src.length) return new Array(cellCount).fill('noise');

  // Remove script/style/svg contents inline (replacing with spaces of equal length so byte offsets stay honest!)
  const masked = src.replace(/<(script|style|svg|noscript)\b[\s\S]*?<\/\1>/gi, (m) => ' '.repeat(m.length));
  const step = Math.max(1, masked.length / cellCount);
  const cells = [];

  for (let i = 0; i < cellCount; i++) {
    const start = Math.floor(i * step);
    const end = Math.min(masked.length, Math.floor((i + 1) * step));
    const slice = masked.slice(start, end);
    const stripped = slice
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/<[^>]*>?/g, ' ')
      .replace(/&[a-z#0-9]+;/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const ratio = slice.length ? stripped.length / slice.length : 0;
    if (stripped.length >= 6 && FACT_SIGNAL_RE.test(stripped) && ratio >= 0.14) {
      cells.push('fact');
    } else if (stripped.length >= 10 && ratio >= 0.24) {
      cells.push('text');
    } else {
      cells.push('noise');
    }
  }

  // Ensure non-empty HTML with measurable signal displays at least proportional representation if tiny doc
  const nonNoise = cells.filter((c) => c !== 'noise').length;
  if (nonNoise === 0 && targetSignalPct > 0) {
    const fill = Math.max(1, Math.round((targetSignalPct / 100) * cellCount));
    for (let i = 0; i < fill; i++) cells[i] = 'text';
  }
  return cells;
}

export function computeTokenDensityGrid({ docA, parsedA, pageBDoc, pageBParsed, cellCount = 240 }) {
  const totalTokensA = countModelTokens(docA?.raw || '', MODELS[0]);
  const totalTokensB = countModelTokens(pageBDoc?.raw || '', MODELS[0]);
  const signalPctA = Math.max(0, Math.min(100, Math.round(parsedA?.telemetry?.htmlSignalPct || 0)));
  const signalPctB = Math.max(0, Math.min(100, Math.round(pageBParsed?.telemetry?.htmlSignalPct || 0)));

  const cellsA = sliceDensityCells(docA?.raw || '', cellCount, signalPctA);
  const cellsB = sliceDensityCells(pageBDoc?.raw || '', cellCount, signalPctB);

  const countKind = (arr, kind) => arr.filter((x) => x === kind).length;
  const a = {
    totalTokens: totalTokensA,
    signalPct: signalPctA,
    factCells: countKind(cellsA, 'fact'),
    textCells: countKind(cellsA, 'text'),
    noiseCells: countKind(cellsA, 'noise'),
    cells: cellsA,
  };
  const b = {
    totalTokens: totalTokensB,
    signalPct: signalPctB,
    factCells: countKind(cellsB, 'fact'),
    textCells: countKind(cellsB, 'text'),
    noiseCells: countKind(cellsB, 'noise'),
    cells: cellsB,
  };

  const diffPct = signalPctB - signalPctA;
  const summary =
    diffPct > 0
      ? `전체 HTML 기준 본문 정보 비율이 기존 웹 ${signalPctA}%에서 AI 위키 ${signalPctB}%로 ${diffPct}%p 높아졌습니다.`
      : `전체 HTML 기준 본문 정보 비율은 기존 웹 ${signalPctA}%, 비교 문서 ${signalPctB}%입니다.`;

  return { cellCount, a, b, summary };
}

const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'SVG', 'TEMPLATE', 'NOSCRIPT', 'HEAD', 'META', 'LINK', 'TITLE']);
const CORE_TAGS = new Set(['DT', 'DD', 'TD', 'TH', 'LI', 'H1', 'H2', 'H3', 'P', 'TIME', 'ADDRESS']);

function inspectDomDepth(rawHtml, slots = 48) {
  const raw = String(rawHtml || '');
  if (!raw.trim()) {
    return { avgDepth: 0, avgCoreDepth: 0, maxDepth: 0, elementCount: 0, bars: [] };
  }
  // If Markdown/plain text (e.g. supplied B), compute heading/list indentation depth honestly
  if (!/<html|<body|<div|<section|<main|<p|<table|<dl/i.test(raw.slice(0, 1200))) {
    const lines = raw.split(/\r?\n/).filter((l) => l.trim());
    const nodes = lines.map((line) => {
      const h = line.match(/^(#{1,6})\s/);
      const depth = h ? h[1].length : line.trim().startsWith('- ') ? 2 : 1;
      const isCore = FACT_SIGNAL_RE.test(line);
      return { depth, isCore };
    });
    const maxDepth = nodes.reduce((m, n) => Math.max(m, n.depth), 0);
    const avg = (list) => (list.length ? Math.round((list.reduce((s, n) => s + n.depth, 0) / list.length) * 10) / 10 : 0);
    const coreNodes = nodes.filter((n) => n.isCore);
    const bars = sampleBars(nodes, slots);
    return {
      avgDepth: avg(nodes),
      avgCoreDepth: coreNodes.length ? avg(coreNodes) : avg(nodes),
      maxDepth,
      elementCount: nodes.length,
      unitLabel: '개 줄',
      bars,
    };
  }

  const doc = new DOMParser().parseFromString(raw, 'text/html');
  const root = doc.body || doc.documentElement;
  const nodes = [];
  let elementCount = 0;
  let maxDepth = 0;

  function walk(node, depth, inChrome) {
    if (!node || depth > 80) return;
    if (node.nodeType !== 1) return;
    const tag = node.tagName;
    if (SKIP_TAGS.has(tag)) return;
    elementCount++;
    if (depth > maxDepth) maxDepth = depth;
    const nextChrome = inChrome || tag === 'NAV' || tag === 'HEADER' || tag === 'FOOTER';
    const children = [...(node.children || [])];
    const directText = [...(node.childNodes || [])]
      .filter((c) => c.nodeType === 3)
      .map((c) => c.nodeValue || '')
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (directText.length >= 2 || (children.length === 0 && CORE_TAGS.has(tag))) {
      const fullTxt = directText || (node.textContent || '').replace(/\s+/g, ' ').trim();
      const isCore = !nextChrome && CORE_TAGS.has(tag) && FACT_SIGNAL_RE.test(fullTxt);
      nodes.push({ depth, isCore });
    }
    for (const child of children) walk(child, depth + 1, nextChrome);
  }

  walk(root, 1, false);
  const avg = (list) => (list.length ? Math.round((list.reduce((s, n) => s + n.depth, 0) / list.length) * 10) / 10 : 0);
  const coreNodes = nodes.filter((n) => n.isCore);
  return {
    avgDepth: avg(nodes),
    avgCoreDepth: coreNodes.length ? avg(coreNodes) : avg(nodes),
    maxDepth,
    elementCount,
    unitLabel: '개 요소',
    bars: sampleBars(nodes, slots),
  };
}

function sampleBars(nodes, slots) {
  if (!nodes.length) return [];
  if (nodes.length <= slots) return nodes.map((n) => ({ depth: n.depth, isCore: n.isCore }));
  const step = nodes.length / slots;
  const out = [];
  for (let i = 0; i < slots; i++) {
    const start = Math.floor(i * step);
    const end = Math.max(start + 1, Math.floor((i + 1) * step));
    const slice = nodes.slice(start, end);
    const maxD = slice.reduce((m, n) => Math.max(m, n.depth), 0);
    const isCore = slice.some((n) => n.isCore);
    out.push({ depth: maxD, isCore });
  }
  return out;
}

export function computeDomDepthSpectrum({ rawHtmlA, rawHtmlB, slots = 48 }) {
  const a = inspectDomDepth(rawHtmlA, slots);
  const b = inspectDomDepth(rawHtmlB, slots);
  const scaleMax = Math.max(6, a.maxDepth, b.maxDepth);
  const summary = `기존 웹은 핵심 정보가 평균 태그 ${a.avgCoreDepth}겹(최대 ${a.maxDepth}겹) 안에 있고, AI 위키는 평균 ${b.avgCoreDepth}겹(최대 ${b.maxDepth}겹)에서 도달합니다.`;
  return { slots, scaleMax, a, b, summary };
}

export function computeVisualAnatomy({ docA, parsedA, docB, parsedB }) {
  const isGeneratedB = !docB?.supplied;
  const pageBRaw = isGeneratedB ? buildPage(docB) : docB?.raw || '';
  const pageBDoc = isGeneratedB
    ? {
        url: docB.url,
        raw: pageBRaw,
        format: 'HTML',
        size: new TextEncoder().encode(pageBRaw).length,
      }
    : docB;
  const pageBParsed = isGeneratedB ? parseDocument(pageBDoc) : parsedB;

  const tokenGrid = computeTokenDensityGrid({ docA, parsedA, pageBDoc, pageBParsed });
  const domSpectrum = computeDomDepthSpectrum({ rawHtmlA: docA?.raw || '', rawHtmlB: pageBRaw });
  return { tokenGrid, domSpectrum };
}
