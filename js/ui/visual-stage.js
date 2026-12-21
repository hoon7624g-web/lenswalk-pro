// Minimalist Browser-Framed Computer-Use Visual Stage.
// Uses clean frosted-glass single-focus callouts so the screenshot stays crisp and uncluttered.

export function createVisualStage({ scenes, url, state, onCaptureLive, onSceneChange }) {
  const wrap = document.createElement('div');
  wrap.className = 'browser-frame';

  const hostLabel = (() => {
    try {
      return new URL(url).hostname;
    } catch {
      return url || 'webpage';
    }
  })();

  if (!scenes || !scenes.length) {
    wrap.innerHTML = `
      <div class="browser-chrome">
        <span class="traffic-dots"><i></i><i></i><i></i></span>
        <span class="browser-url-pill">${hostLabel} · 본문 구조 X-Ray</span>
        <button type="button" class="soft-btn" data-action="live-shot">실시간 캡처</button>
      </div>
    `;
    const btn = wrap.querySelector('[data-action="live-shot"]');
    if (btn && onCaptureLive) btn.onclick = onCaptureLive;
    return { element: wrap, isXray: true };
  }

  const currentIdx = Math.min(state.sceneIndex || 0, scenes.length - 1);
  const activeItemIdx = state.itemIndex ?? -1;
  const showOverlay = state.showOverlay ?? true;
  const scanning = Boolean(state.scanning);

  const curScene = scenes[currentIdx];
  const burntTokens = scenes.slice(0, currentIdx + 1).reduce((acc, s) => acc + (s.visionTokens || 1105), 0);

  const chrome = document.createElement('div');
  chrome.className = 'browser-chrome';
  chrome.innerHTML = `
    <span class="traffic-dots"><i></i><i></i><i></i></span>
    <span class="browser-url-pill"><i data-icon="lock-keyhole" data-size="12"></i>${hostLabel}</span>
    <button type="button" class="chrome-zoom" title="장면 확대" aria-label="장면 확대" data-icon="expand" data-size="15"></button>
  `;

  const viewport = document.createElement('div');
  viewport.className = 'stage-viewport' + (scanning ? ' scanning' : '');

  const plane = document.createElement('div');
  plane.className = 'stage-plane';

  const img = document.createElement('img');
  img.src = curScene.image;
  img.alt = curScene.title;
  plane.appendChild(img);

  const beam = document.createElement('div');
  beam.className = 'scan-beam';
  plane.appendChild(beam);

  chrome.querySelector('button').onclick = () => {
    const viewer = document.createElement('dialog');
    viewer.className = 'zoom-viewer';
    viewer.innerHTML = '<form method="dialog"><button aria-label="닫기">×</button></form>';
    viewer.append(viewport.cloneNode(true));
    viewer.addEventListener('close', () => viewer.remove());
    viewer.onclick = (e) => {
      if (e.target === viewer) viewer.close();
    };
    document.body.appendChild(viewer);
    viewer.showModal();
  };
  viewport.style.aspectRatio = curScene.width + '/' + curScene.height;
  if (showOverlay && curScene.items?.length) {
    // Show clean spotlight: selected item OR at most 2 well-separated focal callouts so the photo never looks noisy
    let itemsToDraw;
    if (activeItemIdx >= 0) {
      itemsToDraw = [curScene.items[activeItemIdx]].filter(Boolean);
    } else {
      const priority = curScene.items.filter(
        (it) => it.type === 'exception' || it.type === 'noise' || it.type === 'fact',
      );
      itemsToDraw =
        currentIdx === 0
          ? [curScene.items.find((it) => it.label === '브랜드 제목') || curScene.items[0]]
          : (priority.length ? priority : curScene.items).slice(0, 1);
    }

    for (const item of itemsToDraw) {
      const [x, y, w, h] = item.box;
      const l = Math.max(0.8, (x / curScene.width) * 100);
      const t = Math.max(1.2, (y / curScene.height) * 100);
      const wp = Math.min(98.6 - l, (w / curScene.width) * 100);
      const hp = Math.min(98.2 - t, (h / curScene.height) * 100);

      const boxEl = document.createElement('div');
      boxEl.className = `bbox ${item.type}${t < 20 ? ' near-top' : ''}${l > 64 ? ' near-right' : ''}`;
      Object.assign(boxEl.style, { left: `${l}%`, top: `${t}%`, width: `${wp}%`, height: `${hp}%` });

      const tag = document.createElement('span');
      tag.className = 'bbox-tag';
      tag.textContent = item.label;
      boxEl.appendChild(tag);
      if (scanning) {
        boxEl.insertAdjacentHTML(
          'beforeend',
          '<svg aria-hidden="true" class="probe" width="22" height="25" viewBox="0 0 22 25"><path fill="#653bff" stroke="white" stroke-width="1.5" stroke-linejoin="round" d="M2 2 20 13.5 12.5 14.5 9 22Z"/></svg>',
        );
      }
      plane.appendChild(boxEl);
    }
  }

  viewport.appendChild(plane);

  const controls = document.createElement('div');
  controls.className = 'stage-controls';
  controls.innerHTML = `
    <div class="ctrl-group">
      <button type="button" class="soft-btn" data-act="prev" ${currentIdx <= 0 ? 'disabled' : ''} aria-label="이전 장면" data-icon="chevron-left"></button>
      <span class="tnum" style="font-size:12px;font-weight:600;color:var(--muted);padding:0 4px">${String(currentIdx + 1).padStart(2, '0')} / ${String(scenes.length).padStart(2, '0')}</span>
      <button type="button" class="soft-btn" data-act="next" ${currentIdx >= scenes.length - 1 ? 'disabled' : ''} aria-label="다음 장면" data-icon="chevron-right"></button>
    </div>
    <div class="ctrl-group">
      <button type="button" class="soft-btn ${showOverlay ? 'on' : ''}" data-act="overlay" data-icon="scan" data-size="15">인식 표시</button>
      ${onCaptureLive ? '<button type="button" class="soft-btn" data-act="shot" data-icon="camera" data-size="15">화면 캡처</button>' : ''}
    </div>
  `;

  controls.querySelector('[data-act="prev"]').onclick = () =>
    onSceneChange?.({ sceneIndex: Math.max(0, currentIdx - 1), itemIndex: -1 });
  controls.querySelector('[data-act="next"]').onclick = () =>
    onSceneChange?.({ sceneIndex: Math.min(scenes.length - 1, currentIdx + 1), itemIndex: -1 });
  controls.querySelector('[data-act="overlay"]').onclick = () =>
    onSceneChange?.({ showOverlay: !showOverlay });
  const shotBtn = controls.querySelector('[data-act="shot"]');
  if (shotBtn && onCaptureLive) shotBtn.onclick = onCaptureLive;

  const caption = document.createElement('div');
  caption.className = 'scene-caption';
  caption.textContent =
    (curScene.items?.[activeItemIdx]?.value || curScene.title) +
    ' · 시각 토큰 ' +
    burntTokens.toLocaleString('ko-KR');

  wrap.append(chrome, viewport, controls, caption);
  return { element: wrap, isXray: false };
}

