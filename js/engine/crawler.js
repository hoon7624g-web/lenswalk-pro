// Live AI crawler policy & auxiliary discovery file auditor (robots.txt, llms.txt, sitemap.xml).
// Strictly deterministic, RFC 9309 longest-match robots.txt evaluation.

// A search bot decides whether AI search can read a page. A training bot only decides whether
// the text may be used for models, so blocking one never hides the page from search.
//   OpenAI     https://developers.openai.com/api/docs/bots
//   Anthropic  https://support.claude.com/en/articles/8896518
//   Google     https://developers.google.com/crawling/docs/google-extended
export const AI_BOTS = [
  { name: 'OAI-SearchBot', label: 'ChatGPT 검색', role: 'search' },
  { name: 'Googlebot', label: 'Google 검색·AI 개요', role: 'search' },
  { name: 'Claude-SearchBot', label: 'Claude 검색', role: 'search' },
  { name: 'PerplexityBot', label: 'Perplexity 검색', role: 'search' },
  { name: 'Yeti', label: '네이버 검색', role: 'search' },
  { name: 'GPTBot', label: 'OpenAI 모델 학습', role: 'training' },
  { name: 'ClaudeBot', label: 'Anthropic 모델 학습', role: 'training' },
  { name: 'Google-Extended', label: 'Gemini 학습·근거 사용', role: 'training' },
];

// Records saved before bots had roles are read by name.
export function botsByRole(crawler) {
  const blocked = new Set(crawler?.blockedBots || []);
  const list = crawler?.bots?.length
    ? crawler.bots
    : [...blocked, ...(crawler?.allowedBots || [])].map((name) => ({ name, allowed: !blocked.has(name) }));
  const bots = list.map((b) => {
    const known = AI_BOTS.find((x) => x.name === b.name);
    return { ...b, label: known?.label || b.label || b.name, role: known?.role || b.role || 'search' };
  });
  const search = bots.filter((b) => b.role === 'search');
  const training = bots.filter((b) => b.role === 'training');
  return {
    search,
    training,
    blockedSearch: search.filter((b) => !b.allowed),
    blockedTraining: training.filter((b) => !b.allowed),
  };
}

const LOOKS_HTML = /^\s*(?:<!doctype\s+html|<html[\s>]|<head[\s>]|<body[\s>])/i;

function matchRule(pattern, path) {
  if (!pattern) return -1;
  const anchored = pattern.endsWith('$');
  const raw = anchored ? pattern.slice(0, -1) : pattern;
  const escaped = raw.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
  const re = new RegExp('^' + escaped + (anchored ? '$' : ''));
  return re.test(path) ? raw.length : -1;
}

export function parseRobotsTxt(text, targetPath = '/') {
  const path = String(targetPath || '/').startsWith('/') ? String(targetPath || '/') : '/' + targetPath;
  if (!text || LOOKS_HTML.test(text.slice(0, 600))) {
    return {
      hasRobots: false,
      targetPath: path,
      sitemaps: [],
      bots: AI_BOTS.map((b) => ({ ...b, allowed: true, rule: 'robots.txt 없음' })),
      blockedBots: [],
      allowedBots: AI_BOTS.map((b) => b.name),
    };
  }

  const groups = [];
  const sitemaps = [];
  let current = null;
  let sawRule = false;

  for (const rawLine of String(text).split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, '').trim();
    if (!line) continue;
    const colon = line.indexOf(':');
    if (colon <= 0) continue;
    const key = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();

    if (key === 'sitemap') {
      if (/^https?:\/\//i.test(value) && !sitemaps.includes(value)) sitemaps.push(value);
      continue;
    }
    if (key === 'user-agent') {
      if (!current || sawRule) {
        current = { agents: [], rules: [] };
        groups.push(current);
        sawRule = false;
      }
      if (value) current.agents.push(value.toLowerCase());
      continue;
    }
    if ((key === 'allow' || key === 'disallow') && current) {
      sawRule = true;
      if (key === 'disallow' && !value) {
        current.rules.push({ allow: true, pattern: '/', raw: 'Disallow:' });
      } else if (value) {
        current.rules.push({ allow: key === 'allow', pattern: value, raw: `${key === 'allow' ? 'Allow' : 'Disallow'}: ${value}` });
      }
    }
  }

  const evaluateBot = (bot) => {
    const lower = bot.name.toLowerCase();
    const specific = groups.filter((g) => g.agents.includes(lower));
    const applicable = specific.length ? specific : groups.filter((g) => g.agents.includes('*'));
    let best = null;
    for (const g of applicable) {
      for (const rule of g.rules) {
        const len = matchRule(rule.pattern, path);
        if (len < 0) continue;
        if (!best || len > best.len || (len === best.len && rule.allow && !best.allow)) {
          best = { allow: rule.allow, len, raw: rule.raw, scope: specific.length ? bot.name : '*' };
        }
      }
    }
    const allowed = best ? best.allow : true;
    return {
      ...bot,
      allowed,
      rule: best ? `${best.scope} (${best.raw})` : '기본 허용',
    };
  };

  const bots = AI_BOTS.map(evaluateBot);
  return {
    hasRobots: true,
    targetPath: path,
    sitemaps,
    bots,
    blockedBots: bots.filter((b) => !b.allowed).map((b) => b.name),
    allowedBots: bots.filter((b) => b.allowed).map((b) => b.name),
  };
}

export async function probeSiteCrawlers(url, signal, fetchText) {
  if (!URL.canParse(url)) return null;
  const u = new URL(url);
  const origin = u.origin;
  const targetPath = u.pathname + u.search;
  const safe = async (target) => {
    try {
      return await fetchText(target, signal);
    } catch {
      return null;
    }
  };
  const [robotsRaw, llmsRaw, sitemapRaw] = await Promise.all([
    safe(origin + '/robots.txt'),
    safe(origin + '/llms.txt'),
    safe(origin + '/sitemap.xml'),
  ]);
  const parsed = parseRobotsTxt(robotsRaw, targetPath);
  const hasLlms = Boolean(llmsRaw && llmsRaw.trim().length >= 20 && !LOOKS_HTML.test(llmsRaw.slice(0, 600)));
  const hasSitemapXml = Boolean(sitemapRaw && /<(?:urlset|sitemapindex)\b/i.test(sitemapRaw.slice(0, 2000)));
  return {
    origin,
    checkedAt: new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' }),
    ...parsed,
    hasLlms,
    hasSitemap: parsed.sitemaps.length > 0 || hasSitemapXml,
  };
}
