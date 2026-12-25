import test from 'node:test';
import assert from 'node:assert/strict';
import './dom.js';
import { parseDocument } from '../js/engine/parser.js?v=lens6';
import { optimizeForWebforAI } from '../js/engine/optimizer.js?v=lens6';
import { explainWiki, lineOf, visibleLines } from '../js/engine/making.js?v=lens6';

const url = 'https://hotel.example.com/';
const page = (body, more = {}) => {
  const raw = '<html><head><title>바다호텔</title></head><body>' + body + '</body></html>';
  return { url, raw, format: 'HTML', size: raw.length, ...more };
};
const FRONT =
  '<header><a href="/login">로그인</a><p>객실</p><p>오시는 길</p></header><main><h1>바다호텔</h1>' +
  '<h2>수영장 운영시간</h2><p>오전 9:00 ~ 오후 6:00 (입장 마감 17:00)</p><h2>주차</h2><p>투숙객 무료 2대</p>' +
  '<p>해변 앞에 있는 호텔입니다.</p></main><footer><p>문의 02-000-1000</p><p>회사소개</p></footer>';
// A page of the same site as the reader leaves it: its rows as text, their number, and its passages.
const other = (path, body, title) => {
  const doc = { ...page(body), url: url + path };
  const parsed = parseDocument(doc);
  return {
    url: doc.url,
    title,
    checkedAt: '2026-12-25',
    text: parsed.rows.map((r) => r.text).join('\n'),
    lines: visibleLines(parsed.rows),
    passages: optimizeForWebforAI(doc, parsed).docB.entries,
  };
};
const made = (doc) => {
  const parsed = parseDocument(doc);
  const { docB } = optimizeForWebforAI(doc, parsed);
  return { parsed, docB, m: explainWiki(doc, docB) };
};
// The lines a visitor sees in the wiki, without its kind and its own address.
const wikiLines = (docB) => docB.raw.split('\n').filter((l) => /^- (?!분류 · |다른 이름 · |출처 · )/.test(l));

test('the numbers are counted from the page and from the wiki that was made', () => {
  const { parsed, docB, m } = made(page(FRONT));
  assert.deepEqual([m.places, m.pages.length, m.read], [1, 0, visibleLines(parsed.rows)]);
  assert.equal(m.count, wikiLines(docB).length);
  assert.equal(m.removed.all, m.removed.menu + m.removed.rest);
  assert.ok(m.words.includes('로그인') && m.words.includes('회사소개'));
  // What was kept from the footer is not among the words that were taken out.
  assert.ok(!m.words.some((w) => /문의/.test(w)));
  assert.match(docB.raw, /02-000-1000/);
});

test('the example shows the lines as the page prints them and the line as the wiki prints it', () => {
  const { docB, m } = made(page(FRONT));
  assert.deepEqual(m.joined.raw, ['수영장 운영시간', '오전 9:00 ~ 오후 6:00 (입장 마감 17:00)']);
  assert.equal(m.joined.line, '수영장 운영시간 · 09:00-18:00 (입장 마감 17:00)');
  assert.ok(docB.raw.includes('- ' + m.joined.line));
});

test('pages of the same site are counted line by line and named as the menu names them', () => {
  const guide = other('guide', '<main><h1>이용 안내</h1><h2>조식</h2><p>매일 07:00-10:00 (주문 마감 09:30)</p><p>반려견은 10kg 이하만 묵을 수 있습니다.</p></main>', '이용 안내 | 바다호텔');
  guide.menu = '이용 안내';
  const { parsed, docB, m } = made(page(FRONT, { external: [guide] }));
  assert.deepEqual([m.places, m.site, m.outside], [2, 2, 0]);
  assert.equal(m.read, visibleLines(parsed.rows) + guide.lines);
  assert.equal(m.count, wikiLines(docB).length);
  assert.deepEqual(m.from, { own: docB.entries.length, site: docB.external.length, outside: 0 });
  assert.deepEqual([m.cited.name, m.cited.url], ['이용 안내', guide.url]);
  assert.ok(docB.external.some((e) => lineOf(e) === m.cited.line));
  assert.equal(m.checkedAt, '2026-12-25');
});

test('facts that came without their whole page are never given a number of lines read', () => {
  const found = {
    url: 'https://guide.example.org/a',
    title: '여행 안내',
    text: '바다호텔 안내',
    passages: [{ text: '바다호텔 앞 정류장에서 공항버스를 탈 수 있습니다. 요금은 10,000원입니다.', label: '', rank: 2, type: null }],
  };
  const { m } = made(page(FRONT, { external: [found] }));
  assert.deepEqual([m.read, m.whole, m.outside, m.from.outside], [null, false, 1, 1]);
});

test('there is nothing to explain for a page the visitor brought, or for an empty wiki', () => {
  const doc = page(FRONT);
  const { docB } = made(doc);
  assert.equal(explainWiki(doc, { ...docB, supplied: true }), null);
  assert.equal(explainWiki(doc, { ...docB, entries: [], external: [] }), null);
  assert.equal(explainWiki(doc, null), null);
});
