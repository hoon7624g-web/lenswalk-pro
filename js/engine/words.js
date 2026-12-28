// Reads a Korean question: which words name the thing that is asked about, and which are verbs,
// particles or background. Only a named thing that the document never mentions is a reason to say
// "no evidence". An unknown verb is not.

// 고양이 is also the subject of paintings, books and menus. It is about pets where a rule stands next to it.
const PET_RULE = /고양이[^.!?]{0,20}(?:동반|동행|입장|출입|투숙|가능|불가|금지|환영|\d\s*(?:마리|kg))|(?:동반|반입)[^.!?]{0,12}고양이/i;

// Words that mean the same thing to a customer. One match in a row covers the whole group.
const SAME = [
  ['조식', '아침밥', '아침식사', '아침 식사', '브렉퍼스트', 'breakfast'],
  ['점심', '중식', '런치', 'lunch'],
  ['저녁', '석식', '디너', '저녁밥', 'dinner'],
  ['주차', '주차장', '주차비', '주차요금', '주차타워', '자차', '파킹', 'parking'],
  ['반려동물', '반려견', '강아지', '애견', '애완견', '애완동물', PET_RULE, '펫'],
  ['어린이', '아이', '아동', '소아', '유아', '아기', '애기', '초등학생', '영유아', '미취학', '돌쟁이', '자녀', '연령', '나이', '세 미만', '세 이하', '세 이상', '개월 미만', '개월 이하'],
  ['경로', '어르신', '노인', '할머니', '할아버지', '65세'],
  ['취소', '환불', '위약금', '취소료'],
  ['복장', '드레스코드', '드레스 코드', 'dress code', '옷차림', '옷'],
  ['신발', '샌들', '슬리퍼', '운동화', '구두', '쪼리'],
  ['트레이닝', '추리닝', '운동복', '츄리닝'],
  ['좌석', '자리', '석'],
  ['정원', '수용', '인원', '명'],
  ['체크인', '입실'],
  ['체크아웃', '퇴실'],
  ['와이파이', '무선 인터넷', '무선인터넷', '인터넷', 'wi-fi', 'wifi'],
  ['엑스트라 베드', '엑스트라베드', '추가 침대', '보조 침대', '간이침대'],
  ['흡연', '담배', '금연', '전자담배'],
  ['웨딩', '결혼', '결혼식', '예식'],
  ['세미나', '워크숍', '컨퍼런스', '강연', '연회', '연회장', '미팅룸', '회의실', '극장식', '회의'],
  ['연회식', '연회'],
  ['출력', '프린트', '인쇄'],
  ['복사', '카피'],
  ['마사지', '안마', '바디스크럽'],
  ['보증', '무상', '사후관리', 'a/s'],
  ['보험', '건강보험', '보험료'],
  ['의사', '원장', '원장님', '대표원장', '의료진', '전문의', '선생님', '선생'],
  ['대학', '대학교', '학교', '졸업', '학력', '약력', '출신'],
  ['팁', '매너팁', '경비'],
  ['언어', '외국어', '영어', '중국어', '일본어', '러시아어', '지원언어', '통역'],
  ['대여', '대출', '렌탈', '빌려', '대여료'],
  ['반납', '반환'],
  ['사물함', '락커', '라커', '로커', '보관함'],
  ['항공권', '비행기표', '비행기', '항공'],
  ['유류', '기름값', '유류할증'],
  ['화로', '모닥불', '불멍', '캠프파이어'],
  ['세신', '때밀이'],
  ['온수', '뜨거운 물', '더운물'],
  ['위치', '주소', '도로명', '오시는', '찾아오'],
  ['휴무', '휴관', '휴진', '휴장', '휴업'],
  ['1월 1일', '새해', '신정'],
  ['주문', '오더', '라스트오더', '라스트 오더'],
  ['도서', '자료', '책'],
  ['모자', '수영모', '수모', '캡'],
  ['조용', '매너타임', '정숙', '소음'],
  ['공부', '학습', '열람', '열람실', '독서실'],
  ['발권', '매표', '입장권', '티켓'],
  ['차량', '주차', '자동차'],
  ['연장', '레이트', '늦은'],
  ['단체', '그룹'],
  ['음식물', '취식', '외부음식', '외부 음식', '도시락', '반입'],
  ['회원', '멤버십', '회원증', '회원권', '회원카드'],
  ['버스', '공항버스', '리무진', '셔틀', '셔틀버스'],
  ['지하철', '지하철역', '전철', '역'],
  ['면적', '넓이', '㎡', '평수', '크기'],
  ['깊이', '수심'],
  ['벌금', '과태료', '배상', '부과', '청구', '청소비', '연체'],
  ['전화', '전화번호', '연락처', '문의', 'tel', '직통'],
  ['그림', '미술', '아트', '작품', '예술'],
  ['컴퓨터', 'pc', '노트북'],
  ['술', '주류', '와인', '칵테일', '위스키'],
  ['객실', '룸', '스위트'],
  ['겨울', '동절기'],
  ['여름', '하절기'],
  ['얼리', '얼리 체크인'],
  ['식사', '조식', '석식', '중식', '뷔페', '끼니'],
  ['발렛', '발렛파킹', '대리주차'],
  ['크리스마스', '성탄절', '12월 24', '12월 25'],
  ['싱글차지', '싱글', '독실', '혼자'],
];

