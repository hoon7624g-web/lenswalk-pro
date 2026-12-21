// WebforAI 3-Stage Semantic Restructurer & Multi-Artifact Generator.
// Transforms ANY parsed webpage into:
//   1. Structured Entity Card (Identity, Operations Matrix, Exceptions, Contacts, Q&A)
//   2. Valid Schema.org JSON-LD (@graph + OpeningHoursSpecification + FAQPage)
//   3. Ultra-clean Semantic Markdown with §ID source lineage back to A
//   4. Lightweight auxiliary llms.txt index snippet

import { byteLength, cleanText, parseDocument } from './parser.js?v=lens5';

const VALUE_RE = /\p{N}|[\w.+-]+@[\w.-]+\.\w+|https?:\/\//u;
const RULE_RE =
  /휴무|휴진|휴관|마감|취소|위약금|기한|예약|제외|반드시|무료|유료|가능|불가|가격|요금|제한|금지|필수|예외|조건|할인|전화|문의|주소|위치|운영|진료|관람|시간|복장|주차|좌석|층|포함|불포함|야간|오픈|\b(?:last entry|last order|hours?|open|closed?|dress code|capacity|location|inquiry|price|fee|refund|cancel|booking)\b/i;

const LABEL_MAP = {
  location: '위치',
  inquiry: '직통 문의',
  telephone: '전화번호',
  phone: '전화번호',
  capacity: '수용 규모',
  menu: '메뉴',
  address: '주소',
  hours: '운영시간',
  'dress code': '복장 규정',
  price: '가격',
};

function stripPoliteFluff(s) {
  const cleaned = s
    .replace(/\s*\[고객응대근로자 보호를 위한 안내\][\s\S]*$/i, '')
    .replace(
      /\s*(?:고객\s*(?:여러분들?|님들?)의\s*)?(?:너그러운\s*)?양해(?:를)?\s*부탁\s*드립니다[.!]?\s*(?:감사합니다[.!]?)?$/,
      '',
    )
    .replace(/(제한|금지|운영|적용)하고\s*있사오니\s*$/, '$1')
    .replace(/^.{1,34}에서는 고객님께 [^0-9.!?]{1,50}제공하기 위하여 (?=입장 시 )/, '')
    .trim();
  return cleaned || s;
}

function normalizeRowText(row) {
  const s = row.text;
  if (row.kind === '표') {
    return s
      .replace(/\s*\/\s*/g, ' ')
      .replace(/\s+[-–]\s+(?=\d{1,2}:\d{2})/g, '-')
      .replace(/\((LAST ENTRY|LAST ADMISSION)\s*:?\s*(\d{1,2}:\d{2})\)/gi, '| 입장 마감 $2')
      .replace(/\((LAST ORDER)\s*:?\s*(\d{1,2}:\d{2})\)/gi, '| 주문 마감 $2')
      .replace(/^LUNCH\s*\|\s*EVERY DAY\s*\|\s*/i, '점심 매일 ')
      .replace(/^DINNER\s*\|\s*EVERY DAY\s*\|\s*/i, '저녁 매일 ')
      .replace(/^BREAKFAST\s*\|\s*EVERY DAY\s*\|\s*/i, '아침 매일 ')
      .replace(/\s+/g, ' ')
      .trim();
  }
  if (row.kind === '항목') {
    const sep = s.indexOf(' · ');
    if (sep > 0) {
      let label = s.slice(0, sep).trim();
      const val = stripPoliteFluff(s.slice(sep + 3).trim());
      const lower = label.toLowerCase();
      if (LABEL_MAP[lower]) label = LABEL_MAP[lower];
      else if (/^dress code/i.test(label)) label = label.replace(/^dress code\s*:\s*/i, '복장 규정 (') + ')';
      return `${label} · ${val}`;
    }
  }
  return stripPoliteFluff(s);
}

