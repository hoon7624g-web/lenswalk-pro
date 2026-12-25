import test from 'node:test';
import assert from 'node:assert/strict';
import './dom.js';
import { decodeText } from '../js/engine/charset.js';
import { to24h } from '../js/engine/clock.js';
import { frameSources, isFrameset, mergeFrames } from '../lib/frames.js';
import { parseDocument } from '../js/engine/parser.js?v=lens6';
import { optimizeForWebforAI } from '../js/engine/optimizer.js?v=lens6';
import { runAgentSide } from '../js/engine/agent.js?v=lens6';
import { buildDataset, buildPage } from '../js/engine/page.js?v=lens6';
import { detectInternalConflicts, mentions } from '../js/engine/external.js?v=lens6';
import { computeScorecard, gradeFor } from '../js/engine/scorecard.js?v=lens6';
import { runPreIndexBenchmark } from '../js/engine/lab.js?v=lens6';
import { discoverSubpages, pagesFromFindings, sourceList } from '../js/engine/gather.js?v=lens6';
import { readFindings, research } from '../js/engine/research.js?v=lens6';
import { describeQuestionPipeline, suggestQuestions } from '../js/engine/questions.js?v=lens6';
import { auditReadability, extractMachineFacts } from '../js/engine/auditor.js?v=lens6';
import { botsByRole, parseRobotsTxt, probeSiteCrawlers } from '../js/engine/crawler.js?v=lens6';
import { MODELS as TOKEN_MODELS } from '../js/engine/tokenizer.js?v=lens6';
import { preparedPages } from '../js/data/josun-palace.js?v=lens6';

const page = (raw, extra = {}) => ({ url: 'https://hotel.example.com/', raw, format: 'Markdown', size: raw.length, ...extra });
const HOTEL = `# 바다호텔
- 체크인 · 15:00 이후
- 수영장 · 오전 9시~오후 6시 (입장 마감 오후 5시)
- 문의 · 02-111-2222
- 주차 · 투숙객 무료
바다호텔은 해변 앞에 있습니다.`;

test('EUC-KR bytes are read even when the label is missing or wrong', () => {
  const bytes = Uint8Array.from([0xc7, 0xd1, 0xb1, 0xdb]); // 한글
  assert.equal(decodeText(bytes).text, '한글');
  assert.deepEqual(decodeText(bytes, 'text/html; charset=utf-8'), { text: '한글', charset: 'euc-kr' });
  assert.deepEqual(decodeText(new TextEncoder().encode('한글'), 'text/html; charset=euc-kr'), {
    text: '한글',
    charset: 'utf-8',
  });
  assert.equal(decodeText(new Uint8Array()).text, '');
});

test('a frameset is read with its same-site pages only', () => {
  const outer = `<html><head><title>리조트</title></head><!-- <frame src="/old.asp"> -->
    <frameset rows="0,*"><frame name="a"><frame src="/hub/hub.asp"><frame src='https://ads.example.net/x'>
    <noframes><body><p>고객센터 1544-0000</p></body></noframes></frameset></html>`;
  assert.equal(isFrameset(outer), true);
  assert.equal(isFrameset('<!-- <frameset> --><p>본문</p>'), false);
  assert.deepEqual(frameSources(outer, 'https://www.resort.example.com/'), ['https://www.resort.example.com/hub/hub.asp']);
  const html = mergeFrames(outer, ['<html><body class="x"><h1>객실 안내</h1></body></html>']);
  assert.match(html, /<title>리조트<\/title>[\s\S]*고객센터 1544-0000[\s\S]*객실 안내/);
  assert.doesNotMatch(html, /frameset/);
});

test('Korean clock notation becomes 24-hour time', () => {
  assert.equal(to24h('오전 10:00 ~ 오후 7:00 (접수 마감 오후 6시)'), '10:00-19:00 (접수 마감 18:00)');
  assert.equal(to24h('오후 1시~2시'), '13:00-14:00');
  assert.equal(to24h('24시간 응답'), '24시간 응답');
  assert.equal(to24h('10:00 - 19:00'), '10:00 - 19:00');
});

test('document B keeps a value with its conditions and a source for every line', () => {
  const doc = page(HOTEL, { checkedAt: '2026-12-22' });
  const { docB, parsedB } = optimizeForWebforAI(doc, parseDocument(doc));
  assert.match(docB.raw, /수영장 · 09:00-18:00 \(입장 마감 17:00\)/);
  assert.match(docB.raw, /출처 · https:\/\/hotel\.example\.com\/ \(확인일 2026-12-22\)/);
  assert.ok(parsedB.rows.every((r) => r.sourceIds.length));
  assert.equal(parsedB.rows.some((r) => r.text === '핵심 정보'), false);
});

test('outside facts stay below the page, keep their address and never repeat it', () => {
  const source = { url: 'https://guide.example.org/a', title: '여행 안내', checkedAt: '2026-12-22' };
  const doc = page(HOTEL, {
    external: [
      {
        ...source,
        text: '바다호텔 소개',
        passages: [
          { text: '바다호텔은 10kg 이하 반려견과 함께 묵을 수 있는 객실이 있습니다.', label: '', rank: 2 },
          { text: '주차 · 투숙객 무료', label: '', rank: 1 },
          { text: '예약 문의 02-999-8888', label: '', rank: 1 },
          { text: '메뉴 / 객실 / 예약', label: '', rank: 3 },
        ],
      },
      { ...source, url: 'https://other.example.org/', text: '산장호텔 소개', passages: [{ text: '산장호텔 조식 10,000원', rank: 1 }] },
    ],
  });
  const parsed = parseDocument(doc);
  const { docB, parsedB, profile } = optimizeForWebforAI(doc, parsed);
  const [own, outside] = docB.raw.split('## 외부 출처 정보');
  assert.match(outside, /반려견.*\(외부 출처: guide\.example\.org\)/);
  assert.match(outside, /02-999-8888 \(기존 페이지에 없는 번호\)/);
  assert.doesNotMatch(outside, /주차|산장호텔|메뉴/);
  assert.doesNotMatch(own, /반려견/);
  assert.equal(profile.directPhone, '02-111-2222');
  const task = '반려견과 함께 묵을 수 있나요?';
  const b = runAgentSide({ armIndex: 1, doc: docB, parsed: parsedB, task, profile });
  assert.equal(b.evidence[0].external.url, source.url);
  assert.equal(runAgentSide({ armIndex: 0, doc, parsed, task, profile }).evidence.length, 0);
});

test('the business name alone is not evidence', () => {
  const doc = page(HOTEL);
  const parsed = parseDocument(doc);
  const { docB, parsedB, profile } = optimizeForWebforAI(doc, parsed);
  const task = '바다호텔은 언제 설립되었나요?';
  for (const [armIndex, d, p] of [[0, doc, parsed], [1, docB, parsedB]]) {
    const r = runAgentSide({ armIndex, doc: d, parsed: p, task, profile });
    assert.deepEqual([r.method, r.evidence.length], ['근거 부족', 0]);
  }
});

