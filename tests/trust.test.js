import test from 'node:test';
import assert from 'node:assert/strict';
import './dom.js';
import { parseDocument } from '../js/engine/parser.js?v=lens6';
import { optimizeForWebforAI } from '../js/engine/optimizer.js?v=lens6';
import { runAgentSide } from '../js/engine/agent.js?v=lens6';
import { askHundred, headline } from '../js/engine/hundred.js?v=lens6';
import { detectDynamicWidgets, WHITEPAPER_FINDINGS } from '../js/engine/whitepaper.js?v=lens6';

const read = (body, url = 'https://museum.example/') => {
  const raw = '<!doctype html><html lang="ko"><head><title>물결 박물관</title></head><body>' + body + '</body></html>';
  const docA = { url, raw, format: 'HTML', size: raw.length };
  const parsedA = parseDocument(docA);
  return { docA, parsedA, ...optimizeForWebforAI(docA, parsedA) };
};
const MAIN =
  '<main><h1>물결 박물관</h1><h2>관람 안내</h2><p>관람시간 · 화-일 10:00-18:00</p><p>관람료 · 무료</p><p>휴관일 · 매주 월요일</p><p>상설전시관 2층에서 새 전시가 열립니다.</p>';

test('an address, a phone number and a mailbox survive a footer line that ends in a copyright mark', () => {
  const { docB, profile } = read(
    MAIN + '</main><footer><p>01234 서울시 가상구 물결로 27(여울동 1가 3-6) 대표전화 02-000-4800 help@museum.example © Mulgyeol Museum.</p></footer>',
  );
  assert.equal(profile.directPhone, '02-000-4800');
  assert.match(profile.location, /물결로 27/);
  assert.match(docB.raw, /이메일 · help@museum\.example/);
  assert.doesNotMatch(docB.raw, /©/);
});

test('the registration number of a company is not taken for a phone number', () => {
  const { docB, profile } = read(MAIN + '</main><footer><p>상호: 물결 | 사업자등록번호: 000-00-00000 통신판매업신고번호: 제2020-가상-0289호 대표번호 : 02-000-4811</p></footer>');
  assert.equal(profile.directPhone, '02-000-4811');
  assert.doesNotMatch(docB.raw, /통신판매|사업자/);
});

test('a painting of a cat says nothing about bringing pets', () => {
  const ask = (line) => {
    const { docA, parsedA, docB, parsedB, profile } = read(MAIN + '<p>' + line + '</p></main>');
    return [
      runAgentSide({ armIndex: 0, doc: docA, parsed: parsedA, task: '반려동물과 함께 들어갈 수 있나요?', profile }),
      runAgentSide({ armIndex: 1, doc: docB, parsed: parsedB, task: '반려동물과 함께 들어갈 수 있나요?', profile }),
    ].map((r) => r.evidence.map((e) => e.text).join(' '));
  };
  for (const evidence of ask('화조영모, 어느 고양이의 하루')) assert.doesNotMatch(evidence, /고양이/);
  for (const evidence of ask('고양이는 이동장에 넣으면 입장 가능합니다.')) assert.match(evidence, /고양이/);
});

test('a question that carries its own answer on one line reaches the wiki', () => {
  const { docB } = read(
    MAIN +
      '<h2>자주 묻는 질문</h2><p>Q. 짐을 맡길 수 있나요? / A. 1층 보관함을 무료로 쓸 수 있습니다.</p><p>Q. 사진을 찍어도 되나요? / A. 플래시 없이 가능합니다.</p><p>Q. 유모차를 빌려 주나요? / A. 안내 데스크에서 빌려 드립니다.</p></main>',
  );
  for (const answer of ['1층 보관함', '플래시 없이', '안내 데스크에서']) assert.match(docB.raw, new RegExp('A\\. .*' + answer));
});

test('a link to a chat channel is not a widget, and the name of a menu is not an answer', () => {
  assert.deepEqual(detectDynamicWidgets('<a href="https://pf.kakao.com/_abc">카카오톡 상담</a>'), []);
  assert.deepEqual(detectDynamicWidgets('<script>Kakao.Channel.createChatButton({})</script>'), ['카카오 채팅 스크립트']);
  const { parsedA, parsedB, docB, profile } = read(
    '<header><nav><ul><li><a href="/w">웨딩</a></li><li><a href="/r">객실</a></li><li><a href="/d">다이닝</a></li></ul></nav></header>' + MAIN + '</main>',
    'https://hotel.example/',
  );
  const { items } = askHundred({ parsedA, parsedB, docB, profile, kind: 'hotel' });
  assert.equal(items.find((x) => x.q === '결혼식을 할 수 있나요?').a, null);
});

test('the figures quoted from the whitepaper are the ones it prints', () => {
  const text = JSON.stringify(WHITEPAPER_FINDINGS);
  for (const figure of ['4,396', '4,042', '11.7', '7.6']) assert.ok(text.includes(figure), figure);
});

test('who runs the place and its channels reach the wiki under their own names', () => {
  const { docB } = read(
    MAIN.replace('</main>', '') +
      '</main><footer><a href="https://www.instagram.com/mulgyeol/?hl=ko"><img alt=""></a><a href="//blog.naver.com/mulgyeol">블로그</a>' +
      '<a href="https://www.facebook.com/sharer/sharer.php?u=x">공유</a><p>가상시청 대표전화 02-000-4000 | 개인정보처리방침</p></footer>',
  );
  assert.match(docB.raw, /^- 운영 · 가상시청$/m);
  assert.match(docB.raw, /^- 블로그·SNS · 인스타그램 https:\/\/www\.instagram\.com\/mulgyeol · 블로그 https:\/\/blog\.naver\.com\/mulgyeol$/m);
  assert.doesNotMatch(docB.raw, /sharer/);
});

test('a page that lists many businesses does not claim their accounts', () => {
  const links = ['one', 'two', 'three'].map((x) => '<a href="https://www.instagram.com/' + x + '">' + x + '</a>').join('');
  assert.doesNotMatch(read(MAIN + links + '</main>').docB.raw, /instagram/);
});

test('only a wiki made from the page itself is said to have grown', () => {
  const r = (a, b) => ({ a, b, total: 100 });
  assert.equal(headline(r(18, 33), {}), '답이 적힌 질문이 18개에서 33개로 늘었습니다');
  assert.equal(headline(r(18, 33), { supplied: true }), '답이 적힌 질문은 기존 웹 18개, 비교 문서 33개입니다');
  assert.equal(headline(r(20, 18), {}), '답이 적힌 질문은 기존 웹 20개, 위키 18개입니다');
  assert.equal(headline(r(20, 20), {}), '질문 100개 중 80개는 답을 찾지 못했습니다');
});
