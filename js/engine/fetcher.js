// Multi-fallback live document & visual pageshot fetcher.
// Supports Vercel serverless /api/fetch (auto-detected), direct CORS data files,
// Jina Reader (HTML/Markdown/Pageshot), and AllOrigins fallback.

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
    !u.hostname.includes('.') ||
    /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.)/i.test(u.hostname) ||
    /(\.local|\.localhost|\.internal|\.lan|\.home|\d|\.)$/i.test(u.hostname)
  ) {
    throw new Error('공개 도메인의 HTTP 또는 HTTPS 주소만 입력할 수 있습니다.');
  }
  for (const k of u.searchParams.keys()) {
    if (/token|password|auth|session|secret|signature|api[-_]?key/i.test(k)) {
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

function isBlockedPage(raw) {
  return /<title[^>]*>\s*(just a moment|access denied|403 forbidden|404 not found|attention required|cloudflare)/i.test(
    raw.slice(0, 4000),
  );
}

async function readStreamWithLimit(res, maxBytes, signal) {
  if (!res.body) {
    const txt = await res.text();
    const bytes = new TextEncoder().encode(txt).length;
    if (bytes > maxBytes) throw new Error('문서 크기가 4.2 MB 한도를 초과했습니다.');
    return { raw: txt, size: bytes };
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let raw = '';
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
    raw += decoder.decode(value, { stream: true });
  }
  raw += decoder.decode();
  return { raw, size };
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

  // 2. Optional Vercel Serverless Proxy (/api/fetch) if available on same origin
  if (
    location.protocol.startsWith('http') &&
    !/github\.io$/i.test(location.hostname) &&
    !['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)
  ) {
    try {
      onStatus?.('서버 프록시(/api/fetch)로 원문 HTML 수집 중...');
      const res = await fetch('/api/fetch?url=' + encodeURIComponent(url), {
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
            via: 'WebforAI Edge Proxy',
            fetchMs: Math.round(performance.now() - start),
            live: true,
          };
        }
      }
    } catch (e) {
      if (signal?.aborted) throw e;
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
      if (raw.trim() && raw.includes('Markdown Content:')) {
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
    `실시간 페이지를 수집하지 못했습니다 (${errors.join(' · ')}). 공개 URL인지 확인하거나 예시 사이트을 선택해 보세요.`,
  );
}

export async function fetchLiveScreenshot(url, signal, onStatus) {
  const start = performance.now();
  // Try Jina Pageshot first (full-page capture)
  try {
    onStatus?.('전체 화면 렌더링 캡처 중 (Jina Pageshot)...');
    const res = await fetch('https://r.jina.ai/' + url, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(45000)]),
      credentials: 'omit',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
      headers: { 'X-Return-Format': 'pageshot' },
    });
    if (res.ok) {
      const ct = res.headers.get('content-type') || '';
      if (/^image\/(png|jpeg|webp)/i.test(ct)) {
        const blob = await res.blob();
        if (blob.size > 2000) {
          return {
            blob,
            bytes: blob.size,
            via: 'Jina Pageshot (전체 페이지)',
            ms: Math.round(performance.now() - start),
          };
        }
      }
    }
  } catch (e) {
    if (signal?.aborted) throw e;
  }

  // Fallback: Microlink screenshot API
  try {
    onStatus?.('보조 스크린샷 엔진으로 화면 촬영 중 (Microlink)...');
    const metaRes = await fetch(
      'https://api.microlink.io/?url=' + encodeURIComponent(url) + '&screenshot=true&fullPage=true',
      { signal: AbortSignal.any([signal, AbortSignal.timeout(30000)]) },
    );
    if (metaRes.ok) {
      const json = await metaRes.json();
      const shotUrl = json?.data?.screenshot?.url;
      if (shotUrl) {
        const imgRes = await fetch(shotUrl, {
          signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]),
        });
        if (imgRes.ok) {
          const blob = await imgRes.blob();
          return {
            blob,
            bytes: blob.size,
            via: 'Microlink Capture',
            ms: Math.round(performance.now() - start),
          };
        }
      }
    }
  } catch (e) {
    if (signal?.aborted) throw e;
  }

  throw new Error('실시간 화면 캡처에 실패했습니다 (사이트 봇 차단 또는 캡처 서비스 한도).');
}
