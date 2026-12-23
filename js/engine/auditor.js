// 10-Category Machine Readability Fact Extractor + 8-Axis Technical AI-Readiness Audit.
// Strictly deterministic & grounded in actual parsed HTML/Markdown telemetry.
import { botsByRole } from './crawler.js?v=lens6';

export const FACT_CATEGORIES = [
  {
    key: 'exception',
    label: '마감·예외 규정',
    re: /(?:LAST ENTRY|LAST ORDER|입장\s*마감|주문\s*마감|접수\s*마감)\s*[:·]?\s*\d{1,2}:\d{2}|(?:매주\s*[월화수목금토일]요일\s*휴[관진무]|위약금\s*\d+%|\d+%\s*위약금|트레이닝\s*팬츠[^,.]*제한|예약\s*오픈[^.]*오후\s*\d+시|반려(?:동물|견)[^.,;]{0,24}(?:불가|금지|제한)|(?:만\s*)?\d+\s*(?:세|개월)\s*(?:미만|이하|이상)[^.,;]{0,28}(?:제한|불가|금지|필수|동반))/gi,
  },
  { key: 'time', label: '운영 시각', re: /\b(?:[01]?\d|2[0-3]):[0-5]\d\b/g },
  { key: 'phone', label: '전화번호', re: /(?:\+82[-.\s]?\d{1,2}|0\d{1,2})[-.\s]\d{3,4}[-.\s]\d{4}/g },
  { key: 'email', label: '이메일', re: /[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/g },
  {
    key: 'location',
    label: '위치·층수',
    re: /(?:(?:서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충북|충남|전북|전남|경북|경남|제주)(?:특별자치시|특별자치도|광역시|특별시|도)?\s+[가-힣]+(?:시|군|구)(?:\s+[가-힣0-9]+(?:구|읍|면|동|로|길)\s*\d*(?:-\d+)?)?|조선\s*팰리스\s*\d+층|(?:지하\s*)?\d+\s*층|[가-힣]{2,10}(?:로|길)\s*\d+(?:번길\s*\d+)?(?:-\d+)?|범어동|수성구|강남구)/g,
  },
  { key: 'capacity', label: '수용·정원', re: /(?:총\s*)?\d[\d,]*\s*(?:석|명|실|개관)/g },
  { key: 'price', label: '가격·요금', re: /(?:[$₩€]\s*[\d,.]+|\d[\d,.]*\s*(?:만원|원|엔))/g },
  { key: 'date', label: '날짜·기준일', re: /(?:19|20)\d\d[년./-]\s*\d{1,2}[월./-]\s*\d{1,2}일?/g },
  {
    key: 'policy',
    label: '복장·조건',
    re: /(?:BUSINESS\s*CASUAL|노쇼핑·노옵션|특별약관|주차(?:장|타워)?\s*(?:무료|유료|가능|불가)|(?:무료|유료|발렛)\s*주차|체크인\s*\d{1,2}:\d{2}|체크아웃\s*\d{1,2}:\d{2}|반려(?:동물|견)\s*동반\s*(?:가능|불가|금지)|4개국어|\d+%\s*할인|야간진료)/gi,
  },
  { key: 'code', label: '식별·코드', re: /\b[A-Z]{2,4}-\d{4}-[A-Z0-9]{3,}\b/g },
];

export function extractMachineFacts(parsed) {
  const t0 = performance.now();
  const total = Math.max(1, parsed.rows.length);
  const found = new Map();

  for (const row of parsed.rows) {
    if (row.nav) continue;
    for (const cat of FACT_CATEGORIES) {
      cat.re.lastIndex = 0;
      for (const m of row.text.matchAll(cat.re)) {
        const display = m[0].replace(/\s+/g, ' ').trim();
        const normKey = `${cat.key}::${display.toLowerCase().replace(/[\s,]/g, '')}`;
        if (!found.has(normKey)) {
          found.set(normKey, {
            category: cat.key,
            categoryLabel: cat.label,
            value: display,
            rowId: row.id,
            zone: row.zone,
            depthPct: Math.round((row.id / total) * 100),
            context: row.text,
          });
        }
      }
    }
  }

  const facts = [...found.values()];
  const jsonOnly = parsed.rows.every((r) => r.zone === 'ldjson');
  const coreFacts = facts.filter((f) => f.zone !== 'footer' && (f.zone !== 'ldjson' || jsonOnly));
  const firstCoreFactRow = coreFacts.length ? Math.min(...coreFacts.map((f) => f.rowId)) : null;
  const medianFactRow = coreFacts.length
    ? coreFacts.map((f) => f.rowId).sort((a, b) => a - b)[Math.floor(coreFacts.length / 2)]
    : null;
  const avgDepthPct = coreFacts.length
    ? Math.round(coreFacts.reduce((acc, f) => acc + f.depthPct, 0) / coreFacts.length)
    : 0;

  return {
    facts,
    coreFacts,
    count: facts.length,
    firstCoreFactRow,
    medianFactRow,
    avgDepthPct,
    extractMs: Math.max(0.05, Math.round((performance.now() - t0) * 100) / 100),
  };
}

function inspectJsonLdCompleteness(telemetry) {
  const nodes = telemetry.jsonLdNodes || [];
  if (!nodes.length) {
    return {
      score: 0,
      status: 'fail',
      summary: 'Schema.org JSON-LD 구조화 데이터 없음',
      detail: 'AI 검색 엔진이 엔티티 유형·운영시간·연락처를 신뢰성 있게 매핑할 기계 판독 스키마가 없습니다.',
    };
  }
  const hasPrimary = nodes.some((n) =>
    /Restaurant|Hotel|ApartmentComplex|MedicalClinic|Dentist|TouristTrip|TouristAttraction|LocalBusiness|Product|Organization/i.test(
      String(n['@type']),
    ),
  );
  const primaryEntity = nodes.find((n) =>
    /Restaurant|Hotel|Resort|LodgingBusiness|ApartmentComplex|MedicalClinic|Dentist|TouristTrip|TouristAttraction|LocalBusiness|Product/i.test(
      String(n['@type']),
    ),
  );
  const hasHours = nodes.some((n) => n.openingHoursSpecification || n.openingHours);
  const hasPhoneOnPrimary = Boolean(primaryEntity?.telephone);
  const hasFaq = nodes.some((n) => String(n['@type']).includes('FAQPage'));
  const hasExceptionProp = nodes.some(
    (n) => Array.isArray(n.additionalProperty) && n.additionalProperty.length > 0,
  );

  let pts = 0;
  if (hasPrimary) pts += 25;
  if (hasHours) pts += 25;
  if (hasPhoneOnPrimary) pts += 20;
  if (hasFaq) pts += 15;
  if (hasExceptionProp) pts += 15;

  const missing = [];
  if (!hasHours) missing.push('운영시간(openingHoursSpecification)');
  if (!hasPhoneOnPrimary) missing.push('엔티티 직통전화(telephone)');
  if (!hasFaq) missing.push('FAQPage');
  if (!hasExceptionProp) missing.push('마감·예외 규정');

  return {
    score: pts,
    status: pts >= 80 ? 'pass' : pts >= 35 ? 'warn' : 'fail',
    summary:
      pts >= 80
        ? `완전 구조화 (${telemetry.jsonLdTypes.join(', ')})`
        : `부분 구조화 (${telemetry.jsonLdTypes.join(', ')})`,
    detail: missing.length
      ? `누락 핵심 속성: ${missing.join(' · ')}`
      : '운영시간·직통연락처·FAQ·예외 속성 모두 포함',
  };
}

export function auditReadability({ docA, parsedA, factsA, docB, parsedB, factsB }) {
  const tA = parsedA.telemetry;
  const tB = parsedB.telemetry;
  const ldA = inspectJsonLdCompleteness(tA);
  const ldB = inspectJsonLdCompleteness(tB);

  // Evaluate a document independently so the same input on both sides ties.
  function inspect(doc, parsed, facts, ld) {
    const t = parsed.telemetry;
    const first = facts.firstCoreFactRow;
    const phones = new Set(
      facts.facts.filter((f) => f.category === 'phone').map((f) => f.value.replace(/\D/g, '')),
    );
    const exceptions = facts.facts.filter((f) => f.category === 'exception');
    const bytes = doc.realLiveBytes || doc.size;
    const meta = [t.title, t.description, t.ogTitle, t.hreflangs.length].filter(Boolean).length;
    const aux = [
      doc.format === 'Markdown' ? 'Markdown' : '',
      t.jsonLdNodes.length ? 'JSON-LD' : '',
      doc.llmsTxt || doc.crawler?.hasLlms ? 'llms.txt' : '',
      doc.crawler?.hasSitemap ? 'sitemap.xml' : '',
    ].filter(Boolean);
    let crawlerScore = Math.round((Math.min(3, aux.length) * 100) / 3);
    let crawlerVal = aux.join(' · ') || '미발견';
    // Only bots that feed search cost points. A training opt-out is the owner's choice.
    const { blockedSearch, blockedTraining } = botsByRole(doc.crawler);
    if (blockedSearch.length) {
      crawlerScore = Math.max(0, crawlerScore - blockedSearch.length * 20);
      crawlerVal = `AI 검색 봇 차단 (${blockedSearch.slice(0, 3).map((b) => b.name).join(', ')}${blockedSearch.length > 3 ? ' 외' : ''})`;
    } else if (blockedTraining.length) {
      crawlerVal += ` (학습용 봇 ${blockedTraining.length}종 차단 · 감점 없음)`;
    }
    const depth = first ? Math.round((first / t.totalRows) * 100) : 100;
    return {
      snr: [t.htmlSignalPct + '%', Math.round(t.htmlSignalPct)],
      burial: [first ? first + '행 (' + depth + '%)' : '미발견', first ? 100 - depth : 0],
      jsonld: [ld.score + '/100', ld.score],
      exceptions: [exceptions.length + '개 조건', exceptions.length ? 100 : 0],
      phone_clarity: [phones.size + '개 번호', phones.size === 1 ? 100 : phones.size ? 50 : 0],
      dom_weight: [(bytes / 1024).toFixed(1) + ' KB', Math.round(100 / (1 + bytes / 30000))],
      meta_i18n: [meta + '/4', meta * 25],
      crawler_aux: [crawlerVal, crawlerScore],
    };
  }
  const a = inspect(docA, parsedA, factsA, ldA);
  const b = inspect(docB, parsedB, factsB, ldB);
  const status = (score) => (score >= 75 ? 'pass' : score >= 40 ? 'warn' : 'fail');
  const axes = [
    ['snr', '본문 비율', '메뉴와 하단 영역을 제외한 본문이 입력 문서에서 차지하는 바이트 비율입니다.'],
    [
      'burial',
      '첫 핵심 정보',
      '위치, 전화번호, 시간 등 첫 정보가 나오는 행입니다. 문서 앞쪽에 있을수록 점수가 높습니다.',
    ],
    ['jsonld', 'JSON-LD 완성도', '주요 유형, 운영시간, 직통 전화, FAQ, 예외 속성을 확인합니다.'],
    [
      'exceptions',
      '마감·예외 조건',
      '마감 시각, 정기 휴관, 위약금 등 검색 규칙이 인식할 수 있는 조건의 유무를 확인합니다.',
    ],
    [
      'phone_clarity',
      '연락처 구분',
      '전화번호가 하나이면 만점, 여러 개이면 50점입니다. 지점별 연락처가 필요한 경우 별도 검토하세요.',
    ],
    ['dom_weight', '문서 크기', '크기가 작을수록 점수가 높습니다. 30,000바이트를 50점으로 계산합니다.'],
    ['meta_i18n', '메타데이터', '제목, 설명, 공유용 제목, 다국어 링크가 있는지 확인합니다.'],
    [
      'crawler_aux',
      'AI 크롤러·보조 파일',
      '대상 사이트의 robots.txt가 AI 검색 봇을 막는지와 sitemap.xml·JSON-LD·llms.txt 구비 여부를 확인합니다. 학습용 봇 차단은 감점하지 않습니다. B의 자동 생성 파일은 게시 전 초안입니다.',
    ],
  ].map(([id, name, note]) => ({
    id,
    name,
    note,
    aVal: a[id][0],
    bVal: b[id][0],
    aScore: a[id][1],
    bScore: b[id][1],
    aStatus: status(a[id][1]),
    bStatus: status(b[id][1]),
  }));

  const overallA = Math.round(axes.reduce((acc, x) => acc + x.aScore, 0) / axes.length);
  const overallB = Math.round(axes.reduce((acc, x) => acc + x.bScore, 0) / axes.length);

  // Pair common vs unique facts for comparison table
  const mapA = new Map(factsA.facts.map((f) => [f.value.toLowerCase().replace(/\s+/g, ''), f]));
  const mapB = new Map(factsB.facts.map((f) => [f.value.toLowerCase().replace(/\s+/g, ''), f]));
  const allKeys = [...new Set([...mapB.keys(), ...mapA.keys()])];

  const factPairs = allKeys.map((k) => {
    const a = mapA.get(k) || null;
    const b = mapB.get(k) || null;
    return {
      key: k,
      value: (b || a).value,
      category: (b || a).category,
      categoryLabel: (b || a).categoryLabel,
      aRow: a?.rowId ?? null,
      bRow: b?.rowId ?? null,
      aDepth: a?.depthPct ?? null,
      bDepth: b?.depthPct ?? null,
      both: Boolean(a && b),
    };
  });

  return {
    axes,
    overallA,
    overallB,
    ldA,
    ldB,
    crawler: docA.crawler || null,
    factPairs,
    commonCount: factPairs.filter((p) => p.both).length,
  };
}
