// Document B as a web page: plain HTML whose text is all there without running any script.
import { hostOf, sameSite } from './external.js?v=lens6';

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const link = (url, name = '') =>
  /^https?:\/\//i.test(url) ? `<a href="${esc(url)}" rel="noopener noreferrer">${esc(name || hostOf(url) || url)}</a>` : esc(url);

function split(item) {
  if (item.label) return [item.label, item.text];
  const at = item.text.indexOf(' · ');
  return at > 0 && at <= 32 ? [item.text.slice(0, at), item.text.slice(at + 3)] : ['', item.text];
}
function facts(items) {
  const body = items
    .map((item) => {
      const [name, value] = split(item);
      return name ? `<div><dt>${esc(name)}</dt><dd>${esc(value)}</dd></div>` : `<div><dd>${esc(value)}</dd></div>`;
    })
    .join('\n');
  return body ? `<dl>\n${body}\n</dl>` : '';
}
const pageLink = ({ url, title }) => link(url, title);
// An answer taken from other pages names every page it relies on.
const answers = (items) =>
  items
    .map(({ qa, source }) => {
      const from = source ? [source.url, ...(source.also || [])].map((u) => link(u, source.same && sameSite(u, source.url) ? new URL(u).pathname : '')) : [];
      return `<h3>${esc(qa.q)}</h3>\n<p>${esc(qa.a)}</p>${from.length ? '\n<p class="src">출처 ' + from.join(', ') + '</p>' : ''}`;
    })
    .join('\n');

// Facts from other pages, grouped by the page each one came from.
function bySource(items, name) {
  const groups = new Map();
  const dates = new Set(items.map((e) => e.source.checkedAt));
  const checked = (date) => `<p class="src">확인일 ${esc(date)}</p>`;
  for (const e of items) groups.set(e.source.url, [...(groups.get(e.source.url) || []), e]);
  const body = [...groups.values()]
    .map(
      (list) =>
        `<h3>${name(list[0].source)}</h3>\n${facts(
          list.filter((e) => !e.qa).map((e) => ({ label: e.label, text: e.text + (e.note ? ' (' + e.note + ')' : '') })),
        )}\n${answers(list.filter((e) => e.qa))}${dates.size > 1 ? '\n' + checked(list[0].source.checkedAt) : ''}`,
    )
    .join('\n');
  return (dates.size === 1 ? checked([...dates][0]) + '\n' : '') + body;
}

export function buildPage(docB) {
  const { profile, entries = [], external = [], url, checkedAt } = docB;
  const site = external.filter((e) => e.source.same);
  const outside = external.filter((e) => !e.source.same);
  const plain = (rank) => entries.filter((e) => e.rank === rank && !e.qa);
  const section = (title, body) => (body ? `<section>\n<h2>${title}</h2>\n${body}\n</section>` : '');
  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(profile.name)}</title>
<meta name="description" content="${esc(profile.description || profile.name)}">
<script type="application/ld+json">${JSON.stringify(profile.jsonLd).replaceAll('<', '\\u003c')}</script>
<style>
body{max-width:760px;margin:0 auto;padding:32px 20px;font:16px/1.7 system-ui,"Malgun Gothic",sans-serif;color:#17171c;word-break:keep-all;overflow-wrap:anywhere}
h1{font-size:28px;line-height:1.3;margin:0}h2{font-size:20px;margin:36px 0 10px;padding-top:18px;border-top:1px solid #ddd}h3{font-size:16px;margin:20px 0 4px}
p{margin:0 0 8px}dl{margin:0}dl div{display:grid;grid-template-columns:minmax(90px,150px) 1fr;gap:14px;padding:7px 0}dt{font-weight:600}dd{margin:0;grid-column:2}dd:only-child{grid-column:1/-1}.src{color:#5c5c66;font-size:14px}
</style>
</head>
<body>
<h1>${esc(profile.name)}</h1>
<p class="src">${esc([profile.categoryKo, ...(profile.aliases || [])].join(' · '))}</p>
<main>
${[
  section('핵심 정보', facts(plain(1))),
  section('이용 조건', facts(plain(2))),
  section('자주 묻는 질문', answers([...entries, ...site].filter((e) => e.qa))),
  section('같은 사이트의 다른 페이지 정보', bySource(site.filter((e) => !e.qa), pageLink)),
  section('본문 안내', facts(plain(3))),
  section('외부 출처 정보', outside.length && '<p class="src">기존 사이트가 아닌 다른 공개 페이지에서 가져온 내용입니다. 내용이 다르면 위의 정보를 우선합니다.</p>\n' + bySource(outside, (s) => '출처 ' + (s.title ? pageLink(s) + ' · ' : '') + link(s.url))),
]
  .filter(Boolean)
  .join('\n')}
</main>
<footer><p class="src">원문 ${link(url)}${checkedAt ? ' · 확인일 ' + esc(checkedAt) : ''}</p></footer>
</body>
</html>
`;
}
