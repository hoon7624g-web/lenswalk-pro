// User-saved runs stay in this browser. Model credentials never enter a run.
import { parseDocument } from './parser.js?v=lens6';
import { fetchLiveDocument, normalizePublicUrl } from './fetcher.js?v=lens6';
import { optimizeForWebforAI } from './optimizer.js?v=lens6';
import { readSources } from './gather.js?v=lens6';
import { sameSite } from './external.js?v=lens6';
import { experiment, revision } from './lab.js?v=lens6';

function extractFactMap(raw) {
  const map = new Map();
  for (const line of String(raw || '').split('\n')) {
    const trimmed = line.trim();
    if (!trimmed.startsWith('- ')) continue;
    const body = trimmed.slice(2).trim();
    if (!body || /^(?:분류|출처)\s*·/.test(body)) continue;
    const key = body.toLowerCase().replace(/\s+/g, '');
    if (key.length >= 4 && !map.has(key)) map.set(key, body);
  }
  return map;
}

export function diffFacts(prevRaw, nextRaw) {
  const prev = extractFactMap(prevRaw);
  const next = extractFactMap(nextRaw);
  const added = [];
  const removed = [];
  for (const [k, text] of next) if (!prev.has(k) && added.length < 12) added.push(text);
  for (const [k, text] of prev) if (!next.has(k) && removed.length < 12) removed.push(text);
  return { added, removed };
}

// Phase 2: Fact-ID & label-aware diff across dataset snapshots (detects added, removed, and changed values).
export function diffFactRecords(prevDataset, nextDataset) {
  const collect = (ds) => [
    ...(ds?.facts || []),
    ...(ds?.sameSiteFacts || []),
    ...(ds?.externalFacts || []),
  ];
  const prevList = collect(prevDataset);
  const nextList = collect(nextDataset);
  const prevById = new Map(prevList.map((f) => [f.factId || `${f.label || ''}|${f.text}`, f]));
  const nextById = new Map(nextList.map((f) => [f.factId || `${f.label || ''}|${f.text}`, f]));

  const onlyPrev = prevList.filter((f) => !nextById.has(f.factId || `${f.label || ''}|${f.text}`));
  const onlyNext = nextList.filter((f) => !prevById.has(f.factId || `${f.label || ''}|${f.text}`));

  const changed = [];
  const matchedPrev = new Set();
  const matchedNext = new Set();
  for (const pf of onlyPrev) {
    if (!pf.label) continue;
    const hit = onlyNext.find((nf, idx) => !matchedNext.has(idx) && nf.label === pf.label && nf.text !== pf.text);
    if (hit) {
      const idx = onlyNext.indexOf(hit);
      matchedPrev.add(pf);
      matchedNext.add(idx);
      changed.push({
        label: pf.label,
        before: pf.text,
        after: hit.text,
        prevFactId: pf.factId || null,
        nextFactId: hit.factId || null,
      });
    }
  }
  const added = onlyNext.filter((_, idx) => !matchedNext.has(idx)).slice(0, 20);
  const removed = onlyPrev.filter((pf) => !matchedPrev.has(pf)).slice(0, 20);
  const unchangedCount = nextList.length - onlyNext.length;
  return { added, removed, changed, unchangedCount };
}

