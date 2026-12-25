// Deep HTML / Markdown / JSON parser with DOM telemetry, noise classification,
// Schema.org JSON-LD inspection, and Fact Burial Depth tracking.

export const byteLength = (text) => new TextEncoder().encode(String(text || '')).length;
export const cleanText = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();

function walkJsonRows(obj, add, key = '', depth = 0) {
  if (depth > 20) return;
  if (obj && typeof obj === 'object') {
    for (const [k, v] of Object.entries(obj)) {
      if (k === '@context') continue;
      walkJsonRows(v, add, [key, k].filter(Boolean).join('.').slice(-90), depth + 1);
    }
  } else if (obj != null && String(obj).trim()) {
    add(`${key} · ${String(obj)}`, 'JSON', 'ldjson');
  }
}

function flattenLdNodes(blocks) {
  const nodes = [];
  const visit = (item) => {
    if (!item || typeof item !== 'object') return;
    if (Array.isArray(item)) {
      item.forEach(visit);
      return;
    }
    if (Array.isArray(item['@graph'])) {
      item['@graph'].forEach(visit);
    }
    if (item['@type']) {
      nodes.push(item);
    }
  };
  blocks.forEach(visit);
  return nodes;
}

export function parseDocument(doc) {
  const t0 = performance.now();
  const rows = [];
  const raw = String(doc.raw || '');
  const rawBytes = doc.size || byteLength(raw);

  // A bold subheading speaks only for the box it stands in. Rows count the boxes closed before them,
  // so the reader knows when the heading above that box applies again.
  let closed = 0;
  function add(text, kind = '본문', zone = 'main', extra = {}) {
    const s = cleanText(text);
    if (!s) return;
    if (rows.length > 15000) return;
    if (closed) extra = { ...extra, closed };
    const nav = zone === 'nav' || zone === 'header';
    const footer = zone === 'footer';
    for (let i = 0; i < s.length; i += 340) {
      rows.push({
        id: rows.length + 1,
        text: s.slice(i, i + 340),
        kind,
        zone,
        nav,
        footer,
        ...(i ? { cont: true } : null),
        ...extra,
      });
    }
  }

  const telemetry = {
    rawBytes,
    domNodes: 0,
    scriptCount: 0,
    styleCount: 0,
    svgCount: 0,
    imgCount: 0,
    imgWithoutAlt: 0,
    tableCount: 0,
    maxDomDepth: 0,
    semanticTags: 0,
    title: '',
    description: '',
    ogTitle: '',
    siteName: '',
    ogDescription: '',
    canonical: '',
    hreflangs: [],
    robotsMeta: '',
    jsonLdBlocks: [],
    jsonLdNodes: [],
    jsonLdTypes: [],
    brokenCommentLeaks: 0,
  };

  if (doc.format === 'JSON') {
    let obj;
    try {
      obj = JSON.parse(raw);
    } catch {
      throw new Error('JSON 문서 형식이 올바르지 않습니다.');
    }
    walkJsonRows(obj, add);
    telemetry.jsonLdBlocks = [obj];
    telemetry.jsonLdNodes = flattenLdNodes([obj]);
    telemetry.jsonLdTypes = [...new Set(telemetry.jsonLdNodes.flatMap((n) => (Array.isArray(n['@type']) ? n['@type'] : [n['@type']])))];
  } else if (doc.format === 'HTML') {
    const htmlDoc = new DOMParser().parseFromString(raw, 'text/html');
    const root = htmlDoc.documentElement;

    // Collect full DOM telemetry before stripping non-content tags
    telemetry.domNodes = root.querySelectorAll('*').length;
    telemetry.scriptCount = root.querySelectorAll('script').length;
    telemetry.styleCount = root.querySelectorAll('style, link[rel="stylesheet"]').length;
    telemetry.svgCount = root.querySelectorAll('svg').length;
    const imgs = [...root.querySelectorAll('img')];
    telemetry.imgCount = imgs.length;
    telemetry.imgWithoutAlt = imgs.filter((img) => !cleanText(img.getAttribute('alt'))).length;
    telemetry.tableCount = root.querySelectorAll('table').length;
    telemetry.semanticTags = root.querySelectorAll('main, article, section, dl, time, address').length;

    telemetry.title = cleanText(htmlDoc.querySelector('title')?.textContent);
    telemetry.description = cleanText(htmlDoc.querySelector('meta[name="description"]')?.getAttribute('content'));
    telemetry.ogTitle = cleanText(htmlDoc.querySelector('meta[property="og:title"]')?.getAttribute('content'));
    telemetry.siteName = cleanText(htmlDoc.querySelector('meta[property="og:site_name"]')?.getAttribute('content'));
    telemetry.ogDescription = cleanText(htmlDoc.querySelector('meta[property="og:description"]')?.getAttribute('content'));
    telemetry.canonical = cleanText(htmlDoc.querySelector('link[rel="canonical"]')?.getAttribute('href'));
    telemetry.robotsMeta = cleanText(htmlDoc.querySelector('meta[name="robots"]')?.getAttribute('content'));
    telemetry.hreflangs = [...htmlDoc.querySelectorAll('link[rel="alternate"][hreflang]')].map((l) => l.getAttribute('hreflang'));

    if (telemetry.title) add(telemetry.title, '제목', 'meta');
    if (telemetry.description) add(telemetry.description, '설명', 'meta');

    for (const tag of htmlDoc.querySelectorAll('script[type="application/ld+json"]')) {
      try {
        const parsed = JSON.parse(tag.textContent);
        telemetry.jsonLdBlocks.push(parsed);
      } catch {
        // Malformed JSON-LD ignored safely
      }
    }
    telemetry.jsonLdNodes = flattenLdNodes(telemetry.jsonLdBlocks);
    telemetry.jsonLdTypes = [
      ...new Set(
        telemetry.jsonLdNodes.flatMap((n) => (Array.isArray(n['@type']) ? n['@type'] : [n['@type']])).filter(Boolean)
      ),
    ];

    const bodyRoot = htmlDoc.body || root;
    // Keep meaningful <noscript> fallback text, dropping only "enable JavaScript" warnings.
    for (const ns of bodyRoot.querySelectorAll('noscript')) {
      const txt = cleanText(ns.textContent);
      if (!txt || /javascript|자바스크립트|script를\s*활성|지원하지\s*않/i.test(txt)) ns.remove();
    }
    // Strip non-rendered elements for visible DOM text walk
    bodyRoot
      .querySelectorAll('script, style, svg, template, iframe, title, object, canvas, [hidden], [aria-hidden="true"]')
      .forEach((el) => el.remove());

    for (const br of bodyRoot.querySelectorAll('br')) br.replaceWith(' / ');
    for (const img of bodyRoot.querySelectorAll('img[alt]')) {
      const alt = cleanText(img.getAttribute('alt'));
      if (alt) img.replaceWith(` [이미지: ${alt}] `);
    }

    let buf = '';
    let curZone = 'main';
    const flush = () => {
      if (buf.trim()) {
        if (/-->/.test(buf)) telemetry.brokenCommentLeaks++;
        add(buf, curZone === 'nav' || curZone === 'header' ? '탐색' : curZone === 'footer' ? '푸터' : '본문', curZone);
      }
      buf = '';
    };

    const blockRe =
      /^(HEADER|FOOTER|MAIN|NAV|P|DIV|LI|UL|OL|SECTION|ARTICLE|BUTTON|ADDRESS|DL|TABLE|ASIDE|FIGURE|H[1-6]|TR|PRE|BLOCKQUOTE|CAPTION)$/;

    // Many sites mark a subheading only with bold text: "<em>인천공항 출발 시</em><ul>…". It must open
    // its line and introduce a block, and a phone number, price or time is a value, not a heading.
    const boxes = new Set();
    const isSubheading = (node) => {
      const text = cleanText(node.textContent);
      if (/[^\s/]/.test(buf) || text.length < 2 || text.length > 40 || !/\p{L}/u.test(text)) return false;
      if (/[.!?:]$|\d{3}|\d:\d|\[이미지/.test(text)) return false;
      const siblings = node.parentElement ? [...node.parentElement.childNodes] : [];
      const next = siblings
        .slice(siblings.indexOf(node) + 1)
        .find((n) => (n.nodeType === 1 ? n.tagName !== 'BUTTON' : n.nodeType === 3 && /[^\s/]/.test(n.nodeValue)));
      return /^(UL|OL|DL|TABLE|DIV|P)$/.test(next?.tagName || '') && !!cleanText(next.textContent);
    };

    // A description list can wrap a whole section, so its tables, headings and paragraphs are read
    // as well. A name with no description of its own becomes the heading of what follows.
    function walkList(list, zone, depth, state) {
      const settle = () => {
        if (state.key) add(state.key, '제목', zone, { sub: true });
        if (state.key) state.opened = true;
        state.key = '';
      };
      if (depth > 140) return;
      for (const child of [...list.childNodes]) {
        if (child.nodeType !== 1) {
          if (cleanText(child.nodeValue).replace(/\//g, '')) {
            settle();
            state.used = true;
          }
          walk(child, zone, depth);
        } else if (child.tagName === 'DT') {
          flush();
          if (!state.used) settle();
          state.key = cleanText(child.textContent);
          state.used = false;
        } else if (child.tagName === 'DD' && !child.querySelector('table, dl, h1, h2, h3, h4, h5, h6')) {
          flush();
          add([state.key, cleanText(child.textContent)].filter(Boolean).join(' · '), '항목', zone);
          state.used = true;
        } else if (child.tagName !== 'DL' && child.tagName !== 'DD' && child.querySelector('dt, dd')) {
          walkList(child, zone, depth + 1, state);
        } else {
          flush();
          // A heading of its own names what follows better than the last list name.
          if (/^H[1-6]$/.test(child.tagName) || child.querySelector('h1, h2, h3, h4, h5, h6')) {
            if (!state.used) settle();
            state.key = '';
          } else if (cleanText(child.textContent)) settle();
          state.used = true;
          if (child.tagName === 'DD') for (const inner of [...child.childNodes]) walk(inner, zone, depth + 1);
          else walk(child, zone, depth + 1);
          flush();
        }
      }
    }

    function walk(node, zone = 'main', depth = 0) {
      if (depth > telemetry.maxDomDepth) telemetry.maxDomDepth = depth;
      if (depth > 140) return;

      if (node.nodeType === 3) {
        if (curZone !== zone) flush();
        curZone = zone;
        buf += node.nodeValue;
        return;
      }
      if (node.nodeType !== 1) return;

      const tag = node.tagName;
      const cls = String(node.className || '').toLowerCase();
      const role = (node.getAttribute('role') || '').toLowerCase();

      let nextZone = zone;
      if (tag === 'NAV' || role === 'navigation' || /\b(gnb|lnb|breadcrumb|nav|menu)\b|\b(?:gnb|lnb|menu)-?depth/.test(cls)) nextZone = 'nav';
      else if (tag === 'HEADER') nextZone = 'header';
      else if (tag === 'FOOTER' || /\b(footer|family-site|copyright)\b/.test(cls)) nextZone = 'footer';
      else if (tag === 'MAIN' || tag === 'ARTICLE') nextZone = 'main';

      const isBlock = blockRe.test(tag);
      if (isBlock) flush();

      if (tag === 'TABLE' && !node.querySelector('table')) {
        const trs = [...node.querySelectorAll('tr')];
        const grid = [];
        const meta = [];
        for (let r = 0; r < trs.length; r++) {
          grid[r] ??= [];
          const cells = [...trs[r].children].filter((el) => el.tagName === 'TH' || el.tagName === 'TD');
          const inThead = trs[r].parentElement?.tagName === 'THEAD';
          const allTh = cells.length > 0 && cells.every((cell) => cell.tagName === 'TH');
          meta.push({ inThead, allTh });
          let c = 0;
          for (const cell of cells) {
            while (grid[r][c] !== undefined) c++;
            const text = cleanText(cell.textContent);
            const rs = Math.max(1, Math.min(50, parseInt(cell.getAttribute('rowspan'), 10) || 1));
            const cs = Math.max(1, Math.min(30, parseInt(cell.getAttribute('colspan'), 10) || 1));
            for (let dr = 0; dr < rs; dr++) {
              grid[r + dr] ??= [];
              for (let dc = 0; dc < cs; dc++) {
                grid[r + dr][c + dc] = { text, isTh: cell.tagName === 'TH', originRow: r, originCol: c };
              }
            }
            c += cs;
          }
        }
        const hasThead = meta.some((m) => m.inThead);
        const headerRows = new Set();
        if (hasThead) {
          meta.forEach((m, r) => {
            if (m.inThead) headerRows.add(r);
          });
        } else if (trs.length > 1 && meta[0]?.allTh) {
          for (let r = 0; r < meta.length && meta[r].allTh; r++) headerRows.add(r);
        }
        const colCount = Math.max(0, ...grid.map((row) => row.length));
        const colHeads = Array.from({ length: colCount }, (_, c) => {
          const parts = [];
          for (const r of headerRows) {
            const txt = grid[r]?.[c]?.text;
            if (txt && !parts.includes(txt)) parts.push(txt);
          }
          return parts.join(' ');
        });
        for (let r = 0; r < trs.length; r++) {
          if (headerRows.has(r)) continue;
          const row = grid[r] || [];
          const out = [];
          let lastOrigin = '';
          for (let c = 0; c < row.length; c++) {
            const cell = row[c];
            if (!cell || !cell.text) continue;
            const origin = `${cell.originRow}:${cell.originCol}`;
            if (origin === lastOrigin) continue;
            lastOrigin = origin;
            const head = colHeads[c];
            out.push(head && head !== cell.text && !cell.isTh ? `${head} ${cell.text}` : cell.text);
          }
          if (out.length) add(out.join(' | '), '표', nextZone);
        }
      } else if (tag === 'TR') {
        const cells = Array.from(node.children, (e) => cleanText(e.textContent)).filter(Boolean);
        const table = node.closest('table');
        const heads = Array.from(table?.querySelectorAll('thead tr:first-child th') || [], (e) => cleanText(e.textContent));
        const joined = cells.map((v, i) => (heads[i] && heads[i] !== v ? `${heads[i]} ${v}` : v)).join(' | ');
        add(joined, '표', nextZone);
      } else if (tag === 'DL') {
        const state = { key: '', used: true };
        walkList(node, nextZone, depth + 1, state);
        flush();
        if (!state.used && state.key) add(state.key, '제목', nextZone, { sub: true });
        if (state.opened || !state.used) closed++;
      } else if (/^H[1-6]$/.test(tag)) {
        add(node.textContent, '제목', nextZone);
      } else if (tag === 'A') {
        const text = cleanText(node.textContent);
        if (nextZone === 'nav' || nextZone === 'header') {
          add(text, '탐색', nextZone);
        } else {
          buf += ' ' + text + ' ';
        }
      } else if (/^(STRONG|EM|B)$/.test(tag) && isSubheading(node)) {
        buf = '';
        add(node.textContent, '제목', nextZone, { sub: true });
        boxes.add(node.parentElement);
      } else {
        for (const child of node.childNodes) walk(child, nextZone, depth + 1);
        if (boxes.has(node)) {
          flush();
          closed++;
        }
      }

      if (isBlock) flush();
    }

    for (const child of bodyRoot.childNodes) walk(child, 'main', 1);
    flush();

    for (const block of telemetry.jsonLdBlocks) {
      walkJsonRows(block, add);
    }
  } else {
    // Markdown or WebforAI structured document
    if (doc.lineage) {
      const lines = raw.split('\n');
      lines.forEach((line, idx) => {
        const trimmed = line.trim();
        // A null lineage marks a heading that only groups the lines below it.
        if (!trimmed || doc.lineage[idx] === null) return;
        const text = trimmed.replace(/^(?:#{1,4}\s+|[-*]\s+)/, '');
        rows.push({
          id: rows.length + 1,
          text,
          kind: trimmed.startsWith('#') ? '제목' : text.includes('|') ? '표' : text.includes(' · ') ? '항목' : '본문',
          zone: 'main',
          nav: false,
          footer: false,
          sourceIds: doc.lineage[idx] || [],
          ...(doc.sources?.[idx] ? { external: doc.sources[idx] } : null),
        });
      });
    } else {
      const titleMatch = raw.match(/^Title:\s*(.+)$/m);
      if (titleMatch) {
        telemetry.title = cleanText(titleMatch[1]);
        add(telemetry.title, '제목', 'meta');
      }
      const body = raw.split('Markdown Content:').at(-1);
      for (const line of body.split(/\r?\n/)) {
        const s = line
          .replace(/^(?:#+|[-*])\s+/, '')
          .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
          .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1');
        if (!/^[-=:|\s]*$/.test(s)) {
          add(s, line.startsWith('#') ? '제목' : s.includes('|') ? '표' : '본문', 'main');
        }
      }
    }
  }

  if (!rows.length) {
    throw new Error('문서에서 판독 가능한 텍스트 구절을 찾지 못했습니다.');
  }

  // Compute Noise vs Signal metrics
  const noiseRows = rows.filter((r) => r.nav || r.footer);
  const coreRows = rows.filter((r) => !r.nav && !r.footer && r.zone !== 'ldjson');
  const fullText = rows.map((r) => r.text).join('\n');
  const coreText = coreRows.map((r) => r.text).join('\n');
  const coreBytes = byteLength(coreText);
  const totalTextBytes = Math.max(1, byteLength(fullText));

  // Signal-to-Noise Ratio: how much of the ingested payload is actual core facts/content
  const htmlSignalPct = Math.min(98, Math.round((coreBytes / Math.max(1, rawBytes)) * 1000) / 10);
  const textSignalPct = Math.min(100, Math.round((coreBytes / totalTextBytes) * 1000) / 10);

  return {
    rows,
    coreRows,
    noiseRows,
    fullText,
    coreText,
    parseMs: Math.max(0.1, Math.round((performance.now() - t0) * 100) / 100),
    telemetry: {
      ...telemetry,
      totalRows: rows.length,
      coreRowCount: coreRows.length,
      noiseRowCount: noiseRows.length,
      coreBytes,
      htmlSignalPct,
      textSignalPct,
      noisePct: Math.round((100 - htmlSignalPct) * 10) / 10,
    },
  };
}
