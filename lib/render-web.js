import { get as httpGet } from 'node:http';
import { get as httpsGet } from 'node:https';
import { setTimeout as delay } from 'node:timers/promises';
import { validate, publicLookup, ownApi, READER_MARK } from './public-web.js';
import { frameSources, isFrameset } from './frames.js';

// Chromium has no direct network path. Serve only bounded, public, read-only resources
// via the same socket-level address checks used by the document reader.
// Returns the addresses of the images that are still on their way.
export async function limitNetwork(page, signal, ownHost) {
  let count = 0,
    bytes = 0;
  const types = new Set(['document', 'stylesheet', 'script', 'image', 'font', 'xhr', 'fetch']);
  const headersToKeep = [
    'content-type',
    'content-encoding',
    'access-control-allow-origin',
    'access-control-allow-credentials',
    'cross-origin-resource-policy',
    'location',
    'content-security-policy',
  ];
  const loading = new Set();
  let frames = new Set(); // Pages a frameset shows. Other embedded documents stay blocked.
  const load = async (req) => {
    if (req.method() !== 'GET' || !types.has(req.resourceType()) || signal.aborted || ++count > 210)
      throw Error();
    const inFrame = req.resourceType() === 'document' && req.frame() !== page.mainFrame();
    if (inFrame && !frames.has(req.url())) throw Error();
    const url = new URL(req.url());
    validate(url);
    if (ownApi(url, ownHost)) throw Error();
    const get = url.protocol === 'https:' ? httpsGet : httpGet;
    const headers = {
      ...READER_MARK,
      'User-Agent': req.headers()['user-agent'] || 'Lenswalk/1.0',
      'Accept-Language': 'ko-KR,ko;q=0.9,en;q=0.6',
      'Accept-Encoding': 'identity',
      Accept: req.headers().accept || '*/*',
    };
    const response = await new Promise((resolve, reject) => {
      get(
        url,
        {
          family: 4,
          lookup: publicLookup,
          headers,
          signal: AbortSignal.any([signal, AbortSignal.timeout(8500)]),
        },
        resolve,
      ).once('error', reject);
    });
    const chunks = [];
    let length = 0;
    for await (const chunk of response) {
      length += chunk.length;
      bytes += chunk.length;
      if (length > 5500000 || bytes > 28000000) throw Error();
      chunks.push(chunk);
    }
    const output = {};
    for (const name of headersToKeep)
      if (typeof response.headers[name] === 'string') output[name] = response.headers[name];
    const body = Buffer.concat(chunks);
    if (req.resourceType() === 'document' && !inFrame) {
      const html = body.toString('latin1'); // Tags and addresses are ASCII in any encoding.
      if (isFrameset(html)) frames = new Set(frameSources(html, url.href));
    }
    return { status: response.statusCode, headers: output, body };
  };
  await page.setBypassServiceWorker(true);
  await page.setRequestInterception(true);
  page.on('request', (request) => {
    // A redirected image is known to the page by its first address.
    const image = request.resourceType() === 'image' ? (request.redirectChain()[0] || request).url() : '';
    if (/^https?:/i.test(image) && image.length <= 4096) loading.add(image);
    load(request)
      .then(
        (data) => request.respond(data),
        () => request.abort('blockedbyclient'),
      )
      .catch(() => {})
      .finally(() => loading.delete(image));
  });
  return loading;
}