export function renderDomXray(parsedA, factsA, evidence = [], format = 'HTML') {
  const box = document.createElement('div');
  box.className = 'xray-box';
  const firstFact = factsA.firstCoreFactRow || '?';

  box.innerHTML = `
    <div class="xray-head">
      <span>${format} · 전체 ${parsedA.rows.length}행</span>
      <span class="tnum" style="color:var(--warn)">첫 핵심 정보 ${firstFact === '?' ? '미발견' : firstFact + '행'}</span>
    </div>
  `;

  const stream = document.createElement('div');
  stream.className = 'xray-stream';

  const sampleRows = [];
  parsedA.rows
    .filter((r) => r.nav)
    .slice(0, 7)
    .forEach((r) => sampleRows.push(r));
  if (parsedA.telemetry.noiseRowCount > 7) {
    sampleRows.push({
      id: '…',
      nav: true,
      text: `상단 글로벌 메뉴·링크 노이즈 ${parsedA.telemetry.noiseRowCount - 7}행 생략`,
    });
  }
  parsedA.coreRows.slice(0, 9).forEach((r) => sampleRows.push(r));

  const matched = new Set(evidence.map((row) => row.id));
  for (const row of evidence) if (!sampleRows.some((r) => r.id === row.id)) sampleRows.push(row);
  for (const r of sampleRows) {
    const isNoise = r.nav || r.footer;
    const row = document.createElement('div');
    row.className = `xray-line ${isNoise ? 'noise' : 'core'}`;
    row.innerHTML = `<span class="ln">${r.id === '…' ? '…' : `${r.id}행`}</span><span></span>`;
    if (matched.has(r.id)) row.classList.add('focus-row');
    row.lastElementChild.textContent = r.text.slice(0, 108);
    stream.appendChild(row);
  }
  box.appendChild(stream);
  return box;
}

export async function sliceScreenshotIntoScenes(blob, url) {
  const bitmap = await createImageBitmap(blob);
  try {
    const targetW = Math.min(1280, bitmap.width);
    const scale = targetW / bitmap.width;
    const totalH = Math.round(bitmap.height * scale);
    const sliceH = Math.min(totalH, Math.max(520, Math.round(targetW * 0.56)));
    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = sliceH;
    const ctx = canvas.getContext('2d');

    const scenes = [];
    let y = 0;
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, targetW, sliceH);
      ctx.drawImage(bitmap, 0, -y, targetW, totalH);
      scenes.push({
        index: i + 1,
        title: `실시간 캡처 장면 0${i + 1}`,
        image: canvas.toDataURL('image/jpeg', 0.85),
        width: targetW,
        height: sliceH,
        visionTokens: 1105,
        statusNote: `${new URL(url).hostname} 실시간 스크롤 뷰포트 ${i + 1}번 구간 (${targetW}×${sliceH})`,
        items: [],
      });
      if (y + sliceH >= totalH) break;
      y = Math.min(totalH - sliceH, y + Math.floor(sliceH * 0.85));
    }
    return scenes;
  } finally {
    bitmap.close();
  }
}
