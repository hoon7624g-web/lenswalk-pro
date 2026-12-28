// Phase 2: Human Review & Approval Workbench (Whitepaper Ch. 12 & Footnote-Wiki B2B governance).
// Allows a client manager to resolve internal numeric conflicts, confirm or fill "공식 자료에 없음"
// items, add verified facts, and stamp reviewer approval onto the exported wiki HTML / ZIP / dataset.

import { icon } from './icons.js?v=lens6';

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};

export function openReviewWorkbench({ docB, onApply, onDownloadHtml, onDownloadZip }) {
  if (!docB || docB.supplied) return;
  const dialog = document.createElement('dialog');
  dialog.className = 'lw-modal wb-modal';
  dialog.setAttribute('aria-label', '담당자 검수 및 승인 워크벤치');

  const today = new Date().toISOString().slice(0, 10);
  const existingReview = docB.review || {};
  const conflicts = docB.internalConflicts || [];
  const gaps = (docB.notConfirmed || []).map((g) => ({ ...g, included: g.included !== false, answer: '' }));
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
      '자동 정리된 내용에서 충돌하는 값을 확정하고, 확인되지 않은 항목은 보완하거나 「공식 자료에 없음」으로 남긴 뒤 승인본을 만듭니다(백서 12장 표준 공정).',
    ),
  );

  // Reviewer, effective date & former brand names bar (12/28 report: rename adoption 1/8 + missing dates)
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
  dateWrap.append(el('span', '', '요금·규정 적용 기준일'));
  const dateInput = el('input');
  dateInput.type = 'date';
  dateInput.value = existingReview.effectiveDate || existingReview.reviewedAt || today;
  dateWrap.appendChild(dateInput);

  metaRow.append(revWrap, dateWrap);
  body.appendChild(metaRow);

  const renameWrap = el('label', 'wb-field');
  renameWrap.append(el('span', '', '개명 전 옛 상호명 (선택 · 쉼표 구분 — 과거 기사·블로그와 현재 브랜드 연결)'));
  const renameInput = el('input');
  renameInput.type = 'text';
  renameInput.maxLength = 120;
  renameInput.value = (existingReview.formerNames || []).join(', ');
  renameInput.placeholder = '예: 롯데호텔 서울, 쉐라톤 그랜드 워커힐 (개명 이력이 없으면 비워 두세요)';
  renameWrap.appendChild(renameInput);
  body.appendChild(renameWrap);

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
  gSec.appendChild(el('h3', '', `2. 공식 자료에서 확인되지 않은 항목 (${gaps.length}건)`));
  if (!gaps.length) {
    gSec.appendChild(el('p', 'wb-empty', '자동 추출된 미확인 항목이 없습니다.'));
  } else {
    gSec.appendChild(
      el(
        'p',
        'wb-hint',
        '체크된 항목은 위키에 「공식 자료 미기재」로 남아 AI의 불필요한 탐색을 막습니다(백서 6장: 60→3회). 실제 답을 입력하면 담당자 확정 사실로 승격됩니다.',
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
      const ans = el('input', 'wb-inline-input');
      ans.type = 'text';
      ans.placeholder = '알고 있는 답을 입력하면 확정 사실로 승격 (비우면 미기재 유지)';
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
  const addRow = () => {
    const item = { label: '', text: '' };
    customFacts.push(item);
    const row = el('div', 'wb-add-row');
    const lblIn = el('input', 'wb-inline-input');
    lblIn.type = 'text';
    lblIn.placeholder = '항목명 (예: 온라인 예약)';
    lblIn.oninput = () => {
      item.label = lblIn.value;
    };
    const txtIn = el('input', 'wb-inline-input');
    txtIn.type = 'text';
    txtIn.placeholder = '내용과 조건 (예: 네이버 예약 전용, 1일 전까지 무료 취소)';
    txtIn.oninput = () => {
      item.text = txtIn.value;
    };
    row.append(lblIn, txtIn);
    addedList.appendChild(row);
  };
  addRow();
  const addBtn = el('button', 'rs-text-btn', '+ 항목 하나 더 추가');
  addBtn.type = 'button';
  addBtn.onclick = addRow;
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
      effectiveDate: dateInput.value || today,
      formerNames: renameInput.value
        .split(/[,;/\n]+/)
        .map((s) => s.trim())
        .filter(Boolean),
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
