import { allowSite, validate, fromOwnBrowser, visitorOf } from './public-web.js';

// HTTP boundary for /api/capture, kept free of browser dependencies so unit tests run without Chromium.
export function createCaptureApi({ quota, capture }) {
  return async function handler(req, res) {
    res.setHeader('Cache-Control', 'private, no-store');
    if (!allowSite(req, res)) return res.status(403).end();
    if (req.method === 'OPTIONS') {
      res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
      return res.status(204).end();
    }
    if (req.method !== 'POST') return res.status(405).json({ error: 'POST_REQUIRED' });
    if (!fromOwnBrowser(req, false)) return res.status(403).end();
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
    const ticket = quota.take(visitorOf(req));
    if (ticket.refused) return res.status(429).json({ error: ticket.refused });
    try {
      const result = await capture(url, req.headers.host);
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
      ticket.done();
    }
  };
}
