import test from 'node:test';
import assert from 'node:assert/strict';
import { parseDocument } from '../js/engine/parser.js?v=lens6';
import { optimizeForWebforAI } from '../js/engine/optimizer.js?v=lens6';
import { runAgentSide } from '../js/engine/agent.js?v=lens6';
import { isBlockedPage } from '../js/engine/blocked.js';
import { MODELS, inputUsd } from '../js/engine/tokenizer.js?v=lens6';

// Made-up businesses. No name, price or rule here belongs to a real one.
const site = (lines) => {
  const raw = lines.join('\n');
  const doc = { url: 'https://sample.example.com/', raw, format: 'Markdown', size: raw.length };
  const { docB, parsedB, profile } = optimizeForWebforAI(doc, parseDocument(doc));
  return (task) => runAgentSide({ armIndex: 1, doc: docB, parsed: parsedB, task, profile });
};
const resort = site([
  '# 솔빛 리조트',
  '- 대표 전화 · 02-100-2000',
  '- 달빛 뷔페 점심 요금 · 월-금 성인 40,000원, 어린이 20,000원. 주말·공휴일 성인 50,000원, 어린이 30,000원',
  '- 달빛 뷔페 저녁 요금 · 월-금 성인 60,000원, 어린이 35,000원. 주말·공휴일 성인 70,000원, 어린이 45,000원',
  '- 숲속 식당 운영시간 · 수-일 12:00-21:00 (입장 마감 20:00). 월·화요일 휴무',
  '- 바다 라운지 운영시간 · 매일 18:00-23:00 (입장 마감 22:00)',
  '- 숲속 식당 입장 제한 · 8세 미만 입장 불가',
  '- 헬스장 이용 안내 · 만 15세 미만은 보호자가 있어도 이용 불가',
  '- 수영장 이용 안내 · 만 9세 미만은 보호자 동반 필수',
  '- 마사지 · 60분 90,000원 (사전 예약)',
  '- 엑스트라 베드 · 1박 50,000원',
  '- 주차 · 투숙객 무료',
]);

test('a total uses the price of the asked day, or shows every condition', () => {
  assert.match(resort('달빛 뷔페 토요일 저녁 성인 2명 어린이 1명 총 얼마예요?').answer, /185,000원입니다/);
  assert.match(resort('달빛 뷔페 평일 점심 성인 3명이면 얼마예요?').answer, /120,000원입니다/);
  const both = resort('달빛 뷔페 점심 성인 2명 얼마예요?');
  assert.match(both.answer, /조건에 따라 합계가 다릅니다.*80,000원.*100,000원/);
});

test('everyone who is named is in the total', () => {
  assert.match(resort('토요일 점심 달빛 뷔페 어른 두 명이랑 초등학생 한 명이면 얼마예요?').answer, /130,000원입니다/);
  for (const q of ['토요일 점심 달빛 뷔페 어른 2명이랑 고등학생 1명 얼마예요?', '토요일 점심 달빛 뷔페 어른 2명이랑 아기까지 얼마예요?'])
    assert.notEqual(resort(q).method, '인원별 요금 계산', q);
});

test('a closing day comes before any cutoff, for the asked place only', () => {
  const closed = resort('월요일 저녁 7시에 숲속 식당 입장 가능한가요?');
  assert.match(closed.answer, /월요일은 휴무일/);
  assert.doesNotMatch(closed.answer, /남습니다/);
  assert.match(resort('수요일 저녁 8시 30분에 숲속 식당 입장 가능한가요?').answer, /마감은 20:00.*30분 늦어/);
  assert.doesNotMatch(resort('월요일 저녁 7시에 바다 라운지 입장 가능한가요?').answer, /휴무/);
});

test('an exception to a closing day is not overlooked', () => {
  const camp = site(['# 하늘 캠핑장', '- 정기 휴장 · 매주 화요일 (7월·8월은 휴장 없음)', '- 예약 · 전화 예약']);
  assert.match(camp('10월 화요일에 문 여나요?').answer, /휴장일/);
  assert.doesNotMatch(camp('7월 화요일에 문 여나요?').answer, /휴장일로 안내/);
  assert.match(camp('화요일에 문 여나요?').answer, /휴장일로 안내.*예외.*7월·8월/);
  const clinic = site(['# 하늘의원', '- 진료 안내 · 월·화·금 오전 10시~오후 7시, 토요일은 오전 10시~오후 2시에 진료하고 수요일·일요일은 휴진입니다.']);
  assert.doesNotMatch(clinic('토요일에 진료하나요?').answer, /휴진일로/);
  const museum = site(['# 하늘 박물관', '- 휴관 · 매월 첫째 주 월요일 휴관', '- 관람시간 · 10:00-18:00']);
  assert.doesNotMatch(museum('월요일에 관람할 수 있나요?').answer, /휴관일로/);
});

