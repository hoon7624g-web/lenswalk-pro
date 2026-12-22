import chromium from '@sparticuz/chromium';
import puppeteer from 'puppeteer-core';
import { setTimeout as delay } from 'node:timers/promises';
import { join } from 'node:path';
import { allowSite, validate, failure } from '../lib/public-web.js';
import { limitNetwork, mainView, visibleItems, waitForPictures } from '../lib/render-web.js';

let executable,
  active = 0;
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
    const title = await page.title();
    if (/access denied|just a moment|403 forbidden|captcha|접근이 제한|보안 확인/i.test(title))
      throw failure(422, 'PAGE_UNAVAILABLE');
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
    return { url: finalUrl.href, width, height, scenes };
  } finally {
    clearTimeout(timer);
    controller.abort();
    await browser?.close().catch(() => {});
  }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  if (!allowSite(req, res)) return res.status(403).end();
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    return res.status(204).end();
  }
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST_REQUIRED' });
  if (!/^application\/json\b/i.test(req.headers['content-type'] || '')) return res.status(415).end();
  const raw = req.body?.url;
  if (typeof raw !== 'string' || raw.length > 4096 || !URL.canParse(raw))
    return res.status(400).json({ error: 'INVALID_URL' });
  const url = new URL(raw);
  try {
    validate(url);
  } catch {
    return res.status(403).json({ error: 'PUBLIC_ONLY' });
  }
  if (active >= 2) return res.status(429).json({ error: 'BUSY' });
  active++;
  try {
    const result = await render(url, req.headers.host);
    return res.status(200).json(result);
  } catch (e) {
    const reason = e.httpStatus ? e.message : e.name === 'TimeoutError' ? 'TIMEOUT' : 'CAPTURE_FAILED';
    console.error(
      'Capture error',
      e.name,
      String(e.message)
        .split('\n')[0]
        .replace(/https?:\/\/\S+/g, '[url]')
        .slice(0, 160),
    );
    return res.status(e.httpStatus || 502).json({ error: reason });
  } finally {
    active--;
  }
}
