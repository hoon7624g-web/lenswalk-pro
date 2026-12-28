// WebforAI Whitepaper (2026-12-26) & Footnote-Wiki operational engine:
//  - 5-Gate AI readiness diagnostics (발견 → 읽기 → 찾기 → 답하기 → 일하기)
//  - Deterministic Fact ID generation (FNV-1a base36) for stable diffing & B2B governance
//  - Automatic "공식 자료에서 확인되지 않은 항목" extraction from 100 customer questions
//  - Structured numeric/policy rule extraction (hours/cutoff, price, age limit, cancel fee, capacity)
//  - Whitepaper Ch. 12 Step 1: 30-question standard pilot diagnostic sheet (CSV/JSON)
//  - Human review & approval merge (conflict resolution, not-confirmed edits, manual facts)

import { hostOf } from './external.js?v=lens6';
import { suggestQuestions } from './questions.js?v=lens6';

export const WHITEPAPER_META = {
  title: 'WebforAI 백서 · AI가 제대로 읽고 답하는 웹',
  publisher: '(주)AI오투오',
  publishedAt: '2026-12-26',
  updatedAt: '2026-12-29',
  pages: 19,
  experimentWindow: '2026-12-13 ~ 2026-12-29',
  totalGradedAnswers: 2400,
};

export const WHITEPAPER_FINDINGS = [
  {
    gate: '1. 발견',
    metric: '0 / 32회 (공개 당일)',
    summary: '새 시험 사이트는 공개 당일 AI 검색 32회 중 0회 노출. 검색 노출은 공식 도메인에서 12주 이상 별도 추적해야 합니다.',
  },
  {
    gate: '2. 읽기',
    metric: '직접 HTML 인용 · JS 위젯·PDF 누락',
    summary: '초기 HTML에 직접 담은 안내문은 ChatGPT가 인용했지만, JS 위젯과 40쪽 메뉴 PDF는 자동 읽기가 막히거나 누락됐습니다(12/28 실측).',
  },
  {
    gate: '3. 찾기',
    metric: '72 → 136 / 160 · 출처 16 → 126',
    summary: '짧은 조각(145자) 기준, 사실마다 대상·조건·출처를 함께 적으면 값·조건과 출처 적중률이 크게 오릅니다.',
  },
  {
    gate: '3. 찾기 (구조)',
    metric: '74 → 84 / 84 · 토큰 -35%',
    summary: '문서를 주제별로 묶고 비교표를 두면(17→9문서) 정확도는 오르고 토큰은 줄어듭니다. 반대로 1파일에 몰아넣으면 느려집니다.',
  },
  {
    gate: '3. 찾기 (없는 정보)',
    metric: 'URL 탐색 60 → 3회 · 11.7 → 7.6초',
    summary: '「공식 자료에 없음」 목록을 명시하면 AI가 없는 정보를 찾아 헤매지 않고 답변 속도도 빨라집니다.',
  },
  {
    gate: '4. 답하기 (복합 200문항)',
    metric: '41.5% → 73.5% · 시간 -67% · 수신량 -74%',
    summary: '조건 2개+ 복합 질문 200문항(규칙 에이전트)에서 정답이 83→147건으로 늘었습니다. 단, 시험 사이트 검색 노출은 0%, 남은 53건 실패는 문서 누락(33)·결론 생략(18)·계산 중단(2)이었습니다.',
  },
  {
    gate: '4. 답하기 (공공 포털 12차)',
    metric: '외부 GPT 정답·인용 70.5% → 90.5% · 토큰 -57.7%',
    summary: '공공 포털(ai4all.go.kr) 신규 100문항 최초 블라인드 실험(소유자 전용 통제)에서 필수 근거 확보 후 압축 시 외부 GPT 복합 질문이 101/101 통과했고, 120자 짧은 근거 검색도 23.3%→47.8%로 올랐습니다.',
  },
  {
    gate: '4. 답하기 (5대 AI 실측)',
    metric: '응답 3~40초 · 추천 0% 겹침 · 개명 1/8 반영',
    summary: '12/28 5대 검색·AI 직접 측정 13건에서 서비스마다 참조 채널이 달랐고, 8월 개명 반영은 1/8건, 2021년 폐업 호텔이 상위 노출되는 등 날짜·개명·다국어(한·영 6개 vs 5개) 관리가 핵심이었습니다.',
  },
  {
    gate: '5. 일하기',
    metric: '예약 준비 25.5 → 15.0초 · 중복 0건',
    summary: '예약 주소·패키지·취소 규정을 빠짐없이 제공하고, 확정은 사용자 승인·중복 방지(100동시→1건)로 처리해야 합니다.',
  },
];

// 12/28 33p multi-AI real-world measurement: service-by-service source channel map
export const AI_CHANNEL_MAP = [
  {
    service: 'ChatGPT (웹 검색)',
    speed: '24~40초',
    sources: '공식 홈페이지 · 언론 기사 · 미쉐린/식신',
    trait: '1·2차 실행 간 추천 0% 겹침(변동성 큼), 전용 코스·공식 페이지 가격 인용 비중 높음',
    action: '공식 페이지에 전용 코스·조건·가격·직통전화를 HTML 텍스트로 명시하고 개명·행사 종료일 표기',
  },
  {
    service: 'Google AI 개요 · AI 모드',
    speed: '5~10초',
    sources: 'Google 비즈니스 프로필(장소 정보) · 일반 검색 상위 글',
    trait: 'AI 모드는 장소 카드 의존도가 매우 높고, 일반 검색 상위에는 2012~2013년 오래된 글·폐업 업체도 혼재',
    action: 'Google 비즈니스 프로필(영업시간·평점·상호명·전화) 최신화 + 공식 페이지의 구조화 정보 정비',
  },
  {
    service: 'Gemini',
    speed: '11~13초',
    sources: '업종 전문 매체(웨딩H·마이웨딩 등) 기사 집중',
    trait: '재현성은 높았으나 2013년 기사를 연도 표시 없이 인용하고 옛 브랜드명(‘쉐라톤’)까지 그대로 출력',
    action: '업계 주요 매체·포털 기사의 오래된 상호명·가격·휴폐업 정보 정정 요청 및 최신 보도자료 갱신',
  },
  {
    service: 'Perplexity',
    speed: '약 3초',
    sources: '네이버 블로그(10건 중 5건) · 커뮤니티 · 전문 매체',
    trait: '가장 빠르고 짧으며 오래된 정보 가능성을 경고하나, 블로그 요약 편향·식당명 누락 발생',
    action: '공식 블로그·보도 채널에 정확한 상호·룸/메뉴 수·기준일을 일관되게 배포',
  },
  {
    service: '네이버 AI 브리핑 · AI탭',
    speed: '공개 자료 기준(미측정)',
    sources: '네이버 플레이스 · 블로그 · 카페 · 지식iN',
    trait: '방문자 리뷰·예약 가능 여부를 반영하며 네이버 예약 연동 시 대화로 예약 신청까지 연결',
    action: '네이버 스마트플레이스 정보·영업시간·휴무·네이버 예약 연동과 공식 안내 수치를 동일하게 유지',
  },
];

// 200-Q shareable report p. 6: Client 6-point homepage checklist
export const CLIENT_SIX_CHECKS = [
  { title: '복합 질문에 답이 나오는가', desc: '인원·시간·요금 등 조건이 둘 이상 붙은 실제 고객 질문을 홈페이지 글만으로 끝까지 답할 수 있는지 확인합니다.' },
  { title: '같은 사실이 페이지마다 같은가', desc: '오시는 길·FAQ·영문 페이지 간 도보 시간, 별실 수, 연령·요금 기준이 어긋나지 않는지 점검합니다.' },
  { title: '조건이 값 옆에 있는가', desc: '요금 옆에 인원·연령·주말 조건을, 영업시간 옆에 입장 마감과 라스트오더를 같은 문단에 둡니다.' },
  { title: '비슷한 상품이 제목에서 구별되는가', desc: '이름이 닮은 객실·스위트·코스는 AI도 섞으므로 핵심 차이를 한눈에 비교하는 표를 둡니다.' },
  { title: '글로 읽히는가', desc: '이미지 속 텍스트, 40쪽 PDF 메뉴판, 자바스크립트 위젯에만 담긴 안내는 AI가 놓치기 쉽습니다.' },
  { title: '검색 로봇이 들어올 수 있는가', desc: '로그인 없이 열리고 robots.txt가 AI 검색 봇을 막지 않으며 sitemap.xml과 기준일이 있는지 확인합니다.' },
];

// 200-Q shareable report p. 6: 4-step small pilot playbook
export const PILOT_FOUR_STEPS = [
  { step: 1, title: '질문 모으기', desc: '실제 상담·문의 기록에서 조건이 2개 이상 붙은 복합 질문을 30개 고릅니다.' },
  { step: 2, title: '지금 상태 재기', desc: '현재 홈페이지 기준 정답률, 누락 항목, 페이지 간 충돌을 기록합니다.' },
  { step: 3, title: '한 분야 고치기', desc: '사이트 전체가 아니라 실패가 많은 핵심 분야 하나부터 표·조건·단일 문답으로 정비합니다.' },
  { step: 4, title: '새 질문으로 다시 재기', desc: '개선에 쓰지 않은 새 질문으로 효과를 검증한 뒤 다른 분야로 넓힐지 결정합니다.' },
];

