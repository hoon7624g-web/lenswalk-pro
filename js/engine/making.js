// How document B was made, told with the numbers and lines of this very page. Every figure is counted
// from the documents themselves, and a step with nothing to show leaves its example out.
import { pageName, sameSite } from './external.js?v=lens6';

const CLIP = 90;
const clip = (s) => (s.length > CLIP ? s.slice(0, CLIP - 1) + '…' : s);
export const lineOf = (item) => (item.label && !item.text.startsWith(item.label) ? item.label + ' · ' : '') + item.text;
const visible = (rows) => rows.filter((r) => r.zone !== 'ldjson');
export const visibleLines = (rows) => visible(rows).length;

const WEIGHT = { hours: 4, price: 3, cancel: 3, closed: 2, parking: 2, place: 1, phone: 1 };
const CONDITION = /\([^)]{2,}\)|마감|제외|별도|한정|불포함/;
const OBVIOUS = /로그인|회원가입|바로가기|닫기|^top$|사이트맵|이용약관|개인정보|전체메뉴|^(?:kr|en|cn|jp|english)$/i;

// The line that shows best what was joined: a value, its name and its condition, short enough to read.
function best(items) {
  const score = ({ item, raw }) => {
    const line = lineOf(item);
    if (item.qa || line.length > 110 || !/ · /.test(line) || !WEIGHT[item.type]) return 0;
    const same = raw.some((r) => r.includes(item.text));
    return WEIGHT[item.type] + (CONDITION.test(line) ? 3 : 0) + (raw.length > 1 ? 3 : 0) + (raw.length && !same ? 2 : 0);
  };
  return items.map((x) => ({ ...x, score: score(x) })).sort((a, b) => b.score - a.score).find((x) => x.score > 0);
}

export function explainWiki(docA, docB) {
  const count = (docB?.entries?.length || 0) + (docB?.external?.length || 0);
  if (!count || docB.supplied) return null;
  const rows = visible(docB.sourceRows);
  const used = new Set(docB.lineage.flatMap((ids) => ids || []));
  const gone = rows.filter((r) => !used.has(r.id));
  const menu = gone.filter((r) => r.nav || r.footer);

  const pages = docA.external || [];
  const nameOf = (page) => page.menu || pageName(page, docB.profile.name) || page.title || page.url;
  const site = pages.filter((p) => sameSite(p.url, docA.url));
  const outside = pages.filter((p) => !sameSite(p.url, docA.url));
  // Prepared pages and web search bring facts, not whole pages, so their lines were never counted.
  const whole = pages.every((p) => p.lines);

  const words = [...new Set(menu.map((r) => r.text))].filter((t) => /^[^\d[]{2,12}$/.test(t));
  const named = (item) => Boolean(item.qa || item.label || item.text.includes(' · '));
  const all = [...docB.entries, ...docB.external];

  const rawOf = (item) => {
    const lines = item.source ? pages.find((p) => p.lines && p.url === item.source.url)?.text.split('\n') : docB.sourceRows.map((r) => r.text);
    const ids = item.source ? item.rowIds : item.ids;
    return lines && ids ? [...ids].sort((a, b) => a - b).map((id) => lines[id - 1]).filter(Boolean) : [];
  };
  const joined = best(all.map((item) => ({ item, raw: rawOf(item) })));
  // One name and one value read best, so a line that strings several together comes last.
  const plain = (e) => WEIGHT[e.type] + (CONDITION.test(lineOf(e)) ? 2 : 0) - lineOf(e).length / 25 - 2 * Math.abs(lineOf(e).split(' · ').length - 2);
  const cited = docB.external
    .filter((e) => e !== joined?.item && !e.qa && WEIGHT[e.type] && lineOf(e).length <= CLIP)
    .sort((a, b) => plain(b) - plain(a))[0];
  const citedPage = cited && pages.find((p) => p.url === cited.source.url);

  return {
    count,
    // Known only when every page was read line by line.
    read: whole ? rows.length + pages.reduce((n, p) => n + p.lines, 0) : null,
    whole,
    places: 1 + pages.length,
    site: 1 + site.length,
    outside: outside.length,
    pages: pages.map((p) => ({ name: nameOf(p), url: p.url })),
    removed: { all: gone.length, menu: menu.length, rest: gone.length - menu.length },
    words: words.sort((a, b) => OBVIOUS.test(b) - OBVIOUS.test(a)).slice(0, 7),
    named: all.filter(named).length,
    joined: joined && { raw: joined.raw.slice(0, 3).map(clip), line: lineOf(joined.item) },
    from: {
      own: docB.entries.length,
      site: docB.external.filter((e) => e.source.same).length,
      outside: docB.external.filter((e) => !e.source.same).length,
    },
    cited: cited && { line: lineOf(cited), name: citedPage ? nameOf(citedPage) : cited.source.url, url: cited.source.url },
    clashes: docB.internalConflicts?.length || 0,
    checkedAt: [docB.checkedAt, ...pages.map((p) => p.checkedAt)].filter(Boolean).sort().pop() || '',
  };
}
