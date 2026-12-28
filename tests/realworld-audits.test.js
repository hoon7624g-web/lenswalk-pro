import test from 'node:test';
import assert from 'node:assert/strict';
import './dom.js';
import { parseDocument } from '../js/engine/parser.js?v=lens6';
import { optimizeForWebforAI } from '../js/engine/optimizer.js?v=lens6';
import { auditReadability, extractMachineFacts } from '../js/engine/auditor.js?v=lens6';
import { computeScorecard } from '../js/engine/scorecard.js?v=lens6';
import { askHundred } from '../js/engine/hundred.js?v=lens6';
import { runAgentSide } from '../js/engine/agent.js?v=lens6';
import { buildDataset, buildPage } from '../js/engine/page.js?v=lens6';
import { buildTopicPackage } from '../js/engine/zip.js?v=lens6';
import { createVirtualHotelDoc } from '../js/data/virtual-demo.js?v=lens6';
import {
  AI_CHANNEL_MAP,
  CLIENT_SIX_CHECKS,
  PILOT_FOUR_STEPS,
  WHITEPAPER_FINDINGS,
  applyReviewToDocB,
  auditCompressionPreservation,
  auditFreshnessAndNaming,
  buildNotConfirmedList,
  buildStandard30Diagnostics,
  detectMultilingualRisk,
  detectPdfTraps,
  detectPolicyBoilerplatePollution,
  detectSimilarItemCollisions,
  evaluateFiveGates,
  extractStructuredRules,
  generateCompoundQuestions,
  runRealWorldAudits,
} from '../js/engine/whitepaper.js?v=lens6';

const REALWORLD_HOTEL_HTML = `<!doctype html>
<html lang="ko">
<head>
  <title>더그랜드 솔빛 서울</title>
  <link rel="alternate" hreflang="en" href="https://grandsolbit.example.com/en/">
  <link rel="canonical" href="https://grandsolbit.example.com/">
</head>
<body>
  <nav>
    <a href="/ko/">KR</a>
    <a href="/en/">EN</a>
    <a href="/jp/">JP</a>
  </nav>
  <main>
    <h1>더그랜드 솔빛 서울</h1>
    <p>주소 · 서울특별시 중구 을지로 30</p>
    <p>직통 전화 · 02-317-7061</p>
    <p>조식 운영 · 매일 07:00-10:00 (입장 마감 09:30) 성인 65,000원, 어린이 32,000원</p>
    <p>취소 규정 · 체크인 3일 전까지 무료 취소, 당일 취소 시 100% 위약금</p>
    <p>주차 안내 · 투숙객 객실당 1대 무료 주차, 추가 차량 1박 15,000원</p>
    <p>반려동물 규정 · 반려동물 동반 불가</p>
    <p>가을 상견례 특가 프로모션 · 2026년 11월 30일까지 월~수요일 한정 운영</p>
    <p>2023년 기준 코스 요금 안내 · 1인 180,000원</p>
    <p>마스터스 · 42㎡, 킹 베드, 기준 2인, 1박 420,000원</p>
    <p>그랜드 마스터스 · 55㎡, 킹 베드, 기준 2인, 1박 540,000원</p>
    <p>마스터스 주니어 스위트 · 72㎡, 킹 베드, 기준 3인, 1박 780,000원</p>
    <p><a href="/files/dining-menu-40p.pdf">상견례 다이닝 코스 메뉴판 (PDF)</a></p>
    <p><a href="/files/wedding-brochure.pdf">연회 브로슈어 다운로드</a></p>
    <p><a href="/files/company-logo.pdf">브랜드 로고 파일</a></p>
    <section>
      <h2>개인정보처리방침</h2>
      <p>제1조(개인정보의 처리 목적) 개인정보처리방침에 따라 개인정보 수집 및 보유 및 이용 기간을 고지합니다.</p>
      <p>제2조(정보주체의 권리) 정보주체는 개인정보 보호 책임자에게 열람 및 정정을 요청할 수 있습니다.</p>
      <p>제3조(이용약관 및 쿠키 정책) 이용약관 및 이메일 무단 수집 거부, 저작권 정책을 따릅니다.</p>
      <p>제4조(개인정보 보유 및 이용 기간) 법령에 따른 개인정보 수집 보유 기간은 3년입니다.</p>
      <p>제5조(개인정보 처리 위탁) 개인정보처리방침 변경 시 홈페이지에 공지합니다.</p>
      <p>제6조(개인정보 파기) 개인정보 수집 목적 달성 후 지체 없이 파기합니다.</p>
    </section>
  </main>
</body>
</html>`;

test('#1 PDF Trap detector distinguishes operational menu/brochure PDFs from non-operational PDFs', () => {
  const traps = detectPdfTraps(REALWORLD_HOTEL_HTML, 'https://grandsolbit.example.com/');
  assert.equal(traps.total, 3);
  assert.equal(traps.critical.length, 2);
  assert.ok(traps.critical.some((p) => p.url.endsWith('/files/dining-menu-40p.pdf')));
  assert.ok(traps.critical.some((p) => p.url.endsWith('/files/wedding-brochure.pdf')));
  assert.ok(!traps.critical.some((p) => p.url.endsWith('/files/company-logo.pdf')));
});