// "문의하려면 어디로 걸어야 하죠?" is a call, not a walk.
const CALL = /(?:전화|문의|연락|예약)[^?]*(?:어디|몇\s*번)[^?]*(?:걸어|걸면|거나|거는)/;

// Everyday phrases for something the page calls by another name. A phrase marked true only helps
// the search: the document may well not have it, and that alone is no reason to refuse.
const PHRASES = [
  [/차\s*(?:를|을|도)?\s*(?:세우|세울|대도|대면|대고|대려|댈|끌고|가져|가지고|몰고)/, '주차'],
  [/깊(?:어|은|나|습)/, '깊이'],
  [/넓(?:어|은|나|습)|몇\s*평/, '면적'],
  [/늦게\s*(?:퇴실|체크아웃|나가)/, '연장'],
  [/밥\s*(?:은|을|이|도)?\s*(?:몇|주|나|먹|언제)/, '식사'],
  [/걸어/, '도보'],
  [/(?:뜨거운|따뜻한|더운)\s*물/, '온수'],
  [/(?:어느|무슨)\s*(?:호텔\s*)?(?:건물|동네)|어디(?:에|쯤)?\s*있/, '위치', true],
  [/쉬(?:어|나|는|시|죠|는지)|문\s*(?:닫는|안\s*여는)\s*날/, '휴무', true],
  [/늘리|늘릴/, '연장', true],
  [/늦게\s*(?:갖다|반납|돌려|내면)/, '연체', true],
  [/술\s*(?:을|도|은|이)?\s*(?:마|한|파|있|먹)/, '술'],
  [/침대\s*(?:를|을)?\s*(?:하나|한\s*개|1개)?\s*(?:더|추가)/, '엑스트라 베드', true, '침대'],
  [/일찍\s*(?:도착|체크인|들어|입실)/, '얼리', true],
  [/통화|번호/, '전화', true],
  [CALL, '전화', true, '자리'],
  [/앉(?:을|아|으)/, '좌석', true],
  [/방(?:은|을|에|이)?\s[^?]*몇\s*시[^?]*(?:들어|입실)|몇\s*시[^?]*방에\s*들어/, '체크인', true, '객실'],
  [/방(?:은|을|에서|이)?\s[^?]*몇\s*시[^?]*(?:나가|나와|빼|비워|비우)/, '체크아웃', true, '객실'],
  [/자리[^?]*잡/, '예약', true, '자리'],
  [/(?:빌리|빌려|빌릴)/, '대여', true],
  [/돌려\s*(?:주|줄|줘)/, '반납', true],
  [/(?:^|\s)책(?:은|을|이|도)?\s/, '도서', true],
  [/(?:^|\s)표(?:를|는|도)?\s*(?:사|살|끊|구)/, '발권', true],
  [/(?:^|\s)차(?:를|가|는|도)?\s/, '차량', true],
  [/몇\s*(?:명|분|사람)[^?]*(?:모이|모여|모으|출발)/, '최소', true],
  [/(?:^|\s)방(?:이|은|을|에|도|만)?(?:\s|$)/, '객실', true],
];

