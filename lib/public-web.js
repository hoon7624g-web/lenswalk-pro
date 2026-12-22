import { lookup } from 'node:dns';
import { BlockList, isIP } from 'node:net';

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

const SENSITIVE_PARAM =
  /(?:^|[-_.])(?:token|password|passwd|auth|session|secret|signature|api[-_]?key)(?:$|[-_.])|(?:token|password|secret|signature|api[-_]?key|session[-_]?id)$/i;

function validate(url) {
  if (!['https:', 'http:'].includes(url.protocol) || url.port || url.username || url.password ||
      isIP(url.hostname) || !/^[a-z0-9.-]+\.(?:[a-z]{2,}|xn--[a-z0-9]{2,})$/i.test(url.hostname) ||
      /\.(local|localhost|internal|lan|home)$/i.test(url.hostname)) throw blocked();
  for (const key of url.searchParams.keys()) {
    if (SENSITIVE_PARAM.test(key)) throw blocked();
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

export { validate, publicLookup, failure };

// The readers must never read themselves: one page could then start many nested requests.
// Every outgoing request carries this mark, so it is recognised under any of our addresses.
export const READER_MARK = { 'X-Lenswalk-Reader': '1' };
export const fromReader = (req) => !!req.headers?.['x-lenswalk-reader'];
export const ownApi = (url, ownHost) =>
  (url.host === 'lenswalk-pro.vercel.app' || url.host === ownHost) && url.pathname.startsWith('/api/');

// Vercel sets these headers itself, so a visitor cannot choose their value.
export const visitorOf = (req) =>
  String(req.headers?.['x-real-ip'] || req.headers?.['x-forwarded-for'] || 'unknown').split(',')[0].trim();

// Browsers always send Origin on POST and on cross-origin GET, and send Sec-Fetch-Site: same-origin
// on same-origin GET. Reject requests that have neither (such as unauthenticated scripts).
export function fromOwnBrowser(req, allowSameOriginGet = false) {
  if (req.headers?.origin) return true;
  if (allowSameOriginGet && req.headers?.['sec-fetch-site'] === 'same-origin') return true;
  return false;
}

// Allow the static Pages site to use the same APIs as the Vercel deployment.
export function allowSite(req, res) {
  const origin = req.headers?.origin;
  res.setHeader('Vary', 'Origin');
  if (!origin) return true;
  if (origin !== 'https://hoon7624g-web.github.io' &&
      origin !== 'https://lenswalk-pro.vercel.app' &&
      origin !== 'https://' + req.headers.host) return false;
  res.setHeader('Access-Control-Allow-Origin', origin);
  return true;
}
