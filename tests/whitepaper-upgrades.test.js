import test from 'node:test';
import assert from 'node:assert/strict';
import './dom.js';
import { parseDocument } from '../js/engine/parser.js?v=lens6';
import { optimizeForWebforAI } from '../js/engine/optimizer.js?v=lens6';
import { auditReadability, extractMachineFacts } from '../js/engine/auditor.js?v=lens6';
import { computeScorecard } from '../js/engine/scorecard.js?v=lens6';
import { askHundred } from '../js/engine/hundred.js?v=lens6';
import { buildDataset, buildPage } from '../js/engine/page.js?v=lens6';
import {
  applyReviewToDocB,
  buildNotConfirmedList,
  buildStandard30Diagnostics,
  detectDynamicWidgets,
  evaluateFiveGates,
  extractStructuredRules,
  formatDiagnosticCsv,
  stableFactId,
} from '../js/engine/whitepaper.js?v=lens6';
import { buildTopicPackage, crc32, createZip } from '../js/engine/zip.js?v=lens6';
import { diffFactRecords } from '../js/engine/notebook.js?v=lens6';
import { formatMultiBranchCsv, parseBranchUrls, runMultiBranchAudit } from '../js/engine/batch.js?v=lens6';
import { buildFootnoteWikiDoc, investigateByName, readDiscoveryFindings } from '../js/engine/research.js?v=lens6';
import { createResearchApi } from '../lib/research-api.js';
import { createQuota } from '../lib/quota.js';

const SAMPLE_HOTEL_HTML = `<!doctype html>
<html lang="ko">
<head>
  <title>그랜드 해변 호텔</title>
  <meta name="description" content="부산 해운대 오션뷰 호텔 안내">
  <link rel="canonical" href="https://beachhotel.example.com/">
</head>
<body>
  <main>
    <h1>그랜드 해변 호텔</h1>
    <p>주소 · 부산광역시 해운대구 해변로 100</p>
    <p>대표전화 · 051-777-8888</p>
    <p>체크인 · 15:00 / 체크아웃 · 11:00</p>
    <p>조식 뷔페 · 매일 07:00-10:00 (입장 마감 09:30) 성인 55,000원</p>
    <p>디럭스 룸 · 35㎡, 킹 베드, 1박 280,000원</p>
    <p>스위트 룸 · 68㎡, 킹 베드, 1박 520,000원</p>
    <p>연회장 · 최대 180명 수용, 극장식 180석</p>
    <p>사우나 이용 규정 · 만 13세 이상 입장 가능</p>
    <p>취소 규정 · 체크인 3일 전까지 무료 취소, 당일 취소 시 100% 위약금</p>
    <p>온라인 예약 · 공식 홈페이지 및 전화(051-777-8888) 예약</p>
  </main>
  <script src="https://cdn.channel.io/plugin/ch-plugin-web.js"></script>
</body>
</html>`;

function buildSamplePipeline(raw = SAMPLE_HOTEL_HTML, extraDoc = {}) {
  const docA = {
    url: 'https://beachhotel.example.com/',
    raw,
    format: 'HTML',
    size: new TextEncoder().encode(raw).length,
    checkedAt: '2026-12-28',
    ...extraDoc,
  };
  const parsedA = parseDocument(docA);
  const factsA = extractMachineFacts(parsedA);
  const { docB, parsedB, profile } = optimizeForWebforAI(docA, parsedA);
  const factsB = extractMachineFacts(parsedB);
  const audit = auditReadability({ docA, parsedA, factsA, docB, parsedB, factsB, profile });
  const hundred = askHundred({ parsedA, parsedB, docB, profile });
  docB.notConfirmed = buildNotConfirmedList(hundred);
  const scorecard = computeScorecard({ docA, parsedA, factsA, docB, parsedB, factsB, profile, audit });
  const gates = evaluateFiveGates({ docA, parsedA, factsA, docB, parsedB, scorecard, hundred, profile });
  return { docA, parsedA, factsA, docB, parsedB, profile, audit, hundred, scorecard, gates };
}