function detectEntityType(allText, url) {
  if (/치과|병원|의원|진료|원장|환자|clinic|dental|hospital/i.test(allText)) {
    return { schemaType: 'MedicalClinic', categoryKo: '병의원 · 의료기관' };
  }
  if (/다이닝|레스토랑|중식|한식|일식|파인 다이닝|dinner|lunch|restaurant|홍연/i.test(allText)) {
    return { schemaType: 'Restaurant', categoryKo: '파인 다이닝 · 레스토랑' };
  }
  if (/박물관|museum/i.test(allText))
    return { schemaType: 'TouristAttraction', categoryKo: '문화관광 · 박물관' };
  if (/패키지|항공권|료칸|여행|특별약관|출발확정|tour|travel|package/i.test(allText)) {
    return { schemaType: 'TouristTrip', categoryKo: '여행 · 관광 패키지' };
  }
  if (/박물관|관광|관람시간|통합입장권|휴관|museum|attraction/i.test(allText)) {
    return { schemaType: 'TouristAttraction', categoryKo: '문화관광 · 박물관' };
  }
  return { schemaType: 'WebPage', categoryKo: new URL(url).hostname };
}

function extractEntityProfile(source, parsed, structuredLines) {
  const fullCore = structuredLines.map((l) => l.text).join('\n');
  const titleRow =
    parsed.telemetry.title || structuredLines.find((l) => l.isTitle)?.text || new URL(source.url).hostname;
  const cleanName = titleRow.split('|')[0].trim();
  const { schemaType, categoryKo } = detectEntityType(
    source.format === 'HTML' ? fullCore + ' ' + titleRow : titleRow,
    source.url,
  );

  // Extract structured slots with exact lineage IDs
  const findSlot = (re) => structuredLines.find((l) => re.test(l.text));

  const locationLine = findSlot(/(?:위치|주소)\s*·|(?:\d+\s*층|강남구|수성구|군산시|테헤란로)/i);
  const directPhoneMatch =
    fullCore.match(
      /(?:직통\s*문의|문의전화|대표전화|상담문의|전화번호)\s*·?\s*((?:\+82[-.\s]?\d{1,2}|0\d{1,2})[-.\s]\d{3,4}[-.\s]\d{4})/i,
    ) || fullCore.match(/((?:\+82[-.\s]?\d{1,2}|0\d{1,2})[-.\s]\d{3,4}[-.\s]\d{4})/);
  const capacityLine = findSlot(/(?:수용 규모|좌석|정원|최소 출발)\s*·|\d+\s*석/i);
  const priceLine = findSlot(/(?:상품가격|요금|통합입장권|가격)\s*·|[\d,]+\s*원/i);
  const dressOrRuleLine = findSlot(/(?:복장 규정|제한|특별약관|정기휴관|휴진|주차안내)/i);

  // Operations / Hours / Pricing rows
  const operations = structuredLines
    .filter(
      (l) =>
        (l.kind === '표' && source.format === 'HTML') ||
        /\d{1,2}:\d{2}\s*[-~]\s*\d{1,2}:\d{2}|위약금|입장권/.test(l.text),
    )
    .slice(0, 6);
  const opSet = new Set(operations.map((o) => o.text));

  // Exception & Warning Guardrails (deduplicated from operations so UI stays crisp!)
  const exceptions = structuredLines
    .filter(
      (l) =>
        !opSet.has(l.text) &&
        /입장 마감|주문 마감|접수 마감|제한|금지|휴관|휴진|휴무|위약금|변경되었습니다|별도|유효기간|불포함|야간|복장|특별약관/i.test(
          l.text,
        ),
    )
    .slice(0, 5);

  // Extract footer-only phone/email conflict check
  const footerPhones = [
    ...new Set(
      parsed.rows
        .filter((r) => r.footer)
        .flatMap((r) => r.text.match(/(?:\+82[-.\s]?\d{1,2}|0\d{1,2})[-.\s]\d{3,4}[-.\s]\d{4}/g) || []),
    ),
  ];
  const directPhone = directPhoneMatch ? directPhoneMatch[1] : null;
  const conflictingFooterPhone =
    footerPhones.find((p) => directPhone && p.replace(/\D/g, '') !== directPhone.replace(/\D/g, '')) || null;

  // Generate Answer-Ready FAQ pairs directly grounded in extracted facts
  const faqs = [];
  const dinnerLine = operations.find((o) => /저녁|야간|동절기/i.test(o.text));
  if (dinnerLine) {
    faqs.push({
      q: `${cleanName}의 운영·마감 시간은 어떻게 되나요?`,
      a: operations
        .map((o) => o.text)
        .slice(0, 3)
        .join(' / '),
      sourceIds: dinnerLine.ids,
    });
  }
  if (dressOrRuleLine) {
    faqs.push({
      q: `${cleanName} 이용 시 주의사항이나 제한 규정이 있나요?`,
      a: dressOrRuleLine.text,
      sourceIds: dressOrRuleLine.ids,
    });
  }
  if (directPhone || locationLine) {
    faqs.push({
      q: `${cleanName}의 위치와 공식 문의 연락처는 무엇인가요?`,
      a: [locationLine?.text, directPhone ? `공식 문의 전화: ${directPhone}` : '']
        .filter(Boolean)
        .join(' · '),
      sourceIds: [...(locationLine?.ids || [])],
    });
  }
  const noticeLine = structuredLines.find((l) => /변경|예약 오픈|특별약관|할인|주차/.test(l.text));
  if (noticeLine && !faqs.some((f) => f.a.includes(noticeLine.text))) {
    faqs.push({
      q: `${cleanName} 예약·할인·주차 관련 주요 변경/안내 사항이 있나요?`,
      a: noticeLine.text,
      sourceIds: noticeLine.ids,
    });
  }

  // Build OpeningHoursSpecification from detected time patterns
  const openingHours = [];
  for (const op of operations) {
    const tm = op.text.match(/(\d{1,2}:\d{2})\s*[-~]\s*(\d{1,2}:\d{2})/);
    if (tm) {
      openingHours.push({
        '@type': 'OpeningHoursSpecification',
        description: op.text,
        opens: tm[1],
        closes: tm[2],
      });
    }
  }

  // Build Rich Valid Schema.org JSON-LD
  const primaryNode = {
    '@type': schemaType,
    '@id': `${source.url}#entity`,
    name: cleanName,
    url: source.url,
    description: parsed.telemetry.description || structuredLines.find((l) => l.rank === 2)?.text || cleanName,
    inLanguage: 'ko-KR',
  };
  if (directPhone) primaryNode.telephone = directPhone;
  if (locationLine)
    primaryNode.location = { '@type': 'Place', name: locationLine.text.replace(/^위치\s*·\s*/, '') };
  if (openingHours.length) primaryNode.openingHoursSpecification = openingHours;
  if (exceptions.length) {
    primaryNode.additionalProperty = exceptions.slice(0, 4).map((ex, idx) => ({
      '@type': 'PropertyValue',
      name: `policy_exception_${idx + 1}`,
      value: ex.text,
    }));
  }

  const graph = [primaryNode];
  if (faqs.length) {
    graph.push({
      '@type': 'FAQPage',
      '@id': `${source.url}#faq`,
      mainEntity: faqs.map((f) => ({
        '@type': 'Question',
        name: f.q,
        acceptedAnswer: {
          '@type': 'Answer',
          text: f.a,
        },
      })),
    });
  }

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': graph,
  };

  return {
    name: cleanName,
    categoryKo,
    schemaType,
    url: source.url,
    description: parsed.telemetry.description || '',
    location: locationLine?.text.replace(/^(위치|주소)\s*·\s*/, '') || null,
    directPhone,
    conflictingFooterPhone,
    capacity: capacityLine?.text.replace(/^수용 규모\s*·\s*/, '') || null,
    price: priceLine?.text || null,
    operations,
    exceptions,
    faqs,
    jsonLd,
    jsonLdString: JSON.stringify(jsonLd, null, 2),
  };
}

