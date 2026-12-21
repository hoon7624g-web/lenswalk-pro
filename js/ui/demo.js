// One playback clock drives both documents and all controls.
export class DemoDirector {
  constructor(onTick) {
    this.onTick = onTick;
    this.speed = 1;
    this.position = 0;
    this.running = false;
    this.active = false;
  }
  start({ agentA, agentB, scenes }) {
    this.agentA = agentA;
    this.agentB = agentB;
    this.scenes = scenes;
    this.position = 0;
    this.active = true;
    this.play();
  }
  play() {
    if (this.position >= 8000) this.position = 0;
    this.lastTime = performance.now();
    this.running = true;
    this.draw();
  }
  pause() {
    this.running = false;
    this.draw();
  }
  stop() {
    if (!this.active) return;
    this.active = this.running = false;
    this.position = 0;
    cancelAnimationFrame(this.frame);
    this.onTick({ active: false });
  }
  seek(ms) {
    this.position = Math.max(0, Math.min(8000, ms));
    this.lastTime = performance.now();
    this.draw();
  }
  draw() {
    cancelAnimationFrame(this.frame);
    if (!this.active) return;
    const now = performance.now();
    if (this.running) this.position = Math.min(8000, this.position + (now - this.lastTime) * this.speed);
    this.lastTime = now;
    if (this.position === 8000) this.running = false;
    const progress = this.position / 8000;
    const a = this.agentA.projectedAgentSec,
      b = this.agentB.projectedAgentSec;
    const clock = (progress / 0.955) * Math.max(a, b);
    const aRatio = Math.min(1, clock / a);
    const bRatio = Math.min(1, clock / b);
    const count = this.scenes?.length || 4;
    let sceneIndex = Math.min(count - 1, Math.floor(aRatio * count));
    const scene = this.scenes?.[sceneIndex];
    const items = scene?.items || [];
    let itemIndex = !items.length
      ? -1
      : Math.min(items.length - 1, Math.floor((aRatio * count - sceneIndex) * items.length));
    const step = aRatio === 1 && bRatio === 1 ? 2 : bRatio === 1 ? 1 : aRatio === 1 ? -1 : 0;
    if (step === 2 && (this.scenes?.[0]?.captured || this.scenes?.[0]?.example)) {
      // End on the matching on-screen text, or return to the opening viewport.
      const hasAnswer = this.scenes[0].example && this.agentA.evidence.length;
      sceneIndex = hasAnswer ? this.scenes.length - 1 : 0;
      itemIndex = hasAnswer ? 0 : -1;
      const normalize = (s) => s.toLowerCase().replace(/[\s·(),~-]/g, '');
      const texts = this.agentA.evidence.map((e) => normalize(e.text));
      let longest = 0;
      this.scenes.forEach((frame, j) =>
        frame.items.forEach((item, k) => {
          const v = normalize(item.value);
          for (const text of texts) {
            const n = Math.min(text.length, v.length);
            if (n >= 4 && n > longest && (text.includes(v) || v.includes(text))) {
              longest = n;
              sceneIndex = j;
              itemIndex = k;
            }
          }
        }),
      );
    } else if (step === 2 && this.scenes?.[1]?.items?.length && this.agentA.evidence.length) {
      const text = this.agentA.evidence[0].text;
      const focus = [
        /location|위치|층/i,
        /inquiry|전화|02-/i,
        /capacity|석/i,
        /복장|dress/i,
        /dinner|저녁|last entry/i,
        /익월|변경/i,
      ].findIndex((re) => re.test(text));
      if (focus >= 0) {
        sceneIndex = 1;
        itemIndex = focus;
      }
    }
    const done = this.agentB.evidence.length ? 'B 근거 확인' : 'B 탐색 종료';
    const headline =
      step === 2
        ? '비교 완료 · 예상 탐색 시간 ' + a + '초 → ' + b + '초'
        : step === 1
          ? done +
            ' · A ' +
            (items[itemIndex]?.label || (scene ? '화면 ' + (sceneIndex + 1) : '원문')) +
            ' 탐색 중'
          : step === -1
            ? 'A 탐색 완료 · B 문서 탐색 중'
            : '두 문서를 동시에 읽고 있습니다';
    this.onTick({
      active: true,
      running: this.running,
      step,
      sceneIndex,
      itemIndex,
      progress,
      headline,
      aRatio,
      bRatio,
      clockA: a * aRatio,
      clockB: b * bRatio,
    });
    if (this.running) this.frame = requestAnimationFrame(() => this.draw());
  }
}