test('Phase 1: atomic facts, stable Fact IDs, and not-confirmed list render cleanly without breaking single-script invariant', () => {
  const { docB } = buildSamplePipeline();
  assert.ok(docB.notConfirmed.length >= 5, 'missing 100-Q items populate notConfirmed');
  // A question the reader could not settle is not a fact about the business. Nothing says so until a person does.
  const untouched = buildPage(docB);
  assert.doesNotMatch(untouched, /id="not-confirmed"|미기재|공식 자료에 없/);
  assert.equal(buildDataset(docB).notConfirmed.length, 0);
  docB.notConfirmed[0].included = true;
  const html = buildPage(docB);
  assert.equal(html.match(/<script/g).length, 1, 'only one JSON-LD script block exists');
  assert.match(html, /data-fact-id="wf_/);
  assert.match(html, /class="fact-atomic"/);
  assert.match(html, /id="not-confirmed"/);
  assert.match(html, /담당자가 공식 자료에 없다고 확인한 항목/);

  const ds = buildDataset(docB);
  assert.ok(ds.facts.every((f) => /^wf_/.test(f.factId)));
  assert.equal(ds.notConfirmed.length, 1);
  assert.equal(
    stableFactId('그랜드 해변 호텔', '체크인', '15:00', 'official'),
    stableFactId('그랜드 해변 호텔', '체크인', '15:00', 'official'),
  );
});

test('Phase 1: 5-gate diagnostic detects dynamic widgets, blocked search bots, and booking readiness', () => {
  const widgets = detectDynamicWidgets(SAMPLE_HOTEL_HTML);
  assert.deepEqual(widgets, ['채널톡 위젯']);

  const { gates } = buildSamplePipeline(SAMPLE_HOTEL_HTML, {
    crawler: {
      hasRobots: true,
      hasSitemap: false,
      hasLlms: false,
      bots: [
        { name: 'OAI-SearchBot', label: 'ChatGPT 검색', role: 'search', allowed: false },
        { name: 'PerplexityBot', label: 'Perplexity 검색', role: 'search', allowed: true },
        { name: 'Yeti', label: '네이버 검색·AI탭', role: 'search', allowed: true },
        { name: 'GPTBot', label: 'ChatGPT 학습', role: 'training', allowed: false },
      ],
      blockedBots: ['OAI-SearchBot', 'GPTBot'],
      allowedBots: ['PerplexityBot', 'Yeti'],
    },
  });
  assert.equal(gates.length, 5);
  assert.equal(gates[0].status, 'fail', 'blocked search bot fails gate 1 (발견)');
  assert.equal(gates[1].status, 'warn', 'ChannelTalk JS widget triggers gate 2 (읽기) warning');
  assert.equal(gates[4].status, 'pass', 'booking + price + cancel + contact passes gate 5 (일하기)');
});

test('Phase 2: structured rules extractor parses hours/cutoffs, prices, age limits, cancel fees, and capacity', () => {
  const { docB } = buildSamplePipeline();
  const rules = extractStructuredRules(docB);
  assert.ok(rules.some((r) => r.type === 'hours_cutoff' && r.lastEntry === '09:30'));
  assert.ok(rules.some((r) => r.type === 'price' && r.amountKrw === 55000));
  assert.ok(rules.some((r) => r.type === 'age_limit' && r.age === 13 && r.unit === '세'));
  assert.ok(rules.some((r) => r.type === 'cancel_fee' && /100%/.test(r.penalty)));
  assert.ok(rules.some((r) => r.type === 'capacity' && r.count === 180));
  assert.ok(rules.every((r) => r.ruleId && r.factId));
});

test('Phase 2: pure-JS ZIP packager produces valid PKZIP archive with topic-grouped subpages, sitemap, rules, and not-confirmed', () => {
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926, 'IEEE CRC-32 test vector');
  const { docB } = buildSamplePipeline();
  const pkg = buildTopicPackage(docB);
  const names = pkg.files.map((f) => f.name);
  assert.ok(names.includes('index.html'));
  assert.ok(names.includes('hours-rules.html'));
  assert.ok(names.includes('pricing-booking.html'));
  assert.ok(names.includes('location-access.html'));
  assert.doesNotMatch(pkg.files.map((f) => f.content).join('\n'), /미기재|공식 자료에 없|faq-gaps/);
  docB.notConfirmed[0].included = true;
  const checked = buildTopicPackage(docB);
  assert.match(checked.files.find((f) => f.name === 'faq.html').content, /공식 자료에 없는 항목 \(1건\)/);
  assert.ok(names.includes('sitemap.xml'));
  assert.ok(names.includes('robots.recommended.txt'));
  assert.ok(names.includes('dataset.json'));
  assert.ok(names.includes('rules.json'));
  assert.ok(names.includes('schema.jsonld'));
  assert.ok(names.includes('llms.txt'));

  const pricingHtml = pkg.files.find((f) => f.name === 'pricing-booking.html').content;
  assert.match(pricingHtml, /<table>/, 'comparable pricing/room items render in a comparison table');

  // Verify PKZIP magic headers (Local header, Central Directory, EOCD)
  const dv = new DataView(pkg.zipBytes.buffer, pkg.zipBytes.byteOffset, pkg.zipBytes.byteLength);
  assert.equal(dv.getUint32(0, true), 0x04034b50);
  assert.equal(dv.getUint32(pkg.zipBytes.length - 22, true), 0x06054b50);
  assert.equal(dv.getUint16(pkg.zipBytes.length - 12, true), pkg.files.length);

  // Empty ZIP sanity
  const emptyZip = createZip([]);
  assert.equal(emptyZip.length, 22);
});