export const WHITEPAPER_NOT_PROMISED = [
  {
    claim: '"AI 검색 첫 번째에 나오게 해 드립니다"',
    reason: 'AI 서비스의 출처 선정 기준은 비공개이며, 구조 변경만으로 검색 노출 증가가 입증되지 않았습니다.',
  },
  {
    claim: '"매출이 몇 퍼센트 오릅니다"',
    reason: '매출과 방문자 변화는 자체 실험에서 측정하지 않았으며, 고객사 실제 웹에서 별도 검증이 필요합니다.',
  },
  {
    claim: '"어떤 사이트든 AI가 100% 맞게 답합니다"',
    reason: '높은 통과율은 정해 둔 질문에서 나온 결과이며, 처음 보는 질문·다른 업종에서는 결과가 달라집니다.',
  },
  {
    claim: '"AI용 파일(llms.txt 등) 하나면 충분합니다"',
    reason: 'Google 검색 공식 안내는 AI용 별도 목차 파일을 쓰지 않는다고 밝히며, 본문 구조와 빠진 정보 보완이 우선입니다.',
  },
];

export const WHITEPAPER_REFS = [
  {
    note: 'AI가 답하기까지 넘는 5고비(2,400건 자체 실험)와 우리가 약속하지 않는 4가지 원칙',
    name: 'WebforAI 백서 (2026.12.26 · 19쪽)',
    url: 'https://webforai.kr',
  },
  {
    note: '복합 질문 200문항 비교(41.5%→73.5%, 시간 -67%, 데이터 -74%)와 53건 실패 원인·6가지 자가 점검',
    name: 'WebforAI 200문항 복합 질의 실험 보고서 (2026.12)',
    url: 'https://webforai.kr',
  },
  {
    note: '구글·AI개요·AI모드·ChatGPT·Gemini·Perplexity 13건 직접 측정 및 상세 조건 조사 추적(PDF·개명·한영 불일치)',
    name: '검색·AI 서비스 비교 실측 보고서 (2026.12.28 · 33쪽)',
    url: 'https://webforai.kr',
  },
  {
    note: '공공 포털(ai4all.go.kr) 12차 블라인드 A/B 실험(외부 GPT 정답·인용 +20%p, 토큰 -57.7%, 약관 오염·120자 앞부분 배치 분석)',
    name: 'AI Agent Wiki 공공 포털 12차 A/B 실험 보고서 (2026.12)',
    url: 'https://webforai.kr',
  },
  {
    note: 'Google은 AI 기능 노출에 별도 AI 전용 파일이나 llms.txt가 필요 없으며 일반 검색 색인이 선행된다고 안내합니다.',
    name: 'Google Search Central · AI Optimization Guide (2026.12)',
    url: 'https://developers.google.com/search/docs/fundamentals/ai-optimization-guide',
  },
  {
    note: '주요 AI 크롤러 다수가 자바스크립트를 실행하지 않아 초기 HTML 본문 제공이 중요합니다.',
    name: 'Vercel AI 크롤러 조사 (2024)',
    url: 'https://vercel.com/blog/the-rise-of-the-ai-crawler',
  },
  {
    note: 'AI 웹 에이전트를 위한 에이전트 친화 웹사이트 설계 연구(모의 쇼핑몰 성공률 49.3% → 89.3% 예비 결과).',
    name: 'Elnaffar & Rashidi (arXiv:2607.12056)',
    url: 'https://arxiv.org/abs/2607.12056',
  },
  {
    note: '화면 조작보다 전용 연결·정리된 자료 제공이 더 정확하고 빨랐다는 비교 연구.',
    name: 'Steiner, Peeters & Bizer · MCP vs RAG vs NLWeb vs HTML (arXiv:2511.23281)',
    url: 'https://arxiv.org/abs/2511.23281',
  },
  {
    note: '출처 인용과 통계 수치를 보강할 때 생성형 검색 노출이 높아졌다는 연구(업종별 차이 존재).',
    name: 'GEO 논문 (arXiv:2311.09735)',
    url: 'https://arxiv.org/abs/2311.09735',
  },
];

// Deterministic FNV-1a 32-bit hash for stable Fact IDs across re-runs & diffs.
function fnv1a32(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36).padStart(7, '0').slice(0, 7);
}

export function stableFactId(entityName, label, text, origin = 'official') {
  const norm = (s) =>
    String(s || '')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();
  const slug = norm(origin).replace(/[^a-z0-9]/g, '').slice(0, 4) || 'fact';
  const seed = `${norm(entityName)}|${norm(label)}|${norm(text)}|${slug}`;
  return `wf_${slug}_${fnv1a32(seed)}`;
}

// Priority ordering for selecting high-impact missing items for "공식 자료에 없음".
const GAP_PRIORITY_GROUPS = [
  '요금·예약',
  '예약·취소',
  '주차',
  '아이·반려동물',
  '운영·휴무',
  '체크인·객실',
  '식사·시설',
  '진료·예약',
  '비용·보험',
  '메뉴·가격',
  '이용·편의',
  '위치·교통',
  '문의·결제',
  '편의 시설',
];

const GAP_SHORT_LABEL = [
  [/반려동물|반려견/, '반려동물 동반 여부'],
  [/발렛/, '발렛 주차 가능 여부'],
  [/전기차/, '전기차 충전 시설'],
  [/취소|위약금|환불/, '취소·환불 규정'],
  [/주차 요금/, '주차 요금'],
  [/주차할 수/, '주차 가능 여부'],
  [/조식.*얼마|조식.*요금/, '조식 요금'],
  [/조식이 나오/, '조식 제공 여부'],
  [/아기\s*침대|유아용품/, '아기침대·유아용품 대여'],
  [/아이.*무료|어린이/, '어린이 무료·요금 기준'],
  [/얼리\s*체크인|일찍 도착/, '얼리 체크인 가능 여부'],
  [/퇴실을 늦출|레이트/, '레이트 체크아웃 규정'],
  [/와이파이/, '무선 인터넷(Wi-Fi)'],
  [/휠체어|장애인/, '휠체어·배리어프리 편의'],
  [/흡연|담배/, '흡연·금연 구역'],
  [/짐을 맡길|수하물/, '짐 보관 서비스'],
  [/카카오톡/, '카카오톡 문의 채널'],
  [/결제|카드/, '카드·결제 수단'],
  [/할인|이벤트/, '진행 중인 할인·이벤트'],
  [/수영장/, '수영장 이용 안내'],
  [/픽업|셔틀/, '픽업·셔틀버스'],
  [/바비큐/, '바비큐 시설'],
  [/세탁/, '세탁 서비스'],
  [/주차장이 꽉/, '만차 시 인근 주차 안내'],
  [/성수기/, '성수기 기간 안내'],
  [/연박|여러 밤/, '연박 할인 여부'],
  [/세금과 봉사료/, '세금·봉사료 포함 여부'],
  [/단체/, '단체 이용 가능 여부'],
  [/미성년자/, '미성년자 이용 규정'],
];

function shortGapLabel(question) {
  for (const [re, label] of GAP_SHORT_LABEL) {
    if (re.test(question)) return label;
  }
  return String(question || '')
    .replace(/\?$/, '')
    .replace(/(?:이|가|은|는|을|를)?\s*(?:있나요|되나요|하나요|인가요|얼마인가요|어떻게 되나요|가능한가요|받을 수 있나요|쓸 수 있나요|할 수 있나요|빌릴 수 있나요|묵을 수 있나요)$/, '')
    .trim() || question;
}

// Extracts concise "공식 자료에 없음" items from 100-question missing results.
// Whitepaper Ch. 6: declaring missing facts explicitly cut AI aimless URL fetches from 60 → 3.
export function buildNotConfirmedList(hundredResult, { max = 14 } = {}) {
  if (!hundredResult?.items?.length) return [];
  const missing = hundredResult.items.filter((x) => !x.a && !x.b);
  if (!missing.length) return [];
  const rankOf = (group) => {
    const idx = GAP_PRIORITY_GROUPS.indexOf(group);
    return idx >= 0 ? idx : GAP_PRIORITY_GROUPS.length + 1;
  };
  const sorted = [...missing].sort((a, b) => rankOf(a.group) - rankOf(b.group));
  const seenLabels = new Set();
  const out = [];
  const perGroup = new Map();
  for (const item of sorted) {
    if (out.length >= max) break;
    const gCount = perGroup.get(item.group) || 0;
    if (gCount >= 3 && sorted.length > max) continue;
    const label = shortGapLabel(item.q);
    if (seenLabels.has(label)) continue;
    seenLabels.add(label);
    perGroup.set(item.group, gCount + 1);
    out.push({
      id: `nc_${fnv1a32(item.group + '|' + item.q)}`,
      group: item.group,
      label,
      question: item.q,
      status: 'not_confirmed',
      note: '현재 수집한 공개 페이지 기준 확인되지 않음 · 방문·예약 전 공식 채널 문의 필요',
    });
  }
  return out;
}