// Runs inside the rendered page: is a picture in view still on its way? The page is not trusted and
// its inline images can be many megabytes, so nothing but true or false may be returned from here.
export function pictureMissing(urls) {
  const loading = new Set(urls);
  const inView = (r) => r.bottom >= 0 && r.right >= 0 && r.top < innerHeight && r.left < innerWidth;
  // Before it arrives, an image can be as small as its alternative text, so its size says nothing.
  // Only hidden images and those declared as tracking pixels are left out.
  const awaited = (img) => {
    const [r] = img.getClientRects();
    const pixel = ['width', 'height'].some((side) => /^[0-2](?:px)?$/.test(img.getAttribute(side) || ''));
    return !img.complete && !!r && inView(r) && !pixel;
  };
  if ([...document.images].some(awaited)) return true;
  if (!urls.length) return false;
  for (const el of [...document.querySelectorAll('body, body *')].slice(0, 3500)) {
    const r = el.getBoundingClientRect();
    if (r.width < 60 || r.height < 40 || !inView(r)) continue;
    for (const [, url] of getComputedStyle(el).backgroundImage.matchAll(/url\("([^"]+)"\)/g))
      if (loading.has(url)) return true;
  }
  return false;
}

// Wait until the pictures in view have arrived, but no longer than `limit` ms. Returns the time spent.
export async function waitForPictures(frame, loading, limit) {
  const started = Date.now();
  while (Date.now() - started < limit) {
    if (!(await frame.evaluate(pictureMissing, [...loading]))) break;
    await delay(150);
  }
  return Date.now() - started;
}

// A frameset has nothing to scroll or read itself. Use the largest page inside it.
export async function mainView(page) {
  const top = page.mainFrame();
  if (!(await top.evaluate(() => !!document.querySelector('frameset')))) return { frame: top, x: 0, y: 0 };
  let best = null;
  for (const frame of top.childFrames()) {
    const box = await (await frame.frameElement())?.boundingBox();
    if (box && (!best || box.width * box.height > best.area))
      best = { frame, x: box.x, y: box.y, area: box.width * box.height };
  }
  return best || { frame: top, x: 0, y: 0 };
}

// Runs inside the rendered page. Only visible text and its rectangle are returned.
export function visibleItems() {
  const found = [];
  const candidates = document.querySelectorAll(
    'h1,h2,h3,h4,a,button,p,li,dt,dd,th,td,strong,label,input[type=search],input[type=text],img[alt],[role=heading]',
  );
  for (let i = 0; i < Math.min(3500, candidates.length); i++) {
    const el = candidates[i],
      r = el.getBoundingClientRect();
    if (
      r.width < 30 ||
      r.height < 12 ||
      r.height > innerHeight * 0.46 ||
      r.top < 0 ||
      r.bottom > innerHeight ||
      r.left < 0 ||
      r.right > innerWidth ||
      el.closest('[hidden],[aria-hidden=true]')
    )
      continue;
    const value = (
      el.getAttribute('aria-label') ||
      el.getAttribute('placeholder') ||
      el.getAttribute('alt') ||
      el.innerText ||
      ''
    )
      .trim()
      .replace(/\s+/g, ' ');
    if (!value || value.length > 170) continue;
    const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    if (!hit || !(hit === el || el.contains(hit))) continue;
    const type = /^(H\d|STRONG|TH)$/.test(el.tagName)
      ? 'heading'
      : el.tagName === 'IMG'
        ? 'image'
        : el.matches('input,button')
          ? 'control'
          : el.tagName === 'A'
            ? 'link'
            : 'text';
    const box = [r.x, r.y, r.width, r.height].map(Math.round);
    const score =
      (type === 'heading' ? 55 : type === 'control' ? 40 : 0) +
      Math.min(60, value.length) +
      Math.min(30, Math.sqrt(r.width * r.height) / 6);
    found.push({ type, value, box, score });
    if (found.length >= 130) break;
  }
  const picked = [];
  for (const item of found.sort((a, b) => b.score - a.score)) {
    const cy = item.box[1] + item.box[3] / 2;
    if (picked.every((p) => Math.abs(p.box[1] + p.box[3] / 2 - cy) > innerHeight * 0.16)) picked.push(item);
    if (picked.length === 3) break;
  }
  return picked.sort((a, b) => a.box[1] - b.box[1]).map(({ type, value, box }) => ({ type, value, box }));
}

// Runs inside the rendered page: returns a lightweight, script-free HTML snapshot of the rendered DOM
// so JS-rendered SPA/CSR pages can still be parsed when static HTTP fetch only sees an empty shell.
export function renderedSnapshot() {
  const MAX_HTML = 220000;
  const esc = (s) =>
    String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const title = document.title || '';
  const desc = document.querySelector('meta[name="description"]')?.getAttribute('content') || '';
  const ldBlocks = [...document.querySelectorAll('script[type="application/ld+json"]')]
    .map((s) => s.textContent || '')
    .filter((t) => t.trim().length > 2 && t.length <= 40000)
    .slice(0, 5);
  const clone = document.body ? document.body.cloneNode(true) : null;
  if (!clone) return { html: '', textLen: 0 };
  clone
    .querySelectorAll('script,style,svg,template,iframe,canvas,object,video,audio,[hidden],[aria-hidden="true"]')
    .forEach((el) => el.remove());
  for (const el of clone.querySelectorAll('*')) {
    for (const attr of [...el.attributes]) {
      const name = attr.name.toLowerCase();
      if (name === 'href' || name === 'alt' || name === 'role' || name === 'class') {
        if (name === 'href' && !/^https?:|^\//i.test(attr.value)) el.removeAttribute(attr.name);
        else if (attr.value.length > 260) el.setAttribute(attr.name, attr.value.slice(0, 260));
      } else {
        el.removeAttribute(attr.name);
      }
    }
  }
  const textLen = (clone.textContent || '').replace(/\s+/g, ' ').trim().length;
  const head = [
    `<title>${esc(title)}</title>`,
    desc ? `<meta name="description" content="${esc(desc)}">` : '',
    ...ldBlocks.map((b) => `<script type="application/ld+json">${b.replace(/<\/script/gi, '<\\/script')}</script>`),
  ]
    .filter(Boolean)
    .join('\n');
  const bodyHtml = clone.innerHTML.replace(/<!--[\s\S]*?-->/g, '').replace(/\s{2,}/g, ' ');
  const html = `<!doctype html><html><head>${head}</head><body>${bodyHtml.slice(0, MAX_HTML)}</body></html>`;
  return { html, textLen };
}
