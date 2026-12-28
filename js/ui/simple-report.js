// 결과 화면. 한 화면에 한 가지만 말한다: 점수 → 질문 비교 → 만든 방법 → 고칠 곳 → 저장.
// 수치의 근거와 검증 기록은 지우지 않고 "자세히 보기"에 접어 둔다.

import { icon, mountIcons } from './icons.js?v=lens6';
import { hostOf, originOf } from '../engine/external.js?v=lens6';
import { botsByRole } from '../engine/crawler.js?v=lens6';
import { headline } from '../engine/hundred.js?v=lens6';
import { explainWiki } from '../engine/making.js?v=lens6';
import { buildPage } from '../engine/page.js?v=lens6';
import { suggestQuestions } from '../engine/questions.js?v=lens6';
import {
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

// 다른 페이지를 읽는 동안에는 답이 더 나올 수 있으므로 검수를 열지 않는다.
function reviewButton(state, cls, text, callbacks) {
  const b = button(cls, text, () => callbacks.onOpenWorkbench?.());
  b.disabled = Boolean(state.reading);
  if (b.disabled) b.title = '안내 페이지를 다 읽으면 열 수 있습니다';
  return b;
}

// 1. 한눈에: 고객 질문 100개 중 답이 적힌 것이 몇 개인가
function renderTop(state, callbacks) {
  const { scorecard, docB, profile, docA, hundred: r } = state;
  const b = nameB(docB);
  const sec = section('stageScore', 'rs-score rs-top');
  const title = el('h2', 'rs-name', profile.name);
  title.id = 'simpleResultTitle';
  title.tabIndex = -1;
  const link = el('a', 'rs-host', hostOf(docA.url));
  link.href = docA.url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  sec.append(title, link);
  if (docA.virtualDemo) sec.appendChild(el('p', 'rs-aside', '시연을 위해 만든 가상의 호텔입니다.'));
  if (state.reading) {
    const wait = el('div', 'rs-reading-row');
    const line = el('p', 'rs-reading');
    const text = el('span', '', state.reading);
    text.id = 'rsReading';
    line.setAttribute('role', 'status');
    line.appendChild(text);
    wait.appendChild(line);
    sec.appendChild(wait);
  }

  // 화면 낭독기와 키보드로는 '질문별 답' 목록이 같은 내용을 전하므로 칸은 보는 용도로만 둔다.
  const boards = el('div', 'rs-boards');
  for (const [side, name, count] of [['a', '기존 웹', r.a], ['b', b, r.b]]) {
    const box = el('div', 'is-' + side);
    const head = el('p');
    head.append(el('span', '', name), el('strong', 'tnum', count), el('span', 'rs-hidden', '개 질문에 답이 있음'));
    const cells = el('div', 'rs-cells');
    cells.setAttribute('aria-hidden', 'true');
    r.items.forEach((item, i) => {
      const cell = el('i', (item[side] ? 'is-on' : '') + (side === 'b' && item.b && state.fresh?.has(item.q) ? ' is-new' : ''));
      cell.title = item.q;
      cell.onclick = () => {
        const li = document.getElementById('hundredQ' + i);
        if (!li) return;
        li.closest('details').open = true;
        li.scrollIntoView({ block: 'center' });
        li.focus({ preventScroll: true });
      };
      cells.appendChild(cell);
    });
    box.append(head, cells);
    boards.appendChild(box);
  }
  const places = docB.supplied
    ? '입력한 두 페이지의 글만 비교했습니다.'
    : r.places > 1
      ? '기존 웹은 입력한 페이지 1곳, 위키는 ' + r.places + '곳을 읽었습니다.'
      : '두 문서 모두 입력한 페이지 1곳의 글만 담았습니다.';
  sec.append(
    el('h3', 'rs-title', headline(r, docB)),
    el('p', 'rs-lead', '고객이 물어볼 질문 ' + r.total + '개의 답이 글로 적혀 있는지 똑같은 규칙으로 찾았습니다. ' + places + (r.whole ? '' : ' 글이 매우 길어 앞부분만 확인했습니다.')),
    boards,
  );
  const row = el('div', 'rs-actions');
  if (!docB.supplied) row.appendChild(button('action rs-primary', 'AI 위키 저장', () => callbacks.onDownloadHtml?.(), 'download'));
  const see = button('rs-second', '질문별 답 보기', () => document.getElementById('stageHundred')?.scrollIntoView({ block: 'start' }));
  row.appendChild(see);
  sec.appendChild(row);
  const gate = scorecard.crawlerGate?.a;
  if (gate?.status === 'fail') sec.appendChild(el('p', 'rs-alert', 'AI 검색 봇 ' + gate.blockedCount + '종이 차단되어 있습니다. robots.txt를 먼저 확인하세요.'));
  if (state.docB?.review) {
    const rv = state.docB.review;
    sec.appendChild(
      el(
        'p',
        'rs-approved-pill',
        `담당자 승인본 적용됨 (${rv.reviewer} · ${rv.reviewedAt} · 충돌 확정 ${rv.resolvedCount}건 · 보완 ${rv.promotedCount + rv.addedCount}건 · 공식 자료에 없음 ${rv.notConfirmedCount}건)`,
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

// 문서 형식과 구조 점수의 항목별 막대
function pillarBars(state) {
  const { scorecard, docB } = state;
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
  return rows;
}

// 질문 100개: 답이 글로 적혀 있는지 두 문서를 같은 규칙으로 찾고, 찾은 문장을 함께 보여 준다
function renderHundred(state, callbacks = {}) {
  const { docB, parsedA, parsedB } = state;
  if (!parsedA?.rows || !parsedB?.rows) return null;
  const r = state.hundred;
  const b = nameB(docB);
  const short = docB.supplied ? b : '위키';
  const sec = section('stageHundred', 'rs-hundred', '질문별 답', '두 문서에서 찾은 문장을 그대로 보여 드립니다.');

  const kind = el('p', 'rs-kind');
  const label = el('label', '', '업종');
  const select = el('select');
  label.htmlFor = select.id = 'hundredKind';
  for (const [value, { name }] of Object.entries(KINDS)) select.add(new Option(name, value, false, value === r.kind));
  select.onchange = () => {
    callbacks.onKindChange?.(select.value);
  };
  kind.append(label, select);

  const folds = el('div', 'rs-fold');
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
      li.id = 'hundredQ' + r.items.indexOf(item);
      li.tabIndex = -1;
      li.appendChild(el('p', '', item.q));
      if (item.a || item.b) {
        const pair = el('dl', 'rs-step-pair');
        if (item.a) pair.appendChild(line('is-a', '기존 웹', item.a));
        if (item.b) pair.appendChild(line('is-b', short, item.b));
        li.appendChild(pair);
      }
      list.appendChild(li);
    }
    d.appendChild(box);
    folds.appendChild(d);
  };
  fold(short + '에만 답이 있는 질문', (x) => !x.a && x.b);
  fold('두 문서에 모두 답이 있는 질문', (x) => x.a && x.b);
  fold('기존 웹에만 답이 있는 질문', (x) => x.a && !x.b, docB.supplied ? '' : '위키에 옮기지 않은 글에서 찾은 답입니다.');
  const gapExtra =
    !docB.supplied && docB.notConfirmed?.length
      ? (() => {
          const p = el('p', 'rs-gap-banner');
          p.append(
            el(
              'span',
              '',
              `이 가운데 자주 묻는 ${docB.notConfirmed.length}개는 담당자가 바로 답을 채워 위키에 넣을 수 있습니다. 공식 자료에 없다고 확인한 항목은 그렇게 적습니다.`,
            ),
            reviewButton(state, 'rs-text-btn', '답 채우기', callbacks),
          );
          return p;
        })()
      : null;
  fold('답을 찾지 못한 질문', (x) => !x.a && !x.b, '홈페이지에 글로 적어 두면 고객과 AI가 바로 찾을 수 있는 내용입니다. 이미 있다면 이미지 속 글자이거나 아직 읽지 않은 페이지에 있을 수 있습니다.', gapExtra);

  sec.append(kind, folds,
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
  // 입력창은 인쇄되지 않으므로 질문 문장을 따로 둔다.
  sec.append(form, chips, el('p', 'rs-asked', '질문: ' + cur));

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
    barA.append(el('span', '', state.capturing ? '화면을 캡처하고 있습니다…' : state.captureIssue ? '화면을 캡처하지 못해 원문을 보여 드립니다' : '원문 ' + parsedA.rows.length + '행'));
    if (state.captureIssue && !state.capturing) barA.append(button('rs-text-btn', '다시 캡처', () => callbacks.onCaptureLive?.()));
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

// 문서 구조: 저장되는 HTML에서 정보가 차지하는 비율과, 정보에 닿기까지의 태그 깊이
function anatomyInto(box, state) {
  const { tokenGrid, domSpectrum } = state.visualAnatomy;
  const names = { a: '기존 웹 (원본 HTML)', b: nameB(state.docB) + (state.docB.supplied ? '' : ' (저장되는 HTML)') };
  const pair = (data, chart, size, foot) => {
    const cols = el('div', 'rs-anat-cols');
    for (const side of ['a', 'b']) {
      const col = el('div', 'rs-anat-col is-' + side);
      const head = el('div', 'rs-anat-head');
      head.append(el('span', '', names[side]), el('small', 'tnum', size(data[side])));
      const picture = chart(data[side]);
      picture.setAttribute('aria-hidden', 'true');
      const line = el('div', 'rs-anat-foot tnum');
      const [value, label] = foot(data[side]);
      line.append(el('strong', '', value), el('span', '', label));
      col.append(head, picture, line);
      cols.appendChild(col);
    }
    return cols;
  };
  box.append(
    el('p', '', '파일을 앞에서부터 240칸으로 나눠 색칠했습니다. 진한 칸이 값이 있는 글, 옅은 칸이 다른 글, 회색 칸이 태그와 메뉴와 스크립트입니다.'),
    pair(tokenGrid, (d) => {
      const m = el('div', 'rs-tok-matrix');
      for (const kind of d.cells) m.appendChild(el('i', 'c-' + kind));
      return m;
    }, (d) => fmtInt(d.totalTokens) + ' 토큰', (d) => [d.signalPct + '%', '글이 차지하는 비율']),
    el('p', '', '막대가 길수록 정보가 태그 안쪽 깊이 들어 있습니다. 진한 막대가 값이 있는 글입니다.'),
    pair(domSpectrum, (d) => {
      const m = el('div', 'rs-dom-chart');
      for (const x of d.bars) {
        const stick = el('i', x.isCore ? 'is-core' : '');
        stick.style.height = Math.max(8, Math.round((x.depth / domSpectrum.scaleMax) * 100)) + '%';
        m.appendChild(stick);
      }
      return m;
    }, (d) => fmtInt(d.elementCount) + (d.unitLabel || '개 요소'), (d) => [d.avgCoreDepth + '겹', '값이 있는 글의 평균 깊이']),
  );
}

// 4. 저장
function renderSave(state, callbacks) {
  const { docB } = state;
  const sec = section('stageAction', 'rs-save', docB.supplied ? '결과를 저장하세요' : '만든 위키를 저장하세요',
    docB.supplied ? '' : '파일 하나로 저장되며, 올리기 전에 담당자가 내용을 확인할 수 있습니다.');
  const row = el('div', 'rs-actions');
  if (!docB.supplied) {
    row.append(
      button('action rs-primary', 'AI 위키 저장', () => callbacks.onDownloadHtml?.(), 'download'),
      reviewButton(state, 'rs-second', docB.review ? '검수 내용 고치기' : '담당자 검수', callbacks),
    );
  }
  row.append(button('rs-second', '진단 문의', () => callbacks.onOpenContact?.()));
  const sub = el('div', 'rs-sub-actions');
  if (!docB.supplied) sub.append(button('rs-text-btn', '주제별로 나눈 파일 (ZIP)', () => callbacks.onDownloadZip?.()));
  sub.append(
    button('rs-text-btn', 'PDF로 저장', () => callbacks.onPrint?.()),
    button('rs-text-btn', '이미지로 저장', () => callbacks.onDownloadPng?.()),
    button('rs-text-btn', '30문항 진단표 (CSV)', () => callbacks.onDownload30Csv?.()),
    button('rs-text-btn', '다음 점검 때 비교하도록 기억', () => callbacks.onSaveSnapshot?.()),
  );
  sec.append(row, sub);
  return sec;
}

const GATE_LABEL = { pass: '양호', warn: '보완', fail: '막힘', info: '예시' };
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
    return t;
  };
  fold('문서 형식과 구조 점수 (기존 웹 ' + scorecard.totalA + ' · ' + nameB(docB) + ' ' + scorecard.totalB + ')', (box) => {
    box.append(el('p', '', '문서 형식과 구조를 100점으로 본 점수입니다. AI 답변의 정확도를 뜻하지는 않습니다.'), pillarBars(state));
    table(box, ['항목', '기존 웹', nameB(docB)], [
      ...scorecard.pillars.map((p) => [p.name, p.aSummary, p.bSummary]),
      ['문서 크기', fmtKB(docA.realLiveBytes || docA.size), fmtKB(scorecard.measuredB.size)],
      ['예상 입력 토큰', fmtInt(tokens?.primary?.aRaw), fmtInt(scorecard.measuredB.tokens)],
    ]);
    box.appendChild(button('rs-text-btn', '측정 기준 전체 보기', () => callbacks.onOpenGuide?.()));
  });
  if (state.fiveGates?.length) {
    fold('AI가 답하기까지 거치는 다섯 단계', (box) => {
      table(box, ['단계', '결과', '내용'], state.fiveGates.map((g) => [g.step + '. ' + g.name, GATE_LABEL[g.status] || '확인', g.value + '. ' + g.detail])).classList.add('rs-steps5');
    });
  }
  if (state.visualAnatomy?.tokenGrid && state.visualAnatomy?.domSpectrum) fold('AI가 받는 문서의 모습', (box) => anatomyInto(box, state));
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
  const made = renderMade(state, callbacks);
  for (const n of state.liveNotes || []) made?.appendChild(el('p', 'rs-aside', n));
  wrap.append(
    ...[
      renderTop(state, callbacks),
      renderCompare(state, preset, callbacks),
      renderHundred(state, callbacks),
      renderFixes(state),
      made,
      renderSave(state, callbacks),
      renderMore(state, callbacks),
    ].filter(Boolean),
  );
  mountIcons(wrap);
  return wrap;
}
