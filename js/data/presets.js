import { examples } from './walkthroughs.js?v=lens6';

// Curated Real-World Executive Presets grounded in actual AIO2O & WebforAI benchmarks.
// Every preset supplies real HTML structure so the exact same live parser, WebforAI optimizer,
// tokenizer, readability auditor, and AI agent engine run dynamically in the browser.

const HONGYUAN_HTML = `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<title>더 그레이트 홍연 | 조선 팰리스</title>
<meta name="viewport" content="width=device-width, initial-scale=1, user-scalable=no">
<meta name="keywords" content="홍연, 더그레이트홍연, 조선팰리스홍연, 조선팰리스더그레이트홍연, 강남중식당">
<meta name="description" content="붉은 실로 맺어지는 영원한 인연, 홍연. 더 그레이트 홍연은 소중한 인연이 이어지는 광동식 파인 다이닝 공간입니다. 품격이 느껴지는 호사로운 공간에서 진귀한 재료의 광동식 중화요리를 즐겨보세요.">
<meta property="og:title" content="더 그레이트 홍연 | 조선 팰리스">
<meta property="og:description" content="붉은 실로 맺어지는 영원한 인연, 홍연. 더 그레이트 홍연은 소중한 인연이 이어지는 광동식 파인 다이닝 공간입니다.">
<meta property="og:url" content="https://jpg.josunhotel.com/dining/HongYuan.do">
<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": "https://www.josunhotel.com/#organization",
      "name": "조선호텔앤리조트",
      "url": "https://www.josunhotel.com/"
    },
    {
      "@type": "Hotel",
      "@id": "https://jpg.josunhotel.com/main.do#hotel",
      "name": "조선 팰리스 서울 강남",
      "telephone": "+82-2-727-7200",
      "address": {
        "@type": "PostalAddress",
        "streetAddress": "테헤란로 231 조선 팰리스(센터필드 웨스트 타워)",
        "addressLocality": "강남구",
        "addressRegion": "서울특별시",
        "postalCode": "06142",
        "addressCountry": "KR"
      }
    },
    {
      "@id": "https://jpg.josunhotel.com/dining/HongYuan.do#primary",
      "@type": "Restaurant",
      "name": "Hong Yuan",
      "url": "https://jpg.josunhotel.com/dining/HongYuan.do",
      "containedInPlace": { "@id": "https://jpg.josunhotel.com/main.do#hotel" }
    }
  ]
}
</script>
</head>
<body>
<header>
  <nav aria-label="글로벌 호텔 메뉴">
    <a href="#main">본문 바로가기</a>
    <a href="#">JOSUN HOTELS &amp; RESORTS</a>
    <a href="#">호텔찾기</a><a href="#">상품찾기</a>
    <a href="#">KR</a><a href="#">EN</a><a href="#">CN</a><a href="#">JP</a>
    <a href="#">로그인</a><a href="#">회원가입</a><a href="#">예약확인</a><a href="#">멤버십</a>
    <a href="#">JOSUN PALACE</a>
    <a href="#">RESERVATION</a><a href="#">ROOM</a><a href="#">DINING</a><a href="#">MEMBERSHIP</a>
    <a href="#">ABOUT</a><a href="#">ABOUT US</a><a href="#">OUR PROMISE</a><a href="#">LOCATION &amp; TRANSPORTATION</a><a href="#">FAQ</a><a href="#">CONTACT US</a>
    <a href="#">ROOMS</a><a href="#">한눈에 보기</a><a href="#">STATE</a><a href="#">MASTERS</a><a href="#">GRAND MASTERS</a><a href="#">GRAND MASTERS BAY</a>
    <a href="#">SUITE</a><a href="#">MASTERS JR. SUITE</a><a href="#">MASTERS SUITE</a><a href="#">GRAND MASTERS SUITE</a><a href="#">SPECIALTY SUITE</a><a href="#">JOSUN MASTERS SUITE</a><a href="#">JOSUN GRAND MASTERS SUITE</a>
    <a href="#">DINING</a><a href="#">한눈에 보기</a><a href="#">CONSTANS</a><a href="#">1914 LOUNGE &amp; BAR</a><a href="#">EATANIC GARDEN</a><a href="#">THE GREAT HONG YUAN</a><a href="#">JOSUN DELI THE BOUTIQUE</a>
    <a href="#">OFFERS</a><a href="#">PACKAGE</a><a href="#">EVENT</a>
    <a href="#">MEETING &amp; WEDDING</a><a href="#">한눈에 보기</a><a href="#">MEETING</a><a href="#">JOSUN PALACE SIGNATURE EVENT</a><a href="#">WEDDING</a><a href="#">JOSUN PALACE SIGNATURE WEDDING</a>
    <a href="#">FACILITIES</a><a href="#">한눈에 보기</a><a href="#">FITNESS</a><a href="#">POOL</a><a href="#">SAUNA</a><a href="#">PILATES</a><a href="#">BUSINESS CENTER</a>
    <a href="#">ART COLLECTION</a><a href="#">ART TOUR</a>
    <a href="#">JOSUN LOUNGE</a><a href="#">Hotels</a><a href="#">People</a><a href="#">Now</a><a href="#">Special</a><a href="#">Heritage</a>
  </nav>
</header>
<div class="breadcrumb" role="navigation">
  <span>HOME</span><span>DINING</span><span>한눈에 보기</span><span>CONSTANS</span><span>1914 LOUNGE &amp; BAR</span><span>EATANIC GARDEN</span><span>THE GREAT HONG YUAN</span><span>JOSUN DELI THE BOUTIQUE</span>
</div>
<main id="main">
  <section class="hero">
    <p>CHINESE FINE DINING</p>
    <h1>The Great Hong Yuan</h1>
    <p>품격이 느껴지는 호사로운 공간에서 진귀한 재료의 중식 요리를 즐겨보세요.</p>
    <p>귀빈과 함께 즐기는 황홀한 맛의 향연은 영원히 기억 될, 더욱 소중한 인연으로 이어집니다.</p>
    <a href="#detail">자세히 보기</a>
    <a href="#reserve">다이닝예약</a>
  </section>
  <section id="detail">
    <h2>객실 개요</h2>
    <dl>
      <dt>LOCATION</dt><dd>조선 팰리스 36층</dd>
      <dt>INQUIRY</dt><dd>02-727-7620 [고객응대근로자 보호를 위한 안내] 전화 연결 시 원활한 상담과 고객응대근로자 보호를 위해, 상호 배려하는 마음으로 대화해 주시기 바랍니다.</dd>
      <dt>CAPACITY</dt><dd>총 121석</dd>
      <dt>MENU</dt><dd>메뉴 자세히 보기</dd>
      <dt>DRESS CODE : BUSINESS CASUAL</dt><dd>더 그레이트 홍연에서는 고객님께 고품격 공간과 최상의 격식을 갖춘 서비스를 제공하기 위하여 입장 시 트레이닝 팬츠와 슬리퍼, 샌들을 제한하고 있사오니 고객 여러분들의 너그러운 양해를 부탁 드립니다. 감사합니다.</dd>
    </dl>
    <h2>운영시간</h2>
    <table class="tblV tcenter">
      <caption>운영시간 안내</caption>
      <tbody>
        <tr>
          <th scope="rowgroup">LUNCH</th>
          <th scope="row">EVERY DAY</th>
          <td>11:30 - 14:30<br>(LAST ENTRY 13:30)<br>(LAST ORDER 14:00)</td>
        </tr>
        <tr>
          <th scope="rowgroup">DINNER</th>
          <th scope="row">EVERY DAY</th>
          <td>17:30 - 21:30<br>(LAST ENTRY 20:30)<br>(LAST ORDER 21:00)</td>
        </tr>
      </tbody>
    </table>
    <p class="notice">* 2025년 5월 1일부로 익월 예약 오픈 시간이 기존 오전 9시에서 오후 3시로 변경되었습니다. 이용에 참고 부탁드립니다.</p>
    <div class="gallery-controls"><span>매장 이미지</span><span>목록</span><span>인쇄하기</span><span>다운로드</span><span>닫기</span></div>
  </section>
</main>
<footer>
  <div class="hotel-list">
    <span>조선 팰리스 서울 강남</span><span>The Westin Josun Seoul</span><span>The Westin Josun Busan</span><span>Grand Josun</span><span>Grand Josun Jeju</span><span>L'Escape Hotel</span><span>그래비티 서울 판교</span><span>Four Points by Sheraton</span><span>포포인츠 바이 쉐라톤 서울 명동</span>
  </div>
  <div class="policies">
    <span>JOSUN HOTELS &amp; RESORTS</span><span>고객센터</span><span>웹사이트 이용약관</span><span>이메일무단수집금지</span><span>영상정보처리기기운영·관리방침</span><span>개인정보처리방침</span>
  </div>
  <div class="family-sites">
    <span>신세계그룹</span><span>SSG.COM</span><span>신세계TV쇼핑</span><span>신세계백화점</span><span>이마트</span><span>이마트 에브리데이</span><span>이마트24</span><span>까사미아</span><span>신세계인터내셔날</span><span>신세계푸드</span><span>신세계건설</span><span>신세계I&amp;C</span><span>스타벅스커피코리아</span><span>신세계면세점</span><span>신세계사이먼</span><span>신세계 L&amp;B</span><span>신세계 프라퍼티</span><span>신세계센트럴시티</span><span>에스에스지페이먼츠</span>
  </div>
  <address>
    서울시 강남구 테헤란로 231 조선 팰리스(센터필드 웨스트 타워) | 대표이사 최훈학 | T. 02-727-7200 | E. serviceone@josunpalace.com | 우편번호 06142 | 사업자등록번호 267-85-01900 | 통신판매신고번호 중구 0623호 | 호스팅서비스제공자 : 신세계아이앤씨
  </address>
  <p>Copyright © 2020 JOSUN HOTELS &amp; RESORTS Co. All rights reserved.</p>
</footer>
</body>
</html>`;

