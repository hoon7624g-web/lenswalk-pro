// Multi-fallback live document & visual pageshot fetcher.
// Supports Vercel serverless /api/fetch (auto-detected), direct CORS data files,
// Jina Reader (HTML/Markdown), and AllOrigins fallback.

import { isBlockedPage } from './blocked.js?v=lens6';
import { decodeText } from './charset.js?v=lens6';
import { probeSiteCrawlers } from './crawler.js?v=lens6';

const SENSITIVE_PARAM =
  /(?:^|[-_.])(?:token|password|passwd|auth|session|secret|signature|api[-_]?key)(?:$|[-_.])|(?:token|password|secret|signature|api[-_]?key|session[-_]?id)$/i;

export function normalizePublicUrl(input) {
  let raw = String(input || '').trim();
  if (!raw) throw new Error('분석할 공개 웹 주소를 입력해 주세요.');
  if (!raw.includes('://')) raw = 'https://' + raw;
  let u;
  try {
    u = new URL(raw);
  } catch {
    throw new Error('올바른 웹 주소(URL) 형식이 아닙니다.');
  }
  if (
    !['https:', 'http:'].includes(u.protocol) ||
    u.port ||
    u.username ||
    u.password ||
    !/^[a-z0-9.-]+\.(?:[a-z]{2,}|xn--[a-z0-9]{2,})$/i.test(u.hostname) ||
    /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.)/i.test(u.hostname) ||
    /\.(local|localhost|internal|lan|home)$/i.test(u.hostname)
  ) {
    throw new Error('공개 도메인의 HTTP 또는 HTTPS 주소만 입력할 수 있습니다.');
  }
  for (const k of u.searchParams.keys()) {
    if (SENSITIVE_PARAM.test(k)) {
      throw new Error('인증 토큰이나 비밀 키가 포함된 URL은 입력하지 마세요.');
    }
  }
  return u.href;
}

