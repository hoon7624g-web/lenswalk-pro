// WebforAI Whitepaper (2026-12-26) & Footnote-Wiki operational engine:
//  - 5-Gate AI readiness diagnostics (발견 → 읽기 → 찾기 → 답하기 → 일하기)
//  - Deterministic Fact ID generation (FNV-1a base36) for stable diffing & B2B governance
//  - Questions the reader could not answer, listed for a person to check before any page says "없음"
//  - Structured numeric/policy rule extraction (hours/cutoff, price, age limit, cancel fee, capacity)
//  - Whitepaper Ch. 12 Step 1: 30-question standard pilot diagnostic sheet (CSV/JSON)
//  - Human review & approval merge (conflict resolution, not-confirmed edits, manual facts)

import { hostOf } from './external.js?v=lens6';
import { suggestQuestions } from './questions.js?v=lens6';

export const WHITEPAPER_META = {
  title: 'WebforAI 백서 · AI가 제대로 읽고 답하는 웹',
  publisher: '(주)AI오투오',
  publishedAt: '2026-12-26',
  pages: 19,
  experimentWindow: '2026-12-13 ~ 2026-12-26',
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
    metric: '직접 HTML 인용 · JS 위젯 누락',
    summary: '초기 HTML에 직접 담은 안내문은 ChatGPT가 인용했지만, JS 위젯으로 나중에 끼워 넣은 안내는 읽지 못했습니다.',
  },
  {
    gate: '3. 찾기',
    metric: '72 → 136 / 160 · 출처 16 → 126',
    summary: '짧은 조각(145자) 기준, 사실마다 대상·조건·출처를 함께 적으면 값·조건과 출처 적중률이 크게 오릅니다.',
  },
  {
    gate: '3. 찾기 (구조)',
    metric: '74 → 84 / 84건',
    summary: '문서를 주제별로 묶고 비교표를 두자(17→9문서) 정답과 근거를 함께 맞힌 답이 84건 중 74건에서 84건으로 늘었습니다. 읽고 쓴 양은 일반 안내 사이트보다 약 8% 적었습니다(4,396 → 4,042토큰).',
  },
  {
    gate: '3. 찾기 (없는 정보)',
    metric: '연 주소 60 → 3번',
    summary: '공식 자료에 없는 정보를 목록으로 적어 두자, 그 정보를 물었을 때 AI가 여는 주소가 60번에서 3번으로 줄었습니다. 정말 없는지 사람이 확인한 항목만 적어야 합니다.',
  },
  {
    gate: '3. 찾기 (속도)',
    metric: '11.7 → 7.6초',
    summary: '주제별 짧은 글과 목차, 날짜 계산, 없는 정보 목록을 모두 더한 결과입니다(질문 16개). 가장 크게 줄어든 때는 주제별로 글을 나누고 목차를 붙인 첫 단계였습니다.',
  },
  {
    gate: '4. 답하기',
    metric: '복잡한 질문 4 → 10 / 12건',
    summary: '날짜·인원·요금이 얽힌 질문은 글만 읽히면 틀리기 쉬웠습니다. 10건은 숫자 규칙에 계산 도구까지 붙인 결과이고, 규칙만 정리했을 때는 12건 중 5건이었습니다.',
  },
  {
    gate: '5. 일하기',
    metric: '예약 준비 25.5 → 15.0초 · 중복 0건',
    summary: '예약 주소·패키지·취소 규정을 빠짐없이 제공하고, 확정은 사용자 승인·중복 방지(100동시→1건)로 처리해야 합니다.',
  },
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

// Which unanswered questions a person should check first.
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

// Questions with no answer on the few pages that were read. That is not proof of absence: the answer may
// stand on another page, in an image, or in words the rules do not know. So every item starts unconfirmed,
// and a page may say "없음" only for the ones a person has checked (confirmedGaps).
export const confirmedGaps = (list) => (list || []).filter((x) => x && x.included === true);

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
      status: 'needs_check',
      included: false,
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
      ...rule,
    });
  };

  for (const item of all) {
    const text = String(item.text || '');
    const subject = item.label || entityName || '안내';
    const factId = stableFactId(entityName, item.label || '', text, item.origin);

    const span = text.match(TIME_SPAN_RE);
    const entry = text.match(LAST_ENTRY_RE);
    const order = text.match(LAST_ORDER_RE);
    if (span || entry || order) {
      pushRule({
        type: 'hours_cutoff',
        factId,
        subject,
        opens: span?.[1] || null,
        closes: span?.[2] || null,
        lastEntry: entry?.[1] || null,
        lastOrder: order?.[1] || null,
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
        count: Number(cap[1].replace(/,/g, '')),
        unit: cap[2],
        summary: `${cap[1]}${cap[2]}`,
        text,
        sourceUrl: item.url,
      });
    }
  }
  return rules.slice(0, 60);
}

