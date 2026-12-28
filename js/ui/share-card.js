// Saves a result as one picture, drawn on a canvas without any library.

import { hostOf } from '../engine/external.js?v=lens6';
import { headline } from '../engine/hundred.js?v=lens6';

const FONT = 'Pretendard, -apple-system, "Malgun Gothic", "Apple SD Gothic Neo", sans-serif';
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function fitText(ctx, text, maxW) {
  const s = String(text ?? '');
  if (ctx.measureText(s).width <= maxW) return s;
  let out = s;
  while (out.length > 1 && ctx.measureText(out + '…').width > maxW) out = out.slice(0, -1);
  return out + '…';
}

// The same sentence and the same two boards as the top of the result.
export function renderSummaryCardCanvas(state) {
  const W = 1600;
  const H = 1040;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const ink = '#0e101a';
  const violet = '#5340e6';
  const muted = '#6b7080';
  const write = (text, x, y, font, color, align = 'left', max = W - 160) => {
    ctx.font = font + ' ' + FONT;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.fillText(fitText(ctx, text, max), x, y);
  };
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);

  const r = state.hundred;
  const host = hostOf(state.docA?.url || '');
  const day = new Date().toLocaleDateString('sv-SE');
  write(state.profile?.name || host || '웹사이트', W / 2, 104, '800 48px', ink, 'center');
  write([host, day + ' 확인', state.docA?.virtualDemo && '시연용 가상 업체'].filter(Boolean).join(' · '), W / 2, 146, '500 22px', muted, 'center');
  write(headline(r, state.docB), W / 2, 246, '800 54px', ink, 'center');
  write('고객이 물어볼 질문 ' + r.total + '개의 답이 글로 적혀 있는지 같은 규칙으로 찾은 결과', W / 2, 294, '500 24px', muted, 'center');

  const size = 40;
  const step = 47;
  const wide = step * 9 + size;
  const left = (W - wide * 2 - 150) / 2;
  for (const [side, name, x] of [
    ['a', '기존 웹', left],
    ['b', state.docB?.supplied ? '비교 문서' : 'AI 위키', left + wide + 150],
  ]) {
    const color = side === 'a' ? ink : violet;
    write(name, x, 436, '650 28px', color);
    write(String(r[side]), x + wide, 436, '800 108px', color, 'right');
    r.items.forEach((item, i) => {
      roundRect(ctx, x + (i % 10) * step, 468 + Math.floor(i / 10) * step, size, size, 5);
      ctx.fillStyle = item[side] ? color : '#e9ebf2';
      ctx.fill();
    });
  }
  write('찾은 글을 센 결과이며, AI 답변의 정확도나 검색 순위를 뜻하지 않습니다. · Lenswalk · lenswalk-pro.vercel.app', W / 2, H - 50, '500 20px', muted, 'center');
  return canvas;
}

