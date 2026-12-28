// Reads outside pages and turns them into passages for document B. One that cannot be used is
// reported with a reason, and the rest go on.
import { fetchLiveDocument, normalizePublicUrl } from './fetcher.js?v=lens6';
import { parseDocument } from './parser.js?v=lens6';
import { optimizeForWebforAI } from './optimizer.js?v=lens6';
import { hostOf, mentions, sameSite } from './external.js?v=lens6';
import { visibleLines } from './making.js?v=lens6';

export const MAX_SOURCES = 3;
export const MAX_SUBPAGES = 3;
const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' });

const SKIP_SUBPAGE_EXT = /\.(?:pdf|zip|docx?|xlsx?|pptx?|hwp|jpg|jpeg|png|gif|webp|svg|ico|mp4|webm|mp3|css|js|xml|json)$/i;
const SKIP_SUBPAGE_PATH = /(?:login|logout|signin|signup|register|join|member|mypage|cart|checkout|privacy|terms|policy|search|download|admin|board\/write|rss|feed|sitemap)/i;
const SKIP_SUBPAGE_TEXT = /^(?:로그인|회원가입|마이페이지|개인정보|이용약관|이메일무단|사이트맵|장바구니|검색|닫기|이전|다음|top|english|japanese|chinese|日本語|中文)$/i;
const TIER1_SUBPAGE = /이용\s*안내|운영\s*시간|영업\s*시간|진료\s*시간|관람\s*시간|오시는\s*길|위치|교통|주차|요금|가격|비용|입장료|faq|자주\s*묻는|예약|취소|환불|문의|hours|location|direction|parking|price|rate|guide|access|contact|info/i;
const TIER2_SUBPAGE = /객실|다이닝|레스토랑|식당|부대\s*시설|시설|진료\s*안내|진료\s*과목|메뉴|패키지|소개|rooms?|dining|restaurant|facilit|amenit|menu|service|about/i;

// One address can be one business on a site that many share, such as /branch-name on a chain's site.
// Its own pages sit under that address, and the pages outside describe the other businesses.
const COMMON_SECTION = /^(?:[a-z]{2}(?:[-_][a-z]{2})?|kor|eng|main|home|index|web|www|site|new|pages?|contents?|html?|shop|store|mall|portal|public|app)$/i;
function ownSection(base, links) {
  const path = base.pathname.replace(/\/+$/, '').toLowerCase();
  const last = path.split('/').pop();
  if (!last || last.includes('.') || COMMON_SECTION.test(last) || TIER1_SUBPAGE.test(last) || TIER2_SUBPAGE.test(last)) return '';
  return [...links].filter((link) => link.startsWith(path + '/')).length >= 2 ? path + '/' : '';
}

