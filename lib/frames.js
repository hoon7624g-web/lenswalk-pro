// A frameset page holds almost no text of its own. Its content lives in the framed pages.
const withoutComments = (html) => html.replace(/<!--[\s\S]*?-->/g, '');
const attribute = (tag, name) => {
  const m = new RegExp('\\b' + name + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\'|([^\\s>]+))', 'i').exec(tag);
  return (m?.[1] ?? m?.[2] ?? m?.[3] ?? '').trim();
};
const siteOf = (host) => host.toLowerCase().replace(/^www\./, '');

export const isFrameset = (html) => /<frameset[\s>]/i.test(withoutComments(html));

// Only pages of the same site are read, three at most.
export function frameSources(html, base) {
  const page = new URL(base);
  const found = new Set();
  for (const [tag] of withoutComments(html).matchAll(/<frame\b[^>]*>/gi)) {
    const src = attribute(tag, 'src').replaceAll('&amp;', '&');
    if (!src || !URL.canParse(src, page)) continue;
    const url = new URL(src, page);
    url.hash = '';
    if (!/^https?:$/.test(url.protocol) || siteOf(url.hostname) !== siteOf(page.hostname)) continue;
    if (url.href !== page.href) found.add(url.href);
  }
  return [...found].slice(0, 3);
}

const inner = (html, tag) =>
  new RegExp('<' + tag + '\\b[^>]*>([\\s\\S]*?)(?:</' + tag + '\\s*>|$)', 'i').exec(html)?.[1] || '';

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
