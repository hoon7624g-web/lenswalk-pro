import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeCases, defaults, experiment, suggest } from '../js/engine/lab.js';
import { parseDocument } from '../js/engine/parser.js';
import { operationLabel } from '../js/engine/optimizer.js';
import { models, runPair, sampleTask, numbered } from '../js/engine/models.js';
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
test('100 distinct cases per example', () => {
  for (const preset of ['hongyuan', 'travel', 'dental', 'gunsan', 'palace']) {
    const rows = makeCases({ preset });
    assert.equal(new Set(rows.map((r) => r.question)).size, 100);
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
