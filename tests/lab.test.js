import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeCases, defaults, experiment, suggest } from '../js/engine/lab.js';
import { snapshot, resume, diffFacts } from '../js/engine/notebook.js';
import { parseDocument } from '../js/engine/parser.js';
import { operationLabel } from '../js/engine/optimizer.js';
import { models, runPair, sampleTask, numbered, gradeModelAnswer } from '../js/engine/models.js';
import { measured } from '../js/data/measurements.js';

const lines = [
  '홍연',
  '좌석 121석',
  '직통 문의 02-727-7620',
  '점심 매일 11:30-14:30 | 입장 마감 13:30 | 주문 마감 14:00',
  '위치 36층',
  '저녁 매일 17:30-21:30 | 입장 마감 20:30 | 주문 마감 21:00',
];
const doc = { raw: lines.join('\n'), format: 'Markdown', url: 'https://example.org/' };
const source = { doc, parsed: parseDocument(doc), preset: 'hongyuan' };
const cases = makeCases(source);
test('page name questions use the actual heading in both documents', () => {
  const page = { ...doc, raw: '# Example Site\n\nAbout\n\n## 뉴스' };
  const check = experiment({ doc: page, parsed: parseDocument(page) }, defaults, [
    {
      question: '이 페이지의 이름은 무엇인가요?',
      expected: ['Example Site'],
    },
  ]);
  assert.deepEqual(check.scores, [1, 1]);
  for (const key of ['a', 'b']) assert.match(check.results[0][key].answer, /Example Site/);
});
test('100 answerable and 4 unanswerable distinct cases per example', () => {
  for (const preset of ['hongyuan', 'travel', 'dental', 'gunsan', 'palace']) {
    const rows = makeCases({ preset });
    assert.equal(rows.filter((r) => !r.unanswerable).length, 100);
    assert.equal(rows.filter((r) => r.unanswerable).length, 4);
    assert.equal(new Set(rows.map((r) => r.question)).size, 104);
  }
});
test('distinguish entry, order and the exact cutoff', () => {
  const tasks = [
    sampleTask,
    '저녁 8시 45분에 주문할 수 있나요?',
    '저녁 8시 30분에 입장할 수 있나요?',
    '저녁 8시 45분에 가도 되나요?',
  ];
  const r = experiment(
    source,
    { ...defaults, limit: 0 },
    tasks.map((question) => ({ question, expected: ['20:30'] })),
  );
  for (const key of ['a', 'b']) {
    assert.match(r.results[0][key].answer, /입장할 수 없습니다.*21:00/);
    assert.match(r.results[1][key].answer, /15분 남습니다/);
    assert.match(r.results[2][key].answer, /정각/);
    assert.match(r.results[3][key].answer, /15분 늦어/);
  }
});
test('weekday questions use only the schedule row for that day', () => {
  const ask = (rows, question) => {
    const page = { ...doc, raw: ['예시 의원', ...rows].join('\n') };
    const input = { doc: page, parsed: parseDocument(page) };
    return experiment(input, defaults, [{ question, expected: ['마감'] }]).results[0].a.answer;
  };
  const clinic = [
    '월·화·금 10:00 - 19:00 (접수 마감 18:00)',
    '목요일 (야간진료) 10:00 - 21:00 (야간 접수 마감 20:00)',
    '토요일 10:00 - 14:00 (접수 마감 13:00)',
    '수요일·일요일·공휴일 휴진',
  ];
  assert.match(ask(clinic, '화요일 오후 6시 30분에 도착하면 접수할 수 있나요?'), /마감은 18:00.*30분 늦어/);
  assert.match(ask(clinic, '목요일 저녁 8시 15분에 도착하면 접수할 수 있나요?'), /마감은 20:00.*15분 늦어/);
  assert.match(ask(clinic, '토요일 오후 1시 30분에 도착하면 접수할 수 있나요?'), /마감은 13:00.*30분 늦어/);
  const closed = ask(clinic, '수요일 오후 3시에 도착하면 접수할 수 있나요?');
  assert.match(closed, /휴진/);
  assert.doesNotMatch(closed, /마감까지|늦어/);

  const range = ['월~금 09:00 - 18:00 (접수 마감 17:30)', '토요일 09:00 - 13:00 (접수 마감 12:30)'];
  assert.match(ask(range, '수요일 오후 5시 40분에 도착하면 접수할 수 있나요?'), /마감은 17:30.*10분 늦어/);
});
test('a lunch break inside a schedule row does not rename the row', () => {
  for (const [row, label] of [
    ['월·화·금 | 10:00-19:00 (점심시간 13:00-14:00, 접수 마감 18:00)', '운영 정보'],
    ['목요일 (야간진료) | 10:00-21:00 (점심시간 13:00-14:00, 야간 접수 마감 20:00)', '야간 운영'],
    ['토요일 | 10:00-14:00 (점심시간 없이 진료, 접수 마감 13:00)', '운영 정보'],
    ['점심시간 | 13:00-14:00', '운영 정보'],
    ['점심 매일 11:30-14:30 | 입장 마감 13:30 | 주문 마감 14:00', '점심 운영'],
    ['저녁 매일 17:30-21:30 | 입장 마감 20:30 | 주문 마감 21:00', '저녁 운영'],
    ['평일 | 점심 11:30-14:30', '점심 운영'],
    ['점심·저녁 | 11:30-21:30', '운영 정보'],
    ['', '운영 정보'],
  ])
    assert.equal(operationLabel(row), label, row);
});
test('limit, manual document and evidence suggestions never modify A', () => {
  const src = { ...source, other: { ...doc, raw: '홍연\n주문 마감 21:00' } };
  const cfg = { ...defaults, supplied: true, limit: 5 };
  const before = experiment(src, cfg, [cases[0]]);
  assert.equal(before.results[0].a.status, 'miss');
  assert.equal(before.results[0].b.status, 'part');
  const extra = suggest(src, before.results);
  const after = experiment(src, { ...cfg, extra }, [cases[0]]);
  assert.equal(after.results[0].b.status, 'hit');
  assert.deepEqual(before.results[0].a, after.results[0].a);
  assert.equal(src.doc.raw, lines.join('\n'));
});
test('local measurements keep six unedited answers and provider usage', () => {
  assert.equal(measured.pairs.length, 2);
  for (const pair of measured.pairs)
    for (const key of ['a', 'b', 'c']) {
      const item = pair[key];
      assert.ok(item.answer && item.ms > 0 && item.totalTokens > item.promptTokens);
      assert.ok(item.citations.length > 0);
    }
  assert.ok(numbered(Array(1000).fill({ id: 1, text: '하나둘셋넷다섯여섯일곱여덟' })).clipped);
});
test('adapter contracts, token accounting, no credentials in reports', async (t) => {
  const text = '답변 [1]';
  const mock = t.mock.method(globalThis, 'fetch', async (url, opts) => {
    const resource = new URL(url);
    assert.equal(resource.protocol, 'https:');
    assert.ok(!url.includes('FAKE_USER_KEY') && !opts.body.includes('FAKE_USER_KEY'));
    if (resource.hostname === 'api.openai.com')
      return Response.json({
        output: [{ content: [{ type: 'output_text', text }] }],
        usage: { input_tokens: 7, total_tokens: 9 },
      });
    if (resource.hostname === 'api.anthropic.com')
      return Response.json({
        content: [{ type: 'text', text }],
        usage: { input_tokens: 7, output_tokens: 2 },
      });
    assert.equal(resource.hostname, 'generativelanguage.googleapis.com');
    return Response.json({
      candidates: [{ content: { parts: [{ text }] } }],
      usageMetadata: { promptTokenCount: 7, totalTokenCount: 9 },
    });
  });
  const rows = source.parsed.rows;
  const opts = {
    key: 'FAKE_USER_KEY',
    sides: { a: rows, b: rows },
    question: sampleTask,
    signal: new AbortController().signal,
    round: 2,
  };
  for (const m of models) {
    const pair = await runPair({ ...opts, id: m.id });
    assert.equal(pair.a.totalTokens, 9);
    assert.equal(pair.b.citations[0].text, '홍연');
    assert.ok(!JSON.stringify(pair).includes(opts.key));
  }
  assert.equal(mock.mock.callCount(), models.length * 2);
  mock.mock.mockImplementation(async () => new Response(null, { status: 402 }));
  const failed = await runPair({ ...opts, id: models[0].id });
  assert.match(failed.b.error, /결제 상태/);
  assert.match(failed.a.error, /생략/);
});
test('lab tracks top-1 accuracy and refuses unanswerable questions without breaking persona prefixes', () => {
  const clinicDoc = {
    url: 'https://clinic.example.org/',
    format: 'Markdown',
    raw: [
      '# 하늘치과의원',
      '- 대표원장 · 홍길동 원장 (서울대 치의학과, 경력 15년 이상)',
      '- 진료시간 · 월-금 09:30-18:30 (접수 마감 18:00), 토요일 09:30-13:30 (접수 마감 13:00)',
      '- 휴진 · 일요일·공휴일 휴진',
      '- 시설 위생 · 진료실 정수 시스템 및 멸균 관리',
      '- 보험 안내 · 만 65세 이상 건강보험 임플란트 적용 가능',
      '- 전화번호 · 02-333-4444',
    ].join('\n'),
  };
  const src = { doc: clinicDoc, parsed: parseDocument(clinicDoc) };
  const testCases = [
    { role: '가족 여행객', question: '부모님과 함께 갈 예정입니다. 토요일 접수 마감은 몇 시인가요?', expected: ['13:00'] },
    { role: '시간이 촉박한 고객', question: '이동 중이라 결론부터 알고 싶어요. 대표전화 번호를 알려 주세요.', expected: ['02-333-4444'] },
    { role: '답 없는 질문', question: '원장님 나이는 몇 살인가요?', expected: [], unanswerable: true },
    { role: '답 없는 질문', question: '진료실은 몇 개인가요?', expected: [], unanswerable: true },
    { role: '답 없는 질문', question: '치과에 어린이 놀이방이 있나요?', expected: [], unanswerable: true },
    { role: '답 없는 질문', question: '발렛파킹 요금은 얼마인가요?', expected: [], unanswerable: true },
  ];
  const out = experiment(src, { ...defaults, limit: 0 }, testCases);
  assert.equal(out.answerableCount, 2);
  assert.equal(out.unanswerableCount, 4);
  assert.deepEqual(out.scores, [2, 2]);
  assert.deepEqual(out.top1, [2, 2]);
  assert.deepEqual(out.refusal, [4, 4]);
});
test('anchor-scoped ranking keeps other venues from beating the asked facility', () => {
  const resortDoc = {
    url: 'https://resort.example.org/',
    format: 'Markdown',
    raw: [
      '# 솔빛 리조트',
      '- 대표 전화 · 02-100-2000',
      '- 타워 라운지 · 위치 20층 문의 02-100-2099 좌석 수 총 60석',
      '- 바다 식당 위치·문의 · 2층, 120석, 02-100-2010',
      '- 바다 식당 운영시간 · 수-일 점심 12:00-14:30, 저녁 18:00-22:00. 월·화요일 휴무',
      '- 숲 베이커리 운영시간 · 일-목 08:00-20:00, 금-토 08:00-21:00',
      '- 연회장 통합 (I+II) · 면적 500㎡, 연회식 250명, 극장식 350명',
      '- 연회장 분할 (I 또는 II) · 면적 250㎡, 연회식 110명, 극장식 160명',
    ].join('\n'),
  };
  const src = { doc: resortDoc, parsed: parseDocument(resortDoc) };
  const queries = [
    ['바다 식당 전화번호는?', ['02-100-2010']],
    ['바다 식당 좌석 수는?', ['120석']],
    ['숲 베이커리 금요일 영업 종료 시간은?', ['숲 베이커리', '21:00']],
    ['연회장 1 연회식 정원은?', ['110명']],
    ['연회장 통합 극장식 정원은?', ['350명']],
  ].map(([question, expected]) => ({ role: '검증', question, expected }));
  const out = experiment(src, { ...defaults, limit: 0 }, queries);
  assert.deepEqual(out.top1, [5, 5]);
});
test('notebook snapshot retains external sources and checkedAt for re-verification', () => {
  const external = [
    {
      url: 'https://guide.example.org/info',
      title: '외부 안내',
      checkedAt: '2026-12-22',
      text: '홍연 반려견 동반 불가',
      passages: [{ text: '홍연은 반려견 동반이 불가합니다.', label: '', rank: 2, type: null }],
    },
  ];
  const extDoc = { ...doc, checkedAt: '2026-12-22', external };
  const src = { doc: extDoc, parsed: parseDocument(extDoc), preset: null, other: null, question: sampleTask };
  const sampleCases = [{ role: '검증', question: '홍연 반려견 동반이 가능한가요?', expected: ['반려견'] }];
  const out = experiment(src, { ...defaults, limit: 0 }, sampleCases);
  const saved = snapshot(src, { ...defaults, limit: 0 }, sampleCases, out, '가설');
  assert.equal(saved.source.doc.checkedAt, '2026-12-22');
  assert.deepEqual(saved.source.doc.external, external);
  assert.deepEqual(saved.top1, [0, 1]);
  const resumed = resume(saved);
  assert.deepEqual(resumed.doc.external, external);
});
test('lab computes 6-metric summary and grades model answers while keeping Haiku 5.5', () => {
  assert.ok(models.some((m) => m.id === 'claude-haiku-5-5'));
  assert.ok(!models.some((m) => m.id === 'claude-sonnet-5-5'));

  const out = experiment(source, { ...defaults, limit: 0 }, cases.slice(0, 5));
  assert.equal(typeof out.metrics.medianMs[0], 'number');
  assert.equal(typeof out.metrics.medianMs[1], 'number');
  assert.ok(out.metrics.bytes[0] > 0 && out.metrics.bytes[1] > 0);
  assert.equal(typeof out.metrics.byteReductionPct, 'number');

  assert.equal(gradeModelAnswer('저녁 입장 마감은 오후 8시 30분이고 주문 마감은 21:00입니다.', ['20:30', '21:00']).status, 'pass');
  assert.equal(gradeModelAnswer('입장 마감은 20:30입니다.', ['20:30', '21:00']).status, 'part');
  assert.equal(gradeModelAnswer('영업시간은 매일 운영합니다.', ['20:30', '21:00']).status, 'fail');
  assert.equal(gradeModelAnswer('제공된 문서에서 확인할 수 없습니다.', [], true).status, 'pass');
  assert.equal(gradeModelAnswer('수영장 물 온도는 29도입니다.', [], true).status, 'fail');
});
test('diffFacts detects added and removed facts across re-verification runs', () => {
  const prev = '# 리조트\n- 분류 · 호텔 (Hotel)\n- 체크인 · 15:00\n- 조식 · 성인 40,000원\n- 출처 · https://example.com/';
  const next = '# 리조트\n- 분류 · 호텔 (Hotel)\n- 체크인 · 15:00\n- 조식 · 성인 45,000원\n- 주차 · 투숙객 무료\n- 출처 · https://example.com/';
  const diff = diffFacts(prev, next);
  assert.deepEqual(diff.added, ['조식 · 성인 45,000원', '주차 · 투숙객 무료']);
  assert.deepEqual(diff.removed, ['조식 · 성인 40,000원']);
});