const SNAPSHOT_KEY = 'lenswalk-site-snapshots-v1';
function readSnapshotStore() {
  try {
    if (typeof localStorage === 'undefined') return {};
    return JSON.parse(localStorage.getItem(SNAPSHOT_KEY) || '{}') || {};
  } catch {
    return {};
  }
}
function writeSnapshotStore(map) {
  try {
    if (typeof localStorage === 'undefined') return;
    const entries = Object.entries(map)
      .sort((a, b) => (b[1]?.savedAt || 0) - (a[1]?.savedAt || 0))
      .slice(0, 25);
    localStorage.setItem(SNAPSHOT_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // Private browsing or quota full
  }
}

export function saveSiteSnapshot(url, payload) {
  if (!url || !payload) return null;
  const store = readSnapshotStore();
  const entry = { ...payload, url, savedAt: Date.now() };
  store[url] = entry;
  writeSnapshotStore(store);
  return entry;
}

export function getLatestSiteSnapshot(url) {
  if (!url) return null;
  return readSnapshotStore()[url] || null;
}

function db() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('lenswalk-notebook', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('runs', { keyPath: 'id' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
async function transact(action, write = false) {
  const base = await db();
  try {
    return await new Promise((resolve, reject) => {
      const tx = base.transaction('runs', write ? 'readwrite' : 'readonly');
      const r = action(tx.objectStore('runs'));
      tx.oncomplete = () => resolve(r.result);
      tx.onabort = tx.onerror = () => reject(tx.error);
    });
  } finally {
    base.close();
  }
}
export const saveRun = (run) => transact((s) => s.put(run), true);
export const listRuns = () =>
  transact((s) => s.getAll()).then((rows) => rows.sort((a, b) => b.time - a.time));
export const removeRun = (id) => transact((s) => s.delete(id), true);
export function resume(run) {
  const { doc, other, question, preset } = run.source;
  return { doc, other, question, preset, parsed: parseDocument(doc) };
}
export function snapshot(source, settings, cases, result, hypothesis, models = null) {
  const strip = (doc) =>
    doc
      ? {
          url: doc.url,
          format: doc.format,
          size: doc.size,
          via: doc.via,
          raw: doc.raw,
          ...(doc.checkedAt ? { checkedAt: doc.checkedAt } : null),
          ...(doc.external?.length ? { external: doc.external } : null),
          ...(doc.crawler ? { crawler: doc.crawler } : null),
        }
      : null;
  return {
    id: crypto.randomUUID(),
    time: Date.now(),
    revision,
    hypothesis,
    source: {
      doc: strip(source.doc),
      other: strip(source.other),
      preset: source.preset,
      question: source.question,
    },
    settings: { ...settings },
    cases,
    modelTest: models,
    comparisonText: result.sides.doc.raw,
    scores: result.scores,
    top1: result.top1,
    refusal: result.refusal,
    answerableCount: result.answerableCount,
    unanswerableCount: result.unanswerableCount,
    results: result.results,
    weekly: false,
  };
}
export async function renew(run, signal) {
  const pull = (doc) => fetchLiveDocument(normalizePublicUrl(doc.url), signal);
  const doc = await pull(run.source.doc);
  if (run.source.doc.crawler) doc.crawler = run.source.doc.crawler;
  // Refresh same-site subpages when present; retain third-party external snapshots.
  if (run.source.doc.external?.length) {
    const prevExt = run.source.doc.external;
    const samePages = prevExt.filter((p) => sameSite(p.url, doc.url));
    const outsidePages = prevExt.filter((p) => !sameSite(p.url, doc.url));
    if (samePages.length) {
      const profile = optimizeForWebforAI(doc, parseDocument(doc)).profile;
      const targets = samePages.slice(0, 3).map((p) => p.url);
      const { pages: refreshed } = await readSources(targets, profile, signal);
      const refreshedByUrl = new Map(refreshed.map((p) => [p.url, p]));
      const mergedSame = samePages.map((old) => refreshedByUrl.get(old.url) || old);
      doc.external = [...mergedSame, ...outsidePages];
    } else {
      doc.external = prevExt;
    }
  }
  const other = run.source.other ? await pull(run.source.other) : null;
  signal.throwIfAborted();
  const source = { doc, other, question: run.source.question, preset: null, parsed: parseDocument(doc) };
  const output = experiment(source, run.settings, run.cases);
  const next = snapshot(source, run.settings, run.cases, output, run.hypothesis);
  next.previous = run.id;
  next.previousScores = run.scores;
  next.factDiff = diffFacts(run.comparisonText, next.comparisonText);
  next.changed =
    doc.raw !== run.source.doc.raw ||
    other?.raw !== run.source.other?.raw ||
    next.factDiff.added.length > 0 ||
    next.factDiff.removed.length > 0;
  next.regressions = output.results
    .filter((r, i) => {
      const prev = run.results[i];
      if (!prev) return false;
      return r.unanswerable
        ? r.b.status !== 'refuse' && prev.b.status === 'refuse'
        : r.b.status !== 'hit' && prev.b.status === 'hit';
    })
    .map((r) => r.question);
  next.weekly = run.weekly;
  // Avoid duplicate checks when two tabs are open.
  await transact((s) => {
    const current = s.get(run.id);
    current.onsuccess = () => {
      if (!current.result || current.result.time !== run.time || current.result.weekly !== run.weekly) return;
      if (run.weekly) s.put({ ...current.result, weekly: false });
      s.put(next);
    };
    return current;
  }, true);
  return next;
}