function detectFormat(raw, contentType, url) {
  const head = raw.slice(0, 3000);
  if (/<(?:!doctype\s+html|html|head|body|article|main)[\s>]/i.test(head)) return 'HTML';
  if (/^\s*[\[{]/.test(head) && (/json/i.test(contentType) || /\.json(ld)?$/i.test(url))) return 'JSON';
  return 'Markdown';
}

async function readStreamWithLimit(res, maxBytes, signal) {
  if (!res.body) {
    const txt = await res.text();
    const bytes = new TextEncoder().encode(txt).length;
    if (bytes > maxBytes) throw new Error('문서 크기가 4.2 MB 한도를 초과했습니다.');
    return { raw: txt, size: bytes };
  }
  const reader = res.body.getReader();
  const chunks = [];
  let size = 0;
  while (true) {
    signal?.throwIfAborted();
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > maxBytes) {
      await reader.cancel().catch(() => {});
      throw new Error('문서 크기가 4.2 MB 한도를 초과했습니다.');
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, at);
    at += chunk.length;
  }
  return { raw: decodeText(bytes, res.headers.get('content-type') || '').text, size };
}

export async function fetchLiveDocument(url, signal, onStatus) {
  const start = performance.now();
  const parsed = new URL(url);
  const isDirectData = /\.(?:json|jsonld|md|txt)$/i.test(parsed.pathname);
  const errors = [];

  // 1. Direct data file (.md, .txt, .json, .jsonld)
  if (isDirectData || parsed.hostname.endsWith('.github.io') || parsed.origin === location.origin) {
    onStatus?.('원문을 직접 요청하고 있습니다…');
    try {
      const res = await fetch(url, {
        signal: AbortSignal.any([signal, AbortSignal.timeout(25000)]),
        credentials: 'omit',
        cache: 'no-store',
        referrerPolicy: 'no-referrer',
      });
      if (res.ok) {
        const { raw, size } = await readStreamWithLimit(res, 4_200_000, signal);
        if (raw.trim()) {
          return {
            url,
            raw,
            size,
            format: detectFormat(raw, res.headers.get('content-type') || '', url),
            via: '직접 요청 (CORS)',
            fetchMs: Math.round(performance.now() - start),
            live: true,
          };
        }
      }
      errors.push(`직접 요청 HTTP ${res.status}`);
    } catch (e) {
      if (signal?.aborted) throw e;
      errors.push('직접 CORS 차단');
    }
  }

  if (serverBase() !== null) {
    try {
      onStatus?.('페이지 원문과 화면을 불러오고 있습니다…');
      const res = await fetch(serverBase() + '/api/fetch?url=' + encodeURIComponent(url), {
        signal: AbortSignal.any([signal, AbortSignal.timeout(18000)]),
        cache: 'no-store',
      });
      if (res.ok && (res.headers.get('content-type') || '').includes('json')) {
        const data = await res.json();
        if (data?.body && !isBlockedPage(data.body)) {
          return {
            url: data.url || url,
            raw: data.body,
            size: data.bytes || new TextEncoder().encode(data.body).length,
            format: detectFormat(data.body, data.contentType || '', url),
            via:
              'WebforAI Edge Proxy' +
              (data.charset && data.charset !== 'utf-8' ? ' · ' + data.charset.toUpperCase() + ' 변환' : '') +
              (data.frames?.length ? ' · 프레임 ' + data.frames.length + '개 포함' : ''),
            fetchMs: Math.round(performance.now() - start),
            live: true,
          };
        }
        errors.push('프록시 응답 차단 또는 비어 있음');
      } else {
        errors.push(`프록시 HTTP ${res.status}`);
      }
    } catch (e) {
      if (signal?.aborted) throw e;
      errors.push(e.name === 'TimeoutError' ? '프록시 시간 초과' : '프록시 연결 실패');
    }
  }

  // 3. Primary Client-Side Reader: Jina Reader (HTML format)
  try {
    onStatus?.('Jina Reader로 실시간 원문 HTML 수집 중...');
    const res = await fetch('https://r.jina.ai/' + url, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(40000)]),
      credentials: 'omit',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
      headers: { 'X-Return-Format': 'html' },
    });
    if (res.status === 429) {
      errors.push('Jina Reader 요청 한도(429)');
    } else if (res.ok) {
      const { raw, size } = await readStreamWithLimit(res, 4_200_000, signal);
      if (raw.trim() && !isBlockedPage(raw)) {
        const format = detectFormat(raw, res.headers.get('content-type') || '', url);
        return {
          url,
          raw,
          size,
          format,
          via: 'Jina Reader (실시간 HTML)',
          fetchMs: Math.round(performance.now() - start),
          live: true,
        };
      }
      errors.push('Jina 응답이 차단 또는 비어 있음');
    } else {
      errors.push(`Jina HTTP ${res.status}`);
    }
  } catch (e) {
    if (signal?.aborted) throw e;
    errors.push(e.name === 'TimeoutError' ? 'Jina 시간 초과' : 'Jina 연결 실패');
  }

  // 4. Fallback CORS proxy: AllOrigins Raw
  try {
    onStatus?.('보조 게이트웨이로 원문 HTML 재시도 중...');
    const res = await fetch('https://api.allorigins.win/raw?url=' + encodeURIComponent(url), {
      signal: AbortSignal.any([signal, AbortSignal.timeout(25000)]),
      credentials: 'omit',
      cache: 'no-store',
    });
    if (res.ok) {
      const { raw, size } = await readStreamWithLimit(res, 4_200_000, signal);
      if (raw.trim() && !isBlockedPage(raw)) {
        return {
          url,
          raw,
          size,
          format: detectFormat(raw, res.headers.get('content-type') || '', url),
          via: 'AllOrigins Gateway (실시간 HTML)',
          fetchMs: Math.round(performance.now() - start),
          live: true,
        };
      }
    }
    errors.push(`보조 게이트웨이 HTTP ${res.status}`);
  } catch (e) {
    if (signal?.aborted) throw e;
    errors.push('보조 게이트웨이 실패');
  }

  // 5. Fallback Jina Markdown (if HTML format rejected)
  try {
    onStatus?.('Jina Reader Markdown 모드로 재시도 중...');
    const res = await fetch('https://r.jina.ai/' + url, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(30000)]),
      credentials: 'omit',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
    });
    if (res.ok) {
      const { raw, size } = await readStreamWithLimit(res, 4_200_000, signal);
      if (raw.trim() && raw.includes('Markdown Content:') && !isBlockedPage(raw)) {
        return {
          url,
          raw,
          size,
          format: 'Markdown',
          via: 'Jina Reader (Markdown)',
          fetchMs: Math.round(performance.now() - start),
          live: true,
        };
      }
    }
  } catch (e) {
    if (signal?.aborted) throw e;
  }

  throw new Error(
    `실시간 페이지를 수집하지 못했습니다 (${errors.join(' · ')}). 공개 URL인지 확인하거나 예시 사이트를 선택해 보세요.`,
  );
}