// Discover high-value operational subpages on the same site (e.g., /hours, /location, /faq, /rooms).
export function discoverSubpages(html, baseUrl, limit = MAX_SUBPAGES) {
  if (!html || !URL.canParse(baseUrl)) return [];
  const base = new URL(baseUrl);
  const baseKey = base.origin + base.pathname.replace(/\/+$/, '') + base.search;
  const cleaned = String(html)
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ');
  const candidates = new Map();
  const links = new Set();
  for (const m of cleaned.matchAll(/<a\b[^>]*\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))[^>]*>([\s\S]*?)<\/a>/gi)) {
    const rawHref = (m[1] ?? m[2] ?? m[3] ?? '').trim();
    if (!rawHref || /^(?:#|javascript:|mailto:|tel:|data:)/i.test(rawHref)) continue;
    let resolved;
    try {
      resolved = new URL(rawHref, baseUrl);
    } catch {
      continue;
    }
    resolved.hash = '';
    if (!sameSite(resolved.href, baseUrl)) continue;
    links.add((resolved.pathname + resolved.search).toLowerCase());
    let normUrl;
    try {
      normUrl = normalizePublicUrl(resolved.href);
    } catch {
      continue;
    }
    const key = resolved.origin + resolved.pathname.replace(/\/+$/, '') + resolved.search;
    if (key === baseKey || SKIP_SUBPAGE_EXT.test(resolved.pathname) || SKIP_SUBPAGE_PATH.test(resolved.pathname + resolved.search)) {
      continue;
    }
    const label = m[4].replace(/<[^>]+>|&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
    if (label && SKIP_SUBPAGE_TEXT.test(label)) continue;
    let pathAndQuery = resolved.pathname + ' ' + resolved.search;
    try {
      pathAndQuery = decodeURIComponent(pathAndQuery);
    } catch {
      /* Legacy non-UTF-8 percent encoding stays as raw ASCII path */
    }
    let score = 0;
    if (TIER1_SUBPAGE.test(label)) score += 12;
    else if (TIER2_SUBPAGE.test(label)) score += 8;
    if (TIER1_SUBPAGE.test(pathAndQuery)) score += 10;
    else if (TIER2_SUBPAGE.test(pathAndQuery)) score += 6;
    if (!score) continue;
    const depth = resolved.pathname.split('/').filter(Boolean).length;
    if (depth <= 2) score += 3;
    if (resolved.search && /(?:page|idx|seq|bno|article|no)=\d+/i.test(resolved.search)) score -= 6;
    if (score < 8) continue;
    const prev = candidates.get(key);
    if (!prev || score > prev.score) {
      candidates.set(key, { url: normUrl, title: label || resolved.pathname, score });
    }
  }
  const section = ownSection(base, links);
  return [...candidates.values()]
    .filter((c) => new URL(c.url).pathname.toLowerCase().startsWith(section))
    .sort((a, b) => b.score - a.score || a.url.length - b.url.length)
    .slice(0, limit);
}

export function sourceList(text, own = '') {
  const lines = [...new Set(text.split(/[\s,]+/).filter(Boolean))].map(normalizePublicUrl);
  const urls = [...new Set(lines)].filter((url) => url !== own);
  if (urls.length > MAX_SOURCES) throw new Error('외부 페이지는 ' + MAX_SOURCES + '개까지 넣을 수 있습니다.');
  return urls;
}

export async function readSources(urls, profile, signal, progress, label = '외부 페이지') {
  let done = 0;
  const tell = () => progress?.(label + '를 읽고 있습니다 (' + Math.min(done + 1, urls.length) + '/' + urls.length + ')…');
  if (urls.length) tell();
  // At most three addresses, read at the same time and kept in the order they were given.
  const read = async (url) => {
    try {
      const doc = await fetchLiveDocument(url, signal);
      const parsed = parseDocument(doc);
      const text = parsed.rows.map((r) => r.text).join('\n');
      const isOwnSite = Boolean(profile.url && sameSite(url, profile.url));
      if (!isOwnSite && !mentions(text, profile)) {
        return { skip: { url, reason: '‘' + profile.name + '’에 대한 내용을 찾지 못했습니다.' } };
      }
      const passages = optimizeForWebforAI(doc, parsed).docB.entries;
      const lines = visibleLines(parsed.rows);
      return { page: { url, title: parsed.telemetry.title || hostOf(url), checkedAt: today(), text, lines, passages } };
    } catch (e) {
      signal.throwIfAborted();
      return { skip: { url, reason: '페이지를 읽지 못했습니다.' } };
    } finally {
      done++;
      if (done < urls.length && !signal.aborted) tell();
    }
  };
  signal.throwIfAborted();
  const found = await Promise.all(urls.map(read));
  return { pages: found.flatMap((x) => x.page || []), skipped: found.flatMap((x) => x.skip || []) };
}

// Facts from web research, grouped by the page each one cites.
export function pagesFromFindings(facts) {
  const pages = new Map();
  for (const { text, url, title } of facts) {
    if (!pages.has(url)) pages.set(url, { url, title, checkedAt: today(), text: title, passages: [] });
    const page = pages.get(url);
    page.text += '\n' + text;
    page.passages.push({ text, label: '', rank: 2, type: null });
  }
  return [...pages.values()];
}
