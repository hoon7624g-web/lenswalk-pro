// Zero-dependency 2x Retina Canvas PNG executive summary card exporter.
// Benchmarked from lens.webforai.kr's "이미지로 저장" UX, grounded strictly in objective metrics.

import { hostOf } from '../engine/external.js?v=lens6';

const FONT = 'Pretendard, -apple-system, "Malgun Gothic", "Apple SD Gothic Neo", sans-serif';
const fmtKB = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(2)} MB` : `${(b / 1024).toFixed(1)} KB`);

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

const GATE_COLORS = {
  pass: { bg: '#dcfce7', fg: '#166534', border: '#86efac', label: '양호' },
  warn: { bg: '#fef3c7', fg: '#92400e', border: '#fcd34d', label: '보완' },
  fail: { bg: '#fee2e2', fg: '#b91c1c', border: '#fca5a5', label: '막힘' },
  info: { bg: '#f1f5f9', fg: '#475569', border: '#cbd5e1', label: '예시' },
};

export function renderSummaryCardCanvas(state) {
  const W = 1600;
  const H = 1040;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  // Canvas background
  ctx.fillStyle = '#f8f9fc';
  ctx.fillRect(0, 0, W, H);

  // Top dark header band
  ctx.fillStyle = '#0d101b';
  ctx.fillRect(0, 0, W, 178);

  // Accent bar
  const grad = ctx.createLinearGradient(0, 0, W, 0);
  grad.addColorStop(0, '#673dfa');
  grad.addColorStop(1, '#38bdf8');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, 6);

  const name = state.profile?.name || hostOf(state.docA?.url || '') || '웹사이트 진단';
  const host = hostOf(state.docA?.url || '');
  const today = new Date().toISOString().slice(0, 10);

  ctx.fillStyle = '#a5b4fc';
  ctx.font = `600 18px ${FONT}`;
  ctx.fillText('WebforAI · Lenswalk Pro   |   문서 형식·구조 및 5고비 진단 요약', 64, 54);

  ctx.fillStyle = '#ffffff';
  ctx.font = `800 44px ${FONT}`;
  ctx.fillText(fitText(ctx, name, 1080), 64, 114);

  ctx.fillStyle = '#94a3b8';
  ctx.font = `500 20px ${FONT}`;
  ctx.fillText(`${host}   ·   점검일 ${today}`, 64, 150);

  // Grade pill on top-right
  const sc = state.scorecard;
  const gradeLabel = `${sc.gradeA.letter} → ${sc.gradeB.letter}`;
  roundRect(ctx, W - 280, 52, 216, 78, 18);
  ctx.fillStyle = 'rgba(103, 61, 250, 0.22)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(167, 139, 250, 0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#c4b5fd';
  ctx.font = `600 15px ${FONT}`;
  ctx.fillText('문서 형식 등급', W - 252, 80);
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 32px ${FONT}`;
  ctx.fillText(gradeLabel, W - 252, 116);

  // Left card: 100pt Score & 4 Pillars
  const cardY = 212;
  const cardH = 420;
  roundRect(ctx, 64, cardY, 720, cardH, 22);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = '#64748b';
  ctx.font = `700 18px ${FONT}`;
  ctx.fillText('문서 형식·구조 점검 (100점 만점 · 저장 HTML 동일 기준)', 96, cardY + 46);

  // Big numbers A vs B
  ctx.fillStyle = '#0f172a';
  ctx.font = `800 84px ${FONT}`;
  ctx.fillText(String(sc.totalA), 96, cardY + 144);
  ctx.fillStyle = '#64748b';
  ctx.font = `600 20px ${FONT}`;
  ctx.fillText('기존 웹', 96, cardY + 178);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = `600 44px ${FONT}`;
  ctx.fillText('→', 250, cardY + 132);

  ctx.fillStyle = '#673dfa';
  ctx.font = `800 84px ${FONT}`;
  ctx.fillText(String(sc.totalB), 320, cardY + 144);
  ctx.fillStyle = '#673dfa';
  ctx.font = `600 20px ${FONT}`;
  ctx.fillText(state.docB?.supplied ? '비교 문서' : 'AI 위키', 320, cardY + 178);

  // 4 pillar bars
  let py = cardY + 234;
  for (const p of sc.pillars || []) {
    ctx.fillStyle = '#334155';
    ctx.font = `600 18px ${FONT}`;
    ctx.fillText(p.shortName || p.name, 96, py);

    const bx = 264;
    const bw = 360;
    roundRect(ctx, bx, py - 14, bw, 14, 7);
    ctx.fillStyle = '#f1f5f9';
    ctx.fill();

    // B bar (violet)
    roundRect(ctx, bx, py - 14, Math.max(8, (p.bScore / p.max) * bw), 14, 7);
    ctx.fillStyle = '#673dfa';
    ctx.fill();

    // A bar (ink)
    roundRect(ctx, bx, py - 14, Math.max(8, (p.aScore / p.max) * bw), 14, 7);
    ctx.fillStyle = '#0f172a';
    ctx.fill();

    ctx.fillStyle = '#0f172a';
    ctx.font = `700 18px ${FONT}`;
    ctx.fillText(`${p.aScore}`, bx + bw + 20, py);
    ctx.fillStyle = '#673dfa';
    ctx.fillText(`→ ${p.bScore}`, bx + bw + 56, py);
    py += 44;
  }

  // Right card: Objective Structural Metrics (100-Q, SNR, DOM Depth, Size)
  const rx = 816;
  roundRect(ctx, rx, cardY, 720, cardH, 22);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = '#e2e8f0';
  ctx.stroke();

  ctx.fillStyle = '#64748b';
  ctx.font = `700 18px ${FONT}`;
  ctx.fillText('객관적 구조 비교 지표', rx + 32, cardY + 46);

  const anatomy = state.visualAnatomy;
  const h = state.hundred;
  const metrics = [
    [
      '고객 질문 100개 글 확인',
      h ? `${h.a} → ${h.b}건` : '—',
      h ? `${h.kindName} 기준 · 위키 단독 추가 +${h.gained}건` : '',
    ],
    [
      'HTML 본문 정보 비율 (SNR)',
      anatomy ? `${anatomy.tokenGrid.a.signalPct}% → ${anatomy.tokenGrid.b.signalPct}%` : '—',
      '전체 HTML 바이트 대비 실제 본문 텍스트 비율',
    ],
    [
      '핵심 정보 평균 태그 깊이',
      anatomy ? `${anatomy.domSpectrum.a.avgCoreDepth}겹 → ${anatomy.domSpectrum.b.avgCoreDepth}겹` : '—',
      anatomy ? `최대 깊이 ${anatomy.domSpectrum.a.maxDepth}겹 → ${anatomy.domSpectrum.b.maxDepth}겹` : '',
    ],
    [
      '문서 크기 (저장 HTML 기준)',
      `${fmtKB(state.docA.realLiveBytes || state.docA.size)} → ${fmtKB(sc.measuredB?.size || state.docB.size)}`,
      sc.crawlerGate?.a?.measured ? sc.crawlerGate.a.summary : '예시 문서 · 실시간 URL 입력 시 봇 점검 포함',
    ],
  ];

  let my = cardY + 96;
  for (const [label, val, sub] of metrics) {
    roundRect(ctx, rx + 32, my - 22, 656, 72, 14);
    ctx.fillStyle = '#f8fafc';
    ctx.fill();
    ctx.fillStyle = '#475569';
    ctx.font = `600 17px ${FONT}`;
    ctx.fillText(label, rx + 52, my + 8);
    ctx.fillStyle = '#64748b';
    ctx.font = `500 14px ${FONT}`;
    ctx.fillText(fitText(ctx, sub, 380), rx + 52, my + 34);
    ctx.fillStyle = '#0f172a';
    ctx.font = `800 26px ${FONT}`;
    const vw = ctx.measureText(val).width;
    ctx.fillText(val, rx + 668 - vw, my + 20);
    my += 84;
  }

  // Bottom band: 5 Gates Strip (Whitepaper p. 2)
  const gy = 668;
  ctx.fillStyle = '#0f172a';
  ctx.font = `800 24px ${FONT}`;
  ctx.fillText('AI가 답하기까지 넘는 다섯 고비 (WebforAI 백서 2026.12.26 기준)', 64, gy);

  const gates = state.fiveGates || [];
  const gap = 18;
  const gw = (W - 128 - gap * 4) / 5;
  gates.slice(0, 5).forEach((g, idx) => {
    const gx = 64 + idx * (gw + gap);
    const tone = GATE_COLORS[g.status] || GATE_COLORS.info;
    roundRect(ctx, gx, gy + 24, gw, 238, 18);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = tone.border;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Step badge
    roundRect(ctx, gx + 18, gy + 44, 30, 30, 15);
    ctx.fillStyle = '#0f172a';
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 16px ${FONT}`;
    ctx.fillText(String(g.step), gx + 28, gy + 65);

    ctx.fillStyle = '#0f172a';
    ctx.font = `800 22px ${FONT}`;
    ctx.fillText(g.name, gx + 58, gy + 67);

    // Status tag
    roundRect(ctx, gx + gw - 74, gy + 44, 56, 28, 14);
    ctx.fillStyle = tone.bg;
    ctx.fill();
    ctx.fillStyle = tone.fg;
    ctx.font = `700 14px ${FONT}`;
    ctx.fillText(tone.label, gx + gw - 60, gy + 63);

    // Metric value
    ctx.fillStyle = '#0f172a';
    ctx.font = `700 18px ${FONT}`;
    ctx.fillText(fitText(ctx, g.value, gw - 36), gx + 18, gy + 114);

    // Wrapped 3-line detail
    ctx.fillStyle = '#475569';
    ctx.font = `500 14.5px ${FONT}`;
    const words = String(g.detail || '');
    let line = '';
    let ly = gy + 148;
    for (const ch of words) {
      if (ctx.measureText(line + ch).width > gw - 36) {
        if (ly >= gy + 232) {
          ctx.fillText(line.slice(0, -1) + '…', gx + 18, ly);
          line = '';
          break;
        }
        ctx.fillText(line, gx + 18, ly);
        line = ch;
        ly += 22;
      } else {
        line += ch;
      }
    }
    if (line && ly <= gy + 238) ctx.fillText(line, gx + 18, ly);
  });

  // Footer disclaimer
  ctx.fillStyle = '#64748b';
  ctx.font = `500 15px ${FONT}`;
  ctx.fillText(
    '※ 문서 형식·구조 및 공개 텍스트 점검 결과이며, 실제 AI 검색 노출 순위나 답변 정답률을 보장하지 않습니다.   ·   (주)AI오투오 WebforAI   ·   lenswalk-pro.vercel.app',
    64,
    H - 36,
  );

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
    ['주요 막힌 고비', 1190],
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
