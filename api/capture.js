import chromium from '@sparticuz/chromium';
import puppeteer from 'puppeteer-core';
import { setTimeout as delay } from 'node:timers/promises';
import { join } from 'node:path';
import { isBlockedPage } from '../js/engine/blocked.js';
import { validate, failure } from '../lib/public-web.js';
import { createQuota } from '../lib/quota.js';
import { createCaptureApi } from '../lib/capture-api.js';
import { limitNetwork, mainView, renderedSnapshot, visibleItems, waitForPictures } from '../lib/render-web.js';

let executable;
const width = 1280,
  height = 633,
  TIME_LIMIT = 24500;
async function render(url, ownHost) {
  chromium.setGraphicsMode = false;
  executable ??= chromium
    .executablePath(join(process.cwd(), 'node_modules/@sparticuz/chromium/bin'))
    .catch((error) => {
      executable = null;
      throw error;
    });
  const path = await executable;
  const controller = new AbortController();
  const started = Date.now();
  let browser;
  const timer = setTimeout(() => {
    controller.abort();
    browser?.close().catch(() => {});
  }, TIME_LIMIT);
  try {
    browser = await puppeteer.launch({
      executablePath: path,
      pipe: true,
      headless: 'shell',
      timeout: 9000,
      protocolTimeout: 13000,
      defaultViewport: { width, height, deviceScaleFactor: 1 },
      env: {
        HOME: '/tmp',
        FONTCONFIG_PATH: '/tmp/fonts',
        LD_LIBRARY_PATH: process.env.LD_LIBRARY_PATH || '',
        LANG: 'ko_KR.UTF-8',
        TZ: 'Asia/Seoul',
      },
      args: [
        ...chromium.args.filter(
          (a) =>
            !/^--(disable-web-security|allow-running-insecure-content|disable-site-isolation|disable-features|enable-features|headless)/.test(
              a,
            ),
        ),
        '--disable-gpu',
        '--disable-background-networking',
        '--disable-extensions',
        '--disable-quic',
        '--force-webrtc-ip-handling-policy=disable_non_proxied_udp',
        '--lang=ko-KR',
        '--proxy-server=http://127.0.0.1:9',
        '--proxy-bypass-list=<-loopback>',
        '--host-resolver-rules=MAP * ~NOTFOUND',
      ],
    });
    const page = await browser.newPage();
    page.on('dialog', (dialog) => dialog.dismiss().catch(() => {}));
    page.on('popup', (popup) => popup?.close().catch(() => {}));
    const loading = await limitNetwork(page, controller.signal, ownHost);
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    const response = await page.goto(url.href, { waitUntil: 'domcontentloaded', timeout: 13500 });
    if (!response?.ok()) throw failure(422, 'PAGE_UNAVAILABLE');
    if (!/text\/html|application\/xhtml/i.test(response.headers()['content-type'] || ''))
      throw failure(415, 'NOT_HTML');
    await page.waitForNetworkIdle({ idleTime: 440, concurrency: 2, timeout: 3200 }).catch(() => {});
    const finalUrl = new URL(page.url());
    validate(finalUrl);
    // The notice of a bot wall is not the page.
    if (isBlockedPage(await page.content().catch(() => ''))) throw failure(422, 'PAGE_BLOCKED');
    const view = await mainView(page);
    const scenes = [];
    let size = 0;
    // Shared by all scenes. The last six seconds are kept for taking the pictures.
    let patience = Math.min(6000, TIME_LIMIT - 6000 - (Date.now() - started));
    for (let i = 0; i < 5; i++) {
      controller.signal.throwIfAborted();
      const pos = await view.frame.evaluate(
        (y) => {
          const max = Math.max(0, document.documentElement.scrollHeight - innerHeight);
          window.scrollTo({ top: Math.min(y, max), behavior: 'instant' });
          return { offset: Math.round(window.scrollY), max };
        },
        i * Math.round(height * 0.91),
      );
      if (i && pos.offset - scenes.at(-1).offset < 48) break;
      await delay(i ? 310 : 260);
      const waited = await waitForPictures(view.frame, loading, patience);
      patience -= waited;
      if (waited > 150) await delay(150); // Let a picture that has just arrived be drawn.
      const items = (await view.frame.evaluate(visibleItems)).map((item) => ({
        ...item,
        box: [Math.round(item.box[0] + view.x), Math.round(item.box[1] + view.y), item.box[2], item.box[3]],
      }));
      const jpeg = await page.screenshot({
        type: 'jpeg',
        quality: 82,
        encoding: 'base64',
        captureBeyondViewport: false,
      });
      size += jpeg.length;
      if (size > 3800000) break;
      scenes.push({ offset: pos.offset, jpeg, items });
      if (pos.offset >= pos.max - 30) break;
    }
    if (!scenes.length) throw failure(422, 'EMPTY_CAPTURE');
    // Some walls appear only after the scripts have run.
    if (isBlockedPage(await page.content().catch(() => ''))) throw failure(422, 'PAGE_BLOCKED');
    const snapshot = await view.frame.evaluate(renderedSnapshot).catch(() => null);
    const renderedHtml = snapshot?.textLen >= 40 ? snapshot.html : '';
    return { url: finalUrl.href, width, height, scenes, ...(renderedHtml ? { renderedHtml } : null) };
  } finally {
    clearTimeout(timer);
    controller.abort();
    await browser?.close().catch(() => {});
  }
}

export default createCaptureApi({
  quota: createQuota({ perVisitor: 20, perDay: 300, together: 2 }),
  capture: render,
});
