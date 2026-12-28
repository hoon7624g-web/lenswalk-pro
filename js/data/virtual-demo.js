// A made-up hotel for demonstrations. Its name, street, station and prices were invented for Lenswalk and
// belong to no real business. The address uses .example, which is reserved for examples, and the phone
// number has the exchange 000, which is never assigned. It holds the faults Lenswalk looks for: two
// pages that disagree, a chat widget added by script, and answers spread over other pages.

export const VIRTUAL_HOTEL_ID = 'virtual-hotel';
export const VIRTUAL_HOTEL_URL = 'https://yeouldam.example/';

const CHECKED = '2026-12-28';
const VIRTUAL_HOTEL_HTML = `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<title>호텔 여울담 | 운하 옆 도시 호텔</title>
<meta name="description" content="시연용으로 만든 가상 호텔입니다. 실제로 예약되지 않습니다.">
<style>.wrap{display:block}.nav{display:flex}</style>
</head>
<body>
<header class="gnb-header">
  <div class="gnb-inner">
    <nav class="gnb" aria-label="메인 메뉴">
      <ul>
        <li><a href="#top">여울담 소개</a></li>
        <li><a href="#rooms">머무는 방</a></li>
        <li><a href="#table">아침과 라운지</a></li>
        <li><a href="/guide">이용 규정</a></li>
        <li><a href="/location">찾아오는 길</a></li>
        <li><a href="/faq">자주 묻는 질문</a></li>
        <li><a href="#news">소식</a></li>
        <li><a href="#login">로그인</a></li>
        <li><a href="#en">EN</a></li>
      </ul>
    </nav>
  </div>
</header>
<div class="page-outer">
  <div class="page-frame">
    <div class="content-shell">
      <div class="inner-grid">
        <main id="main">
          <div class="section-wrap">
            <div class="hero-card">
              <div class="hero-copy">
                <h1>호텔 여울담 (시연용 가상 호텔)</h1>
                <p>이 페이지는 Lenswalk 시연을 위해 만든 가상의 호텔입니다. 실제 예약이나 결제는 진행되지 않습니다.</p>
                <p>오래된 창고를 고쳐 만든 운하 옆 도시 호텔입니다. 객실은 모두 54실이고, 3층부터 9층까지 있습니다.</p>
              </div>
            </div>
          </div>
          <section class="section-wrap" id="rooms">
            <div class="card-box">
              <div class="card-inner">
                <h2>객실 요금</h2>
                <div class="table-wrap">
                  <table>
                    <tr><th>객실</th><th>크기와 침대</th><th>1박 요금 (세금 포함)</th></tr>
                    <tr><td>코지 싱글</td><td>17㎡ · 슈퍼싱글 1개 · 1인</td><td>일-목 89,000원 / 금·토 109,000원</td></tr>
                    <tr><td>캐널 더블</td><td>23㎡ · 퀸 1개 · 2인</td><td>일-목 126,000원 / 금·토 158,000원</td></tr>
                    <tr><td>마루 온돌</td><td>34㎡ · 요 3채 · 최대 4인</td><td>일-목 172,000원 / 금·토 208,000원</td></tr>
                    <tr><td>로프트 스튜디오</td><td>46㎡ · 킹 1개, 소파베드 1개 · 최대 4인</td><td>일-목 246,000원 / 금·토 298,000원</td></tr>
                  </table>
                </div>
              </div>
            </div>
          </section>
          <section class="section-wrap" id="table">
            <div class="card-box">
              <div class="card-inner">
                <h2>아침과 라운지</h2>
                <div class="info-list">
                  <div class="info-item"><p>조식 운영 · 매일 06:50 - 09:40 (입장 마감 09:20) · 성인 18,500원 / 만 5세부터 12세까지 9,000원 / 만 4세 이하 무료</p></div>
                  <div class="info-item"><p>옥상 라운지 운영 · 화-일 17:00 - 23:30 (주문 마감 22:50) · 월요일 휴무 · 만 19세 이상 이용 가능</p></div>
                </div>
              </div>
            </div>
          </section>
          <section class="section-wrap" id="rules">
            <div class="card-box">
              <div class="card-inner">
                <h2>체크인과 예약</h2>
                <div class="info-list">
                  <div class="info-item"><p>체크인 / 체크아웃 · 체크인 16:00 / 체크아웃 12:00</p></div>
                  <div class="info-item"><p>예약 문의 · 직통 전화 070-000-4821 (10:00 - 19:00) · 온라인 예약은 공식 홈페이지에서 접수</p></div>
                </div>
              </div>
            </div>
          </section>
          <section class="section-wrap" id="way">
            <div class="card-box">
              <div class="card-inner">
                <h2>찾아오는 길</h2>
                <div class="info-list">
                  <div class="info-item"><p>주소 · 가상시 물결구 여울로 27</p></div>
                  <div class="info-item"><p>물빛역에서 도보 6분 거리 (3번 출구)</p></div>
                </div>
              </div>
            </div>
          </section>
        </main>
      </div>
    </div>
  </div>
</div>
<footer class="site-footer">
  <div class="footer-wrap">
    <p>호텔 여울담 (시연용 가상 호텔) · 대표전화 070-000-4800 · 사업자등록번호 000-00-00000</p>
    <p>이용약관 · 개인정보처리방침 · Copyright HOTEL YEOULDAM</p>
  </div>
</footer>
<script src="https://cdn.channel.io/plugin/ch-plugin-web.js"></script>
</body>
</html>`;

