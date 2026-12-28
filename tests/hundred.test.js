import test from 'node:test';
import assert from 'node:assert/strict';
import './dom.js';
import { parseDocument } from '../js/engine/parser.js?v=lens6';
import { optimizeForWebforAI } from '../js/engine/optimizer.js?v=lens6';
import { askHundred, kindOf } from '../js/engine/hundred.js?v=lens6';
import { KINDS, questionsFor } from '../js/data/hundred.js?v=lens6';

const url = 'https://sea.example.com/';
const page = (body, title = '바다호텔') => {
  const raw = '<html><head><title>' + title + '</title></head><body>' + body + '</body></html>';
  return { url, raw, format: 'HTML', size: raw.length };
};
const parse = (body, title) => parseDocument(page(body, title));
// Both sides hold the same page unless a second one is given: what the rule says has to be the same.
const ask = (body, { other = body, kind = 'hotel', docB = {} } = {}) =>
  askHundred({ parsedA: parse(body), parsedB: parse(other), docB, profile: { name: '바다호텔' }, kind });
const answer = (body, q, kind) => {
  const r = ask(body, { kind });
  const item = r.items.find((x) => x.q === q);
  assert.ok(item, '질문 없음: ' + q);
  assert.equal(item.a?.text, item.b?.text);
  return item.a?.text ?? null;
};

test('every kind of business has its own hundred questions, none asked twice', () => {
  for (const kind of Object.keys(KINDS)) {
    const list = questionsFor(kind);
    assert.equal(list.length, kind === 'any' ? 30 : 100, kind);
    assert.equal(new Set(list.map((x) => x.q)).size, list.length, kind);
    assert.ok(list.every((x) => x.group && x.about instanceof RegExp), kind);
  }
  assert.ok(ask('<p>체크인 15:00</p>', { kind: '없는 업종' }).total === 100);
});

test('the kind of business comes from the name first, then from its text', () => {
  const kind = (title, body = '<p>안내</p>', profile = {}) => kindOf(parse(body, title), { name: title, ...profile });
  assert.equal(kind('바다 풀빌라 펜션'), 'villa');
  assert.equal(kind('하늘치과의원'), 'clinic');
  assert.equal(kind('바다호텔'), 'hotel');
  assert.equal(kind('숲커피 로스터스'), 'cafe');
  assert.equal(kind('시립미술관'), 'sight');
  assert.equal(kind('푸른회사'), 'any');
  assert.equal(kind('푸른집', '<p>안내</p>', { schemaType: 'Restaurant' }), 'dining');
});

test('a value next to its name is an answer, a name alone is not', () => {
  assert.match(answer('<main><p>체크인 15:00 / 체크아웃 11:00</p></main>', '체크인은 몇 시부터인가요?'), /15:00/);
  assert.equal(answer('<main><p>체크인 안내</p></main>', '체크인은 몇 시부터인가요?'), null);
  // A heading speaks for the line below it.
  assert.match(answer('<main><h2>체크인</h2><p>15:00부터</p></main>', '체크인은 몇 시부터인가요?'), /체크인 · 15:00부터/);
  // A menu can say that something is there, never what it costs or when it opens.
  assert.equal(answer('<nav><a href="/a">체크인 15:00</a></nav><main><p>안내</p></main>', '체크인은 몇 시부터인가요?'), null);
});

test('a question without its answer, legal text and search words are not answers', () => {
  assert.equal(answer('<main><p>주차 요금은 무료인가요?</p></main>', '주차할 수 있나요?'), null);
  assert.match(answer('<main><p>Q. 주차할 수 있나요? A. 투숙객은 무료로 이용할 수 있습니다.</p></main>', '주차할 수 있나요?'), /무료/);
  assert.equal(answer('<main><p>제3조 회원의 개인정보 수집 항목: 이메일 room@example.com</p></main>', '이메일로 문의할 수 있나요?'), null);
  assert.equal(
    answer('<main><p>바다호텔, 강릉호텔, 속초호텔, 가족호텔, 조식호텔, 온천호텔, 수영장호텔, 펫호텔, 주차호텔, 스파호텔</p></main>', '조식이 나오나요?'),
    null,
  );
});