test('an outside page must be about the same business', () => {
  const clinic = { name: '바른치과의원', aliases: ['Bareun Dental'], directPhone: '053-111-2222' };
  assert.equal(mentions('바른치과 후기', clinic), true);
  assert.equal(mentions('BAREUN DENTAL clinic', clinic), true);
  assert.equal(mentions('예약 053.111.2222', clinic), true);
  assert.equal(mentions('다른치과 예약 053-333-4444', clinic), false);
  assert.throws(() => sourceList('https://a.com https://b.com https://c.com https://d.com'), /3개까지/);
  assert.deepEqual(sourceList('https://a.com/\nhttps://a.com/', ''), ['https://a.com/']);
});

test('the HTML page escapes text and holds every line without scripts', () => {
  const doc = page('# 가게 <b>\n- 메모 · <script>alert(1)</script> 10:00-12:00\n- 문의 · 02-111-2222\n- 주차 · 무료 2시간');
  const { docB } = optimizeForWebforAI(doc, parseDocument(doc));
  const html = buildPage(docB);
  assert.doesNotMatch(html, /<script>|<b>/);
  assert.match(html, /&lt;script&gt;alert\(1\)/);
  assert.match(html, /02-111-2222/);
  assert.equal(html.match(/<script/g).length, 1); // JSON-LD data only
  assert.match(html, /class="wiki-hero"/);
  assert.match(html, /class="kpi-grid"/);
  assert.match(html, /class="fact-row" id="fact-1"/);
  assert.match(html, /class="notice-box"/);
  assert.match(html, /hreflang="ko"/);
  assert.match(html, /href="#fact-1" target="_self"/);
});

const cited = (text, url) => ({
  type: 'text',
  text,
  citations: [{ type: 'web_search_result_location', url, title: '안내', cited_text: text }],
});
test('web research keeps only sentences that carry a source', () => {
  const { questions, facts } = readFindings([
    { type: 'text', text: 'Q: 반려견과 함께 묵을 수 있나요?\n- 출처 없는 문장입니다.\n- 바다호텔 반려견 객실은 ' },
    cited('10kg 이하만 이용합니다.', 'https://guide.example.org/a'),
    { type: 'text', text: '\n- ' },
    cited('주소가 이상한 항목입니다.', 'javascript:alert(1)'),
  ]);
  assert.deepEqual(questions, ['반려견과 함께 묵을 수 있나요?']);
  assert.deepEqual(facts.map((f) => [f.text, f.url]), [
    ['바다호텔 반려견 객실은 10kg 이하만 이용합니다.', 'https://guide.example.org/a'],
  ]);
  assert.equal(pagesFromFindings(facts)[0].passages.length, 1);
});

test('web research leaves out notes the model wrote for itself', () => {
  const read = (...lines) =>
    readFindings(lines.map((line) => cited('- ' + line + '\n', 'https://guide.example.org/a'))).facts.map((f) => f.text);
  assert.deepEqual(read('바다호텔 조식은 07:00에 시작합니다. (Q3)', '바다호텔 주차장은 지하 2층(QR 입장)입니다. (Q1 관련 정보)'), [
    '바다호텔 조식은 07:00에 시작합니다.',
    '바다호텔 주차장은 지하 2층(QR 입장)입니다.',
  ]);
  assert.deepEqual(
    read(
      '같은 가격표에는 조식이 30,000원으로 표시되어 있습니다.',
      '기존 known의 주차 안내와 함께 봐야 합니다.',
      '제3자 안내에는 체크인이 14:00로 나옵니다.',
      '다른 사이트의 체크인 시간은 공식 안내와 차이가 있습니다.',
      '예약 전에 공식 번호를 확인하세요.',
    ),
    [],
  );
  const plain = [
    '바다호텔은 2026년 공식 5성 등급을 받았습니다.',
    '바다호텔은 본관과 다른 건물에 수영장이 있습니다.',
    '바다호텔 체크인 시간은 예약 확인서에서 확인할 수 있습니다.',
  ];
  assert.deepEqual(read(...plain), plain);
});

test('web research resumes a paused turn and reports failures', async (t) => {
  const calls = [];
  const replies = [
    { stop_reason: 'pause_turn', content: [{ type: 'server_tool_use', id: 'a', name: 'web_search', input: {} }] },
    { stop_reason: 'end_turn', content: [cited('- 바다호텔 조식은 07:00에 시작합니다.', 'https://guide.example.org/a')] },
  ];
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    calls.push({ url, init, body: JSON.parse(init.body) });
    return Response.json(replies[calls.length - 1]);
  });
  const args = { key: ' test-key ', name: '바다호텔', url: 'https://hotel.example.com/', known: '', signal: new AbortController().signal };
  const found = await research(args);
  assert.equal(found.facts.length, 1);
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[1].body.messages[1], { role: 'assistant', content: replies[0].content });
  assert.equal(calls[0].init.headers['x-api-key'], 'test-key');
  assert.doesNotMatch(calls[0].url + calls[0].init.body, /test-key/);
  assert.deepEqual(calls[0].body.tools[0].blocked_domains, ['hotel.example.com']);

  globalThis.fetch = async () => new Response('{}', { status: 400 });
  await assert.rejects(research(args), /웹 검색이 꺼져 있는지.*\(400\)/);
  globalThis.fetch = async () => Response.json({ stop_reason: 'refusal', content: [] });
  await assert.rejects(research(args), /답하지 않았습니다/);
  globalThis.fetch = async () =>
    Response.json({ stop_reason: 'end_turn', content: [{ type: 'web_search_tool_result', content: { error_code: 'unavailable' } }] });
  await assert.rejects(research(args), /unavailable/);
  await assert.rejects(research({ ...args, key: ' ' }), /API 키/);
});

test('suggested questions say where they came from', () => {
  const doc = page(HOTEL);
  const { docB } = optimizeForWebforAI(doc, parseDocument(doc));
  const list = suggestQuestions(docB, ['반려동물과 함께 묵을 수 있나요?', '']);
  assert.deepEqual(list[0], { q: '반려동물과 함께 묵을 수 있나요?', origin: 'ai' });
  assert.equal(list.filter((x) => x.q === list[0].q).length, 1);
  assert.ok(list.some((x) => x.origin === 'common') && list.some((x) => x.origin === 'page'));
});

test('a question made from document B is answered by document B', () => {
  const facts = {
    '02-111-2222': /전화/,
    '매주 월요일 휴무': /쉬는 날/,
    '서울시 중구 바다로 12': /찾아가는 길/,
    '주차장 무료 2시간': /주차/,
    '성인 12,000원': /요금/,
    '출발 3일 전 취소 시 위약금 30%': /취소/,
    '예약 접수는 매월 1일': /예약/,
    '10:00-18:00 (입장 마감 17:00)': /이용 시간/,
  };
  for (const [fact, asked] of Object.entries(facts)) {
    const doc = page('# 바다가게\n- ' + fact);
    const parsed = parseDocument(doc);
    const { docB, parsedB, profile } = optimizeForWebforAI(doc, parsed);
    const made = suggestQuestions(docB).filter((x) => x.origin === 'page');
    assert.match(made.map((x) => x.q).join(), asked, fact);
    for (const { q } of made)
      assert.ok(runAgentSide({ armIndex: 1, doc: docB, parsed: parsedB, task: q, profile }).evidence.length, q);
  }
});

