// Optional Vercel Serverless Proxy for CORS-free live page fetching.
// Automatically detected by js/engine/fetcher.js when hosted on Vercel;
// static hosts (e.g., GitHub Pages) gracefully fall back to Jina Reader + public proxies.
export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  if (req.method === 'OPTIONS') return res.status(200).end();

  const rawUrl = String(req.query?.url || '').trim();
  if (!rawUrl) return res.status(400).json({ error: 'Missing url parameter' });

  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return res.status(400).json({ error: 'Invalid URL' });
  }
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    return res.status(400).json({ error: 'Unsupported protocol' });
  }
  const host = parsed.hostname.toLowerCase();
  if (
    !host.includes('.') ||
    /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.)/.test(host) ||
    /(\.local|\.localhost|\.internal|\.lan|\.home)$/i.test(host)
  ) {
    return res.status(403).json({ error: 'Private network addresses are blocked' });
  }

  try {
    const upstream = await fetch(parsed.href, {
      redirect: 'follow',
      signal: AbortSignal.timeout(20000),
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; LenswalkPro-WebforAI/2.0; +https://webforai.kr)',
        'Accept': 'text/html,application/xhtml+xml,application/json,text/markdown,text/plain;q=0.9,*/*;q=0.8',
        'Accept-Language': 'ko-KR,ko;q=0.9,en-US;q=0.8,en;q=0.7',
      },
    });
    if (!upstream.ok) {
      return res.status(upstream.status).json({ error: `Upstream returned HTTP ${upstream.status}` });
    }
    const text = await upstream.text();
    if (text.length > 4_000_000) {
      return res.status(413).json({ error: 'Document exceeds 4 MB limit' });
    }
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json({
      url: upstream.url || parsed.href,
      contentType: upstream.headers.get('content-type') || 'text/html',
      bytes: Buffer.byteLength(text, 'utf8'),
      body: text,
    });
  } catch (err) {
    return res.status(502).json({ error: err?.message || 'Upstream fetch failed' });
  }
}
