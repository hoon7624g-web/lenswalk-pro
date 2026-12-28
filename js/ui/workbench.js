// Phase 2: Human Review & Approval Workbench (Whitepaper Ch. 12 & Footnote-Wiki B2B governance).
// Allows a client manager to resolve internal numeric conflicts, answer or confirm the questions the
// reader could not settle, add verified facts, and stamp reviewer approval onto the exported wiki HTML / ZIP / dataset.

import { icon } from './icons.js?v=lens6';

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};

// `previous` is the review applied before, so opening the window again never loses what was entered.
export function openReviewWorkbench({ docB, previous = null, onApply, onDownloadHtml, onDownloadZip }) {
  if (!docB || docB.supplied) return;
  const dialog = document.createElement('dialog');
  dialog.className = 'lw-modal wb-modal';
  dialog.setAttribute('aria-label', '담당자 검수 및 승인 워크벤치');

  const today = new Date().toISOString().slice(0, 10);
  const existingReview = previous || {};
  const before = new Map((existingReview.notConfirmed || []).map((g) => [g.id, g]));
  const conflicts = docB.internalConflicts || [];
  const gaps = (docB.notConfirmed || []).map((g) => ({
    ...g,
    included: before.get(g.id)?.included === true,
    answer: before.get(g.id)?.answer || '',
  }));
  const customFacts = [];

  const head = el('div', 'modal-head');
  const h2 = el('h2', 'wb-title', `담당자 검수 · 승인 — ${docB.profile?.name || '데이터 위키'}`);
  const closeBtn = el('button', 'modal-close', '×');
  closeBtn.type = 'button';
  closeBtn.setAttribute('aria-label', '닫기');
  head.append(h2, closeBtn);

  const body = el('div', 'modal-body wb-body');
  body.appendChild(
    el(
      'p',
      'wb-lead',
      '서로 다른 값을 하나로 확정하고, 답을 찾지 못한 질문을 채운 뒤 승인본을 만듭니다.',
    ),
  );

  // Reviewer & date bar
  const metaRow = el('div', 'wb-meta-row');
  const revWrap = el('label', 'wb-field');
  revWrap.append(el('span', '', '검수 담당자'));
  const revInput = el('input');
  revInput.type = 'text';
  revInput.maxLength = 40;
  revInput.value = existingReview.reviewer || '담당자';
  revInput.placeholder = '이름 또는 팀명';
  revWrap.appendChild(revInput);

  const dateWrap = el('label', 'wb-field');
  dateWrap.append(el('span', '', '확인일'));
  const dateInput = el('input');
  dateInput.type = 'date';
  dateInput.value = existingReview.reviewedAt || today;
  dateWrap.appendChild(dateInput);

  metaRow.append(revWrap, dateWrap);
  body.appendChild(metaRow);

  // 1) Internal conflicts section
  const conflictInputs = new Map();
  const cSec = el('section', 'wb-sec');
  cSec.appendChild(el('h3', '', `1. 페이지 간 수치·규정 충돌 확정 (${conflicts.length}건)`));
  if (!conflicts.length) {
    cSec.appendChild(el('p', 'wb-empty', '현재 감지된 페이지 간 수치 충돌이 없습니다.'));
  } else {
    cSec.appendChild(el('p', 'wb-hint', '맞는 공식 값을 고르거나 직접 입력하면 승인본 최상단에 확정 사실로 올라갑니다.'));
    for (const ic of conflicts) {
      const card = el('div', 'wb-card');
      card.appendChild(el('strong', '', ic.subject));
      const opts = el('div', 'wb-opts');
      const customIn = el('input', 'wb-inline-input');
      customIn.type = 'text';
      customIn.placeholder = '직접 확정 값 입력 (예: 도보 5분)';
      customIn.value = existingReview.resolvedConflicts?.[ic.subject] || '';
      const radioName = 'wb_clash_' + Math.random().toString(36).slice(2, 8);
      for (const v of ic.values || []) {
        const lbl = el('label', 'wb-radio');
        const r = el('input');
        r.type = 'radio';
        r.name = radioName;
        r.value = `${v.value} (${v.label} 기준)`;
        r.onchange = () => {
          if (r.checked) customIn.value = r.value;
        };
        lbl.append(r, el('span', '', `${v.label}: ${v.value}`));
        opts.appendChild(lbl);
      }
      card.append(opts, customIn);
      cSec.appendChild(card);
      conflictInputs.set(ic.subject, customIn);
    }
  }
  body.appendChild(cSec);

  // 2) Not-confirmed items section
  const gSec = el('section', 'wb-sec');
  gSec.appendChild(el('h3', '', `2. 답을 찾지 못한 질문 (${gaps.length}건)`));
  if (!gaps.length) {
    gSec.appendChild(el('p', 'wb-empty', '확인할 질문이 없습니다.'));
  } else {
    gSec.appendChild(
      el(
        'p',
        'wb-hint',
        '일부 페이지만 읽고 찾지 못한 질문이라 실제로는 적혀 있을 수 있습니다. 답을 알면 입력하세요. 공식 자료에 정말 없다고 확인한 항목만 체크하면 위키에 「공식 자료에 없음」으로 적습니다.',
      ),
    );
    const list = el('div', 'wb-gap-list');
    for (const g of gaps) {
      const row = el('div', 'wb-gap-row');
      const chkLbl = el('label', 'wb-chk');
      const chk = el('input');
      chk.type = 'checkbox';
      chk.checked = g.included;
      chk.onchange = () => {
        g.included = chk.checked;
      };
      chkLbl.append(chk, el('span', '', g.label));
      chkLbl.title = '공식 자료에 없음을 확인했습니다';
      const ans = el('input', 'wb-inline-input');
      ans.type = 'text';
      ans.placeholder = '답을 알면 입력하세요';
      ans.setAttribute('aria-label', g.label + ' 답');
      ans.value = g.answer;
      ans.oninput = () => {
        g.answer = ans.value;
      };
      row.append(chkLbl, ans);
      list.appendChild(row);
    }
    gSec.appendChild(list);
  }
  body.appendChild(gSec);

  // 3) Add manual facts section
  const aSec = el('section', 'wb-sec');
  aSec.appendChild(el('h3', '', '3. 누락된 공식 정보 직접 추가 (예약 링크 · 공지 · 예외 규정)'));
  const addedList = el('div', 'wb-added-list');
  const addRow = (saved) => {
    const item = { label: saved?.label || '', text: saved?.text || '' };
    customFacts.push(item);
    const row = el('div', 'wb-add-row');
    const lblIn = el('input', 'wb-inline-input');
    lblIn.type = 'text';
    lblIn.placeholder = '항목명 (예: 온라인 예약)';
    lblIn.value = item.label;
    lblIn.oninput = () => {
      item.label = lblIn.value;
    };
    const txtIn = el('input', 'wb-inline-input');
    txtIn.type = 'text';
    txtIn.placeholder = '내용과 조건 (예: 네이버 예약 전용, 1일 전까지 무료 취소)';
    txtIn.value = item.text;
    txtIn.oninput = () => {
      item.text = txtIn.value;
    };
    row.append(lblIn, txtIn);
    addedList.appendChild(row);
  };
  (existingReview.addedFacts || []).forEach(addRow);
  addRow();
  const addBtn = el('button', 'rs-text-btn', '+ 항목 하나 더 추가');
  addBtn.type = 'button';
  addBtn.onclick = () => addRow();
  aSec.append(addedList, addBtn);
  body.appendChild(aSec);

  // Footer
  const foot = el('div', 'wb-foot');
  const collectReview = () => {
    const resolvedConflicts = {};
    for (const [subj, input] of conflictInputs) {
      if (input.value.trim()) resolvedConflicts[subj] = input.value.trim();
    }
    return {
      reviewer: revInput.value.trim() || '담당자',
      reviewedAt: dateInput.value || today,
      resolvedConflicts,
      notConfirmed: gaps.map((g) => ({ ...g })),
      addedFacts: customFacts.filter((f) => f.text.trim()),
    };
  };

  const applyBtn = el('button', 'action wb-apply');
  applyBtn.type = 'button';
  applyBtn.innerHTML = icon('check', 16) + '<span>승인본 적용</span>';
  applyBtn.onclick = () => {
    onApply?.(collectReview());
    dialog.close();
  };

  const htmlBtn = el('button', 'rs-second', '승인본 HTML 저장');
  htmlBtn.type = 'button';
  htmlBtn.onclick = () => {
    onApply?.(collectReview());
    onDownloadHtml?.();
    dialog.close();
  };

  const zipBtn = el('button', 'rs-second', '승인본 ZIP 저장');
  zipBtn.type = 'button';
  zipBtn.onclick = () => {
    onApply?.(collectReview());
    onDownloadZip?.();
    dialog.close();
  };

  foot.append(applyBtn, htmlBtn, zipBtn);
  dialog.append(head, body, foot);

  closeBtn.onclick = () => dialog.close();
  dialog.onclick = (e) => {
    if (e.target === dialog) dialog.close();
  };
  dialog.onclose = () => dialog.remove();
  document.body.append(dialog);
  dialog.showModal();
}