// GitHub Pages has no functions. Both production sites use the same rendering service.
export function serverBase() {
  if (location.hostname === 'hoon7624g-web.github.io') return 'https://lenswalk-pro.vercel.app';
  return location.protocol.startsWith('http') ? '' : null;
}
const BLOCKED = '이 사이트가 자동 접속을 막아 화면을 열 수 없습니다.';
const categories = { heading: '제목', image: '이미지', control: '입력·버튼', link: '링크', text: '본문' };
// The server opens two pages at a time and refuses the next at once, without counting that visit.
// So this waits for a free place and asks again. A visitor's own limit is not retried.
const BUSY_WAITS = [2000, 3000, 4000, 5000];
const pause = (ms, signal) =>
  new Promise((resolve, reject) => {
    const stop = () => {
      clearTimeout(timer);
      reject(signal.reason);
    };
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', stop);
      resolve();
    }, ms);
    signal.addEventListener('abort', stop, { once: true });
  });
export async function askWhenFree(send, signal, onWait, waits = BUSY_WAITS) {
  for (let turn = 0; ; turn++) {
    const res = await send();
    const data = await res.json();
    if (res.status !== 429 || data?.error !== 'BUSY' || turn >= waits.length) return { res, data };
    signal.throwIfAborted();
    onWait?.();
    // Waiting visitors should not all come back at the same moment.
    await pause(waits[turn] * (0.8 + Math.random() * 0.4), signal);
  }
}

export async function captureWebsite(url, signal, onWait) {
  const source = new URL(url);
  if (/\.(?:md|json|jsonld|txt|xml|csv)$/i.test(source.pathname)) return { documentOnly: true };
  const base = serverBase();
  signal.throwIfAborted();
  if (base === null) return { error: '온라인 사이트에서 화면을 캡처할 수 있습니다.' };
  try {
    const send = () =>
      fetch(base + '/api/capture', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url }),
        signal: AbortSignal.any([signal, AbortSignal.timeout(34500)]),
        cache: 'no-store',
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
      });
    const { res, data } = await askWhenFree(send, signal, onWait);
    signal.throwIfAborted();
    if (res.status === 415) return { documentOnly: true };
    if (!res.ok || !data.scenes?.length) {
      return {
        ...(data.error === 'PAGE_BLOCKED' ? { blocked: true } : null),
        error:
          res.status === 429
            ? '캡처 요청이 많습니다. 잠시 후 다시 시도하세요.'
            : data.error === 'TIMEOUT'
              ? '화면을 불러오는 시간이 길어졌습니다.'
              : data.error === 'PAGE_BLOCKED'
                ? BLOCKED
                : data.error === 'PAGE_UNAVAILABLE'
                  ? '서버에서 이 화면을 열 수 없습니다.'
                  : '화면을 캡처하지 못했습니다.',
      };
    }
    // The picture shows the notice too, so neither it nor the text is used.
    if (isBlockedPage(data.renderedHtml)) return { blocked: true, error: BLOCKED };
    if (data.width !== 1280 || data.height !== 633 || data.scenes.length > 5) throw Error();
    const scenes = data.scenes.map(({ offset, jpeg, items }, index) => {
      if (typeof jpeg !== 'string' || !jpeg.startsWith('/9j/') || /[^a-zA-Z0-9/+=]/.test(jpeg)) throw Error();
      return {
        captured: true,
        index: index + 1,
        title: '페이지 캡처 ' + (index + 1) + ' / ' + data.scenes.length,
        statusNote: source.hostname + ' · ' + offset + 'px',
        offset,
        image: 'data:image/jpeg;base64,' + jpeg,
        width: data.width,
        height: data.height,
        visionTokens: 1105,
        items: items
          .filter((it) => it.box?.length === 4 && it.box.every(Number.isFinite))
          .map((it, i) => ({
            label: categories[it.type] || '화면 요소',
            type: it.type === 'image' ? 'object' : 'text',
            value: String(it.value).slice(0, 170),
            box: it.box,
            time: ((index + i / items.length) * 7.64) / data.scenes.length,
          })),
      };
    });
    // Decode before playback to avoid flashing empty frames on slower devices.
    await Promise.all(
      scenes.map(async (scene) => {
        const image = new Image();
        image.src = scene.image;
        await image.decode();
        if (image.naturalWidth !== scene.width || image.naturalHeight !== scene.height) throw Error();
      }),
    );
    signal.throwIfAborted();
    const renderedHtml =
      typeof data.renderedHtml === 'string' && data.renderedHtml.length <= 260000 ? data.renderedHtml : '';
    return { scenes, ...(renderedHtml ? { renderedHtml } : null) };
  } catch (error) {
    signal.throwIfAborted();
    return {
      error:
        error.name === 'TimeoutError' ? '캡처 대기 시간이 지났습니다.' : '캡처 서버에 연결하지 못했습니다.',
    };
  }
}