export function createVirtualHotelDoc() {
  const qa = (q, a) => ({ label: '', text: 'Q. ' + q + ' A. ' + a, rank: 2, qa: { q, a } });
  const page = (path, title, passages) => ({
    url: VIRTUAL_HOTEL_URL + path,
    title,
    checkedAt: CHECKED,
    text: '호텔 여울담 ' + title + '\n' + passages.map((p) => p.text).join('\n'),
    passages,
  });
  return {
    url: VIRTUAL_HOTEL_URL,
    raw: VIRTUAL_HOTEL_HTML,
    size: new TextEncoder().encode(VIRTUAL_HOTEL_HTML).length,
    format: 'HTML',
    via: 'Lenswalk 시연용 가상 호텔',
    checkedAt: CHECKED,
    live: false,
    virtualDemo: true,
    external: [
      page('guide', '이용 규정', [
        { label: '주차', text: '기계식 주차장 38대, 객실당 1대 무료, SUV와 승합차는 옆 공영주차장 이용 (1박 8,000원)', rank: 1, type: 'parking' },
        { label: '취소 및 환불', text: '체크인 3일 전 18:00까지 무료 취소, 2일 전 30%, 하루 전 70%, 당일 취소 환불 불가', rank: 1, type: 'cancel' },
        { label: '반려동물 규정', text: '마루 온돌에서만 5kg 이하 2마리까지 동반 가능 (1박 40,000원 추가, 예방접종 증명 필요)', rank: 1, type: null },
        { label: '운동실', text: '24시간 이용 가능, 만 16세 이상, 투숙객 무료', rank: 2, type: null },
        { label: '흡연', text: '모든 객실 금연, 건물 바깥 흡연 구역 이용', rank: 2, type: null },
        { label: '결제', text: '신용카드와 간편결제 가능, 체크인할 때 보증금 없음', rank: 2, type: null },
      ]),
      page('location', '오시는 길', [
        { label: '물빛역 도보', text: '물빛역에서 도보 16분', rank: 1, type: 'place' },
        { label: '셔틀 차량', text: '주말에만 물빛역 3번 출구에서 11:20, 15:40, 18:05 출발 (전날까지 전화 예약)', rank: 2, type: 'place' },
      ]),
      page('faq', '자주 묻는 질문', [
        qa('체크아웃을 늦출 수 있나요?', '14:00까지 가능하며 25,000원을 더 받습니다. 전날까지 전화로 알려 주세요.'),
        qa('체크인 전에 짐을 맡길 수 있나요?', '도착한 날 아침부터 프런트에 무료로 맡길 수 있습니다.'),
        qa('아기 침대를 빌릴 수 있나요?', '무료로 빌려드립니다. 모두 3개라 예약할 때 함께 신청해 주세요.'),
        qa('객실에서 와이파이를 쓸 수 있나요?', '모든 객실과 로비에서 무료로 쓸 수 있습니다.'),
      ]),
    ],
  };
}