test('an age rule is read to its end and belongs to one place', () => {
  assert.match(resort('10살 아이랑 헬스장 이용 가능한가요?').answer, /보호자가 있어도 이용할 수 없습니다/);
  assert.match(resort('8살 아이 혼자 수영장에 보내도 되나요?').answer, /보호자 동반이 필요/);
  assert.match(resort('7살 아이 숲속 식당에 데려가도 되나요?').answer, /이용할 수 없습니다/);
  // The lounge has no age rule, so the rule of another place must not be used.
  const lounge = resort('5살 아이 바다 라운지에 데려가도 되나요?');
  assert.notEqual(lounge.method, '연령 조건 검증');
  assert.ok(lounge.evidence.every((e) => !/세 미만/.test(e.text)));
  // One line can hold the rules of two places.
  const gym = site(['# 하늘 체육관', '- 어린이 수영 · 만 9세 미만은 보호자 동반 필수 / 헬스장 · 만 15세 미만은 보호자가 있어도 이용 불가']);
  assert.doesNotMatch(gym('8살 아이 수영장 이용 가능한가요?').answer, /15세/);
});

test('an unknown verb is no reason to refuse, a missing thing is', () => {
  for (const q of ['마사지 있나요?', '마사지 받을 수 있나요?', '마사지 진행하나요?'])
    assert.match(resort(q).evidence[0]?.text || '', /마사지/, q);
  assert.match(resort('숲속 식당 수요일 저녁 7시 반에 입장할 수 있을까?').answer, /마감은 20:00.*30분 남습니다/);
  assert.match(resort('침대 하나 더 놓을 수 있어요?').evidence[0].text, /엑스트라 베드/);
  for (const q of ['네일아트 받을 수 있나요?', '아기 침대 빌릴 수 있나요?', '룸서비스 되나요?', '전기차 충전할 수 있나요?'])
    assert.equal(resort(q).evidence.length, 0, q);
});

test('without a firm answer the unknown word is named and the closest rows are offered, not cited', () => {
  const r = resort('숲속 식당 상차림 예약 되나요?');
  assert.equal(r.method, '근거 부족');
  assert.equal(r.evidence.length, 0);
  assert.match(r.answer, /‘상차림’ 표현을 문서에서 찾지 못해 답을 확정하지 않았습니다/);
  assert.match(r.answer, /가까운 구절 \(답이 아닐 수 있음\)/);
  assert.ok(r.near.length && r.near.every((x) => /숲속 식당/.test(x.text)));
  // Nothing close: no rows are made up, and the unknown words are still named.
  const none = resort('유심 로밍 챙겨주나요?');
  assert.deepEqual([none.evidence.length, none.near.length], [0, 0]);
  assert.equal(none.answer, '질문의 ‘유심’, ‘로밍’ 표현을 문서에서 찾지 못해 답을 확정하지 않았습니다.');
});

test('the purpose of a visit is a detail, the thing that is asked for is not', () => {
  const hall = site(['# 솔빛 한식당', '- 예약 전화 · 02-300-4000', '- 복장 · 슬리퍼와 운동복 차림은 입장 제한', '- 룸 · 8인실 3개', '- 영업시간 · 매일 11:30-21:00']);
  const r = hall('상견례 모임 시 예약 전화번호와 복장 규정을 알려 주세요.');
  assert.match(r.answer, /02-300-4000/);
  assert.match(r.answer, /슬리퍼/);
  assert.match(r.answer, /‘상견례’, ‘모임’에 대한 별도 안내는 문서에 없습니다/);
  // Asked for itself, it is still missing. So is any other unknown condition.
  assert.equal(hall('상견례 코스가 있나요?').evidence.length, 0);
  assert.equal(hall('반려견 동반 시 룸을 쓸 수 있나요?').evidence.length, 0);
});