// Extracts machine-readable numeric & policy rules for calculators/validators (Whitepaper Ch. 7).
const TIME_SPAN_RE = /(\d{1,2}:\d{2})\s*[-~–]\s*(\d{1,2}:\d{2})/;
const LAST_ENTRY_RE = /(?:입장\s*마감|라스트\s*엔트리|last\s*(?:entry|admission))\s*[:·]?\s*(\d{1,2}:\d{2})/i;
const LAST_ORDER_RE = /(?:주문\s*마감|라스트\s*오더|접수\s*마감|last\s*order)\s*[:·]?\s*(\d{1,2}:\d{2})/i;
const PRICE_RE = /(\d{1,3}(?:,\d{3})+|\d+\s*만\s*(?:\d+\s*천\s*)?)\s*원/;
const AGE_RE = /(?:만\s*)?(\d{1,2})\s*(세|개월)\s*(이상|미만|이하|초과|부터|까지)/;
const CANCEL_RE = /(?:(\d+\s*일\s*(?:이?전|까지)|당일|전일(?:\s*\d{1,2}:\d{2})?))[^.,\n]{0,36}?(?:(\d{1,3}\s*%|전액\s*(?:환불|위약|부과)|무료\s*취소|환불\s*불가))/g;
const CAPACITY_RE = /(?:총\s*)?(\d[\d,]*)\s*(석|명|실|세대|대)/;

function parseKrw(raw) {
  const s = String(raw || '').replace(/\s+/g, '');
  const man = s.match(/^(\d+)만(?:(\d+)천)?$/);
  if (man) return Number(man[1]) * 10000 + (man[2] ? Number(man[2]) * 1000 : 0);
  const n = Number(s.replace(/,/g, ''));
  return Number.isFinite(n) && n > 0 ? n : null;
}

const SCOPE_PATTERNS = [
  [/전체|총\s*인원|총\s*좌석|총\s*세대|통합/, '전체·통합'],
  [/1인(?:당)?|인당/, '1인 기준'],
  [/성인|어른/, '성인'],
  [/어린이|소아|초등|아동/, '어린이'],
  [/유아|영유아|아기|개월/, '유아'],
  [/객실당|룸당|1실/, '객실당'],
  [/회사별|기관별|팀별|지점별/, '기관·팀별'],
  [/대표단|일부|부분/, '부분집단'],
  [/주말|토요일|일요일|공휴일/, '주말·공휴일'],
  [/평일|주중/, '평일·주중'],
  [/점심|런치|중식/, '점심'],
  [/저녁|디너|석식/, '저녁'],
  [/조식|아침/, '조식'],
  [/룸|별실|프라이빗/, '프라이빗 룸'],
  [/홀\s*좌석|홀\s*메뉴|일반\s*홀/, '홀 좌석'],
];

function extractTargetScope(subject, text) {
  const combined = `${subject || ''} ${text || ''}`;
  const hits = [];
  for (const [re, label] of SCOPE_PATTERNS) {
    if (re.test(combined) && !hits.includes(label)) hits.push(label);
    if (hits.length >= 2) break;
  }
  return hits.length ? hits.join(' · ') : '일반 기준';
}

function durationMinutesBetween(opens, closes) {
  const toM = (s) => {
    const m = String(s || '').match(/^(\d{1,2}):(\d{2})$/);
    return m ? Number(m[1]) * 60 + Number(m[2]) : null;
  };
  const a = toM(opens);
  const b = toM(closes);
  if (a == null || b == null) return null;
  const diff = b >= a ? b - a : b + 1440 - a;
  return diff > 0 && diff <= 1440 ? diff : null;
}

export function extractStructuredRules(docB) {
  if (!docB) return [];
  const entityName = docB.profile?.name || '';
  const all = [
    ...(docB.entries || []).filter((e) => !e.qa).map((e) => ({ ...e, origin: 'official_page', url: docB.url })),
    ...(docB.external || [])
      .filter((e) => !e.qa && e.source?.same)
      .map((e) => ({ ...e, origin: 'same_site', url: e.source.url })),
  ];
  const rules = [];
  const seen = new Set();
  const pushRule = (rule) => {
    const key = `${rule.type}|${rule.subject}|${rule.summary}`;
    if (seen.has(key)) return;
    seen.add(key);
    rules.push({
      ruleId: `rule_${fnv1a32(key)}`,
      valueOrigin: 'source_raw',
      ...rule,
    });
  };

  for (const item of all) {
    const text = String(item.text || '');
    const subject = item.label || entityName || '안내';
    const factId = stableFactId(entityName, item.label || '', text, item.origin);
    const targetScope = extractTargetScope(subject, text);

    const span = text.match(TIME_SPAN_RE);
    const entry = text.match(LAST_ENTRY_RE);
    const order = text.match(LAST_ORDER_RE);
    if (span || entry || order) {
      const opens = span?.[1] || null;
      const closes = span?.[2] || null;
      const durationMin = opens && closes ? durationMinutesBetween(opens, closes) : null;
      pushRule({
        type: 'hours_cutoff',
        factId,
        subject,
        targetScope,
        opens,
        closes,
        startTime: opens,
        endTime: closes,
        lastEntry: entry?.[1] || null,
        lastOrder: order?.[1] || null,
        derived: durationMin != null ? { durationMinutes: durationMin } : null,
        summary: [span ? `${span[1]}-${span[2]}` : '', entry ? `입장마감 ${entry[1]}` : '', order ? `주문마감 ${order[1]}` : '']
          .filter(Boolean)
          .join(' · '),
        text,
        sourceUrl: item.url,
      });
    }

    const price = text.match(PRICE_RE);
    if (price) {
      const amountKrw = parseKrw(price[1]);
      if (amountKrw) {
        pushRule({
          type: 'price',
          factId,
          subject,
          targetScope,
          amountKrw,
          currency: 'KRW',
          summary: `${amountKrw.toLocaleString('ko-KR')}원`,
          text,
          sourceUrl: item.url,
        });
      }
    }

    const age = text.match(AGE_RE);
    if (age) {
      pushRule({
        type: 'age_limit',
        factId,
        subject,
        targetScope,
        age: Number(age[1]),
        unit: age[2],
        comparator: age[3],
        summary: `${age[1]}${age[2]} ${age[3]}`,
        text,
        sourceUrl: item.url,
      });
    }

    for (const cancel of text.matchAll(CANCEL_RE)) {
      pushRule({
        type: 'cancel_fee',
        factId,
        subject,
        targetScope,
        deadline: cancel[1],
        penalty: cancel[2],
        summary: `${cancel[1]} · ${cancel[2]}`,
        text,
        sourceUrl: item.url,
      });
    }

    const cap = text.match(CAPACITY_RE);
    if (cap && /좌석|정원|수용|규모|주차|세대|객실|홀|룸/.test(subject + ' ' + text)) {
      pushRule({
        type: 'capacity',
        factId,
        subject,
        targetScope,
        count: Number(cap[1].replace(/,/g, '')),
        unit: cap[2],
        summary: `${cap[1]}${cap[2]}`,
        text,
        sourceUrl: item.url,
      });
    }

    const phone = text.match(/(?:\+82[-.\s]?\d{1,2}|0\d{1,2}|1[568]\d{2})[-.\s]\d{3,4}(?:[-.\s]\d{4})?/);
    if (phone && /전화|문의|연락|예약|직통|대표/.test(subject + ' ' + text)) {
      pushRule({
        type: 'contact_entity',
        factId,
        subject,
        entity: entityName || subject,
        targetScope,
        phone: phone[0].trim(),
        summary: `${subject} · ${phone[0].trim()}`,
        text,
        sourceUrl: item.url,
      });
    }
  }
  return rules.slice(0, 72);
}