test('a sister business on the page does not take over the contact details', () => {
  const doc = page(`# 바다호텔
## 산장 라운지
- 산장 라운지 문의 · 산길 3, 051-333-4444
## 안내
- 바다호텔 · 서울시 중구 바다로 12, 02-111-2222
- 수영장 · 오전 9시~오후 6시`);
  const { docB, profile } = optimizeForWebforAI(doc, parseDocument(doc));
  assert.equal(profile.directPhone, '02-111-2222');
  assert.match(docB.raw.split('## 핵심 정보\n')[1], /^- .*바다호텔 · 서울시 중구/);
});

test('pages of the same site and outside pages are kept apart in document B', () => {
  const facts = (url, title, text) => ({
    url,
    title,
    checkedAt: '2026-12-22',
    text: '바다호텔 ' + text,
    passages: [
      { text, label: '', rank: 1, type: null },
      { text: 'Q. ' + title + '은 어떤가요? A. ' + text, label: '', rank: 2, type: null, qa: { q: title + '은 어떤가요?', a: text } },
    ],
  });
  const doc = page(HOTEL, {
    external: [
      facts('https://hotel.example.com/parking', '주차장', '전기차 충전기 4대가 지하 2층에 있습니다.'),
      facts('https://bus.example.org/line', '셔틀', '공항 셔틀은 40분마다 출발합니다.'),
    ],
  });
  const { docB, profile } = optimizeForWebforAI(doc, parseDocument(doc));
  const at = (text) => docB.raw.indexOf(text);
  assert.ok(at('## 같은 사이트의 다른 페이지 정보 (hotel.example.com)') < at('## 외부 출처 정보'));
  assert.match(docB.raw, /충전기 4대.*\(출처: 주차장 \/parking\)/);
  assert.match(docB.raw, /셔틀은 40분.*\(외부 출처: bus\.example\.org\)/);
  // Only the site's own answers become its FAQ data.
  assert.ok(profile.faqs.some((f) => f.q === '주차장은 어떤가요?'));
  assert.ok(!profile.jsonLdString.includes('셔틀은 어떤가요?'));
});