const TRAVEL_HTML = `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<title>규슈 3박 4일 프리미엄 온천·미식 패키지 | 글로벌 여행 포털</title>
<meta name="description" content="유후인 료칸과 후쿠오카 미식을 함께 즐기는 3박 4일 프리미엄 온천 여행 패키지. 항공·호텔·전용차량 포함.">
</head>
<body>
<header>
  <nav aria-label="여행 포털 메뉴">
    <a href="#">해외패키지</a><a href="#">자유여행</a><a href="#">항공권</a><a href="#">호텔</a><a href="#">허니문</a><a href="#">골프</a><a href="#">크루즈</a><a href="#">국내여행</a><a href="#">티켓/투어</a><a href="#">비자안내</a><a href="#">면세점쿠폰</a><a href="#">마일리지</a><a href="#">제휴카드할인</a><a href="#">이벤트</a><a href="#">기획전</a><a href="#">기업출장</a><a href="#">단체맞춤</a><a href="#">로그인</a><a href="#">회원가입</a><a href="#">예약조회</a><a href="#">고객센터</a>
    <a href="#">일본</a><a href="#">동남아</a><a href="#">유럽</a><a href="#">미주</a><a href="#">대양주</a><a href="#">중국</a><a href="#">몽골</a><a href="#">중동</a>
  </nav>
</header>
<div class="banner-promo">
  <p>지금 예약하면 카드 즉시할인 최대 7% 혜택! 선착순 마감 주의! 앱 전용 쿠폰팩 증정! 이달의 베스트 셀러 특가전!</p>
  <p>봄·가을 성수기 조기예약 프로모션 진행 중 · 제휴 면세점 선불카드 증정</p>
</div>
<main>
  <h1>[시그니처] 규슈 유후인 료칸·벳푸 온천 3박 4일 (노쇼핑·노옵션)</h1>
  <p>전 일정 엄선된 료칸 1박 + 특급 온천호텔 2박, 가이세키 석식과 전용 리무진 버스로 여유롭게 떠나는 품격 여행입니다.</p>
  <dl>
    <dt>상품코드</dt><dd>JPK-2026-KYU04</dd>
    <dt>상품가격</dt><dd>성인 1인 1,490,000원 (유류할증료·제세공과금 포함, 2인 1실 기준)</dd>
    <dt>싱글차지</dt><dd>1인 객실 단독 사용 시 추가 요금 380,000원 별도</dd>
    <dt>출발확정</dt><dd>최소 출발 인원 8명 이상 (미달 시 출발 7일 전 개별 통보)</dd>
    <dt>포함사항</dt><dd>왕복 항공권, 전 일정 숙박(료칸 1박 포함), 조식 3회·석식 3회, 전용차량, 여행자보험 1억 원</dd>
    <dt>불포함사항</dt><dd>가이드·기사 경비 1인 4,000엔(현지 지불), 개인 경비 및 매너팁</dd>
    <dt>상담문의</dt><dd>02-1577-1233 (평일 09:00-18:00, 주말·공휴일 휴무)</dd>
  </dl>
  <h2>취소 및 환불 규정 (특별약관)</h2>
  <table>
    <caption>국외여행 특별약관 취소료</caption>
    <tbody>
      <tr><th>출발 30일 전까지</th><td>계약금 전액 환불 (취소 수수료 무료)</td></tr>
      <tr><th>출발 29일 ~ 20일 전</th><td>여행 상품 총액의 10% 위약금 부과</td></tr>
      <tr><th>출발 19일 ~ 10일 전</th><td>여행 상품 총액의 20% 위약금 부과</td></tr>
      <tr><th>출발 9일 ~ 4일 전</th><td>여행 상품 총액의 40% 위약금 부과</td></tr>
      <tr><th>출발 3일 전 ~ 당일</th><td>여행 상품 총액의 60% 위약금 부과 (항공 발권 후 항공 취소료 별도)</td></tr>
    </tbody>
  </table>
  <p>※ 본 상품은 료칸 선결제 조건이 적용되는 특별약관 상품으로, 표준약관보다 높은 취소 수수료가 부과될 수 있습니다. 여권 유효기간은 출발일 기준 6개월 이상 남아 있어야 합니다.</p>
</main>
<footer>
  <p>대표 고객센터 1577-0000 | 제휴 문의 partner@example-travel.kr | 관광사업자등록번호 제1993-000006호</p>
  <p>이용약관 | 개인정보처리방침 | 여행약관 | 해외여행자보험 | 소비자피해보상규정 | 분쟁해결기준 | 사업자정보확인</p>
</footer>
</body>
</html>`;