test('a question about several things keeps the phone number and drops an invitation to ask', () => {
  const clinic = site([
    '# 하늘치과', '- 안내 · 하늘치과 AI 도우미입니다. 대표원장 약력, 주차, 전화 상담 무엇이든 물어보세요.', '- 전화 · 02-500-6000',
    '- 의료진 · 홍길동 대표원장, 통합치의학과 전문의', '- 주차 · 건물 지하 2시간 무료', '- 주차 안내 · 만차 시 옆 건물 주차장 이용',
  ]);
  const r = clinic('대표원장님 성함과 전화번호, 주차 가능 여부를 알려 주세요.');
  for (const part of [/홍길동/, /02-500-6000/, /지하 2시간 무료/]) assert.match(r.answer, part);
  assert.doesNotMatch(r.evidence[0].text, /물어보세요/);
  // The particle is not shown as part of an unknown word.
  assert.match(clinic('스케일링과 주차 되나요?').answer, /‘스케일링’/);
});

test('a question about the hour is answered by a row that has one', () => {
  const deli = site(['# 솔빛 호텔', '- 델리 주차 · 이용객 1시간 무료', '- 델리 위치 · 1층 로비 옆', '- 델리 운영시간 · 일-목 08:00-21:00, 금-토 08:00-22:00', '- 체크인 · 15:00부터', '- 체크아웃 · 12:00까지', '- 객실 · 스탠다드 룸 40㎡']);
  assert.match(deli('불금에 델리 몇 시까지 해요?').evidence[0].text, /22:00/);
  assert.match(deli('방은 몇 시부터 들어갈 수 있나요?').evidence[0].text, /체크인/);
  assert.match(deli('방은 몇 시까지 비워야 하나요?').evidence[0].text, /체크아웃/);
  const tour = site(['# 온천 여행 상품', '- 특가 · 지금 예약하면 7% 할인, 선착순 마감', '- 상품가격 · 성인 1,000,000원']);
  assert.equal(tour('온천 여행 상품 이용 시간과 마감 시각은 언제인가요?').evidence.length, 0);
});

test('everyday wording of seats, calls and meal times is understood', () => {
  const diner = site(['# 달빛 식당', '- 좌석 · 총 90석', '- 직통 전화 · 02-700-8000', '- 위치 · 지하철 2호선 출구에서 도보 3분', '- 점심 · 매일 11:30-14:30 (입장 마감 13:30, 주문 마감 14:00)', '- 저녁 · 매일 17:30-21:30 (입장 마감 20:30, 주문 마감 21:00)']);
  assert.match(diner('몇 명까지 앉을 수 있어요?').evidence[0].text, /90석/);
  assert.match(diner('자리 문의하려면 어디로 걸어야 하죠?').evidence[0].text, /02-700-8000/);
  assert.match(diner('역에서 걸어서 얼마나 걸려요?').evidence[0].text, /도보 3분/);
  assert.match(diner('점심에 2시 10분쯤 가면 주문 받아 주나요?').answer, /마감은 14:00.*10분 늦어/);
  assert.match(diner('저녁에 8시쯤 가도 되나요?').answer, /마감은 20:30.*30분 남습니다/);
});

test('a noun that ends like a verb is still a thing the document has to mention', () => {
  const papers = '안내서 계약서 확인서 진단서 청구서 소견서 동의서 신청서 견적서 설명서 증명서 명세서 보증서'.split(' ');
  const stores = '창고 냉장고 비고 광고 재고 금고 연고 중고'.split(' ');
  const machines = '주차기 충전기 정수기 공기청정기 세탁기 건조기 드라이기 가습기 안마기 복사기 발권기 자판기 보청기 유축기 소독기'.split(' ');
  const others = '영수증 반지 휴지 돼지 강아지 집게 샤워 투어 장어 필러 컬러 사이다 바구니'.split(' ');
  const ask = [(n) => n + ' 있나요?', (n) => n + ' 좀 받을 수 있나요?', (n) => '숲속 식당에 ' + n + ' 있어요?', (n) => n + '도 되나요?', (n) => '헬스장에서 ' + n + ' 빌려주나요?'];
  for (const n of [...papers, ...stores, ...machines, ...others]) for (const q of ask) assert.equal(resort(q(n)).evidence.length, 0, q(n));
});

