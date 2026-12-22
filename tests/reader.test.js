import test from 'node:test';
import assert from 'node:assert/strict';
import https from 'node:https';
import { syncBuiltinESMExports } from 'node:module';
import { Readable } from 'node:stream';
import handler, { createFetchApi } from '../api/fetch.js';
import { createQuota } from '../lib/quota.js';
import { validate } from '../lib/public-web.js';
import { normalizePublicUrl } from '../js/engine/fetcher.js?v=lens6';
import { frameSources, isFrameset, mergeFrames } from '../lib/frames.js';

const SELF = 'https://lenswalk-pro.vercel.app/api/fetch?url=https%3A%2F%2Fpage.example.com%2F';

// Runs the API with prepared pages instead of the network.
async function read(t, address, pages, headers = {}, api = handler) {
  const sent = [];
  const mock = t.mock.method(https, 'get', (url, options, done) => {
    sent.push({ url: url.href, headers: options.headers });
    const page = pages[url.href];
    const response = Readable.from([Buffer.from(page?.body || '')]);
    response.statusCode = page ? page.status || 200 : 404;
    response.headers = { 'content-type': 'text/html', ...page?.headers };
    queueMicrotask(() => done(response));
    return { once() {} };
  });
  syncBuiltinESMExports();
  const res = { code: 0, body: null, headers: {}, setHeader(k, v) { this.headers[k] = v; }, end() { return this; } };
  res.status = (code) => ((res.code = code), res);
  res.json = (body) => ((res.body = body), res);
  try {
    await api(
      {
        method: 'GET',
        query: { url: address },
        headers: { host: 'preview.example.app', 'sec-fetch-site': 'same-origin', 'x-real-ip': '203.0.113.10', ...headers },
      },
      res,
    );
  } finally {
    mock.mock.restore();
    syncBuiltinESMExports();
  }
  return { ...res, sent };
}

test('hostile pages up to the 4 MB limit are scanned once', () => {
  const fill = (part) => part.repeat(Math.floor(4_000_000 / part.length));
  const started = performance.now();
  for (const part of ['<!--', '<frame', '<frame ', '<frame src=x>', '<frame src="', '<noframes', '<body', '</body', 'src= ', ' ']) {
    const html = '<frameset>' + fill(part);
    isFrameset(fill(part));
    isFrameset(html);
    frameSources(html, 'https://page.example.com/');
    frameSources('<frameset><frame ' + fill(part) + '>', 'https://page.example.com/');
    mergeFrames('<noframes>' + html, ['<body>' + fill(part), fill(part)]);
  }
  // Quadratic scanning needs many minutes for this input.
  assert.ok(performance.now() - started < 10_000);
});

test('the reader never requests its own API', async (t) => {
  const own = 'https://preview.example.app/api/fetch?url=x';
  for (const address of [SELF, own]) {
    const direct = await read(t, address, {});
    assert.deepEqual([direct.code, direct.sent.length], [403, 0]);
    const start = 'https://page.example.com/';
    const redirected = await read(t, start, { [start]: { status: 302, headers: { location: address } } });
    assert.deepEqual([redirected.code, redirected.sent.map((x) => x.url)], [403, [start]]);
  }
});

test('a request that comes from the reader is refused under any address', async (t) => {
  const page = 'https://page.example.com/';
  const outer = await read(t, page, { [page]: { body: '<p>본문</p>' } });
  assert.equal(outer.code, 200);
  const mark = Object.fromEntries(Object.entries(outer.sent[0].headers).map(([k, v]) => [k.toLowerCase(), v]));
  const nested = await read(t, page, { [page]: { body: '<p>본문</p>' } }, mark);
  assert.deepEqual([nested.code, nested.sent.length], [508, 0]);
});

test('frames are read for HTML only, and a refused frame is left out', async (t) => {
  const start = 'https://page.example.com/';
  const body = '<frameset><frame src="/a"><frame src="/b"></frameset>';
  const pages = {
    [start]: { body },
    [start + 'a']: { body: '<body><p>객실 안내</p></body>' },
    [start + 'b']: { status: 302, headers: { location: SELF } },
  };
  const html = await read(t, start, pages);
  assert.equal(html.code, 200);
  assert.deepEqual(html.body.frames, [start + 'a']);
  assert.match(html.body.body, /객실 안내/);
  assert.equal(html.sent.length, 3);

  const json = await read(t, start, { ...pages, [start]: { body, headers: { 'content-type': 'application/json' } } });
  assert.deepEqual([json.code, json.sent.length, json.body.body], [200, 1, body]);
});

test('the document reader requires a browser origin or same-origin header and enforces IP quota', async (t) => {
  const page = 'https://page.example.com/';
  const pages = { [page]: { body: '<p>본문</p>' } };
  const api = createFetchApi({ quota: createQuota({ perVisitor: 1, perDay: 10, together: 2 }) });

  const bare = await read(t, page, pages, { 'sec-fetch-site': undefined, origin: undefined }, api);
  assert.deepEqual([bare.code, bare.sent.length], [403, 0]);

  const foreign = await read(t, page, pages, { origin: 'https://evil.example.com', 'sec-fetch-site': undefined }, api);
  assert.deepEqual([foreign.code, foreign.sent.length], [403, 0]);

  const ghPages = await read(t, page, pages, { origin: 'https://hoon7624g-web.github.io', 'sec-fetch-site': undefined }, api);
  assert.equal(ghPages.code, 200);
  assert.equal(ghPages.headers['Access-Control-Allow-Origin'], 'https://hoon7624g-web.github.io');

  const throttled = await read(t, page, pages, { origin: 'https://hoon7624g-web.github.io', 'sec-fetch-site': undefined }, api);
  assert.deepEqual([throttled.code, throttled.body], [429, { error: 'VISITOR_LIMIT' }]);
});

test('URL validation allows benign params like author and IDN TLDs while blocking secrets', () => {
  for (const good of [
    'https://blog.example.com/posts?author=kim&category=ai',
    'https://example.com/?authority=public',
    'https://청와대.한국/',
  ]) {
    assert.doesNotThrow(() => validate(new URL(good)), good);
    assert.doesNotThrow(() => normalizePublicUrl(good), good);
  }
  for (const bad of [
    'https://example.com/?token=abc',
    'https://example.com/?access_token=abc',
    'https://example.com/?apiKey=xyz',
    'https://example.com/?auth=1',
    'https://example.com/?session_id=123',
    'https://example.com/?userPassword=pw',
  ]) {
    assert.throws(() => validate(new URL(bad)), bad);
    assert.throws(() => normalizePublicUrl(bad), bad);
  }
});