const DENTAL_HTML = `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<title>서울탑플란트치과의원 | 대구 수성구 범어동</title>
<meta name="description" content="대구 수성구 범어동 서울탑플란트치과의원 진료 안내. 서울대 치의학과 출신 통합치의학과 전문의 김찬영 대표원장 진료, 목요일 야간진료 운영.">
</head>
<body>
<header>
  <nav aria-label="병원 메뉴">
    <a href="#">병원소개</a><a href="#">의료진소개</a><a href="#">진료시간</a><a href="#">오시는길</a>
    <a href="#">임플란트</a><a href="#">앞니임플란트</a><a href="#">어금니임플란트</a><a href="#">전체임플란트</a><a href="#">네비게이션임플란트</a><a href="#">상악동거상술</a><a href="#">보험임플란트</a>
    <a href="#">심미·미백</a><a href="#">충치·신경치료</a><a href="#">사랑니발치</a><a href="#">첨단장비</a><a href="#">병원둘러보기</a><a href="#">비급여수가안내</a><a href="#">커뮤니티</a><a href="#">공지사항</a><a href="#">온라인상담</a>
  </nav>
</header>
<main>
  <h1>서울탑플란트치과의원 (대구 수성구 범어동)</h1>
  <p>대구광역시 수성구 범어동 위치. 서울대학교 치의학과 출신 통합치의학과 전문의 김찬영 대표원장이 진단부터 보철까지 체계적으로 진료합니다.</p>
  <dl>
    <dt>위치</dt><dd>대구광역시 수성구 동대구로 353, 범어353타워 3층 (범어역 4번 출구 도보 5분 이내)</dd>
    <dt>대표전화</dt><dd>053-744-2804</dd>
    <dt>대표원장</dt><dd>김찬영 대표원장 (통합치의학과 전문의)</dd>
    <dt>지원언어</dt><dd>한국어 · 영어 · 중국어 · 러시아어 (4개국어 공식 안내 지원)</dd>
    <dt>주차안내</dt><dd>건물 지하 주차타워 이용 가능 (기본 1시간 30분 무료, 대형 SUV는 주차 어려움)</dd>
  </dl>
  <h2>진료시간 안내</h2>
  <table>
    <caption>진료시간표</caption>
    <tbody>
      <tr><th>월·화·금</th><td>10:00 - 19:00 (점심시간 13:00 - 14:00, 접수 마감 18:00)</td></tr>
      <tr><th>목요일 (야간진료)</th><td>10:00 - 21:00 (점심시간 13:00 - 14:00, 야간 접수 마감 20:00)</td></tr>
      <tr><th>토요일</th><td>10:00 - 14:00 (점심시간 없이 진료, 접수 마감 13:00)</td></tr>
      <tr><th>수요일·일요일·공휴일</th><td>휴진 (정기 휴무)</td></tr>
    </tbody>
  </table>
  <p>※ 목요일은 오후 9시까지 야간진료를 운영합니다. 야간 접수 마감은 20:00입니다.</p>
</main>
<footer>
  <p>서울탑플란트치과의원 | 대구광역시 수성구 범어동 | TEL 053-744-2804 | 비급여 진료비 고지 | 개인정보처리방침 | 환자권리장전</p>
</footer>
</body>
</html>`;

