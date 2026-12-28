// Turns parsed rows into passages that can be read on their own.
//  · A value stays with its name and its conditions: "진료시간 · 토요일 10:00-14:00 (접수 마감 13:00)".
//  · A question stays with its answer, and short lines stay with the heading above them.
//  · Every passage keeps the ids of the source rows it came from.
import { to24h } from './clock.js?v=lens6';

const PHONE = /(?:\+82[-.\s]?\d{1,2}|0\d{1,2}|1[568]\d\d)[-.\s]\d{3,4}(?:[-.\s]\d{4})?/;
const SPAN = /\d{1,2}:\d{2}\s*[-~–]\s*\d{1,2}:\d{2}/;
const LEGAL = /개인정보|이용약관|copyright|©|사업자\s*(?:등록)?번호|통신판매|저작권|이메일무단수집/i;

// A fax is not a number to call. "TEL/FAX" names one number for both uses, so that one stays.
const NUMBER = String.raw`(?:\+82[-.\s]?\d{1,2}|0\d{1,2}|1[568]\d\d)[-.\s]\d{3,4}(?:[-.\s]\d{4})?`;
const FAX = new RegExp(
  String.raw`(?<!(?:tel|phone|전화)\s*[/·,&]\s*)(?:팩스|팩시밀리|(?<![a-z])fax|(?<![a-z0-9]\s?)f(?=\s*[.:)])|(?<=\d{4}[\s,|/]*)f(?=[\s.:)]))` +
    String.raw`(?:\s*번호)?[\s.:：·|)]*${NUMBER}|${NUMBER}\s*\(\s*(?:팩스|fax)\s*\)`,
  'gi',
);
export const withoutFax = (text) => String(text || '').replace(FAX, ' ');

// In order of priority: the first type that fits names the passage.
const TYPES = [
  {
    key: 'cancel',
    label: '취소·환불',
    test: (s) => /위약금|취소료|취소\s*수수료|전액\s*환불|환불\s*규정/.test(s),
    heading: /취소|환불|위약/,
  },
  {
    key: 'booking',
    label: '예약 안내',
    test: (s) => /예약\s*(?:오픈|접수|신청|가능|방법|변경)/.test(s),
    heading: /예약/,
  },
  {
    key: 'hours',
    label: '운영시간',
    test: (s) => SPAN.test(s) || /마감\s*:?\s*\d{1,2}:\d{2}/.test(s) || /\d{1,2}:\d{2}\s*(?:까지|종료)/.test(s),
    heading: /시간|운영|영업|진료|관람|hours/i,
  },
  {
    key: 'closed',
    label: '휴무일',
    test: (s) => /휴무|휴진|휴관|쉬는\s*날/.test(s),
    heading: /휴무|휴진|휴관/,
  },
  { key: 'parking', label: '주차', test: (s) =>
      /주차|발렛/.test(s) && /무료|유료|가능|불가|어려|주차장|주차타워|지하|\d\s*(?:시간|분|원|대|층)/.test(s), heading: /주차/ },
  {
    key: 'place',
    label: '위치·교통',
    test: (s) =>
      /(?:주소|위치|오시는\s*길)\s*[·:]|출구|도보\s*\d|(?:로|길)\s*\d+(?:번길)?(?:[-,\s)]|$)|(?:로|길)\s+\d+(?:-\d+)?\(|^(?:위치\s*·\s*)?.{0,24}\d+\s*층\b/.test(
        s,
      ),
    heading: /주소|위치|오시는|교통|찾아/,
  },
  { key: 'phone', label: '전화·문의', test: (s) => PHONE.test(s), heading: /전화|문의|연락|상담/ },
  {
    key: 'price',
    label: '요금',
    test: (s) =>
      /\d\s*(?:만\s*)?(?:원|엔)(?![가-힣])|입장료|본인부담/.test(s) && !/매출|이익|자산|자본금|주주/.test(s),
    heading: /요금|가격|비용|수가|입장료/,
  },
];
// A long paragraph touches on many subjects, so one name would mislead.
const NAMED_LENGTH = 200;
// "가격 안내 (12월 18일 ~ 31일)" limits every value under it, so a heading with a term is kept whole.
const TERM = /\d{1,2}\s*월|\d{1,2}\s*[./]\s*\d{1,2}|\d{4}\s*년|기간|시즌|한정|성수기|비수기|평일|주말|공휴일/;
const fitsLabel = (heading) => heading.length <= (TERM.test(heading) ? 60 : 24);
export const typeOf = (text) =>
  (text.length <= NAMED_LENGTH && TYPES.find((t) => t.test(text))) || null;
