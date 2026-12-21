// Same-origin document reader for the Vercel deployment.
import { lookup } from 'node:dns';
import { BlockList, isIP } from 'node:net';
import { get as httpGet } from 'node:http';
import { get as httpsGet } from 'node:https';

const reserved = new BlockList();
for (const cidr of [
  '0.0.0.0/8', '10.0.0.0/8', '100.64.0.0/10', '127.0.0.0/8', '169.254.0.0/16',
  '172.16.0.0/12', '192.0.0.0/24', '192.0.2.0/24', '192.88.99.0/24', '192.168.0.0/16',
  '198.18.0.0/15', '198.51.100.0/24', '203.0.113.0/24', '224.0.0.0/4', '240.0.0.0/4',
]) {
  const [subnet, prefix] = cidr.split('/');
  reserved.addSubnet(subnet, Number(prefix));
}

const failure = (code, message) => Object.assign(new Error(message), { httpStatus: code });
const blocked = () => failure(403, 'Only public web domains are allowed');

function validate(url) {
  if (!['https:', 'http:'].includes(url.protocol) || url.port || url.username || url.password ||
      isIP(url.hostname) || !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(url.hostname) ||
      /\.(local|localhost|internal|lan|home)$/i.test(url.hostname)) throw blocked();
  for (const key of url.searchParams.keys()) {
    if (/token|password|auth|session|secret|signature|api[-_]?key/i.test(key)) throw blocked();
  }
  url.hash = '';
}

// Resolve once per connection and give the socket only a validated public IPv4.
function publicLookup(host, options, callback) {
  lookup(host, { family: 4 }, (error, address) => {
    if (error) return callback(error);
    if (isIP(address) !== 4 || reserved.check(address)) return callback(blocked());
    if (options.all) return callback(null, [{ address, family: 4 }]);
    callback(null, address, 4);
  });
}

async function readDocument(url, signal, redirects = 0) {
  validate(url);
  const get = url.protocol === 'https:' ? httpsGet : httpGet;
  const response = await new Promise((resolve, reject) => {
    get(url, {
      signal, agent: false, family: 4, lookup: publicLookup,
      headers: {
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
    return readDocument(new URL(headers.location, url), signal, redirects + 1);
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
  const payload = { url: url.href, contentType, bytes, body: Buffer.concat(chunks).toString('utf8') };
  if (Buffer.byteLength(JSON.stringify(payload)) > 4_400_000) throw failure(413, 'Encoded response too large');
  return payload;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  if (req.method !== 'GET') return res.status(405).json({ error: 'Expected GET' });
  const raw = req.query?.url;
  if (typeof raw !== 'string' || raw.length > 4096 || !URL.canParse(raw)) {
    return res.status(400).json({ error: 'Invalid URL' });
  }
  try {
    const payload = await readDocument(new URL(raw), AbortSignal.timeout(15000));
    return res.status(200).json(payload);
  } catch (err) {
    return res.status(err.httpStatus || 502).json({ error: err.httpStatus ? err.message : 'Upstream fetch failed' });
  }
}
