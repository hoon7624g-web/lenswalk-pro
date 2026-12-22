import test from 'node:test';
import assert from 'node:assert/strict';
import { limitNetwork, waitForPictures } from '../lib/render-web.js';

const frame = (...states) => ({
  asked: 0,
  async evaluate() {
    return { waiting: false, backgrounds: [], ...states[Math.min(this.asked++, states.length - 1)] };
  },
});

test('a page whose pictures are ready is not delayed', async () => {
  const page = frame({ backgrounds: ['https://a.example.com/done.jpg'] });
  assert.ok((await waitForPictures(page, new Set(['https://a.example.com/below.jpg']), 3000)) < 100);
  assert.equal(page.asked, 1);
});

test('a picture in view is waited for, as an image or as a background', async () => {
  const image = frame({ waiting: true }, { waiting: true }, {});
  await waitForPictures(image, new Set(), 3000);
  assert.equal(image.asked, 3);

  const loading = new Set(['https://a.example.com/main.jpg']);
  setTimeout(() => loading.clear(), 200);
  const waited = await waitForPictures(frame({ backgrounds: ['https://a.example.com/main.jpg'] }), loading, 3000);
  assert.ok(waited >= 150 && waited < 1500, String(waited));
});

test('a picture that never arrives does not hold the capture', async () => {
  const waited = await waitForPictures(frame({ waiting: true }), new Set(), 300);
  assert.ok(waited >= 290 && waited < 1500, String(waited));
  const late = frame({ waiting: true });
  assert.ok((await waitForPictures(late, new Set(), -2000)) < 100);
  assert.equal(late.asked, 0);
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
