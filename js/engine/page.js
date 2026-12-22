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
      const badge = item.conflict ? ' <span class="conflict">상충 · 공식 우선</span>' : '';
      return name
        ? `<div><dt>${esc(name)}</dt><dd>${esc(value)}${badge}</dd></div>`
        : `<div><dd>${esc(value)}${badge}</dd></div>`;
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
  const dates = new Set(items.map((e) => e.source.checkedAt).filter(Boolean));
  const checked = (date) => `<p class="src">확인일 <time datetime="${esc(date)}">${esc(date)}</time></p>`;
  for (const e of items) groups.set(e.source.url, [...(groups.get(e.source.url) || []), e]);
  const body = [...groups.values()]
    .map(
      (list) =>
        `<h3>${name(list[0].source)}</h3>\n${facts(
          list
            .filter((e) => !e.qa)
            .map((e) => ({
              label: e.label,
              text: e.text + (e.note ? ' (' + e.note + ')' : ''),
              conflict: e.conflict || null,
            })),
        )}\n${answers(list.filter((e) => e.qa))}${dates.size > 1 && list[0].source.checkedAt ? '\n' + checked(list[0].source.checkedAt) : ''}`,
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
  const canonical = /^https?:\/\//i.test(url || '') ? `\n<link rel="canonical" href="${esc(url)}">\n<meta property="og:url" content="${esc(url)}">` : '';
  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="index,follow">
<title>${esc(profile.name)}</title>
<meta name="description" content="${esc(profile.description || profile.name)}">
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(profile.name)}">
<meta property="og:description" content="${esc(profile.description || profile.name)}">${canonical}
<script type="application/ld+json">${JSON.stringify(profile.jsonLd).replaceAll('<', '\\u003c')}</script>
<style>
body{max-width:760px;margin:0 auto;padding:32px 20px;font:16px/1.7 system-ui,"Malgun Gothic",sans-serif;color:#17171c;word-break:keep-all;overflow-wrap:anywhere}
h1{font-size:28px;line-height:1.3;margin:0}h2{font-size:20px;margin:36px 0 10px;padding-top:18px;border-top:1px solid #ddd}h3{font-size:16px;margin:20px 0 4px}
p{margin:0 0 8px}dl{margin:0}dl div{display:grid;grid-template-columns:minmax(90px,150px) 1fr;gap:14px;padding:7px 0}dt{font-weight:600}dd{margin:0;grid-column:2}dd:only-child{grid-column:1/-1}.src{color:#5c5c66;font-size:14px}.conflict{display:inline-block;margin-left:6px;padding:1px 6px;border-radius:4px;background:#fef2f2;color:#b91c1c;font-size:12px;font-weight:600}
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
<footer><p class="src">원문 ${link(url)}${checkedAt ? ' · 확인일 <time datetime="' + esc(checkedAt) + '">' + esc(checkedAt) + '</time>' : ''}</p></footer>
</body>
</html>
`;
}

// Machine-readable structured JSON dataset for AI crawlers and knowledge bases.
export function buildDataset(docB) {
  const { profile, entries = [], external = [], conflicts = [], url, checkedAt } = docB;
  const site = external.filter((e) => e.source.same);
  const outside = external.filter((e) => !e.source.same);
  const mapFact = (e, origin) => ({
    label: e.label || null,
    type: e.type || null,
    text: e.text,
    origin,
    status: e.conflict ? 'conflict' : 'verified',
    policy: e.conflict ? 'official_priority' : 'primary',
    conflictReason: e.conflict?.note || null,
    sourceUrl: e.source?.url || url,
    sourceTitle: e.source?.title || profile.name,
    checkedAt: e.source?.checkedAt || checkedAt || null,
  });
  const mapQa = (e, origin) => ({
    question: e.qa.q,
    answer: e.qa.a,
    origin,
    status: e.conflict ? 'conflict' : 'verified',
    sourceUrl: e.source?.url || url,
    checkedAt: e.source?.checkedAt || checkedAt || null,
  });
  return {
    schema: 'webforai-dataset/v1',
    generatedAt: new Date().toISOString(),
    sourceUrl: url,
    checkedAt: checkedAt || null,
    entity: {
      name: profile.name,
      aliases: profile.aliases || [],
      categoryKo: profile.categoryKo,
      schemaType: profile.schemaType,
      description: profile.description || '',
      location: profile.location,
      directPhone: profile.directPhone,
      conflictingFooterPhone: profile.conflictingFooterPhone,
    },
    counts: {
      pageFacts: entries.filter((e) => !e.qa).length,
      sameSiteFacts: site.filter((e) => !e.qa).length,
      externalFacts: outside.filter((e) => !e.qa).length,
      qa: [...entries, ...external].filter((e) => e.qa).length,
      conflicts: conflicts.length,
    },
    facts: entries.filter((e) => !e.qa).map((e) => mapFact(e, 'official_page')),
    sameSiteFacts: site.filter((e) => !e.qa).map((e) => mapFact(e, 'same_site')),
    externalFacts: outside.filter((e) => !e.qa).map((e) => mapFact(e, 'external')),
    qa: [
      ...entries.filter((e) => e.qa).map((e) => mapQa(e, 'official_page')),
      ...site.filter((e) => e.qa).map((e) => mapQa(e, 'same_site')),
      ...outside.filter((e) => e.qa).map((e) => mapQa(e, 'external')),
    ],
    conflicts: conflicts.map((c) => ({
      kind: c.conflict.kind,
      reason: c.conflict.note,
      externalText: c.text,
      sourceUrl: c.source?.url || null,
      checkedAt: c.source?.checkedAt || null,
      resolution: 'official_priority',
    })),
    jsonLd: profile.jsonLd,
  };
}