export const PLACE_TYPES = new Set(['hours', 'closed', 'parking', 'place', 'phone']);

const clean = (s) => s.replace(/\s+/g, ' ').trim();
const keyOf = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
const BUTTON =
  /^(?:(?:자세히\s*보기|더\s*보기|바로가기|본문\s*바로가기|목록|인쇄하기|다운로드|닫기|매장\s*이미지|객실\s*개요|메뉴\s*자세히\s*보기|다이닝\s*예약|이전|다음|상담\s*전화|전화\s*상담|네이버\s*예약|카카오톡(?:\s*상담)?|플러스친구|오시는\s*길|(?:공식\s*)?블로그|유튜브|인스타그램|페이스북|로그인|회원가입|top|point\s*\d+)\s*)+$/i;
const BLANK_ALT = /^(?:이미지|사진|로고|배너|아이콘|image|img|logo|banner|icon|\d+)?$/i;

// Image alt text is kept only when the words appear nowhere else on the page.
function withoutImages(text, rows) {
  return clean(
    text.replace(/\[이미지: ([^\]]*)\]/g, (whole, alt) =>
      BLANK_ALT.test(alt.trim()) || rows.some((r) => r.text !== text && keyOf(r.text.replace(/\[이미지: [^\]]*\]/g, '')).includes(keyOf(alt)))
        ? ' '
        : ' ' + alt + ' ',
    ),
  ).replace(/(?:자세히|전체|더)\s*보기\s*→?/g, ' ').replace(/^\s*\*\s*/, '');
}

// Days written as "월 / 화 / 금" become "월·화·금", and clock times use 24-hour notation.
export function schedule(text) {
  return clean(
    to24h(text)
      .replace(/(?<![가-힣])([월화수목금토일])\s*\/\s*(?=[월화수목금토일](?![가-힣]))/g, '$1·')
      .replace(/(\d{1,2}:\d{2})\s*[-~–]\s*(?=\d{1,2}:\d{2})/g, '$1-'),
  );
}

// Without a "Q." mark, a question counts only when a full sentence answers it.
const isQuestion = (row, heading, next) =>
  /^Q\s*[.:]/i.test(row.text) ||
  (/[?？]$/.test(row.text) &&
    row.text.length < 120 &&
    /자주|FAQ|Q\s*&\s*A|질문/i.test(heading) &&
    !!next &&
    (/^A\s*[.:]/i.test(next.text) || /(?:다|요|음|함)[.!]?(?:\s|$)/.test(next.text)));

// "Q. 몇 시부터 하나요? / A. 10시부터입니다." holds its own answer.
const ANSWERED = /^Q\s*[.:]\s*(.{2,200}?)(?:(?<=[?？.])\s*|\s*\/\s*)A\s*[.:]\s*(\S.*)$/is;

// A footer often runs its fields together: "서울시 … 137 대표전화 02-… © Museum".
const FIELD_NAMES =
  '대표\\s*전화|대표\\s*번호|(?<!대표\\s?)전화(?:\\s*번호)?|고객\\s*센터|연락처|(?<![a-z])tel(?![a-z])|팩스|(?<![a-z])fax(?![a-z])|' +
  '사업자\\s*(?:등록)?\\s*번호|통신판매|대표자|대표이사|상호|사업장\\s*(?:주소|소재지)|(?<!사업장\\s?)주소|이메일|(?<![a-z])e-?mail|' +
  '개인정보|이용약관|copyright|©';
const FIELD = new RegExp('\\s*[|│]\\s*|\\s+(?=' + FIELD_NAMES + ')|(?=(?:' + FIELD_NAMES + ')\\s*[:：])', 'i');
const ADDRESS = /[가-힣](?:시|군|구|도)\s+(?:[가-힣\d]+\s+){0,2}[가-힣\d]+(?:로|길)\s*\d+/;
const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}/i;

