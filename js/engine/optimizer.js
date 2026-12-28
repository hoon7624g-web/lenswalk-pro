// WebforAI 3-Stage Semantic Restructurer & Multi-Artifact Generator.
// Transforms ANY parsed webpage into:
//   1. Structured Entity Card (Identity, Operations Matrix, Exceptions, Contacts, Q&A)
//   2. Valid Schema.org JSON-LD (@graph + OpeningHoursSpecification + FAQPage)
//   3. Ultra-clean Semantic Markdown with §ID source lineage back to A
//   4. Lightweight auxiliary llms.txt index snippet

import { byteLength, parseDocument } from './parser.js?v=lens6';
import { weekdaysIn } from './clock.js?v=lens6';
import { buildPassages, channelLinks, footerFacts, headerContacts, splitCompositeFact, withoutFax } from './passages.js?v=lens6';
import { alsoOn, cite, createSiteFacts, detectInternalConflicts, hostOf, mentions, pickFacts, sameSite } from './external.js?v=lens6';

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

const DAY_NAMES = {
  월: 'Monday',
  화: 'Tuesday',
  수: 'Wednesday',
  목: 'Thursday',
  금: 'Friday',
  토: 'Saturday',
  일: 'Sunday',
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

function detectEntityType(allText, url, title = '') {
  if (!/레스토랑|다이닝|홍연/.test(title) && /호텔|리조트|hotel|resort/i.test(title))
    return { schemaType: 'Hotel', categoryKo: '호텔 · 리조트' };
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
  if (/분양|견본주택|모델하우스|총\s*세대수|일반분양|입주자\s*모집|아파트\s*단지/i.test(allText)) {
    return { schemaType: 'ApartmentComplex', categoryKo: '주거 · 분양 단지' };
  }
  if (/박물관|관광|관람시간|통합입장권|휴관|museum|attraction/i.test(allText)) {
    return { schemaType: 'TouristAttraction', categoryKo: '문화관광 · 박물관' };
  }
  return { schemaType: 'WebPage', categoryKo: new URL(url).hostname };
}

// Name a schedule row by what it describes. A break noted in brackets, such as
// "(점심시간 13:00-14:00)", does not make the whole row a lunch service.
export function operationLabel(text) {
  const s = String(text || '');
  const heading = s.split(/\s[|·]\s/)[0];
  const body = s.replace(/\([^)]*\)/g, ' ');
  const lunch = /점심(?!\s*시간)|중식/.test(body);
  const dinner = /저녁/.test(body);
  if (lunch !== dinner) return lunch ? '점심 운영' : '저녁 운영';
  return /야간/.test(heading) ? '야간 운영' : '운영 정보';
}

// Other names the page gives itself in its structured data.
function otherNames(parsed, name) {
  const squash = (s) => String(s).toLowerCase().replace(/\s+/g, '');
  const names = [];
  for (const node of parsed.telemetry.jsonLdNodes || []) {
    if (!node?.name || !squash(name).includes(squash(node.name))) continue;
    for (const alias of [node.alternateName].flat())
      if (typeof alias === 'string' && squash(alias) !== squash(name) && !names.includes(alias))
        names.push(alias.trim());
  }
  return names.slice(0, 5);
}

// "메인 | 바다박물관" names the page first and the business second.
const PAGE_WORD = '(?:메인|홈|home|main|index|intro|인트로|welcome|untitled|제목\\s*없음)(?:\\s*(?:페이지|화면|page|document))?';
const ONLY_PAGE = new RegExp('^(?:' + PAGE_WORD + '|(?:공식\\s*|대표\\s*)?(?:홈페이지|웹\\s*사이트))$', 'i');
const PAGE_FIRST = new RegExp('^' + PAGE_WORD + '\\s*(?:[-–—:>·]|::)+\\s*(?=\\S)', 'i');
const cleanTitle = (s) =>
  String(s || '')
    .trim()
    .replace(PAGE_FIRST, '')
    .replace(/\s+(?:[-–]\s+(?:공식\s*)?|공식\s*)(?:홈페이지|웹\s*사이트)\s*$/, '')
    .replace(/^[\s:;.,~*|■◆★☆▶-]+|[\s:;,~*|■◆★☆◀-]+$/g, '')
    .replace(/에\s*오신\s*(?:것을|걸)\s*환영합니다[.!]?$/, '')
    .trim();
