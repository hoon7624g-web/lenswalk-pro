// Adds facts from other pages to document B. Pages of the same site and outside pages have
// sections of their own, and every line keeps the address it came from.
import { typeOf } from './passages.js?v=lens6';

const squash = (s) => String(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
const PHONES = /(?:\+82[-.\s]?\d{1,2}|0\d{1,2}|1[568]\d\d)[-.\s]\d{3,4}(?:[-.\s]\d{4})?/g;
const GENERIC = /^(?:공식|홈페이지|안내|통합|호텔|리조트|병원|의원|치과|the|and|더)$/i;
const PER_SOURCE = 25;
// Menus and lists of links have no sentences. A description does.
const SENTENCE = /[가-힣](?:다|요)[.!]/;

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
      const other = !source.same && profile.directPhone && phonesIn(p.text).some((n) => !ownPhones.has(n));
      return {
        text: p.text,
        label: p.label || '',
        type: p.type || typeOf(p.text)?.key || null,
        qa: p.qa || null,
        note: other ? '기존 페이지에 없는 번호' : '',
        source: p.also ? { ...source, also: p.also } : source,
      };
    });
}
