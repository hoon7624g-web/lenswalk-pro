// Phase 3: Franchise Multi-Branch Bulk Comparison Report View.
// Renders cleanly inside #simpleResult using the same minimalist .rs-* visual language.

import { icon, mountIcons } from './icons.js?v=lens6';

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};

const btn = (cls, label, onclick, glyph = '') => {
  const b = el('button', cls);
  b.type = 'button';
  if (glyph) b.innerHTML = icon(glyph, 16);
  b.append(el('span', '', label));
  b.onclick = onclick;
  return b;
};

export function renderMultiBranchReport(report, callbacks = {}) {
  const wrap = el('div', 'rs-wrap mb-wrap');
  if (!report) return wrap;
  const { summary, branches } = report;

  // 1. Summary KPI Band
  const top = el('section', 'rs-sec rs-score mb-top');
  const title = el('h2', 'rs-name', `다지점 일괄 AI 진단 비교 (${summary.succeeded}/${summary.total}곳)`);
  title.id = 'simpleResultTitle';
  title.tabIndex = -1;
  const lead = el(
    'p',
    'rs-lead',
    '프랜차이즈·멀티지점의 문서 형식 점수, AI 검색 봇 차단, 100문항 글 확인, 수치 충돌을 한 표로 비교합니다.',
  );

  const kpis = el('div', 'mb-kpis tnum');
  const addKpi = (label, value, sub = '', warn = false) => {
    const card = el('div', 'mb-kpi' + (warn ? ' is-warn' : ''));
    card.append(el('span', '', label), el('strong', '', value));
    if (sub) card.appendChild(el('small', '', sub));
    kpis.appendChild(card);
  };
  addKpi('평균 형식 점수', `${summary.avgScoreA} → ${summary.avgScoreB}`, '기존 웹 → 위키 (100점)');
  addKpi('평균 100문항 확인', `${summary.avgHundredA} → ${summary.avgHundredB}`, '글로 답이 적힌 문항 수');
  addKpi('AI 검색 봇 차단', `${summary.botBlockedCount}곳`, `점검 ${summary.succeeded}곳 중`, summary.botBlockedCount > 0);
  addKpi('내부 수치 충돌', `${summary.conflictBranches}곳`, `예약 준비 미비 ${summary.missingActCount}곳`, summary.conflictBranches > 0);

  top.append(title, lead, kpis);

  // Governance findings
  if (summary.governanceFindings?.length) {
    const findings = el('ul', 'mb-findings');
    for (const f of summary.governanceFindings) findings.appendChild(el('li', '', f));
    top.appendChild(findings);
  }

  // 2. Branch-by-branch comparison table
  const tableSec = el('section', 'rs-sec mb-table-sec');
  tableSec.append(
    el('h3', 'rs-title', '지점별 진단 현황'),
    el('p', 'rs-lead', '지점을 선택하면 해당 사이트의 5고비·100문항·위키 생성 화면으로 바로 이동합니다.'),
  );
  const scroller = el('div', 'mb-scroll');
  const table = el('table', 'rs-table mb-table tnum');
  const headTr = el('tr');
  for (const h of ['지점', '기존 점수', '위키 점수', 'AI 검색 봇', '100문항', '내부 충돌', '주요 막힌 고비', '']) {
    headTr.appendChild(el('th', '', h));
  }
  table.appendChild(headTr);

  for (const b of branches) {
    const tr = el('tr', b.ok ? '' : 'is-err');
    const nameCell = el('th');
    nameCell.append(el('div', 'mb-bname', b.name));
    const link = el('a', 'mb-bhost', b.host || b.url);
    link.href = b.url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    nameCell.appendChild(link);
    tr.appendChild(nameCell);

    if (!b.ok) {
      const errTd = el('td', 'mb-err', b.error || '수집 실패');
      errTd.colSpan = 7;
      tr.appendChild(errTd);
    } else {
      tr.append(
        el('td', '', `${b.totalA} (${b.gradeA})`),
        el('td', 'is-strong', `${b.totalB} (${b.gradeB})`),
        el('td', b.botBlockedCount > 0 ? 'is-danger' : '', b.botStatus),
        el('td', '', `${b.hundredA} → ${b.hundredB}/${b.hundredTotal}`),
        el('td', b.internalConflicts > 0 ? 'is-danger' : '', b.internalConflicts ? `${b.internalConflicts}건` : '0건'),
        el('td', '', b.bottleneck),
      );
      const actTd = el('td');
      actTd.appendChild(btn('rs-text-btn', '상세 열기', () => callbacks.onOpenBranch?.(b)));
      tr.appendChild(actTd);
    }
    table.appendChild(tr);
  }
  scroller.appendChild(table);
  tableSec.appendChild(scroller);

  // 3. Export & back actions
  const actionSec = el('section', 'rs-sec rs-save');
  actionSec.appendChild(el('h3', 'rs-title', '다지점 진단표 저장'));
  const actions = el('div', 'rs-actions');
  actions.append(
    btn('action rs-primary', '다지점 비교표 (CSV)', () => callbacks.onDownloadCsv?.(), 'download'),
    btn('rs-second', '요약 이미지 (PNG)', () => callbacks.onDownloadPng?.(), 'image'),
    btn('rs-second', '다지점 JSON 저장', () => callbacks.onDownloadJson?.()),
    btn('rs-second', '단일 사이트 진단으로 돌아가기', () => callbacks.onBackSingle?.()),
  );
  actionSec.appendChild(actions);

  wrap.append(top, tableSec, actionSec);
  mountIcons(wrap);
  return wrap;
}