// Frame words: they shape a question but do not name what it is about.
const FRAME = new Set(
  `알려 가능 불가 있나 있는 있어 근거 함께 같이 어떻게 무엇 무슨 어느 어떤 얼마 얼마나 얼마씩 언제 언제까지 어디 어디서 누가 누구 여부 기준 방법
  부모 조카 손녀 손자 동생 형제 이모 삼촌 아닌 첫날 퍼센트 프로 라스트 정해진 덩치 본인
  해야 돼 스타일 묶음 봉지 장사 하룻밤 꼭 같은 데 뒤에 뒤에도
  시각 시점 군데 이미 상태 지원 구경 나서 들어 달 주일 일주일 한달 이틀 사흘 보름 하면 되면 해도 되는 하는 되게 나와 나왔 생기
  안내 정보 내용 경우 보통 정도 바로 직접 지금 현재 새로 기존 따로 별도 혹시 근처 주변 이상 이하 미만 초과 확인 질문 답변 요약 정리 전체 핵심 관련
  대한 대해 주요 조건 규정 정책 모든 모두 몇시 몇분 몇개 몇명 며칠 필수 의무 대상 시간대 합계 총액 가장 제일 먼저 일반 차량 많이 빨리 일찍 늦게 미리
  혹은 그리고 아니면 또는 그럼 그러면 정말 진짜 아예 전부 다른 이런 그런 저런 이거 그거 저거 여기 거기 저기 이곳 그곳 우리 저희 제가 본인 사람
  부모님 엄마 아빠 아들 남편 아내 친구 가족 손님 일행 고객 방문객 오늘 내일 모레 이번 다음 하루 당일 때문 필요 상관 문제 사항 종류 절차 순서 날짜
  기간 금액 거리 요일 장소 곳 자세 간단 쉽게 반드시 대략 원래 각각 최대 최소 최소한 동안 이후 이전 전에 후에 사이 중간 마지막 처음 규모 총
  번호 이름 성함 존함 성명 명칭 추가 하나 둘 셋 여러 조금 잠깐 계속 매번 혼자서 직통 공식 대표 관련해서 개인 별도로 비싼 저렴한 싼 큰 작은 좋은 많은 가까운 빠른 매운 괜찮
  건가 건지 뭐 뭔가 뭔가요 결론 이동 지인 핵심내용 신분 이용 사용 제공 포함 불포함 운영 진행 방문 도착 출발 신청 결제 구매 준비 시작 종료 입장 착용 상담
  얼마야 얼마짜리 며칠짜리 중에 도중 다시 또 내가 네가 나는 번째 첫번째 매달 매주 그날 전날 다음날 셋이 둘이 넷이 셋이서 둘이서 말고 말고도 궁금 원하 항목 합쳐 통째 초순 중순 하순 이브
  한 두 세 네 다섯 여섯 일곱 여덟 아홉 열 스무 스물 서른 마흔 쉰 닷새 엿새 이레 열흘 하루 이틀 사흘 나흘
  문의 연락 변경 등록 참여 참가 지참 출입 통화 전화 할인 표시 가지 물건 요금제 유료 무료 공짜 무상 안쪽 바깥 내부 외부 앞 뒤 옆 도움 설명 이유`
    .split(/\s+/),
);
// These say which attribute is wanted. The scoring rules look for them by group.
const ATTRIBUTES = new Set(
  `시간 요금 가격 비용 정상가 전화번호 연락처 위치 주소 영업 운영시간 영업시간 진료시간 관람시간 이용시간 마감 주문 접수 예약 수수료 휴무 휴관 휴진 휴일 휴무일
  휴관일 휴진일 야간진료 평일 주말 매일 오전 오후 야간 아침 저녁 점심 밤 낮 새벽 성인 어른 대인 공휴일 종료 오픈 층수 제한 규칙 이용요금 입장료 라스트오더 마감시간
  겨울 여름 봄 가을 하절기 동절기 성수기 비수기 추가요금 추가금 입장권 티켓 방 진료 관람 숙박 투숙 도보 돈 값`
    .split(/\s+/),
);
const GENERIC = new Set(
  `호텔 리조트 레스토랑 중식당 식당 다이닝 병원 의원 치과 박물관 관광지 여행 패키지 상품 매장 가게 업체 브랜드 사이트 페이지 홈페이지 문서 서비스 건물
  시설 공간 지점 이용객 투숙객 본관 캠핑장 도서관 센터 전시관 미술관 카페 학원 회사 프로그램`
    .split(/\s+/),
);

const NOT_VERB = /(?:안내도|표면|장면|전면|후면|평면|지면|서면|도면|단면|쫄면|제한|기한|권한|분할|역할|피해|상해|올해|새해|방해|손해|무제한|필요|개요|수요|주요|중요|냉면|수면|화면|정면|측면|제주도|지도|온도|속도|각도|습도|마을|가을|노을|이불|서울|겨울|거울)$|^라면$/;
const HADA =
  /^([가-힣a-z0-9]{2,}?)(?:(?:하|되)(?:나요|면|면서|고|는|는데|는데요|는지|려면|려고|기|시나요|지|거나|며|죠|니|러|던|신|실|여|어|어도|어야|어요|어있나요|세요|셨나요|다면|니까|게)|(?:해|돼)(?:요|도|서|야|야지|야만|주세요|줘요|주나요|주시나요|둘|놓)?|(?:했|됐|하였|되었)(?:나요|는데|어요|을|다면|던)?|(?:할|될)(?:까요|까|게요|지|텐데)?|(?:한|된)(?:가요|데|지|다면|다고)?|합니까|됩니까|합니다|됩니다|받(?:나요|을|고|으면|아요|는|아야|을까요|으려면)?|시(?:키나요|킬))$/;
