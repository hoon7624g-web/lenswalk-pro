// The ribbon is projected as families of curves passing through a common focus.
// Each strand has its own depth and phase. The rings refract the passing light.
export function lightField(canvas) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  let width,
    height,
    last = -100,
    frame = 0,
    visible = true;
  const { PI, sin, cos, exp, pow } = Math;
  const tau = 2 * PI;
  const ring = new Path2D();
  ring.ellipse(0, 0, 35, 64, 0.38, 0, tau);
  function glow(x, y, r, color) {
    const paint = ctx.createRadialGradient(x, y, 0, x, y, r);
    paint.addColorStop(0, color);
    paint.addColorStop(1, 'rgba(236,238,255,0)');
    ctx.fillStyle = paint;
    ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  function flare(x, y, r) {
    ctx.beginPath();
    for (let j = 0; j < 4; j++) {
      const angle = (j * PI) / 2;
      ctx.moveTo(x + cos(angle) * r, y + sin(angle) * r);
      ctx.quadraticCurveTo(x, y, x + cos(angle + PI / 2) * r, y + sin(angle + PI / 2) * r);
      ctx.lineTo(x, y);
    }
    ctx.fillStyle = '#fff';
    ctx.fill();
  }
  function lens(x, y, a, opacity) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a);
    ctx.globalAlpha = opacity;
    const g = ctx.createLinearGradient(-37, -56, 33, 55);
    const tones = ['#fff', '#a5a2ff', '#7358ff', '#b5a9ff', '#fff', '#b3d6ff', '#6546ff', '#9787ff', '#fff'];
    tones.forEach((color, i) => g.addColorStop(i / (tones.length - 1), color));
    ctx.strokeStyle = g;
    ctx.lineWidth = 3.8;
    ctx.shadowColor = '#6446ff88';
    ctx.shadowBlur = 7;
    ctx.stroke(ring);
    ctx.shadowBlur = 0;
    const glass = ctx.createLinearGradient(-40, 0, 40, 0);
    glass.addColorStop(0, '#8261ff50');
    glass.addColorStop(0.22, '#f6faff60');
    glass.addColorStop(0.55, '#f6faff15');
    glass.addColorStop(0.8, '#ab97ff42');
    glass.addColorStop(1, '#818fff76');
    ctx.fillStyle = glass;
    ctx.fill(ring);
    ctx.strokeStyle = 'white';
    ctx.lineWidth = 1.2;
    ctx.translate(1.5, -1.4);
    ctx.stroke(ring);
    ctx.translate(-3, 2.4);
    ctx.scale(0.92, 0.955);
    ctx.lineWidth = 0.65;
    ctx.stroke(ring);
    ctx.restore();
  }
  function render(time) {
    const t = time * 0.00048;
    const w = width,
      h = height;
    const k = Math.min(1, Math.max(0.61, w / 1400));
    ctx.clearRect(0, 0, w, h);
    const center = w * 0.705,
      y = h * 0.374 + sin(t * 1.4) * 3;
    ctx.save();
    ctx.translate(center, y);
    ctx.scale(k, k);
    glow(-165, 10, 195, '#c4b3ff8a');
    glow(15, 15, 170, '#afa8ffb3');
    glow(275, 20, 235, '#a4d4ff75');
    for (let i = -500; i < 540; i += 16) {
      for (let j = -92; j <= 100; j += 16) {
        ctx.fillStyle = 'rgba(110,85,219,' + (0.17 + 0.08 * sin(i + j + t)) + ')';
        ctx.fillRect(i, j, 1.15, 1.15);
      }
    }
    const start = -620,
      end = Math.max(520, (w - center) / k + 10);
    // Lines move through a narrow waist at the optical centre.
    for (let layer = 0; layer < 3; layer++) {
      const gradient = ctx.createLinearGradient(start, 0, end, 0);
      const colors = [
        ['#cdb9ff', '#ac76ff', '#8c50ff', '#6d3fff', '#7260ff', '#7161ff', '#72c9ff'],
        ['#a8afff', '#afa6ff', '#7866fd', '#6456ff', '#6969ff', '#609bff', '#999bff'],
        ['#ad8dff', '#c594ff', '#9063ff', '#6247ff', '#7672ff', '#549fff', '#69bdff'],
      ][layer];
      colors.forEach((c, i) => gradient.addColorStop(i / 6, c));
      ctx.strokeStyle = gradient;
      const wave = (x, u) => {
        const f = 1 - exp(-pow(x / 122, 2));
        const drift = sin(t * 0.96 + layer + u) * 0.38;
        const left = x < 0;
        const phase = (left ? x * 0.012 : x * 0.0135) + layer * 1.38 + drift;
        const spread = left ? 44 : 56;
        const height = sin(phase + u * 1.16) * spread + cos(phase * 1.8 + u * 2 + t * 0.53) * 12;
        return (height + u * (left ? 21 : 33) + (left ? 27 : 6)) * f + (u * 5 + 4 * sin(layer + t)) * (1 - f);
      };
      const count = layer === 2 ? 24 : 43;
      for (let i = 0; i < count; i++) {
        const u = (i / count - 0.5) * 2;
        ctx.lineWidth = i % 10 === 0 ? 1.15 : 0.68;
        ctx.globalAlpha = (layer === 2 ? 0.38 : 0.5) * (0.45 + 0.55 * pow(cos(2 * u + t * 0.34), 2));
        ctx.beginPath();
        for (let x = start; x < end + 6; x += 6) ctx.lineTo(x, wave(x, u));
        ctx.stroke();
        // Fast glints or a dotted strand
        if (i % 4 === 0) {
          ctx.fillStyle = gradient;
          const spacing = i % 8 === 0 ? 8 : 60;
          ctx.globalAlpha = 0.78;
          for (let x = start + ((t * 85 + i * 67) % spacing); x < end; x += spacing) {
            const radius = spacing === 8 ? 0.8 : 1.65 + 0.65 * sin(x + t);
            ctx.beginPath();
            ctx.arc(x, wave(x, u), radius, 0, tau);
            ctx.fill();
          }
        }
      }
    }
    ctx.globalAlpha = 1;
    lens(-26 + sin(t) * 3, 0, 0.04, 0.51);
    lens(-6, 0, 0.065 * sin(t * 0.73), 0.95);
    lens(13 + sin(t + 1) * 3, 0, -0.03, 0.74);
    glow(0, 0, 34, '#f7faff');
    ctx.save();
    ctx.scale(1, 0.035);
    glow(0, 0, 168, '#ffffff');
    ctx.restore();
    flare(0, 0, 13);
    for (let i = 0; i < 58; i++) {
      const x = ((i * 373.7 + t * 15) % 970) - 494,
        dy = 79 * sin(i * 42 + 0.28 * t);
      const b = 1.2 + sin(t * 1.45 + i) * 0.8;
      ctx.fillStyle = i % 2 ? '#6949ffe6' : '#9274ff91';
      ctx.beginPath();
      ctx.arc(x, dy, b, 0, tau);
      ctx.fill();
      if (i % 8 === 0) {
        glow(x, dy, 15, '#8974ffd9');
        flare(x, dy, b * 4 + 3);
      }
    }
    ctx.restore();
  }
  function loop(now) {
    if (!visible || document.hidden || media.matches) {
      frame = 0;
      return;
    }
    if (width && height && now - last > 32) {
      render(now);
      last = now;
    }
    frame = requestAnimationFrame(loop);
  }
  function wake() {
    if (!frame && !media.matches && visible && !document.hidden) frame = requestAnimationFrame(loop);
  }
  new ResizeObserver(() => {
    const ratio = Math.min(devicePixelRatio, 2);
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    if (width && height) render(0);
  }).observe(canvas);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    wake();
  }).observe(canvas);
  document.addEventListener('visibilitychange', wake);
  media.addEventListener('change', wake);
  wake();
}
