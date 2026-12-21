// Browser-Mockup Framed Computer-Use Visual Scanner Stage.
// Uses clean non-overlapping spotlight boxes and macOS window chrome for agency-grade SaaS polish.

export function createVisualStage({ scenes, url, state, onCaptureLive, onSceneChange }) {
  const wrap = document.createElement('div');
  wrap.className = 'browser-frame';

  const hostLabel = (() => {
    try { return new URL(url).hostname; } catch { return url || 'webpage'; }
  })();

  if (!scenes || !scenes.length) {
    wrap.innerHTML = `
      <div class="browser-chrome">
        <span class="traffic-dots"><i></i><i></i><i></i></span>
        <span class="browser-url-pill">${hostLabel} · DOM 노이즈 X-Ray</span>
        <button type="button" class="mini-btn" data-action="live-shot">실시간 화면 캡처</button>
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
  const burntTokens = scenes
    .slice(0, currentIdx + 1)
    .reduce((acc, s) => acc + (s.visionTokens || 1105), 0);

  const chrome = document.createElement('div');
  chrome.className = 'browser-chrome';
  chrome.innerHTML = `
    <span class="traffic-dots"><i></i><i></i><i></i></span>
    <span class="browser-url-pill">${curScene.title}</span>
    <span class="vision-burn-pill">Vision ${burntTokens.toLocaleString('ko-KR')} tok</span>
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

  if (showOverlay && curScene.items?.length) {
    // Draw single spotlighted item or up to 3 clean non-overlapping key items
    const itemsToDraw =
      activeItemIdx >= 0
        ? [curScene.items[activeItemIdx]].filter(Boolean)
        : curScene.items.filter((it) => it.label !== '서브 타이틀').slice(0, 3);

    for (const item of itemsToDraw) {
      const [x, y, w, h] = item.box;
      const l = Math.max(0.6, (x / curScene.width) * 100);
      const t = Math.max(0.8, (y / curScene.height) * 100);
      const wp = Math.min(99.2 - l, (w / curScene.width) * 100);
      const hp = Math.min(99.0 - t, (h / curScene.height) * 100);

      const boxEl = document.createElement('div');
      boxEl.className = `bbox ${item.type}${t < 18 ? ' near-top' : ''}${l > 66 ? ' near-right' : ''}`;
      Object.assign(boxEl.style, { left: `${l}%`, top: `${t}%`, width: `${wp}%`, height: `${hp}%` });

      const tag = document.createElement('span');
      tag.className = 'bbox-tag';
      tag.textContent = item.label;
      boxEl.appendChild(tag);
      plane.appendChild(boxEl);
    }
  }

  viewport.appendChild(plane);

  const controls = document.createElement('div');
  controls.className = 'stage-controls';
  controls.innerHTML = `
    <div class="ctrl-group">
      <button type="button" class="mini-btn" data-act="prev" ${currentIdx <= 0 ? 'disabled' : ''}>이전 장면</button>
      <span class="mono" style="font-size:12px;color:var(--ink-dim);padding:0 4px">${String(currentIdx + 1).padStart(2, '0')} / ${String(scenes.length).padStart(2, '0')}</span>
      <button type="button" class="mini-btn" data-act="next" ${currentIdx >= scenes.length - 1 ? 'disabled' : ''}>다음 장면</button>
    </div>
    <div class="ctrl-group">
      <button type="button" class="mini-btn ${showOverlay ? 'on' : ''}" data-act="overlay">인식 박스 ${showOverlay ? 'ON' : 'OFF'}</button>
      ${onCaptureLive ? '<button type="button" class="mini-btn" data-act="shot">실시간 캡처</button>' : ''}
    </div>
  `;

  controls.querySelector('[data-act="prev"]').onclick = () => onSceneChange?.({ sceneIndex: Math.max(0, currentIdx - 1), itemIndex: -1 });
  controls.querySelector('[data-act="next"]').onclick = () => onSceneChange?.({ sceneIndex: Math.min(scenes.length - 1, currentIdx + 1), itemIndex: -1 });
  controls.querySelector('[data-act="overlay"]').onclick = () => onSceneChange?.({ showOverlay: !showOverlay });
  const shotBtn = controls.querySelector('[data-act="shot"]');
  if (shotBtn && onCaptureLive) shotBtn.onclick = onCaptureLive;

  const note = document.createElement('div');
  note.className = 'scene-note';
  note.textContent = curScene.statusNote || '';

  wrap.append(chrome, viewport, controls, note);
  return { element: wrap, isXray: false };
}

export function renderDomXray(parsedA, factsA) {
  const box = document.createElement('div');
  box.className = 'xray-box';
  const firstFact = factsA.firstCoreFactRow || '?';

  box.innerHTML = `
    <div class="xray-head">
      <span>DOM 노이즈 X-Ray (총 ${parsedA.rows.length}구절 중 노이즈 ${parsedA.telemetry.noiseRowCount}개)</span>
      <span class="mono" style="color:var(--a)">첫 핵심 사실 §${firstFact}</span>
    </div>
  `;

  const stream = document.createElement('div');
  stream.className = 'xray-stream';

  const sampleRows = [];
  parsedA.rows.filter((r) => r.nav).slice(0, 8).forEach((r) => sampleRows.push(r));
  if (parsedA.telemetry.noiseRowCount > 8) {
    sampleRows.push({
      id: '...',
      nav: true,
      text: `상단 글로벌 메뉴·링크 노이즈 ${parsedA.telemetry.noiseRowCount - 8}개 구절 생략`,
    });
  }
  parsedA.coreRows.slice(0, 10).forEach((r) => sampleRows.push(r));

  for (const r of sampleRows) {
    const isNoise = r.nav || r.footer;
    const row = document.createElement('div');
    row.className = `xray-line ${isNoise ? 'noise' : 'core'}`;
    row.innerHTML = `<span class="ln">§${r.id}</span><span class="ztag">${isNoise ? '노이즈' : r.kind}</span><span></span>`;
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
        title: `실시간 캡처 장면 0${i + 1} (y=${y}px)`,
        image: canvas.toDataURL('image/jpeg', 0.85),
        width: targetW,
        height: sliceH,
        visionTokens: 1105,
        statusNote: `${new URL(url).hostname} 실시간 스크롤 뷰포트 #${i + 1} (${targetW}×${sliceH})`,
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
