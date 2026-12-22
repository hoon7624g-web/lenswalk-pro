import test from 'node:test';
import assert from 'node:assert/strict';
import { createQuota } from '../lib/quota.js';
import { createResearchApi } from '../lib/research-api.js';
import { researchOnServer, serverReady } from '../js/engine/research.js?v=lens6';

const SITE = 'https://lenswalk-pro.vercel.app';
const REQUEST = { name: '바다호텔', url: 'https://hotel.example.com/#top', known: '- 주소 · 바다로 12' };
const FOUND = {
  stop_reason: 'end_turn',
  content: [
    { type: 'text', text: 'Q: 조식은 몇 시인가요?\n- ' },
    {
      type: 'text',
      text: '바다호텔 조식은 07:00에 시작합니다.',
      citations: [{ type: 'web_search_result_location', url: 'https://guide.example.org/a', title: '안내' }],
    },
  ],
};
const wide = { perVisitor: 99, perDay: 99, together: 99 };

async function call(api, { method = 'POST', body = REQUEST, headers = {} } = {}) {
  const res = { code: 0, body: null, headers: {}, end: () => res };
  res.setHeader = (name, value) => (res.headers[name] = value);
  res.status = (code) => ((res.code = code), res);
  res.json = (value) => ((res.body = value), res);
  const sent = { host: 'preview.example.app', origin: SITE, 'content-type': 'application/json', 'x-real-ip': '203.0.113.5', ...headers };
  await api({ method, headers: sent, body }, res);
  return res;
}

test('the quota limits one visitor, one day and calls at the same time', () => {
  let time = 0;
  const quota = createQuota({ perVisitor: 2, perDay: 4, together: 2, now: () => time });
  const a = quota.take('a');
  const b = quota.take('b');
  assert.equal(quota.take('c').refused, 'BUSY');
  a.done();
  a.done(); // Ending twice must not free a second place.
  const second = quota.take('a');
  assert.equal(quota.take('c').refused, 'BUSY');
  second.done();
  b.done();
  assert.equal(quota.take('a').refused, 'VISITOR_LIMIT');
  time += 3_600_001;
  quota.take('a').done();
  assert.equal(quota.take('d').refused, 'DAILY_LIMIT');
  time += 24 * 3_600_000;
  assert.equal(quota.take('d').refused, undefined);
});

test('the server search says whether it has a key and never shows it', async () => {
  const quota = createQuota(wide);
  const off = createResearchApi({ connect: () => null, quota });
  assert.deepEqual((await call(off, { method: 'GET' })).body, { ready: false });
  assert.deepEqual([(await call(off)).code, (await call(off)).body], [503, { error: 'NOT_READY' }]);
  const on = createResearchApi({ connect: () => async () => FOUND, quota });
  assert.deepEqual((await call(on, { method: 'GET' })).body, { ready: true });
});

test('the server search accepts only small requests from our own pages', async () => {
  let calls = 0;
  const api = createResearchApi({ connect: () => async () => (calls++, FOUND), quota: createQuota(wide) });
  const code = async (options) => (await call(api, options)).code;
  assert.equal(await code({ headers: { origin: 'https://other.example.com' } }), 403);
  assert.equal(await code({ headers: { origin: undefined } }), 403);
  assert.equal(await code({ headers: { 'content-type': 'text/plain' } }), 415);
  assert.equal(await code({ method: 'DELETE' }), 405);
  for (const change of [{ name: ' ' }, { name: 'a'.repeat(101) }, { known: 'a'.repeat(6001) }, { known: undefined }, { url: 'hotel' }])
    assert.equal(await code({ body: { ...REQUEST, ...change } }), 400);
  assert.equal(await code({ body: null }), 400);
  for (const url of ['http://127.0.0.1/', 'http://printer.local/', 'https://hotel.example.com/?token=1'])
    assert.equal(await code({ body: { ...REQUEST, url } }), 403);
  assert.equal(calls, 0);

  const preflight = await call(api, { method: 'OPTIONS', headers: { origin: 'https://hoon7624g-web.github.io' } });
  assert.equal(preflight.code, 204);
  assert.equal(preflight.headers['Access-Control-Allow-Origin'], 'https://hoon7624g-web.github.io');
});