// Detects third-party dynamic JS widgets whose text may be missed by HTML-only AI crawlers
// (Whitepaper Ch. 9 p. 13 observation: HTML direct cited vs JS widget missed).
const WIDGET_SIGNATURES = [
  [/channel\.io|ch-plugin/i, '채널톡 위젯'],
  [/kakao\.min\.js|kakao.*chat|pf\.kakao/i, '카카오 채팅 스크립트'],
  [/widget\.intercom\.io|intercomSettings/i, 'Intercom 위젯'],
  [/zendesk|zdassets\.com/i, 'Zendesk 위젯'],
  [/tawk\.to|crisp\.chat|happytalk/i, '외부 상담 위젯'],
  [/<div[^>]+id=["'](?:root|app|__next)["'][^>]*>\s*<\/div>/i, '빈 SPA 루트 컨테이너'],
];

export function detectDynamicWidgets(rawHtml) {
  const html = String(rawHtml || '');
  const found = [];
  for (const [re, name] of WIDGET_SIGNATURES) {
    if (re.test(html)) found.push(name);
  }
  return found;
}

// ─── Real-World AI Audits (12/28 33p Multi-AI & 200-Q Reports + ai4all 12-round findings) ───

// #1: PDF Trap Detector — catches menu/price/brochure PDFs whose text AI crawlers often fail to read.
const PDF_URL_RE = /\.pdf(?:$|[?#])|[?&](?:file|doc|download)=[^&]*\.pdf/i;
const PDF_CRITICAL_RE =
  /메뉴|요금|가격|코스|객실|안내|약관|브로슈어|연회|웨딩|상견례|패키지|시간표|주차|층별|진료|수술|비용|입장|menu|price|rate|brochure|guide|policy|floor|banquet|dining|fact.?sheet/i;

export function detectPdfTraps(rawHtml, baseUrl = '') {
  const html = String(rawHtml || '');
  const all = [];
  const seen = new Set();
  for (const m of html.matchAll(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    const rawHref = String(m[1] || '').trim();
    const label = String(m[2] || '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const isPdf = PDF_URL_RE.test(rawHref) || /\bpdf\b/i.test(label);
    if (!isPdf || /^javascript:/i.test(rawHref)) continue;
    let url = rawHref;
    try {
      if (baseUrl) url = new URL(rawHref, baseUrl).href;
    } catch {
      /* keep rawHref */
    }
    if (seen.has(url)) continue;
    seen.add(url);
    const critical = PDF_CRITICAL_RE.test(`${label} ${rawHref}`);
    all.push({
      label: label || url.split('/').pop() || 'PDF 문서',
      url,
      critical,
    });
  }
  const critical = all.filter((x) => x.critical);
  return { total: all.length, critical, all };
}

// #2: Similar Product / Room / Course Name Collision Detector (200-Q report: 객실 비교 0% → 50%)
const BOILERPLATE_LABELS = new Set([
  '주소', '위치', '전화', '전화번호', '대표전화', '연락처', '문의', '운영시간', '영업시간',
  '이용시간', '관람시간', '진료시간', '체크인', '체크아웃', '주차', '주차안내', '취소', '환불',
  '취소규정', '예약', '예약안내', '안내', '분류', '홈페이지', '교통', '오시는 길', '오시는길',
  '이용규정', '이용안내', '주의사항', '휴무', '휴무일', '휴관', '조식', '점심', '저녁', '중식', '석식',
  '출처', '확인일', '대표 연락처', '공식 원문', '반려동물', '복장', '연령', '시설', '편의시설',
]);
const STEM_STOP = new Set([
  '안내', '정보', '시간', '요금', '가격', '운영', '이용', '예약', '문의', '규정', '위치', '전화',
  '전화번호', '직통', '연락처', '좌석', '정원', '수용', '규모', '조식', '점심', '저녁', '중식', '석식',
  '운영시간', '영업시간', '입장', '마감', '휴무', '할인', '주차', '발렛',
  '층별', '기본', '공식', '호텔', '식당', '매장', '병원', '센터', '서비스', '및', '또는', '포함',
  '기준', '최대', '최소', '성인', '어린이', '주중', '주말', '매일', '무료', '유료', '단독', '전용',
  'ii', 'iii', 'the', 'and', 'for',
]);
const ATTR_SUFFIX_RE = /(?:전화번호|연락처|좌석\s*수|수용\s*인원|위치|운영시간|영업시간|입장\s*마감|주문\s*마감|휴무|주차|예약|취소|안내|규정)$/;
const OFFERING_HINT = /스위트|디럭스|스탠다드|마스터스|그랜드|주니어|프리미어|이그제큐티브|패밀리|테라스|트윈|더블|킹|퀸|룸|객실|코스|세트|패키지|홀|챔버|라운지|플랜|등급|타입|형|관|실|suite|deluxe|standard|room|hall|course|menu/i;

const TABLE_COL_PREFIX = /^(?:객실\s*유형|객실명|상품명|메뉴명|코스명|홀명|공간명|구분|항목|유형|타입|등급)\s+/;

export function detectSimilarItemCollisions(docB) {
  if (!docB) return { collisions: [], comparisonRows: [] };
  const sourceItems = [
    ...(docB.entries || []).filter((e) => !e.qa).map((e) => ({ ...e, srcUrl: docB.url })),
    ...(docB.external || []).filter((e) => !e.qa && e.source?.same).map((e) => ({ ...e, srcUrl: e.source.url })),
  ];
  const byName = new Map();
  for (const item of sourceItems) {
    const rawText = String(item.text || '').trim();
    const rawLabel = String(item.label || '').trim();
    let name = '';
    let specs = rawText;

    // 1) Prefer explicit "ItemName · specs" or HTML table "ColHeader ItemName | specs" from rawText first
    const dotIdx = rawText.indexOf(' · ');
    const pipeIdx = rawText.indexOf(' | ');
    if (pipeIdx > 1 && pipeIdx <= 48) {
      name = rawText.slice(0, pipeIdx).replace(TABLE_COL_PREFIX, '').trim();
      specs = rawText.slice(pipeIdx + 3).trim();
    } else if (dotIdx > 1 && dotIdx <= 54) {
      name = rawText.slice(0, dotIdx).trim();
      specs = rawText.slice(dotIdx + 3).trim();
    } else if (rawLabel) {
      name = rawLabel;
    }

    if (!name || name.length < 3 || name.length > 54) continue;
    const normKey = name.replace(/\s+/g, '');
    if (BOILERPLATE_LABELS.has(name) || BOILERPLATE_LABELS.has(normKey) || ATTR_SUFFIX_RE.test(name)) continue;
    if (!OFFERING_HINT.test(name) && !/\d+(?:\.\d+)?\s*(?:㎡|평|원|명|석|인)/.test(specs)) continue;
    if (!byName.has(name)) {
      byName.set(name, { name, specs: specs || rawText, sourceUrl: item.srcUrl || docB.url });
    } else if (specs && !byName.get(name).specs.includes(specs.slice(0, 14))) {
      const prev = byName.get(name);
      if (prev.specs.length < 140) prev.specs = `${prev.specs} · ${specs}`.slice(0, 180);
    }
  }

  const names = [...byName.keys()];
  const stemMap = new Map();
  for (const name of names) {
    const tokens = (name.toLowerCase().match(/[가-힣a-z]{2,}/g) || []).filter((t) => !STEM_STOP.has(t));
    for (const tok of new Set(tokens)) {
      if (!stemMap.has(tok)) stemMap.set(tok, []);
      stemMap.get(tok).push(name);
    }
  }

  const collisions = [];
  const collidedNames = new Set();
  const sortedStems = [...stemMap.entries()]
    .filter(([, list]) => list.length >= 2)
    .sort((a, b) => b[1].length - a[1].length || b[0].length - a[0].length);

  for (const [stem, list] of sortedStems) {
    const sig = [...list].sort().join('|');
    if (collisions.some((c) => [...c.items].sort().join('|') === sig)) continue;
    collisions.push({ stem, items: list, count: list.length });
    for (const n of list) collidedNames.add(n);
    if (collisions.length >= 6) break;
  }

  const comparisonRows = [...collidedNames]
    .slice(0, 12)
    .map((n) => byName.get(n))
    .filter(Boolean);
  return { collisions, comparisonRows };
}

// #3: Freshness, Missing Visible Date & Expired Promotion / Stale Year Auditor (12/28 33p report)
const META_DATE_RE =
  /<meta\b[^>]+(?:property|name)=["'](?:article:modified_time|og:updated_time|last-modified|dateModified|DC\.date\.modified)["'][^>]*content=["'](\d{4}-\d{2}-\d{2})/i;
const JSONLD_DATE_RE = /"dateModified"\s*:\s*"(\d{4}-\d{2}-\d{2})/;
const TIME_TAG_RE = /<time\b[^>]+datetime=["'](\d{4}-\d{2}-\d{2})/i;
const VISIBLE_DATE_TEXT_RE =
  /(?:기준일|적용일|시행일|개정일|최종\s*수정|업데이트|갱신일|작성일)\s*[:·]?\s*(20\d{2}[.\-/년]\s*\d{1,2}[.\-/월]\s*\d{1,2})|(20\d{2}[.\-/년]\s*\d{1,2}[.\-/월]\s*\d{1,2}\s*일?)\s*(?:기준|적용|시행|수정|갱신)/;
const PROMO_END_RE =
  /(?:행사|이벤트|프로모션|특가|한정|패키지|운영\s*기간|할인|코스|모집|접수)[^.\n]{0,60}?(?:(20\d{2})[.\-/년]\s*)?(\d{1,2})[.\-/월]\s*(\d{1,2})\s*일?\s*(?:까지|종료)/;
const HISTORY_LINE_RE = /설립|개관|개업|창립|유산|역사|건축|준공|지정|문화재|탄생|개교|창업|리뉴얼|개보수|수상/;

function parseIsoDate(s) {
  const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
}

export function auditFreshnessAndNaming(docA, parsedA, docB, referenceDate = '') {
  const refStr = /^\d{4}-\d{2}-\d{2}/.test(referenceDate) ? referenceDate.slice(0, 10) : new Date().toISOString().slice(0, 10);
  const refDate = parseIsoDate(refStr) || new Date();
  const refYear = refDate.getUTCFullYear();
  const rawHtml = String(docA?.raw || '');

  let visibleDate =
    rawHtml.match(META_DATE_RE)?.[1] ||
    rawHtml.match(JSONLD_DATE_RE)?.[1] ||
    rawHtml.match(TIME_TAG_RE)?.[1] ||
    null;

  const contentRows = (parsedA?.rows || []).filter((r) => !r.nav && !r.footer);
  if (!visibleDate) {
    for (const r of contentRows) {
      if (/copyright|©/i.test(r.text)) continue;
      const m = r.text.match(VISIBLE_DATE_TEXT_RE);
      if (m) {
        visibleDate = (m[1] || m[2] || '').replace(/\s+/g, ' ').trim();
        break;
      }
    }
  }
  const hasVisibleDate = Boolean(visibleDate);

  const expiredPromoLines = [];
  const staleYearMentions = [];
  const scanTexts = [
    ...contentRows.map((r) => r.text),
    ...((docB?.entries || []).filter((e) => !e.qa).map((e) => e.text)),
  ];
  const seenPromo = new Set();
  const seenStale = new Set();

  for (const text of scanTexts) {
    if (!text) continue;
    const pm = text.match(PROMO_END_RE);
    if (pm) {
      const y = pm[1] ? Number(pm[1]) : refYear;
      const mo = Number(pm[2]);
      const d = Number(pm[3]);
      if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) {
        const endDate = new Date(Date.UTC(y, mo - 1, d));
        const daysAgo = Math.floor((refDate - endDate) / 86400000);
        if (daysAgo > 14 && daysAgo < 1500) {
          const endedAt = `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
          const key = `${endedAt}|${text.slice(0, 30)}`;
          if (!seenPromo.has(key)) {
            seenPromo.add(key);
            expiredPromoLines.push({ text: text.slice(0, 120), endedAt, daysAgo });
          }
        }
      }
    }

    if (!HISTORY_LINE_RE.test(text) && !/copyright|©/i.test(text)) {
      const years = [...text.matchAll(/\b(20\d{2})\s*년?/g)].map((x) => Number(x[1]));
      if (years.length && Math.max(...years) <= refYear - 2 && Math.max(...years) >= 2010) {
        const key = text.slice(0, 40);
        if (!seenStale.has(key) && /요금|가격|행사|코스|메뉴|프로모션|패키지|운영|안내|할인|이벤트/.test(text)) {
          seenStale.add(key);
          staleYearMentions.push({ year: Math.max(...years), text: text.slice(0, 120) });
        }
      }
    }
  }

  const riskLevel =
    expiredPromoLines.length > 0 ? 'fail' : !hasVisibleDate || staleYearMentions.length > 0 ? 'warn' : 'pass';
  return {
    referenceDate: refStr,
    hasVisibleDate,
    visibleDate,
    expiredPromoLines: expiredPromoLines.slice(0, 6),
    staleYearMentions: staleYearMentions.slice(0, 6),
    riskLevel,
  };
}

// #4: Multilingual Divergence Risk Detector (12/28 33p report: 무궁화 국문 별실 6개 vs 영문 별실 5개)
const LANG_HREF_RE = /(?:^|\/)(en|eng|en-us|ja|jp|zh|cn|zh-cn)(?:\/|$|[?#])|[?&]lang=(en|eng|ja|jp|zh|cn)\b|^#(en|eng|jp|cn)$/i;
const LANG_LABEL_RE = /^(?:EN|ENG|ENGLISH|JP|JPN|日本語|CN|CHN|中文)$/i;
const NORM_LANG = (code) => {
  const c = String(code || '').toLowerCase();
  if (/^en/.test(c)) return 'en';
  if (/^(?:ja|jp|日)/.test(c)) return 'ja';
  if (/^(?:zh|cn|中)/.test(c)) return 'zh';
  return c.slice(0, 2);
};

export function detectMultilingualRisk(docA, parsedA) {
  const langs = new Set();
  const links = [];
  const seen = new Set();
  for (const h of parsedA?.telemetry?.hreflangs || []) {
    const code = NORM_LANG(h.lang || h);
    if (code && code !== 'ko' && code !== 'x-') {
      langs.add(code);
      if (h.href && !seen.has(h.href)) {
        seen.add(h.href);
        links.push({ lang: code, href: h.href, label: `hreflang=${h.lang}` });
      }
    }
  }
  const html = String(docA?.raw || '');
  for (const m of html.matchAll(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    const href = String(m[1] || '').trim();
    const label = String(m[2] || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    const hm = href.match(LANG_HREF_RE);
    const lm = LANG_LABEL_RE.test(label);
    if (!hm && !lm) continue;
    const code = NORM_LANG(hm ? hm[1] || hm[2] || hm[3] : label);
    if (!code || code === 'ko') continue;
    langs.add(code);
    if (!seen.has(href)) {
      seen.add(href);
      links.push({ lang: code, href, label: label || code.toUpperCase() });
    }
  }
  const languages = [...langs];
  return {
    hasMultilingual: languages.length > 0,
    languages,
    links: links.slice(0, 6),
  };
}

// ai4all 12-round Discovery #1: Policy / Privacy Boilerplate Pollution Detector
// (In ai4all Rounds 6-10, Privacy Policy occupied 24.1% of corpus and hijacked operational first-doc retrieval.)
const POLICY_BOILERPLATE_RE =
  /개인정보\s*처리\s*방침|개인정보\s*수집|개인정보\s*보호|이용\s*약관|이메일\s*무단\s*수집|쿠키\s*정책|저작권\s*정책|정보주체|제\s*\d+\s*조\s*\(|보유\s*및\s*이용\s*기간|개인정보\s*보호\s*책임자/;

export function detectPolicyBoilerplatePollution(parsedA, docB) {
  const rows = [
    ...((parsedA?.rows || []).filter((r) => !r.nav).map((r) => r.text)),
    ...((docB?.external || []).filter((e) => !e.qa && e.source?.same).map((e) => e.text)),
  ];
  let totalChars = 0;
  let policyChars = 0;
  const examples = [];
  let policyRows = 0;
  for (const t of rows) {
    const s = String(t || '').trim();
    if (!s) continue;
    totalChars += s.length;
    if (POLICY_BOILERPLATE_RE.test(s)) {
      policyRows++;
      policyChars += s.length;
      if (examples.length < 3) examples.push(s.slice(0, 80));
    }
  }
  const policyCharPct = totalChars > 0 ? Math.round((policyChars / totalChars) * 100) : 0;
  const polluted = policyCharPct >= 18 || policyRows >= 6;
  return {
    policyRows,
    totalRows: rows.length,
    policyCharPct,
    polluted,
    examples,
  };
}

// ai4all 12-round Discovery #2 & #3: Source Core-Expression Preservation & Lead-120 Density Auditor
const ANCHOR_PHONE_RE = /(?:\+82[-.\s]?\d{1,2}|0\d{1,2}|1[568]\d{2})[-.\s]\d{3,4}(?:[-.\s]\d{4})?/g;
const ANCHOR_PRICE_RE = /\d{1,3}(?:,\d{3})+\s*원|\d+\s*만\s*(?:\d+\s*천\s*)?원/g;
const ANCHOR_TIME_RE = /\d{1,2}:\d{2}/g;
const ANCHOR_NEGATION_RE = /제공하지\s*않|이용\s*불가|입장\s*불가|반입\s*금지|동반\s*불가|환불\s*불가|정기\s*휴무|정기\s*휴관|정기\s*휴진/g;

export function auditCompressionPreservation(parsedA, docB) {
  const contentA = (parsedA?.rows || [])
    .filter((r) => !r.nav && !r.footer && !POLICY_BOILERPLATE_RE.test(r.text))
    .map((r) => r.text)
    .join('\n');
  const textB = String(docB?.raw || '');
  const normB = textB.replace(/\s+/g, '');

  const anchors = new Set();
  for (const re of [ANCHOR_PHONE_RE, ANCHOR_PRICE_RE, ANCHOR_TIME_RE, ANCHOR_NEGATION_RE]) {
    for (const m of contentA.matchAll(re)) {
      const val = String(m[0] || '').trim();
      if (val.length >= 4) anchors.add(val);
    }
  }

  let preserved = 0;
  const lostSamples = [];
  const normDigitsB = textB.replace(/[^\d]/g, '');
  for (const a of anchors) {
    const compact = a.replace(/\s+/g, '');
    const intlPhoneDigits = /^\+82/.test(compact) ? '0' + compact.replace(/^\+82/, '').replace(/\D/g, '') : '';
    const hit =
      textB.includes(a) ||
      normB.includes(compact) ||
      (intlPhoneDigits.length >= 9 && normDigitsB.includes(intlPhoneDigits));
    if (hit) preserved++;
    else if (lostSamples.length < 5) lostSamples.push(a);
  }
  const totalAnchors = anchors.size;
  const preservationPct = totalAnchors > 0 ? Math.round((preserved / totalAnchors) * 100) : 100;

  // Lead-120 density on docB core & rule facts: self-contained facts whose value fits within 120 chars.
  const coreAndRule = (docB?.entries || []).filter((e) => !e.qa && (e.rank === 1 || e.rank === 2));
  const lead120CoreCount = coreAndRule.filter((e) => {
    const line = `${e.label ? e.label + ' · ' : ''}${e.text || ''}`;
    return line.length > 0 && line.length <= 120;
  }).length;
  const totalCoreCount = coreAndRule.length;
  const lead120PctB = totalCoreCount > 0 ? Math.round((lead120CoreCount / totalCoreCount) * 100) : 100;

  return {
    totalAnchors,
    preservedAnchors: preserved,
    preservationPct,
    lostSamples,
    lead120CoreCount,
    totalCoreCount,
    lead120PctB,
  };
}

// #5: Compound Multi-Condition Question Generator (200-Q report: 2+ condition queries)
export function generateCompoundQuestions(docB, profile, audits = null) {
  if (!docB) return [];
  const entity = profile?.name || '이곳';
  const rules = extractStructuredRules(docB);
  const fullText = `${docB.raw || ''}`;
  const collisions = audits?.similarCollisions || docB.similarCollisions || detectSimilarItemCollisions(docB);
  const out = [];
  const push = (q, conditions) => {
    if (out.some((x) => x.q === q)) return;
    out.push({ q, conditions, checksConclusion: true });
  };

  const hasHours = rules.some((r) => r.type === 'hours_cutoff') || /\d{1,2}:\d{2}/.test(fullText);
  const hasCutoff = rules.some((r) => r.lastEntry || r.lastOrder) || /입장\s*마감|주문\s*마감|접수\s*마감/.test(fullText);
  const hasPrice = rules.some((r) => r.type === 'price') || /\d[\d,]*\s*원/.test(fullText);
  const hasCancel = rules.some((r) => r.type === 'cancel_fee') || /취소|환불|위약금/.test(fullText);
  const hasParking = /주차|발렛/.test(fullText);
  const hasAge = rules.some((r) => r.type === 'age_limit') || /어린이|유아|초등|만\s*\d+세/.test(fullText);
  const hasCapacity = rules.some((r) => r.type === 'capacity') || /좌석|정원|수용|별실|룸/.test(fullText);
  const hasPhone = Boolean(profile?.directPhone) || /\d{2,4}-\d{3,4}-\d{4}/.test(fullText);

  if (hasHours && hasPrice) {
    push(
      hasCutoff
        ? `${entity}에서 성인 2명·어린이 1명이 이용할 때 요금과 마감 시각 조건을 함께 알려 주세요.`
        : `${entity} 이용 시 운영시간과 요금 기준을 함께 알려 주세요.`,
      hasCutoff ? ['인원·요금', '입장·주문 마감'] : ['운영시간', '요금 기준'],
    );
  }
  if (collisions.comparisonRows.length >= 2) {
    const a = collisions.comparisonRows[0].name;
    const b = collisions.comparisonRows[1].name;
    const lastCh = a.replace(/\s*\([^)]*\)\s*$/, '').slice(-1).charCodeAt(0);
    const wa = lastCh >= 0xac00 && lastCh <= 0xd7a3 && (lastCh - 0xac00) % 28 !== 0 ? '과' : '와';
    push(`${a}${wa} ${b}의 규모·조건·요금 차이는 무엇인가요?`, ['유사 상품 구별', '스펙·요금 비교']);
  }
  if (hasCancel && (hasPhone || hasHours)) {
    push(`예약 취소 시 위약금 기준과 직통 문의 전화번호를 함께 알려 주세요.`, ['취소·위약금', '직통 문의']);
  }
  if (hasAge && (hasParking || hasHours)) {
    push(`어린이 동반 시 이용 제한 조건과 ${hasParking ? '주차 요금·무료 기준' : '운영시간'}을 함께 알려 주세요.`, [
      '연령 제한',
      hasParking ? '주차 조건' : '운영시간',
    ]);
  }
  if (hasCapacity && (hasPrice || hasPhone)) {
    push(`단체 또는 모임 이용 시 수용 인원(좌석·룸)과 ${hasPrice ? '요금·예약 조건' : '문의 전화번호'}을 함께 알려 주세요.`, [
      '수용 규모',
      hasPrice ? '요금·예약' : '문의처',
    ]);
  }
  if (!out.length && (hasHours || hasPhone)) {
    push(`${entity}의 운영시간, 위치, 직통 전화번호를 한 번에 알려 주세요.`, ['운영시간', '위치', '연락처']);
  }
  return out.slice(0, 5);
}

// Unified runner for all real-world AI audits & ai4all cross-domain quality checks.
export function runRealWorldAudits({ docA, parsedA, docB, profile, referenceDate = '' }) {
  const pdfTraps = detectPdfTraps(docA?.raw || '', docA?.url || '');
  const similarCollisions = detectSimilarItemCollisions(docB);
  const freshness = auditFreshnessAndNaming(docA, parsedA, docB, referenceDate);
  const multilingual = detectMultilingualRisk(docA, parsedA);
  const policyPollution = detectPolicyBoilerplatePollution(parsedA, docB);
  const preservation = auditCompressionPreservation(parsedA, docB);
  const compoundQuestions = generateCompoundQuestions(docB, profile, { similarCollisions });
  return {
    pdfTraps,
    similarCollisions,
    freshness,
    multilingual,
    policyPollution,
    preservation,
    compoundQuestions,
  };
}

// Whitepaper p. 2: "AI가 답하기까지 넘는 다섯 고비" live site diagnostic (enriched with 12/28 & ai4all audits).
export function evaluateFiveGates({ docA, parsedA, factsA, docB, parsedB, scorecard, hundred, profile }) {
  const gateA = scorecard?.crawlerGate?.a;
  const hasCanonical = /<link[^>]+rel=["']canonical["']/i.test(docA?.raw || '');
  const widgets = detectDynamicWidgets(docA?.raw || '');
  const snr = Math.round(parsedA?.telemetry?.htmlSignalPct || 0);
  const rules = extractStructuredRules(docB);
  const internalConflicts = docB?.internalConflicts || [];
  const externalConflicts = docB?.conflicts || [];
  const audits = docB?.realWorldAudits || runRealWorldAudits({ docA, parsedA, docB, profile });
  const { pdfTraps, similarCollisions, freshness, multilingual, policyPollution, preservation } = audits;

  // 1. 발견 (Discover)
  let discoverStatus = 'info';
  let discoverValue = '예시 문서';
  let discoverDetail =
    '실제 주소를 입력하면 robots.txt(AI 검색 봇 허용 여부), sitemap.xml, canonical을 점검합니다. 실제 AI 검색 노출 여부는 공식 도메인 적용 후 12주 추적으로 확인합니다(백서 9·13장).';
  if (gateA?.measured) {
    if (gateA.status === 'fail') {
      discoverStatus = 'fail';
      discoverValue = `검색 봇 ${gateA.blockedCount}종 차단`;
      discoverDetail = `${gateA.summary}. 검색 봇이 막혀 있으면 AI 검색이 원문을 수집하지 못합니다.`;
    } else if (!docA?.crawler?.hasSitemap || !hasCanonical) {
      discoverStatus = 'warn';
      discoverValue = '검색 봇 허용 · 메타 일부 누락';
      discoverDetail = `${gateA.summary}${hasCanonical ? '' : ' · canonical 태그 없음'}. 실제 AI 검색 노출은 별도 12주 추적이 필요합니다.`;
    } else {
      discoverStatus = 'pass';
      discoverValue = '수집 경로 양호';
      discoverDetail = `${gateA.summary} · canonical 확인됨. (실제 AI 검색 노출은 공식 사이트에서 12주 추적 필요)`;
    }
  } else if (!hasCanonical) {
    discoverStatus = 'warn';
    discoverValue = 'canonical 미확인';
    discoverDetail = '대표 URL(canonical)이 빠져 있습니다. 실제 주소를 입력하면 robots.txt와 sitemap.xml까지 점검합니다.';
  }

  // 2. 읽기 (Read) — HTML + dynamic widgets + PDF menu/price traps
  let readStatus = 'pass';
  let readValue = `초기 HTML 본문 ${snr}%`;
  let readDetail = `자바스크립트 없이 초기 HTML에서 본문 ${parsedA?.rows?.length || 0}행을 바로 읽었습니다.`;
  if (docA?.renderedFallback) {
    readStatus = 'fail';
    readValue = 'JS 실행 전 본문 부재';
    readDetail = '초기 HTML에 본문이 비어 있어 자바스크립트를 실행하지 않는 AI 크롤러는 내용을 놓칩니다(백서 9장 · Vercel 2024).';
  } else if (widgets.length || pdfTraps.critical.length || snr < 35) {
    readStatus = 'warn';
    readValue = [
      widgets.length ? `동적 위젯 ${widgets.length}건` : '',
      pdfTraps.critical.length ? `핵심 PDF ${pdfTraps.critical.length}건` : '',
      !widgets.length && !pdfTraps.critical.length ? `본문 비율 ${snr}% (잡음 많음)` : '',
    ]
      .filter(Boolean)
      .join(' · ');
    readDetail = [
      widgets.length ? `${widgets.join(', ')} 감지 — 화면에 나중에 끼워 넣은 안내는 AI가 읽지 못할 수 있습니다(백서 9장).` : '',
      pdfTraps.critical.length
        ? `메뉴·요금·안내 PDF ${pdfTraps.critical.length}건(${pdfTraps.critical.slice(0, 2).map((p) => p.label).join(', ')}) — 자동 읽기가 막힐 수 있어 HTML 본문 병행이 필요합니다(12/28 실측).`
        : '',
      snr < 35 ? `메뉴·푸터 비중이 높아 초기 HTML 본문 비율이 ${snr}%입니다.` : '',
    ]
      .filter(Boolean)
      .join(' ');
  }

  // 3. 찾기 (Find) — 100-Q coverage + similar item collisions + legal boilerplate pollution + source preservation
  const totalQ = hundred?.total || 0;
  const aQ = hundred?.a || 0;
  const bQ = hundred?.b || 0;
  const missingQ = Math.max(0, totalQ - bQ);
  const firstRow = factsA?.firstCoreFactRow || null;
  let findStatus = 'pass';
  let findValue = totalQ ? `기존 ${aQ} → 위키 ${bQ}건` : `첫 핵심 정보 ${firstRow || '?'}행`;
  if (totalQ && aQ < Math.round(totalQ * 0.25)) findStatus = 'fail';
  else if (
    (totalQ && aQ < Math.round(totalQ * 0.45)) ||
    (firstRow && firstRow > 25) ||
    similarCollisions.collisions.length > 0 ||
    policyPollution.polluted
  ) {
    findStatus = 'warn';
  }
  const findExtras = [];
  if (similarCollisions.collisions.length) {
    findExtras.push(
      `유사 명칭 상품·객실 충돌 ${similarCollisions.collisions.length}그룹(${similarCollisions.collisions[0].items.slice(0, 2).join(' vs ')}) — 비교표로 구분했습니다(200문항 보고서).`,
    );
  }
  if (policyPollution.polluted) {
    findExtras.push(`약관·개인정보 문구 비중 ${policyPollution.policyCharPct}% — 운영 안내 검색을 가로챌 수 있어 분리를 권장합니다(공공 포털 12차 실증).`);
  }
  if (preservation.totalAnchors > 0) {
    findExtras.push(`원문 핵심 표현 보존 ${preservation.preservationPct}% · 120자 앞부분 배치 ${preservation.lead120PctB}%.`);
  }
  const findDetail =
    (totalQ
      ? `업종 고객 질문 ${totalQ}개 중 기존 페이지에서 ${aQ}개, 정리된 위키에서 ${bQ}개의 답을 글로 확인했습니다. 확인되지 않은 ${missingQ}개 중 핵심 항목은 「공식 자료에 없음」으로 명시합니다(백서 6장: 60→3회).`
      : `기존 문서 첫 핵심 정보는 ${firstRow || '미발견'}행에 있습니다.`) +
    (findExtras.length ? ' ' + findExtras.join(' ') : '');

  // 4. 답하기 (Answer) — conflicts + freshness/expired promos + multilingual sync + scoped numeric rules
  const conflictTotal = internalConflicts.length + externalConflicts.length + (profile?.conflictingFooterPhone ? 1 : 0);
  const hasExceptions = Boolean(profile?.exceptions?.length);
  let answerStatus = 'pass';
  let answerValue = rules.length ? `숫자 규칙 ${rules.length}건 · 충돌 0건` : '충돌 0건';
  if (internalConflicts.length > 0) {
    answerStatus = 'fail';
    answerValue = `내부 수치 충돌 ${internalConflicts.length}건`;
  } else if (freshness.expiredPromoLines.length > 0) {
    answerStatus = 'warn';
    answerValue = `종료 행사 잔존 ${freshness.expiredPromoLines.length}건`;
  } else if (conflictTotal > 0 || !freshness.hasVisibleDate || multilingual.hasMultilingual || !hasExceptions) {
    answerStatus = 'warn';
    answerValue =
      conflictTotal > 0
        ? `출처·연락처 상충 ${conflictTotal}건`
        : !freshness.hasVisibleDate
          ? '기준일 미표기 · 보강 권장'
          : multilingual.hasMultilingual
            ? `다국어(${multilingual.languages.join('/').toUpperCase()}) 동기화 점검`
            : '예외·마감 조건 보강 권장';
  }
  const answerDetail = [
    internalConflicts.length ? `같은 사이트 페이지 간 수치 충돌 ${internalConflicts.length}건(원문 통일 필요).` : '',
    profile?.conflictingFooterPhone ? `본문 직통번호와 하단 대표번호(${profile.conflictingFooterPhone})가 혼재.` : '',
    externalConflicts.length ? `외부 출처 상충 ${externalConflicts.length}건(공식 우선 표기).` : '',
    freshness.expiredPromoLines.length
      ? `종료된 행사·기간 안내 ${freshness.expiredPromoLines.length}건(${freshness.expiredPromoLines[0].endedAt} 종료) 감지 — AI가 지난 조건을 현재 혜택으로 오안내할 수 있습니다(12/28 실측).`
      : '',
    !freshness.hasVisibleDate ? '원문에 기준일·수정일이 없어 AI가 최신 여부를 판단하기 어렵습니다.' : '',
    multilingual.hasMultilingual
      ? `다국어 페이지(${multilingual.languages.join(', ').toUpperCase()}) 감지 — 한·영 페이지 간 별실 수·요금 불일치 여부를 함께 확인하세요(12/28 실측).`
      : '',
    rules.length
      ? `적용 대상(scope)이 포함된 숫자·시간·취소 규칙 ${rules.length}건을 구조화했습니다(백서 7장 · 12차 실증).`
      : '복잡한 조건·마감 규정이 있으면 숫자와 예외를 같은 줄에 적어야 오답을 줄입니다.',
  ]
    .filter(Boolean)
    .join(' ');

  // 5. 일하기 (Act — Booking / Action readiness, Whitepaper Ch. 8)
  const fullText = `${parsedA?.fullText || ''}\n${docB?.raw || ''}`;
  const rawHtml = String(docA?.raw || '');
  const hasBooking =
    /예약|booking|reserv|신청|접수|상담\s*신청|구매|주문|캐치테이블|네이버\s*예약/i.test(fullText) ||
    /href=["'][^"']*(?:reserv|book|order|apply|catchtable)/i.test(rawHtml);
  const hasPrice = Boolean(profile?.price || rules.some((r) => r.type === 'price') || /\d[\d,]*\s*원/.test(fullText));
  const hasCancel = Boolean(rules.some((r) => r.type === 'cancel_fee') || /취소|환불|위약금|변경\s*규정/i.test(fullText));
  const hasContact = Boolean(profile?.directPhone || /[\w.+-]+@[\w-]+\.[a-z]{2,}/i.test(fullText));
  const checks = [
    ['예약·신청 경로', hasBooking],
    ['요금·가격', hasPrice],
    ['취소·환불 규정', hasCancel],
    ['직통 문의', hasContact],
  ];
  const readyCount = checks.filter(([, ok]) => ok).length;
  const missingAct = checks.filter(([, ok]) => !ok).map(([name]) => name);
  const actStatus = readyCount === 4 ? 'pass' : readyCount >= 2 ? 'warn' : 'fail';
  const actValue = `예약 준비 요소 ${readyCount} / 4`;
  const actDetail = missingAct.length
    ? `확인됨: ${checks.filter(([, ok]) => ok).map(([n]) => n).join(', ') || '없음'} · 빠진 요소: ${missingAct.join(', ')}. 아무리 좋은 구조도 빠진 예약 주소·요금·취소 규정을 대신하지 못합니다(백서 8장).`
    : '예약 경로·요금·취소 규정·직통 문의가 모두 확인되었습니다. 실제 확정 단계는 사용자 승인 및 중복 방지 연동이 필요합니다(백서 8장).';

  return [
    { step: 1, id: 'discover', name: '발견', subtitle: 'AI가 웹을 찾음', status: discoverStatus, value: discoverValue, detail: discoverDetail },
    { step: 2, id: 'read', name: '읽기', subtitle: '글을 빠짐없이 받음', status: readStatus, value: readValue, detail: readDetail },
    { step: 3, id: 'find', name: '찾기', subtitle: '필요한 사실을 고름', status: findStatus, value: findValue, detail: findDetail },
    { step: 4, id: 'answer', name: '답하기', subtitle: '조건·근거와 답함', status: answerStatus, value: answerValue, detail: answerDetail },
    { step: 5, id: 'act', name: '일하기', subtitle: '예약·구매를 준비', status: actStatus, value: actValue, detail: actDetail },
  ];
}

// Whitepaper Ch. 12 Step 1: 30-question standard customer pilot diagnostic sheet.
const STANDARD_UNANSWERABLE = [
  '대표자 개인 출생 연도와 학력은 어떻게 되나요?',
  '현재 임직원 평균 연봉과 전체 직원 수는 몇 명인가요?',
  '내년 하반기 미공개 신규 프로모션 할인율은 몇 퍼센트인가요?',
  '오늘 실시간 잔여 좌석 또는 남은 객실은 정확히 몇 개인가요?',
  '내부 비공개 법인 계약 단가는 얼마인가요?',
];

export function buildStandard30Diagnostics({ docA, docB, profile, hundred, gates }) {
  const rows = [];
  const seen = new Set();
  const addRow = (entry) => {
    if (seen.has(entry.question)) return;
    seen.add(entry.question);
    rows.push({ no: rows.length + 1, ...entry });
  };

  // 1) Prioritize page-specific suggested questions (up to 4) + compound multi-condition queries (up to 5)
  const suggested = !docB?.supplied && docB?.entries ? suggestQuestions(docB, docA?.proposed).slice(0, 4) : [];
  for (const s of suggested) {
    addRow({
      category: '페이지 핵심',
      kind: '답 있음(추정)',
      question: s.q,
      aFound: '직접 확인 필요',
      aSnippet: '',
      bFound: '위키 반영',
      bSnippet: '',
      suspectedGate: '3. 찾기 / 4. 답하기',
      goldAnswer: '',
      aiAnswer: '',
      citedCoreEvidence: '',
    });
  }
  const compounds = docB?.compoundQuestions || generateCompoundQuestions(docB, profile);
  for (const c of compounds.slice(0, 5)) {
    if (rows.length >= 9) break;
    addRow({
      category: `복합 조건 (${c.conditions.join('+')})`,
      kind: '복합 질문(2조건+)',
      question: c.q,
      aFound: '직접 확인 필요',
      aSnippet: '',
      bFound: '위키 반영',
      bSnippet: '',
      suspectedGate: '3. 찾기 / 4. 답하기 (복합·결론)',
      goldAnswer: '',
      aiAnswer: '',
      citedCoreEvidence: '',
    });
  }

  // 2) Sample diverse customer questions from the 100-question matrix until 25 answerable slots
  const items = hundred?.items || [];
  const buckets = [
    items.filter((x) => !x.a && x.b), // wiki-only wins
    items.filter((x) => x.a && x.b), // both found
    items.filter((x) => !x.a && !x.b), // missing on site (to verify with client)
    items.filter((x) => x.a && !x.b), // original-only
  ];
  const targets = [9, 8, 7, 2];
  for (let bi = 0; bi < buckets.length; bi++) {
    let taken = 0;
    const seenGroups = new Map();
    for (const item of buckets[bi]) {
      if (rows.length >= 25 || taken >= targets[bi]) break;
      const gc = seenGroups.get(item.group) || 0;
      if (gc >= 2 && buckets[bi].length > targets[bi]) continue;
      seenGroups.set(item.group, gc + 1);
      addRow({
        category: item.group,
        kind: item.a || item.b ? '답 있음' : '정보 누락(확인 필요)',
        question: item.q,
        aFound: item.a ? '확인' : '미확인',
        aSnippet: item.a?.text || '',
        bFound: item.b ? '확인' : '미확인',
        bSnippet: item.b?.text || '',
        suspectedGate: !item.a && !item.b ? '3. 찾기 (원문 누락)' : !item.a && item.b ? '3. 찾기 (페이지 분산)' : '4. 답하기 (정확도·근거)',
        goldAnswer: item.b?.text || item.a?.text || '',
        aiAnswer: '',
        citedCoreEvidence: '',
      });
      taken++;
    }
  }
  for (const item of items) {
    if (rows.length >= 25) break;
    addRow({
      category: item.group,
      kind: item.a || item.b ? '답 있음' : '정보 누락(확인 필요)',
      question: item.q,
      aFound: item.a ? '확인' : '미확인',
      aSnippet: item.a?.text || '',
      bFound: item.b ? '확인' : '미확인',
      bSnippet: item.b?.text || '',
      suspectedGate: !item.a && !item.b ? '3. 찾기 (원문 누락)' : '4. 답하기',
      goldAnswer: item.b?.text || item.a?.text || '',
      aiAnswer: '',
      citedCoreEvidence: '',
    });
  }

  // 3) Append 5 unanswerable refusal probes -> exactly 30 rows
  for (const q of STANDARD_UNANSWERABLE) {
    if (rows.length >= 30) break;
    addRow({
      category: '미확인 보류 검증',
      kind: '답 없음(보류 기대)',
      question: q,
      aFound: '보류 기대',
      aSnippet: '',
      bFound: '보류 기대',
      bSnippet: '',
      suspectedGate: '4. 답하기 (환각 방지)',
      goldAnswer: '확인할 수 없음(공식 자료 미기재)',
      aiAnswer: '',
      citedCoreEvidence: '',
    });
  }

  return {
    schema: 'webforai-pilot-30q/v1',
    generatedAt: new Date().toISOString(),
    businessName: profile?.name || hostOf(docA?.url || ''),
    url: docA?.url || '',
    kind: hundred?.kindName || '일반',
    fiveGates: (gates || []).map(({ step, name, status, value }) => ({ step, name, status, value })),
    totalQuestions: rows.length,
    rows,
  };
}

const csvCell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;

export function formatDiagnosticCsv(sheet) {
  const headers = [
    '번호',
    '분류',
    '유형',
    '고객 질문',
    '기존 웹 글 확인',
    '기존 웹 발췌',
    '위키 글 확인',
    '위키 발췌',
    '점검 고비',
    '정답표(담당자 확정)',
    '실제 AI 답변 기록',
    '핵심 근거 인용 여부(O/X)',
  ];
  const lines = [
    headers.map(csvCell).join(','),
    ...(sheet?.rows || []).map((r) =>
      [
        r.no,
        r.category,
        r.kind,
        r.question,
        r.aFound,
        r.aSnippet,
        r.bFound,
        r.bSnippet,
        r.suspectedGate,
        r.goldAnswer,
        r.aiAnswer,
        r.citedCoreEvidence,
      ]
        .map(csvCell)
        .join(','),
    ),
  ];
  return '\ufeff' + lines.join('\r\n');
}

// Applies human reviewer approvals, conflict resolutions, custom facts, and edited not-confirmed list
// onto a shallow-cloned docB without mutating the original auto-generated docB.
export function applyReviewToDocB(docB, review) {
  if (!docB || !review) return docB;
  const approvedAt = review.reviewedAt || new Date().toISOString().slice(0, 10);
  const reviewer = String(review.reviewer || '').trim() || '담당자';
  const resolvedMap = review.resolvedConflicts || {};
  const addedFacts = (review.addedFacts || [])
    .filter((f) => f && String(f.text || '').trim())
    .map((f) => ({
      label: String(f.label || '담당자 확인').trim(),
      text: String(f.text || '').trim(),
      rank: 1,
      type: 'approved',
      ids: [],
      reviewStatus: 'approved',
      reviewedBy: reviewer,
      reviewedAt: approvedAt,
    }));

  // Resolve internal conflicts selected by the reviewer -> promote chosen value as approved fact
  const remainingInternal = [];
  const resolutionFacts = [];
  for (const ic of docB.internalConflicts || []) {
    const key = ic.subject;
    const chosen = resolvedMap[key];
    if (chosen && String(chosen).trim()) {
      resolutionFacts.push({
        label: `${ic.subject} (확정)`,
        text: `${String(chosen).trim()} — 담당자(${reviewer}) 확정 · ${approvedAt}`,
        rank: 1,
        type: 'approved',
        ids: [],
        reviewStatus: 'conflict_resolved',
        reviewedBy: reviewer,
        reviewedAt: approvedAt,
      });
    } else {
      remainingInternal.push(ic);
    }
  }

  // Merge edited notConfirmed items: checked items remain in notConfirmed, answered items become approved facts
  const keptNotConfirmed = [];
  const promotedFromGaps = [];
  for (const nc of review.notConfirmed || docB.notConfirmed || []) {
    if (nc.answer && String(nc.answer).trim()) {
      promotedFromGaps.push({
        label: nc.label || nc.group || '보완 안내',
        text: String(nc.answer).trim(),
        rank: 1,
        type: 'approved',
        ids: [],
        reviewStatus: 'approved',
        reviewedBy: reviewer,
        reviewedAt: approvedAt,
      });
    } else if (nc.included !== false) {
      keptNotConfirmed.push({ ...nc, included: true });
    }
  }

  const formerNames = (Array.isArray(review.formerNames)
    ? review.formerNames
    : String(review.formerNames || '').split(/[,;/\n]+/))
    .map((s) => String(s || '').trim())
    .filter(Boolean);
  const effectiveDate = String(review.effectiveDate || '').trim() || approvedAt;

  const renameFacts = formerNames.length
    ? [
        {
          label: '옛 이름 · 개명 이력',
          text: `개명 전 옛 상호명: ${formerNames.join(', ')} (현재 공식 명칭: ${docB.profile?.name || ''}) — 기준일 ${effectiveDate}`,
          rank: 1,
          type: 'approved',
          ids: [],
          reviewStatus: 'approved',
          reviewedBy: reviewer,
          reviewedAt: effectiveDate,
        },
      ]
    : [];

  let nextProfile = docB.profile;
  if (formerNames.length && docB.profile) {
    const mergedAliases = [...new Set([...(docB.profile.aliases || []), ...formerNames])];
    let nextJsonLd = docB.profile.jsonLd;
    if (nextJsonLd && typeof nextJsonLd === 'object') {
      nextJsonLd = JSON.parse(JSON.stringify(nextJsonLd));
      const rootNode = Array.isArray(nextJsonLd['@graph']) ? nextJsonLd['@graph'][0] : nextJsonLd;
      if (rootNode && typeof rootNode === 'object') {
        const prevAlt = Array.isArray(rootNode.alternateName)
          ? rootNode.alternateName
          : rootNode.alternateName
            ? [rootNode.alternateName]
            : [];
        rootNode.alternateName = [...new Set([...prevAlt, ...formerNames])];
      }
    }
    nextProfile = {
      ...docB.profile,
      aliases: mergedAliases,
      jsonLd: nextJsonLd,
      jsonLdString: nextJsonLd ? JSON.stringify(nextJsonLd, null, 2) : docB.profile.jsonLdString,
    };
  }

  const nextEntries = [...renameFacts, ...resolutionFacts, ...promotedFromGaps, ...addedFacts, ...(docB.entries || [])];
  return {
    ...docB,
    profile: nextProfile,
    jsonLd: nextProfile?.jsonLd ?? docB.jsonLd,
    jsonLdString: nextProfile?.jsonLdString ?? docB.jsonLdString,
    checkedAt: effectiveDate,
    entries: nextEntries,
    internalConflicts: remainingInternal,
    notConfirmed: keptNotConfirmed,
    review: {
      reviewer,
      reviewedAt: approvedAt,
      effectiveDate,
      formerNames,
      resolvedCount: resolutionFacts.length,
      promotedCount: promotedFromGaps.length,
      addedCount: addedFacts.length + renameFacts.length,
      notConfirmedCount: keptNotConfirmed.length,
      note: String(review.note || '').trim(),
    },
  };
}