export function optimizeForWebforAI(source, parsedA, options = {}) {
  const t0 = performance.now();
  const rows = parsedA.rows;

  // Stage 1: Strip global nav, headers, footers, duplicate UI chrome
  const coreOnly = rows.filter((r) => !r.nav && !r.footer && r.zone !== 'ldjson');
  const usable = options.trim === false ? rows : coreOnly.length >= 3 ? coreOnly : rows.filter((r) => !r.nav);
  const removedNavFooter = rows.length - usable.length;

  const titleRow = usable.find((r) => r.kind === '제목') || rows[0];
  const seen = new Set();
  const out = [];
  let dupRemoved = 0;

  for (const row of usable) {
    // Skip meaningless UI button labels
    if (
      options.trim !== false &&
      /^(자세히 보기|다이닝예약|목록|인쇄하기|다운로드|닫기|매장 이미지|객실 개요|메뉴 자세히 보기|본문 바로가기)$/i.test(
        row.text,
      )
    ) {
      dupRemoved++;
      continue;
    }
    const text = options.labels === false ? row.text : normalizeRowText(row);
    const key = text.toLowerCase().replace(/\s+/g, '');
    if (!key || (options.trim !== false && seen.has(key))) {
      dupRemoved++;
      continue;
    }
    seen.add(key);

    const isTitle = row === titleRow;
    const isTableOrItem = row.kind === '표' || row.kind === '항목';
    const hasFact = VALUE_RE.test(text) || RULE_RE.test(text);
    const rank = isTitle ? 0 : isTableOrItem ? 1 : hasFact ? 2 : 3;

    // Keep core factual & operational rows; drop low-signal repetitive ad/banner fluff if we have rich facts
    out.push({
      text,
      kind: row.kind,
      ids: [row.id],
      rank,
      isTitle,
    });
  }

  // Sort by machine-priority: Identity Title (0) -> Structured Table/Item Facts (1) -> Rules/Exceptions (2) -> Concise Descriptions (3)
  const factCount = out.filter((r) => r.rank === 1 || r.rank === 2).length;
  if (factCount > 0 && options.prioritize !== false) {
    out.sort((a, b) => a.rank - b.rank || a.ids[0] - b.ids[0]);
  }

  // Limit verbose rank-3 marketing copy when rich facts exist
  const compact =
    options.trim !== false && factCount >= 4 ? out.filter((r, i) => r.rank <= 2 || i < 12) : out;

  const profile = extractEntityProfile(source, parsedA, compact);

  // Build Semantic Markdown lines + 1:1 Lineage Array
  const mdLines = [];
  const lineage = [];

  mdLines.push(`# ${profile.name}`);
  lineage.push(titleRow ? [titleRow.id] : [1]);

  if (profile.categoryKo) {
    mdLines.push(`- 분류 · ${profile.categoryKo} (${profile.schemaType})`);
    lineage.push(titleRow ? [titleRow.id] : [1]);
  }

  for (const item of compact) {
    if (item.isTitle) continue;
    const prefix = item.kind === '제목' ? '## ' : '- ';
    mdLines.push(prefix + item.text);
    lineage.push(item.ids);
  }

  const markdownRaw = mdLines.join('\n');
  const markdownBytes = byteLength(markdownRaw);

  // Build Auxiliary llms.txt Snippet
  const llmsTxt = [
    `# ${profile.name}`,
    `> ${profile.description || `${profile.name} 공식 구조화 안내 문서 (WebforAI)`}`,
    ``,
    `## 핵심 운영 정보`,
    ...compact
      .filter((c) => c.rank === 1 || c.rank === 2)
      .slice(0, 8)
      .map((c) => `- ${c.text}`),
    ``,
    `## 공식 엔드포인트`,
    `- 공식 페이지: ${source.url}`,
    `- 구조화 데이터: JSON-LD (${profile.schemaType}${profile.faqs.length ? ' + FAQPage' : ''})`,
  ].join('\n');

  const docB = {
    url: source.url,
    format: 'Markdown',
    via: 'WebforAI 3단계 구조화 엔진',
    raw: markdownRaw,
    size: markdownBytes,
    lineage,
    sourceRows: rows,
    removedRows: removedNavFooter + dupRemoved,
    removedNavFooter,
    dupRemoved,
    factCount,
    profile,
    llmsTxt,
    jsonLd: profile.jsonLd,
    jsonLdString: profile.jsonLdString,
    buildMs: Math.max(0.2, Math.round((performance.now() - t0) * 100) / 100),
    live: !!source.live,
  };

  const parsedB = parseDocument(docB);
  // Score the schema and metadata bundled with the generated Markdown.
  parsedB.telemetry.jsonLdBlocks = [profile.jsonLd];
  parsedB.telemetry.jsonLdNodes = profile.jsonLd['@graph'];
  parsedB.telemetry.jsonLdTypes = profile.jsonLd['@graph'].map((n) => n['@type']);
  parsedB.telemetry.title = profile.name;
  parsedB.telemetry.description = profile.description;

  return { docB, parsedB, profile };
}