test('Phase 2: human review workbench resolves conflicts, promotes gap answers, adds manual facts, and Fact-ID diff catches edits', () => {
  const { docB } = buildSamplePipeline();
  docB.internalConflicts = [
    {
      subject: '해운대역 도보 시간',
      kind: 'transit',
      note: '페이지 간 상이',
      summary: '5분 vs 10분',
      values: [
        { label: '메인', value: '5분', url: 'https://beachhotel.example.com/' },
        { label: '오시는길', value: '10분', url: 'https://beachhotel.example.com/location' },
      ],
    },
  ];
  const prevDs = buildDataset(docB);
  const firstGap = docB.notConfirmed[0];
  const secondGap = docB.notConfirmed[1];
  const reviewed = applyReviewToDocB(docB, {
    reviewer: '김민호 부장',
    reviewedAt: '2026-12-28',
    resolvedConflicts: { '해운대역 도보 시간': '5분 (메인 기준)' },
    notConfirmed: [
      { ...firstGap, answer: '사전 예약 시 무료 제공' },
      { ...secondGap, included: true },
    ],
    addedFacts: [{ label: '예약 링크', text: 'https://beachhotel.example.com/reserve' }],
  });
  assert.equal(reviewed.internalConflicts.length, 0);
  assert.equal(reviewed.notConfirmed.length, 1);
  assert.equal(reviewed.review.reviewer, '김민호 부장');
  assert.equal(reviewed.review.resolvedCount, 1);
  assert.equal(reviewed.review.promotedCount, 1);
  assert.equal(reviewed.review.addedCount, 1);

  const html = buildPage(reviewed);
  assert.match(html, /담당자 승인 \(김민호 부장 · 2026-12-28\)/);
  assert.match(html, /담당자 확정/);

  const nextDs = buildDataset(reviewed);
  const diff = diffFactRecords(prevDs, nextDs);
  assert.ok(diff.added.length >= 3);

  // Verify value-change detection on same label
  const changedDiff = diffFactRecords(
    { facts: [{ factId: 'wf_1', label: '조식 요금', text: '55,000원' }] },
    { facts: [{ factId: 'wf_2', label: '조식 요금', text: '60,000원' }] },
  );
  assert.equal(changedDiff.changed.length, 1);
  assert.equal(changedDiff.changed[0].before, '55,000원');
  assert.equal(changedDiff.changed[0].after, '60,000원');
});

test('Phase 2: 30-question pilot diagnostic sheet exports 30 rows with 5 refusal probes and valid CSV', () => {
  const { docA, docB, profile, hundred, gates } = buildSamplePipeline();
  const sheet = buildStandard30Diagnostics({ docA, docB, profile, hundred, gates });
  assert.equal(sheet.schema, 'webforai-pilot-30q/v1');
  assert.equal(sheet.rows.length, 30);
  assert.equal(sheet.rows.filter((r) => r.kind === '답 없음(보류 기대)').length, 5);
  const csv = formatDiagnosticCsv(sheet);
  assert.ok(csv.startsWith('\ufeff"번호"'));
  assert.equal(csv.split('\r\n').length, 31);
});