const COPULA = /^([가-힣a-z0-9]{2,}?)(?:이에요|예요|에요|인가요|인가|일까요|일까|이죠|이지요|입니까|입니다|인데요?|이면|이라면|이라서|인지|이고)$/;
const LIGHT = /^(?:해|돼|되|하|있|없|가|오|와|보|봐|주|줘|쓰|써|내|타|자|먹|마시|받|들|챙기|챙겨|가져|데려|만들|묵)(?:야|야만|도|서|면|려면|고|러|지|죠|지요|는지|을지|던|니)$/;
const VERB =
  /(?:나요|죠|지요|까요|[을일될할갈볼올줄]까|가요|[^\s]요|니까|습니다|니다|어도|아도|여도|와도|워도|려도|져도|가도|봐도|써도|셔도|려면|면|[내해돼타둬줘꿔켜펴워겨]도|갖다|뀐|린|운|낀|친|쓴|픈|킨|긴|릴|칠|킬|뀔|어서|아서|여서|워서|와서|려서|져서|가서|으러|보러|하러|려고|어야|아야|여야|와야|워야|려야|가야|써야|내야|는데|은데|던데|는지|은지|한지|을지|거나|지만|다가|자마자|더라도|다고|라고|자고|냐고|있는|없는|가는|오는|받는|주는|보는|드는|먹는|쉬는|여는|닫는|파는|리는|나는|내는|쓰는|묵는|자는|들어간|들어가|데리고|데려|가지고|타고|신고|입고|먹고|들고|갈|올|싶은|않고|않은|않는|없이|있음|없음)$/;
// "몇 시에 끊겨?", "언제까지 봐줘?": in casual speech the last word is the verb.
const CASUAL_END = /[겨려져켜쳐춰워와줘봐해돼어아여]$/;
// "안고", "넘게", "넣어주기도", "다니는"
const ADVERBIAL =
  /^(?:안|끌|들|업|놓|끼|메|싣|맡기|챙기|모시|태우)고$|^(?:넘|싸|크|작|짧|길|늦|빠르|이르|쉽|편하|비싸|저렴하)게$|(?:주|시|하|가|오|보|먹|쓰|타|받|넣|맡기)기(?:도|는|까지)$|[니기]는$/;
// Why someone visits. "상견례 모임 시 전화번호" asks for the number, which holds for any visit.
const OCCASION = /^(?:상견례|모임|회식|돌잔치|칠순|환갑|생일|기념일|데이트|접대|송년회|신년회|동창회|뒤풀이)$/;
// "받아 주나요", "봐 주세요": a verb in front of its helper. "영어 봐 주나요" is not.
const HELPED = /[아여해워와려겨져춰쳐켜봐줘써꿔둬]$/;
const HELPED_NOUN = /(?:국어|영어|언어|본어|아어|유아|소아|육아|치아|장어|연어|문어|상어|대여|참여|급여|이해|오해|피해)$/;
const HELPER = /^(?:주|줘|줄|보|봐|볼|드리|드려|놓|둬|버리)/;
const NUMERAL = /^(?:열|스물|서른|마흔|쉰)?(?:한|두|세|네|하나|둘|셋|넷|다섯|여섯|일곱|여덟|아홉)$|^(?:열|스무|스물|서른|마흔|쉰)$/;
const AFTER_VERB = /^(?:수|데(?!리|려)|때|땐|곳|거|건|걸|것|게|만한|줄|텐데|예정|정도)/;
const BACKGROUND = /(?:[는은인한던]데|어서|아서|려서|여서|워서|져서|파서|라서|니까)$/;
const PARTICLE_AFTER_ONE = /^[가-힣](?:은|는|을|를)$/;
const ONE_CHAR = /^(?:이(?=[가는도])|반|날|달|방|물|밤|낮|층|석|명|살|도|시|분|일|월|년|원|개|곳|때|수|것|안|밖|앞|뒤|위|홀|길|책|표|차|애|데|때|딸|약|술|옷|짐|돈|팁|불|문|밥|국|몸|키|손|발|눈|빵|산|강|숲|역|집|말|권|장|대|번|주|셋|둘|넷|회|박|인|세|잔|벌|쪽)(?:이|가|의|에|와|과|로|도|만)$/;
const KEEP_END = /(?:나이|어린이|와이파이|높이|길이|깊이|놀이|종이|정상가|특가|추가|불가|휴가|사우나|세미나|바나나|코로나|무료|유료|진료|취소|주소|장소|숙소|업소|취소료|도보|주차비|아기|강아지|온도|속도|지도|제주도|각도|순서|도서|부서|피서|증서|신분증|아이|경로|통로|도로|진로|산책로|미로|소아과|피부과|정신과|안과|내과|외과|치과|학과|효과|결과|성과)$/;
const UNIT = /^(?:제?\d+(?:[.,]\d+)?(?:시간|시|분|일|월|년|세|살|개월|명|인|석|개|층|원|만원|엔|%|박|권|대|번|m|미터|km|kg|호|기|회|주|평|인용|인실|실)?(?:반|전|후|정도|이상|이하|미만|씩|차)?(?:인데|인|엔|이면|이나|이서|이랑|이|은|는|을|를|에|의|도|만|까지|부터|으로|로|짜리|쯤)?|(?:[월화수목금토일]요일|평일|주말|공휴일)(?:은|는|이|에|엔|에는|에도|도|만|의|마다|까지|부터|이나|에만)?)$/;

