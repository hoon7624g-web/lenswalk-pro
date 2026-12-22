// A frameset page holds almost no text of its own. Its content lives in the framed pages.
// The input is any public page up to 4 MB, so every scan here goes through it once.
function withoutComments(html) {
  let out = '';
  let at = 0;
  for (;;) {
    const open = html.indexOf('<!--', at);
    const close = open < 0 ? -1 : html.indexOf('-->', open + 4);
    if (close < 0) return out + html.slice(at);
    out += html.slice(at, open);
    at = close + 3;
  }
}
// The next opening tag with this name, or null. A tag that is never closed ends the search.
function openTag(html, name, from = 0) {
  const pattern = new RegExp('<' + name + '(?=[\\s/>])', 'gi');
  pattern.lastIndex = from;
  const start = pattern.exec(html)?.index ?? -1;
  const end = start < 0 ? -1 : html.indexOf('>', start) + 1;
  return end > 0 ? { text: html.slice(start, end), end } : null;
}
const attribute = (tag, name) => {
  const m = new RegExp('\\b' + name + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\'|([^\\s>]+))', 'i').exec(tag);
  return (m?.[1] ?? m?.[2] ?? m?.[3] ?? '').trim();
};
const siteOf = (host) => host.toLowerCase().replace(/^www\./, '');

export const isFrameset = (html) => !!openTag(withoutComments(html), 'frameset');

// Only pages of the same site are read, three at most.
export function frameSources(source, base) {
  const html = withoutComments(source);
  const page = new URL(base);
  const found = new Set();
  let tag = null;
  for (let i = 0; i < 50 && found.size < 3; i++) {
    tag = openTag(html, 'frame', tag?.end);
    if (!tag) break;
    const src = attribute(tag.text, 'src').replaceAll('&amp;', '&');
    if (!src || !URL.canParse(src, page)) continue;
    const url = new URL(src, page);
    url.hash = '';
    if (!/^https?:$/.test(url.protocol) || siteOf(url.hostname) !== siteOf(page.hostname)) continue;
    if (url.href !== page.href) found.add(url.href);
  }
  return [...found];
}

function inner(html, name) {
  const open = openTag(html, name);
  if (!open) return '';
  const rest = html.slice(open.end);
  const close = rest.search(new RegExp('</' + name + '(?=[\\s>])', 'i'));
  return close < 0 ? rest : rest.slice(0, close);
}

// Join the outer page's head, its text for browsers without frames, and each framed body.
export function mergeFrames(outer, pages) {
  const html = withoutComments(outer);
  const spare = inner(html, 'noframes');
  const bodies = pages.map((page) => inner(withoutComments(page), 'body') || withoutComments(page));
  return (
    '<!doctype html><html><head>' +
    inner(html, 'head') +
    '</head><body>' +
    [inner(spare, 'body') || spare, ...bodies].map((part) => '<div>' + part + '</div>').join('\n') +
    '</body></html>'
  );
}
