// Document B as a web page: standalone, zero-JS wiki-style HTML whose text,
// KPI summary cards, table of contents, per-row source links and FAQ accordions
// all work natively without running any script. "For Agent" restyles the same text and shows
// the one JSON-LD block of the page, so the file never holds its content twice.
import { hostOf, pagesToo, sameSite } from './external.js?v=lens6';
import { detectSimilarItemCollisions, extractStructuredRules, stableFactId } from './whitepaper.js?v=lens6';

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const link = (url, name = '', cls = '') =>
  /^https?:\/\//i.test(url)
    ? `<a${cls ? ` class="${cls}"` : ''} href="${esc(url)}" rel="noopener noreferrer">${esc(name || hostOf(url) || url)}</a>`
    : esc(url);

const shortPath = (url) => {
  try {
    const p = new URL(url).pathname;
    return p && p !== '/' ? (p.length > 26 ? '…' + p.slice(-24) : p) : hostOf(url);
  } catch {
    return hostOf(url) || url;
  }
};

const clip = (s, max = 34) => {
  const t = String(s || '').replace(/\s+/g, ' ').trim();
  return t.length > max ? t.slice(0, max - 1) + '…' : t;
};

function split(item) {
  if (item.label) return [item.label, item.text];
  const at = item.text.indexOf(' · ');
  return at > 0 && at <= 32 ? [item.text.slice(0, at), item.text.slice(at + 3)] : ['', item.text];
}

// All meal services go on one card, so lunch hours are never read as the only opening hours.
// '점심시간 13:00-14:00' is a break, not a service.
const MEAL_ROW = /^(조식|아침|브런치|점심|중식|런치|저녁|석식|디너)(?!\s*(?:시간|휴게|휴진|휴무))\s*(?:·\s*)?(.*)$/;
function mealHours(operations) {
  const rows = [];
  for (const { text } of operations || []) {
    const [, meal, rest] = String(text || '').match(MEAL_ROW) || [];
    const at = rest?.match(/^(.*?)(\d{1,2}:\d{2}\s*[-~–]\s*\d{1,2}:\d{2})/);
    if (!at) continue;
    const day = at[1].replace(/[\s|·:]+/g, ' ').trim();
    const row = { meal, day, hours: at[2].replace(/\s+/g, '') };
    if (!rows.some((r) => r.meal === row.meal && r.day === row.day && r.hours === row.hours)) rows.push(row);
  }
  if (!rows.length) return '';
  const daily = rows.every((r) => r.day === '매일');
  return (daily ? '매일 ' : '') + rows.map((r) => [r.meal, daily ? '' : r.day, r.hours].filter(Boolean).join(' ')).join(' · ');
}

function buildKpis(profile, totalFacts, qaCount, sourceCount, conflictCount) {
  const cards = [];
  const push = (label, value, max = 32) => {
    const v = clip(value, max);
    if (v && !cards.some((c) => c.label === label)) cards.push({ label, value: v });
  };
  if (profile.directPhone) push('대표 연락처', profile.directPhone);
  if (profile.location) push('위치', profile.location);
  const cap = String(profile.capacity || '');
  const capOwnPhone = profile.directPhone?.replace(/\D/g, '') || '';
  const capOtherPhone = (cap.match(/(?:\+82[-.\s]?\d{1,2}|0\d{1,2})[-.\s]\d{3,4}[-.\s]\d{4}/) || [''])[0].replace(/\D/g, '');
  if (cap && (!capOtherPhone || !capOwnPhone || capOtherPhone === capOwnPhone)) {
    const cleanCap = cap.length <= 28 ? cap : (cap.match(/(?:총\s*)?\d[\d,]*\s*(?:석|명|실|세대|개)(?:\s*\([^)]{1,18}\))?/) || [''])[0];
    if (cleanCap) push('수용 규모', cleanCap);
  }
  if (profile.price) push('주요 요금', profile.price.replace(/^(?:상품가격|요금|가격)\s*·\s*/, ''));
  if (profile.operations?.[0]?.text && cards.length < 4) {
    const usual = profile.operations.filter((o) => !o.term);
    const meals = mealHours(usual.length ? usual : profile.operations);
    if (meals) push('운영시간', meals, Infinity);
    else push('운영 안내', profile.operations[0].text.replaceAll(' | ', ' · '));
  }
  if (qaCount > 0 && cards.length < 4) push('자주 묻는 질문', `${qaCount}문항`);
  push('정리된 사실', `${totalFacts}건 · 출처 ${sourceCount}곳`);
  if (conflictCount > 0 && cards.length < 5) push('출처 상충 감지', `${conflictCount}건 (공식 우선)`);
  return cards.slice(0, 4);
}

