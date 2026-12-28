// 결과 화면. 한 화면에 한 가지만 말한다: 점수 → 질문 비교 → 만든 방법 → 고칠 곳 → 저장.
// 수치의 근거와 검증 기록은 지우지 않고 "자세히 보기"에 접어 둔다.

import { icon, mountIcons } from './icons.js?v=lens6';
import { hostOf, originOf } from '../engine/external.js?v=lens6';
import { botsByRole } from '../engine/crawler.js?v=lens6';
import { askHundred } from '../engine/hundred.js?v=lens6';
import { explainWiki } from '../engine/making.js?v=lens6';
import { buildPage } from '../engine/page.js?v=lens6';
import { suggestQuestions } from '../engine/questions.js?v=lens6';
import {
  AI_CHANNEL_MAP,
  CLIENT_SIX_CHECKS,
  PILOT_FOUR_STEPS,
  WHITEPAPER_FINDINGS,
  WHITEPAPER_META,
  WHITEPAPER_NOT_PROMISED,
  WHITEPAPER_REFS,
} from '../engine/whitepaper.js?v=lens6';
import { KINDS } from '../data/hundred.js?v=lens6';

const fmtKB = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(2)} MB` : `${(b / 1024).toFixed(1)} KB`);
const fmtInt = (n) => Math.round(Number(n) || 0).toLocaleString('ko-KR');

function openSceneDialog(scenes, startIdx, host) {
  let idx = Math.max(0, Math.min(scenes.length - 1, startIdx));
  const dialog = document.createElement('dialog');
  dialog.className = 'frame-viewer';
  dialog.setAttribute('aria-label', '기존 웹 화면 확대');
  dialog.innerHTML =
    '<div><strong></strong><button type="button" aria-label="닫기">' +
    icon('x', 20) +
    '</button></div><img alt=""/><div><button type="button" aria-label="이전 화면">' +
    icon('chevron-left', 18) +
    '</button><span></span><button type="button" aria-label="다음 화면">' +
    icon('chevron-right', 18) +
    '</button></div>';
  dialog.querySelector('strong').textContent = host || '기존 웹 화면';
  const [close, prev, next] = dialog.querySelectorAll('button');
  const img = dialog.querySelector('img');
  const counter = dialog.querySelector('span');
  const draw = () => {
    const s = scenes[idx];
    img.src = s.image;
    img.alt = s.title || `화면 ${idx + 1}`;
    counter.textContent = `${idx + 1} / ${scenes.length}`;
    prev.disabled = idx === 0;
    next.disabled = idx === scenes.length - 1;
  };
  prev.onclick = () => {
    idx = Math.max(0, idx - 1);
    draw();
  };
  next.onclick = () => {
    idx = Math.min(scenes.length - 1, idx + 1);
    draw();
  };
  close.onclick = () => dialog.close();
  dialog.onclick = (e) => {
    if (e.target === dialog) dialog.close();
  };
  dialog.onclose = () => dialog.remove();
  draw();
  document.body.append(dialog);
  dialog.showModal();
}

const el = (tag, cls, text) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
};
const section = (id, cls, title, lead) => {
  const sec = el('section', 'rs-sec ' + cls);
  sec.id = id;
  if (title) sec.appendChild(el('h3', 'rs-title', title));
  if (lead) sec.appendChild(el('p', 'rs-lead', lead));
  return sec;
};
const button = (cls, label, onclick, name) => {
  const b = el('button', cls);
  b.type = 'button';
  if (name) b.innerHTML = icon(name, 18);
  b.append(el('span', '', label));
  b.onclick = onclick;
  return b;
};
const nameB = (docB) => (docB.supplied ? '비교 문서' : 'AI 위키');

// 1. 점수
function renderScore(state) {
  const { scorecard, docB, profile, docA } = state;
  const sec = section('stageScore', 'rs-score');
  const title = el('h2', 'rs-name', profile.name);
  title.id = 'simpleResultTitle';
  title.tabIndex = -1;
  const link = el('a', 'rs-host', hostOf(docA.url));
  link.href = docA.url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  const num = el('div', 'rs-numbers tnum');
  for (const [cls, label, value] of [['is-a', '기존 웹', scorecard.totalA], ['is-b', nameB(docB), scorecard.totalB]]) {
    const box = el('div', cls);
    box.append(el('strong', '', value), el('span', '', label));
    num.appendChild(box);
  }
  const rows = el('dl', 'rs-bars tnum');
  for (const p of scorecard.pillars) {
    const row = el('div');
    const bar = el('dd', 'rs-bar');
    bar.setAttribute('aria-hidden', 'true');
    // 짧은 막대를 위에 그려 어느 쪽이 낮아도 가려지지 않게 하고, 같으면 반씩 나눠 보여 준다.
    if (p.aScore === p.bScore) bar.classList.add('is-tie');
    const order = p.aScore > p.bScore ? ['a', 'b'] : ['b', 'a'];
    for (const side of order) {
      const line = el('i', 'is-' + side);
      line.style.width = (p[side + 'Score'] / p.max) * 100 + '%';
      bar.appendChild(line);
    }
    const val = el('dd', 'rs-val');
    // 화면에는 숫자만, 화면 낭독기에는 어느 쪽 점수인지까지 전한다.
    val.append(el('span', '', p.aScore), el('b', '', p.bScore), el('span', 'rs-hidden', '기존 웹 ' + p.aScore + '점, ' + nameB(docB) + ' ' + p.bScore + '점, ' + p.max + '점 만점'));
    for (const n of [...val.children].slice(0, 2)) n.setAttribute('aria-hidden', 'true');
    row.append(el('dt', '', p.name), bar, val);
    rows.appendChild(row);
  }
  sec.append(title, link, num, el('p', 'rs-lead', '문서 형식과 구조를 100점으로 본 점수입니다. AI 답변의 정확도를 뜻하지는 않습니다.'), rows);
  const gate = scorecard.crawlerGate?.a;
  if (gate?.status === 'fail') sec.appendChild(el('p', 'rs-alert', 'AI 검색 봇 ' + gate.blockedCount + '종이 차단되어 있습니다. robots.txt를 먼저 확인하세요.'));
  if (state.docB?.review) {
    const rv = state.docB.review;
    sec.appendChild(
      el(
        'p',
        'rs-approved-pill',
        `담당자 승인본 적용됨 (${rv.reviewer} · ${rv.reviewedAt} · 충돌 확정 ${rv.resolvedCount}건 · 보완 ${rv.promotedCount + rv.addedCount}건 · 미확인 ${rv.notConfirmedCount}건)`,
      ),
    );
  }
  if (state.snapshotDiff) {
    const d = state.snapshotDiff;
    const totalChanges = d.added.length + d.removed.length + d.changed.length;
    const diffBox = el('details', 'rs-diff-box');
    diffBox.appendChild(
      el(
        'summary',
        '',
        totalChanges
          ? `이전 점검(${d.prevDate}) 대비 변경 ${totalChanges}건 감지 · 추가 +${d.added.length} · 수정 ${d.changed.length} · 삭제 -${d.removed.length}`
          : `이전 점검(${d.prevDate})과 정리된 사실(${d.unchangedCount}건)이 동일합니다`,
      ),
    );
    if (totalChanges) {
      const body = el('div', 'rs-fold-body');
      for (const c of d.changed.slice(0, 6)) body.appendChild(el('p', '', `[수정] ${c.label}: ${c.before} → ${c.after}`));
      for (const a of d.added.slice(0, 6)) body.appendChild(el('p', '', `[추가] ${a.label ? a.label + ' · ' : ''}${a.text}`));
      for (const r of d.removed.slice(0, 6)) body.appendChild(el('p', '', `[삭제] ${r.label ? r.label + ' · ' : ''}${r.text}`));
      diffBox.appendChild(body);
    }
    sec.appendChild(diffBox);
  }
  return sec;
}

// 1.5. WebforAI 백서: AI가 답하기까지 넘는 다섯 고비 진단
const GATE_LABEL = { pass: '양호', warn: '보완', fail: '막힘', info: '예시' };
function renderFiveGates(state) {
  const gates = state.fiveGates;
  if (!gates?.length) return null;
  const sec = section(
    'stageGates',
    'rs-gates',
    'AI가 답하기까지 넘는 다섯 고비',
    'WebforAI 백서(2026.12.26)의 5단계 기준으로 지금 사이트가 어디에서 막히는지 확인합니다.',
  );
  const strip = el('ol', 'rs-gate-grid');
  for (const g of gates) {
    const li = el('li', 'rs-gate is-' + g.status);
    const head = el('div', 'rs-gate-head');
    head.append(el('span', 'rs-gate-num', String(g.step)), el('strong', '', g.name), el('em', 'rs-gate-tag', GATE_LABEL[g.status] || '확인'));
    li.append(head, el('p', 'rs-gate-val', g.value), el('p', 'rs-gate-desc', g.detail));
    strip.appendChild(li);
  }
  sec.appendChild(strip);
  return sec;
}

// 질문 100개: 답이 글로 적혀 있는지 두 문서를 같은 규칙으로 찾고, 찾은 문장을 함께 보여 준다
const picked = new WeakMap(); // 방문자가 고른 업종. 질문을 바꿔 화면을 다시 그려도 남는다
const asked = new WeakMap();
function hundredOf(state, kind) {
  if (!asked.has(state.docB)) asked.set(state.docB, new Map());
  const done = asked.get(state.docB);
  if (!done.has(kind)) done.set(kind, askHundred({ ...state, kind }));
  return done.get(kind);
}
function renderHundred(state, callbacks = {}) {
  const { docB, parsedA, parsedB } = state;
  if (!parsedA?.rows || !parsedB?.rows) return null;
  const r = hundredOf(state, picked.get(docB) || null);
  const b = nameB(docB);
  const short = docB.supplied ? b : '위키';
  const sec = section('stageHundred', 'rs-hundred', '고객이 물어볼 질문 ' + r.total + '개',
    '질문의 답이 글로 적혀 있는지 두 문서에서 똑같이 찾았습니다. ' +
      (docB.supplied
        ? '입력한 두 페이지의 글만 비교했습니다.'
        : r.places > 1
          ? '기존 웹은 입력한 페이지 1곳, 위키는 ' + r.places + '곳을 읽었습니다.'
          : '두 문서 모두 입력한 페이지 1곳의 글만 담았습니다.') +
      (r.whole ? '' : ' 글이 매우 길어 앞부분만 확인했습니다.'));

  const kind = el('p', 'rs-kind');
  const label = el('label', '', '업종');
  const select = el('select');
  label.htmlFor = select.id = 'hundredKind';
  for (const [value, { name }] of Object.entries(KINDS)) select.add(new Option(name, value, false, value === r.kind));
  select.onchange = () => {
    picked.set(docB, select.value);
    callbacks.onKindChange?.(select.value);
    sec.replaceWith(renderHundred(state, callbacks));
    document.getElementById('hundredKind')?.focus();
  };
  kind.append(label, select);

  const folds = el('div', 'rs-fold');
  const rowOf = new Map();
  const line = (cls, name, hit) => {
    const row = el('div', cls);
    row.append(el('dt', '', name), el('dd', '', hit.text));
    if (hit.data) row.appendChild(el('dd', 'rs-step-from', '화면에는 보이지 않는 구조화 데이터'));
    if (hit.source) {
      const from = el('dd', 'rs-step-from', '출처 ');
      const ok = /^https?:\/\//i.test(hit.source.url || '');
      const a = el(ok ? 'a' : 'span', '', hit.source.name);
      if (ok) Object.assign(a, { href: hit.source.url, target: '_blank', rel: 'noopener noreferrer' });
      from.appendChild(a);
      row.appendChild(from);
    }
    return row;
  };
  const fold = (title, test, note, extra = null) => {
    const items = r.items.filter(test);
    if (!items.length) return;
    const d = el('details');
    d.appendChild(el('summary', '', title + ' ' + items.length + '개'));
    const box = el('div', 'rs-fold-body');
    if (note) box.appendChild(el('p', '', note));
    if (extra) box.appendChild(extra);
    let group = null, list = null;
    for (const item of items) {
      if (item.group !== group) {
        group = item.group;
        list = el('ul', 'rs-qs');
        box.append(el('h4', '', group), list);
      }
      const li = el('li');
      li.tabIndex = -1;
      li.appendChild(el('p', '', item.q));
      if (item.a || item.b) {
        const pair = el('dl', 'rs-step-pair');
        if (item.a) pair.appendChild(line('is-a', '기존 웹', item.a));
        if (item.b) pair.appendChild(line('is-b', short, item.b));
        li.appendChild(pair);
      }
      list.appendChild(li);
      rowOf.set(item, li);
    }
    d.appendChild(box);
    folds.appendChild(d);
  };
  fold(short + '에만 답이 있는 질문', (x) => !x.a && x.b);
  fold('두 문서에 모두 답이 있는 질문', (x) => x.a && x.b);
  fold('기존 웹에만 답이 있는 질문', (x) => x.a && !x.b, docB.supplied ? '' : '위키에 옮기지 않은 메뉴 이름이나 글에서 찾은 답입니다.');
  const gapExtra =
    !docB.supplied && docB.notConfirmed?.length
      ? (() => {
          const p = el('p', 'rs-gap-banner');
          p.append(
            el(
              'span',
              '',
              `핵심 ${docB.notConfirmed.length}건은 생성된 위키의 「공식 자료에서 확인되지 않은 항목」에 자동 반영했습니다(백서 6장: 없는 정보 명시 시 AI 탐색 60→3회). `,
            ),
            button('rs-text-btn', '미확인 항목 검수·수정', () => callbacks.onOpenWorkbench?.()),
          );
          return p;
        })()
      : null;
  fold('답을 찾지 못한 질문', (x) => !x.a && !x.b, '홈페이지에 글로 적어 두면 고객과 AI가 바로 찾을 수 있는 내용입니다. 이미 있다면 이미지 속 글자이거나 아직 읽지 않은 페이지에 있을 수 있습니다.', gapExtra);

  // 화면 낭독기와 키보드로는 아래 목록이 같은 내용을 전하므로 칸은 보는 용도로만 둔다.
  const boards = el('div', 'rs-boards');
  for (const [side, name, count] of [['a', '기존 웹', r.a], ['b', b, r.b]]) {
    const box = el('div', 'is-' + side);
    const head = el('p');
    head.append(el('span', '', name), el('strong', '', count), el('span', 'rs-hidden', '개 질문에 답이 있음'));
    const cells = el('div', 'rs-cells');
    cells.setAttribute('aria-hidden', 'true');
    for (const item of r.items) {
      const cell = el('i', item[side] ? 'is-on' : '');
      cell.title = item.q;
      cell.onclick = () => {
        const li = rowOf.get(item);
        li.closest('details').open = true;
        li.scrollIntoView({ block: 'center' });
        li.focus({ preventScroll: true });
      };
      cells.appendChild(cell);
    }
    box.append(head, cells);
    boards.appendChild(box);
  }

  sec.append(kind, boards, el('p', 'rs-aside', '한 칸이 질문 하나이고, 답이 있으면 채워집니다. 칸을 누르면 찾은 문장이 열립니다.'), folds,
    el('p', 'rs-aside rs-note', '질문은 Lenswalk가 업종별로 정했습니다. 답은 낱말과 값이 함께 적혀 있는지 규칙으로 찾은 것이라 잘못 찾은 문장이 섞일 수 있고, AI 답변의 정확도를 뜻하지는 않습니다.'));
  return sec;
}

// 만든 방법: 이 사이트에서 실제로 센 숫자와 실제 줄로만 설명한다
function renderMade(state, callbacks) {
  const m = explainWiki(state.docA, state.docB);
  if (!m) return null;
  const lead = m.read
    ? (m.places > 1 ? '페이지 ' + m.places + '곳의 글 ' : '글 ') + fmtInt(m.read) + '줄을 위키 ' + fmtInt(m.count) + '줄로 정리했습니다.'
    : m.places + '곳에서 찾은 내용을 위키 ' + fmtInt(m.count) + '줄로 정리했습니다.';
  const sec = section('stageMade', 'rs-made', '이 위키를 이렇게 만들었습니다', lead);
  const list = el('ol', 'rs-steps');
  const step = (number, unit, title, text, example) => {
    const li = el('li');
    const num = el('p', 'rs-step-num');
    num.append(el('strong', '', fmtInt(number)), el('span', '', unit));
    const body = el('div');
    body.append(el('h4', '', title), el('p', '', text));
    if (example) body.appendChild(example);
    li.append(num, body);
    list.appendChild(li);
  };
  const linkTo = (name, url) => {
    const ok = /^https?:\/\//i.test(url || '');
    const a = el(ok ? 'a' : 'span', '', name);
    if (ok) Object.assign(a, { href: url, target: '_blank', rel: 'noopener noreferrer' });
    return a;
  };

  const SHOWN = 6;
  let pages = null;
  if (m.pages.length) {
    pages = el('p', 'rs-step-links');
    for (const p of m.pages.slice(0, SHOWN)) pages.appendChild(linkTo(p.name, p.url));
    if (m.pages.length > SHOWN) pages.appendChild(el('span', '', '외 ' + (m.pages.length - SHOWN) + '곳'));
  }
  step(m.places, '곳', '고객이 찾는 안내 읽기',
    m.places === 1
      ? '입력한 페이지의 본문과 표, 목록, 하단 글까지 읽습니다.'
      : '입력한 페이지에서 시작해 시간, 요금, 위치, 문의처럼 고객이 자주 묻는 안내를 함께 찾습니다.' +
          (m.outside ? ' 같은 사이트 ' + m.site + '곳과 외부 출처 ' + m.outside + '곳입니다.' : ''),
    pages);

  if (m.removed.all) {
    let words = null;
    if (m.words.length) {
      words = el('p', 'rs-step-cut');
      for (const w of m.words) words.appendChild(el('s', '', w));
    }
    const parts = [m.removed.menu && '메뉴와 하단 글 ' + m.removed.menu + '줄', m.removed.rest && '버튼과 이미지 이름 같은 글 ' + m.removed.rest + '줄'].filter(Boolean);
    step(m.removed.all, '줄', '답이 되지 않는 글 덜어내기',
      '입력한 페이지에서 ' + parts.join(', ') + '을 뺐습니다. 하단에만 있는 주소와 전화번호는 남깁니다.' +
        (m.places > 1 ? ' 다른 페이지에서는 입력한 페이지에 없는 내용만 골랐고, 시간과 요금 같은 값을 소개 글보다 먼저 담았습니다.' : ''), words);
  }

  let pair = null;
  if (m.joined) {
    pair = el('dl', 'rs-step-pair');
    const put = (cls, name, lines) => {
      const row = el('div', cls);
      row.appendChild(el('dt', '', name));
      for (const l of lines) row.appendChild(el('dd', '', l));
      pair.appendChild(row);
    };
    if (m.joined.raw.length) put('is-a', '원문', m.joined.raw);
    put('is-b', '위키', [m.joined.line]);
  }
  step(m.named, '줄', '값에 이름과 조건 붙이기', 
    '숫자만 떨어져 있으면 무엇의 값인지 알 수 없습니다. 그래서 ' + fmtInt(m.named) + '줄에 이름을 함께 적었고, 조건이 있으면 같은 줄에 두었습니다.', pair);

  let cited = null;
  if (m.cited) {
    cited = el('dl', 'rs-step-pair');
    const row = el('div', 'is-b');
    const from = el('dd', 'rs-step-from', '출처 ');
    from.appendChild(linkTo(m.cited.name, m.cited.url));
    row.append(el('dt', '', '위키'), el('dd', '', m.cited.line), from);
    cited.appendChild(row);
  }
  const from = ['입력한 페이지 ' + m.from.own + '줄', m.from.site && '같은 사이트의 다른 페이지 ' + m.from.site + '줄', m.from.outside && '외부 출처 ' + m.from.outside + '줄'].filter(Boolean);
  step(m.count, '줄', '줄마다 출처 남기기',
    from.join(', ') + '입니다. 어느 페이지에서 온 내용인지 줄마다 확인할 수 있습니다.' +
      (m.clashes ? ' 페이지끼리 서로 다른 값 ' + m.clashes + '건은 하나로 고르지 않고 함께 남겼습니다.' : ''),
    cited);

  sec.append(list, el('p', 'rs-aside', (m.whole
    ? '사이트에 적힌 글을 옮겨 정리하며, AI가 내용을 새로 지어내지 않습니다.'
    : '입력한 페이지의 글은 옮겨 정리했고, 다른 페이지와 외부 출처의 내용은 짧게 간추려 출처와 함께 적었습니다.') +
    (m.checkedAt ? ' 확인일은 ' + m.checkedAt + '입니다.' : '')),
    button('rs-text-btn', '줄별 출처 대조', () => callbacks.onInspect?.(1, null, 'source')));
  return sec;
}

// 2. 고칠 곳
function renderFixes(state) {
  const { topIssues, internalConflicts } = state.scorecard;
  if (!topIssues.length) return null;
  const sec = section('stageFix', 'rs-fix', '먼저 고칠 곳 ' + topIssues.length + '가지');
  const list = el('div', 'rs-fold');
  topIssues.forEach((item) => {
    const d = el('details');
    d.append(el('summary', '', item.title));
    const box = el('div', 'rs-fold-body');
    const own = item.pillar.startsWith('정보 일관성') && internalConflicts.length;
    if (own) {
      for (const c of internalConflicts) {
        const p = el('p', 'rs-clash');
        p.appendChild(el('b', '', c.subject));
        for (const v of c.values) {
          const ok = v.url && /^https?:\/\//i.test(v.url);
          const a = el(ok ? 'a' : 'span', '', v.label + ' ' + v.value);
          if (ok) Object.assign(a, { href: v.url, target: '_blank', rel: 'noopener noreferrer' });
          p.appendChild(a);
        }
        box.appendChild(p);
      }
    } else box.appendChild(el('p', '', item.detail));
    box.appendChild(el('p', 'rs-how', item.fix));
    d.appendChild(box);
    list.appendChild(d);
  });
  sec.appendChild(list);
  return sec;
}

// 3. 질문 비교
function renderAnswer(agent, armIndex, onInspect) {
  const box = el('div', 'rs-answer');
  const found = (agent.evidence?.length || 0) > 0;
  box.appendChild(el('span', 'rs-state' + (found ? ' is-found' : ''), found ? '근거를 찾았습니다' : '근거를 찾지 못했습니다'));
  // "관련 구절" 목록은 첫 구절만 크게 보이고 나머지는 근거 목록에 둔다.
  const lines = String(agent.answer || '').split('\n');
  const list = lines.filter((l) => l.startsWith('• ')).map((l) => l.slice(2));
  const clean = (t) => t.replace(/^Q\. .*?\? A\. /, '').replace(/\s*\(§\d+\)\s*$/, '').replace(/\s*\((?:외부 )?출처: [^)]*\)\s*$/, '');
  // 첫 구절이 "운영 시간" 같은 제목뿐이면 내용이 나올 때까지 다음 구절을 붙인다.
  const main = [];
  for (const l of list.length ? list : [lines.join('\n')]) {
    main.push(clean(l));
    if (/\d/.test(main.join(' ')) || main.join(' ').length >= 20) break;
  }
  box.appendChild(el('p', 'rs-main', main.join('\n')));
  for (const l of lines.filter((x) => list.length && !x.startsWith('• ') && x !== '관련 구절')) box.appendChild(el('p', 'rs-aside', l));
  const rows = (found ? agent.evidence : agent.near || []).slice(0, 3);
  if (rows.length) {
    const d = el('details', 'rs-cites');
    d.appendChild(el('summary', '', found ? '근거 ' + rows.length + '개 보기' : '가까운 내용 ' + rows.length + '개 보기'));
    for (const ev of rows) {
      const from = ev.external ? originOf(ev.external) + ' ' + hostOf(ev.external.url) : ev.id + '행';
      const b = button('rs-cite', ev.text, () => onInspect?.(armIndex, ev.id, armIndex === 1 ? 'source' : 'rows'));
      b.appendChild(el('small', '', from));
      d.appendChild(b);
    }
    box.appendChild(d);
  }
  if (agent.warning) box.appendChild(el('p', 'rs-aside', agent.warning));
  return box;
}

function renderCompare(state, preset, callbacks) {
  const { docA, parsedA, agentA, docB, agentB, scenes, simpleUi } = state;
  const sec = section('stageCompare', 'rs-compare', '고객 질문으로 비교해 보세요');
  const cur = agentA?.task || '';

  const form = el('form', 'hero-input-row rs-ask');
  const input = el('input');
  Object.assign(input, { type: 'text', maxLength: 220, value: cur, placeholder: '궁금한 점을 입력하세요' });
  input.setAttribute('aria-label', '비교할 질문');
  const box = el('div', 'hero-url-box');
  box.appendChild(input);
  const go = el('button', 'action hero-submit', '비교하기');
  form.append(box, go);
  form.onsubmit = (e) => {
    e.preventDefault();
    if (input.value.trim()) callbacks.onAskQuestion?.(input.value.trim());
  };
  const chips = el('div', 'hero-preset-chips rs-chips');
  const suggested =
    preset?.quickTasks ||
    (!docB.supplied && docB.entries ? suggestQuestions(docB, docA.proposed).map((x) => x.q) : null) || [
      '이 페이지의 핵심 운영시간과 마감 조건을 알려 주세요.',
      '대표 전화번호와 위치, 이용 규정을 알려 주세요.',
    ];
  for (const q of suggested.slice(0, 4)) {
    const b = button('hero-preset-chip' + (q === cur ? ' active' : ''), q.replace(/\s*근거와 함께 알려 주세요\.$/, ''), () => callbacks.onAskQuestion?.(q));
    b.setAttribute('aria-pressed', String(q === cur));
    chips.appendChild(b);
  }
  const compoundList = docB.compoundQuestions || [];
  let compoundRow = null;
  if (compoundList.length) {
    compoundRow = el('div', 'rs-compound-row');
    compoundRow.appendChild(el('span', 'rs-compound-lbl', '복합 질문 (2조건+)'));
    for (const c of compoundList.slice(0, 3)) {
      const b = el('button', 'hero-preset-chip is-compound' + (c.q === cur ? ' active' : ''));
      b.type = 'button';
      b.setAttribute('aria-pressed', String(c.q === cur));
      b.append(el('em', 'rs-compound-badge', c.conditions.slice(0, 2).join('+')), el('span', '', c.q));
      b.onclick = () => callbacks.onAskQuestion?.(c.q);
      compoundRow.appendChild(b);
    }
  }
  // 입력창은 인쇄되지 않으므로 질문 문장을 따로 둔다.
  sec.append(...[form, chips, compoundRow, el('p', 'rs-asked', '질문: ' + cur)].filter(Boolean));

  const grid = el('div', 'rs-grid');
  const colA = el('article', 'rs-col sr-col-a');
  const colB = el('article', 'rs-col sr-col-b');
  colA.append(el('h4', '', '기존 웹'), renderAnswer(agentA, 0, callbacks.onInspect));
  colB.append(el('h4', '', nameB(docB)), renderAnswer(agentB, 1, callbacks.onInspect));

  // 화면 미리보기
  const viewA = el('div', 'rs-view');
  const barA = el('div', 'rs-view-bar');
  if (scenes?.length) {
    const idx = Math.max(0, Math.min(scenes.length - 1, simpleUi.sceneIdx || 0));
    const s = scenes[idx];
    const count = el('span', '', '화면 ' + (idx + 1) + ' / ' + scenes.length);
    count.id = 'srShotCounter';
    const prev = button('rs-icon', '', () => callbacks.onSceneChange?.(idx - 1), 'chevron-left');
    const next = button('rs-icon', '', () => callbacks.onSceneChange?.(idx + 1), 'chevron-right');
    prev.setAttribute('aria-label', '이전 화면');
    next.setAttribute('aria-label', '다음 화면');
    prev.disabled = idx === 0;
    next.disabled = idx === scenes.length - 1;
    barA.append(count, prev, next);
    const stage = el('button', 'rs-shot');
    stage.type = 'button';
    stage.setAttribute('aria-label', '화면 크게 보기');
    stage.innerHTML = '<span class="sr-shot-stage" id="srShotStageA"><img id="srShotImgA" loading="lazy"><span class="sr-bbox" id="srShotBoxA" hidden></span><span class="sr-scan" id="srShotScanA" hidden></span></span>';
    Object.assign(stage.querySelector('img'), { src: s.image, alt: s.title || '기존 웹 화면' });
    stage.onclick = () => {
      if (!callbacks.onEnlargeStage?.()) openSceneDialog(scenes, idx, hostOf(docA.url));
    };
    viewA.append(stage, barA);
  } else {
    const ex = el('div', 'rs-text');
    for (const row of parsedA.rows.slice(0, 12)) ex.appendChild(el('p', agentA.evidence?.[0]?.id === row.id ? 'hit' : '', row.text));
    barA.append(el('span', '', state.captureIssue ? '화면을 캡처하지 못해 원문을 보여 드립니다' : '원문 ' + parsedA.rows.length + '행'));
    if (state.captureIssue) barA.append(button('rs-text-btn', '다시 캡처', () => callbacks.onCaptureLive?.()));
    viewA.append(ex, barA);
  }
  colA.appendChild(viewA);

  const viewB = el('div', 'rs-view');
  const barB = el('div', 'rs-view-bar');
  if (docB.supplied) {
    viewB.append(Object.assign(el('pre', 'rs-code'), { textContent: docB.raw }), barB);
    barB.append(el('span', '', hostOf(docB.url)));
  } else {
    const frame = el('iframe', 'rs-frame');
    frame.title = 'AI 위키 미리보기';
    frame.setAttribute('sandbox', 'allow-popups');
    frame.srcdoc = buildPage(docB).replace('<head>', '<head>\n<base target="_blank">');
    barB.append(el('span', '', '저장되는 위키 그대로입니다'), button('rs-text-btn', '줄별 출처 대조', () => callbacks.onInspect?.(1, agentB.evidence?.[0]?.id || null, 'source')));
    viewB.append(frame, barB);
  }
  colB.appendChild(viewB);
  grid.append(colA, colB);

  const play = button('rs-play', '8초 시연 재생', () => {
    const first = bar.hidden;
    callbacks.onToggleDemo?.();
    // 휴대전화처럼 기존 웹 화면이 보이지 않는 위치에서 시작하면 그 화면으로 옮긴다.
    const top = viewA.getBoundingClientRect().top;
    if (first && !bar.hidden && (top < 0 || top > innerHeight * 0.6)) viewA.scrollIntoView({ block: 'center' });
  });
  play.id = 'srPlayBtn';
  play.innerHTML = icon('play', 15) + '<span>8초 시연 재생</span>';
  const bar = el('div', 'sr-play-bar');
  bar.id = 'srPlayBar';
  bar.hidden = true;
  const meter = (id, cls, label, zero) =>
    '<div id="' + id + '" class="sr-meter ' + cls + '"><span class="sr-meter-lbl">' + label + '</span><strong class="sr-meter-sec">' + zero + '초</strong><span class="sr-meter-tok">0 토큰</span><em class="sr-meter-st">대기 중</em></div>';
  bar.innerHTML =
    '<div class="sr-play-top"><strong id="srPlayHeadline" aria-live="polite">두 문서를 동시에 읽고 있습니다</strong><div class="sr-play-ctrls"><span id="srPlayClock" class="tnum">0.0 / 8.0s</span><button type="button" id="srPlaySpeed" title="재생 속도 변경">1×</button><button type="button" id="srPlayClose" aria-label="시연 닫기">' +
    icon('x', 15) +
    '</button></div></div><input type="range" id="srPlaySeek" min="0" max="8000" step="10" value="0" aria-label="8초 시연 재생 위치" /><div class="sr-play-meters tnum">' +
    meter('srLiveA', 'is-a', '기존 웹', '0.0') + meter('srLiveB', 'is-b', nameB(docB), '0.00') + '</div>';
  bar.querySelector('#srPlaySeek').oninput = (e) => callbacks.onSeekDemo?.(Number(e.target.value));
  bar.querySelector('#srPlaySpeed').onclick = () => callbacks.onSpeedDemo?.();
  bar.querySelector('#srPlayClose').onclick = () => callbacks.onStopDemo?.();
  sec.append(grid, bar, play);
  return sec;
}

// 3.5. 팩트 기반 시각 구조 해부: LLM 토큰 정보 밀도 그리드 & DOM 중첩 깊이 스펙트럼
function renderVisualAnatomy(state, callbacks = {}) {
  const anatomy = state.visualAnatomy;
  if (!anatomy?.tokenGrid || !anatomy?.domSpectrum) return null;
  const { docB } = state;
  const bLabel = nameB(docB);
  const { tokenGrid, domSpectrum } = anatomy;

  const sec = section(
    'stageAnatomy',
    'rs-anatomy-sec',
    'AI가 읽는 문서 구조를 눈으로 확인하세요',
    '저장되는 실제 HTML을 같은 규칙으로 분석해 토큰 정보 비율과 태그 중첩 깊이를 시각화했습니다.',
  );

  const card = el('div', 'rs-anatomy');
  const bar = el('div', 'rs-anat-bar');
  const tabs = el('div', 'rs-anat-tabs');
  tabs.setAttribute('role', 'tablist');
  const tabTok = el('button', 'rs-anat-tab active', 'LLM 토큰 정보 밀도');
  const tabDom = el('button', 'rs-anat-tab', 'DOM 중첩 깊이');
  tabTok.type = tabDom.type = 'button';
  tabTok.setAttribute('role', 'tab');
  tabDom.setAttribute('role', 'tab');
  tabTok.setAttribute('aria-selected', 'true');
  tabDom.setAttribute('aria-selected', 'false');
  tabs.append(tabTok, tabDom);

  const pngQuick = button('rs-anat-png', '요약 이미지 저장 (PNG)', () => callbacks.onDownloadPng?.(), 'image');
  bar.append(tabs, pngQuick);

  // Panel 1: Token Density Grid (240 cells per side)
  const panelTok = el('div', 'rs-anat-panel');
  const tokGrid = el('div', 'rs-anat-cols');
  const buildTokSide = (sideCls, title, data) => {
    const col = el('div', 'rs-anat-col ' + sideCls);
    const head = el('div', 'rs-anat-head');
    head.append(el('span', '', title), el('small', 'tnum', `${fmtInt(data.totalTokens)} 토큰`));
    const matrix = el('div', 'rs-tok-matrix');
    matrix.setAttribute('aria-hidden', 'true');
    for (const kind of data.cells) {
      matrix.appendChild(el('i', 'c-' + kind));
    }
    const foot = el('div', 'rs-anat-foot tnum');
    foot.append(
      el('strong', '', `${data.signalPct}%`),
      el('span', '', '본문 정보 비율'),
      el('em', '', `핵심 ${data.factCells} · 본문 ${data.textCells} · 잡음 ${data.noiseCells}`),
    );
    col.append(head, matrix, foot);
    return col;
  };
  tokGrid.append(
    buildTokSide('is-a', '기존 웹 (원본 HTML)', tokenGrid.a),
    buildTokSide('is-b', bLabel + (docB.supplied ? '' : ' (저장 HTML)'), tokenGrid.b),
  );
  const tokLegend = el('div', 'rs-anat-legend');
  tokLegend.innerHTML =
    '<span><i class="c-fact"></i>핵심 사실</span><span><i class="c-text"></i>본문 텍스트</span><span><i class="c-noise"></i>태그·메뉴·스크립트 잡음</span>';
  panelTok.append(tokGrid, tokLegend, el('p', 'rs-anat-take', tokenGrid.summary));

  // Panel 2: DOM Nesting Depth Spectrum (48 vertical drop lines per side)
  const panelDom = el('div', 'rs-anat-panel');
  panelDom.hidden = true;
  const domCols = el('div', 'rs-anat-cols');
  const buildDomSide = (sideCls, title, data) => {
    const col = el('div', 'rs-anat-col ' + sideCls);
    const head = el('div', 'rs-anat-head');
    head.append(el('span', '', title), el('small', 'tnum', `${fmtInt(data.elementCount)}${data.unitLabel || '개 요소'}`));
    const chart = el('div', 'rs-dom-chart');
    chart.setAttribute('aria-hidden', 'true');
    for (const barItem of data.bars) {
      const pct = Math.max(8, Math.round((barItem.depth / domSpectrum.scaleMax) * 100));
      const stick = el('i', barItem.isCore ? 'is-core' : '');
      stick.style.height = pct + '%';
      stick.title = `태그 깊이 ${barItem.depth}겹`;
      chart.appendChild(stick);
    }
    const foot = el('div', 'rs-anat-foot tnum');
    foot.append(
      el('strong', '', `${data.avgCoreDepth}겹`),
      el('span', '', '핵심 정보 평균 깊이'),
      el('em', '', `전체 평균 ${data.avgDepth}겹 · 최대 ${data.maxDepth}겹`),
    );
    col.append(head, chart, foot);
    return col;
  };
  domCols.append(
    buildDomSide('is-a', '기존 웹 (원본 HTML)', domSpectrum.a),
    buildDomSide('is-b', bLabel + (docB.supplied ? '' : ' (저장 HTML)'), domSpectrum.b),
  );
  const domLegend = el('div', 'rs-anat-legend');
  domLegend.innerHTML =
    '<span><i class="c-core"></i>핵심 사실 도달 깊이</span><span><i class="c-wrap"></i>일반 래퍼·레이아웃 요소</span>';
  panelDom.append(domCols, domLegend, el('p', 'rs-anat-take', domSpectrum.summary));

  const switchTab = (mode) => {
    const isTok = mode === 'tok';
    panelTok.hidden = !isTok;
    panelDom.hidden = isTok;
    tabTok.classList.toggle('active', isTok);
    tabDom.classList.toggle('active', !isTok);
    tabTok.setAttribute('aria-selected', String(isTok));
    tabDom.setAttribute('aria-selected', String(!isTok));
  };
  tabTok.onclick = () => switchTab('tok');
  tabDom.onclick = () => switchTab('dom');

  card.append(bar, panelTok, panelDom);
  sec.appendChild(card);
  return sec;
}

// 4. 저장
function renderSave(state, callbacks) {
  const { docB } = state;
  const sec = section(
    'stageAction',
    'rs-save',
    docB.supplied ? '결과를 저장하세요' : '만든 위키를 검수하고 저장하세요',
    docB.supplied
      ? ''
      : '단일 HTML 위키뿐 아니라, 백서 5·6장 우승 구조인 주제별 분할 패키지(ZIP)와 30문항 파일럿 진단표도 바로 내려받을 수 있습니다.',
  );
  const row = el('div', 'rs-actions');
  if (!docB.supplied) {
    row.append(
      button('action rs-primary', 'AI 위키 저장', () => callbacks.onDownloadHtml?.(), 'download'),
      button('rs-second', '주제별 패키지 (ZIP)', () => callbacks.onDownloadZip?.(), 'layers-3'),
      button('rs-second', docB.review ? '담당자 검수 수정' : '검수·승인 후 저장', () => callbacks.onOpenWorkbench?.()),
    );
  }
  row.append(
    button('rs-second', '이미지로 저장 (PNG)', () => callbacks.onDownloadPng?.(), 'image'),
    button('rs-second', 'PDF로 저장', () => callbacks.onPrint?.()),
    button('rs-second', '진단 문의', () => callbacks.onOpenContact?.()),
  );
  const sub = el('div', 'rs-sub-actions');
  sub.append(
    button('rs-text-btn', '30문항 표준 진단표 (CSV)', () => callbacks.onDownload30Csv?.()),
    button('rs-text-btn', '현재 점검 스냅샷 저장 (다음 재검사 Diff)', () => callbacks.onSaveSnapshot?.()),
  );
  sec.append(row, sub);
  return sec;
}

// 5. 자세히 보기: 근거, 검증 기록, 개발자용 파일
function renderMore(state, callbacks) {
  const { scorecard, docA, docB, tokens, preIndex } = state;
  const sec = section('stageMore', 'rs-more', '자세히 보기');
  const list = el('div', 'rs-fold');
  const fold = (title, build) => {
    const d = el('details');
    d.appendChild(el('summary', '', title));
    const box = el('div', 'rs-fold-body');
    build(box);
    d.appendChild(box);
    list.appendChild(d);
  };
  const table = (box, heads, rows) => {
    const t = el('table', 'rs-table tnum');
    const tr = el('tr');
    for (const h of heads) tr.appendChild(el('th', '', h));
    t.appendChild(tr);
    for (const r of rows) {
      const line = el('tr');
      r.forEach((v, i) => line.appendChild(el(i ? 'td' : 'th', '', v)));
      t.appendChild(line);
    }
    box.appendChild(t);
  };
  fold('점수는 이렇게 계산했습니다', (box) => {
    table(box, ['항목', '기존 웹', nameB(docB)], [
      ...scorecard.pillars.map((p) => [p.name, p.aSummary, p.bSummary]),
      ['문서 크기', fmtKB(docA.realLiveBytes || docA.size), fmtKB(scorecard.measuredB.size)],
      ['예상 입력 토큰', fmtInt(tokens?.primary?.aRaw), fmtInt(scorecard.measuredB.tokens)],
    ]);
    box.appendChild(button('rs-text-btn', '측정 기준 전체 보기', () => callbacks.onOpenGuide?.()));
  });
  fold('AI 검색 봇이 들어올 수 있나요?', (box) => {
    const c = scorecard.crawler;
    box.appendChild(el('p', '', scorecard.crawlerGate?.a?.summary || ''));
    if (c) {
      const { search, training } = botsByRole(c);
      table(box, ['봇', '용도', '접근'], [
        ...[...search, ...training].map((b) => [b.name, b.label + (b.role === 'training' ? ' (감점 없음)' : ''), b.allowed ? '허용' : '차단']),
        ['sitemap.xml', '페이지 목록', c.hasSitemap ? '있음' : '없음'],
      ]);
    }
  });
  if (preIndex) {
    const n = Math.max(1, preIndex.answerableCount), un = preIndex.unanswerableCount;
    fold('말투를 바꿔 물어도 답을 찾나요?', (box) => {
      box.appendChild(el('p', '', docB.supplied
        ? '입력한 두 주소의 본문을 그대로 비교했습니다.'
        : (preIndex.bExtraCount || 0) > 0
          ? '기존 웹은 메인 한 페이지, 위키는 하위 페이지와 외부 출처 ' + preIndex.bExtraCount + '건을 합친 상태입니다. 흩어진 정보를 한곳에 모은 효과가 크게 반영된 결과입니다.'
          : '두 문서의 본문 정보량은 같습니다.'));
      table(box, ['', '기존 웹', nameB(docB)], [
        ['답의 근거를 찾은 질문', preIndex.scores[0] + ' / ' + n, preIndex.scores[1] + ' / ' + n],
        ['첫 번째로 찾은 근거가 맞은 질문', preIndex.top1[0] + ' / ' + n, preIndex.top1[1] + ' / ' + n],
        ['답이 없는 질문을 보류', preIndex.refusal[0] + ' / ' + un, preIndex.refusal[1] + ' / ' + un],
      ]);
      box.appendChild(el('p', 'rs-aside', 'Lenswalk 검색 규칙으로 잰 값이며, 실제 AI의 답변 정확도가 아닙니다.'));
      box.appendChild(button('rs-text-btn', 'AI 실험실에서 질문별로 보기', () => callbacks.onOpenLab?.()));
    });
  }
  const rwa = docB.realWorldAudits || scorecard.realWorldAudits;
  if (rwa) {
    fold('실전 AI 점검 요약 (PDF · 유사 상품명 · 날짜 · 다국어 · 표현 보존)', (box) => {
      box.appendChild(
        el(
          'p',
          '',
          '2026년 12월 5대 AI 직접 실측(33쪽), 200문항 복합 질의, 공공 포털 12차 블라인드 실험에서 반복 확인된 실전 실패 요인을 현재 페이지 기준으로 자동 점검한 결과입니다.',
        ),
      );
      table(box, ['점검 항목', '현재 상태', '세부 확인'], [
        [
          '메뉴·요금 PDF 함정',
          rwa.pdfTraps.critical.length ? `핵심 PDF ${rwa.pdfTraps.critical.length}건 감지` : rwa.pdfTraps.total ? `일반 PDF ${rwa.pdfTraps.total}건` : '미감지',
          rwa.pdfTraps.critical.length
            ? rwa.pdfTraps.critical.slice(0, 2).map((p) => p.label).join(', ')
            : 'HTML 텍스트로 직접 읽을 수 있습니다.',
        ],
        [
          '유사 상품·객실명 충돌',
          rwa.similarCollisions.collisions.length ? `${rwa.similarCollisions.collisions.length}그룹 감지` : '미감지',
          rwa.similarCollisions.collisions.length
            ? rwa.similarCollisions.collisions.slice(0, 2).map((c) => c.items.slice(0, 3).join(' · ')).join(' / ') + ' (위키 비교표 생성)'
            : '혼동될 유사 항목 그룹이 감지되지 않았습니다.',
        ],
        [
          '기준일 · 만료 행사',
          rwa.freshness.expiredPromoLines.length
            ? `종료 행사 ${rwa.freshness.expiredPromoLines.length}건 잔존`
            : rwa.freshness.hasVisibleDate
              ? `기준일 확인 (${rwa.freshness.visibleDate})`
              : '기준일 미표기',
          rwa.freshness.expiredPromoLines.length
            ? `${rwa.freshness.expiredPromoLines[0].endedAt} 종료: ${rwa.freshness.expiredPromoLines[0].text}`
            : rwa.freshness.hasVisibleDate
              ? '최신성 메타 또는 본문 기준일이 확인되었습니다.'
              : '요금·규정 기준일(<time datetime>)과 dateModified 표기를 권장합니다.',
        ],
        [
          '다국어 페이지 동기화',
          rwa.multilingual.hasMultilingual ? `${rwa.multilingual.languages.map((l) => l.toUpperCase()).join(', ')} 감지` : '단일 언어',
          rwa.multilingual.hasMultilingual
            ? '한·영 페이지 간 별실 수·가격·운영시간 일치 여부를 함께 관리하세요.'
            : '별도 외국어 전환 링크가 감지되지 않았습니다.',
        ],
        [
          '약관·개인정보 비중',
          rwa.policyPollution.polluted ? `과다 (${rwa.policyPollution.policyCharPct}%)` : `양호 (${rwa.policyPollution.policyCharPct}%)`,
          rwa.policyPollution.polluted
            ? '약관·개인정보 문구가 운영 검색을 가로챌 수 있어 ZIP 패키지에서 별도 분리했습니다.'
            : '운영 안내 본문을 가리는 약관 비중이 낮습니다.',
        ],
        [
          '원문 핵심 표현 보존 · 120자 밀도',
          `보존 ${rwa.preservation.preservationPct}% · 120자 ${rwa.preservation.lead120PctB}%`,
          rwa.preservation.totalAnchors
            ? `원문 전화·시간·요금·제한 표현 ${rwa.preservation.preservedAnchors}/${rwa.preservation.totalAnchors}건 보존 · 핵심 ${rwa.preservation.lead120CoreCount}/${rwa.preservation.totalCoreCount}건이 120자 이내`
            : '핵심 수치·제한 표현 누락 없음',
        ],
      ]);
    });
  }
  fold('AI 서비스별 참조 채널 지도 & 한 분야 파일럿 가이드', (box) => {
    box.appendChild(
      el(
        'p',
        '',
        '2026년 12월 28일 PC 비로그인 5대 검색·AI 직접 측정(13건) 결과, AI 서비스마다 주로 읽는 채널이 달라 한 곳만 고쳐서는 부족합니다.',
      ),
    );
    table(
      box,
      ['서비스', '응답 시간', '주 참조 출처', '실측 특징 · 우선 관리'],
      AI_CHANNEL_MAP.map((c) => [c.service, c.speed, c.sources, `${c.trait} → ${c.action}`]),
    );
    box.appendChild(el('h4', 'rs-subh', '고객사가 지금 홈페이지에서 먼저 확인할 6가지'));
    const checks = el('div', 'rs-checks-grid');
    for (const item of CLIENT_SIX_CHECKS) {
      const card = el('div', 'rs-check-card');
      card.append(el('strong', '', item.title), el('p', '', item.desc));
      checks.appendChild(card);
    }
    box.appendChild(checks);
    box.appendChild(el('h4', 'rs-subh', '한 분야만 골라 작게 시작하는 4단계 파일럿'));
    const steps = el('ol', 'rs-pilot-steps');
    for (const st of PILOT_FOUR_STEPS) {
      const li = el('li');
      li.append(el('span', 'rs-pilot-num', String(st.step)), el('strong', '', st.title), el('p', '', st.desc));
      steps.appendChild(li);
    }
    box.appendChild(steps);
  });
  fold('WebforAI 백서 근거 · 약속하지 않는 것 · 참고 자료', (box) => {
    box.appendChild(
      el(
        'p',
        '',
        `${WHITEPAPER_META.title} (${WHITEPAPER_META.publisher} · ${WHITEPAPER_META.publishedAt} · ${WHITEPAPER_META.pages}쪽 · 자체 실험 ${WHITEPAPER_META.totalGradedAnswers.toLocaleString('ko-KR')}건 채점)의 핵심 결과를 반영했습니다.`,
      ),
    );
    table(
      box,
      ['고비', '확인된 수치', '핵심 교훈'],
      WHITEPAPER_FINDINGS.map((f) => [f.gate, f.metric, f.summary]),
    );
    box.appendChild(el('h4', 'rs-subh', '우리가 약속하지 않는 4가지 (백서 13장)'));
    table(
      box,
      ['약속하지 않는 말', '까닭'],
      WHITEPAPER_NOT_PROMISED.map((x) => [x.claim, x.reason]),
    );
    box.appendChild(el('h4', 'rs-subh', '참고한 공식 자료 및 논문'));
    for (const ref of WHITEPAPER_REFS) {
      const p = el('p', '', ref.note + ' ');
      const a = el('a', 'rs-text-btn', ref.name);
      Object.assign(a, { href: ref.url, target: '_blank', rel: 'noopener noreferrer' });
      p.appendChild(a);
      box.appendChild(p);
    }
  });
  fold('개발자용 파일', (box) => {
    const row = el('div', 'rs-files');
    if (!docB.supplied) {
      row.append(
        button('rs-text-btn', '주제별 패키지 (ZIP)', () => callbacks.onDownloadZip?.()),
        button('rs-text-btn', 'dataset.json', () => callbacks.onDownloadDataset?.()),
        button('rs-text-btn', 'rules.json (숫자·조건 규칙)', () => callbacks.onDownloadRules?.()),
        button('rs-text-btn', 'schema.jsonld', () => callbacks.onDownloadJsonLd?.()),
        button('rs-text-btn', 'llms.txt', () => callbacks.onDownloadLlms?.()),
      );
    }
    row.append(
      button('rs-text-btn', '30문항 표준 진단표 (JSON)', () => callbacks.onDownload30Json?.()),
      button('rs-text-btn', '전체 진단 JSON', () => callbacks.onDownloadFullJson?.()),
      button('rs-text-btn', '전문가 분석 화면', () => callbacks.onOpenExpert?.()),
    );
    box.appendChild(row);
  });
  sec.appendChild(list);
  return sec;
}

export function renderSimpleReport(state, preset, callbacks) {
  const wrap = el('div', 'rs-wrap');
  if (!state.docA || !state.docB || !state.scorecard) return wrap;
  const score = renderScore(state);
  if (state.liveNotes?.length) for (const n of state.liveNotes) score.appendChild(el('p', 'rs-aside', n));
  wrap.append(
    ...[
      score,
      renderFiveGates(state),
      renderHundred(state, callbacks),
      renderCompare(state, preset, callbacks),
      renderVisualAnatomy(state, callbacks),
      renderMade(state, callbacks),
      renderFixes(state),
      renderSave(state, callbacks),
      renderMore(state, callbacks),
    ].filter(Boolean),
  );
  mountIcons(wrap);
  return wrap;
}