function visibleTextLength(html) {
  return String(html || '')
    .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<svg[\s\S]*?<\/svg>|<!--[\s\S]*?-->/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim().length;
}

export function needsRenderedFallback(doc) {
  if (!doc || doc.format !== 'HTML') return false;
  const raw = String(doc.raw || '');
  const len = visibleTextLength(raw);
  if (len < 180) return true;
  return len < 420 && /(?:id=["'](?:root|app|__next|__nuxt)["']|자바스크립트|enable javascript)/i.test(raw);
}

async function fetchAuxiliaryText(url, signal) {
  const timeout = AbortSignal.any([signal, AbortSignal.timeout(4500)]);
  const parsed = new URL(url);
  if (parsed.origin === location.origin || parsed.hostname.endsWith('.github.io')) {
    const res = await fetch(url, { signal: timeout, credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer' });
    return res.ok ? await res.text() : null;
  }
  if (serverBase() !== null) {
    const res = await fetch(serverBase() + '/api/fetch?url=' + encodeURIComponent(url), {
      signal: timeout,
      cache: 'no-store',
    });
    if (res.ok && (res.headers.get('content-type') || '').includes('json')) {
      const data = await res.json();
      return typeof data?.body === 'string' ? data.body : null;
    }
  }
  return null;
}

// What the browser drew stands in for a page that sent almost no text of its own. A page that could not
// be read directly says nothing about its scripts, so only the first case is marked.
export function renderedDocument(first, renderedHtml, url) {
  if (!renderedHtml || (first && !needsRenderedFallback(first))) return first;
  const drawn = visibleTextLength(renderedHtml);
  if (first ? drawn <= visibleTextLength(first.raw) + 120 : drawn < 40) return first;
  return {
    url: first?.url || url,
    raw: renderedHtml,
    size: new TextEncoder().encode(renderedHtml).length,
    format: 'HTML',
    via: 'WebforAI Chromium DOM (JS 렌더링 폴백)',
    fetchMs: first?.fetchMs || 0,
    live: true,
    ...(first && { renderedFallback: true }),
  };
}

// `early` is told as soon as the page can be read on its own. The picture of the screen comes later.
export async function collectComparison(url, other, signal, progress, existing = null, early = null) {
  const stop = new AbortController();
  const shared = AbortSignal.any([signal, stop.signal]);
  let ready = false;
  const waiting = () => progress?.('다른 화면을 캡처하고 있어 순서를 기다리고 있습니다…');
  const capture = captureWebsite(url, shared, waiting).then((value) => {
    ready = true;
    return value;
  });
  const crawlerProbe = existing?.crawler
    ? Promise.resolve(existing.crawler)
    : probeSiteCrawlers(url, shared, fetchAuxiliaryText).catch(() => null);
  const docs = (async () => {
    let first = existing;
    let firstError = null;
    if (!first) {
      try {
        first = await fetchLiveDocument(url, shared, progress);
      } catch (e) {
        if (signal.aborted) throw e;
        firstError = e;
      }
    }
    shared.throwIfAborted();
    const second = other === url ? first : other ? await fetchLiveDocument(other, shared, progress) : null;
    if (first && (!first.raw.trim() || (second && !second.raw.trim()))) {
      throw new Error('읽을 수 있는 본문이 없습니다.');
    }
    if (early && first && !second && !needsRenderedFallback(first)) {
      early(first, crawlerProbe);
      return { first, second, firstError };
    }
    if (!ready) progress(first ? '원문 수집 완료 · 실제 웹 화면을 캡처하고 있습니다…' : 'JS 렌더링 화면에서 원문을 확인하고 있습니다…');
    return { first, second, firstError };
  })();
  try {
    const [{ first: fetchedFirst, second, firstError }, shot, crawler] = await Promise.all([docs, capture, crawlerProbe]);
    shared.throwIfAborted();
    const first = renderedDocument(fetchedFirst, shot.renderedHtml, url);
    if (shot.blocked && !existing && (!first || needsRenderedFallback(first)))
      throw new Error('이 사이트가 자동 접속을 막아 내용을 읽지 못했습니다. 다른 공개 페이지 주소를 넣어 보세요.');
    if (!first) throw firstError || new Error('실시간 페이지를 수집하지 못했습니다.');
    if (crawler) first.crawler = crawler;
    return { first, second, shot };
  } finally {
    stop.abort();
  }
}