const businessName = (title, siteName, headings) =>
  [...title.split('|'), siteName, ...headings].map(cleanTitle).find((s) => s && !ONLY_PAGE.test(s));

const PHONE = /((?:\+82[-.\s]?\d{1,2}|0\d{1,2})[-.\s]\d{3,4}[-.\s]\d{4}|1[568]\d\d[-.\s]\d{4})/;

const LABELLED_PHONE = new RegExp(
  '(?:직통\\s*문의|문의전화|대표전화|상담문의|분양문의|전화번호)\\s*·?\\s*' + PHONE.source,
  'i',
);

const bare = (s) => s.toLowerCase().replace(/\s+/g, '');
const isNamedContact = (text, name) => PHONE.test(text) && bare(text).includes(bare(name));

function extractEntityProfile(source, parsed, structuredLines, heading) {
  const fullCore = structuredLines.map((l) => l.text).join('\n');
  const titleRow =
    parsed.telemetry.title || heading || new URL(source.url).hostname;
  const headings = parsed.rows.filter((r) => r.kind === '제목' && r.zone !== 'meta').map((r) => r.text);
  const cleanName = businessName(titleRow, parsed.telemetry.siteName, headings) || hostOf(source.url) || titleRow;
  const aliases = otherNames(parsed, cleanName);
  const { schemaType, categoryKo } = detectEntityType(
    source.format === 'HTML' ? fullCore + ' ' + titleRow : titleRow,
    source.url,
    titleRow,
  );

  // Extract structured slots with exact lineage IDs
  // Values limited to a term, such as year-end prices, never stand in for the usual ones.
  const short = structuredLines.filter((l) => l.kind !== '질문' && l.text.length <= 240);
  const slots = [...short.filter((l) => !l.term), ...short.filter((l) => l.term)];
  const withTerm = (l) => (l.term && l.label ? l.label + ' · ' : '') + l.text;
  const findSlot = (re) => slots.find((l) => re.test(l.text));

  const locationLine =
    findSlot(/^(?:위치|주소)\s*·/) ||
    slots.find((l) => l.type === 'place' && /[가-힣](?:시|군|구|도)\s+(?:[가-힣\d]+\s+){0,2}[가-힣\d]+(?:로|길)\s*\d+/.test(l.text)) ||
    slots.find((l) => l.type === 'place' && /(?:로|길)\s*\d+|\d+\s*층/.test(l.text)) ||
    findSlot(
      /(?:지하\s*)?\d+\s*층|(?:서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충북|충남|전북|전남|경북|경남|제주)(?:특별자치시|특별자치도|광역시|특별시|도)?\s+[가-힣]+(?:시|군|구)|[가-힣]{2,10}(?:로|길)\s*\d+/,
    );
  // A page can list a sister business first. A line that names this one is the better source.
  const namedLine = slots.find((l) => isNamedContact(l.text, cleanName));
  // A number in the header is this business's own. One in the footer of a shared site belongs to the
  // company that runs it, so the header goes before the footer and after the page's own text.
  const rowOf = new Map(parsed.rows.map((r) => [r.id, r]));
  const placed = (l, key) => Boolean(rowOf.get(l.ids[0])?.[key]);
  const callable = (lines) => withoutFax(lines.map((l) => l.text).join('\n'));
  const inHeader = callable(structuredLines.filter((l) => placed(l, 'nav'))).match(PHONE);
  const rest = structuredLines.filter((l) => !placed(l, 'nav'));
  const ahead = inHeader ? rest.filter((l) => !placed(l, 'footer') && l.rank < 3) : rest;
  const directPhoneMatch =
    callable(ahead).match(LABELLED_PHONE) ||
    (namedLine && callable([namedLine]).match(PHONE)) ||
    callable(ahead).match(PHONE) ||
    inHeader ||
    callable(rest).match(PHONE);
  const capacityLine = findSlot(/(?:수용 규모|좌석|정원|최소 출발)\s*·|\d+\s*석/i);
  const priceLine = findSlot(/(?:상품가격|요금|통합입장권|가격)\s*·|[\d,]+\s*원/i);
  const dressOrRuleLine = findSlot(
    /(?:복장 규정|제한|금지|불가|필수|특별약관|정기휴관|휴진|주차안내|반려(?:동물|견)|만\s*\d+\s*세|체크인)/i,
  );

  // Operations / Hours / Pricing rows
  const operations = slots
    .filter(
      (l) =>
        l.rank !== 3 &&
        ((l.kind === '표' && source.format === 'HTML') ||
          l.type === 'closed' ||
          /\d{1,2}:\d{2}\s*[-~]\s*\d{1,2}:\d{2}|위약금|입장권|체크인\s*\d{1,2}:\d{2}/.test(l.text)),
    )
    .slice(0, 6);
  const opSet = new Set(operations.map((o) => o.text));

  // Exception & Warning Guardrails (deduplicated from operations so UI stays crisp!)
  const exceptions = slots
    .filter(
      (l) =>
        !opSet.has(l.text) &&
        /입장 마감|주문 마감|접수 마감|제한|금지|불가|필수|휴관|휴진|휴무|위약금|변경되었습니다|별도|유효기간|불포함|야간|복장|특별약관|반려(?:동물|견)|(?:만\s*)?\d+\s*(?:세|개월)\s*(?:미만|이하|이상)/i.test(
          l.text,
        ),
    )
    .slice(0, 5);

  // Extract footer-only phone/email conflict check
  const footerPhones = [
    ...new Set(
      parsed.rows
        .filter((r) => r.footer)
        .flatMap((r) => withoutFax(r.text).match(/(?:\+82[-.\s]?\d{1,2}|0\d{1,2})[-.\s]\d{3,4}[-.\s]\d{4}/g) || []),
    ),
  ];
  const directPhone = directPhoneMatch ? directPhoneMatch[1] : null;
  const conflictingFooterPhone =
    footerPhones.find((p) => directPhone && p.replace(/\D/g, '') !== directPhone.replace(/\D/g, '')) || null;

  // Generate Answer-Ready FAQ pairs directly grounded in extracted facts
  const own = structuredLines
    .filter((l) => l.qa)
    .slice(0, 12)
    .map((l) => ({ ...l.qa, sourceIds: l.ids, origin: 'page' }));
  const faqs = [];
  const dinnerLine = operations.find((o) => /저녁|야간|동절기/i.test(o.text));
  if (dinnerLine) {
    faqs.push({
      q: `${cleanName}의 운영·마감 시간은 어떻게 되나요?`,
      a: operations
        .map(withTerm)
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

  // Questions the page answers itself come first. Generated ones fill in when it has few.
  for (const f of faqs) f.origin = 'generated';
  if (own.length >= 3) faqs.length = 0;
  faqs.unshift(...own);

  // Build OpeningHoursSpecification from detected time patterns. A break is not an opening.
  const openingHours = [];
  for (const op of operations) {
    const tm = op.text.match(/(\d{1,2}:\d{2})\s*[-~]\s*(\d{1,2}:\d{2})/);
    if (tm && !/^(?:점심|저녁)?\s*(?:식사|휴게|휴식|브레이크|점심)\s*(?:타임|시간)/.test(op.text)) {
      const days = /매일|연중무휴/.test(op.text) ? [...'월화수목금토일'] : [...weekdaysIn(op.text)];
      openingHours.push({
        '@type': 'OpeningHoursSpecification',
        ...(days.length ? { dayOfWeek: days.map((d) => DAY_NAMES[d]) } : null),
        description: withTerm(op),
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
  if (aliases.length) primaryNode.alternateName = aliases;
  if (directPhone) primaryNode.telephone = directPhone;
  const place = locationLine?.text
    .replace(/^(?:위치|주소)\s*·\s*/, '')
    .replace(/\s+(?:대표이사|대표자|사업자|T\.|TEL\b|전화)[\s\S]*$/i, '');
  if (place) primaryNode.location = { '@type': 'Place', name: place };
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
    aliases,
    categoryKo,
    schemaType,
    url: source.url,
    description: parsed.telemetry.description || '',
    location: place || null,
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

// source.external holds other pages, { url, title, checkedAt, text, passages }.
function gatherExternal(source, profile, ownText, entries) {
  const out = [];
  const site = createSiteFacts(entries, ownText, profile.name);
  for (const page of source.external || []) {
    const same = sameSite(page.url, source.url);
    if (!page.passages?.length || (!same && !mentions(page.text, profile))) continue;
    const { url, title, checkedAt } = page;
    if (same) {
      out.push(...site.add(page.passages, { url, title, checkedAt, same }));
      continue;
    }
    const said = ownText + '\n' + out.map((e) => e.text).join('\n');
    out.push(...pickFacts(page.passages, said, profile, { url, title, checkedAt }));
  }
  return out;
}

// Questions answered on other pages of the same site belong to its FAQ data as well.
function addQuestions(profile, items) {
  if (!items.length) return;
  const graph = profile.jsonLd['@graph'];
  let faq = graph.find((n) => n['@type'] === 'FAQPage');
  if (!faq) graph.push((faq = { '@type': 'FAQPage', '@id': profile.url + '#faq', mainEntity: [] }));
  for (const { qa } of items) {
    profile.faqs.push({ ...qa, sourceIds: [], origin: 'site' });
    faq.mainEntity.push({ '@type': 'Question', name: qa.q, acceptedAnswer: { '@type': 'Answer', text: qa.a } });
  }
  profile.jsonLdString = JSON.stringify(profile.jsonLd, null, 2);
}

export function optimizeForWebforAI(source, parsedA, options = {}) {
  const t0 = performance.now();
  const rows = parsedA.rows;

  // Stage 1: Strip navigation, page furniture and legal footers. Hours, address, parking and
  // phone lines that appear only in the footer are facts, so they stay.
  const trim = options.trim !== false;
  const core = rows.filter((r) => !r.nav && !r.footer && r.zone !== 'ldjson');
  const base = core.length >= 3 ? core : rows.filter((r) => !r.nav && r.zone !== 'ldjson');
  const headings = rows.filter((r) => r.footer && r.kind === '제목');
  const facts = base === core ? footerFacts(rows, core) : [];
  const contacts = [...headerContacts(rows, [...base, ...facts]), ...(trim ? channelLinks(source.raw, rows) : [])];
  const usable = trim
    ? [...base, ...facts, ...contacts, ...(facts.length ? headings : [])].sort((a, b) => a.id - b.id)
    : rows;
  const titleRow = usable.find((r) => r.kind === '제목') || rows[0];

  // Stage 2: Build passages that carry their own name, value and conditions.
  const seen = new Map();
  const compact = [];
  const passages = trim
    ? buildPassages(usable, options.labels === false ? (r) => r.text : normalizeRowText, titleRow)
    : usable
        .filter((r) => r !== titleRow)
        .map((r) => ({
          text: options.labels === false ? r.text : normalizeRowText(r),
          label: '',
          ids: [r.id],
          kind: r.kind,
          rank: r.kind === '표' || r.kind === '항목' ? 1 : 3,
          type: null,
        }));
  for (const item of passages) {
    if (options.labels === false) item.label = '';
    // The same hours under two headings are two facts, so a value is a repeat only under one name.
    // A full sentence is shown once, and it names the other headings it stands under.
    const text = item.text.toLowerCase().replace(/\s+/g, '');
    const sentence = !item.term && (/[?？]$/.test(text) || (text.length >= 40 && /[가-힣](?:다|요|오)[.!]/.test(text)));
    const key = (item.rank < 3 && !sentence ? item.label.replace(/\s+/g, '') + '·' : '') + text;
    const first = trim && seen.get(key);
    if (!text) continue;
    if (first) {
      if (item.head && item.head !== first.head && !first.on?.includes(item.head)) first.on = [...(first.on || []), item.head];
      continue;
    }
    seen.set(key, item);
    compact.push(item);
  }

  // Stage 3: Facts first, then rules and answers, then descriptions.
  const factCount = compact.filter((r) => r.rank <= 2).length;
  const sorted = factCount > 0 && options.prioritize !== false;
  if (sorted) compact.sort((a, b) => a.rank - b.rank || a.ids[0] - b.ids[0]);
  const kept = new Set(compact.flatMap((r) => r.ids).concat(titleRow ? titleRow.id : []));
  const removedNavFooter = rows.filter((r) => !kept.has(r.id) && (r.nav || r.footer || r.zone === 'ldjson')).length;
  const dupRemoved = Math.max(0, rows.length - kept.size - removedNavFooter);

  const profile = extractEntityProfile(source, parsedA, compact, titleRow?.text);
  // Split bundled facility rows (location + seats + phone) into dedicated lines,
  // without expanding unrelated sister-business snippets at the top of the document.
  if (trim && options.labels !== false) {
    const ownDigits = profile.directPhone?.replace(/\D/g, '') || '';
    const ownExchange = ownDigits.length >= 7 ? ownDigits.slice(0, -4) : ownDigits;
    const ownTokens = (profile.name.match(/[\p{L}\p{N}]{2,}/gu) || []).filter(
      (w) => !/^(?:호텔|리조트|병원|의원|치과|식당|레스토랑|박물관|공식|홈페이지|안내)$/i.test(w),
    );
    const expanded = [];
    for (const item of compact) {
      const m = item.text.match(PHONE);
      const itemDigits = m ? m[1].replace(/\D/g, '') : '';
      const itemExchange = itemDigits.length >= 7 ? itemDigits.slice(0, -4) : itemDigits;
      const sharesBrand = ownTokens.length > 0 && ownTokens.every((w) => bare(item.text).includes(bare(w)));
      const isSister = Boolean(itemExchange && ownExchange && itemExchange !== ownExchange && !sharesBrand);
      expanded.push(...(isSister ? [item] : splitCompositeFact(item)));
    }
    compact.splice(0, compact.length, ...expanded);
  }
  // The line with this business's own name and phone leads, ahead of any sister business.
  const lead = compact.findIndex((r) => r.rank === 1 && isNamedContact(r.text, profile.name));
  if (sorted && trim && lead > 0) compact.unshift(...compact.splice(lead, 1));

  // Semantic Markdown with one lineage entry per line. Group headings have none.
  const mdLines = ['# ' + profile.name];
  const top = titleRow ? [titleRow.id] : [1];
  const lineage = [top];
  const push = (line, ids) => {
    mdLines.push(line);
    lineage.push(ids);
  };
  push('- 분류 · ' + profile.categoryKo + ' (' + profile.schemaType + ')', top);
  if (profile.aliases.length && trim)
    push(
      '- 다른 이름 · ' + profile.aliases.join(' · '),
      rows.filter((r) => r.zone === 'ldjson' && /alternateName/.test(r.text)).map((r) => r.id),
    );
  const named = (item) => (item.label && !item.text.startsWith(item.label) ? item.label + ' · ' : '') + item.text;
  const rawExternal = trim
    ? gatherExternal(source, profile, compact.map(named).join('\n') + '\n' + parsedA.fullText, compact)
    : [];
  const external =
    trim && options.labels !== false
      ? rawExternal.flatMap((item) => splitCompositeFact({ ...item, rank: item.qa ? 2 : 1 }))
      : rawExternal;
  const sources = [];
  const pushExternal = (item, name) => {
    sources[mdLines.length] = item.source;
    const page = item.source.name ? item.source.name + ' ' : '';
    push('- ' + named(item) + (item.note ? ' (' + item.note + ')' : '') + ' (' + name + ': ' + page + cite(item.source) + ')' + alsoOn(item), []);
  };
  const site = external.filter((e) => e.source.same);
  const siteQuestions = site.filter((e) => e.qa);
  const internalConflicts = trim ? detectInternalConflicts(compact, site, source.url) : [];
  addQuestions(profile, siteQuestions);

  const GROUPS = { 1: '## 핵심 정보', 2: '## 이용 조건과 질문', 3: '## 본문 안내' };
  let rank = 0;
  // Facts from other pages of the same site go before the descriptions on this one.
  let waiting = site.length > 0;
  const pushSite = () => {
    waiting = false;
    if (siteQuestions.length && rank !== 2) push(GROUPS[2], null);
    for (const item of siteQuestions) pushExternal(item, '출처');
    if (site.length > siteQuestions.length) push('## 같은 사이트의 다른 페이지 정보 (' + hostOf(source.url) + ')', null);
    for (const item of site) if (!item.qa) pushExternal(item, '출처');
  };
  for (const item of compact) {
    if (sorted && trim && item.rank !== rank) {
      if (item.rank === 3 && waiting) pushSite();
      push(GROUPS[(rank = item.rank)], null);
    }
    push('- ' + named(item) + alsoOn(item), item.ids);
  }
  if (waiting) pushSite();
  if (trim) push('- 출처 · ' + source.url + (source.checkedAt ? ' (확인일 ' + source.checkedAt + ')' : ''), top);

  // Outside facts go last, under their own heading, each with the site it came from.
  const outside = external.filter((e) => !e.source.same);
  if (outside.length) push('## 외부 출처 정보', null);
  for (const item of outside) pushExternal(item, '외부 출처');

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
    sources,
    entries: compact,
    external,
    conflicts: external.filter((e) => e.conflict),
    internalConflicts,
    checkedAt: source.checkedAt || '',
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
