// Public-safe Virtual Hotel Demo ("호텔 솔빛") — zero real-brand consent risk
// Benchmarked from lens.webforai.kr's virtual hotel approach so sales/public demos can safely
// showcase 5-Gate diagnostics, dynamic widget detection, intra-site numeric conflicts,
// 100-Q coverage, "공식 자료에 없음", Token Density Grid, DOM Depth Spectrum, and Topic ZIP.

export const VIRTUAL_HOTEL_URL = 'https://solbit-demo.webforai.kr/';

const VIRTUAL_HOTEL_HTML = `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<title>호텔 솔빛 | 강릉 해변 부티크 호텔</title>
<meta name="description" content="WebforAI 공개 시연용 가상 호텔입니다. 실제 예약은 진행되지 않습니다.">
<style>.wrap{display:block}.nav{display:flex}</style>
</head>
<body>
<header class="gnb-header">
  <div class="gnb-inner">
    <nav class="gnb" aria-label="메인 메뉴">
      <ul>
        <li><a href="#top">호텔 솔빛</a></li>
        <li><a href="#rooms">객실 안내</a></li>
        <li><a href="#dining">다이닝</a></li>
        <li><a href="#facility">부대시설</a></li>
        <li><a href="#offers">패키지</a></li>
        <li><a href="#guide">이용안내</a></li>
        <li><a href="#location">오시는 길</a></li>
        <li><a href="#reserve">예약확인</a></li>
        <li><a href="#login">로그인</a></li>
        <li><a href="#join">회원가입</a></li>
        <li><a href="#kr">KR</a></li>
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
                <h1>호텔 솔빛 (공개 시연용 가상 호텔)</h1>
                <p>이 페이지는 WebforAI 공개 시연을 위해 만든 가상의 호텔입니다. 실제 예약이나 결제는 진행되지 않습니다.</p>
                <p>강릉 소나무 숲과 동해 바다 사이에 자리한 32객실 규모의 부티크 호텔입니다.</p>
              </div>
            </div>
          </div>
          <section class="section-wrap" id="rooms">
            <div class="card-box">
              <div class="card-inner">
                <h2>객실 요금 및 규모</h2>
                <div class="table-wrap">
                  <table>
                    <tr><th>객실 유형</th><th>면적 · 침대</th><th>주중 · 주말 요금 (부가세 포함)</th></tr>
                    <tr><td>스탠다드 더블</td><td>28㎡ · 퀸 1개 · 기준 2인 / 최대 2인</td><td>주중 140,000원 / 주말 180,000원</td></tr>
                    <tr><td>디럭스 트윈</td><td>33㎡ · 싱글 2개 · 기준 2인 / 최대 3인</td><td>주중 165,000원 / 주말 215,000원</td></tr>
                    <tr><td>디럭스 오션 스위트</td><td>46㎡ · 킹 1개 · 기준 2인 / 최대 4인</td><td>주중 260,000원 / 주말 340,000원</td></tr>
                    <tr><td>패밀리 스위트</td><td>58㎡ · 킹 1개 + 퀸 1개 · 기준 4인 / 최대 5인</td><td>주중 310,000원 / 주말 390,000원</td></tr>
                  </table>
                </div>
              </div>
            </div>
          </section>
          <section class="section-wrap" id="dining">
            <div class="card-box">
              <div class="card-inner">
                <h2>조식 식당 및 라운지</h2>
                <div class="info-list">
                  <div class="info-item"><p>조식 운영 · 매일 07:30 - 10:00 (입장 마감 09:30) · 성인 24,000원 / 어린이(37개월~초등학생) 12,000원</p></div>
                  <div class="info-item"><p>사우나 운영 · 매일 06:30 - 21:30 · 매월 둘째 주 화요일 정기 휴무 · 만 13세 이상 이용 가능</p></div>
                  <div class="info-item"><p><a href="https://solbit-demo.webforai.kr/files/dining-menu-2026.pdf">다이닝 코스·요금 메뉴판 전체 보기 (PDF)</a></p></div>
                </div>
              </div>
            </div>
          </section>
          <section class="section-wrap" id="guide">
            <div class="card-box">
              <div class="card-inner">
                <h2>이용 및 예약 규정</h2>
                <div class="info-list">
                  <div class="info-item"><p>체크인 / 체크아웃 · 체크인 15:00 / 체크아웃 11:00</p></div>
                  <div class="info-item"><p>주차 안내 · 객실당 1대 무료 주차, 추가 차량 1박 10,000원, 전기차 충전기 4대</p></div>
                  <div class="info-item"><p>취소 및 환불 · 체크인 7일 전까지 100% 환불, 3일 전까지 50% 환불, 당일 취소 환불 불가</p></div>
                  <div class="info-item"><p>반려동물 규정 · 디럭스 트윈 객실에 한해 8kg 이하 1마리 동반 가능 (1박 30,000원 추가)</p></div>
                  <div class="info-item"><p>예약 문의 · 직통 전화 033-180-2260 (09:00 - 21:00) · 온라인 예약은 공식 홈페이지에서 접수</p></div>
                  <div class="info-item"><p>주소 · 강원특별자치도 강릉시 해안로 412 · 강릉역에서 도보 15분 거리</p></div>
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
    <p>호텔 솔빛 (WebforAI 가상 시연 사이트) · 대표전화 033-180-0000 · 사업자등록번호 000-00-00000</p>
    <p>이용약관 · 개인정보처리방침 · 이메일무단수집거부 · 사이트맵 · Copyright HOTEL SOLBIT</p>
  </div>
</footer>
<script src="https://cdn.channel.io/plugin/ch-plugin-web.js"></script>
</body>
</html>`;

export function createVirtualHotelDoc() {
  return {
    url: VIRTUAL_HOTEL_URL,
    raw: VIRTUAL_HOTEL_HTML,
    size: new TextEncoder().encode(VIRTUAL_HOTEL_HTML).length,
    format: 'HTML',
    via: 'WebforAI 공개 시연용 가상 호텔',
    checkedAt: '2026-12-28',
    live: false,
    virtualDemo: true,
    external: [
      {
        url: 'https://solbit-demo.webforai.kr/location',
        title: '오시는 길',
        checkedAt: '2026-12-28',
        text: '호텔 솔빛 오시는 길 강릉역에서 도보 25분 셔틀버스 하루 3회 운행',
        passages: [
          { label: '강릉역 도보', text: '강릉역에서 도보 25분 (무료 셔틀버스 09:10 · 13:40 · 17:50 사전 예약)', rank: 1, type: 'place' },
        ],
      },
      {
        url: 'https://solbit-demo.webforai.kr/faq',
        title: '자주 묻는 질문',
        checkedAt: '2026-12-28',
        text: '호텔 솔빛 FAQ 얼리 체크인 레이트 체크아웃',
        passages: [
          {
            label: '체크아웃 연장',
            text: 'Q. 체크아웃을 늦출 수 있나요? A. 13:00까지 시간당 22,000원이며 당일 객실 상황에 따라 가능합니다.',
            rank: 2,
            qa: {
              q: '체크아웃을 늦출 수 있나요?',
              a: '13:00까지 시간당 22,000원이며 당일 객실 상황에 따라 가능합니다.',
            },
          },
        ],
      },
    ],
  };
}