// Who runs the place: the registered name, the representative, or a public office with its number.
const OPERATOR = [
  [/^(?:상호(?:명)?|업체명|회사명|법인명)\s*[.:：]?\s*(?=\S)([^/|│ㅣ:：]{2,40}?)\s*(?:[/|│ㅣ].*)?$/, '운영'],
  [/^대표(?:이사|자)(?:명)?\s*[.:：]?\s*([가-힣]{2,4}(?:\s*,\s*[가-힣]{2,4})*)(?![가-힣])/, '대표자'],
  [/^([가-힣]{1,6}(?:시청|군청|구청|도청))(?=\s|$)/, '운영'],
];

// Contact and schedule lines that a page keeps only in its footer.
export function footerFacts(rows, core) {
  const has = new Set(core.map((r) => typeOf(schedule(r.text))?.key));
  if (core.some((r) => EMAIL.test(r.text))) has.add('email');
  // "2층 전시실" is a place inside. The way there is a street and a number.
  if (!core.some((r) => ADDRESS.test(r.text))) has.delete('place');
  const kept = [];
  const said = core.map((r) => r.text).join('\n');
  for (const row of rows) {
    if (!row.footer || row.kind === '제목') continue;
    for (const part of row.text.slice(0, 2000).split(FIELD)) {
      for (const [rule, name] of OPERATOR) {
        const who = part && clean(part).match(rule)?.[1].trim();
        if (!who || has.has(name) || said.includes(who)) continue;
        has.add(name);
        kept.push({ ...row, own: true, text: name + ' · ' + who });
      }
    }
    const type = typeOf(schedule(row.text));
    if (!LEGAL.test(row.text) && type && PLACE_TYPES.has(type.key)) {
      if (EMAIL.test(row.text)) has.add('email');
      kept.push(row);
      continue;
    }
    // Any other line is used only for an address, a number or a mailbox found nowhere else.
    for (const part of row.text.slice(0, 2000).split(FIELD)) {
      if (!part || LEGAL.test(part)) continue;
      const mail = part.match(EMAIL)?.[0];
      const rest = (mail ? part.replace(mail, '') : part).replace(/^[\s/,·:：]+|[\s/,·:：]+$/g, '');
      const kind = typeOf(rest)?.key;
      if (['place', 'phone'].includes(kind) && !has.has(kind) && (kind === 'place' || PHONE.test(withoutFax(rest)))) {
        has.add(kind);
        kept.push({ ...row, text: rest });
      }
      if (mail && !has.has('email')) {
        has.add('email');
        kept.push({ ...row, own: true, text: '이메일 · ' + mail });
      }
    }
  }
  return kept;
}