test('words that only look like the subject are ruled out', () => {
  assert.equal(answer('<main><p>토요일</p><p>공휴일/일요일</p></main>', '토요일에도 진료하나요?', 'clinic'), null);
  assert.match(answer('<main><p>토요일 09:30 ~ 13:00</p></main>', '토요일에도 진료하나요?', 'clinic'), /09:30/);
  assert.equal(answer('<main><p>만 19세 생일이 지난 분만 투숙할 수 있습니다.</p></main>', '생일이나 기념일 준비를 도와주나요?'), null);
  // The price of a room that includes breakfast is not the price of the breakfast.
  assert.equal(answer('<main><h2>Standard Rate (Room + 조식)</h2><p>407,000원</p></main>', '조식은 얼마인가요?'), null);
});

test('lines the wiki joined are read apart, so distance counts the same on both sides', () => {
  const apart = '<main><p>조식 뷔페</p><p>객실 냉장고</p><p>전망대 입장료 9,000원</p></main>';
  const joined = '<main><p>안내 · 조식 뷔페 / 객실 냉장고 / 전망대 입장료 9,000원</p></main>';
  const r = ask(apart, { other: joined });
  const price = r.items.find((x) => x.q === '조식은 얼마인가요?');
  assert.deepEqual([price.a, price.b], [null, null]);
});

// The page is whatever address a visitor types in, so no text on it may freeze the browser.
test('hostile text is read in time and only up to a limit', () => {
  assert.match(answer('<main><p>강원도 바다시 해변동 파도로 12</p></main>', '주소가 어떻게 되나요?'), /파도로 12/);
  const units = ['구', '시도군구', '역', '구 ', '동로길', '1', '1,', '1:', '10:00 ', '월·', '- ', '.', '(', '( / ', ' / ', 'A. ', '? ', 'a, ', '  '];
  const rows = units.flatMap((unit) => ['', '사', '로 1', '!'].map((end) => unit.repeat(Math.ceil(50000 / unit.length)) + end));
  const doc = (texts) => ({ rows: texts.map((text, i) => ({ id: i, kind: '본문', zone: 'main', text })), telemetry: {} });
  const run = (texts, kind) => askHundred({ parsedA: doc(texts), parsedB: doc(texts), docB: {}, profile: {}, kind });
  for (const text of rows) {
    const start = performance.now();
    assert.equal(run([text], 'hotel').whole, true);
    const ms = performance.now() - start;
    assert.ok(ms < 3000, JSON.stringify(text.slice(0, 6) + '…' + text.slice(-3)) + ' ' + Math.round(ms) + 'ms');
  }
  // Everything after the limit is left out, on both sides, and the result says so.
  const long = run(['가 '.repeat(200000), '체크인 15:00'], 'hotel');
  assert.deepEqual([long.whole, long.a, long.b], [false, 0, 0]);
  // A long line is cut into pieces, not cut off.
  assert.match(run(['안내 '.repeat(3000) + '체크인 15:00'], 'hotel').items[0].a.text, /체크인 15:00/);
});

test('the counts add up and an answer from another page names it', () => {
  // Another page of the same site, in the shape the reader leaves it.
  const sub = { ...page('<main><h1>이용 안내</h1><h2>체크인</h2><p>15:00부터</p></main>', '이용 안내 | 바다호텔'), url: url + 'policy' };
  const subParsed = parseDocument(sub);
  const external = [
    {
      url: sub.url,
      title: '이용 안내 | 바다호텔',
      checkedAt: '2026-12-25',
      text: subParsed.rows.map((r) => r.text).join('\n'),
      passages: optimizeForWebforAI(sub, subParsed).docB.entries,
    },
  ];
  const doc = { ...page('<main><h1>바다호텔</h1><p>주차 무료</p></main>'), external };
  const parsedA = parseDocument(doc);
  const { docB, parsedB, profile } = optimizeForWebforAI(doc, parsedA);
  const r = askHundred({ parsedA, parsedB, docB, profile, kind: 'hotel' });
  assert.equal(r.total, 100);
  assert.equal(r.a, r.both + r.lost);
  assert.equal(r.b, r.both + r.gained);
  const checkin = r.items.find((x) => x.q === '체크인은 몇 시부터인가요?');
  assert.equal(checkin.a, null);
  assert.match(checkin.b.text, /15:00/);
  assert.deepEqual([r.places, checkin.b.source.url, checkin.b.source.name], [2, sub.url, '이용 안내']);
  const empty = ask('');
  assert.deepEqual([empty.a, empty.b, empty.places], [0, 0, 1]);
});