function facts(items, defaultSource, counter, ctx = {}) {
  const { entityName = '', checkedAt = '', atomic = false, origin = 'official_page' } = ctx;
  const shortEntity = clip(entityName, 22);
  const body = items
    .map((item) => {
      const id = `fact-${++counter.n}`;
      const [name, value] = split(item);
      const fid = item.factId || stableFactId(entityName, name, value, item.source ? (item.source.same ? 'same_site' : 'external') : origin);
      const badge = item.conflict
        ? ' <span class="conflict">상충 · 공식 우선</span>'
        : item.reviewStatus === 'approved' || item.reviewStatus === 'conflict_resolved'
          ? ' <span class="approved">담당자 확정</span>'
          : '';
      const src = item.source || defaultSource;
      const srcLabel = src?.label || (src?.same ? shortPath(src.url) : hostOf(src?.url || '')) || '공식 원문';
      const srcLink = src?.url ? link(src.url, srcLabel + ' ↗', 'src-chip') : `<span class="src-chip">${esc(srcLabel)}</span>`;
      const anchor = `<a class="row-anchor" href="#${id}" target="_self" aria-label="항목 링크">#</a>`;
      // Whitepaper Ch. 4: self-contained chunk context (entity · check date) on core/rule facts.
      const dateStr = item.reviewedAt || src?.checkedAt || checkedAt || '';
      const atomicParts = [];
      if (atomic && shortEntity && !String(value).includes(shortEntity.slice(0, 6))) atomicParts.push(shortEntity);
      if (atomic && dateStr) atomicParts.push(`${dateStr} 확인`);
      const atomicTag = atomicParts.length ? `<span class="fact-atomic">${esc(atomicParts.join(' · '))}</span>` : '';
      return `<div class="fact-row${item.conflict ? ' is-conflict' : ''}" id="${id}" data-fact-id="${esc(fid)}">${
        name ? `<dt>${esc(name)}</dt>` : '<dt class="empty">안내</dt>'
      }<dd class="fact-val">${esc(value)}${badge}${
        item.on?.length ? ` <small class="also">같은 안내: ${esc(pagesToo(item))}</small>` : ''
      }${atomicTag}</dd><dd class="fact-src">${srcLink}${anchor}</dd></div>`;
    })
    .join('\n');
  return body ? `<dl class="fact-list">\n${body}\n</dl>` : '';
}

const pageLink = ({ url, title }) => link(url, title || shortPath(url));

// An answer taken from other pages names every page it relies on.
const answers = (items, openLimit = 6) =>
  items
    .map(({ qa, source }, idx) => {
      const from = source
        ? [source.url, ...(source.also || [])].map((u) =>
            link(u, source.same && sameSite(u, source.url) ? shortPath(u) : hostOf(u), 'src-chip'),
          )
        : [];
      const openAttr = idx < openLimit ? ' open' : '';
      return `<details class="faq-item"${openAttr}><summary><span class="q-mark">Q</span><span>${esc(qa.q)}</span></summary><div class="faq-body"><p>${esc(qa.a)}</p>${
        from.length ? '<p class="src">출처 ' + from.join(' ') + '</p>' : ''
      }</div></details>`;
    })
    .join('\n');

// Facts from other pages, grouped by the page each one came from.
function bySource(items, name, counter, ctx = {}) {
  const groups = new Map();
  const dates = new Set(items.map((e) => e.source.checkedAt).filter(Boolean));
  const checked = (date) => `<p class="src">확인일 <time datetime="${esc(date)}">${esc(date)}</time></p>`;
  for (const e of items) groups.set(e.source.url, [...(groups.get(e.source.url) || []), e]);
  const body = [...groups.values()]
    .map((list) => {
      const src = list[0].source;
      const factItems = list
        .filter((e) => !e.qa)
        .map((e) => ({
          label: e.label,
          text: e.text + (e.note ? ' (' + e.note + ')' : ''),
          conflict: e.conflict || null,
          on: e.on,
          source: { url: src.url, same: src.same, checkedAt: src.checkedAt, label: src.same ? src.title || shortPath(src.url) : hostOf(src.url) },
        }));
      const qaItems = list.filter((e) => e.qa);
      return `<div class="src-group"><h3>${name(src)}</h3>\n${facts(factItems, src, counter, { ...ctx, atomic: false, origin: src.same ? 'same_site' : 'external' })}\n${answers(qaItems, 3)}${
        dates.size > 1 && src.checkedAt ? '\n' + checked(src.checkedAt) : ''
      }</div>`;
    })
    .join('\n');
  return (dates.size === 1 ? checked([...dates][0]) + '\n' : '') + body;
}

