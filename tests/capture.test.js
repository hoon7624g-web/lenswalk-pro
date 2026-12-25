import test from 'node:test';
import assert from 'node:assert/strict';
import { limitNetwork, pictureMissing, waitForPictures } from '../lib/render-web.js';
import { createCaptureApi } from '../lib/capture-api.js';
import { createQuota } from '../lib/quota.js';
import { askWhenFree, needsRenderedFallback, renderedDocument } from '../js/engine/fetcher.js';

const frame = (...answers) => ({
  asked: 0,
  async evaluate(run, urls) {
    const answer = answers[Math.min(this.asked++, answers.length - 1)];
    return typeof answer === 'function' ? answer(urls) : answer;
  },
});

test('a page whose pictures are ready is not delayed', async () => {
  const page = frame(false);
  assert.ok((await waitForPictures(page, new Set(['https://a.example.com/below.jpg']), 3000)) < 100);
  assert.equal(page.asked, 1);
});

test('a picture in view is waited for, as an image or as a background', async () => {
  const image = frame(true, true, false);
  await waitForPictures(image, new Set(), 3000);
  assert.equal(image.asked, 3);

  const loading = new Set(['https://a.example.com/main.jpg']);
  setTimeout(() => loading.clear(), 200);
  const background = frame((urls) => urls.includes('https://a.example.com/main.jpg'));
  const waited = await waitForPictures(background, loading, 3000);
  assert.ok(waited >= 150 && waited < 1500, String(waited));
});

test('a picture that never arrives does not hold the capture', async () => {
  const waited = await waitForPictures(frame(true), new Set(), 300);
  assert.ok(waited >= 290 && waited < 1500, String(waited));
  const late = frame(true);
  assert.ok((await waitForPictures(late, new Set(), -2000)) < 100);
  assert.equal(late.asked, 0);
});

test('the page can only answer true or false, whatever its backgrounds hold', (t) => {
  const inline = 'data:image/png;base64,' + 'A'.repeat(1_000_000);
  const late = 'https://a.example.com/main.jpg';
  const box = { width: 400, height: 300, top: 0, left: 0, bottom: 300, right: 400 };
  const page = (background) => {
    const el = { getBoundingClientRect: () => box, background };
    Object.assign(globalThis, {
      innerWidth: 1280,
      innerHeight: 633,
      document: { images: [], querySelectorAll: () => Array(50).fill(el) },
      getComputedStyle: () => ({ backgroundImage: background }),
    });
  };
  t.after(() => ['innerWidth', 'innerHeight', 'document', 'getComputedStyle'].forEach((name) => delete globalThis[name]));
  page('url("' + inline + '")');
  assert.equal(pictureMissing([late]), false);
  assert.equal(pictureMissing([]), false);
  page('linear-gradient(red, blue), url("' + late + '")');
  assert.equal(pictureMissing([late]), true);
});

test('images on their way are known by the address the page uses, until they settle', async () => {
  let onRequest;
  const page = {
    async setBypassServiceWorker() {},
    async setRequestInterception() {},
    on: (_, listener) => (onRequest = listener),
    mainFrame() {},
  };
  const loading = await limitNetwork(page, new AbortController().signal, 'x.example.app');
  let settled;
  const done = new Promise((resolve) => (settled = resolve));
  onRequest({
    resourceType: () => 'image',
    method: () => 'GET',
    url: () => 'http://localhost/moved.jpg', // Not a public address, so it is refused without a request.
    redirectChain: () => [{ url: () => 'https://a.example.com/main.jpg' }],
    abort: async () => settled(),
  });
  assert.deepEqual([...loading], ['https://a.example.com/main.jpg']);
  await done;
  await new Promise(setImmediate);
  assert.equal(loading.size, 0);
});

