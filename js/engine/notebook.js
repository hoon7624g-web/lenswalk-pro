// User-saved runs stay in this browser. Model credentials never enter a run.
import { parseDocument } from './parser.js?v=lens6';
import { fetchLiveDocument, normalizePublicUrl } from './fetcher.js?v=lens6';
import { experiment, revision } from './lab.js?v=lens6';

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
  // Outside information is not collected again, so keep what the first run used.
  if (run.source.doc.external) doc.external = run.source.doc.external;
  const other = run.source.other ? await pull(run.source.other) : null;
  signal.throwIfAborted();
  const source = { doc, other, question: run.source.question, preset: null, parsed: parseDocument(doc) };
  const output = experiment(source, run.settings, run.cases);
  const next = snapshot(source, run.settings, run.cases, output, run.hypothesis);
  next.previous = run.id;
  next.previousScores = run.scores;
  next.changed = doc.raw !== run.source.doc.raw || other?.raw !== run.source.other?.raw;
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
