import { investigate, LIMITS } from '../js/engine/research.js';
import { allowSite, validate } from './public-web.js';

const text = (value, max) => typeof value === 'string' && value.trim().length > 0 && value.length <= max;

// Vercel sets these headers itself, so a visitor cannot choose their value.
const visitorOf = (req) =>
  String(req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || 'unknown').split(',')[0].trim();

// `connect` returns a function that sends one request to Claude, or null when no key is set.
export function createResearchApi({ connect, quota, timeLimit = 100_000 }) {
  return async function handler(req, res) {
    res.setHeader('Cache-Control', 'private, no-store');
    if (!allowSite(req, res)) return res.status(403).end();
    if (req.method === 'OPTIONS') {
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
      return res.status(204).end();
    }
    const send = connect();
    if (req.method === 'GET') return res.status(200).json({ ready: !!send });
    if (req.method !== 'POST') return res.status(405).json({ error: 'POST_REQUIRED' });
    // Browsers always name the page a POST comes from. This call costs money, so it has to be ours.
    if (!req.headers.origin) return res.status(403).end();
    if (!/^application\/json\b/i.test(req.headers['content-type'] || '')) return res.status(415).end();
    const { name, url: address, known } = req.body || {};
    if (
      !text(name, LIMITS.name) ||
      !text(address, 4096) ||
      !URL.canParse(address) ||
      typeof known !== 'string' ||
      known.length > LIMITS.known
    )
      return res.status(400).json({ error: 'INVALID_REQUEST' });
    const url = new URL(address);
    try {
      validate(url);
    } catch {
      return res.status(403).json({ error: 'PUBLIC_ONLY' });
    }
    if (!send) return res.status(503).json({ error: 'NOT_READY' });
    const ticket = quota.take(visitorOf(req));
    if (ticket.refused) return res.status(429).json({ error: ticket.refused });
    const signal = AbortSignal.timeout(timeLimit);
    try {
      const { questions, facts } = await investigate({
        name: name.trim(),
        url: url.href,
        known,
        turns: 2,
        send: (body) => send(body, signal),
      });
      return res.status(200).json({ questions, facts });
    } catch (e) {
      const [status, error] = signal.aborted
        ? [504, 'TIMEOUT']
        : e.code === 'REFUSED' || e.code === 'SEARCH_FAILED'
          ? [502, e.code]
          : [400, 401, 402, 403, 404].includes(e.status)
            ? [502, 'KEY_PROBLEM']
            : e.status === 429 || e.status === 529
              ? [503, 'BUSY']
              : [502, 'FAILED'];
      // The message can quote the request, so only the codes are logged.
      console.error('Research error', error, e.status || '', e.type || e.name, e.errorCode || '');
      return res.status(status).json({ error });
    } finally {
      ticket.done();
    }
  };
}