// Verbs are told from things by their shape, not by a list of verbs. A word whose shape fits both
// stays a thing: refusing is safer than an answer about something the document never mentions.
const jong = (ch) => (ch ? (ch.charCodeAt(0) - 0xac00) % 28 : 0);
// ㄲ ㄵ ㄶ ㄷ ㄺ ㄻ ㄼ ㅀ ㅄ ㅅ ㅆ ㅈ ㅊ ㅌ ㅍ ㅎ close verb stems such as 섞-, 찾-, 놓-, hardly ever a noun before 아/어/고.
const STEM_JONG = new Set([2, 5, 6, 7, 9, 10, 11, 15, 18, 19, 20, 22, 23, 25, 26, 27]);
const CASE = '(?:은|는|이|가|을|를|의|에|와|과|도|로|만|나|랑|까지|부터|보다|하고)?$';
const VERBLIKE_NOUN = new RegExp(
  '(?:[창장금국재잔비사경광권충원공망참통출상선연문변탱빙콩몽최로카부수퇴피예]고|[가무대꽃홍성참집휴번]게|에게|[배고격우염독장심]려|[참대급부기수증투잔관잉]여|(?:타|샤|파|플라|아)워|' +
    '[언영용단국본장문연광활일불상인남아스투케헤웨도]어|(?:유|소|치|육|생|영|여|리|시)아|(?:실|시|국|원|구|관|사|기)내|강아지|돼지|바구니|가운데|군데)' + CASE,
);
// 계약서, 확인서, 안내서: a paper. After 아/어 the same syllable is an ending: 맞춰서, 떨어져서.
const PAPER_AFTER_OPEN = /(?:안내|소개|명세|게재|결재|공개|허가|평가|참가|인가|교과|사과|보고|신고|원고)서$/;
const NOT_PAPER = /(?:[여거저]기|어디|이|자|로|에|다|라|며|면|[가-힣]고|서울|부산|인천|대구|대전|광주|제주|공항|현지|일본)서$/;
const isPaper = (w) =>
  /^[가-힣]{2,}서$/.test(w) && (PAPER_AFTER_OPEN.test(w) || (!NOT_PAPER.test(w) && (jong(w.at(-2)) > 0 || /[의도류보고구두부수시비지리기]서$/.test(w))));
const isVerblikeNoun = (w) => VERBLIKE_NOUN.test(w) || isPaper(w.replace(/(?:은|는|이|가|을|를|의|에|와|과|도|로|만|나|랑|까지|부터|하고)$/, '')) || isPaper(w);