test('the capture API requires an allowed browser Origin and enforces per-visitor quota', async () => {
  let calls = 0;
  const api = createCaptureApi({
    quota: createQuota({ perVisitor: 1, perDay: 10, together: 2 }),
    capture: async (url) => ((calls++), { url: url.href, width: 1280, height: 633, scenes: [] }),
  });
  const call = async ({ method = 'POST', headers = {}, body = { url: 'https://example.com/?author=kim' } } = {}) => {
    const res = { code: 0, body: null, headers: {}, setHeader(k, v) { this.headers[k] = v; }, end() { return this; } };
    res.status = (code) => ((res.code = code), res);
    res.json = (value) => ((res.body = value), res);
    await api(
      {
        method,
        headers: {
          host: 'lenswalk-pro.vercel.app',
          origin: 'https://lenswalk-pro.vercel.app',
          'content-type': 'application/json',
          'x-real-ip': '203.0.113.20',
          ...headers,
        },
        body,
      },
      res,
    );
    return res;
  };

  assert.equal((await call({ headers: { origin: undefined } })).code, 403);
  assert.equal((await call({ headers: { origin: 'https://other.example.com' } })).code, 403);
  assert.equal((await call({ body: { url: 'https://example.com/?api_key=1' } })).code, 403);
  assert.equal(calls, 0);

  assert.equal((await call()).code, 200);
  assert.deepEqual([(await call()).code, (await call()).body], [429, { error: 'VISITOR_LIMIT' }]);
  assert.equal((await call({ headers: { 'x-real-ip': '203.0.113.21' } })).code, 200);
});

test('needsRenderedFallback detects empty CSR/SPA shells without triggering on rich HTML', () => {
  const spaShell = {
    format: 'HTML',
    raw: '<!doctype html><html><head><title>App</title></head><body><div id="root"></div><script src="/app.js"></script></body></html>',
  };
  const richHtml = {
    format: 'HTML',
    raw: '<!doctype html><html><body><main><h1>금호제주리조트</h1><p>' + '제주특별자치도 서귀포시 남원읍 태위로 522-12 체크인 15:00 체크아웃 11:00 '.repeat(10) + '</p></main></body></html>',
  };
  assert.equal(needsRenderedFallback(spaShell), true);
  assert.equal(needsRenderedFallback(richHtml), false);
  assert.equal(needsRenderedFallback({ format: 'Markdown', raw: '# Short' }), false);
});

test('a full capture server is asked again until a place is free', async () => {
  const answers = (...list) => {
    let calls = 0;
    const send = async () => {
      const [status, data] = list[Math.min(calls++, list.length - 1)];
      return { status, json: async () => data };
    };
    return { send, calls: () => calls };
  };
  const signal = new AbortController().signal;
  const busy = [429, { error: 'BUSY' }];

  let waited = 0;
  const later = answers(busy, busy, [200, { scenes: [1] }]);
  const { res, data } = await askWhenFree(later.send, signal, () => waited++, [1, 1, 1]);
  assert.deepEqual([res.status, data.scenes.length, later.calls(), waited], [200, 1, 3, 2]);

  // It gives up after the last wait, and a visitor's own limit is not asked again.
  const full = answers(busy);
  assert.equal((await askWhenFree(full.send, signal, null, [1, 1])).data.error, 'BUSY');
  assert.equal(full.calls(), 3);
  const mine = answers([429, { error: 'VISITOR_LIMIT' }]);
  assert.equal((await askWhenFree(mine.send, signal, null, [1, 1])).data.error, 'VISITOR_LIMIT');
  assert.equal(mine.calls(), 1);

  // Stopping the check also stops the wait.
  const ctrl = new AbortController();
  const stopped = answers(busy);
  const run = askWhenFree(stopped.send, ctrl.signal, () => setImmediate(() => ctrl.abort()), [60_000]);
  await assert.rejects(run, { name: 'AbortError' });
  assert.equal(stopped.calls(), 1);
});

test('a refused capture does not use up the visitor quota, so asking again is free', () => {
  const quota = createQuota({ perVisitor: 2, perDay: 10, together: 1 });
  const first = quota.take('a');
  for (let i = 0; i < 5; i++) assert.equal(quota.take('b').refused, 'BUSY');
  first.done();
  assert.equal(quota.take('b').refused, undefined);
});

test('only a page that sent an empty shell is marked as needing JavaScript', () => {
  const url = 'https://hotel.example.com/';
  const drawn = '<html><body><h1>바다호텔</h1><p>' + '체크인 15:00 체크아웃 11:00 주차 무료 '.repeat(20) + '</p></body></html>';
  const shell = { url, format: 'HTML', raw: '<html><body><div id="root"></div></body></html>', fetchMs: 12 };
  const full = { url, format: 'HTML', raw: drawn };

  const marked = renderedDocument(shell, drawn, url);
  assert.deepEqual([marked.renderedFallback, marked.raw, marked.fetchMs], [true, drawn, 12]);
  assert.equal(renderedDocument(full, drawn, url), full);
  // The direct read failed, which says nothing about how the page is built.
  assert.equal('renderedFallback' in renderedDocument(null, drawn, url), false);
  assert.equal(renderedDocument(shell, '', url), shell);
  assert.equal(renderedDocument(null, '', url), null);
});