export function buildPage(docB) {
  const { profile, entries = [], external = [], conflicts = [], internalConflicts = [], notConfirmed = [], review = null, url, checkedAt } = docB;
  const site = external.filter((e) => e.source.same);
  const outside = external.filter((e) => !e.source.same);
  const plain = (rank) => entries.filter((e) => e.rank === rank && !e.qa);
  const qaList = [...entries, ...site].filter((e) => e.qa);
  const counter = { n: 0 };
  const ownSource = { url, same: true, checkedAt, label: '공식 원문' };
  const factCtx = { entityName: profile.name, checkedAt };

  const coreFacts = plain(1);
  const ruleFacts = plain(2);
  const bodyFacts = plain(3);
  const siteFacts = site.filter((e) => !e.qa);
  const outsideFacts = outside.filter((e) => !e.qa);
  const uniqueSources = new Set([url, ...external.map((e) => e.source?.url)].filter(Boolean));
  const totalFacts = coreFacts.length + ruleFacts.length + bodyFacts.length + siteFacts.length + outsideFacts.length;
  const kpis = buildKpis(profile, totalFacts, qaList.length, uniqueSources.size, conflicts.length + internalConflicts.length);

  const sections = [];
  const addSection = (id, title, count, body, lead = '', navTitle = title) => {
    if (!body) return;
    sections.push({
      id,
      title,
      navTitle,
      count,
      html: `<section class="wiki-sec" id="${id}">\n<div class="sec-head"><h2>${esc(title)}</h2>${
        count ? `<span class="sec-count">${count}</span>` : ''
      }</div>\n${lead ? `<p class="sec-lead">${lead}</p>\n` : ''}${body}\n</section>`,
    });
  };

  const noticeHtml =
    '<div class="notice-box">이 문서는 공개된 원문 페이지를 AI 검색과 빠른 확인에 맞게 정리한 데이터 위키입니다. 운영시간·요금·이용 규정은 변경될 수 있으므로 방문·예약·계약 전 공식 원문에서 최종 확인하세요.</div>';
  const coreBody = facts(coreFacts, ownSource, counter, { ...factCtx, atomic: true });
  if (coreBody) {
    addSection(
      'core',
      '핵심 정보',
      coreFacts.length,
      coreBody + '\n' + noticeHtml,
      esc(profile.description || `${profile.name}의 주요 운영 정보와 연락처를 원문 출처와 함께 정리했습니다.`),
    );
  }
  const collisions = docB.similarCollisions || detectSimilarItemCollisions(docB);
  if (collisions?.comparisonRows?.length >= 2) {
    const cmpTable =
      `<table class="cmp-table"><thead><tr><th>구분 · 상품명</th><th>핵심 규격 · 조건 · 요금</th><th>출처</th></tr></thead><tbody>` +
      collisions.comparisonRows
        .map(
          (row) =>
            `<tr><th>${esc(row.name)}</th><td>${esc(row.specs)}</td><td>${
              row.sourceUrl ? link(row.sourceUrl, shortPath(row.sourceUrl) + ' ↗', 'src-chip') : '<span class="src-chip">공식 원문</span>'
            }</td></tr>`,
        )
        .join('') +
      '</tbody></table>';
    addSection(
      'comparison-matrix',
      '비슷한 상품·객실 한눈에 비교표',
      collisions.comparisonRows.length,
      cmpTable,
      '이름이 닮은 상품·객실·공간은 AI 검색에서도 서로 섞이기 쉬워 핵심 차이를 한 표로 정리했습니다(200문항 복합 질의 보고서).',
      '유사 항목 비교표',
    );
  }
  addSection('rules', '이용 조건 및 주의 규정', ruleFacts.length, facts(ruleFacts, ownSource, counter, { ...factCtx, atomic: true }));
  addSection('faq', '자주 묻는 질문', qaList.length, answers(qaList, 6));
  const activeGaps = (notConfirmed || []).filter((x) => x && x.included !== false);
  if (activeGaps.length) {
    const gapRows = activeGaps
      .map(
        (g) =>
          `<div class="fact-row is-gap" data-gap-id="${esc(g.id || '')}"><dt>${esc(g.label || g.group || '항목')}</dt><dd class="fact-val">${esc(
            g.note || '현재 수집한 공개 페이지 기준 확인되지 않음 · 공식 채널 문의 필요',
          )}</dd><dd class="fact-src"><span class="src-chip">공식 자료 미기재</span></dd></div>`,
      )
      .join('\n');
    addSection(
      'not-confirmed',
      '공식 자료에서 확인되지 않은 항목',
      activeGaps.length,
      `<dl class="fact-list">\n${gapRows}\n</dl>`,
      '아래 항목은 현재 수집한 공개 페이지에서 확인되지 않았습니다. 없는 정보를 명시해 AI가 잘못 추측하거나 불필요하게 탐색하는 일을 줄입니다.',
      '미확인 항목',
    );
  }
  const internalBanner = internalConflicts.length
    ? `<div class="conflict-box"><strong>같은 사이트 페이지 간 수치·규정 충돌 ${internalConflicts.length}건이 감지되었습니다.</strong> AI가 어느 쪽을 답할지 혼동할 수 있으므로 공식 원문 통일이 필요합니다.<ul style="margin:6px 0 0;padding-left:18px">${internalConflicts
        .map((c) => `<li><strong>${esc(c.subject)}</strong>: ${esc(c.values.map((v) => `${v.label}(${v.value})`).join(' vs '))}</li>`)
        .join('')}</ul></div>\n`
    : '';
  addSection(
    'site',
    '같은 사이트의 다른 페이지 정보',
    siteFacts.length,
    internalBanner + bySource(siteFacts, pageLink, counter, factCtx),
    '동일 도메인의 공식 하위 페이지에서 수집한 추가 정보입니다.',
    '하위 페이지 정보',
  );
  const guideBody = facts(bodyFacts, ownSource, counter, { ...factCtx, atomic: false });
  if (guideBody) {
    addSection('guide', '본문 안내', bodyFacts.length, coreBody ? guideBody : guideBody + '\n' + noticeHtml);
  }
  if (outside.length) {
    const conflictBanner = conflicts.length
      ? `<div class="conflict-box"><strong>공식 원문과 상충하는 외부 정보 ${conflicts.length}건이 감지되었습니다.</strong> 내용이 다를 경우 공식 원문을 우선 적용하며, 아래 항목에 상충 표기를 남겼습니다.</div>\n`
      : '';
    addSection(
      'external',
      '외부 출처 정보',
      outside.length,
      conflictBanner + bySource(outside, (s) => '출처 ' + (s.title ? pageLink(s) + ' · ' : '') + link(s.url), counter, factCtx),
      '기존 사이트가 아닌 다른 공개 페이지에서 가져온 보강 정보입니다. 내용이 다르면 위의 공식 정보를 우선합니다.',
    );
  }

  const canonical = /^https?:\/\//i.test(url || '')
    ? `\n<link rel="canonical" href="${esc(url)}">\n<link rel="alternate" hreflang="ko" href="${esc(url)}">\n<meta property="og:url" content="${esc(url)}">`
    : '';
  const navLinks = sections
    .map(
      (s) =>
        `<a href="#${s.id}" target="_self"><span>${esc(s.navTitle)}</span>${
          s.count ? `<small>${s.count}</small>` : ''
        }</a>`,
    )
    .join('');

  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="index,follow">
<title>${esc(profile.name)} · 데이터 위키</title>
<meta name="description" content="${esc(profile.description || profile.name)}">
<meta property="og:type" content="website">
<meta property="og:locale" content="ko_KR">
<meta property="og:title" content="${esc(profile.name)} · 데이터 위키">
<meta property="og:description" content="${esc(profile.description || profile.name)}">${canonical}
<style>
:root{--bg:#f8fafc;--card:#fff;--ink:#0f172a;--dim:#475569;--muted:#64748b;--line:#e2e8f0;--accent:#0f766e;--accent-soft:#f0fdfa;--accent-line:#99f6e4;--warn:#b91c1c;--warn-bg:#fef2f2;--warn-line:#fecaca}
*{box-sizing:border-box}html{scroll-behavior:smooth}
body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.65 system-ui,-apple-system,"Malgun Gothic","Apple SD Gothic Neo",sans-serif;word-break:keep-all;overflow-wrap:anywhere}
a{color:var(--accent);text-decoration:none}a:hover{text-decoration:underline}
.mode-radio{position:absolute;opacity:0;pointer-events:none}
.mode-toggle{display:inline-flex;padding:2px;border-radius:999px;background:#f1f5f9;border:1px solid var(--line);gap:2px}
.mode-toggle label{cursor:pointer;padding:4px 11px;border-radius:999px;font-size:12px;font-weight:700;color:var(--dim);user-select:none;white-space:nowrap;transition:all .15s}
#mode-human:checked ~ .wiki-bar .mode-toggle label[for="mode-human"]{background:var(--ink);color:#fff}
#mode-agent:checked ~ .wiki-bar .mode-toggle label[for="mode-agent"]{background:var(--accent);color:#fff}
#mode-human:checked ~ .wiki-wrap .view-agent{display:none}
#mode-agent:checked ~ .wiki-wrap{display:flex;flex-direction:column}
#mode-agent:checked ~ .wiki-wrap .view-agent{order:-1;margin-bottom:16px}
#mode-agent:checked ~ .wiki-wrap :is(.wiki-hero,.wiki-toc,.notice-box,.row-anchor){display:none}
#mode-agent:checked ~ .wiki-wrap .wiki-shell{display:block;margin:0}
#mode-agent:checked ~ .wiki-wrap .wiki-main{gap:0;padding:14px 16px;background:#fff;border:1px solid var(--line);border-radius:14px;font:12.5px/1.6 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}
#mode-agent:checked ~ .wiki-wrap .wiki-main :is(h2,h3,dt,dd,summary,p,.faq-body){font:inherit;color:#1e293b}
#mode-agent:checked ~ .wiki-wrap .wiki-main :is(h2,h3,dt){font-weight:700}
#mode-agent:checked ~ .wiki-wrap .wiki-sec{padding:10px 0;border:0;border-radius:0}
#mode-agent:checked ~ .wiki-wrap .fact-row{padding:3px 0;border:0}
#mode-agent:checked ~ .wiki-bar .wiki-bar-links{display:none}
.wiki-bar{position:sticky;top:0;z-index:10;background:rgba(255,255,255,.94);backdrop-filter:blur(8px);border-bottom:1px solid var(--line)}
.wiki-bar-in{max-width:1040px;margin:0 auto;padding:10px 20px;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
.wiki-brand{display:inline-flex;align-items:center;gap:8px;font-weight:800;font-size:14px;color:var(--ink)}
.wiki-dot{width:10px;height:10px;border-radius:3px;background:var(--accent)}
.wiki-bar-end{display:flex;align-items:center;gap:14px;flex-wrap:wrap}
.wiki-bar-links{display:flex;gap:12px;font-size:13px;color:var(--dim);flex-wrap:wrap}
.wiki-bar-links a{color:var(--dim);font-weight:600}.wiki-bar-links a:hover{color:var(--accent)}
.wiki-wrap{max-width:1040px;margin:0 auto;padding:20px 20px 44px}
.view-agent{display:grid;gap:16px}
.agent-banner{background:#0f172a;color:#f8fafc;border-radius:16px;padding:20px 22px;display:grid;gap:8px}
.agent-banner .badge{background:rgba(20,184,166,.18);color:#5eead4;border-color:rgba(94,234,212,.35)}
.agent-banner h1{color:#fff;font-size:22px}
.agent-banner p{margin:0;font-size:13.5px;color:#cbd5e1}
.agent-meta-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px;margin-top:6px}
.agent-kv{background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.12);border-radius:10px;padding:9px 11px}
.agent-kv span{display:block;font-size:11px;color:#94a3b8}
.agent-kv strong{display:block;font-size:13.5px;color:#fff;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;margin-top:2px}
.agent-block{background:#fff;border:1px solid var(--line);border-radius:14px;overflow:hidden}
.agent-block-head{padding:11px 16px;background:#f8fafc;border-bottom:1px solid var(--line);display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:13px;font-weight:750;color:var(--ink)}
.agent-block-head code{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;color:var(--accent)}
.agent-pre{display:block;margin:0;padding:14px 16px;font:12.5px/1.6 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;color:#1e293b;white-space:pre-wrap;word-break:break-word;max-height:360px;overflow:auto;background:#fff}
.wiki-hero{background:linear-gradient(135deg,#f0fdfa 0%,#ffffff 58%,#eff6ff 100%);border:1px solid var(--line);border-radius:16px;padding:24px 24px 20px}
.hero-badges{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px}
.badge{display:inline-flex;align-items:center;padding:3px 9px;border-radius:999px;font-size:12px;font-weight:700;background:var(--accent-soft);color:var(--accent);border:1px solid var(--accent-line)}
.badge.muted{background:#fff;color:var(--dim);border-color:var(--line);font-weight:600}
.badge.warn{background:var(--warn-bg);color:var(--warn);border-color:var(--warn-line)}
h1{margin:0;font-size:clamp(22px,3vw,30px);line-height:1.25;letter-spacing:-.025em}
.hero-meta{margin:8px 0 0;display:flex;flex-wrap:wrap;gap:6px 14px;font-size:13.5px;color:var(--dim)}
.kpi-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(175px,1fr));gap:10px;margin-top:18px}
.kpi{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:11px 13px}
.kpi span{display:block;font-size:11.5px;color:var(--muted);margin-bottom:3px}
.kpi strong{display:block;font-size:14.5px;font-weight:750;color:var(--ink);font-variant-numeric:tabular-nums;line-height:1.35}
.wiki-shell{display:grid;grid-template-columns:1fr;gap:18px;margin-top:18px;align-items:start}
.wiki-toc{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:10px 12px}
.toc-title{font-size:11.5px;font-weight:750;color:var(--muted);letter-spacing:.03em;margin:0 0 8px}
.toc-nav{display:flex;flex-wrap:wrap;gap:6px}
.toc-nav a{display:inline-flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 10px;border-radius:8px;font-size:13px;font-weight:600;color:var(--dim);background:var(--bg);border:1px solid transparent}
.toc-nav a:hover{background:var(--accent-soft);color:var(--accent);border-color:var(--accent-line);text-decoration:none}
.toc-nav small{flex:0 0 auto;white-space:nowrap;font-size:11.5px;color:var(--muted);font-variant-numeric:tabular-nums}
.wiki-main{display:grid;gap:16px;min-width:0}
.wiki-sec{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:20px 22px;scroll-margin-top:64px}
.sec-head{display:flex;align-items:center;justify-content:space-between;gap:10px;padding-bottom:10px;border-bottom:2px solid var(--ink)}
h2{margin:0;font-size:18px;letter-spacing:-.015em}
.sec-count{font-size:12px;font-weight:700;color:var(--accent);background:var(--accent-soft);border:1px solid var(--accent-line);padding:2px 8px;border-radius:999px;font-variant-numeric:tabular-nums}
.sec-lead{margin:10px 0 4px;font-size:13.5px;color:var(--dim)}
h3{margin:18px 0 6px;font-size:15px;color:var(--ink)}
.src-group + .src-group{margin-top:14px;padding-top:10px;border-top:1px dashed var(--line)}
.fact-list{margin:8px 0 0}
.fact-row{display:grid;grid-template-columns:minmax(96px,152px) minmax(0,1fr) auto;gap:8px 14px;padding:10px 0;border-bottom:1px solid var(--line);align-items:baseline}
.fact-row:last-child{border-bottom:0}
.fact-row.is-conflict{background:var(--warn-bg);margin:0 -10px;padding:10px;border-radius:8px;border-bottom:0}
.fact-row dt{font-weight:700;font-size:13.5px;color:var(--ink)}
.fact-row dt.empty{color:var(--muted);font-weight:600}
.fact-val{margin:0;font-size:14.5px;color:var(--ink)}
.fact-src{margin:0;display:inline-flex;align-items:center;gap:6px;justify-self:end;white-space:nowrap}
.src-chip{display:inline-flex;align-items:center;padding:2px 7px;border-radius:6px;font-size:11.5px;font-weight:600;color:var(--dim);background:var(--bg);border:1px solid var(--line);max-width:155px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.src-chip:hover{color:var(--accent);border-color:var(--accent-line);background:var(--accent-soft);text-decoration:none}
.row-anchor{font-size:12px;color:var(--muted);padding:0 3px}.row-anchor:hover{color:var(--accent)}
.also{color:var(--muted);font-size:12.5px}
.fact-atomic{display:block;margin-top:2px;font-size:11.5px;color:var(--muted)}
.fact-row.is-gap .fact-val{color:var(--dim);font-size:13.5px}
.approved{display:inline-block;margin-left:6px;padding:1px 7px;border-radius:5px;background:var(--accent-soft);border:1px solid var(--accent-line);color:var(--accent);font-size:11.5px;font-weight:700}
.conflict{display:inline-block;margin-left:6px;padding:1px 7px;border-radius:5px;background:var(--warn-bg);border:1px solid var(--warn-line);color:var(--warn);font-size:11.5px;font-weight:700}
.notice-box{margin-top:14px;padding:11px 14px;border-radius:10px;background:#f1f5f9;border:1px solid var(--line);font-size:13px;color:var(--dim)}
.conflict-box{margin:12px 0;padding:11px 14px;border-radius:10px;background:var(--warn-bg);border:1px solid var(--warn-line);font-size:13px;color:var(--warn)}
.cmp-table{width:100%;border-collapse:collapse;margin-top:10px;font-size:13.5px}
.cmp-table th,.cmp-table td{padding:9px 10px;text-align:left;border-bottom:1px solid var(--line);vertical-align:top}
.cmp-table thead th{background:#f8fafc;color:var(--dim);font-weight:700;font-size:12.5px}
.cmp-table tbody th{font-weight:700;color:var(--ink);white-space:nowrap}
.faq-item{border-bottom:1px solid var(--line);padding:10px 0}.faq-item:last-child{border-bottom:0}
.faq-item summary{cursor:pointer;list-style:none;display:flex;align-items:baseline;gap:8px;font-weight:700;font-size:14.5px;color:var(--ink)}
.faq-item summary::-webkit-details-marker{display:none}
.q-mark{color:var(--accent);font-weight:800;flex:0 0 auto}
.faq-body{padding:6px 0 2px 21px;font-size:14px;color:var(--dim)}.faq-body p{margin:0 0 6px}
.src{color:var(--muted);font-size:12.5px;margin:4px 0 0}
.wiki-foot{margin-top:22px;padding:16px 20px;border-radius:14px;background:var(--card);border:1px solid var(--line);font-size:13px;color:var(--muted);display:grid;gap:4px}
@media (min-width:820px){
  .wiki-shell{grid-template-columns:216px minmax(0,1fr);gap:20px}
  .wiki-toc{position:sticky;top:62px;padding:14px}
  .toc-nav{flex-direction:column;flex-wrap:nowrap}
}
@media (max-width:680px){
  .wiki-bar-links{display:none}
}
@media (max-width:600px){
  .wiki-wrap{padding:14px 12px 32px}.wiki-hero,.wiki-sec{padding:16px}
  .fact-row{grid-template-columns:1fr;gap:4px}.fact-src{justify-self:start;margin-top:2px}
}
</style>
</head>
<body>
<input class="mode-radio" type="radio" name="view-mode" id="mode-human" checked>
<input class="mode-radio" type="radio" name="view-mode" id="mode-agent">
<header class="wiki-bar">
  <div class="wiki-bar-in">
    <span class="wiki-brand"><span class="wiki-dot" aria-hidden="true"></span>${esc(clip(profile.name, 26))} 데이터 위키</span>
    <div class="wiki-bar-end">
      <nav class="wiki-bar-links" aria-label="빠른 이동">${sections.slice(0, 4).map((s) => `<a href="#${s.id}" target="_self">${esc(s.navTitle)}</a>`).join('')}</nav>
      <div class="mode-toggle" role="group" aria-label="사람 보기 / 에이전트 보기 전환">
        <label for="mode-human">For Human</label>
        <label for="mode-agent">For Agent</label>
      </div>
    </div>
  </div>
</header>
<div class="wiki-wrap">
  <div class="view-human">
  <section class="wiki-hero">
    <div class="hero-badges">
      <span class="badge">AI 구조화 데이터 위키</span>
      <span class="badge muted">${esc(profile.categoryKo)}</span>
      ${review ? `<span class="badge">담당자 승인 (${esc(review.reviewer)} · ${esc(review.reviewedAt)})</span>` : ''}
      ${internalConflicts.length ? `<span class="badge warn">내부 페이지 수치 충돌 ${internalConflicts.length}건</span>` : ''}
      ${conflicts.length ? `<span class="badge warn">외부 출처 상충 ${conflicts.length}건 · 공식 우선</span>` : ''}
    </div>
    <h1>${esc(profile.name)}</h1>
    <div class="hero-meta">
      ${profile.location ? `<span>위치 · ${esc(profile.location)}</span>` : ''}
      ${review?.formerNames?.length ? `<span>개명 전 옛 이름 · ${esc(review.formerNames.join(' · '))}</span>` : ''}
      ${profile.aliases?.length ? `<span>다른 이름 · ${esc(profile.aliases.join(' · '))}</span>` : ''}
      ${checkedAt ? `<span>자료 확인일 <time datetime="${esc(checkedAt)}">${esc(checkedAt)}</time></span>` : ''}
      <span>공식 원문 ${link(url, hostOf(url) + ' ↗')}</span>
    </div>
    ${
      kpis.length
        ? `<div class="kpi-grid">${kpis.map((k) => `<div class="kpi"><span>${esc(k.label)}</span><strong>${esc(k.value)}</strong></div>`).join('')}</div>`
        : ''
    }
  </section>
  <div class="wiki-shell">
    ${
      sections.length > 1
        ? `<aside class="wiki-toc" aria-label="위키 목차"><p class="toc-title">위키 목차</p><nav class="toc-nav">${navLinks}</nav></aside>`
        : ''
    }
    <main class="wiki-main">
${sections.map((s) => s.html).join('\n')}
    </main>
  </div>
  </div>
  <div class="view-agent" aria-label="AI 에이전트 기계 판독 전용 레이어">
    <section class="agent-banner">
      <div class="hero-badges">
        <span class="badge">For Agent · Born-to-be-AI</span>
        <span class="badge">Zero-JS · Pure HTML + JSON-LD</span>
      </div>
      <h1>${esc(profile.name)} — Machine-Readable Agent Layer</h1>
      <p>자바스크립트 실행 없이 한 번의 요청으로 읽히는 원문입니다. 두 보기는 같은 본문을 다른 모양으로 보여 주며, 내용을 따로 복사해 두지 않습니다. llms.txt와 dataset.json은 별도 파일로 제공합니다.</p>
      <div class="agent-meta-grid">
        <div class="agent-kv"><span>@type</span><strong>${esc(profile.schemaType)}</strong></div>
        <div class="agent-kv"><span>structured_facts</span><strong>${totalFacts} facts / ${qaList.length} QA</strong></div>
        <div class="agent-kv"><span>internal_conflicts</span><strong>${internalConflicts.length} detected</strong></div>
        <div class="agent-kv"><span>external_conflicts</span><strong>${conflicts.length} (official_priority)</strong></div>
      </div>
    </section>
    <section class="agent-block">
      <div class="agent-block-head"><span>Schema.org JSON-LD</span><code>application/ld+json</code></div>
      <script type="application/ld+json" class="agent-pre">${JSON.stringify(profile.jsonLd).replaceAll('<', '\\u003c')}</script>
    </section>
  </div>
  <footer class="wiki-foot">
    <div><strong>${esc(profile.name)}</strong> · WebforAI 구조화 데이터 위키 (For Human / For Agent · JavaScript 없음 · 순수 HTML + JSON-LD)</div>
    <div>공식 원문 ${link(url)}${checkedAt ? ' · 확인일 <time datetime="' + esc(checkedAt) + '">' + esc(checkedAt) + '</time>' : ''} · 정리 사실 ${totalFacts}건 · 참조 출처 ${uniqueSources.size}곳</div>
    <div>본 문서는 공개 웹페이지 정보를 바탕으로 자동 정리한 안내 자료입니다. 최신 조건·예약·계약 사항은 공식 채널에서 확인하세요.</div>
  </footer>
</div>
</body>
</html>
`;
}

// Machine-readable structured JSON dataset for AI crawlers and knowledge bases.
export function buildDataset(docB) {
  const { profile, entries = [], external = [], conflicts = [], internalConflicts = [], notConfirmed = [], review = null, url, checkedAt } = docB;
  const site = external.filter((e) => e.source.same);
  const outside = external.filter((e) => !e.source.same);
  const structuredRules = extractStructuredRules(docB);
  const mapFact = (e, origin) => ({
    factId: e.factId || stableFactId(profile.name, e.label || '', e.text, origin),
    label: e.label || null,
    type: e.type || null,
    text: e.text,
    ...(e.on?.length && { alsoOnPages: e.on }),
    origin,
    status: e.conflict ? 'conflict' : 'verified',
    reviewStatus: e.reviewStatus || (e.conflict ? 'conflict' : 'auto'),
    ...(e.reviewedBy ? { reviewedBy: e.reviewedBy, reviewedAt: e.reviewedAt || null } : null),
    policy: e.conflict ? 'official_priority' : 'primary',
    conflictReason: e.conflict?.note || null,
    sourceUrl: e.source?.url || url,
    sourceTitle: e.source?.title || profile.name,
    checkedAt: e.source?.checkedAt || checkedAt || null,
  });
  const mapQa = (e, origin) => ({
    factId: stableFactId(profile.name, e.qa.q, e.qa.a, origin + '_qa'),
    question: e.qa.q,
    answer: e.qa.a,
    origin,
    status: e.conflict ? 'conflict' : 'verified',
    reviewStatus: e.reviewStatus || 'auto',
    sourceUrl: e.source?.url || url,
    checkedAt: e.source?.checkedAt || checkedAt || null,
  });
  const activeNotConfirmed = (notConfirmed || [])
    .filter((x) => x && x.included !== false)
    .map((x) => ({
      id: x.id,
      group: x.group,
      label: x.label,
      question: x.question,
      status: 'not_confirmed',
      note: x.note,
    }));
  return {
    schema: 'webforai-dataset/v1',
    generatedAt: new Date().toISOString(),
    sourceUrl: url,
    checkedAt: checkedAt || null,
    review,
    entity: {
      name: profile.name,
      aliases: profile.aliases || [],
      categoryKo: profile.categoryKo,
      schemaType: profile.schemaType,
      description: profile.description || '',
      location: profile.location,
      directPhone: profile.directPhone,
      conflictingFooterPhone: profile.conflictingFooterPhone,
    },
    counts: {
      pageFacts: entries.filter((e) => !e.qa).length,
      sameSiteFacts: site.filter((e) => !e.qa).length,
      externalFacts: outside.filter((e) => !e.qa).length,
      qa: [...entries, ...external].filter((e) => e.qa).length,
      notConfirmed: activeNotConfirmed.length,
      structuredRules: structuredRules.length,
      conflicts: conflicts.length,
      internalConflicts: internalConflicts.length,
    },
    facts: entries.filter((e) => !e.qa).map((e) => mapFact(e, 'official_page')),
    sameSiteFacts: site.filter((e) => !e.qa).map((e) => mapFact(e, 'same_site')),
    externalFacts: outside.filter((e) => !e.qa).map((e) => mapFact(e, 'external')),
    qa: [
      ...entries.filter((e) => e.qa).map((e) => mapQa(e, 'official_page')),
      ...site.filter((e) => e.qa).map((e) => mapQa(e, 'same_site')),
      ...outside.filter((e) => e.qa).map((e) => mapQa(e, 'external')),
    ],
    notConfirmed: activeNotConfirmed,
    structuredRules,
    similarCollisions: docB.similarCollisions || detectSimilarItemCollisions(docB),
    realWorldAudits: docB.realWorldAudits || null,
    compoundQuestions: docB.compoundQuestions || [],
    formerNames: review?.formerNames || [],
    conflicts: conflicts.map((c) => ({
      scope: 'external',
      kind: c.conflict.kind,
      reason: c.conflict.note,
      externalText: c.text,
      sourceUrl: c.source?.url || null,
      checkedAt: c.source?.checkedAt || null,
      resolution: 'official_priority',
    })),
    internalConflicts: internalConflicts.map((c) => ({
      scope: 'internal',
      kind: c.kind,
      subject: c.subject,
      reason: c.note,
      summary: c.summary,
      values: c.values.map(({ value, label, url: srcUrl }) => ({ value, label, sourceUrl: srcUrl })),
      resolution: 'owner_review_required',
    })),
    jsonLd: profile.jsonLd,
  };
}