export function renderMultiBranchCardCanvas(report) {
  const W = 1600;
  const H = 980;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const { summary, branches } = report;

  ctx.fillStyle = '#f8f9fc';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#0d101b';
  ctx.fillRect(0, 0, W, 160);

  ctx.fillStyle = '#a5b4fc';
  ctx.font = `600 18px ${FONT}`;
  ctx.fillText('WebforAI · Lenswalk Pro   |   프랜차이즈·다지점 일괄 AI 진단 비교', 64, 52);
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 40px ${FONT}`;
  ctx.fillText(`총 ${summary.succeeded}/${summary.total}개 지점 AI 판독성 · 봇 차단 · 수치 충돌 비교`, 64, 112);

  // 4 KPI boxes
  const kpis = [
    ['평균 형식 점수', `${summary.avgScoreA} → ${summary.avgScoreB}`, '기존 웹 → AI 위키'],
    ['평균 100문항 확인', `${summary.avgHundredA} → ${summary.avgHundredB}건`, '글로 확인된 질문'],
    ['AI 검색 봇 차단', `${summary.botBlockedCount}곳`, `점검 ${summary.succeeded}곳 중`],
    ['내부 수치 충돌', `${summary.conflictBranches}곳`, `예약 준비 미비 ${summary.missingActCount}곳`],
  ];
  const kw = (W - 128 - 54) / 4;
  kpis.forEach(([lbl, val, sub], i) => {
    const x = 64 + i * (kw + 18);
    roundRect(ctx, x, 196, kw, 134, 18);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = '#e2e8f0';
    ctx.stroke();
    ctx.fillStyle = '#64748b';
    ctx.font = `600 17px ${FONT}`;
    ctx.fillText(lbl, x + 24, 232);
    ctx.fillStyle = '#0f172a';
    ctx.font = `800 38px ${FONT}`;
    ctx.fillText(val, x + 24, 282);
    ctx.fillStyle = '#64748b';
    ctx.font = `500 15px ${FONT}`;
    ctx.fillText(sub, x + 24, 312);
  });

  // Table panel
  roundRect(ctx, 64, 360, W - 128, 540, 20);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = '#e2e8f0';
  ctx.stroke();

  const cols = [
    ['지점명', 96],
    ['점수 (기존→위키)', 480],
    ['AI 검색 봇', 700],
    ['100문항', 880],
    ['내부 충돌', 1050],
    ['가장 막힌 단계', 1190],
  ];
  ctx.fillStyle = '#64748b';
  ctx.font = `700 17px ${FONT}`;
  for (const [h, x] of cols) ctx.fillText(h, x, 408);

  let ry = 462;
  for (const b of branches.slice(0, 7)) {
    ctx.strokeStyle = '#f1f5f9';
    ctx.beginPath();
    ctx.moveTo(90, ry - 32);
    ctx.lineTo(W - 90, ry - 32);
    ctx.stroke();
    ctx.fillStyle = '#0f172a';
    ctx.font = `700 19px ${FONT}`;
    ctx.fillText(fitText(ctx, b.name, 360), 96, ry);
    if (b.ok) {
      ctx.font = `600 19px ${FONT}`;
      ctx.fillText(`${b.totalA} (${b.gradeA}) → ${b.totalB} (${b.gradeB})`, 480, ry);
      ctx.fillStyle = b.botBlockedCount > 0 ? '#b91c1c' : '#166534';
      ctx.fillText(b.botStatus, 700, ry);
      ctx.fillStyle = '#0f172a';
      ctx.fillText(`${b.hundredA} → ${b.hundredB}`, 880, ry);
      ctx.fillStyle = b.internalConflicts > 0 ? '#b91c1c' : '#475569';
      ctx.fillText(`${b.internalConflicts}건`, 1050, ry);
      ctx.fillStyle = '#334155';
      ctx.font = `500 17px ${FONT}`;
      ctx.fillText(fitText(ctx, b.bottleneck, 320), 1190, ry);
    } else {
      ctx.fillStyle = '#b91c1c';
      ctx.fillText(fitText(ctx, b.error || '수집 실패', 800), 480, ry);
    }
    ry += 62;
  }

  ctx.fillStyle = '#64748b';
  ctx.font = `500 15px ${FONT}`;
  ctx.fillText(
    `점검일 ${new Date().toISOString().slice(0, 10)}   ·   (주)AI오투오 WebforAI   ·   lenswalk-pro.vercel.app`,
    64,
    H - 34,
  );
  return canvas;
}

function triggerCanvasDownload(canvas, filename) {
  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }, 'image/png');
}

export function downloadSummaryCardPng(state) {
  const host = hostOf(state.docA?.url || '') || 'site';
  const canvas = renderSummaryCardCanvas(state);
  triggerCanvasDownload(canvas, `webforai-${host}-summary.png`);
}

export function downloadMultiBranchCardPng(report) {
  const canvas = renderMultiBranchCardCanvas(report);
  triggerCanvasDownload(canvas, `webforai-multibranch-${new Date().toISOString().slice(0, 10)}.png`);
}