// 맞춰, 숨겨, 나눠, 바꿔: a stem joined with 어. 섞여, 찾아, 되어, 누워, 눌러, 골라 as well.
const JOINED = /[겨켜펴쳐져려여워춰줘둬눠꿔궈봐놔써떠꺼혀며]$|[마모가오하드주보으]셔$|[되띄쉬뛰]어$|(?:보|꺼|끝|겨)내$|(?:들|눌|불|둘|흘|걸|질|굴)러$|(?:골|몰|올|빨|발|잘|말|달)라$/;
const joined = (w) => w.length > 1 && !VERBLIKE_NOUN.test(w) && (JOINED.test(w) || (/[아어]$/.test(w) && (STEM_JONG.has(jong(w.at(-2))) || (jong(w.at(-2)) === 8 && w.length < 5) || /[남담삼참감]아$|[먹죽]어$/.test(w))));
const AFTER_JOINED = /(?:서|서도|서는|야|야만|야지|도|다|다가)$/;
// 미루고, 열고, 떠나기: the syllable in front has to be one that ends a stem.
const STEM_END = /[리기키히치시지우루르내보오가하되주두나추꾸누쓰크뜨끄트프서사자타여이펴켜세]$/;
const isStem = (s) => s.length > 0 && jong(s.at(-1)) !== 21 && (jong(s.at(-1)) > 0 ? s.length === 1 || STEM_JONG.has(jong(s.at(-1))) : STEM_END.test(s));
const GOES = /^(?:가(?:면|는|려|려고|려면|도|서|고|요|야|기|죠|시|거나|자|니|게)?|갈|간|갔.*|오(?:면|는|려|려고|고|시|기|세요|거나)?|올|온|와.*|왔.*|들르.*|들러.*|들를|다니.*|나가.*|나갈|내려.*)$/;
const DEPENDENT = /^(?:건|거|거예요|것|것도|게|걸|데|데가|분|분이|곳|곳이|날|편)$/;
const AFTER_NOMINAL = /^(?:(?:직?전|때문|위해|위한)(?:에|에는|엔|에도|까지|에만)?$|좋|편하|편한|힘들|힘든|어렵|어려|쉽|쉬운|싫|불편|시작하)/;
function isInflected(word, raw, i) {
  const next = raw[i + 1] || '';
  const last = word.at(-1);
  if (!/^[가-힣]+$/.test(word)) return false;
  if (joined(word)) return true;
  const base = word.replace(AFTER_JOINED, '');
  if (base !== word && (joined(base) || (/[서야만지]$/.test(word) && /(?:만|끝|떠|일어|태어|지)나$|(?:^|[아어여와려져])(?:가|내)$|[타해돼]$/.test(base)))) return true;
  if (/(?:[는은을할될]지|던지)(?:랑|이랑|도|는|가|를|까지)$/.test(word)) return true;
  if (/(?:으|[가-힣])면서(?:도)?$/.test(word)) return true;
  if (last === '게') return !/^(?:해|하|되|된|돼)/.test(next) || !/하게$/.test(word);
  if (last === '고') return isStem(word.slice(0, -1));
  if (last === '러') return GOES.test(next);
  if (last === '는') return DEPENDENT.test(next) && isStem(word.slice(0, -1));
  // 회원이신데 names a person, 무서운데 does not.
  if (last === '데') return jong(word.at(-2)) === 4 && !/..신데$/.test(word);
  if (last === '던') return /[이였었았했갔왔하되가오나리기보타자]던$/.test(word);
  if (jong(last) === 4 && next === '지') return true;
  // 식기, 감기 and 전기 have a Chinese root, 찾기 has not.
  if (last === '기') return (STEM_END.test(word.at(-2)) || STEM_JONG.has(jong(word.at(-2))) || /^[먹입놀걸]기$/.test(word)) && [raw[i + 1], raw[i + 2]].some((w, k, a) => w && AFTER_NOMINAL.test(w) && !(k && /기$/.test(a[0] || '')));
  return false;
}
// Adverbs have no ending of their own to go by. They are few, and they never name a thing.
const ADVERB = new RegExp(
  '^(?:' +
    `그냥 너무 아주 매우 꽤 무척 몹시 굉장히 엄청 완전 훨씬 더욱 덜 막 딱 또 아직 벌써 방금 금방 얼른 빨리빨리 천천히 자주 가끔 가끔씩 항상 늘 맨날 주로 거의 겨우 특히 굳이 일부러 억지로 함부로 대충 살짝 한꺼번에 한번에 만약 만약에 만일 어쩌다 아무튼
    암튼 근데 그런데 그래서 그러니까 하지만 왜 왜냐면 참 되게 도대체 도저히 전혀 별로 딱히 아무래도 차라리 오히려 무조건 절대 절대로 당장 잠시 나중에 서로 스스로 아마 역시 마침 이제 이따 이따가 만큼 만한 뿐 대로 건데 걸로 거라 거면 거라서 뭐가 뭘로 뭐라고 어쩌면 웬만하면`
      .split(/\s+/)
      .join('|') +
    ')$',
);

const ENDINGS = '에서는 에서도 에선 까지는 까진 부터는 부턴 에서 에는 엔 한테 에도 에게 까지 부터 으로 이랑 랑 이라도 라도 이나 하고 보다 처럼 만큼 마다 씩 들은 들을 들의 들도 들이 좀요 요'.split(' ');
const COUNTER =
  /^(?:명|분|개|번|장|잔|대|권|살|세|시|일|박|층|석|인|마리|곳|가지|시간|개월|주|달|병|판|줄|벌)(?:이랑|이서|이나|이면|이고|하고|씩|만|도|은|는|이|가|을|를|에|의|로|으로|까지|부터|정도|인데|짜리|쯤)?$/;