test('#2 Similar product/room name collisions generate a comparison table in wiki HTML while keeping single-script invariant', () => {
  const docA = { url: 'https://grandsolbit.example.com/', raw: REALWORLD_HOTEL_HTML, format: 'HTML', size: REALWORLD_HOTEL_HTML.length };
  const parsedA = parseDocument(docA);
  const { docB, profile } = optimizeForWebforAI(docA, parsedA);
  const res = detectSimilarItemCollisions(docB);
  assert.ok(res.collisions.length >= 1, 'detects 마스터스 look-alike room collision group');
  assert.ok(res.collisions[0].items.length >= 3);
  assert.ok(res.comparisonRows.length >= 3);

  docB.similarCollisions = res;
  const html = buildPage(docB);
  assert.equal(html.match(/<script/g).length, 1, 'single JSON-LD script tag invariant preserved');
  assert.match(html, /id="comparison-matrix"/);
  assert.match(html, /class="cmp-table"/);
  assert.match(html, /마스터스 주니어 스위트/);

  const ds = buildDataset(docB);
  assert.ok(ds.similarCollisions.comparisonRows.length >= 3);
});

test('#3 Freshness audit flags missing dates, expired promos, stale years, and applyReviewToDocB connects former brand names', () => {
  const docA = { url: 'https://grandsolbit.example.com/', raw: REALWORLD_HOTEL_HTML, format: 'HTML', size: REALWORLD_HOTEL_HTML.length };
  const parsedA = parseDocument(docA);
  const { docB } = optimizeForWebforAI(docA, parsedA);
  const fresh = auditFreshnessAndNaming(docA, parsedA, docB, '2026-12-29');
  assert.equal(fresh.hasVisibleDate, false);
  assert.equal(fresh.riskLevel, 'fail');
  assert.ok(fresh.expiredPromoLines.length >= 1, 'detects expired Nov 30 promo');
  assert.equal(fresh.expiredPromoLines[0].endedAt, '2026-11-30');
  assert.ok(fresh.staleYearMentions.some((s) => s.year === 2023));

  const freshWithMeta = auditFreshnessAndNaming(
    { raw: '<html><head><meta property="article:modified_time" content="2026-12-28"></head><body><p>기준일 2026-12-28 · 성인 50,000원</p></body></html>' },
    { rows: [{ text: '기준일 2026-12-28 · 성인 50,000원', nav: false, footer: false }] },
    { entries: [] },
    '2026-12-29',
  );
  assert.equal(freshWithMeta.hasVisibleDate, true);
  assert.equal(freshWithMeta.visibleDate, '2026-12-28');
  assert.equal(freshWithMeta.riskLevel, 'pass');

  const reviewed = applyReviewToDocB(docB, {
    reviewer: '김민호 부장',
    reviewedAt: '2026-12-29',
    effectiveDate: '2026-12-29',
    formerNames: ['롯데호텔 서울', '구 솔빛호텔'],
  });
  assert.deepEqual(reviewed.review.formerNames, ['롯데호텔 서울', '구 솔빛호텔']);
  assert.ok(reviewed.profile.aliases.includes('롯데호텔 서울'));
  const html = buildPage(reviewed);
  assert.match(html, /개명 전 옛 이름/);
  assert.match(html, /롯데호텔 서울/);
  assert.match(JSON.stringify(reviewed.jsonLd), /"alternateName":\[[^\]]*롯데호텔 서울/);
});

test('#4 Multilingual risk detector catches hreflang and language switcher links', () => {
  const docA = { url: 'https://grandsolbit.example.com/', raw: REALWORLD_HOTEL_HTML, format: 'HTML', size: REALWORLD_HOTEL_HTML.length };
  const parsedA = parseDocument(docA);
  const ml = detectMultilingualRisk(docA, parsedA);
  assert.equal(ml.hasMultilingual, true);
  assert.ok(ml.languages.includes('en'));
  assert.ok(ml.languages.includes('ja'));
});

