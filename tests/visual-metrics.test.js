import test from 'node:test';
import assert from 'node:assert/strict';
import './dom.js';
import { parseDocument } from '../js/engine/parser.js?v=lens6';
import { optimizeForWebforAI } from '../js/engine/optimizer.js?v=lens6';
import { computeVisualAnatomy, computeDomDepthSpectrum, computeTokenDensityGrid } from '../js/engine/visual-metrics.js?v=lens6';
import { createVirtualHotelDoc, VIRTUAL_HOTEL_URL } from '../js/data/virtual-demo.js?v=lens6';
import { PALACE_HTML } from '../js/data/palace-page.js?v=lens6';
import { askHundred } from '../js/engine/hundred.js?v=lens6';
import { buildNotConfirmedList, evaluateFiveGates } from '../js/engine/whitepaper.js?v=lens6';
import { auditReadability, extractMachineFacts } from '../js/engine/auditor.js?v=lens6';
import { computeScorecard } from '../js/engine/scorecard.js?v=lens6';

test('virtual hotel demo showcases conflicts, dynamic widget, 100-Q, and zero real-brand risk', () => {
  const docA = createVirtualHotelDoc();
  assert.equal(docA.url, VIRTUAL_HOTEL_URL);
  assert.equal(docA.virtualDemo, true);
  assert.match(docA.raw, /가상의 호텔/);

  const parsedA = parseDocument(docA);
  const factsA = extractMachineFacts(parsedA);
  const { docB, parsedB, profile } = optimizeForWebforAI(docA, parsedA);
  const factsB = extractMachineFacts(parsedB);
  const audit = auditReadability({ docA, parsedA, factsA, docB, parsedB, factsB, profile });
  const hundred = askHundred({ parsedA, parsedB, docB, profile });
  docB.notConfirmed = buildNotConfirmedList(hundred);
  const scorecard = computeScorecard({ docA, parsedA, factsA, docB, parsedB, factsB, profile, audit });
  const gates = evaluateFiveGates({ docA, parsedA, factsA, docB, parsedB, scorecard, hundred, profile });

  assert.ok(docB.internalConflicts.length >= 1, 'finds the two walking times that differ between its pages');
  assert.equal(gates[1].status, 'warn', 'detects ChannelTalk dynamic widget in gate 2 (읽기)');
  assert.equal(gates[3].status, 'fail', 'flags internal numeric conflict in gate 4 (답하기)');
  assert.equal(gates[4].status, 'pass', 'booking/price/cancel/contact all present in gate 5 (일하기)');
  assert.ok(hundred.b >= hundred.a && hundred.b >= 30);
});

test('visual anatomy computes symmetric HTML-vs-HTML token density grid and DOM depth spectrum', () => {
  const docA = createVirtualHotelDoc();
  const parsedA = parseDocument(docA);
  const { docB, parsedB } = optimizeForWebforAI(docA, parsedA);
  const anatomy = computeVisualAnatomy({ docA, parsedA, docB, parsedB });

  // Token density grid checks (strictly symmetric saved-HTML measurement)
  assert.equal(anatomy.tokenGrid.a.cells.length, 240);
  assert.equal(anatomy.tokenGrid.b.cells.length, 240);
  assert.ok(anatomy.tokenGrid.a.totalTokens > 0);
  assert.ok(anatomy.tokenGrid.b.totalTokens > 0);
  assert.ok(anatomy.tokenGrid.a.signalPct >= 0 && anatomy.tokenGrid.a.signalPct <= 100);
  assert.ok(anatomy.tokenGrid.b.signalPct >= 0 && anatomy.tokenGrid.b.signalPct <= 100);
  assert.equal(
    anatomy.tokenGrid.a.factCells + anatomy.tokenGrid.a.textCells + anatomy.tokenGrid.a.noiseCells,
    240,
  );

  // On a real production hotel webpage (PALACE_HTML), saved wiki HTML signalPct strictly beats original HTML
  const palaceDoc = { url: 'https://jpg.josunhotel.com/main.do', raw: PALACE_HTML, format: 'HTML', size: PALACE_HTML.length };
  const pParsedA = parseDocument(palaceDoc);
  const { docB: pDocB, parsedB: pParsedB } = optimizeForWebforAI(palaceDoc, pParsedA);
  const pAnatomy = computeVisualAnatomy({ docA: palaceDoc, parsedA: pParsedA, docB: pDocB, parsedB: pParsedB });
  assert.ok(
    pAnatomy.tokenGrid.b.signalPct > pAnatomy.tokenGrid.a.signalPct,
    `expected real-site wiki HTML signalPct (${pAnatomy.tokenGrid.b.signalPct}%) > original (${pAnatomy.tokenGrid.a.signalPct}%)`,
  );

  // DOM depth spectrum checks (deeply nested virtual hotel vs flatter wiki HTML)
  assert.ok(anatomy.domSpectrum.a.bars.length > 0 && anatomy.domSpectrum.a.bars.length <= 48);
  assert.ok(anatomy.domSpectrum.b.bars.length > 0 && anatomy.domSpectrum.b.bars.length <= 48);
  assert.ok(
    anatomy.domSpectrum.a.maxDepth > anatomy.domSpectrum.b.maxDepth,
    `expected original maxDepth (${anatomy.domSpectrum.a.maxDepth}) > wiki maxDepth (${anatomy.domSpectrum.b.maxDepth})`,
  );
  assert.ok(
    anatomy.domSpectrum.a.avgCoreDepth > anatomy.domSpectrum.b.avgCoreDepth,
    `expected original avgCoreDepth (${anatomy.domSpectrum.a.avgCoreDepth}) > wiki avgCoreDepth (${anatomy.domSpectrum.b.avgCoreDepth})`,
  );

  // Direct Markdown supplied comparison fallback works cleanly too
  const mdSpec = computeDomDepthSpectrum({ rawHtmlA: docA.raw, rawHtmlB: '# 호텔\n- 체크인 · 15:00\n- 조식 · 24,000원' });
  assert.equal(mdSpec.b.unitLabel, '개 줄');
  assert.ok(mdSpec.b.avgDepth <= 2);

  // Empty edge case stays safe
  const emptyGrid = computeTokenDensityGrid({
    docA: { raw: '' },
    parsedA: { telemetry: { htmlSignalPct: 0 } },
    pageBDoc: { raw: '' },
    pageBParsed: { telemetry: { htmlSignalPct: 0 } },
    cellCount: 40,
  });
  assert.equal(emptyGrid.a.cells.length, 40);
});