test('the server search returns cited facts and uses Haiku 5.5', async () => {
  const bodies = [];
  const send = async (body) => (bodies.push(structuredClone(body)), bodies.length === 1 ? { ...FOUND, stop_reason: 'pause_turn' } : FOUND);
  const res = await call(createResearchApi({ connect: () => send, quota: createQuota(wide) }));
  assert.equal(res.code, 200);
  assert.equal(res.body.facts[0].url, 'https://guide.example.org/a');
  assert.deepEqual(Object.keys(res.body), ['questions', 'facts']);
  assert.equal(bodies.length, 2);
  assert.equal(bodies[0].model, 'claude-haiku-5-5');
  assert.deepEqual(bodies[0].tools[0].blocked_domains, ['hotel.example.com']);
  assert.equal(JSON.parse(bodies[0].messages[0].content).name, '바다호텔');
});

test('the server search stops at its limits and hides the reason of a failure', async (t) => {
  const logged = t.mock.method(console, 'error', () => {});
  const one = createResearchApi({ connect: () => async () => FOUND, quota: createQuota({ ...wide, perVisitor: 1 }) });
  assert.equal((await call(one)).code, 200);
  assert.deepEqual((await call(one)).body, { error: 'VISITOR_LIMIT' });
  assert.equal((await call(one, { headers: { 'x-real-ip': '203.0.113.6' } })).code, 200);

  const failing = async (error, timeLimit) =>
    (
      await call(
        createResearchApi({
          connect: () => async (body, signal) => {
            if (timeLimit) await new Promise((r) => signal.addEventListener('abort', r));
            throw Object.assign(Error('secret-detail'), error);
          },
          quota: createQuota({ ...wide, together: 1 }),
          timeLimit,
        }),
      )
    ).body.error;
  assert.equal(await failing({ status: 401 }), 'KEY_PROBLEM');
  assert.equal(await failing({ status: 529 }), 'BUSY');
  assert.equal(await failing({}), 'FAILED');
  assert.equal(await failing({}, 5), 'TIMEOUT');
  const refusal = createResearchApi({ connect: () => async () => ({ stop_reason: 'refusal', content: [] }), quota: createQuota({ ...wide, together: 1 }) });
  assert.equal((await call(refusal)).body.error, 'REFUSED');
  assert.equal((await call(refusal)).body.error, 'REFUSED'); // A failed call gives its place back.
  assert.doesNotMatch(JSON.stringify(logged.mock.calls.map((c) => c.arguments)), /secret-detail/);
});

test('the page uses the server search only when it is ready', async (t) => {
  const reply = (body, status = 200) => t.mock.method(globalThis, 'fetch', async () => Response.json(body, { status }));
  reply({ ready: true });
  assert.equal(await serverReady(''), true);
  assert.equal(await serverReady(null), false);
  t.mock.method(globalThis, 'fetch', async () => new Response('<html>', { status: 404 }));
  assert.equal(await serverReady(''), false);

  const args = { base: '', ...REQUEST, name: '가'.repeat(150), known: 'a'.repeat(9000), signal: new AbortController().signal };
  const mock = reply({ questions: [], facts: [] });
  await researchOnServer(args);
  const sent = JSON.parse(mock.mock.calls[0].arguments[1].body);
  assert.deepEqual([sent.name.length, sent.known.length], [100, 6000]);
  reply({ error: 'DAILY_LIMIT' }, 429);
  await assert.rejects(researchOnServer(args), /하루 사용 한도/);
  reply({ facts: 'x' });
  await assert.rejects(researchOnServer(args), /실패/);
});
