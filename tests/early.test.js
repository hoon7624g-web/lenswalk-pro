import test from 'node:test';
import assert from 'node:assert/strict';
import './dom.js';
import { collectComparison } from '../js/engine/fetcher.js?v=lens6';
import { readSources } from '../js/engine/gather.js?v=lens6';

// Imitates the two server calls. Every page takes as long as `delays` says.
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const page = (name) =>
  '<!doctype html><html lang="ko"><title>' + name + '</title><main><h1>물결 호텔</h1><h2>' + name + '</h2><p>체크인 15:00, 체크아웃 11:00</p><p>주차 요금 1박 5,000원</p><p>' +
  '바다 앞에 있는 작은 호텔입니다. 조용한 라운지와 옥상 정원이 있습니다. '.repeat(12) + '</p></main></html>';
function server(delays) {
  const calls = [];
  const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  globalThis.location = new URL('https://lenswalk.example/');
  globalThis.fetch = async (address, { signal } = {}) => {
    const url = new URL(address, 'https://lenswalk.example/');
    if (url.pathname === '/api/capture') {
      calls.push('capture');
      const when = await (typeof delays.capture === 'number' ? wait(delays.capture) : delays.capture);
      calls.push('picture ' + (when || ''));
      signal?.throwIfAborted();
      return json({ error: 'X' }, 502);
    }
    const target = url.searchParams.get('url') || '';
    const name = new URL(target).pathname;
    calls.push('start ' + name);
    await wait(delays[name] ?? 0);
    signal?.throwIfAborted();
    calls.push('end ' + name);
    return name in delays ? json({ url: target, body: page('안내 ' + name), contentType: 'text/html' }) : json({ error: 'x' }, 404);
  };
  return calls;
}

test('a page that can be read is shown before the picture of its screen is ready', async () => {
  // The picture comes only after the page was shown, or after two seconds if it never is.
  let release;
  const calls = server({ '/': 5, capture: Promise.race([new Promise((done) => (release = done)), wait(2000).then(() => 'late')]) });
  let shown = false;
  const { first, shot } = await collectComparison('https://hotel.example/', '', new AbortController().signal, () => {}, null, (doc) => {
    assert.match(doc.raw, /물결 호텔/);
    shown = !calls.includes('picture');
    release('after');
  });
  assert.equal(shown, true);
  assert.ok(calls.includes('picture after'), 'the picture is still waited for');
  assert.ok(first.raw && shot.error);
});

test('a page with almost no text of its own waits for the drawn page', async () => {
  server({ '/': 0, capture: 5 });
  const read = globalThis.fetch;
  globalThis.fetch = async (address, options) => {
    const res = await read(address, options);
    return String(address).includes('/api/fetch') && !String(address).includes('robots')
      ? new Response(JSON.stringify({ url: 'https://hotel.example/', body: '<html><body><div id="root"></div><p>물결 호텔 안내</p></body></html>', contentType: 'text/html' }), { headers: { 'content-type': 'application/json' } })
      : res;
  };
  let early = false;
  await collectComparison('https://hotel.example/', '', new AbortController().signal, () => {}, null, () => (early = true)).catch(() => {});
  assert.equal(early, false);
});

test('other pages are read at the same time and kept in the order given', async () => {
  const calls = server({ '/slow': 60, '/fast': 1 });
  const profile = { name: '물결 호텔', url: 'https://hotel.example/', aliases: [] };
  const { pages, skipped } = await readSources(
    ['https://hotel.example/slow', 'https://hotel.example/none', 'https://hotel.example/fast'], profile, new AbortController().signal, () => {},
  );
  assert.deepEqual(pages.map((p) => new URL(p.url).pathname), ['/slow', '/fast']);
  assert.deepEqual(skipped.map((p) => new URL(p.url).pathname), ['/none']);
  assert.ok(calls.indexOf('end /fast') < calls.indexOf('end /slow'));
});

test('a cancelled reading ends with an error, not with half of the pages', async () => {
  server({ '/slow': 40 });
  const stop = new AbortController();
  const reading = readSources(['https://hotel.example/slow'], { name: '물결 호텔', url: 'https://hotel.example/', aliases: [] }, stop.signal, () => {});
  stop.abort();
  await assert.rejects(reading);
});