test('the prepared hotel pages belong only to its own address and all have a source', () => {
  assert.equal(preparedPages('https://hotel.example.com/'), null);
  assert.equal(preparedPages('https://jpg.josunhotel.com/dining/HongYuan.do'), null);
  const pages = preparedPages('https://jpg.josunhotel.com/main.do');
  assert.ok(pages.length > 20);
  for (const p of pages) {
    assert.match(p.url, /^https?:\/\//);
    assert.match(p.checkedAt, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(p.title && p.passages.length && p.passages.every((x) => x.text.trim()));
  }
});

test('composite facility facts split into per-attribute rows while keeping source lineage', () => {
  const doc = page(`# 솔빛 호텔
- 솔빛 중식당 위치·문의 · 12층, 90석, 02-444-5555
- 솔빛 베이커리 · 위치 1층 로비 문의 02-444-5566 좌석 수 총 30석`);
  const parsed = parseDocument(doc);
  const { docB, parsedB, profile } = optimizeForWebforAI(doc, parsed);
  assert.match(docB.raw, /솔빛 중식당 위치 · 12층/);
  assert.match(docB.raw, /솔빛 중식당 좌석 수 · 90석/);
  assert.match(docB.raw, /솔빛 중식당 전화번호 · 02-444-5555/);
  assert.match(docB.raw, /솔빛 베이커리 전화번호 · 02-444-5566/);
  assert.ok(parsedB.rows.every((r) => r.sourceIds.length > 0));
  const phoneHit = runAgentSide({ armIndex: 1, doc: docB, parsed: parsedB, task: '솔빛 중식당 전화번호는?', profile });
  assert.match(phoneHit.evidence[0].text, /02-444-5555/);
  const seatHit = runAgentSide({ armIndex: 1, doc: docB, parsed: parsedB, task: '솔빛 중식당 좌석 수는?', profile });
  assert.match(seatHit.evidence[0].text, /90석/);
});

test('unseen holdout questions rank Josun Palace facts first and refuse missing topics', () => {
  const base = page('# 조선 팰리스\n- 주소 · 서울시 강남구 테헤란로 231\n- 전화 · 02-727-7200', {
    url: 'https://jpg.josunhotel.com/main.do',
    checkedAt: '2026-12-22',
    external: preparedPages('https://jpg.josunhotel.com/main.do'),
  });
  const { docB, parsedB, profile } = optimizeForWebforAI(base, parseDocument(base));
  const ask = (task) => runAgentSide({ armIndex: 1, doc: docB, parsed: parsedB, task, profile });
  const holdouts = [
    ['로얄 챔버 통합 극장식 정원은 몇 명인가요?', /162명/],
    ['비즈니스 센터 미팅룸 취소 위약금 기준은?', /18:00/],
    ['조선델리 직통 번호가 몇 번인가요?', /02-727-7650/],
    ['이타닉 가든 예약은 어디서 하나요?', /캐치테이블/],
    ['체크아웃 연장하면 오후 4시에 얼마인가요?', /200,000/],
    ['그레이트 홀 1 연회식 정원은?', /연회식 100명/],
    ['1914 라운지 좌석 수는?', /147석/],
  ];
  for (const [q, expected] of holdouts) {
    const r = ask(q);
    assert.ok(r.evidence.length > 0, q);
    assert.match(r.evidence[0].text, expected, q);
  }
  for (const missing of [
    '수영장 물 온도는 몇 도인가요?',
    '호텔 직원은 총 몇 명인가요?',
    '객실 TV 크기는 몇 인치인가요?',
    '이타닉 가든에서 혼자 식사할 수 있나요?',
  ]) {
    const r = ask(missing);
    assert.equal(r.evidence.length, 0, missing);
  }
});

test('colloquial, synonym, and purpose queries retrieve top-1 and compute age/price rules', () => {
  const base = page('# 조선 팰리스\n- 주소 · 서울시 강남구 테헤란로 231\n- 전화 · 02-727-7200', {
    url: 'https://jpg.josunhotel.com/main.do',
    checkedAt: '2026-12-22',
    external: preparedPages('https://jpg.josunhotel.com/main.do'),
  });
  const { docB, parsedB, profile } = optimizeForWebforAI(base, parseDocument(base));
  const ask = (task) => runAgentSide({ armIndex: 1, doc: docB, parsed: parsedB, task, profile });

  assert.match(ask('강아지 데리고 묵을 수 있나요?').evidence[0].text, /반려동물/);
  // The hotel says nothing about a crib. A row that only says "free" is about something else.
  for (const q of ['아기침대 공짜로 빌릴 수 있나요?', '아기 침대 빌릴 수 있어요?']) assert.equal(ask(q).evidence.length, 0, q);
  assert.match(ask('150명 세미나나 워크숍 할 수 있는 홀이 있나요?').evidence[0].text, /그레이트 홀/);
  assert.match(ask('지하철 타고 걸어가면 얼마나 걸려요?').evidence[0].text, /역삼역/);
  assert.match(ask('늦게 퇴실하면 추가 요금이 얼마예요?').evidence[0].text, /체크아웃/);

  const age7 = ask('7살 애기 데리고 이타닉 가든 가도 돼요?');
  assert.equal(age7.method, '연령 조건 검증');
  assert.match(age7.answer, /이용할 수 없습니다/);

  const diaper36 = ask('36개월 아이도 방수 기저귀가 필수인가요?');
  assert.equal(diaper36.method, '연령 조건 검증');
  assert.match(diaper36.answer, /의무 대상이 아닙니다/);

  const breakfastTotal = ask('콘스탄스 조식 성인 2명 어린이 1명 총 얼마인가요?');
  assert.equal(breakfastTotal.method, '인원별 요금 계산');
  assert.match(breakfastTotal.answer, /200,000원/);
});

test('multi-field conflicts, dataset.json, enhanced HTML, and question pipeline work end-to-end', () => {
  const doc = page(
    '# 금호제주리조트\n- 주소 · 제주특별자치도 서귀포시 남원읍 태위로 522-12\n- 체크인 · 15:00 / 체크아웃 · 11:00\n- 주차 · 투숙객 주차장 무료\n- 이용규정 · 반려동물 동반 입실 불가, 만 13세 미만 보호자 동반 필수\n- 대표전화 · 064-766-8000',
    {
      url: 'https://www.kumhoresort.co.kr/jeju',
      checkedAt: '2026-12-22',
      external: [
        {
          url: 'https://ota.example.org/kumho',
          title: 'OTA 안내',
          checkedAt: '2026-12-22',
          text: '금호제주리조트 체크인 14:00, 반려동물 동반 가능, 주차 유료',
          passages: [
            { text: '체크인 · 14:00 이후 입실', rank: 1 },
            { text: '반려동물 동반 가능 객실 운영', rank: 2 },
            { text: '주차장 유료 1박 10,000원', rank: 2 },
          ],
        },
      ],
    },
  );
  const parsedA = parseDocument(doc);
  const { docB, parsedB } = optimizeForWebforAI(doc, parsedA);
  assert.ok(docB.conflicts.length >= 2);
  assert.ok(docB.conflicts.some((c) => c.conflict.kind === 'hours'));
  assert.ok(docB.conflicts.some((c) => c.conflict.kind === 'policy'));

  const html = buildPage(docB);
  assert.match(html, /<link rel="canonical" href="https:\/\/www\.kumhoresort\.co\.kr\/jeju">/);
  assert.match(html, /<time datetime="2026-12-22">2026-12-22<\/time>/);
  assert.match(html, /class="conflict"/);

  const ds = buildDataset(docB);
  assert.equal(ds.schema, 'webforai-dataset/v1');
  assert.equal(ds.entity.name, '금호제주리조트');
  assert.ok(ds.counts.conflicts >= 2);
  assert.ok(ds.externalFacts.some((f) => f.status === 'conflict' && f.policy === 'official_priority'));

  const suggested = suggestQuestions(docB);
  const pipeline = describeQuestionPipeline(docB, suggested);
  assert.equal(pipeline.length, 3);
  assert.match(pipeline[1].detail, /상충/);

  const factsB = extractMachineFacts(parsedB);
  assert.ok(factsB.facts.some((f) => f.category === 'location'));
  assert.ok(factsB.facts.some((f) => f.category === 'exception'));
  assert.ok(factsB.facts.some((f) => f.category === 'policy'));
  const audit = auditReadability({ docA: doc, parsedA, factsA: extractMachineFacts(parsedA), docB, parsedB, factsB });
  assert.ok(audit.ldB.score >= 70);
});

test('discoverSubpages prioritizes operational same-site links and skips auth/external/asset URLs', () => {
  const html = `<html><body><nav>
    <a href="/login">로그인</a>
    <a href="/guide/location">오시는 길 및 주차 안내</a>
    <a href="/rooms/info">객실 안내</a>
    <a href="/faq">자주 묻는 질문 FAQ</a>
    <a href="/hours">운영시간 및 요금</a>
    <a href="/brochure.pdf">브로슈어</a>
    <a href="/legacy?q=%C7%D1%B1%DB">구형 링크</a>
    <a href="https://other.example.org/faq">외부 FAQ</a>
  </nav></body></html>`;
  const links = discoverSubpages(html, 'https://resort.example.com/', 3);
  assert.equal(links.length, 3);
  assert.ok(links.every((l) => l.url.startsWith('https://resort.example.com/')));
  assert.ok(!links.some((l) => /login|pdf|other\.example/.test(l.url)));
});

test('parseRobotsTxt and probeSiteCrawlers audit AI bots and reject HTML soft-404 files', async () => {
  const robots = [
    '# AI crawler rules',
    'User-agent: GPTBot',
    'Disallow: /',
    '',
    'User-agent: ClaudeBot',
    'Disallow: /dining/',
    'Allow: /dining/public',
    '',
    'User-agent: *',
    'Allow: /',
    'Sitemap: https://hotel.example.com/sitemap.xml',
  ].join('\n');

  const atDining = parseRobotsTxt(robots, '/dining/HongYuan.do');
  assert.equal(atDining.hasRobots, true);
  assert.deepEqual(atDining.blockedBots, ['GPTBot', 'ClaudeBot']);
  assert.ok(atDining.allowedBots.includes('OAI-SearchBot') && atDining.allowedBots.includes('Yeti'));
  assert.deepEqual(atDining.sitemaps, ['https://hotel.example.com/sitemap.xml']);

  const atPublic = parseRobotsTxt(robots, '/dining/public/menu');
  assert.deepEqual(atPublic.blockedBots, ['GPTBot']);

  const probed = await probeSiteCrawlers('https://hotel.example.com/dining/HongYuan.do', new AbortController().signal, async (u) => {
    if (u.endsWith('/robots.txt')) return robots;
    if (u.endsWith('/llms.txt')) return '<!doctype html><html><body>404 Not Found</body></html>';
    return null;
  });
  assert.equal(probed.hasRobots, true);
  assert.equal(probed.hasSitemap, true);
  assert.equal(probed.hasLlms, false);
  assert.deepEqual(probed.blockedBots, ['GPTBot', 'ClaudeBot']);

  const doc = page(HOTEL, { crawler: probed });
  const parsedA = parseDocument(doc);
  const { docB, parsedB } = optimizeForWebforAI(doc, parsedA);
  const audit = auditReadability({
    docA: doc,
    parsedA,
    factsA: extractMachineFacts(parsedA),
    docB,
    parsedB,
    factsB: extractMachineFacts(parsedB),
  });
  const crawlerAxis = audit.axes.find((a) => a.id === 'crawler_aux');
  assert.match(crawlerAxis.aVal, /학습용 봇 2종 차단 · 감점 없음/);
  assert.equal(audit.crawler.blockedBots.length, 2);
  const score = (crawler) => {
    const other = page(HOTEL, { crawler });
    return auditReadability({ docA: other, parsedA, factsA: extractMachineFacts(parsedA), docB, parsedB, factsB: extractMachineFacts(parsedB) }).axes.find(
      (a) => a.id === 'crawler_aux',
    );
  };
  assert.equal(crawlerAxis.aScore, score({ ...probed, blockedBots: [], bots: probed.bots.map((b) => ({ ...b, allowed: true })) }).aScore);
  const shut = score({ ...parseRobotsTxt('User-agent: PerplexityBot\nDisallow: /'), hasSitemap: true });
  assert.match(shut.aVal, /AI 검색 봇 차단.*PerplexityBot/);
  assert.ok(shut.aScore < crawlerAxis.aScore);
});

test('bots are split into search and training, also for records saved without roles', () => {
  const names = (list) => list.map((b) => b.name);
  const live = botsByRole(parseRobotsTxt('User-agent: GPTBot\nUser-agent: Googlebot\nDisallow: /'));
  assert.deepEqual(names(live.blockedSearch), ['Googlebot']);
  assert.deepEqual(names(live.blockedTraining), ['GPTBot']);
  assert.deepEqual(names(live.training), ['GPTBot', 'ClaudeBot', 'Google-Extended']);
  const old = botsByRole({ blockedBots: ['GPTBot', 'Yeti'], allowedBots: ['OAI-SearchBot'] });
  assert.deepEqual([names(old.blockedSearch), names(old.blockedTraining), old.search.length], [['Yeti'], ['GPTBot'], 2]);
  for (const none of [null, undefined, {}]) assert.deepEqual(botsByRole(none).search, []);
});

test('tokenizer model lineup uses Claude Haiku 5.5 and modern models', () => {
  assert.ok(TOKEN_MODELS.some((m) => m.name.includes('Haiku 5.5')));
  assert.ok(!TOKEN_MODELS.some((m) => /Sonnet|GPT-4 Turbo/i.test(m.name)));
});

test('detectInternalConflicts catches intra-site transit, scale, hours, and policy conflicts without false positives', () => {
  // 1. Josun Palace real subpage transit conflicts (location.do vs faq.do)
  const palace = page('# 조선 팰리스\n- 주소 · 서울시 강남구 테헤란로 231\n- 전화 · 02-727-7200', {
    url: 'https://jpg.josunhotel.com/main.do',
    checkedAt: '2026-12-22',
    external: preparedPages('https://jpg.josunhotel.com/main.do'),
  });
  const { docB: palaceB } = optimizeForWebforAI(palace, parseDocument(palace));
  assert.equal(palaceB.internalConflicts.length, 2);
  assert.ok(palaceB.internalConflicts.some((c) => c.subject === '역삼역 도보 시간' && /10분/.test(c.summary) && /5분/.test(c.summary)));
  assert.ok(palaceB.internalConflicts.some((c) => c.subject === '선릉역 도보 시간' && /15분/.test(c.summary) && /7분/.test(c.summary)));
  assert.match(buildPage(palaceB), /내부 페이지 수치 충돌 2건/);
  assert.equal(buildDataset(palaceB).counts.internalConflicts, 2);

  // 2. Apartment pre-sale Q&A district scale mismatch without colliding with complex or general-sale totals
  const aptConflicts = detectInternalConflicts(
    [
      { text: '총 세대수 · 3,404세대 (일반분양 2,334세대)', label: '' },
      { text: '점심 · 11:30-14:30 / 저녁 · 17:30-21:30', label: '' },
    ],
    [
      {
        text: 'Q2. 도마·변동지구는 약 2만 2천 세대, 존치지역 포함 약 3만 2천 세대 규모입니다.',
        source: { url: 'https://apt.example.kr/qa', title: '공식 Q&A', same: true },
      },
      {
        text: 'Q9. 도마·변동지구 약 2만 8천 세대 규모의 미니신도시입니다.',
        source: { url: 'https://apt.example.kr/qa', title: '공식 Q&A', same: true },
      },
    ],
    'https://apt.example.kr/',
  );
  assert.equal(aptConflicts.length, 1);
  assert.equal(aptConflicts[0].kind, 'scale');
  assert.equal(aptConflicts[0].subject, '사업지구 계획 세대수');
  assert.match(aptConflicts[0].summary, /22,000세대.*28,000세대/);

  // 3. Cross-subpage check-in & parking policy contradictions (while ignoring late-checkout surcharge rows)
  const resortConflicts = detectInternalConflicts(
    [
      { text: '체크인 · 15:00부터', label: '' },
      { text: '레이트 체크아웃 추가 요금 · 18:00 이후 100%', label: '' },
      { text: '주차 · 투숙객 주차장 무료', label: '' },
    ],
    [
      {
        text: '체크인 · 16:00 이후 입실 가능합니다.',
        source: { url: 'https://resort.example.kr/faq', title: 'FAQ', same: true },
      },
      {
        text: '주차장 이용은 투숙객 유료로 운영됩니다.',
        source: { url: 'https://resort.example.kr/faq', title: 'FAQ', same: true },
      },
    ],
    'https://resort.example.kr/',
  );
  assert.ok(resortConflicts.some((c) => c.kind === 'hours' && c.subject === '체크인 시각'));
  assert.ok(resortConflicts.some((c) => c.kind === 'policy' && c.subject === '주차 요금 정책'));
});

test('walking times conflict only between pages, and belong to the last station of a route', () => {
  const at = (path, text) => ({ text, source: { url: 'https://hotel.example.com' + path, title: path, same: true } });
  const found = (...rows) => detectInternalConflicts([], rows, 'https://hotel.example.com/').map((c) => c.summary);

  // One page, several routes that all mention the direction of a train.
  const routes = [
    at('/location', '공항철도선 (바다역행) → 공원역 (9호선 환승) → 언덕역 4번 출구 → 도보 20분'),
    at('/location', '공항철도선 (바다역행) → 대학역 (2호선 환승) → 시장역 8번 출구 → 도보 10분'),
  ];
  assert.deepEqual(found(...routes), []);
  // Two exits of one station on one page.
  const exits = [at('/location', '시장역 1번 출구에서 도보 4분'), at('/location', '시장역 8번 출구에서 도보 10분')];
  assert.deepEqual(found(...exits), []);
  // Another page that repeats one of those times agrees. A new time does not.
  assert.deepEqual(found(...exits, at('/faq', '시장역 8번 출구(도보 10분)')), []);
  const clash = found(...routes, at('/faq', '시장역 8번 출구(도보 5분), 언덕역 4번 출구(도보 20분)를 이용해 주세요.'));
  assert.equal(clash.length, 1);
  assert.match(clash[0], /시장역.*10분.*\/location|시장역.*\/location.*10분/);
  assert.match(clash[0], /5분/);
});

test('computeScorecard uses 4 symmetric document pillars, separates server crawler gate, and never fakes draft B scores', () => {
  const blocked = parseRobotsTxt('User-agent: *\nDisallow: /', '/TricenXi');
  const docA = page(
    '# 트리센자이더샵힐스테이트\n- 위치 · 대전광역시 서구 변동 9-4번지 일원\n- 총 세대수 · 3,404세대 (일반분양 2,334세대)\n- 분양문의 · 1833-2527',
    {
      url: 'https://xi.co.kr/TricenXi',
      size: 52000,
      crawler: { ...blocked, hasLlms: false, hasSitemap: false },
      external: [
        {
          url: 'https://xi.co.kr/tricenxi/qa',
          title: '공식 Q&A',
          checkedAt: '2026-12-22',
          text: '도마·변동지구 규모 안내',
          passages: [
            { text: 'Q2. 도마·변동지구는 약 2만 2천 세대, 존치지역 포함 약 3만 2천 세대 규모입니다.', rank: 2 },
            { text: 'Q9. 도마·변동지구 약 2만 8천 세대 규모의 미니신도시입니다.', rank: 2 },
          ],
        },
      ],
    },
  );
  const parsedA = parseDocument(docA);
  const factsA = extractMachineFacts(parsedA);
  const { docB, parsedB, profile } = optimizeForWebforAI(docA, parsedA);
  const factsB = extractMachineFacts(parsedB);
  const audit = auditReadability({ docA, parsedA, factsA, docB, parsedB, factsB });
  const sc = computeScorecard({ docA, parsedA, factsA, docB, parsedB, factsB, profile, audit });

  assert.equal(sc.pillars.length, 4);
  assert.equal(
    sc.pillars.reduce((s, p) => s + p.max, 0),
    100,
  );
  assert.equal(
    sc.pillars.reduce((s, p) => s + p.aScore, 0),
    sc.totalA,
  );
  assert.equal(
    sc.pillars.reduce((s, p) => s + p.bScore, 0),
    sc.totalB,
  );
  // Crawler gate is measured separately; blocked live bots cap A at D, draft B is never awarded a fake score.
  assert.equal(sc.blockedGateA, true);
  assert.equal(sc.gradeA.letter, 'D');
  assert.equal(sc.crawlerGate.a.blockedCount, 5);
  assert.deepEqual(sc.crawlerGate.a.trainingBlocked, ['GPTBot', 'ClaudeBot', 'Google-Extended']);
  assert.equal(sc.crawlerGate.b.measured, false);
  assert.equal(sc.crawlerGate.b.status, 'draft');
  assert.equal(sc.internalConflicts.length, 1);
  assert.ok(sc.totalB > sc.totalA);
  assert.equal(gradeFor(90).letter, 'A');
  assert.equal(gradeFor(75).letter, 'B');
  assert.equal(gradeFor(55).letter, 'C');
  assert.equal(gradeFor(30).letter, 'D');
  assert.ok(sc.topIssues.some((i) => /robots\.txt/.test(i.title)));
  assert.ok(sc.topIssues.some((i) => /수치 충돌/.test(i.title)));

  // Same-content AEO fairness invariant: identical answers on A and B must tie on AEO without menu double-counting.
  const sameDoc = page(HOTEL);
  const pSameA = parseDocument(sameDoc);
  const fSameA = extractMachineFacts(pSameA);
  const { docB: sameB, parsedB: pSameB, profile: profSame } = optimizeForWebforAI(sameDoc, pSameA);
  const fSameB = extractMachineFacts(pSameB);
  const audSame = auditReadability({ docA: sameDoc, parsedA: pSameA, factsA: fSameA, docB: sameB, parsedB: pSameB, factsB: fSameB });
  const scSame = computeScorecard({ docA: sameDoc, parsedA: pSameA, factsA: fSameA, docB: sameB, parsedB: pSameB, factsB: fSameB, profile: profSame, audit: audSame });
  const aeoSame = scSame.pillars.find((p) => p.id === 'aeo');
  assert.equal(aeoSame.aScore, aeoSame.bScore);
});

const scoreOf = (docA) => {
  const parsedA = parseDocument(docA);
  const factsA = extractMachineFacts(parsedA);
  const { docB, parsedB, profile } = optimizeForWebforAI(docA, parsedA);
  const factsB = extractMachineFacts(parsedB);
  const audit = auditReadability({ docA, parsedA, factsA, docB, parsedB, factsB });
  return { docB, sc: computeScorecard({ docA, parsedA, factsA, docB, parsedB, factsB, profile, audit }) };
};

test('a site that blocks only training bots keeps its grade and gets no search warning', () => {
  const crawler = (robots) => ({ ...parseRobotsTxt(robots, '/'), hasSitemap: true, hasLlms: false });
  const open = scoreOf(page(HOTEL, { crawler: crawler('User-agent: *\nAllow: /') })).sc;
  const optOut = scoreOf(
    page(HOTEL, { crawler: crawler('User-agent: GPTBot\nUser-agent: ClaudeBot\nUser-agent: Google-Extended\nDisallow: /') }),
  ).sc;
  assert.equal(optOut.blockedGateA, false);
  assert.deepEqual([optOut.totalA, optOut.gradeA], [open.totalA, open.gradeA]);
  assert.equal(optOut.crawlerGate.a.status, 'pass');
  assert.match(optOut.crawlerGate.a.summary, /학습용 봇 GPTBot, ClaudeBot, Google-Extended 차단 \(검색 노출과 별개 · 감점 없음\)/);
  assert.ok(!optOut.topIssues.some((i) => /robots\.txt/.test(i.title)));

  const shut = scoreOf(page(HOTEL, { crawler: crawler('User-agent: OAI-SearchBot\nDisallow: /') })).sc;
  assert.equal(shut.gradeA.letter, 'D');
  const issue = shut.topIssues.find((i) => /robots\.txt/.test(i.title));
  assert.match(issue.detail, /ChatGPT 검색/);
  assert.doesNotMatch(issue.detail, /Claude|Perplexity|네이버/);
});

test('a generated B is scored from the HTML that is saved, by the rules used for A', () => {
  const { docB, sc } = scoreOf(page(HOTEL, { checkedAt: '2026-12-22' }));
  const html = buildPage(docB);
  assert.equal(sc.measuredB.format, 'HTML');
  assert.equal(sc.measuredB.size, new TextEncoder().encode(html).length);

  // The same file put in A's place gets the same marks for structure and structured data.
  const asA = scoreOf({ url: docB.url, raw: html, format: 'HTML', size: sc.measuredB.size, checkedAt: '2026-12-22' }).sc;
  for (const id of ['structure', 'schema']) {
    const pick = (card, side) => card.pillars.find((p) => p.id === id)[side];
    assert.equal(pick(asA, 'aScore'), pick(sc, 'bScore'), id);
  }
  // What the score says about evidence is not presented as correctness.
  const aeo = sc.pillars.find((p) => p.id === 'aeo');
  assert.match(aeo.basis, /답이 맞는지는 채점하지 않습니다/);
  assert.match(aeo.bSummary, /근거 행 반환/);
});

test('buildPage embeds zero-JS For Human / For Agent toggle and runPreIndexBenchmark reports honest topic breakdown', () => {
  const palace = page('# 조선 팰리스\n- 주소 · 서울시 강남구 테헤란로 231\n- 전화 · 02-727-7200', {
    url: 'https://jpg.josunhotel.com/main.do',
    checkedAt: '2026-12-22',
    external: preparedPages('https://jpg.josunhotel.com/main.do'),
  });
  const parsedA = parseDocument(palace);
  const { docB } = optimizeForWebforAI(palace, parsedA);
  const html = buildPage(docB);
  assert.equal(html.match(/<script/g).length, 1);
  assert.match(html, /id="mode-human"/);
  assert.match(html, /id="mode-agent"/);
  assert.match(html, /class="view-human"/);
  assert.match(html, /class="view-agent"/);
  assert.match(html, /Machine-Readable Agent Layer/);
  // Both views show one copy of the text, and the JSON-LD block is the only copy of itself.
  const text = parseDocument({ url: palace.url, raw: html, format: 'HTML', size: html.length }).rows.map((r) => r.text);
  const fact = docB.external.find((e) => e.source.same && !e.qa && e.text.length > 40).text;
  assert.equal(text.filter((t) => t.includes(fact)).length, 1);
  assert.equal(html.split('"@context"').length, 2);
  assert.doesNotMatch(html, /webforai-dataset\/v1/);

  const bench = runPreIndexBenchmark({ docA: palace, parsedA, docB, presetId: 'palace', isLive: false, limit: 0 });
  assert.equal(bench.topicCount, 10);
  assert.equal(bench.variantCount, 10);
  assert.equal(bench.answerableCount, 100);
  assert.equal(bench.unanswerableCount, 4);
  assert.equal(bench.breakdown.bWins + bench.breakdown.ties + bench.breakdown.aWins, 10);
  assert.ok(bench.bExtraCount > 0);
  assert.ok(bench.scores[1] > bench.scores[0]);
  assert.equal(bench.refusal[1], 4);
  assert.ok(bench.highlights.length >= 1);
});

const inn = (body, title = '바다호텔') =>
  '<html><head><title>' + title + '</title></head><body><main>' + body + '</main></body></html>';
const htmlDoc = (path, raw, extra = {}) => ({ url: 'https://hotel.example.com' + path, raw, format: 'HTML', size: raw.length, ...extra });
const subpage = (path, title, body) => {
  const doc = htmlDoc(path, inn(body, title + ' | 바다호텔'));
  const parsed = parseDocument(doc);
  return {
    url: doc.url,
    title: parsed.telemetry.title,
    checkedAt: '2026-12-23',
    text: parsed.rows.map((r) => r.text).join('\n'),
    passages: optimizeForWebforAI(doc, parsed).docB.entries,
  };
};

test('tables, headings and notes inside a description list are read, and year-end prices keep their term', () => {
  const price = (lunch, dinner) =>
    '<table><tbody><tr><th>점심</th><td>성인 ' + lunch + '원</td></tr><tr><th>저녁</th><td>성인 ' + dinner + '원</td></tr></tbody></table>';
  const doc = htmlDoc(
    '/buffet',
    inn(
      '<h1>바다뷔페</h1><dl><dt>좌석</dt><dd>총 90석</dd><h2>가격 안내 (12월 20일 ~ 31일, 공휴일 포함 연말 요금)</h2>' +
        price('70,000', '90,000') +
        '<h2>가격 안내</h2>' + price('50,000', '90,000') + '<p>매주 화요일은 정기 휴무일입니다.</p></dl>',
      '바다뷔페',
    ),
  );
  const { docB, profile } = optimizeForWebforAI(doc, parseDocument(doc));
  assert.match(docB.raw, /총 90석/);
  assert.match(docB.raw, /매주 화요일은 정기 휴무일/);
  assert.match(docB.raw, /가격 안내 · 점심 [|·] 성인 50,000원/);
  assert.match(docB.raw, /12월 20일 ~ 31일[^\n]*점심 [|·] 성인 70,000원/);
  // The dinner price is the same all year, and both tables still show it.
  assert.equal(docB.raw.match(/성인 90,000원/g).length, 2);
  assert.match(profile.price, /50,000/);
});

test('a bold subheading names the values in its own box and nothing after it', () => {
  const route = (name, text) => '<em>' + name + '</em><ul><li>' + text + '</li></ul>';
  const doc = htmlDoc(
    '/location',
    inn(
      '<h1>오시는 길</h1><h2>교통편</h2><div>' +
        route('동쪽공항 출발 시', '공항철도 → 바다역 2번 출구 → 도보 20분') +
        route('서쪽공항 출발 시', '9호선 → 바다역 4번 출구 → 도보 10분') +
        '</div><p>해변역 1번 출구에서 도보 3분입니다.</p>',
    ),
  );
  const { docB } = optimizeForWebforAI(doc, parseDocument(doc));
  assert.match(docB.raw, /동쪽공항 출발 시[^\n]*도보 20분/);
  assert.match(docB.raw, /서쪽공항 출발 시[^\n]*도보 10분/);
  assert.doesNotMatch(docB.raw, /공항 출발 시[^\n]*해변역/);
});

test('the same hours of two buildings stay two facts', () => {
  const doc = htmlDoc('/', inn('<h1>안내</h1><h2>본관</h2><p>09:00-18:00</p><h2>별관</h2><p>09:00-18:00</p><h2>온실</h2><p>10:00-17:00</p>'));
  const { docB } = optimizeForWebforAI(doc, parseDocument(doc));
  for (const line of [/본관 운영시간 · 09:00-18:00/, /별관 운영시간 · 09:00-18:00/, /온실 운영시간 · 10:00-17:00/]) assert.match(docB.raw, line);

  // A full sentence printed under two tabs is one line that names both.
  const faq = '<p>지하 주차장을 이용하실 수 있으며, 투숙객은 무료이고 방문객은 3시간까지 무료로 주차하실 수 있습니다.</p>';
  const tabs = htmlDoc('/faq', inn('<h1>안내</h1><h2>전체</h2>' + faq + '<h2>시설 이용</h2>' + faq));
  const lines = optimizeForWebforAI(tabs, parseDocument(tabs)).docB.raw.split('\n').filter((l) => /지하 주차장/.test(l));
  assert.equal(lines.length, 1);
  assert.match(lines[0], /^- 전체 주차 · .*\(같은 안내: 시설 이용\)$/);
});

test('facts from pages of the same site are not dropped by count, length or repetition', () => {
  const menu = '<ul>' + ['객실', '수영장', '사우나', '무료 셔틀'].map((t) => '<li>' + t + '</li>').join('') + '</ul>';
  const closed = '<h2>휴관일</h2><p>매월 첫째 주 월요일 휴관</p>';
  const rules = Array.from({ length: 40 }, (_, i) => '<tr><td>대여품 ' + (i + 1) + '번</td><td>' + (i + 1) + ',500원</td></tr>').join('');
  const long = Array.from({ length: 14 }, (_, i) => '촬영 규정 ' + (i + 1) + '항은 사전에 협의한 경우에만 적용되며 위반하면 촬영을 중단합니다.').join(' ');
  const main = htmlDoc('/', inn(menu + '<h1>바다호텔</h1><p>해변 앞에 있는 호텔입니다.</p>'), {
    external: [
      subpage('/pool', '수영장', menu + closed + '<h2>대여</h2><table><tbody>' + rules + '</tbody></table>'),
      subpage('/sauna', '사우나', menu + closed + '<p>이메일: spa@hotel.example.com</p><p>' + long + '</p>'),
    ],
  });
  const { docB } = optimizeForWebforAI(main, parseDocument(main));
  const site = docB.external.map((e) => e.text).join('\n');
  for (const n of [1, 26, 40]) assert.ok(site.includes(n + ',500원'), n + '번째 값');
  for (const n of [1, 14]) assert.ok(site.includes('촬영 규정 ' + n + '항'), n + '항');
  assert.match(site, /spa@hotel\.example\.com/);
  assert.ok(!docB.external.some((e) => /객실 \/ 수영장/.test(e.text)), 'menus stay out');

  // One line for the shared notice, naming both pages, in every form document B is saved in.
  const shared = docB.external.filter((e) => /첫째 주 월요일/.test(e.text));
  assert.equal(shared.length, 1);
  assert.deepEqual([shared[0].source.name, shared[0].on], ['수영장', ['사우나']]);
  assert.match(docB.raw, /첫째 주 월요일 휴관 \(출처: 수영장 \/pool\) \(같은 안내: 사우나\)/);
  assert.match(buildPage(docB), /첫째 주 월요일 휴관 <small class="also">같은 안내: 사우나<\/small>/);
  assert.deepEqual(buildDataset(docB).sameSiteFacts.find((f) => /첫째 주/.test(f.text)).alsoOnPages, ['사우나']);
});

test('the hours card lists every meal service in full', () => {
  const card = (rows) => {
    const doc = page('# 바다식당\n- 문의 · 02-111-2222\n' + rows.map((r) => '- ' + r).join('\n'));
    const html = buildPage(optimizeForWebforAI(doc, parseDocument(doc)).docB);
    return html.match(/<span>(운영[^<]*)<\/span><strong>([^<]*)<\/strong>/)?.slice(1).join(': ');
  };
  assert.equal(
    card(['점심 매일 11:30-14:30 | 입장 마감 13:30', '저녁 매일 17:30-21:30 | 입장 마감 20:30']),
    '운영시간: 매일 점심 11:30-14:30 · 저녁 17:30-21:30',
  );
  assert.equal(
    card(['점심 평일 11:30-14:30', '점심 주말 12:00-15:00', '저녁 매일 17:30-21:30']),
    '운영시간: 점심 평일 11:30-14:30 · 점심 주말 12:00-15:00 · 저녁 매일 17:30-21:30',
  );
  // A lunch break is not a meal service.
  assert.equal(card(['월·화·금 10:00-19:00', '점심시간 13:00-14:00']), '운영 안내: 월·화·금 10:00-19:00');
});

const html = (raw, url = 'https://hotel.example.com/') => ({ url, raw, format: 'HTML', size: raw.length });
const profileOf = (doc) => optimizeForWebforAI(doc, parseDocument(doc)).profile;

test('a number printed only in the header is this business, ahead of the company in the footer', () => {
  const site = (header, main = '') =>
    html(
      '<html><head><title>바다마을 공식 홈페이지 | 가나건설</title></head><body><header><a href="/login">로그인</a><div>' +
        header +
        '</div></header><main><h1>바다마을</h1><p>해변 앞에 새로 짓는 마을입니다.</p><p>모두 120세대입니다.</p>' +
        main +
        '</main><footer><p>고객센터 1577-0000</p></footer></body></html>',
      'https://builder.example.com/seaside',
    );
  const doc = site('<a href="tel:1833-0001">분양문의<strong>1833-0001</strong></a>');
  const { docB, profile } = optimizeForWebforAI(doc, parseDocument(doc));
  assert.equal(profile.directPhone, '1833-0001');
  assert.match(docB.raw, /분양문의 1833-0001/);
  // The page's own text still comes before the header.
  assert.equal(profileOf(site('대표전화 02-000-1000', '<p>문의전화 02-000-2000</p>')).directPhone, '02-000-2000');
  // With no number in the header, nothing changes.
  assert.equal(profileOf(site('')).directPhone, '1577-0000');
  assert.doesNotMatch(optimizeForWebforAI(site('FAX 02-000-3000'), parseDocument(site('FAX 02-000-3000'))).docB.raw, /02-000-3000/);
});

test('subpages of a business on a shared site come from its own section', () => {
  const nav =
    '<a href="/seaside/view?menu=1">오시는 길</a><a href="/Seaside/view?menu=2">시설 안내</a>' +
    '<a href="/sale/shops">상업시설 문의</a><a href="/customer/faq">자주 묻는 질문</a>';
  const paths = (address) => discoverSubpages(nav, 'https://builder.example.com' + address).map((x) => new URL(x.url).pathname.toLowerCase());
  assert.deepEqual([...new Set(paths('/Seaside'))], ['/seaside/view']);
  // A front page, a language folder and a file are the whole site, so every page counts.
  for (const address of ['/', '/ko/', '/main.do']) assert.ok(paths(address).includes('/customer/faq'), address);
  // An address without pages of its own under it stays as it was.
  assert.ok(paths('/harbor').includes('/customer/faq'));
});

test('a page word in the title is not taken for the name of the business', () => {
  const named = (title, more = '') =>
    profileOf(html('<html><head><title>' + title + '</title>' + more + '</head><body><h1>관람 안내</h1><p>매일 09:00-18:00</p></body></html>')).name;
  for (const title of ['메인 | 바다박물관', 'HOME | 바다박물관', '홈페이지 | 바다박물관', '메인페이지 - 바다박물관', '바다박물관 공식 홈페이지', '바다박물관 | 메인'])
    assert.equal(named(title), '바다박물관', title);
  assert.equal(named('메인', '<meta property="og:site_name" content="바다박물관"/>'), '바다박물관');
  assert.equal(named('메인'), '관람 안내');
  // A name that only starts with such a word is left alone.
  for (const title of ['메인스트리트 카페', '홈플레이트 식당', 'Main Street Cafe']) assert.equal(named(title + ' | 소개'), title);
});

test('a fax number is not a second phone number', () => {
  const clinic = (footer) =>
    html(
      '<html><head><title>바른의원</title></head><body><main><h1>바른의원</h1><p>전화번호 02-000-1000</p><p>매일 09:00-18:00</p><p>주차 무료</p></main><footer><p>' +
        footer +
        '</p></footer></body></html>',
    );
  const mixed = (footer) => {
    const doc = clinic(footer);
    const parsed = parseDocument(doc);
    return [optimizeForWebforAI(doc, parsed).profile.conflictingFooterPhone, scoreOf(doc).sc.topIssues.some((i) => /혼재/.test(i.title))];
  };
  for (const fax of ['팩스 : 02-000-1001', 'FAX. 02-000-1001', 'T. 02-000-1000 F. 02-000-1001', 'TEL 02-000-1000 / FAX 02-000-1001', '02-000-1001 (팩스)'])
    assert.deepEqual(mixed(fax), [null, false], fax);
  // Another number to call, or one line for both uses, is still reported.
  for (const phone of ['대표전화 02-000-1001', 'TEL/FAX 02-000-1001', '1F 02-000-1001'])
    assert.deepEqual(mixed(phone), ['02-000-1001', true], phone);
});
