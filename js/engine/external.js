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

function detectConflict(text, ownLines, ownPhones, profile, source) {
  if (source.same) return null;
  if (profile.directPhone && phonesIn(text).some((n) => !ownPhones.has(n))) {
    return { kind: 'phone', note: '기존 페이지에 없는 번호' };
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
        return { kind: 'hours', note: '공식 페이지 시간과 상충 · 공식 우선' };
      }
    }
    if (topic.kind.includes('price') && extPrices.length) {
      const ownPrices = new Set((ownJoined.match(PRICES) || []).map((v) => v.replace(/\s+/g, '')));
      if (ownPrices.size && extPrices.some((v) => !ownPrices.has(v))) {
        return { kind: 'price', note: '공식 페이지 요금과 상충 · 공식 우선' };
      }
    }
    if (topic.kind.includes('policy')) {
      const ownDeny = /불가|금지|제한/.test(ownJoined);
      const extDeny = /불가|금지|제한/.test(text);
      const ownAllow = /가능|허용|무료/.test(ownJoined) && !ownDeny;
      const extAllow = /가능|허용|무료/.test(text) && !extDeny;
      if ((ownDeny && extAllow) || (ownAllow && extDeny)) {
        return { kind: 'policy', note: '공식 페이지 규정과 상충 · 공식 우선' };
      }
      if (/무료/.test(ownJoined) && /유료/.test(text)) {
        return { kind: 'policy', note: '공식 페이지 규정과 상충 · 공식 우선' };
      }
      if (/유료/.test(ownJoined) && /무료/.test(text)) {
        return { kind: 'policy', note: '공식 페이지 규정과 상충 · 공식 우선' };
      }
    }
  }
  return null;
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

// Choose what to add: nothing the page already says, facts before descriptions.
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
      const conflict = detectConflict(p.text, ownLines, ownPhones, profile, source);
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