const GUNSAN_HTML = `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<title>군산 근대역사박물관·시간여행마을 통합 안내 | 지역 관광 포털</title>
<meta name="description" content="군산 시간여행마을, 근대역사박물관, 초원사진관, 경암동 철길마을 관람시간·입장료·통합권·주차 및 1박 2일 동선 안내.">
</head>
<body>
<header>
  <nav aria-label="지자체 포털 메뉴">
    <a href="#">시정소식</a><a href="#">민원안내</a><a href="#">정보공개</a><a href="#">참여소통</a><a href="#">분야별정보</a><a href="#">문화관광</a><a href="#">축제행사</a><a href="#">숙박정보</a><a href="#">음식정보</a><a href="#">교통안내</a><a href="#">관광지도</a><a href="#">홍보물신청</a><a href="#">문화해설사</a><a href="#">사이트맵</a><a href="#">로그인</a><a href="#">KOR</a><a href="#">ENG</a><a href="#">CHN</a><a href="#">JPN</a>
  </nav>
</header>
<main>
  <h1>군산 근대역사박물관 &amp; 시간여행마을 관람 안내</h1>
  <p>전북특별자치도 군산시 해망로 240에 위치한 군산 근대역사박물관과 인근 시간여행마을(근대건축관·근대미술관·진포해양테마공원) 통합 이용 안내입니다.</p>
  <dl>
    <dt>주소</dt><dd>전북특별자치도 군산시 해망로 240 (장미동)</dd>
    <dt>문의전화</dt><dd>063-454-7870</dd>
    <dt>주차장</dt><dd>박물관 주차장 무료 (휴일에는 차량이 많아 대중교통 이용 권장)</dd>
    <dt>정기휴관</dt><dd>매주 월요일, 1월 1일, 시장이 휴관일로 정한 날 휴관</dd>
  </dl>
  <h2>관람시간 및 통합입장권 요금</h2>
  <table>
    <caption>관람시간 및 요금표</caption>
    <tbody>
      <tr><th>하절기 (3월~10월)</th><td>09:00 - 18:00 (입장 마감 17:30)</td></tr>
      <tr><th>동절기 (11월~2월)</th><td>09:00 - 17:00 (입장 마감 16:30)</td></tr>
      <tr><th>통합입장권 (성인)</th><td>3,000원 (군산시민 2,000원, 근대역사박물관·근대건축관·근대미술관·진포해양테마공원 4개관 포함)</td></tr>
      <tr><th>단독입장권 (성인)</th><td>2,000원 (군산시민 1,000원, 신분증 지참 시 할인 적용)</td></tr>
    </tbody>
  </table>
  <p>※ 동절기(11월~2월)는 오후 5시 종료이며, 오후 4시 30분(16:30)에 매표 및 입장이 마감됩니다. 매주 월요일은 정기 휴관입니다.</p>
</main>
<footer>
  <p>군산시청 대표전화 063-454-4000 | 주소 전북특별자치도 군산시 시청로 17 | 개인정보처리방침 | 저작권정책 | 뷰어다운로드 | 홈페이지개선의견</p>
</footer>
</body>
</html>`;

