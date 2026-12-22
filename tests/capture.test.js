import test from 'node:test';
import assert from 'node:assert/strict';
import { limitNetwork, pictureMissing, waitForPictures } from '../lib/render-web.js';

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
