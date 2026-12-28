// Zero-dependency PKZIP (Store mode, UTF-8 filenames, CRC-32) builder &
// WebforAI Topic-Grouped Multi-Page Wiki Package generator (Whitepaper Ch. 5 & 6).
// Produces a short index TOC + topic-grouped subpages + comparison tables +
// "공식 자료에 없음" + sitemap.xml + robots.recommended.txt + JSON/JSON-LD/rules/llms.txt.

import { hostOf } from './external.js?v=lens6';
import { buildDataset } from './page.js?v=lens6';
import { detectSimilarItemCollisions, extractStructuredRules, stableFactId } from './whitepaper.js?v=lens6';

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[i] = c >>> 0;
  }
  return t;
})();

export function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function dosDateTime(date = new Date()) {
  const yr = Math.max(1980, date.getFullYear()) - 1980;
  const dosDate = (yr << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
  const dosTime = (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1);
  return { dosDate, dosTime };
}

// Builds a standard PKZIP archive (method 0 / Store) from [{ name, content }].
export function createZip(entries, date = new Date()) {
  const enc = new TextEncoder();
  const { dosDate, dosTime } = dosDateTime(date);
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = enc.encode(String(entry.name || 'file.txt').replace(/^\/+/, ''));
    const dataBytes = entry.content instanceof Uint8Array ? entry.content : enc.encode(String(entry.content ?? ''));
    const crc = crc32(dataBytes);

    const local = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true); // Local file header signature
    lv.setUint16(4, 20, true); // Version needed (2.0)
    lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
    lv.setUint16(8, 0, true); // Compression method 0 (Store)
    lv.setUint16(10, dosTime, true);
    lv.setUint16(12, dosDate, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, dataBytes.length, true);
    lv.setUint32(22, dataBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    local.set(nameBytes, 30);

    localParts.push(local, dataBytes);

    const central = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true); // Central directory signature
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, dosTime, true);
    cv.setUint16(14, dosDate, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    central.set(nameBytes, 46);
    centralParts.push(central);

    offset += local.length + dataBytes.length;
  }

  const centralSize = centralParts.reduce((n, p) => n + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true); // End of central directory signature
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalSize = offset + centralSize + eocd.length;
  const out = new Uint8Array(totalSize);
  let pos = 0;
  for (const part of [...localParts, ...centralParts, eocd]) {
    out.set(part, pos);
    pos += part.length;
  }
  return out;
}

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const BASE_CSS = `
:root{--bg:#f8fafc;--card:#fff;--ink:#0f172a;--dim:#475569;--muted:#64748b;--line:#e2e8f0;--accent:#0f766e;--accent-soft:#f0fdfa}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.65 system-ui,-apple-system,"Malgun Gothic",sans-serif;word-break:keep-all}
a{color:var(--accent);text-decoration:none}a:hover{text-decoration:underline}
.wrap{max-width:920px;margin:0 auto;padding:24px 20px 48px}
.nav{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:20px;padding-bottom:14px;border-bottom:1px solid var(--line);font-size:13.5px}
.nav a{padding:5px 11px;border-radius:999px;background:#fff;border:1px solid var(--line);color:var(--dim);font-weight:600}
.nav a.on{background:var(--ink);color:#fff;border-color:var(--ink)}
.card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:20px 22px;margin-bottom:16px}
h1{margin:0 0 8px;font-size:24px;letter-spacing:-.02em}h2{margin:0 0 12px;font-size:18px}
.meta{font-size:13px;color:var(--muted);margin:0 0 16px}
dl{margin:0}dt{font-weight:700;font-size:13.5px;margin-top:12px}dd{margin:4px 0 0;color:var(--ink)}
.atomic{display:block;font-size:12px;color:var(--muted);margin-top:2px}
table{width:100%;border-collapse:collapse;font-size:14px;margin-top:8px}
th,td{padding:10px 12px;text-align:left;border-top:1px solid var(--line);vertical-align:top}
th{background:#f8fafc;color:var(--dim);font-weight:700}
.toc{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;margin-top:12px}
.toc a{display:block;padding:14px 16px;border-radius:12px;background:#fff;border:1px solid var(--line);color:var(--ink)}
.toc a:hover{border-color:var(--accent);background:var(--accent-soft);text-decoration:none}
.toc strong{display:block;font-size:15px}.toc span{display:block;font-size:13px;color:var(--dim);margin-top:3px}
footer{margin-top:24px;font-size:12.5px;color:var(--muted)}`;

