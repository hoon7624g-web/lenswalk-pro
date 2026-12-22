// Same-origin document reader for the Vercel deployment.
import { validate, publicLookup, failure, allowSite, fromReader, ownApi, fromOwnBrowser, visitorOf, READER_MARK } from '../lib/public-web.js';
import { createQuota } from '../lib/quota.js';
import { isFrameset, frameSources, mergeFrames } from '../lib/frames.js';
import { decodeText } from '../js/engine/charset.js';
import { get as httpGet } from 'node:http';
import { get as httpsGet } from 'node:https';

async function readDocument(url, signal, ownHost, redirects = 0) {
  validate(url);
  if (ownApi(url, ownHost)) throw failure(403, 'This address cannot be read');
  const get = url.protocol === 'https:' ? httpsGet : httpGet;
  const response = await new Promise((resolve, reject) => {
    get(url, {
      signal, agent: false, family: 4, lookup: publicLookup,
      headers: {
        ...READER_MARK,
        'User-Agent': 'Mozilla/5.0 (compatible; LenswalkPro-WebforAI/2.0; +https://webforai.kr)',
        Accept: 'text/html,application/xhtml+xml,application/json,text/markdown,text/plain;q=0.9',
        'Accept-Language': 'ko-KR,ko;q=0.9,en-US;q=0.8,en;q=0.7',
        'Accept-Encoding': 'identity',
      },
    }, resolve).once('error', reject);
  });
  const { statusCode, headers } = response;
  if ([301, 302, 303, 307, 308].includes(statusCode) && headers.location) {
    response.destroy();
    if (redirects >= 4) throw failure(502, 'Too many redirects');
    return readDocument(new URL(headers.location, url), signal, ownHost, redirects + 1);
  }
  if (statusCode < 200 || statusCode >= 300) {
    response.destroy();
    throw failure(502, 'Upstream returned HTTP ' + statusCode);
  }
  const contentType = headers['content-type'] || 'text/html';
  if (!/^(text\/|application\/(?:json|ld\+json|xhtml\+xml|xml|markdown)\b)/i.test(contentType)) {
    response.destroy();
    throw failure(415, 'Expected a text document');
  }
  const chunks = [];
  let bytes = 0;
  for await (const chunk of response) {
    bytes += chunk.length;
    if (bytes > 4_000_000) throw failure(413, 'Document exceeds 4 MB limit');
    chunks.push(chunk);
  }
  const { text, charset } = decodeText(Buffer.concat(chunks), contentType);
  return { url: url.href, contentType, bytes, charset, body: text };
}

// Read a frameset together with its framed pages. A frame that fails is left out.
async function readPage(url, signal, ownHost) {
  const payload = await readDocument(url, signal, ownHost);
  const isHtml = /^(?:text\/html|application\/xhtml\+xml)\b/i.test(payload.contentType);
  if (isHtml && isFrameset(payload.body)) {
    const frames = [];
    for (const src of frameSources(payload.body, payload.url)) {
      try {
        frames.push(await readDocument(new URL(src), signal, ownHost));
      } catch (err) {
        if (signal.aborted) throw err;
      }
    }
    payload.body = mergeFrames(payload.body, frames.map((frame) => frame.body));
    payload.bytes += frames.reduce((sum, frame) => sum + frame.bytes, 0);
    payload.frames = frames.map((frame) => frame.url);
  }
  if (Buffer.byteLength(JSON.stringify(payload)) > 4_400_000) throw failure(413, 'Encoded response too large');
  return payload;
}

const defaultQuota = createQuota({ perVisitor: 120, perDay: 2000, together: 12 });

export function createFetchApi({ quota = defaultQuota } = {}) {
  return async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    if (!allowSite(req, res)) return res.status(403).end();
    if (fromReader(req)) return res.status(508).json({ error: 'Nested request' });
    if (req.method !== 'GET') return res.status(405).json({ error: 'Expected GET' });
    if (!fromOwnBrowser(req, true)) return res.status(403).end();
    const raw = req.query?.url;
    if (typeof raw !== 'string' || raw.length > 4096 || !URL.canParse(raw)) {
      return res.status(400).json({ error: 'Invalid URL' });
    }
    const ticket = quota.take(visitorOf(req));
    if (ticket.refused) return res.status(429).json({ error: ticket.refused });
    try {
      const payload = await readPage(new URL(raw), AbortSignal.timeout(15000), req.headers?.host);
      return res.status(200).json(payload);
    } catch (err) {
      return res.status(err.httpStatus || 502).json({ error: err.httpStatus ? err.message : 'Upstream fetch failed' });
    } finally {
      ticket.done();
    }
  };
}

export default createFetchApi();