export function stripEnding(word) {
  if (ONE_CHAR.test(word) || (PARTICLE_AFTER_ONE.test(word) && !NOT_VERB.test(word))) return word[0];
  const end = ENDINGS.find((e) => word.endsWith(e) && word.length - e.length >= (/^[에까부으]/.test(e) ? 1 : 2));
  let t = end ? word.slice(0, -end.length) : word;
  if (t.length >= 3 && !KEEP_END.test(t)) t = t.replace(/(?:은|는|을|를|의|에|와|과|도|만|들|님)$/, '');
  if (t.length >= 3 && !KEEP_END.test(t) && !isPaper(t)) t = t.replace(/(?:이|가|로|나|서)$/, '');
  return t;
}
const endsInL = (w) => (w.charCodeAt(w.length - 1) - 0xac00) % 28 === 8;

// → [{ text, act, background }]: named things, with verbs and frame words left out.
export function readQuestion(question) {
  // "라스트 오더" and "라스트오더" are one word.
  question = String(question || '').replace(/라스트\s+오더/g, '라스트오더');
  const raw = question.toLowerCase().match(/[가-힣a-z0-9㎡]+(?:[.,]\d+)?/g) || [];
  // "아이가 아파서 …" explains why the customer asks. What follows is the question.
  // "아기 침대" is a bed for babies: one row has to speak about both.
  const baby = /^(?:아기|애기|유아|아동|어린이)$/;
  for (let i = 0; i < raw.length - 1; i++) {
    const next = stripEnding(raw[i + 1]);
    const pair =
      (baby.test(raw[i]) && !/^\d+(?:살|세|개월)/.test(raw[i - 1] || '') && !loose(next)) ||
      // 원장님 나이 is not an age limit.
      (/^(?:나이|연령)$/.test(next) && !PEOPLE.test(raw[i]) && !loose(raw[i]));
    if (pair && next.length > 1 && !UNIT.test(raw[i + 1]) && !VERB.test(raw[i + 1]) && !HADA.test(raw[i + 1]))
      raw.splice(i, 2, raw[i] + next);
  }
  const cut = raw.findLastIndex((w, i) => i < raw.length - 1 && ((BACKGROUND.test(w) && w.length > 2) || w === '건데'));
  const found = [];
  raw.forEach((word, i) => {
    if (UNIT.test(word) || COUNTER.test(word) || NUMERAL.test(word) || ADVERB.test(word)) return;
    const noun = (NOT_VERB.test(word) && !/[는은을할될]지도$/.test(word)) || (isVerblikeNoun(word) && !(word === '가게' && /^(?:되|된|돼|될)/.test(raw[i + 1] || '')));
    if (!noun && (ADVERBIAL.test(word) || (i === raw.length - 1 && i > 0 && CASUAL_END.test(word) && !HADA.test(word)))) return;
    const next = raw[i + 1] || '';
    if (HELPED.test(word) && HELPER.test(next) && !noun && !HELPED_NOUN.test(word)) return;
    // "타지에서 온 어른", "덩치 큰 차", "찜질 말고" and "몇 레인" describe something else.
    if (/에서$/.test(word) && /^(?:온|오신|오는|왔)/.test(next)) return;
    if (/^(?:말고|큰|작은|많은|적은|좋은|높은|낮은|넘는|넘은)$/.test(next) && i < raw.length - 2) return;
    if (raw[i - 1] === '몇') return;
    let text = word;
    let act = false;
    const hada = !noun && word.match(HADA);
    const is = !hada && word.match(COPULA);
    if (hada) [text, act] = [hada[1], true];
    else if (is) text = is[1];
    else if (!noun && (LIGHT.test(word) || VERB.test(word) || (endsInL(word) && AFTER_VERB.test(next)))) return;
    if (!noun && !is && (!hada || /하게$/.test(word)) && isInflected(word, raw, i)) {
      // Its meaning is not used, so the answer can say so.
      if (i > cut && !FRAME.has(word)) found.push({ text: word, verb: true });
      return;
    }
    text = stripEnding(text);
    const where = text !== word && /(?:에|에서|에선|한테|에게)$/.test(word);
    if (text.length < 2 || UNIT.test(text) || FRAME.has(text) || bothFrame(text)) return;
    // 점심때, 여름철, 예약창, 상품값
    if (/[때철창쯤값]$/.test(text) && loose(text.slice(0, -1))) text = text.slice(0, -1);
    text = text.replace(/히$/, '');
    if (PEOPLE.test(text) && /^(?:\d|(?:한|두|세|네|다섯|하나|둘|셋|넷)$)/.test(next)) return;
    if (/(?:가능|여부)$/.test(text)) text = text.replace(/(?:가능|여부)$/, '');
    const occasion = OCCASION.test(text) && (/(?:때|에|로)$/.test(word) || /^(?:시|때|날|자리|겸)/.test(next) || OCCASION.test(stripEnding(next)));
    if (text.length > 1 && !found.some((x) => x.text === text)) found.push({ text, act, background: i <= cut, where: where || occasion, occasion, word: word !== text && stripEnding(word) === text ? word.replace(/(?<=..)(?:은|는|이|가|을|를|도|만|와|과)$/, '') : text });
  });
  for (const [re, name, hint = false, instead] of PHRASES) {
    if (!re.test(question) || (name === '도보' && CALL.test(question))) continue;
    const at = found.findIndex((x) => x.text === instead);
    if (at >= 0) found.splice(at, 1);
    if (!found.some((x) => x.text === name)) found.push({ text: name, act: false, background: false, hint });
  }
  return found;
}