// Detects third-party dynamic JS widgets whose text may be missed by HTML-only AI crawlers
// (Whitepaper Ch. 9 p. 13 observation: HTML direct cited vs JS widget missed).
const WIDGET_SIGNATURES = [
  [/channel\.io|ch-plugin/i, '채널톡 위젯'],
  [/Kakao\.(?:Channel|PlusFriend)\.|kakao-talk-channel-chat-button/i, '카카오 채팅 스크립트'],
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

// Whitepaper p. 2: "AI가 답하기까지 넘는 다섯 고비" live site diagnostic.
export function evaluateFiveGates({ docA, parsedA, factsA, docB, parsedB, scorecard, hundred, profile }) {
  const gateA = scorecard?.crawlerGate?.a;
  const hasCanonical = /<link[^>]+rel=["']canonical["']/i.test(docA?.raw || '');
  const widgets = detectDynamicWidgets(docA?.raw || '');
  const snr = Math.round(parsedA?.telemetry?.htmlSignalPct || 0);
  const rules = extractStructuredRules(docB);
  const internalConflicts = docB?.internalConflicts || [];
  const externalConflicts = docB?.conflicts || [];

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

  // 2. 읽기 (Read)
  let readStatus = 'pass';
  let readValue = `초기 HTML 본문 ${snr}%`;
  let readDetail = `자바스크립트 없이 초기 HTML에서 본문 ${parsedA?.rows?.length || 0}행을 바로 읽었습니다.`;
  if (docA?.renderedFallback) {
    readStatus = 'fail';
    readValue = 'JS 실행 전 본문 부재';
    readDetail = '초기 HTML에 본문이 비어 있어 자바스크립트를 실행하지 않는 AI 크롤러는 내용을 놓칩니다(백서 9장 · Vercel 2024).';
  } else if (widgets.length || snr < 35) {
    readStatus = 'warn';
    readValue = widgets.length ? `동적 위젯 ${widgets.length}건 감지` : `본문 비율 ${snr}% (잡음 많음)`;
    readDetail = [
      widgets.length ? `${widgets.join(', ')} 감지 — 화면에 나중에 끼워 넣은 안내는 AI가 읽지 못할 수 있습니다(백서 9장).` : '',
      snr < 35 ? `메뉴·푸터 비중이 높아 초기 HTML 본문 비율이 ${snr}%입니다.` : '',
    ]
      .filter(Boolean)
      .join(' ');
  }

  // 3. 찾기 (Find)
  const totalQ = hundred?.total || 0;
  const aQ = hundred?.a || 0;
  const bQ = hundred?.b || 0;
  const missingQ = Math.max(0, totalQ - bQ);
  const firstRow = factsA?.firstCoreFactRow || null;
  let findStatus = 'pass';
  let findValue = totalQ ? `기존 ${aQ} → 위키 ${bQ}건` : `첫 핵심 정보 ${firstRow || '?'}행`;
  if (totalQ && aQ < Math.round(totalQ * 0.25)) findStatus = 'fail';
  else if ((totalQ && aQ < Math.round(totalQ * 0.45)) || (firstRow && firstRow > 25)) findStatus = 'warn';
  const findDetail = totalQ
    ? `업종 고객 질문 ${totalQ}개 중 기존 페이지에서 ${aQ}개, 정리된 위키에서 ${bQ}개의 답을 글로 확인했습니다. 나머지 ${missingQ}개는 다른 페이지나 이미지에 있을 수 있어 담당자 확인이 필요합니다.`
    : `기존 문서 첫 핵심 정보는 ${firstRow || '미발견'}행에 있습니다.`;

  // 4. 답하기 (Answer)
  const conflictTotal = internalConflicts.length + externalConflicts.length + (profile?.conflictingFooterPhone ? 1 : 0);
  const hasExceptions = Boolean(profile?.exceptions?.length);
  let answerStatus = 'pass';
  let answerValue = rules.length ? `숫자 규칙 ${rules.length}건 · 충돌 0건` : '충돌 0건';
  if (internalConflicts.length > 0) {
    answerStatus = 'fail';
    answerValue = `내부 수치 충돌 ${internalConflicts.length}건`;
  } else if (conflictTotal > 0 || !hasExceptions) {
    answerStatus = 'warn';
    answerValue = conflictTotal > 0 ? `출처·연락처 상충 ${conflictTotal}건` : '예외·마감 조건 보강 권장';
  }
  const answerDetail = [
    internalConflicts.length ? `같은 사이트 페이지 간 수치 충돌 ${internalConflicts.length}건(원문 통일 필요).` : '',
    profile?.conflictingFooterPhone ? `본문 직통번호와 하단 대표번호(${profile.conflictingFooterPhone})가 혼재.` : '',
    externalConflicts.length ? `외부 출처 상충 ${externalConflicts.length}건(공식 우선 표기).` : '',
    rules.length
      ? `시간·요금·연령·취소 등 계산이 필요한 숫자 규칙 ${rules.length}건을 따로 정리했습니다. 규칙만으로는 부족하고 계산 도구를 함께 써야 효과가 있었습니다(백서 7장: 12건 중 규칙만 5건, 계산 도구까지 10건).`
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

  // 1) Prioritize page-specific suggested questions (up to 5)
  const suggested = !docB?.supplied && docB?.entries ? suggestQuestions(docB, docA?.proposed).slice(0, 5) : [];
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
      goldAnswer: '확인할 수 없음 (공식 자료에 있는지 담당자 확인)',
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

  // An item with an answer becomes an approved fact. The rest stay on the list, and only the ones the
  // reviewer ticked may be published as missing.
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
    } else {
      const included = nc.included === true;
      keptNotConfirmed.push({
        ...nc,
        included,
        status: included ? 'not_confirmed' : 'needs_check',
        ...(included && { note: `${reviewer} 확인 (${approvedAt}) · 이용 전 공식 채널에 문의하세요.` }),
      });
    }
  }

  const nextEntries = [...resolutionFacts, ...promotedFromGaps, ...addedFacts, ...(docB.entries || [])];
  return {
    ...docB,
    entries: nextEntries,
    internalConflicts: remainingInternal,
    notConfirmed: keptNotConfirmed,
    review: {
      reviewer,
      reviewedAt: approvedAt,
      resolvedCount: resolutionFacts.length,
      promotedCount: promotedFromGaps.length,
      addedCount: addedFacts.length,
      notConfirmedCount: confirmedGaps(keptNotConfirmed).length,
      note: String(review.note || '').trim(),
    },
  };
}