// Accounts the page links to. Most pages show only an icon, so the address is the one thing to read.
const CHANNELS = [
  ['인스타그램', /^instagram\.com\/([\w.]+)/i],
  ['블로그', /^blog\.naver\.com\/([\w-]+)/i],
  ['유튜브', /^youtube\.com\/(@[^/?#]+|(?:channel|c|user)\/[^/?#]+)/i],
  ['페이스북', /^facebook\.com\/([^/?#]+)/i],
  ['카카오톡 채널', /^pf\.kakao\.com\/(_\w+)/i],
];
const NOT_ACCOUNT =
  /^(?:p|reels?|tv|explore|stories|accounts|share|sharer|sharer\.php|share\.php|dialog|plugins|tr|login|login\.php|groups|events|pages|watch|hashtag|profile\.php|home\.php|PostView|PostList|\w+\.naver)$/i;
export function channelLinks(raw, rows) {
  const html = String(raw || '').slice(0, 2000000);
  const links = [...html.matchAll(/(?:href\s*=\s*["']?|\]\()\s*((?:https?:)?\/\/[^"'\s)>]{4,300})/gi)].map((m) => m[1]);
  for (const m of html.matchAll(/"sameAs"\s*:\s*(\[[^\]]{0,3000}\]|"[^"]{0,300}")/g))
    links.push(...(m[1].match(/https?:[^"\s]{4,300}/g) || []).map((x) => x.replace(/\\\//g, '/')));
  const found = new Map(CHANNELS.map(([name]) => [name, new Map()]));
  for (const link of links) {
    const path = link.replace(/^(?:https?:)?\/\/(?:www\.|m\.)?/i, '');
    for (const [name, rule] of CHANNELS) {
      const id = path.match(rule)?.[1];
      if (id && !NOT_ACCOUNT.test(id)) found.get(name).set(id.toLowerCase(), 'https://' + path.match(rule)[0].replace(/^(?=instagram|youtube|facebook)/i, 'www.'));
    }
  }
  // Many accounts of one service are a list of other businesses, not the ones of this one.
  const own = [...found].filter(([, ids]) => ids.size && ids.size <= 2).map(([name, ids]) => name + ' ' + [...ids.values()].join(' '));
  if (!own.length || !rows.length) return [];
  const at = rows.findLast((r) => /인스타|블로그|유튜브|페이스북|카카오톡|sameAs/i.test(r.text)) || rows.at(-1);
  return [{ ...at, kind: '항목', nav: false, footer: true, own: true, text: '블로그·SNS · ' + own.join(' · ') }];
}

// The number to call is often printed only in the header, as in "분양문의1833-2527". It is kept like a
// footer line, because every page of the site repeats it.
const HEADER_CONTACT = new RegExp(
  String.raw`([가-힣a-z]*(?:문의|상담|전화|예약|대표|센터|tel)[가-힣]*)[\s.:：·|)]*(${NUMBER})`,
  'i',
);
export function headerContacts(rows, kept) {
  const digits = (s) => s.replace(/\D/g, '');
  const known = new Set(kept.flatMap((r) => (r.text.match(new RegExp(NUMBER, 'g')) || []).map(digits)));
  const out = [];
  for (const row of rows) {
    const [, name, number] = (row.nav && withoutFax(row.text).match(HEADER_CONTACT)) || [];
    if (!number || known.has(digits(number))) continue;
    known.add(digits(number));
    out.push({ ...row, text: name + ' ' + number, footer: true });
  }
  return out.slice(0, 3);
}

// Two buildings may both list "운영시간", and two airports a "위치·교통". Where one name stands under
// several headings, or the heading sets a term, the heading joins the name so the values stay apart.
function nameByHeading(passages, title) {
  const nameOf = (p) => keyOf(p.label || (p.text.includes(' · ') ? p.text.split(' · ')[0] : ''));
  const headings = new Map();
  for (const p of passages) {
    if (p.under) headings.set(nameOf(p), (headings.get(nameOf(p)) || new Set()).add(keyOf(p.under.text)));
  }
  return passages.map(({ under, ...p }) => {
    if (!under) return p;
    const head = under.text;
    const term = TERM.test(head) ? { term: true } : null;
    const shared = !!nameOf(p) && headings.get(nameOf(p)).size > 1;
    const known = !head || BUTTON.test(head) || keyOf(p.label + p.text).includes(keyOf(head)) || keyOf(title).includes(keyOf(head));
    if (known || !(shared || term) || head.length > (term ? 60 : 40)) return { ...p, ...term };
    const named = { label: p.label ? head + ' ' + p.label : head, head };
    return { ...p, ...named, ...term, ids: [...new Set([...p.ids, under.id])] };
  });
}

export function buildPassages(rows, normalize, titleRow) {
  const out = [];
  const all = rows;
  let heading = '';
  let headingRow = null;
  let section = ['', null]; // the last full heading, which returns when a subheading's box ends
  let used = true;
  let open = null; // short lines being gathered under one heading
  const close = (next) => {
    if (open) {
      out.push({
        text: open.parts.join(' / '),
        label: open.label,
        ids: open.ids,
        kind: '본문',
        rank: 3,
        type: null,
      });
    }
    if (open) used = true;
    open = null;
    const plain = !headingRow?.sub && TYPES.some((t) => t.heading.test(heading));
    if (next && !used && headingRow && !plain && !BUTTON.test(heading))
      out.push({ text: heading, label: '', ids: [headingRow.id], kind: '제목', rank: 3, type: null });
  };
  for (let i = 0; i < rows.length; i++) {
    let row = rows[i];
    if (row === titleRow) continue;
    const ids = [row.id];
    // Join a long line that the reader cut into pieces.
    let whole = row.text;
    while (rows[i + 1]?.cont) {
      i++;
      whole += rows[i].text;
      ids.push(rows[i].id);
    }
    row = { ...row, text: whole };
    if (headingRow?.sub && row.closed > (headingRow.closed || 0)) {
      close(true);
      [heading, headingRow] = section;
      used = true;
    }
    if (row.kind === '제목' && row.zone !== 'meta') {
      close(true);
      heading = clean(row.text.replace(/\[이미지: ([^\]]*)\]/g, ' $1 '));
      headingRow = row;
      if (!row.sub) section = [heading, headingRow];
      used = false;
      continue;
    }
    if (isQuestion(row, heading, rows[i + 1])) {
      close();
      used = true;
      const next = rows[i + 1];
      const [, asked, answered] = row.text.match(ANSWERED) || [];
      if (answered) {
        const [q, a] = [clean(asked), clean(answered)];
        out.push({ text: 'Q. ' + q + ' A. ' + a, label: '', ids, kind: '질문', rank: 2, type: null, qa: { q, a } });
        continue;
      }
      if (next && !isQuestion(next, heading) && next.kind !== '제목') {
        let answer = '';
        do {
          i++;
          answer += rows[i].text;
          ids.push(rows[i].id);
        } while (rows[i + 1]?.cont);
        const q = clean(row.text.replace(/^Q\s*[.:]\s*/i, ''));
        const a = clean(answer.replace(/^A\s*[.:]\s*/i, ''));
        out.push({ text: 'Q. ' + q + ' A. ' + a, label: '', ids, kind: '질문', rank: 2, type: null, qa: { q, a } });
      }
      continue;
    }
    const text = withoutImages(normalize(row), all);
    if (keyOf(text).length < 2 || BUTTON.test(text)) continue;
    // "메뉴 · 메뉴" says nothing.
    const pair = row.kind === '항목' ? text.split(' · ') : [];
    if (pair.length === 2 && (!keyOf(pair[1]) || keyOf(pair[0]) === keyOf(pair[1]))) continue;
    if (row.zone === 'meta') {
      close();
      out.push({ text, label: '소개', ids, kind: row.kind, rank: 3, type: null });
      continue;
    }
    // A line that was named when it was kept does not take the heading above it.
    if (row.own) {
      close();
      out.push({ text, label: '', ids, kind: '항목', rank: 1, type: null, footer: true });
      continue;
    }
    const timed = schedule(text);
    const type = typeOf(timed);
    // Old sites lay out whole menus in tables, so a table row needs a value to be a fact.
    const named =
      text.length <= NAMED_LENGTH && (row.kind === '항목' || (row.kind === '표' && (/\d/.test(text) || text.includes('|'))));
    if (type || named) {
      close();
      used = true;
      const body = type?.key === 'hours' || type?.key === 'closed' ? timed : text;
      const fits = heading && fitsLabel(heading) && (type ? type.heading.test(heading) : named);
      // "본사 | 서울시 …" already names its value, unless the heading says more.
      const cells = row.kind === '표' ? body.split(' | ') : [];
      const pairRow = !fits && cells.length === 2 && cells[0].length <= 16;
      const own = pairRow || (row.kind === '항목' && / · /.test(body));
      out.push({
        text: pairRow ? cells.join(' · ') : body,
        label: own ? '' : fits && (!type || /[가-힣]/.test(heading) || TERM.test(heading)) ? heading : type?.label || '',
        ids: fits && headingRow ? [...ids, headingRow.id] : ids,
        kind: row.kind,
        rank: named || (row.footer && type) || (type && text.length <= 120) ? 1 : 2,
        type: type?.key || null,
        ...(row.footer ? { footer: true } : { under: { id: headingRow?.id, text: heading } }),
      });
      continue;
    }
    // A sentence stands alone. Only short lines, such as a list, are read together.
    const alone = text.length >= 60;
    if (open && (alone || open.alone || open.size + text.length > 300)) close();
    if (!open) open = { label: heading, parts: [], ids: headingRow ? [headingRow.id] : [], size: 0, alone };
    open.parts.push(text);
    open.ids.push(...ids);
    open.size += text.length;
  }
  close(true);
  return nameByHeading(out, titleRow?.text || '');
}

const COMPOUND_HEAD = /\s*(?:위치|주소|전화|전화번호|문의|연락처|좌석(?:\s*수)?|규모)(?:\s*[·,/]\s*(?:위치|주소|전화|전화번호|문의|연락처|좌석(?:\s*수)?|규모))+$/;

function classifyFactPart(part) {
  const s = part.trim();
  if (!s) return null;
  if (PHONE.test(s) && s.replace(PHONE, '').replace(/[^\p{L}\p{N}]/gu, '').length <= 6) {
    return { label: '전화번호', type: 'phone', value: s };
  }
  if (/^(?:총\s*)?\d[\d,]*\s*석(?:\s*\([^)]*\))?$/.test(s)) {
    return { label: '좌석 수', type: 'capacity', value: s };
  }
  if (/^(?:지하\s*)?\d+(?:-\d+)?\s*층(?:$|\s)|(?:로|길)\s*\d+|로비$/.test(s)) {
    return { label: '위치', type: 'place', value: s };
  }
  return null;
}

// Split a compact fact line that packs location, seating capacity and phone into one row
// (e.g. "식당 위치·문의 · 36층, 121석, 02-727-7620") into self-contained per-attribute rows.
export function splitCompositeFact(item) {
  if (!item || item.qa || item.rank > 2 || !item.text || item.text.length > 190) return [item];
  const sep = item.text.indexOf(' · ');
  if (sep <= 0 || sep > 48) return [item];
  const head = item.text.slice(0, sep).trim();
  const body = item.text.slice(sep + 3).trim();

  // Case 1: Inline labeled fields ("위치 서울 ... 문의 02-... 좌석 수 총 66석")
  const markers = [...body.matchAll(/(?:^|\s)(위치|주소|전화번호|전화|문의|좌석\s*수|좌석)\s+(?=\S)/g)];
  if (markers.length >= 2 && item.external !== false) {
    const pieces = [];
    for (let i = 0; i < markers.length; i++) {
      const m = markers[i];
      const name = m[1].replace(/\s+/g, ' ');
      const start = m.index + m[0].length;
      const end = i + 1 < markers.length ? markers[i + 1].index : body.length;
      const val = body.slice(start, end).trim().replace(/[,/·]\s*$/, '');
      if (!val) continue;
      const normLabel = name === '문의' && PHONE.test(val) ? '전화번호' : name === '좌석' ? '좌석 수' : name;
      pieces.push({
        ...item,
        text: `${head} ${normLabel} · ${val}`,
        label: item.head || '',
        type: normLabel === '전화번호' ? 'phone' : normLabel === '위치' || normLabel === '주소' ? 'place' : item.type,
      });
    }
    if (pieces.length >= 2) return pieces;
  }

  // Case 2: Delimited values ("36층 중식당, 121석, 02-727-7620") with compound header or 3+ attributes
  const hasCompoundHead = COMPOUND_HEAD.test(head);
  const parts = body.split(/\s*(?:,\s*(?![^(]*\))|\/\s*)/).map((p) => p.trim()).filter(Boolean);
  if (parts.length < 2) return [item];
  const classified = parts.map(classifyFactPart);
  const valid = classified.filter(Boolean);
  const distinctTypes = new Set(valid.map((v) => v.type));
  const hasContactOrSeats = distinctTypes.has('phone') || distinctTypes.has('capacity');
  if (valid.length === parts.length && distinctTypes.size >= 2 && hasContactOrSeats && (hasCompoundHead || parts.length >= 3)) {
    const subject = head.replace(COMPOUND_HEAD, '').trim() || head;
    return valid.map((v) => ({
      ...item,
      text: `${subject} ${v.label} · ${v.value}`,
      label: item.head || '',
      type: v.type === 'capacity' ? null : v.type,
    }));
  }

  return [item];
}