export const PRESETS = [
  {
    id: 'hongyuan',
    badge: '대표 플래그십',
    industry: '호스피탈리티 · 파인다이닝',
    name: '더 그레이트 홍연 (조선 팰리스)',
    url: 'https://jpg.josunhotel.com/dining/HongYuan.do',
    capturedAt: '2026-12-21 실측 캡처',
    realLiveStats: {
      browserHtmlBytes: 166021,
      jinaHtmlBytes: 58193,
      domNodes: 550,
      scriptCount: 33,
      scrollHeight: 4120,
      actualLdJsonIssue: 'Restaurant 스키마에 name·url 5줄만 존재 — 직통전화(02-727-7620), 운영시간, LAST ENTRY 20:30, 드레스코드, 121석 전량 누락',
    },
    defaultTask: '저녁 8시 45분에 도착하면 입장할 수 있나요? 근거와 함께 알려 주세요.',
    quickTasks: [
      '저녁 8시 45분에 도착하면 입장할 수 있나요? 근거와 함께 알려 주세요.',
      '상견례 모임 시 직통 예약 전화번호와 복장 제한 규정을 알려 주세요.',
      '다음 달 예약 오픈 시간이 몇 시로 변경되었나요?',
      '더 그레이트 홍연의 위치, 좌석 수, 점심·저녁 운영시간을 요약해 주세요.',
    ],
    html: HONGYUAN_HTML,
    scenes: [
      {
        index: 1,
        title: '장면 01 · 히어로 배너 & 글로벌 메뉴',
        image: './assets/scenes/hongyuan_1.jpg',
        width: 1280,
        height: 633,
        visionTokens: 1105,
        statusNote: '상단 101개 호텔 공통 메뉴 + 대형 풀스크린 배경 이미지 스캔 (핵심 사실 0건)',
        items: [
          { type: 'noise', label: '공통 네비게이션 노이즈', value: 'ABOUT · ROOMS · POOL · SAUNA · WEDDING 등 101개 메뉴 항목', box: [20, 38, 860, 44], time: 1.4 },
          { type: 'text', label: '서브 타이틀', value: 'CHINESE FINE DINING', box: [548, 274, 184, 24], time: 2.8 },
          { type: 'text', label: '브랜드 제목', value: 'THE GREAT HONG YUAN', box: [396, 304, 488, 52], time: 4.1 },
          { type: 'object', label: '배경 사진 (비정보)', value: '대형 인테리어 사진 · 텍스트 대비 낮아 OCR 재시도 발생', box: [40, 420, 1200, 195], time: 5.2 },
        ],
      },
      {
        index: 2,
        title: '장면 02 · 개요 · 복장 규정 · 운영시간 표',
        image: './assets/scenes/hongyuan_2.jpg',
        width: 1280,
        height: 633,
        visionTokens: 1105,
        statusNote: '스크롤 1,150px 지점에서 비로소 핵심 정보(36층·전화·마감시간) 발견',
        items: [
          { type: 'fact', label: '위치 (핵심 사실)', value: '조선 팰리스 36층', box: [272, 182, 132, 42], time: 6.9 },
          { type: 'fact', label: '직통 전화', value: '02-727-7620', box: [508, 182, 148, 42], time: 7.8 },
          { type: 'fact', label: '수용 규모', value: '총 121석', box: [740, 182, 118, 42], time: 8.5 },
          { type: 'exception', label: '복장 제한 규정', value: 'DRESS CODE : BUSINESS CASUAL (트레이닝 팬츠·슬리퍼·샌들 제한)', box: [272, 366, 540, 56], time: 9.7 },
          { type: 'exception', label: '저녁 입장·주문 마감 (핵심 예외)', value: 'DINNER 17:30-21:30 · LAST ENTRY 20:30 · LAST ORDER 21:00', box: [780, 546, 210, 58], time: 11.4 },
          { type: 'exception', label: '예약 오픈 변경 공지', value: '2025년 5월 1일부로 익월 예약 오픈 오전 9시 → 오후 3시 변경', box: [274, 608, 460, 22], time: 12.6 },
        ],
      },
      {
        index: 3,
        title: '장면 03 · 매장 인테리어 갤러리',
        image: './assets/scenes/hongyuan_3.jpg',
        width: 1280,
        height: 633,
        visionTokens: 1105,
        statusNote: '고해상도 갤러리 이미지 구간 — AI 에이전트 비전 토큰 추가 소모',
        items: [
          { type: 'object', label: '이미지 갤러리', value: '프라이빗 원형 식탁 사진 (alt 텍스트·룸 정원 정보 미기재)', box: [470, 440, 320, 175], time: 13.8 },
          { type: 'noise', label: '반복 고정 헤더', value: '상단 스티키 네비게이션 + 다이닝예약 버튼 중복 인식', box: [875, 86, 130, 42], time: 14.5 },
        ],
      },
      {
        index: 4,
        title: '장면 04 · 글로벌 푸터 & 대표번호 혼선 구간',
        image: './assets/scenes/hongyuan_4.jpg',
        width: 1280,
        height: 633,
        visionTokens: 1105,
        statusNote: '계열사 19개 링크 + 호텔 대표번호(02-727-7200) 혼재로 연락처 오인 위험',
        items: [
          { type: 'noise', label: '계열사 푸터 노이즈', value: '신세계그룹·SSG·이마트·스타벅스 등 67줄 푸터 텍스트', box: [268, 468, 740, 48], time: 15.6 },
          { type: 'exception', label: '연락처 혼선 위험', value: '호텔 대표번호 T. 02-727-7200 (홍연 직통 02-727-7620과 상이)', box: [656, 540, 260, 34], time: 16.4 },
        ],
      },
    ],
  },
  {
    id: 'travel',
    badge: '여행사 · OTA 시나리오',
    industry: '여행 · 관광 상품',
    name: '프리미엄 규슈 온천 3박 4일 패키지',
    url: 'https://example-travel.kr/package/JPK-2026-KYU04',
    capturedAt: '여행사 상품 표준 구조 시뮬레이션',
    realLiveStats: {
      browserHtmlBytes: 142500,
      jinaHtmlBytes: 48600,
      domNodes: 490,
      scriptCount: 28,
      scrollHeight: 3800,
      actualLdJsonIssue: 'TouristTrip / Offer / 취소 특별약관 구조화 데이터 부재 — AI가 무료취소 기간과 40% 위약금 구간 혼동 위험',
    },
    defaultTask: '출발 5일 전에 취소하면 위약금이 얼마인가요? 근거와 함께 알려 주세요.',
    quickTasks: [
      '출발 5일 전에 취소하면 위약금이 얼마인가요? 근거와 함께 알려 주세요.',
      '1인 객실 단독 사용 시 추가 요금과 현지 별도 경비는 얼마인가요?',
      '상품 가격과 최소 출발 인원, 상담 전화번호를 알려 주세요.',
      '이 여행 상품의 포함·불포함 사항과 여권 조건을 요약해 주세요.',
    ],
    html: TRAVEL_HTML,
    scenes: examples.travel,
  },
  {
    id: 'dental',
    badge: '병의원 · WebforAI 사례',
    industry: '의료 · 치과의원',
    name: '서울탑플란트치과의원 (대구 수성구)',
    url: 'https://topplantdaegu.co.kr/ko/',
    capturedAt: '병의원 표준 진료안내 구조 비교',
    realLiveStats: {
      browserHtmlBytes: 98400,
      jinaHtmlBytes: 34200,
      domNodes: 360,
      scriptCount: 19,
      scrollHeight: 3200,
      actualLdJsonIssue: '일반 병의원 홈페이지는 진료시간표를 이미지(JPG)로 올려 AI가 목요일 야간진료 접수 마감(20:00)을 판독하지 못함',
    },
    defaultTask: '목요일 저녁 8시 15분에 도착하면 야간진료 접수가 가능한가요?',
    quickTasks: [
      '목요일 저녁 8시 15분에 도착하면 야간진료 접수가 가능한가요?',
      '토요일 진료시간과 접수 마감 시간, 휴진일을 알려 주세요.',
      '대표원장님 성함과 대표 전화번호, 주차 가능 여부를 알려 주세요.',
      '서울탑플란트치과의원의 지원 언어와 진료시간을 요약해 주세요.',
    ],
    html: DENTAL_HTML,
    scenes: examples.dental,
  },
  {
    id: 'gunsan',
    badge: '지자체 · 지역각 실증',
    industry: '지자체 · 공공 문화관광',
    name: '군산 근대역사박물관 · 시간여행마을',
    url: 'https://all-about-gunsan.vercel.app/',
    capturedAt: '지자체 관광 안내 구조 비교',
    realLiveStats: {
      browserHtmlBytes: 118200,
      jinaHtmlBytes: 41500,
      domNodes: 420,
      scriptCount: 24,
      scrollHeight: 3400,
      actualLdJsonIssue: '지자체 포털은 동절기(16:30 마감)와 하절기(17:30 마감) 예외 및 월요일 휴관 규칙이 행정 메뉴 뒤에 매몰됨',
    },
    defaultTask: '12월 오후 4시 45분에 도착하면 입장할 수 있나요? 근거와 함께 알려 주세요.',
    quickTasks: [
      '12월 오후 4시 45분에 도착하면 입장할 수 있나요? 근거와 함께 알려 주세요.',
      '통합입장권 성인 요금과 군산시민 할인 조건을 알려 주세요.',
      '정기 휴관일과 문의 전화번호, 주차장 정보를 알려 주세요.',
      '군산 근대역사박물관 이용 정보를 핵심만 요약해 주세요.',
    ],
    html: GUNSAN_HTML,
    scenes: examples.gunsan,
  },
];

export function findPresetByUrl(url) {
  const norm = String(url || '').trim().replace(/\/+$/, '').toLowerCase();
  return PRESETS.find((p) => p.url.replace(/\/+$/, '').toLowerCase() === norm) || null;
}