function shellHtml({ title, description, activeFile, navItems, entityName, canonicalUrl, bodyHtml, jsonLd = null }) {
  const nav = navItems
    .map((n) => `<a href="./${n.file}"${n.file === activeFile ? ' class="on"' : ''}>${esc(n.label)}</a>`)
    .join('');
  const ld = jsonLd
    ? `\n<script type="application/ld+json">${JSON.stringify(jsonLd).replaceAll('<', '\\u003c')}</script>`
    : '';
  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="index,follow">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">${canonicalUrl ? `\n<link rel="canonical" href="${esc(canonicalUrl)}">` : ''}
<style>${BASE_CSS}</style>${ld}
</head>
<body>
<div class="wrap">
  <nav class="nav" aria-label="주제별 목차">${nav}</nav>
  <main>${bodyHtml}</main>
  <footer>${esc(entityName)} · WebforAI 주제별 데이터 위키 패키지 (JavaScript 없음 · 순수 HTML)</footer>
</div>
</body>
</html>`;
}

const LEGAL_POLICY_RE = /개인정보\s*처리\s*방침|개인정보\s*수집|이용\s*약관|이메일\s*무단\s*수집|쿠키\s*정책|저작권\s*정책|정보주체|제\s*\d+\s*조\s*\(/;

function classifyTopic(item) {
  const label = String(item.label || '');
  const text = String(item.text || '');
  const combined = `${label} ${text}`;
  // ai4all 12-round finding: isolate legal/privacy boilerplate so it never hijacks operational answers
  if (LEGAL_POLICY_RE.test(combined)) return 'legal';
  if (item.type === 'hours' || item.type === 'closed' || item.type === 'cancel') return 'hours';
  if (/시간|마감|휴무|휴관|휴진|체크인|체크아웃|복장|연령|제한|금지|필수|예외|규정|반려/.test(combined)) return 'hours';
  if (item.type === 'price' || /원\b|요금|가격|객실|룸|스위트|메뉴|코스|패키지|좌석|면적|㎡|정원|홀|예약|취소|환불|위약금/.test(combined))
    return 'pricing';
  if (item.type === 'place' || item.type === 'phone' || item.type === 'parking' || /주소|위치|층|역|도보|버스|주차|발렛|전화|문의|이메일|오시는/.test(combined))
    return 'location';
  return 'hours';
}

function renderAtomicRows(items, entityName, defaultUrl, checkedAt) {
  if (!items.length) return '';
  return (
    '<dl>' +
    items
      .map((item) => {
        const label = item.label || '안내';
        const srcUrl = item.source?.url || defaultUrl;
        const srcHost = hostOf(srcUrl) || '공식 원문';
        const date = item.reviewedAt || item.source?.checkedAt || checkedAt || '';
        const fid = item.factId || stableFactId(entityName, label, item.text, item.source ? 'same_site' : 'official_page');
        return `<dt data-fact-id="${esc(fid)}">${esc(label)}</dt><dd>${esc(item.text)}<span class="atomic">${esc(
          [entityName, date ? `${date} 확인` : '', srcHost].filter(Boolean).join(' · '),
        )}</span></dd>`;
      })
      .join('') +
    '</dl>'
  );
}

// Generates a Whitepaper Ch. 5 & 6 topic-grouped multi-page static package + ZIP bytes.
export function buildTopicPackage(docB) {
  const { profile, entries = [], external = [], conflicts = [], internalConflicts = [], notConfirmed = [], url, checkedAt } = docB;
  const entityName = profile?.name || hostOf(url) || '데이터 위키';
  const today = checkedAt || new Date().toISOString().slice(0, 10);
  const allOwn = entries.filter((e) => !e.qa);
  const site = external.filter((e) => e.source?.same && !e.qa);
  const outside = external.filter((e) => !e.source?.same && !e.qa);
  const qaList = [...entries, ...external.filter((e) => e.source?.same)].filter((e) => e.qa);
  const activeGaps = (notConfirmed || []).filter((x) => x && x.included !== false);

  const buckets = { hours: [], pricing: [], location: [], legal: [] };
  for (const item of [...allOwn, ...site]) {
    buckets[classifyTopic(item)].push(item);
  }
  const collisions = docB.similarCollisions || detectSimilarItemCollisions(docB);
  const shortQaPages = qaList.slice(0, 15).map((e, idx) => {
    const slug = `qa/q-${String(idx + 1).padStart(2, '0')}.html`;
    const srcUrl = e.source?.url || url;
    const date = e.source?.checkedAt || today;
    // Lead-120 + short per-question page (200-Q report p. 3: 8.4KB/72.7ms & ai4all Lead-120)
    const leadLine = `${entityName} · ${e.qa.q} — ${e.qa.a}`.slice(0, 180);
    const html = `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="index,follow">
<title>${esc(e.qa.q)} · ${esc(entityName)}</title>
<meta name="description" content="${esc(leadLine)}">
<style>${BASE_CSS}</style>
</head>
<body>
<div class="wrap">
  <nav class="nav" aria-label="상위 목차"><a href="../index.html">전체 목차</a><a href="../faq-gaps.html">FAQ 목록</a></nav>
  <main>
    <article class="card">
      <h1>${esc(entityName)} · ${esc(e.qa.q)}</h1>
      <p><strong>${esc(e.qa.a)}</strong></p>
      <p class="meta">출처: <a href="${esc(srcUrl)}" rel="noopener noreferrer">${esc(hostOf(srcUrl) || '공식 원문')}</a> · 확인일 <time datetime="${esc(date)}">${esc(date)}</time></p>
    </article>
  </main>
  <footer>${esc(entityName)} · 단일 질문 경량 문답 페이지 (JavaScript 없음 · 순수 HTML)</footer>
</div>
</body>
</html>`;
    return { file: slug, q: e.qa.q, a: e.qa.a, content: html };
  });

  const subpages = [];
  if (buckets.hours.length) {
    subpages.push({
      file: 'hours-rules.html',
      label: '운영시간·규정',
      title: `${entityName} · 운영시간 및 이용 규정`,
      desc: `운영·마감·휴무·이용 조건 ${buckets.hours.length}건`,
      count: buckets.hours.length,
      body: `<section class="card"><h1>${esc(entityName)} · 운영시간 및 이용 규정</h1><p class="meta">총 ${buckets.hours.length}건 · 확인일 ${esc(today)}</p>${renderAtomicRows(buckets.hours, entityName, url, today)}</section>`,
    });
  }
  if (buckets.pricing.length || collisions.comparisonRows.length >= 2) {
    const cmpHtml =
      collisions.comparisonRows.length >= 2
        ? `<section class="card"><h2>비슷한 상품·객실 비교표 (${collisions.comparisonRows.length}종)</h2><p class="meta">이름이 비슷한 항목을 한 표에 모아 AI가 섞어 읽지 않도록 정리했습니다.</p><table><thead><tr><th>항목명</th><th>핵심 규격 · 조건 · 요금</th></tr></thead><tbody>${collisions.comparisonRows
            .map((r) => `<tr><td><strong>${esc(r.name)}</strong></td><td>${esc(r.specs)}</td></tr>`)
            .join('')}</tbody></table></section>`
        : '';
    const useTable = buckets.pricing.length >= 3;
    const tableBody = useTable
      ? `<table><thead><tr><th>항목</th><th>내용 및 조건</th><th>출처 · 확인일</th></tr></thead><tbody>${buckets.pricing
          .map((item) => {
            const srcUrl = item.source?.url || url;
            const date = item.reviewedAt || item.source?.checkedAt || today;
            return `<tr><td><strong>${esc(item.label || '안내')}</strong></td><td>${esc(item.text)}</td><td>${esc(entityName)} · ${esc(hostOf(srcUrl))} (${esc(date)})</td></tr>`;
          })
          .join('')}</tbody></table>`
      : renderAtomicRows(buckets.pricing, entityName, url, today);
    subpages.push({
      file: 'pricing-booking.html',
      label: '요금·시설·예약',
      title: `${entityName} · 요금, 시설 비교 및 예약 안내`,
      desc: `요금·객실·시설·예약 ${buckets.pricing.length}건 (비교표)`,
      count: buckets.pricing.length,
      body: `${cmpHtml}<section class="card"><h1>${esc(entityName)} · 요금, 시설 및 예약</h1><p class="meta">총 ${buckets.pricing.length}건 · 확인일 ${esc(today)} · 비교하기 쉽게 한 표에 묶었습니다.</p>${tableBody}</section>`,
    });
  }
  if (buckets.location.length) {
    subpages.push({
      file: 'location-access.html',
      label: '위치·교통·연락처',
      title: `${entityName} · 위치, 교통, 주차 및 문의`,
      desc: `주소·교통·주차·직통 문의 ${buckets.location.length}건`,
      count: buckets.location.length,
      body: `<section class="card"><h1>${esc(entityName)} · 위치, 교통, 주차 및 문의</h1><p class="meta">총 ${buckets.location.length}건 · 확인일 ${esc(today)}</p>${renderAtomicRows(buckets.location, entityName, url, today)}</section>`,
    });
  }
  if (qaList.length || activeGaps.length) {
    const qaHtml = qaList.length
      ? `<section class="card"><h2>자주 묻는 질문 (${qaList.length}문항)</h2><p class="meta">단일 질문 조회 속도를 높이기 위해 개별 경량 문답 페이지(${shortQaPages.length}개)를 함께 생성했습니다.</p>${qaList
          .map((e, idx) => {
            const single = shortQaPages[idx];
            return `<div style="padding:10px 0;border-top:1px solid var(--line)"><strong>Q. ${esc(e.qa.q)}</strong>${
              single ? ` <a href="./${single.file}" style="font-size:12px">[단독 페이지]</a>` : ''
            }<p style="margin:4px 0 0">${esc(e.qa.a)}</p></div>`;
          })
          .join('')}</section>`
      : '';
    const gapHtml = activeGaps.length
      ? `<section class="card"><h2>공식 자료에서 확인되지 않은 항목 (${activeGaps.length}건)</h2><p class="meta">아래 항목은 현재 공개 자료에서 확인되지 않았습니다. 방문·예약 전 공식 채널로 확인하세요.</p><table><thead><tr><th>항목</th><th>상태</th></tr></thead><tbody>${activeGaps
          .map((g) => `<tr><td><strong>${esc(g.label)}</strong></td><td>${esc(g.note || '공식 자료 미기재')}</td></tr>`)
          .join('')}</tbody></table></section>`
      : '';
    subpages.push({
      file: 'faq-gaps.html',
      label: 'FAQ·미확인 목록',
      title: `${entityName} · 자주 묻는 질문 및 미확인 항목`,
      desc: `FAQ ${qaList.length}문항 · 공식 자료 미기재 ${activeGaps.length}건`,
      count: qaList.length + activeGaps.length,
      body: `<h1>${esc(entityName)} · FAQ 및 공식 자료 미기재 목록</h1>${qaHtml}${gapHtml}`,
    });
  }
  if (buckets.legal.length) {
    subpages.push({
      file: 'policy-legal.html',
      label: '약관·개인정보 (분리)',
      title: `${entityName} · 약관 및 개인정보처리방침`,
      desc: `약관·방침 ${buckets.legal.length}건 (운영 안내와 분리)`,
      count: buckets.legal.length,
      body: `<section class="card"><h1>${esc(entityName)} · 약관 및 개인정보처리방침</h1><p class="meta">운영시간·요금 검색을 방해하지 않도록 약관·개인정보 문구를 별도 페이지로 분리했습니다(공공 포털 12차 실증).</p>${renderAtomicRows(buckets.legal, entityName, url, today)}</section>`,
    });
  }
  if (outside.length || conflicts.length || internalConflicts.length) {
    const clashHtml = internalConflicts.length
      ? `<section class="card"><h2>같은 사이트 페이지 간 수치 충돌 (${internalConflicts.length}건)</h2><ul>${internalConflicts
          .map((c) => `<li><strong>${esc(c.subject)}</strong>: ${esc(c.values.map((v) => `${v.label} ${v.value}`).join(' vs '))}</li>`)
          .join('')}</ul></section>`
      : '';
    const extHtml = outside.length
      ? `<section class="card"><h2>외부 출처 보강 정보 (${outside.length}건)</h2><p class="meta">공식 원문과 다를 경우 공식 원문을 우선 적용합니다.</p>${renderAtomicRows(outside, entityName, url, today)}</section>`
      : '';
    subpages.push({
      file: 'sources-conflicts.html',
      label: '출처·충돌 대조',
      title: `${entityName} · 출처 대조 및 충돌 내역`,
      desc: `외부 출처 ${outside.length}건 · 충돌 ${internalConflicts.length + conflicts.length}건`,
      count: outside.length + internalConflicts.length + conflicts.length,
      body: `<h1>${esc(entityName)} · 출처 대조 및 충돌 내역</h1>${clashHtml}${extHtml}`,
    });
  }

  const navItems = [{ file: 'index.html', label: '목차' }, ...subpages.map((p) => ({ file: p.file, label: p.label }))];

  // Short entry page (Whitepaper Ch. 6 & 10: keep the homepage concise with clear TOC + key facts + not-confirmed)
  const quickFacts = allOwn.filter((e) => e.rank === 1).slice(0, 5);
  const indexBody = `
<section class="card">
  <h1>${esc(entityName)} · AI 친화 주제별 안내</h1>
  <p class="meta">공식 원문: <a href="${esc(url)}" rel="noopener noreferrer">${esc(url)}</a> · 확인일 ${esc(today)} · 총 ${subpages.length}개 주제 페이지</p>
  <p>${esc(profile?.description || `${entityName}의 핵심 정보를 주제별로 짧게 나누어 정리했습니다. 필요한 주제를 선택해 확인하세요.`)}</p>
  <div class="toc">${subpages
    .map((p) => `<a href="./${p.file}"><strong>${esc(p.label)}</strong><span>${esc(p.desc)}</span></a>`)
    .join('')}</div>
</section>
${quickFacts.length ? `<section class="card"><h2>핵심 요약</h2>${renderAtomicRows(quickFacts, entityName, url, today)}</section>` : ''}
${
  activeGaps.length
    ? `<section class="card"><h2>공식 자료에서 확인되지 않은 항목 (${activeGaps.length}건)</h2><p class="meta">아래 항목은 현재 공개 자료에 적혀 있지 않습니다. 자세한 목록은 <a href="./faq-gaps.html">FAQ·미확인 목록</a>을 참고하세요.</p><p>${activeGaps
        .slice(0, 8)
        .map((g) => esc(g.label))
        .join(' · ')}</p></section>`
    : ''
}`;

  const files = [
    {
      name: 'index.html',
      content: shellHtml({
        title: `${entityName} · WebforAI 주제별 데이터 위키`,
        description: profile?.description || `${entityName} 주제별 구조화 안내 목차`,
        activeFile: 'index.html',
        navItems,
        entityName,
        canonicalUrl: url,
        bodyHtml: indexBody,
        jsonLd: profile?.jsonLd || null,
      }),
    },
    ...subpages.map((p) => ({
      name: p.file,
      content: shellHtml({
        title: p.title,
        description: p.desc,
        activeFile: p.file,
        navItems,
        entityName,
        canonicalUrl: '',
        bodyHtml: p.body,
      }),
    })),
    ...shortQaPages.map((q) => ({ name: q.file, content: q.content })),
  ];

  // Sitemap, recommended robots.txt, structured JSON/rules/llms/README
  const baseOrigin = (() => {
    try {
      return new URL(url).origin;
    } catch {
      return 'https://example.com';
    }
  })();
  const htmlFiles = files.map((f) => f.name);
  const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${htmlFiles
  .map((name) => `  <url>\n    <loc>${esc(baseOrigin)}/wiki/${esc(name)}</loc>\n    <lastmod>${esc(today)}</lastmod>\n  </url>`)
  .join('\n')}
</urlset>`;

  const robotsRecommended = `# WebforAI 권장 robots.txt 예시 (실제 배포 경로에 맞게 수정하세요)
# AI 검색 봇 허용 (검색·답변 인용을 위해 공개 경로 허용 권장)
User-agent: Googlebot
Allow: /

User-agent: Yeti
Allow: /

User-agent: OAI-SearchBot
Allow: /

User-agent: PerplexityBot
Allow: /

# 모델 학습용 봇(GPTBot, ClaudeBot, Google-Extended)은 기업 정책에 따라 별도 설정 가능합니다.
# Sitemap: ${baseOrigin}/wiki/sitemap.xml
`;

  const dataset = buildDataset(docB);
  const rules = extractStructuredRules(docB);

  files.push(
    { name: 'sitemap.xml', content: sitemapXml },
    { name: 'robots.recommended.txt', content: robotsRecommended },
    { name: 'dataset.json', content: JSON.stringify(dataset, null, 2) },
    { name: 'schema.jsonld', content: docB.jsonLdString || JSON.stringify(profile?.jsonLd || {}, null, 2) },
    { name: 'rules.json', content: JSON.stringify({ schema: 'webforai-rules/v1', entity: entityName, checkedAt: today, count: rules.length, rules }, null, 2) },
    { name: 'llms.txt', content: docB.llmsTxt || '' },
    {
      name: 'README.txt',
      content: [
        `${entityName} — WebforAI 주제별 데이터 위키 패키지`,
        `생성일: ${today}`,
        `원문 URL: ${url}`,
        '',
        '포함된 파일:',
        ...htmlFiles.map((n) => `- ${n}`),
        '- sitemap.xml (검색엔진 제출용 페이지 목록)',
        '- robots.recommended.txt (AI 검색 봇 허용 예시)',
        '- dataset.json (Fact ID · 출처 · 미확인 항목 · 숫자 규칙 포함)',
        '- rules.json (입장마감·요금·연령·취소 계산 규칙)',
        '- schema.jsonld (Schema.org 구조화 데이터)',
        '- llms.txt (참고용 목차 파일)',
        '',
        '설계 근거: WebforAI 백서 (2026-12-26) 4·5·6장',
        '- 첫 화면은 짧게 유지하고 주제별로 나누어 AI가 필요한 문서만 빠르게 읽도록 구성했습니다.',
        '- 확인되지 않은 항목은 별도 목록으로 적어 AI가 없는 정보를 찾아 헤매지 않게 했습니다.',
      ].join('\n'),
    },
  );

  const zipBytes = createZip(files);
  return {
    files,
    zipBytes,
    summary: {
      htmlPages: htmlFiles.length,
      shortQaPages: shortQaPages.length,
      totalFiles: files.length,
      zipBytes: zipBytes.length,
      rulesCount: rules.length,
      notConfirmedCount: activeGaps.length,
    },
  };
}
