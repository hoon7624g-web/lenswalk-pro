// Adds facts from other pages to document B. Pages of the same site and outside pages have
// sections of their own, and every line keeps the address it came from.
import { typeOf } from './passages.js?v=lens6';
import { to24h } from './clock.js?v=lens6';

const squash = (s) => String(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
const PHONES = /(?:\+82[-.\s]?\d{1,2}|0\d{1,2}|1[568]\d\d)[-.\s]\d{3,4}(?:[-.\s]\d{4})?/g;
const CLOCKS = /\b\d{1,2}:\d{2}\b/g;
const PRICES = /\b\d[\d,]{2,}\s*원/g;
const GENERIC = /^(?:공식|홈페이지|안내|통합|호텔|리조트|병원|의원|치과|the|and|더)$/i;
const PER_SOURCE = 25;
// Menus and lists of links have no sentences. A description does.
const SENTENCE = /[가-힣](?:다|요)[.!]/;
const ORDER = /[가-힣](?:다|요|오)[.!]/;
// Pages of the same site: facts are not cut off at a small number, only plain descriptions are.
const SITE_FACTS = 150;
const SITE_TEXTS = 25;
const PIECE = 420;
const VALUE =
  /\d\s*(?:원|won|%|명|인(?!원)|석|분|시간|시(?!설)|일|층|개월|세|박|회|cm|m|kg|대)|\d{1,2}:\d{2}|유료|무료|불가|금지|제외|휴무|휴관|휴진|[\w.-]+@[\w-]+\./i;
const FORM = /개인정보\s*수집|이용\s*동의/;

const CONFLICT_TOPICS = [
  { key: 'checkin', re: /체크인|입실/, kind: 'hours' },
  { key: 'checkout', re: /체크아웃|퇴실/, kind: 'hours' },
  { key: 'breakfast', re: /조식|아침/, kind: 'hours_price' },
  { key: 'lunch', re: /점심|중식/, kind: 'hours_price' },
  { key: 'dinner', re: /저녁|석식/, kind: 'hours_price' },
  { key: 'parking', re: /주차|발렛/, kind: 'policy_price' },
  { key: 'pet', re: /반려동물|반려견|애완/, kind: 'policy' },
  { key: 'pool', re: /수영장/, kind: 'hours_policy' },
  { key: 'sauna', re: /사우나/, kind: 'hours_policy' },
];

function detectConflict(text, ownLines, ownPhones, profile) {
  if (profile.directPhone && phonesIn(text).some((n) => !ownPhones.has(n))) {
    return { scope: 'external', kind: 'phone', note: '기존 페이지에 없는 번호' };
  }
  const normExt = to24h(text);
  const extClocks = [...new Set(normExt.match(CLOCKS) || [])];
  const extPrices = [...new Set((text.match(PRICES) || []).map((v) => v.replace(/\s+/g, '')))];
  for (const topic of CONFLICT_TOPICS) {
    if (!topic.re.test(text)) continue;
    const matchingOwn = ownLines.filter((line) => topic.re.test(line));
    if (!matchingOwn.length) continue;
    const ownJoined = to24h(matchingOwn.join(' '));
    if (topic.kind.includes('hours') && extClocks.length) {
      const ownClocks = new Set(ownJoined.match(CLOCKS) || []);
      if (ownClocks.size && extClocks.some((c) => !ownClocks.has(c))) {
        return { scope: 'external', kind: 'hours', note: '공식 페이지 시간과 상충 · 공식 우선' };
      }
    }
    if (topic.kind.includes('price') && extPrices.length) {
      const ownPrices = new Set((ownJoined.match(PRICES) || []).map((v) => v.replace(/\s+/g, '')));
      if (ownPrices.size && extPrices.some((v) => !ownPrices.has(v))) {
        return { scope: 'external', kind: 'price', note: '공식 페이지 요금과 상충 · 공식 우선' };
      }
    }
    if (topic.kind.includes('policy')) {
      const ownDeny = /불가|금지|제한/.test(ownJoined);
      const extDeny = /불가|금지|제한/.test(text);
      const ownAllow = /가능|허용|무료/.test(ownJoined) && !ownDeny;
      const extAllow = /가능|허용|무료/.test(text) && !extDeny;
      if ((ownDeny && extAllow) || (ownAllow && extDeny)) {
        return { scope: 'external', kind: 'policy', note: '공식 페이지 규정과 상충 · 공식 우선' };
      }
      if (/무료/.test(ownJoined) && /유료/.test(text)) {
        return { scope: 'external', kind: 'policy', note: '공식 페이지 규정과 상충 · 공식 우선' };
      }
      if (/유료/.test(ownJoined) && /무료/.test(text)) {
        return { scope: 'external', kind: 'policy', note: '공식 페이지 규정과 상충 · 공식 우선' };
      }
    }
  }
  return null;
}

const SHORT_PATH = (url, title = '', mainUrl = '') => {
  if (title) return title;
  if (url && url === mainUrl) return '메인 페이지';
  try {
    const p = new URL(url).pathname;
    return p && p !== '/' ? p : hostOf(url) || '공식 페이지';
  } catch {
    return url || '공식 페이지';
  }
};

const CONFLICT_META_NOTE = /(?:페이지|안내)마다|서로\s*다릅니다|다릅니다|상이합니다|충돌/;
const WALK = /(?:도보|걸어서)\s*(?:약\s*)?(\d{1,2})\s*분(?!\s*[~–-]\s*\d)/g;
// '서울역행' names a direction, not the station the walk starts from.
const STATION = /[가-힣A-Za-z0-9]{2,10}역(?!행|방면|방향)/g;
const SCALE_MAN = /(\d{1,2})\s*만\s*(?:(\d{1,2})\s*천)?\s*여?\s*세대/g;
const SCALE_NUM = /(\d{1,2},\d{3}|\d{4,5})\s*세대/g;

// A route such as '공항철도 → 홍대입구역 → 역삼역 8번 출구 → 도보 10분' names several stations.
// The walk belongs to the last one before it.
function walksIn(text) {
  const out = [];
  for (const m of text.matchAll(WALK)) {
    const before = text.slice(Math.max(0, m.index - 46), m.index).split(/[.\n,;]/).pop();
    const station = (before.match(STATION) || []).pop();
    const mins = Number(m[1]);
    if (station && mins && mins <= 90) out.push({ station, mins });
  }
  return out;
}

// Detect numeric and policy conflicts across official same-site pages (e.g., walking minutes
// between /location and /faq, check-in/out times across subpages, or household scale figures).
export function detectInternalConflicts(mainItems = [], siteItems = [], mainUrl = '') {
  const records = [];
  for (const item of mainItems) {
    const text = item.qa ? `${item.qa.q} ${item.qa.a}` : (item.label ? item.label + ' · ' : '') + item.text;
    records.push({ text, url: mainUrl, title: '메인 페이지', isQa: Boolean(item.qa) });
  }
  for (const item of siteItems) {
    if (!item.source?.same) continue;
    const text = item.qa ? `${item.qa.q} ${item.qa.a}` : (item.label ? item.label + ' · ' : '') + item.text;
    records.push({
      text,
      url: item.source.url || mainUrl,
      title: item.source.title || '',
      isQa: Boolean(item.qa),
    });
  }

  const out = [];

  // 1. Transit station walking minutes (e.g., 역삼역 도보 10분 vs 5분)
  // One page may give several times for one station, by exit or by route. Pages disagree only
  // when two of them have no time in common.
  const transitMap = new Map();
  for (const rec of records) {
    if (rec.isQa && CONFLICT_META_NOTE.test(rec.text)) continue;
    for (const { station, mins } of walksIn(rec.text)) {
      const pages = transitMap.get(station) || new Map();
      const times = pages.get(rec.url) || new Map();
      if (!times.has(mins)) {
        times.set(mins, {
          value: `${mins}분`,
          num: mins,
          label: SHORT_PATH(rec.url, rec.title, mainUrl),
          url: rec.url,
          text: rec.text,
        });
      }
      pages.set(rec.url, times);
      transitMap.set(station, pages);
    }
  }
  for (const [station, pages] of transitMap) {
    const lists = [...pages.values()];
    const apart = lists.filter((x) => lists.some((y) => y !== x && ![...x.keys()].some((mins) => y.has(mins))));
    const vals = [...new Map(apart.flatMap((times) => [...times]).reverse()).values()].sort((a, b) => b.num - a.num);
    if (vals.length >= 2) {
      out.push({
        scope: 'internal',
        kind: 'transit',
        subject: `${station} 도보 시간`,
        note: '같은 사이트 페이지 간 수치 충돌',
        summary: `${station} 도보 시간: ${vals.map((v) => `${v.label} (${v.value})`).join(' vs ')}`,
        values: vals.map(({ value, label, url, text }) => ({ value, label, url, text })),
      });
    }
  }

  // 2. Check-in / Check-out standard hours across different official URLs
  for (const [key, label, re] of [
    ['checkin', '체크인 시각', /(?:체크인|입실)\s*[:·]?\s*(?:오전\s*|오후\s*)?(\d{1,2}:\d{2}|\d{1,2}\s*시(?:\s*\d{1,2}분)?)/],
    ['checkout', '체크아웃 시각', /(?:체크아웃|퇴실)\s*[:·]?\s*(?:오전\s*|오후\s*)?(\d{1,2}:\d{2}|\d{1,2}\s*시(?:\s*\d{1,2}분)?)/],
  ]) {
    const seen = new Map();
    for (const rec of records) {
      if (rec.isQa && CONFLICT_META_NOTE.test(rec.text)) continue;
      if (/연장|레이트|얼리|추가\s*요금|패키지|프로모션/.test(rec.text)) continue;
      const norm = to24h(rec.text);
      const m = norm.match(re);
      if (!m) continue;
      const clock = (to24h(m[1]).match(CLOCKS) || [])[0];
      if (!clock) continue;
      if (!seen.has(clock)) {
        seen.set(clock, { value: clock, label: SHORT_PATH(rec.url, rec.title, mainUrl), url: rec.url, text: rec.text });
      }
    }
    const vals = [...seen.values()];
    const distinctUrls = new Set(vals.map((v) => v.url));
    if (vals.length >= 2 && distinctUrls.size >= 2) {
      out.push({
        scope: 'internal',
        kind: 'hours',
        subject: label,
        note: '같은 사이트 페이지 간 운영 시각 충돌',
        summary: `${label}: ${vals.map((v) => `${v.label} (${v.value})`).join(' vs ')}`,
        values: vals,
      });
    }
  }

  // 3. Household / district scale counts (e.g., 도마·변동지구 약 2만 2천 세대 vs 약 2만 8천 세대)
  const scaleBuckets = new Map();
  const addScale = (bucketName, num, display, rec) => {
    const map = scaleBuckets.get(bucketName) || new Map();
    if (!map.has(num)) {
      map.set(num, { value: display, num, label: SHORT_PATH(rec.url, rec.title, mainUrl), url: rec.url, text: rec.text });
    }
    scaleBuckets.set(bucketName, map);
  };
  const classifyScale = (before) => {
    if (/존치|포함\s*약?$/.test(before)) return null;
    if (/일반\s*분양/.test(before)) return '일반분양 세대수';
    if (/지구|구역|뉴타운|재정비|신도시/.test(before)) return '사업지구 계획 세대수';
    if (/(?:총|전체|단지)\s*세대|총\s*$/.test(before)) return '단지 총 세대수';
    return null;
  };
  for (const rec of records) {
    if (CONFLICT_META_NOTE.test(rec.text)) continue;
    SCALE_MAN.lastIndex = 0;
    for (const m of rec.text.matchAll(SCALE_MAN)) {
      const before = rec.text.slice(Math.max(0, m.index - 32), m.index);
      const bucket = classifyScale(before);
      if (!bucket) continue;
      const num = Number(m[1]) * 10000 + Number(m[2] || 0) * 1000;
      addScale(bucket, num, num.toLocaleString('ko-KR') + '세대', rec);
    }
    SCALE_NUM.lastIndex = 0;
    for (const m of rec.text.matchAll(SCALE_NUM)) {
      const before = rec.text.slice(Math.max(0, m.index - 28), m.index);
      const bucket = classifyScale(before);
      if (!bucket) continue;
      const num = Number(m[1].replace(/,/g, ''));
      if (num < 100) continue;
      addScale(bucket, num, num.toLocaleString('ko-KR') + '세대', rec);
    }
  }
  for (const [bucket, map] of scaleBuckets) {
    const vals = [...map.values()].sort((a, b) => a.num - b.num);
    if (vals.length >= 2) {
      const spread = (vals.at(-1).num - vals[0].num) / Math.max(1, vals[0].num);
      if (spread >= 0.05) {
        out.push({
          scope: 'internal',
          kind: 'scale',
          subject: bucket,
          note: '같은 사이트 내 규모 수치 불일치',
          summary: `${bucket}: ${vals.map((v) => `${v.value} (${v.label})`).join(' vs ')}`,
          values: vals.map(({ value, label, url, text }) => ({ value, label, url, text })),
        });
      }
    }
  }

  // 4. Policy contradiction across different official URLs (parking free vs paid, pet allow vs deny)
  for (const [subject, topicRe, skipRe, posRe, negRe, posLabel, negLabel] of [
    [
      '주차 요금 정책',
      /주차(?:장|요금|비)?/,
      /발렛|외부|초과|시간당|추가|방문객|식당|레스토랑|델리/,
      /무료/,
      /유료/,
      '무료',
      '유료',
    ],
    [
      '반려동물 정책',
      /반려동물|반려견|애완/,
      /안내견|보조견|전용\s*객실|가능한\s*객실/,
      /가능|허용/,
      /불가|금지/,
      '동반 가능',
      '동반 불가',
    ],
  ]) {
    let pos = null;
    let neg = null;
    for (const rec of records) {
      if (rec.isQa && CONFLICT_META_NOTE.test(rec.text)) continue;
      if (!topicRe.test(rec.text) || skipRe.test(rec.text)) continue;
      const hasPos = posRe.test(rec.text);
      const hasNeg = negRe.test(rec.text);
      if (hasPos && !hasNeg && !pos)
        pos = { value: posLabel, label: SHORT_PATH(rec.url, rec.title, mainUrl), url: rec.url, text: rec.text };
      if (hasNeg && !hasPos && !neg)
        neg = { value: negLabel, label: SHORT_PATH(rec.url, rec.title, mainUrl), url: rec.url, text: rec.text };
    }
    if (pos && neg && pos.url !== neg.url) {
      out.push({
        scope: 'internal',
        kind: 'policy',
        subject,
        note: '같은 사이트 페이지 간 규정 충돌',
        summary: `${subject}: ${pos.label} (${pos.value}) vs ${neg.label} (${neg.value})`,
        values: [pos, neg],
      });
    }
  }

  return out;
}

export const hostOf = (url) => (URL.canParse(url) ? new URL(url).hostname.replace(/^www\./, '') : '');
export const sameSite = (a, b) => !!hostOf(a) && hostOf(a) === hostOf(b);
// Short names for where a line came from: a path on the same site, a host elsewhere.
export const cite = ({ url, also = [], same }) =>
  [...new Set([url, ...also].map((u) => (same && sameSite(u, url) ? new URL(u).pathname : hostOf(u))))].join(', ');
export const originOf = (source) => (source.same ? '같은 사이트' : '외부 출처');
const digits = (s) => s.replace(/\D/g, '');
const phonesIn = (text) => (text.match(PHONES) || []).map(digits);

// An outside page is used only when it names the same business or prints the same number.
export function mentions(text, profile) {
  const body = squash(text);
  const names = [profile.name, ...(profile.aliases || [])].map(squash).filter((n) => n.length > 1);
  if (names.some((n) => body.includes(n) || (n.length > 4 && body.includes(n.replace(/(?:의원|병원)$/, '')))))
    return true;
  if (profile.directPhone && phonesIn(text).includes(digits(profile.directPhone))) return true;
  const parts = (profile.name.match(/[\p{L}\p{N}]{2,}/gu) || []).filter((w) => !GENERIC.test(w));
  return parts.length > 1 && parts.every((w) => body.includes(squash(w)));
}

// "수영장 | 바다호텔" → "수영장". Falls back to the path when the title names only the site.
export function pageName({ url, title = '' }, siteName) {
  const site = squash(siteName);
  const part = title
    .split(/\s*[|:·]\s*|\s+[-–—]\s+/)
    .find((s) => squash(s) && !site.includes(squash(s)) && !s.includes('/') && s !== hostOf(url));
  const own = part?.startsWith(siteName + ' ') ? part.slice(siteName.length + 1) : part;
  return clipName(own || (URL.canParse(url) ? (new URL(url).pathname.split('/').filter(Boolean).pop() || '').replace(/\.\w+$/, '') : ''));
}
const clipName = (s) => (s.length > 24 ? s.slice(0, 23) + '…' : s);

// The other pages that print the same line, so a shared notice still names every facility it covers.
const NAMES = 10;
export const pagesToo = ({ on = [] }) =>
  on.slice(0, NAMES).join(', ') + (on.length > NAMES ? ' 외 ' + (on.length - NAMES) + '곳' : '');
export const alsoOn = (item) => (item.on?.length ? ' (같은 안내: ' + pagesToo(item) + ')' : '');

// Cuts a long text at line and sentence ends instead of leaving it out.
function pieces(p) {
  if (p.qa || p.text.length <= PIECE) return [p];
  const out = [''];
  for (const part of p.text.split(/(?<=[.!]) (?=\S)|(?<= \/ )/)) {
    if (out.at(-1) && (out.at(-1) + part).length > PIECE) out.push('');
    out[out.length - 1] += (out.at(-1) && !/ $/.test(out.at(-1)) ? ' ' : '') + part;
  }
  return out.map((text) => ({ ...p, text: text.replace(/^[\s/]+|[\s/]+$/g, '') })).filter((x) => x.text);
}

// Collects facts from the pages of one site. A value is never dropped in silence: a line that an
// earlier page already printed adds this page's name to that line.
export function createSiteFacts(entries, ownText, siteName) {
  const ownLines = new Set(String(ownText || '').split('\n').map(squash).filter(Boolean));
  const owned = new Map(entries.map((e) => [squash(e.text), e]));
  const shown = new Map();
  const letters = (key) => key.replace(/\d/g, '').length;
  // Hours or prices alone say nothing about whose they are. Only a phrase counts as already said.
  const said = (key) =>
    (letters(key) >= 4 && ownLines.has(key)) || (letters(key) >= 12 && [...ownLines].some((line) => line.includes(key)));
  const note = (item, name, p) => {
    if (!name || p.footer || item.footer || item.source?.name === name || item.on?.includes(name)) return;
    item.on = [...(item.on || []), name];
  };
  return {
    add(passages, source) {
      const name = pageName(source, siteName);
      const from = name ? { ...source, name } : source;
      const out = [];
      let texts = 0;
      for (const whole of [...passages].sort((a, b) => (a.rank || 2) - (b.rank || 2))) {
        for (const p of pieces(whole)) {
          let { text } = p;
          const listed = p.rank === 3 && !ORDER.test(text);
          // A menu repeats what the first page lists. What is left of the list has to hold a value.
          if (listed) text = text.split(' / ').filter((part) => !ownLines.has(squash(part))).join(' / ');
          const key = squash(text);
          if (key.length < 4) continue;
          const holds = VALUE.test(text) && !FORM.test(text);
          if (listed && !holds) continue;
          // The same price under two names, such as the usual one and the year-end one, is two facts.
          const id = p.rank === 3 ? key : squash(p.label || '') + '·' + key;
          const before = shown.get(id) || (!p.term && owned.get(key));
          if (before) {
            note(before, name, p);
            continue;
          }
          if (p.rank === 3 && said(key)) continue;
          const plain = p.rank === 3 && !holds;
          if (out.length >= SITE_FACTS || (plain && texts >= SITE_TEXTS)) continue;
          if (plain) texts++;
          const item = {
            text,
            label: p.label || '',
            type: p.type || typeOf(text)?.key || null,
            qa: p.qa || null,
            note: '',
            conflict: null,
            source: p.also ? { ...from, also: p.also } : from,
            ...(p.ids && { rowIds: p.ids }),
            ...(p.head && { head: p.head }),
            ...(p.on && { on: [...p.on] }),
            ...(p.term && { term: true }),
            ...(p.footer && { footer: true }),
          };
          shown.set(id, item);
          out.push(item);
        }
      }
      return out;
    },
  };
}

// Choose what to add from an outside page: nothing the page already says, facts before descriptions.
export function pickFacts(passages, ownText, profile, source) {
  const own = squash(ownText);
  const ownLines = String(ownText || '').split('\n').filter(Boolean);
  const ownPhones = new Set(phonesIn(ownText));
  const seen = new Set();
  return passages
    .filter((p) => {
      const key = squash(p.text);
      if (key.length < 4 || p.text.length > 420 || own.includes(key) || seen.has(key)) return false;
      if (p.rank === 3 && !SENTENCE.test(p.text)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => (a.rank || 2) - (b.rank || 2))
    .slice(0, PER_SOURCE)
    .map((p) => {
      const conflict = detectConflict(p.text, ownLines, ownPhones, profile);
      return {
        text: p.text,
        label: p.label || '',
        type: p.type || typeOf(p.text)?.key || null,
        qa: p.qa || null,
        note: conflict?.note || '',
        conflict: conflict || null,
        source: p.also ? { ...source, also: p.also } : source,
      };
    });
}
