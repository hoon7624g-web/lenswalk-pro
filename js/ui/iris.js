// A family of optical rings. Each ring tilts in depth around the same focal point.
export function iris(canvas) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let frame = 0,
    shown = false,
    last = -40,
    time = 0,
    lean = 0,
    target = 0;
  const { PI, sin, cos } = Math;
  const ink = ctx.createLinearGradient(70, 305, 555, 80);
  ink.addColorStop(0, '#12121f');
  ink.addColorStop(0.28, '#171524');
  ink.addColorStop(0.49, '#6452ff');
  ink.addColorStop(0.7, '#7166ff');
  ink.addColorStop(0.94, '#161239');
  function paint() {
    ctx.clearRect(0, 0, 640, 400);
    ctx.save();
    ctx.translate(320, 200);
    ctx.rotate(-0.33 + 0.125 * sin(time * 0.68) + lean * 0.13);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3.4;
    ctx.globalAlpha = 0.9;
    const count = 44;
    for (let i = 0; i < count; i++) {
      const u = (i / count) * PI * 2;
      const phase = u + time * 0.94;
      const x = 78 * cos(u);
      const y = 22 * sin(2 * u + time * 0.62);
      const tilt = 0.76 * sin(u + time * 0.42) + 0.17 * sin(phase);
      const radius = 131 + 11 * sin(phase);
      const minor = 75 + 23 * cos(phase + 0.4) + 11 * sin(time * 0.6 + 2 * u);
      ctx.beginPath();
      ctx.ellipse(x, y, minor, radius, tilt, 0, 2 * PI);
      ctx.stroke();
    }
    ctx.restore();
  }
  function draw(now) {
    if (now - last >= 32) {
      time += Math.min(55, now - last) * 0.001;
      last = now;
      lean += (target - lean) * 0.08;
      paint();
    }
    frame = requestAnimationFrame(draw);
  }
  function sync() {
    cancelAnimationFrame(frame);
    if (shown && !document.hidden && !reduced.matches) frame = requestAnimationFrame(draw);
    else paint();
  }
  new IntersectionObserver(([entry]) => {
    shown = entry.isIntersecting;
    sync();
  }).observe(canvas);
  canvas.parentElement.addEventListener('pointermove', (event) => {
    const rect = canvas.getBoundingClientRect();
    target = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
  });
  canvas.parentElement.addEventListener('pointerleave', () => (target = 0));
  reduced.addEventListener('change', sync);
  document.addEventListener('visibilitychange', sync);
  paint();
}
