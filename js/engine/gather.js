// Reads outside pages and turns them into passages for document B. One that cannot be used is
// reported with a reason, and the rest go on.
import { fetchLiveDocument, normalizePublicUrl } from './fetcher.js?v=lens6';
import { parseDocument } from './parser.js?v=lens6';
import { optimizeForWebforAI } from './optimizer.js?v=lens6';
import { hostOf, mentions } from './external.js?v=lens6';

export const MAX_SOURCES = 3;
const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' });

export function sourceList(text, own = '') {
  const lines = [...new Set(text.split(/[\s,]+/).filter(Boolean))].map(normalizePublicUrl);
  const urls = [...new Set(lines)].filter((url) => url !== own);
  if (urls.length > MAX_SOURCES) throw new Error('외부 페이지는 ' + MAX_SOURCES + '개까지 넣을 수 있습니다.');
  return urls;
}

export async function readSources(urls, profile, signal, progress) {
  const pages = [],
    skipped = [];
  for (const [i, url] of urls.entries()) {
    signal.throwIfAborted();
    progress?.('외부 페이지를 읽고 있습니다 (' + (i + 1) + '/' + urls.length + ')…');
    try {
      const doc = await fetchLiveDocument(url, signal);
      const parsed = parseDocument(doc);
      const text = parsed.rows.map((r) => r.text).join('\n');
      if (!mentions(text, profile)) {
        skipped.push({ url, reason: '‘' + profile.name + '’에 대한 내용을 찾지 못했습니다.' });
        continue;
      }
      const passages = optimizeForWebforAI(doc, parsed).docB.entries;
      pages.push({ url, title: parsed.telemetry.title || hostOf(url), checkedAt: today(), text, passages });
    } catch (e) {
      signal.throwIfAborted();
      skipped.push({ url, reason: '페이지를 읽지 못했습니다.' });
    }
  }
  return { pages, skipped };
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
