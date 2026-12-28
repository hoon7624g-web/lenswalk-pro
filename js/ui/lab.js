import { parseDocument as parseB } from '../engine/parser.js?v=lens6';
import { icon } from './icons.js?v=lens6';
import { defaults, sourceOf, makeCases, experiment, suggest } from '../engine/lab.js?v=lens6';
import { models, runPair, numbered, instruction, sampleTask, gradeModelAnswer } from '../engine/models.js?v=lens6';
import { snapshot, saveRun, listRuns, removeRun, resume, renew } from '../engine/notebook.js?v=lens6';
import { askHundred } from '../engine/hundred.js?v=lens6';
import { buildStandard30Diagnostics, formatDiagnosticCsv } from '../engine/whitepaper.js?v=lens6';
import { measured } from '../data/measurements.js?v=lens6';

const esc = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (x) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[x],
  );
const date = (t) =>
  new Date(t).toLocaleString('ko-KR', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    year: 'numeric',
  });
const action = (k, name, cls = '', glyph = '') =>
  `<button type="button" class="lx-btn ${cls}" data-act="${k}">${glyph ? icon(glyph, 16) : ''}${name}</button>`;
const label = {
  hit: '모두 확인',
  part: '일부 확인',
  miss: '미확인',
  refuse: '정상 보류',
  false_hit: '근거 오반환',
};
const pct = (part, total) => (total ? Math.round((part / total) * 100) + '%' : '—');
const change = (n) => (n === 0 ? '동일' : Math.abs(n) + '건 ' + (n > 0 ? '증가' : '감소'));
const note = '구절에 포함된 기준어를 대조합니다. 실제 고객 통계나 모델 정답률과는 구분됩니다.';
export function createLab({ state, presets, pick, submitUrl, back, download }) {
  const root = document.getElementById('lab'),
    q = (s) => root.querySelector(s);
  let tab = 'tests',
    src,
    config,
    cases,
    output,
    selected = 0,
    baseline,
    record,
    records = [];
  let hypothesis,
    filter,
    modelData,
    controller,
    drawToken = 0,
    lastDoc,
    modelQuestion = '',
    modelExpected = '',
    modelUnanswerable = false,
    busy = false,
    section = 'answers';
  const title = () => presets.find((p) => p.id === src.preset)?.name || new URL(src.doc.url).hostname;
  const localMessage = '이 브라우저에 원문과 결과를 저장합니다. 공개 자료만 사용하세요.';
  const clearData = () => {
    record = null;
    modelData = null;
    section = 'answers';
  };
  function reset(source) {
    src = source;
    lastDoc = state.docA;
    config = { ...defaults, supplied: !!src.other };
    cases = makeCases(src);
    hypothesis = '같은 범위에서 핵심 정보를 먼저 보여 주면 더 많은 질문의 근거를 찾을 수 있다.';
    selected = 0;
    filter = 'all';
    modelQuestion = src.preset === 'hongyuan' ? sampleTask : src.question;
    modelExpected = src.preset === 'hongyuan' ? '20:30|21:00' : '';
    modelUnanswerable = false;
    baseline = null;
    clearData();
  }
  function message(m) {
    const el = q('#lxMessage');
    if (!el) return;
    el.hidden = false;
    el.textContent = m;
    clearTimeout(message.timer);
    message.timer = setTimeout(() => {
      el.hidden = true;
    }, 5000);
  }
  function scroll() {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }
  function open(target, caseInput) {
    root.hidden = false;
    if (lastDoc !== state.docA || !src) {
      reset(sourceOf(state));
      tab = 'tests';
    }
    if (caseInput) {
      cases = [caseInput, ...cases];
      selected = 0;
      filter = 'all';
    }
    if (target) {
      tab = target;
      section = 'answers';
    }
    render();
    scroll();
  }
  function close() {
    controller?.abort();
    controller = null;
    root.hidden = true;
    drawToken++;
    root.replaceChildren();
  }
  function bar() {
    const live = !src.preset;
    return `<div class="lx-intro">
 <div><div class="lx-eyebrow">${icon('layers-3', 16)} LENSWALK LAB</div>
 <h1>AI 고객 실험실</h1></div>
 <div class="lx-actions"><label class="lx-source">${icon('globe', 16)}<select id="lxSite" aria-label="실험 대상">
 ${live ? ' <option value="live">' + esc(title()) + '</option>' : ''}
 ${presets.map((p) => `<option value="${p.id}" ${p.id === src.preset ? 'selected' : ''}>${esc({ hongyuan: '더 그레이트 홍연', travel: '규슈 온천 패키지', dental: '서울탑플란트치과', gunsan: '군산 근대역사박물관', palace: '조선 팰리스 서울 강남' }[p.id] || p.name)}</option>`).join('')}
 </select></label>${action('url', '내 사이트 실험', 'lx-solid', 'plus')}</div></div>
 <div class="lx-top"><nav aria-label="실험실 메뉴">${[
   ['tests', '가상 고객', 'users'],
   ['models', '모델 실측', 'activity'],
   ['history', '실험 기록', 'history'],
 ]
   .map(
     ([id, text, i]) =>
       `<button data-tab="${id}" aria-pressed="${id === tab}">${icon(i, 16)}${text}</button>`,
   )
   .join('')}</nav>${action('back', '비교 화면', 'lx-plain', 'chevron-left')}</div>
 <p id="lxMessage" role="status" hidden></p>`;
  }
  function render() {
    const token = ++drawToken;
    if (root.hidden) return;
    root.innerHTML = bar() + '<div id="lxBody"></div>';
    const body = q('#lxBody');
    if (tab === 'history') {
      body.innerHTML = '기록을 불러오는 중…';
      listRuns()
        .then((list) => {
          if (token === drawToken) {
            records = list;
            body.innerHTML = historyView();
          }
        })
        .catch(() => {
          if (token === drawToken)
            body.textContent = '저장소를 열 수 없습니다. 이 브라우저의 사이트 데이터 권한을 확인하세요.';
        });
      return;
    }
    if (!output || output.source !== src || output.signature !== JSON.stringify([config, cases])) {
      output = experiment(src, config, cases);
      output.source = src;
      output.signature = JSON.stringify([config, cases]);
    }
    body.innerHTML =
      (record
        ? `<div class="lx-loaded">${date(record.time)} 저장본 · ${esc(title())} ${action('reset', '현재 자료로 돌아가기', 'lx-plain')}</div>`
        : '') + (tab === 'models' ? modelView() : testView());
    if (tab === 'models') bindModels();
    if (tab === 'tests') inspect();
  }
  function testView() {
    const answerable = output.results.map((x, j) => ({ x, j })).filter(({ x }) => !x.unanswerable);
    const unanswerable = output.results.map((x, j) => ({ x, j })).filter(({ x }) => x.unanswerable);
    const n = answerable.length,
      u = unanswerable.length,
      [a, b] = output.scores,
      delta = b - a;
    const top1 = output.top1 || [0, 0];
    const refusal = output.refusal || [0, 0];
    const m = output.metrics || null;
    const fmtKB = (b) => (b >= 1024 ? (b / 1024).toFixed(1) + ' KB' : b + ' B');
    const range = config.limit ? '첫 ' + config.limit + '구절' : '문서 전체';
    const diff =
      delta === 0
        ? '두 문서의 확인 건수가 같습니다.'
        : '비교 문서에서 ' + Math.abs(delta) + '건 ' + (delta > 0 ? '더' : '덜') + ' 찾았습니다.';
    const heading = config.supplied ? '비교 문서' : 'AI 최적화 문서';
    const custom = cases.some((x) => x.custom);
    const reportFull =
      src.preset && config.limit && !record ? experiment(src, { ...config, limit: 0 }, cases).scores : null;
    const legendKeys = u ? ['hit', 'part', 'miss', 'refuse', 'false_hit'] : ['hit', 'part', 'miss'];
    return `<div class="lx-line"><div><h2>${n}개 질문 중 근거를 얼마나 찾았을까요?</h2>
 <p>${esc(src.preset ? '예시' : title())} · ${new Set(answerable.map(({ x }) => x.role)).size}가지 상황${u ? ' · 답 없는 질문 ' + u + '개 포함' : ''} · 규칙 기반 탐색</p></div>
 <div class="lx-actions">${action('pilot30', '30문항 진단표', '', 'download')}${action('settings', '실험 조건', '', 'sliders-horizontal')}${action('save', '기록 저장', '', 'database')}</div></div>
 <section class="lx-results">
 <div class="lx-tools"><div class="lx-range" role="group" aria-label="검색 구절 범위">${[5, 20, 0].map((x) => `<button type="button" data-limit="${x}" aria-pressed="${x === config.limit}">${x ? '첫 ' + x + '구절' : '문서 전체'}</button>`).join('')}</div>
 <div class="lx-legend">${legendKeys
   .map((k) => `<span><i class="${k}"></i>${label[k]}</span>`)
   .join('')}</div></div>
 <div class="lx-compare">${['a', 'b']
   .map(
     (
       key,
       i,
     ) => `<article><h3>${i ? heading : '기존 웹'}<span>${output.sides[key].length} / ${output.sides.total[i]}구절 검색</span></h3>
 <div class="lx-big"><strong>${output.scores[i]}</strong> / ${n}건</div>
 <div class="lx-substats"><span>1위 적중 <b>${top1[i]}/${n}</b> (${pct(top1[i], n)})</span>${u ? `<span>미확인 보류 <b>${refusal[i]}/${u}</b> (${pct(refusal[i], u)})</span>` : ''}</div>
 <div class="lx-grid" role="group" aria-label="${i ? heading : '기존 웹'} 질문별 근거">${answerable.map(({ x, j }, idx) => `<button class="${x[key].status}" data-point="${j}" aria-pressed="${j === selected}" title="${esc(idx + 1 + ' · ' + x.role + ' · ' + x.question + ' · ' + label[x[key].status] + (x[key].top1 ? ' (1위 적중)' : ''))}" aria-label="${idx + 1}번 · ${esc(x.role)} · ${label[x[key].status]}" style="--d:${Math.min(60, idx) * 7}ms"></button>`).join('')}</div>
 ${u ? `<div class="lx-refusal-row" role="group" aria-label="${i ? heading : '기존 웹'} 답 없는 질문 보류"><span>답 없는 질문</span><div>${unanswerable.map(({ x, j }, idx) => `<button class="${x[key].status}" data-point="${j}" aria-pressed="${j === selected}" title="${esc('보류 ' + (idx + 1) + ' · ' + x.question + ' · ' + label[x[key].status])}" aria-label="답 없는 질문 ${idx + 1}번 · ${label[x[key].status]}"></button>`).join('')}</div></div>` : ''}
 </article>`,
   )
   .join('')}</div>
 <div class="lx-take"><div>${icon('scan-search', 20)}<strong>${diff}</strong><small>1위 적중 ${top1[0]} → ${top1[1]}건${u ? ' · 미확인 보류 ' + refusal[0] + ' → ' + refusal[1] + '/' + u + '건' : ''}</small>${reportFull ? '<small>전체 검색 시 ' + reportFull[0] + ' → ' + reportFull[1] + '건</small>' : ''}${baseline ? '<small>직전 설정 대비 ' + change(b - baseline[1]) + '</small>' : ''}</div>
 ${action('settings', '가상 문서 수정', 'lx-violet', 'file-text')}</div>
 ${
   m
     ? `<div class="lx-six" aria-label="핵심 6지표 요약">
  <div class="lx-six-item"><span>검색 시간 중앙값</span><strong>${m.medianMs[0]}ms → ${m.medianMs[1]}ms</strong></div>
  <div class="lx-six-item"><span>문서 크기</span><strong>${fmtKB(m.bytes[0])} → ${fmtKB(m.bytes[1])} (${m.byteReductionPct >= 0 ? '-' + m.byteReductionPct : '+' + Math.abs(m.byteReductionPct)}%)</strong></div>
  <div class="lx-six-item"><span>첫 검색 1위 적중률</span><strong>${pct(top1[0], n)} → ${pct(top1[1], n)}</strong></div>
  <div class="lx-six-item"><span>상위 근거 확인률</span><strong>${pct(a, n)} → ${pct(b, n)}</strong></div>
  <div class="lx-six-item"><span>미확인 질문 보류</span><strong>${u ? refusal[0] + '/' + u + ' → ' + refusal[1] + '/' + u : '—'}</strong></div>
  <div class="lx-six-item"><span>검색 대상 구절</span><strong>${m.rows[0]} → ${m.rows[1]}구절</strong></div>
 </div>`
     : ''
 }</section>
 <div class="lx-sub"><span>${range} · 칸을 누르면 질문별 답변과 근거가 열립니다. 기준어 확인 건수는 정답률과 다릅니다.</span>
 ${action('custom', custom ? '질문 편집' : '내 질문 추가', 'lx-plain', 'plus')}</div>
 ${src.preset === 'hongyuan' && !modelData ? `<button class="lx-story" data-tab="models"><span>${icon('activity', 19)} Qwen3는 마감 시각을 읽고도 입장 가능하다고 답했습니다.</span><strong>실측 기록 보기 ${icon('arrow-right')}</strong></button>` : ''}<div id="lxInspect"></div>
 <details class="lx-read"><summary>실험 방법과 판정 기준</summary><p>${note} 같은 검색기로 양쪽 문서의 선택 범위에서 후보 5개를 추린 후, 최종 근거에 모든 기준어가 있으면 모두 확인으로, 첫 번째 근거 구절에 모두 있으면 1위 적중으로 표시합니다. 답 없는 질문은 근거를 반환하지 않으면 정상 보류로 셉니다. 같은 구절 수라도 글자 수와 토큰 수는 다를 수 있습니다.</p><p>${src.preset ? '예시별 질문 10개에 10가지 상황을 조합하고 답 없는 질문 4개를 더했습니다.' : '수집한 페이지의 제목과 내용에서 질문과 기준어를 자동 추출하고, 본문에 없는 주제의 보류 확인 질문을 더했습니다. 직접 검토하거나 내 질문을 추가하세요.'} 상황별 질문은 서로 독립된 표본이 아닙니다. 운영 페이지는 수정되지 않습니다.</p><p>가설 · ${esc(hypothesis)}</p>
 ${action('json', '실험 JSON 저장', '', 'download')} ${action('md', '비교 문서 받기', '', 'file-down')}</details>`;
  }
  function inspect() {
    const items = output.results;
    const eligible = items
      .map((x, j) => ({ x, j }))
      .filter(
        ({ x }) =>
          filter === 'all' ||
          (filter === 'skip'
            ? x.unanswerable
              ? x.b.status !== 'refuse'
              : x.b.status !== 'hit'
            : filter === 'not-top1'
              ? !x.unanswerable && !x.b.top1
              : filter === 'unanswerable'
                ? !!x.unanswerable
                : filter === 'diff'
                  ? x.a.status !== x.b.status || !!x.a.top1 !== !!x.b.top1
                  : x.custom),
      );
    if (eligible.length && !eligible.some((r) => r.j === selected)) selected = eligible[0].j;
    const row = items[selected];
    root
      .querySelectorAll('[data-point]')
      .forEach((el) =>
        el.setAttribute('aria-pressed', eligible.length > 0 && Number(el.dataset.point) === selected),
      );
    const pos = eligible.findIndex((e) => e.j === selected);
    q('#lxInspect').innerHTML = `<div class="lx-inspect-top"><h3>질문별 결과</h3>
 <div class="lx-actions"><select aria-label="결과 필터" id="lxFilter">${[
   ['all', '모든 질문'],
   ['diff', '결과가 다른 질문'],
   ['not-top1', '비교 문서 1위 미적중'],
   ['skip', '비교 문서 누락·오반환'],
   ['unanswerable', '답 없는 질문'],
   ['custom', '내 질문'],
 ]
   .map(([id, t]) => `<option ${id === filter ? 'selected' : ''} value="${id}">${t}</option>`)
   .join('')}</select>
 <button aria-label="이전 질문" data-step="-1" ${pos <= 0 ? 'disabled' : ''}>${icon('chevron-left')}</button><span>${pos + 1} / ${eligible.length}</span><button aria-label="다음 질문" data-step="1" ${pos >= eligible.length - 1 ? 'disabled' : ''}>${icon('chevron-right')}</button></div></div>
 ${
   eligible.length
     ? `<div class="lx-detail"><small>${String(selected + 1).padStart(2, '0')}　${esc(row.role)}</small><h2>${esc(row.question)}</h2>
 <p>${row.unanswerable ? '기대 결과　근거 부족으로 보류 (문서에 없는 정보)' : '기준어　' + esc(row.expected.join(' · '))}</p>
 <div class="lx-two">${['a', 'b']
   .map(
     (
       key,
       i,
     ) => `<article><h4>${i ? '비교 문서' : '기존 웹'} <b class="v-${row[key].status}">${label[row[key].status]}</b>${!row.unanswerable && row[key].status === 'hit' ? `<small class="v-rank">${row[key].top1 ? '1위 적중' : '하위 순위'}</small>` : ''}</h4>
 <p>${esc(row[key].answer)}</p>
 ${row[key].evidence.length ? `<details><summary>근거 ${row[key].evidence.length}개</summary>${row[key].evidence.map((e) => '<p>§' + e.id + '　' + esc(e.text) + '</p>').join('')}</details>` : ''}</article>`,
   )
   .join('')}</div>
 <div class="lx-foot">${action('measure', '이 질문으로 모델 실측', 'lx-plain', 'activity')}${!row.unanswerable && state.docA === src.doc && state.scenes?.length ? action('heat', '기준어 위치 보기', 'lx-plain', 'focus') : ''}${action('single', '원문 비교 재생', 'lx-plain', 'scan-eye')}</div></div>`
     : '<p class="lx-empty">조건에 맞는 질문이 없습니다.</p>'
 }`;
    root.querySelectorAll('[data-step]').forEach(
      (btn) =>
        (btn.onclick = () => {
          selected = eligible[pos + Number(btn.dataset.step)].j;
          inspect();
        }),
    );
  }
  function dialog(title, content, accept, fn) {
    const el = document.createElement('dialog');
    el.className = 'lx-dialog';
    el.innerHTML = `<form><div class="lx-dhead"><h2>${title}</h2><button type="button" data-close aria-label="닫기">${icon('x', 20)}</button></div>${content}
 <p class="lx-error" role="alert" hidden></p>
 <div class="lx-end"><button class="lx-btn lx-solid" type="submit">${accept}${icon('arrow-right')}</button></div></form>`;
    root.appendChild(el);
    el.querySelector('[data-close]').onclick = () => el.close();
    el.onclose = () => el.remove();
    el.querySelector('form').onsubmit = async (e) => {
      e.preventDefault();
      const submit = el.querySelector('[type=submit]');
      submit.disabled = true;
      try {
        await fn(new FormData(e.target));
        el.close();
      } catch (error) {
        const m = el.querySelector('.lx-error');
        m.hidden = false;
        m.textContent = error.message;
        submit.disabled = false;
      }
    };
    el.showModal();
    return el;
  }
  function retest() {
    baseline = output.scores.slice();
    filter = 'all';
    clearData();
    render();
  }
  function settings() {
    const auto = suggest(src, output.results);
    const el = dialog(
      '가상 문서 수정',
      `<p>기존 웹을 고정하고 비교 문서만 편집합니다.</p>
 <label>실험 가설<input name="hypothesis" maxlength="280" value="${esc(hypothesis)}" required></label>
 ${src.other ? `<label class="lx-check"><input type="checkbox" name="supplied" ${config.supplied ? 'checked' : ''}>입력한 두 번째 문서 사용</label>` : ''}
 <fieldset ${config.supplied ? 'disabled' : ''}>
 ${[
   ['trim', '메뉴·중복 문구 줄이기'],
   ['prioritize', '표와 운영 조건을 앞으로 이동'],
   ['labels', '영문 항목과 마감 시간 정리'],
 ]
   .map(
     ([k, v]) =>
       `<label class="lx-check"><input type="checkbox" name="${k}" ${config[k] ? 'checked' : ''}>${v}</label>`,
   )
   .join('')}
 </fieldset>
 <label>맨 앞에 추가할 안내 문구<textarea name="extra" maxlength="4000" rows="4" placeholder="예시 · 저녁 입장은 20시 30분까지입니다.">${esc(config.extra)}</textarea></label>
 ${auto ? action('suggest', '누락된 원문으로 초안 채우기', 'lx-plain', 'sparkles') : '<p>추가로 추천할 원문이 없습니다.</p>'}
 <details><summary>현재 비교 문서 확인</summary><pre>${esc(output.sides.doc.raw.slice(0, 12000))}</pre></details>
 <p>추가 문구는 출처를 확인한 뒤 사용하세요. 원본 사이트에는 반영되지 않습니다.</p>`,
      '다시 실험하기',
      (form) => {
        const next = { ...config, extra: form.get('extra').trim(), supplied: form.has('supplied') };
        if (!next.supplied) for (const key of ['trim', 'prioritize', 'labels']) next[key] = form.has(key);
        hypothesis = form.get('hypothesis');
        config = next;
        retest();
      },
    );
    const manual = el.querySelector('[name=supplied]');
    if (manual) manual.onchange = () => (el.querySelector('fieldset').disabled = manual.checked);
    const fill = el.querySelector('[data-act=suggest]');
    if (fill)
      fill.onclick = () => {
        const a = el.querySelector('textarea');
        a.value = [a.value.trim(), auto].filter(Boolean).join('\n').slice(0, 4000);
        fill.disabled = true;
        a.focus();
      };
  }
  function heat() {
    const frames = state.scenes;
    const normalize = (t) => String(t).toLowerCase().replace(/\s+/g, '');
    const terms = cases[selected].expected;
    const getCounts = (scene) =>
      scene.items.map((item) => {
        const text = normalize(item.value),
          matches = (t) => text.includes(normalize(t));
        return {
          ...item,
          match: terms.some(matches),
          count: cases.filter((c) => c.expected.some(matches)).length,
        };
      });
    const totals = frames.map(getCounts);
    let index = Math.max(
      0,
      totals.findIndex((group) => group.some((x) => x.match)),
    );
    const el = dialog(
      '화면에서 기준어 찾기',
      '<div class="lx-shots"><img alt=""><div></div></div><div class="lx-move"><button type="button" aria-label="이전 캡처">' +
        icon('chevron-left') +
        '</button><strong></strong><button type="button" aria-label="다음 캡처">' +
        icon('chevron-right') +
        '</button></div><p class="lx-caption"></p><p>보라색은 선택한 질문의 기준어 위치입니다. 주황색은 다른 질문과 일치하는 영역이며 더 많은 질문에 해당할수록 진해집니다. 실제 시선이나 클릭 기록은 아닙니다.</p>',
      '닫기',
      () => {},
    );
    el.classList.add('lx-viewer');
    const [prev, next] = el.querySelectorAll('.lx-move button');
    function draw() {
      const scene = frames[index],
        img = el.querySelector('img'),
        group = totals[index];
      img.src = scene.image;
      img.alt = scene.title;
      const surface = el.querySelector('.lx-shots>div');
      surface.replaceChildren();
      for (const item of group) {
        if (!item.count) continue;
        const [x, y, w, h] = item.box;
        const area = document.createElement('b');
        area.className = item.match ? 'lx-highlight' : '';
        area.title = item.label + ' · ' + item.count + '개 질문';
        Object.assign(area.style, {
          top: (100 * y) / scene.height + '%',
          left: (100 * x) / scene.width + '%',
          width: (100 * w) / scene.width + '%',
          height: (100 * h) / scene.height + '%',
          opacity: item.match ? 1 : Math.min(0.9, 0.35 + item.count / cases.length),
        });
        surface.append(area);
      }
      el.querySelector('.lx-caption').textContent =
        '기준어　' + terms.join(' · ') + '　/　' + group.filter((t) => t.match).length + '개 영역 일치';
      el.querySelector('.lx-move strong').textContent = index + 1 + ' / ' + frames.length;
      prev.disabled = index === 0;
      next.disabled = index === frames.length - 1;
    }
    prev.onclick = () => {
      index--;
      draw();
    };
    next.onclick = () => {
      index++;
      draw();
    };
    draw();
  }
  function custom() {
    const prev = cases.filter((x) => x.custom);
    const d = dialog(
      '내 질문 추가',
      `<p>기준어는 원문에서 꼭 확인할 숫자나 문구입니다.</p>
 <label>고객 질문<input name="query" required maxlength="220" placeholder="저녁 8시 45분에 입장할 수 있나요?"></label>
 <label>기준어 · 여러 개는 | 로 구분<input name="answer" maxlength="160" required placeholder="20:30 | 21:00"></label>
 ${prev.map((x, i) => `<div class="lx-old"><span>${esc(x.question)}</span><button type="button" data-rm="${i}" aria-label="질문 삭제">${icon('x')}</button></div>`).join('')}`,
      '추가하고 다시 실험',
      (fd) => {
        const question = fd.get('query').trim(),
          expected = fd
            .get('answer')
            .split('|')
            .map((v) => v.trim())
            .filter(Boolean);
        if (!question || !expected.length) throw Error('질문과 기준어를 모두 입력하세요.');
        if (prev.length >= 20) throw Error('직접 입력한 질문은 최대 20개까지 유지합니다.');
        cases = [...cases, { custom: true, role: '직접 작성', question, expected }];
        selected = cases.length - 1;
        retest();
      },
    );
    d.querySelectorAll('[data-rm]').forEach(
      (btn) =>
        (btn.onclick = () => {
          cases = cases.filter((x) => x !== prev[Number(btn.dataset.rm)]);
          selected = 0;
          d.close();
          retest();
        }),
    );
  }
  function modelView() {
    const sample = src.preset === 'hongyuan' && measured;
    const test = modelData || sample;
    const source = !!test?.addition;
    const fields = [...new Set(models.map((m) => m.vendor))];
    return `<div class="lx-line"><div><h2>같은 질문에 모델은 어떻게 답할까요?</h2>
 <p>질문과 모델을 고정하고 문서를 바꿔 답변을 비교합니다.</p></div>
 ${test ? action('measure-form', '새 실측', 'lx-solid', 'plus') : ''}</div>
 <section id="lxSetup" class="lx-detail" ${test && section !== 'setup' ? 'hidden' : ''}><form id="lxModelForm" autocomplete="off">
 <label>고객 질문<textarea maxlength="400" required name="task" rows="2">${esc(modelQuestion)}</textarea></label>
 <label>자동 판정 기준어 (선택 · | 로 구분)<input name="expected" maxlength="200" placeholder="예시 · 20:30 | 21:00" value="${esc(modelExpected)}"></label>
 <label class="lx-check"><input type="checkbox" name="unanswerable" ${modelUnanswerable ? 'checked' : ''}>문서에 없는 질문(보류 여부 자동 판정)</label>
 <div class="lx-config"><label>각 문서의 검색 범위<select name="limit">${[5, 20, 0].map((n) => `<option value="${n}" ${config.limit === n ? 'selected' : ''}>${n ? '첫 ' + n + '구절' : '문서 전체'}</option>`).join('')}</select></label>
 <label>모델별 반복<select name="repeat"><option value="1">1회</option><option value="2">2회</option><option value="3">3회</option></select></label></div>
 ${fields
   .map(
     (vendor, i) => `<div class="lx-vendor"><div>${models
       .filter((m) => m.vendor === vendor)
       .map(
         (m, j) =>
           `<label class="lx-check"><input type="checkbox" name="model" value="${m.id}" ${i === 0 && j === 0 ? 'checked' : ''}>${m.name}</label>`,
       )
       .join('')}</div>
 <input type="password" name="${vendor}" aria-label="${vendor} API 키" placeholder="${vendor} API 키" spellcheck="false" autocomplete="new-password" disabled></div>`,
   )
   .join('')}
 <p id="lxCost"></p><details><summary>전송할 문서와 지시문 확인</summary><pre id="lxInput"></pre></details>
 <p>선택한 제공사에 질문과 문서 구절을 직접 전송합니다. 사용량에 따라 비용이 발생합니다. 공개 문서와 본인 키만 사용하세요. 키는 저장하지 않습니다.</p>
 <div class="lx-end"><button id="lxGo" class="lx-btn lx-solid" type="submit">실측 실행 ${icon('arrow-right', 15)}</button></div>
 </form></section><div id="lxJobs" role="status" hidden></div>
 ${
   test
     ? `<div class="lx-summary"><div class="lx-actions"><span class="lx-badge">${source ? '홍연 · 로컬 실측 기록' : record ? '저장된 실측' : '직접 실행 결과'}</span><span>${date(test.pairs[0]?.at)} · ${test.limit ? '첫 ' + test.limit + '구절' : '전체 범위'}</span></div>
 <h2>${esc(test.question)}</h2><details><summary>측정 방법과 지시문</summary><p>${esc(test.protocol)} · 각 응답의 구절 번호는 모델이 제시한 인용입니다. 근거와 답변을 직접 대조하세요.</p><p>${esc(test.instruction)}</p></details></div>
 ${source ? `<aside class="lx-finding"><div class="lx-eyebrow">QWEN3 1.7B · 입장 판단</div><h2>마감 시각을 읽고도 입장할 수 있다고 답했습니다.</h2><div class="lx-verdict"><div><small>기존 웹</small><strong>입장 가능</strong></div>${icon('arrow-right')}<div><small>구조화 문서</small><strong>입장 가능</strong></div>${icon('arrow-right')}<div><small>안내 문구 추가</small><strong>입장 불가</strong></div></div><p><b>추가한 문구</b>　${esc(test.addition)}</p><p>홍연 예시의 정답은 입장 불가입니다. 모델별로 각 조건을 한 번씩 실행한 결과이며, 다른 질문이나 모델의 성능을 보장하지 않습니다.</p></aside>` : ''}
 ${test.pairs
   .map(
     (pair, j) =>
       `<div class="lx-detail lx-pair"><h3>${esc(pair.id)} <small>${pair.round}회차</small></h3><div class="lx-two">${(pair.c
         ? ['a', 'b', 'c']
         : ['a', 'b']
       )
         .map((key, i) => {
           const r = pair[key];
           if (r.error)
             return `<article><h4>${i ? '비교 문서' : '기존 웹'}</h4><p class="lx-error">${esc(r.error)}</p></article>`;
           const auto = gradeModelAnswer(
             r.answer,
             test.expected || (source ? ['20:30', '21:00'] : []),
             !!test.unanswerable,
           );
           return `<article class="lx-side-${key}"><h4>${['기존 웹', '구조화 문서', '안내 문구 추가 후'][i]} · ${r.count}구절 ${r.clipped ? '(길이 제한)' : ''}${auto ? `<span class="lx-auto-grade ${auto.status}">${esc(auto.label)}</span>` : ''}</h4>
 <p>${esc(r.answer)}</p>
 <div class="lx-stat">${(r.ms / 1000).toFixed(2)}초　입력 ${r.promptTokens ?? '—'} 토큰　전체 ${r.totalTokens ?? '—'} 토큰</div>
 <details><summary>인용한 구절 ${r.citations.length}개</summary>${r.citations.length ? r.citations.map((c) => '<p>§' + c.id + '　' + esc(c.text || '전송 범위에 없는 인용') + '</p>').join('') : '구절 번호 없음'}<p>${esc(r.version)}</p></details>
 <select data-grade="${j}-${key}" aria-label="${esc(pair.id)} ${pair.round}회차 ${['기존 웹', '구조화 문서', '문구 추가 후'][i]} 평가">${['직접 평가', '정확', '일부 누락', '오답', '판단 보류'].map((x) => `<option ${r.grade === x ? 'selected' : ''}>${x}</option>`).join('')}</select>
 </article>`;
         })
         .join('')}</div></div>`,
   )
   .join('')}
 <div class="lx-foot">${action('model-json', '실측 JSON', '', 'download')}${action('model-save', '기록 저장', 'lx-solid', 'database')}</div>`
     : ''
 }`;
  }
  function bindModels() {
    const form = q('#lxModelForm');
    const update = () => {
      const fd = new FormData(form),
        active = models.filter((m) => fd.getAll('model').includes(m.id));
      for (const input of form.querySelectorAll('input[type=password]')) {
        input.disabled = !active.some((m) => m.vendor === input.name);
        input.required = !input.disabled;
        if (input.disabled) input.value = '';
      }
      const n = Number(fd.get('limit')),
        inputs = [src.parsed.rows, fullB()].map((rows) => numbered(n ? rows.slice(0, n) : rows));
      q('#lxInput').textContent =
        instruction + '\n\n기존 웹\n' + inputs[0].text + '\n비교 문서\n' + inputs[1].text;
      q('#lxCost').textContent =
        '총 ' +
        active.length * 2 * Number(fd.get('repeat')) +
        '회 요청 · 기존 웹 ' +
        inputs[0].count +
        '구절 / 비교 문서 ' +
        inputs[1].count +
        '구절 · 각 12,000자 이내' +
        (inputs.some((r) => r.clipped) ? ' (일부 생략)' : '');
      q('#lxGo').disabled = !active.length;
    };
    form.onchange = update;
    update();
    form.onsubmit = async (e) => {
      e.preventDefault();
      if (controller) return;
      const fd = new FormData(form),
        question = fd.get('task').trim(),
        expectedRaw = String(fd.get('expected') || '').trim(),
        expected = expectedRaw
          .split('|')
          .map((v) => v.trim())
          .filter(Boolean),
        unanswerable = fd.has('unanswerable'),
        count = Number(fd.get('repeat')),
        limit = Number(fd.get('limit'));
      const choices = models.filter((m) => fd.getAll('model').includes(m.id));
      if (!question || !choices.length || choices.some((m) => !fd.get(m.vendor)?.trim()))
        return message('질문과 선택한 모델의 키를 입력하세요.');
      const pick = (rows) => (limit ? rows.slice(0, limit) : rows);
      const sides = { a: pick(src.parsed.rows), b: pick(fullB()) };
      const pairs = [];
      controller = new AbortController();
      const ctrl = controller;
      form.querySelectorAll('input[type=password]').forEach((input) => (input.value = ''));
      q('#lxSetup').hidden = true;
      const jobs = q('#lxJobs');
      jobs.hidden = false;
      jobs.innerHTML = '<span></span>' + action('stop', '중단', '', 'circle-stop');
      root
        .querySelectorAll('[data-tab],[data-act]:not([data-act=stop]),#lxSite')
        .forEach((e) => (e.disabled = true));
      try {
        for (let round = 1; round <= count; round++) {
          jobs.querySelector('span').textContent =
            round + ' / ' + count + '회차 · ' + choices.length + '개 모델의 응답을 기다리고 있습니다…';
          const batch = await Promise.all(
            choices.map((m) =>
              runPair({ id: m.id, key: fd.get(m.vendor), sides, question, signal: ctrl.signal, round }),
            ),
          );
          pairs.push(...batch);
          if (batch.every((pair) => pair.a.error || pair.b.error)) break;
        }
        ctrl.signal.throwIfAborted();
        modelQuestion = question;
        modelExpected = expectedRaw;
        modelUnanswerable = unanswerable;
        section = 'answers';
        record = null;
        modelData = {
          pairs,
          question,
          expected,
          unanswerable,
          instruction,
          limit,
          protocol: '제공사 API · 브라우저 왕복 시간 포함',
        };
        render();
        q('.lx-summary').scrollIntoView({ block: 'center' });
      } catch (err) {
        if (root.contains(jobs)) {
          render();
          message(ctrl.signal.aborted ? '실측을 중단했습니다.' : '측정할 수 없습니다. 연결을 확인하세요.');
        }
      } finally {
        if (controller === ctrl) controller = null;
      }
    };
  }
  function fullB() {
    return parseB(output.sides.doc).rows;
  }
  function testedRecord(isModel) {
    const test = isModel ? modelData || measured : null;
    const run = snapshot(src, config, cases, output, hypothesis, test);
    if (test?.addition)
      run.hypothesis = '신규 입장과 주문의 관계를 명시하면 입장 가능 여부에 대한 안내가 달라진다.';
    if (test) {
      const [a, b] = test.addition
        ? [src.parsed.rows, experiment(src, { ...defaults, limit: 0 }, []).sides.b]
        : [src.parsed.rows, fullB()];
      run.modelInputs = [a, b].map((rows) => numbered(test.limit ? rows.slice(0, test.limit) : rows));
      if (test.addition) {
        run.settings = { ...defaults, limit: 0 };
        const saved = experiment(src, run.settings, cases);
        run.comparisonText = saved.sides.doc.raw;
        run.modelInputs.push(
          numbered(
            parseB({ url: src.doc.url, format: 'Markdown', raw: test.addition + '\n' + run.comparisonText })
              .rows,
          ),
        );
        run.scores = saved.scores;
        run.results = saved.results;
      }
    }
    return run;
  }
  function historyView() {
    return `<div class="lx-line"><div><h2>실험 기록</h2><p>${localMessage} 다른 브라우저 및 다른 배포 주소와는 공유되지 않습니다.</p></div>
 ${action('tests', '새 실험', 'lx-solid', 'plus')}</div>${
   !records.length
     ? `<div class="lx-detail lx-empty">${icon('history', 30)}<h3>아직 저장한 실험이 없습니다.</h3><p>가상 고객이나 모델 실측 화면에서 기록 저장을 누르세요.</p></div>`
     : records
         .map(
           (
             r,
             i,
           ) => `<section class="lx-detail lx-record"><div><small>${esc(date(r.time))} · ${r.modelTest ? '모델 실측' : '가상 고객'} ${r.source.preset ? '· 예시' : ''}</small>
 <h3>${esc(presets.find((p) => p.id === r.source.preset)?.name || new URL(r.source.doc.url).hostname)}</h3>
 <p>${esc(r.modelTest?.question || r.hypothesis)}</p>
 ${r.modelTest ? '<p>' + r.modelTest.pairs.length + '세트 · ' + esc(r.modelTest.pairs.map((p) => p.id).join(', ')) + '</p>' : `<p>${r.settings.limit ? '첫 ' + r.settings.limit + '구절' : '문서 전체'} · 근거 확인　${r.scores[0]} → ${r.scores[1]} / ${r.answerableCount ?? r.cases.filter((c) => !c.unanswerable).length}건${r.top1 ? ' · 1위 적중 ' + r.top1[0] + ' → ' + r.top1[1] + '건' : ''}${r.refusal && r.unanswerableCount ? ' · 보류 ' + r.refusal[0] + ' → ' + r.refusal[1] + '/' + r.unanswerableCount + '건' : ''}</p>`}
 ${r.previousScores ? `<b>${r.changed ? '문서 변경' : '문서 동일'} · 비교 문서 확인 ${change(r.scores[1] - r.previousScores[1])} · 새 누락 ${r.regressions.length}건${r.factDiff && (r.factDiff.added.length || r.factDiff.removed.length) ? ` · 사실 +${r.factDiff.added.length} / -${r.factDiff.removed.length}` : ''}</b>` : ''}
 ${r.factDiff && (r.factDiff.added.length || r.factDiff.removed.length) ? `<details><summary>변경된 핵심 사실 보기</summary>${r.factDiff.added.map((t) => '<p class="lx-diff-add">+ ' + esc(t) + '</p>').join('')}${r.factDiff.removed.map((t) => '<p class="lx-diff-del">- ' + esc(t) + '</p>').join('')}</details>` : ''}
 ${r.regressions?.length ? `<details><summary>새 누락 보기</summary>${r.regressions.map((t) => '<p>' + esc(t) + '</p>').join('')}</details>` : ''}
 </div><div class="lx-actions" data-index="${i}">${action('view', '열기', '', 'file-search')}${!r.source.preset && !r.modelTest ? action('refresh', '재검증', '', 'refresh-cw') + action('weekly', r.weekly ? '주간 점검 켜짐' : '주간 점검', r.weekly ? 'lx-violet' : '', 'clock-3') : ''}${action('export', 'JSON', 'lx-plain', 'download')}${action('delete', '삭제', 'lx-plain')}</div></section>`,
         )
         .join('')
 }<p class="lx-muted">주간 점검을 켜면 7일이 지난 뒤 이 주소의 사이트를 열 때 원문을 다시 수집합니다. 같은 질문과 조건으로 규칙 기반 검증만 실행하며, 유료 모델은 호출하지 않습니다.</p>`;
  }
  function exportData(data) {
    download('lenswalk-lab-' + Date.now() + '.json', JSON.stringify(data, null, 2), 'application/json');
  }
  async function check(run, auto = false) {
    if (busy) return;
    busy = true;
    if (!auto) message('같은 질문으로 새 원문을 검증하고 있습니다…');
    try {
      const result = await renew(run, AbortSignal.timeout(95000));
      if (!root.hidden && tab === 'history') render();
      const indicator = document.getElementById('labLink');
      indicator.classList.add('lx-news');
      indicator.title = '재검증 완료 · 새 누락 ' + result.regressions.length + '건';
      if (!root.hidden) message(indicator.title);
    } catch {
      if (!root.hidden) message('원문 재수집 실패 · 기존 기록을 유지합니다.');
    } finally {
      busy = false;
    }
  }
  async function monitor() {
    try {
      const list = await listRuns();
      for (const item of list)
        if (item.weekly && !item.source.preset && !item.modelTest && Date.now() - item.time >= 604800000)
          await check(item, true);
    } catch {
      /* Storage can be disabled by the browser. */
    }
  }
  root.addEventListener('change', (e) => {
    const input = e.target;
    if (input.id === 'lxSite' && input.value !== 'live') {
      pick(input.value);
      reset(sourceOf(state));
      output = null;
      render();
    }
    if (input.id === 'lxFilter') {
      filter = input.value;
      inspect();
    }
    if (input.dataset.grade) {
      if (!modelData) modelData = structuredClone(measured);
      const [i, k] = input.dataset.grade.split('-');
      modelData.pairs[i][k].grade = input.value;
    }
  });
  root.addEventListener('click', async (e) => {
    const el = e.target.closest('button');
    if (!el || el.closest('dialog')) return;
    const { tab: next, point, limit, act } = el.dataset;
    if (next || act === 'tests') {
      tab = next || 'tests';
      if (tab === 'models') section = 'answers';
      if (window.location.protocol !== 'file:' && tab !== 'history')
        window.history.replaceState(null, '', tab === 'models' ? '#models' : '#lab');
      if (tab === 'history') document.getElementById('labLink').classList.remove('lx-news');
      render();
      scroll();
      return;
    }
    if (point !== undefined) {
      selected = Number(point);
      filter = 'all';
      inspect();
      q('#lxInspect').scrollIntoView({
        block: 'nearest',
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      });
      return;
    }
    if (limit !== undefined) {
      if (config.limit !== Number(limit)) {
        config.limit = Number(limit);
        retest();
      }
      return;
    }
    if (!act) return;
    const run = records[Number(el.closest('[data-index]')?.dataset.index)];
    switch (act) {
      case 'url':
        submitUrl();
        break;
      case 'back':
        back();
        break;
      case 'single':
        back(output.results[selected].question, src);
        break;
      case 'reset':
        reset(sourceOf(state));
        output = null;
        render();
        break;
      case 'heat':
        heat();
        break;
      case 'settings':
        settings();
        break;
      case 'custom':
        custom();
        break;
      case 'json':
      case 'model-json':
        exportData(testedRecord(act === 'model-json'));
        break;
      case 'md':
        download(
          'lenswalk-comparison.' + (output.sides.doc.format === 'Markdown' ? 'md' : 'txt'),
          output.sides.doc.raw,
        );
        break;
      case 'pilot30': {
        const parsedB = parseB(output.sides.doc);
        const h = askHundred({ parsedA: src.parsed, parsedB, docB: output.sides.doc, profile: output.sides.doc.profile });
        const sheet = buildStandard30Diagnostics({
          docA: src.doc,
          docB: output.sides.doc,
          profile: output.sides.doc.profile,
          hundred: h,
          gates: state.fiveGates || [],
        });
        download('webforai-30q-diagnostic.csv', formatDiagnosticCsv(sheet), 'text/csv;charset=utf-8');
        break;
      }
      case 'measure':
        modelQuestion = cases[selected].question;
        modelExpected = (cases[selected].expected || []).join(' | ');
        modelUnanswerable = !!cases[selected].unanswerable;
        tab = 'models';
        section = 'setup';
        render();
        scroll();
        break;
      case 'measure-form':
        section = 'setup';
        q('#lxSetup').hidden = false;
        q('#lxSetup textarea').focus();
        break;
      case 'stop':
        controller?.abort();
        break;
      case 'save':
      case 'model-save':
        dialog(
          '실험 기록 저장',
          '<p>' + localMessage + '</p><p>질문, 실험 조건, 문서와 결과를 포함합니다. API 키는 제외합니다.</p>',
          '이 기기에 저장',
          async () => {
            try {
              await saveRun(testedRecord(act === 'model-save'));
              tab = 'history';
              render();
              scroll();
            } catch {
              throw Error('저장 공간이 부족하거나 차단됐습니다. JSON을 이용하세요.');
            }
          },
        );
        break;
      case 'export':
        exportData(run);
        break;
      case 'view':
        record = run;
        src = resume(run);
        config = { ...run.settings };
        hypothesis = run.hypothesis;
        cases = run.cases;
        modelData = structuredClone(run.modelTest);
        modelQuestion = modelData?.question || src.question;
        section = 'answers';
        baseline = null;
        selected = 0;
        filter = 'all';
        tab = modelData ? 'models' : 'tests';
        output = experiment(src, config, []);
        output.results = run.results;
        output.scores = run.scores;
        output.top1 = run.top1 || [
          run.results.filter((r) => !r.unanswerable && r.a?.top1).length,
          run.results.filter((r) => !r.unanswerable && r.b?.top1).length,
        ];
        output.refusal = run.refusal || [
          run.results.filter((r) => r.unanswerable && r.a?.status === 'refuse').length,
          run.results.filter((r) => r.unanswerable && r.b?.status === 'refuse').length,
        ];
        output.answerableCount = run.answerableCount ?? run.results.filter((r) => !r.unanswerable).length;
        output.unanswerableCount = run.unanswerableCount ?? run.results.filter((r) => r.unanswerable).length;
        output.source = src;
        output.signature = JSON.stringify([config, cases]);
        render();
        scroll();
        break;
      case 'refresh':
        await check(run);
        break;
      case 'weekly':
        dialog(
          '주간 점검',
          '<p>이 기기에서 7일마다 사이트에 다시 방문할 때 공개 주소를 원문 수집 서비스에 전송합니다. 규칙 기반 결과를 기록하며 원문 수집에 Jina Reader나 AllOrigins가 사용될 수 있습니다.</p>',
          run.weekly ? '점검 끄기' : '점검 켜기',
          async () => {
            await saveRun({ ...run, weekly: !run.weekly });
            render();
          },
        );
        break;
      case 'delete':
        dialog(
          '이 기록을 삭제할까요?',
          '<p>이 기기에 저장한 해당 실험과 주간 점검 설정이 삭제됩니다.</p>',
          '기록 삭제',
          async () => {
            await removeRun(run.id);
            render();
          },
        );
        break;
    }
  });
  monitor();
  return { open, close };
}