// "대표전화" is made of frame words only.
function bothFrame(t) {
  for (let i = 2; i <= t.length - 2; i++) if (FRAME.has(t.slice(0, i)) && (FRAME.has(t.slice(i)) || ATTRIBUTES.has(t.slice(i)))) return true;
  return false;
}
export const PEOPLE = /^(?:어린이|아이|아동|소아|유아|아기|애기|애|영유아|초등학생|중학생|고등학생|학생|청소년|자녀|경로|어르신|성인|어른|대인|보호자|연령|나이)$/;
export const isAttribute = (t) => ATTRIBUTES.has(t);
export const isGeneric = (t) => GENERIC.has(t);
const loose = (t) => FRAME.has(t) || ATTRIBUTES.has(t) || GENERIC.has(t);

// Every way the document may write a word. A compound such as 주차요금 is 주차 plus an attribute.
// 아기침대 is two things, and a row has to speak about both.
export function formsOf(t) {
  const own = SAME.filter((g) => g.includes(t === '고양이' ? PET_RULE : t));
  if (own.length) return [[t, ...own.flat()]];
  for (const g of SAME)
    for (const w of g) {
      if (typeof w !== 'string' || w.length < 2 || !t.includes(w)) continue;
      const rest = t.replace(w, '');
      if (loose(rest) || /^[값비료]$/.test(rest)) return [[t, ...g]];
      if (rest.length >= 2 && (t.startsWith(w) || t.endsWith(w))) return [[t], [t, ...g], [t, rest]];
    }
  for (let i = 2; i <= t.length - 2; i++) {
    if (loose(t.slice(i))) return [[t, t.slice(0, i)]];
    if (loose(t.slice(0, i)) && !GENERIC.has(t.slice(0, i))) return [[t, t.slice(i)]];
  }
  if (/^[가-힣]{2}장$/.test(t)) return [[t, t.slice(0, 2)]];
  // 통합권 is short for 통합입장권.
  if (/^[가-힣]{2}[권증료비관실장소원]$/.test(t)) return [[t, new RegExp(t.slice(0, 2) + '[가-힣]{1,4}' + t.slice(2))]];
  return [[t]];
}
// 사진 is not mentioned by 초원사진관, but 보험 is by 여행자보험은 and 대학 by 대학교.
const AFTER = '(?![가-힣])|(?=은|는|이|가|을|를|의|에|와|과|도|로|만|까|부|하|되|된|할|및|나|입|시|안|요|비|료|교|실|장|권|석|용|별|당|내|제|기|대|금|정|가|운|서|률|율|관련)';
const seen = new Map();
function has(row, form) {
  return form.some((w) => {
    if (w instanceof RegExp) return w.test(row);
    if (w === '명') return /\d\s*명/.test(row);
    if (w === '석' || w === '역') return new RegExp('(?:\\d|[가-힣])' + w).test(row);
    if (!row.includes(w)) return false;
    if (w.length !== 2 || !/^[가-힣]+$/.test(w)) return true;
    if (!seen.has(w)) seen.set(w, new RegExp('(?<![가-힣])' + w + '|' + w + '(?:' + AFTER + ')'));
    return seen.get(w).test(row);
  });
}
// forms = [whole] or [whole, first, second]
export const covers = (row, forms) => has(row, forms[0]) || (forms.length === 3 && has(row, forms[1]) && has(row, forms[2]));