test('a paper or a machine that the document has is found, with or without a particle', () => {
  const clinic = site([
    '# 솔빛의원', '- 안내 · 예약 확인과 접수는 1층', '- 진단서 발급 · 1통 10,000원', '- 진료 확인서 · 1통 3,000원', '- 이용 안내서 · 접수대에 비치',
    '- 보관 창고 · 지하 1층', '- 전기차 충전기 · 지하 2층 4대', '- 정수기 · 각 층 복도', '- 영수증 재발급 · 접수대에서 무료',
  ]);
  for (const [q, want] of [
    ['진단서 떼려면 얼마예요?', /진단서/], ['진단서는 얼마인가요?', /진단서/], ['확인서도 있나요?', /확인서/], ['안내서를 받고 싶어요', /안내서/],
    ['창고가 어디예요?', /창고/], ['충전기 몇 대 있나요?', /충전기/], ['정수기는 어디 있어요?', /정수기/], ['영수증 다시 받을 수 있나요?', /영수증/],
  ])
    assert.match(clinic(q).evidence[0]?.text || '', want, q);
});

test('a verb or an adverb the rules have never seen is no reason to refuse', () => {
  for (const [q, want] of [
    ['엑스트라 베드 하나 끼워 넣으면 얼마예요?', /엑스트라 베드/], ['마사지 미루고 싶으면 예약을 바꿔야 하나요?', /마사지/], ['주차는 그냥 무료예요?', /주차/],
    ['마사지는 떠나기 전에 받아도 돼요?', /마사지/], ['주차 맡겨 놓고 놀러 가도 되나요?', /주차/], ['바다 라운지 몇 시부터 여는지랑 언제 닫는지 궁금해요', /바다 라운지 운영시간/],
  ])
    assert.match(resort(q).evidence[0]?.text || '', want, q);
});

test('a verb that was left out is named, and alone it finds nothing', () => {
  const r = resort('마사지 미루고 싶은 날은 어떻게 해요?');
  assert.match(r.answer, /‘미루고’의 뜻은 반영하지 않고 찾은 결과입니다/);
  assert.doesNotMatch(resort('마사지 얼마예요?').answer, /반영하지 않고/);
  // Nothing in this question names a thing the document knows.
  assert.equal(resort('떠나기 전에 뭉쳐서 섞여 있으면 얼마예요?').evidence.length, 0);
  // The noun in front of a verb still counts.
  for (const q of ['유모차 끌고 숲속 식당 가도 되나요?', '숲속 식당에서 케이크 꺼내 먹어도 되나요?', '헬스장에서 금식해야 하나요?'])
    assert.equal(resort(q).evidence.length, 0, q);
});

test('the notice of a bot wall is not taken for the page', () => {
  const wall = (title) =>
    `<html><head><noscript><title>${title}</title></noscript></head><body><h1>Pardon Our Interruption</h1><p>As you were browsing something about your browser made us think you were a bot.</p></body></html>`;
  assert.ok(isBlockedPage(wall('Pardon Our Interruption')));
  assert.ok(isBlockedPage(wall('')));
  assert.ok(isBlockedPage('Title: Just a moment...\n\nMarkdown Content:\nVerify you are human'));
  assert.ok(isBlockedPage('<title>안내</title><p>비정상적인 접근이 감지되어 이용이 제한되었습니다.</p>'));
  const article = '<title>봇 차단 안내</title><p>' + '방문자에게 verify you are human 문구를 보여 주는 방법을 설명합니다. '.repeat(80) + '</p>';
  assert.equal(isBlockedPage(article), false);
  assert.equal(isBlockedPage('<title>솔빛 리조트</title><p>체크인 15:00</p>'), false);
  const start = performance.now();
  isBlockedPage('made us think you were a bot' + '<svg'.repeat(1_000_000));
  assert.ok(performance.now() - start < 1000);
});

test('Haiku 5.5 uses its published input price, higher for prompts over 100K tokens', () => {
  const haiku = MODELS.find((m) => m.id === 'claude');
  assert.equal(inputUsd(haiku, 100_000).toFixed(6), '0.010000');
  assert.equal(inputUsd(haiku, 200_000).toFixed(6), '0.100000');
});