test('#5 Compound questions, 30-Q diagnostic sheet, and short per-question Q&A pages in ZIP package', () => {
  const docA = createVirtualHotelDoc();
  const parsedA = parseDocument(docA);
  const factsA = extractMachineFacts(parsedA);
  const { docB, parsedB, profile } = optimizeForWebforAI(docA, parsedA);
  const factsB = extractMachineFacts(parsedB);
  const hundred = askHundred({ parsedA, parsedB, docB, profile });
  docB.notConfirmed = buildNotConfirmedList(hundred);
  const audits = runRealWorldAudits({ docA, parsedA, docB, profile, referenceDate: '2026-12-29' });
  docB.realWorldAudits = audits;
  docB.similarCollisions = audits.similarCollisions;
  docB.compoundQuestions = audits.compoundQuestions;

  assert.ok(audits.compoundQuestions.length >= 2, 'synthesizes multi-condition compound questions');
  assert.ok(audits.compoundQuestions.every((c) => c.conditions.length >= 2));

  const audit = auditReadability({ docA, parsedA, factsA, docB, parsedB, factsB, profile });
  const scorecard = computeScorecard({ docA, parsedA, factsA, docB, parsedB, factsB, profile, audit });
  const gates = evaluateFiveGates({ docA, parsedA, factsA, docB, parsedB, scorecard, hundred, profile });
  const sheet = buildStandard30Diagnostics({ docA, docB, profile, hundred, gates });
  assert.equal(sheet.rows.length, 30);
  assert.equal(sheet.rows.filter((r) => r.kind === '답 없음(보류 기대)').length, 5);
  assert.ok(sheet.rows.some((r) => r.kind === '복합 질문(2조건+)'));

  const pkg = buildTopicPackage(docB);
  const names = pkg.files.map((f) => f.name);
  assert.ok(names.includes('qa/q-01.html'), 'generates lightweight individual Q&A page');
  const sitemap = pkg.files.find((f) => f.name === 'sitemap.xml').content;
  assert.match(sitemap, /qa\/q-01\.html/);
  const pricingHtml = pkg.files.find((f) => f.name === 'pricing-booking.html').content;
  assert.match(pricingHtml, /비슷한 상품·객실 비교표/);
});

test('ai4all cross-domain upgrades: legal boilerplate isolation, source preservation, Lead-120, scoped rules, and compound coverage in agent.js', () => {
  const docA = { url: 'https://grandsolbit.example.com/', raw: REALWORLD_HOTEL_HTML, format: 'HTML', size: REALWORLD_HOTEL_HTML.length };
  const parsedA = parseDocument(docA);
  const { docB, parsedB, profile } = optimizeForWebforAI(docA, parsedA);

  // 1) Legal/privacy boilerplate detection & ZIP separation
  const policy = detectPolicyBoilerplatePollution(parsedA, docB);
  assert.equal(policy.polluted, true);
  assert.ok(policy.policyRows >= 6);
  const pkg = buildTopicPackage(docB);
  assert.ok(pkg.files.some((f) => f.name === 'policy-legal.html'), 'isolates legal/privacy text into dedicated subpage');

  // 2) Core expression preservation & Lead-120 audit
  const pres = auditCompressionPreservation(parsedA, docB);
  assert.ok(pres.totalAnchors >= 5);
  assert.ok(pres.preservationPct >= 75, `expected high core expression preservation, got ${pres.preservationPct}%`);
  assert.ok(pres.lead120PctB >= 50);

  // 3) Scoped numeric rules + start/end/derived separation
  const rules = extractStructuredRules(docB);
  const hoursRule = rules.find((r) => r.type === 'hours_cutoff' && r.opens === '07:00');
  assert.ok(hoursRule);
  assert.equal(hoursRule.startTime, '07:00');
  assert.equal(hoursRule.endTime, '10:00');
  assert.equal(hoursRule.derived.durationMinutes, 180);
  assert.equal(hoursRule.valueOrigin, 'source_raw');
  assert.ok(hoursRule.targetScope);
  assert.ok(rules.some((r) => r.type === 'contact_entity' && /02-317-7061/.test(r.phone)));

  // 4) Symmetric compound-question multi-condition evidence coverage in agent.js
  const compoundQ = '조식 운영시간과 주차 요금, 취소 위약금을 함께 알려 주세요.';
  const resB = runAgentSide({ armIndex: 1, doc: docB, parsed: parsedB, task: compoundQ, profile });
  const joined = resB.evidence.map((e) => e.text).join('\n');
  assert.match(joined, /07:00|09:30/, 'keeps hours evidence');
  assert.match(joined, /주차|15,000/, 'covers second condition (parking)');
  assert.match(joined, /취소|위약금|100%/, 'covers third condition (cancellation)');
});

test('#6 AI channel map, 6-point checklist, 4-step pilot, and honest 12/28 + ai4all evidence constants contain zero forbidden promises', () => {
  assert.equal(AI_CHANNEL_MAP.length, 5);
  assert.equal(CLIENT_SIX_CHECKS.length, 6);
  assert.equal(PILOT_FOUR_STEPS.length, 4);
  assert.ok(WHITEPAPER_FINDINGS.some((f) => /41\.5% → 73\.5%/.test(f.metric)));
  assert.ok(WHITEPAPER_FINDINGS.some((f) => /70\.5% → 90\.5%/.test(f.metric)));
  assert.ok(WHITEPAPER_FINDINGS.some((f) => /개명 1\/8/.test(f.metric)));
  const dump = JSON.stringify({ AI_CHANNEL_MAP, CLIENT_SIX_CHECKS, PILOT_FOUR_STEPS, WHITEPAPER_FINDINGS });
  assert.doesNotMatch(dump, /100%\s*정확|프로토콜|니니|우수협력사/);
});