test('Phase 3: multi-branch bulk audit compares branches, flags governance gaps, and exports CSV', async () => {
  const urls = parseBranchUrls('https://a.example.com\nhttps://b.example.com, https://a.example.com', 10);
  assert.deepEqual(urls, ['https://a.example.com/', 'https://b.example.com/']);

  const { docA: branch1 } = buildSamplePipeline(SAMPLE_HOTEL_HTML);
  const branch2Raw = '<html><head><title>지점 2</title></head><body><div id="root"></div></body></html>';
  const branch2 = {
    url: 'https://branch2.example.com/',
    raw: branch2Raw,
    format: 'HTML',
    size: branch2Raw.length,
    renderedFallback: true,
    crawler: {
      hasRobots: true,
      hasSitemap: false,
      hasLlms: false,
      bots: [{ name: 'OAI-SearchBot', label: 'ChatGPT 검색', role: 'search', allowed: false }],
      blockedBots: ['OAI-SearchBot'],
      allowedBots: [],
    },
  };
  const report = await runMultiBranchAudit([
    { url: branch1.url, label: '해운대 본점', docA: branch1 },
    { url: branch2.url, label: '서면 지점', docA: branch2 },
  ]);
  assert.equal(report.summary.total, 2);
  assert.equal(report.summary.succeeded, 2);
  assert.equal(report.summary.botBlockedCount, 1);
  assert.ok(report.summary.governanceFindings.some((f) => /AI 검색 봇 차단/.test(f)));
  const csv = formatMultiBranchCsv(report);
  assert.match(csv, /해운대 본점/);
  assert.match(csv, /서면 지점/);
});

test('Phase 3: store-name footnote discovery extracts official URL + cited facts with Claude Haiku 5.5 and works through research API', async () => {
  const blocks = [
    { type: 'text', text: 'OFFICIAL_URL: https://boksung.example.kr/\nQ: 짬뽕 가격은 얼마인가요?\n' },
    {
      type: 'text',
      text: '- 복성루 · 대표 메뉴 · 물짜장 10,000원, 짬뽕 10,000원 (화요일 휴무)\n',
      citations: [{ type: 'web_search_result_location', url: 'https://tour.gunsan.example.kr/food', title: '군산 관광' }],
    },
  ];
  const parsed = readDiscoveryFindings(blocks);
  assert.equal(parsed.officialUrl, 'https://boksung.example.kr/');
  assert.deepEqual(parsed.questions, ['짬뽕 가격은 얼마인가요?']);
  assert.equal(parsed.facts.length, 1);

  const synthetic = buildFootnoteWikiDoc({
    name: '복성루',
    region: '전북 군산',
    officialUrl: parsed.officialUrl,
    facts: parsed.facts,
    questions: parsed.questions,
    checkedAt: '2026-12-28',
  });
  assert.equal(synthetic.footnoteMode, true);
  assert.match(synthetic.raw, /복성루/);

  const sentBodies = [];
  const res = await investigateByName({
    name: '복성루',
    region: '전북 군산',
    async send(body) {
      sentBodies.push(body);
      return { stop_reason: 'end_turn', content: blocks, usage: { input_tokens: 100, output_tokens: 80 } };
    },
  });
  assert.equal(sentBodies[0].model, 'claude-haiku-5-5');
  assert.equal(res.officialUrl, 'https://boksung.example.kr/');
  assert.equal(res.facts.length, 1);

  // Verify research API server endpoint supports mode: 'discover' safely
  const handler = createResearchApi({
    connect: () => async (body) => {
      assert.equal(body.model, 'claude-haiku-5-5');
      return { stop_reason: 'end_turn', content: blocks, usage: { input_tokens: 50, output_tokens: 40 } };
    },
    quota: createQuota({ perVisitor: 5, perDay: 20, together: 2 }),
  });
  let statusCode = 0;
  let jsonBody = null;
  const mockRes = {
    setHeader() {},
    status(c) {
      statusCode = c;
      return this;
    },
    json(b) {
      jsonBody = b;
      return this;
    },
    end() {
      return this;
    },
  };
  await handler(
    {
      method: 'POST',
      headers: {
        host: 'lenswalk-pro.vercel.app',
        origin: 'https://lenswalk-pro.vercel.app',
        'content-type': 'application/json',
      },
      body: { mode: 'discover', name: '복성루', region: '전북 군산' },
    },
    mockRes,
  );
  assert.equal(statusCode, 200);
  assert.equal(jsonBody.officialUrl, 'https://boksung.example.kr/');
  assert.equal(jsonBody.facts.length, 1);
});
