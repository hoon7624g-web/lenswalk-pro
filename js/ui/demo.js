// 1-Click Cinematic Auto-Play Presentation & Video Recording Mode.
// Synchronizes Arm A visual viewport scanning against Arm B instant WebforAI structured resolution.

export class DemoDirector {
  constructor(onTick) {
    this.onTick = onTick;
    this.timer = null;
    this.state = {
      active: false,
      step: 0,
      progress: 0,
      clockA: 0,
      clockB: 0,
      sceneIndex: 0,
      itemIndex: -1,
      headline: '',
      subline: '',
    };
  }

  stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.state = { ...this.state, active: false };
    this.onTick({ ...this.state });
  }

  start({ agentA, agentB, scenes }) {
    this.stop();
    const targetA = agentA?.projectedAgentSec || 14.8;
    const targetB = agentB?.projectedAgentSec || 0.38;
    const totalMs = 8200; // Crisp 8.2s presentation pacing (ideal for live pitch & video capture)
    const started = performance.now();
    const sceneCount = scenes?.length || 4;

    const update = () => {
      const elapsed = performance.now() - started;
      const ratio = Math.min(1, elapsed / totalMs);
      const clockA = Math.min(targetA, ratio * targetA);
      const clockB = Math.min(targetB, elapsed < 420 ? (elapsed / 420) * targetB : targetB);

      let step = 0;
      let sceneIndex = 0;
      let itemIndex = -1;
      let headline = '';
      let subline = '';

      if (ratio < 0.08) {
        step = 0;
        sceneIndex = 0;
        itemIndex = 0;
        headline = '동시 출발 · 두 AI 에이전트가 같은 질문으로 웹에 진입했습니다';
        subline = 'A는 풀스크린 이미지·101개 글로벌 메뉴를 스캔하는 동안, B는 WebforAI 엔티티 인덱스를 즉시 호출합니다.';
      } else if (ratio < 0.32) {
        step = 1;
        sceneIndex = 0;
        itemIndex = 2;
        headline = `✓ B (WebforAI) ${targetB}초 만에 검증 답변 완료! (A는 아직 장면 01 히어로 이미지 스캔 중)`;
        subline = 'B는 최상단 구조화 JSON-LD·마감 가드레일에서 즉시 근거를 확정했습니다. A는 Vision 토큰을 소모하며 스크롤 중입니다.';
      } else if (ratio < 0.64) {
        step = 2;
        sceneIndex = Math.min(1, sceneCount - 1);
        itemIndex = 4;
        headline = 'A (기존 웹) 스크롤 1,150px 지점에서 비로소 핵심 표·예외 규정 탐색 중';
        subline = 'HTML <td>/<br> 내부에 숨은 마감 시각을 시각 인식·파싱하는 과정에서 시간과 토큰 비용이 누적됩니다.';
      } else if (ratio < 0.94) {
        step = 3;
        sceneIndex = Math.min(sceneCount - 1, ratio < 0.8 ? 2 : 3);
        itemIndex = 0;
        headline = 'A (기존 웹) 하단 갤러리·계열사 푸터까지 전량 스캔 (대표번호 혼선 구간 통과)';
        subline = '비핵심 이미지와 계열사 67줄 푸터까지 읽으며 총 4,420+ Vision 토큰이 소모됩니다.';
      } else {
        step = 4;
        sceneIndex = Math.min(1, sceneCount - 1);
        itemIndex = -1;
        const speedup = Math.round((targetA / Math.max(0.05, targetB)) * 10) / 10;
        headline = `시연 완료 · WebforAI가 ${speedup}× 더 빠르고 노이즈 없이 정확한 근거에 도달했습니다`;
        subline = '이 화면 그대로 고객사 URL을 입력해 실시간 A/B 격차를 즉시 증명할 수 있습니다.';
      }

      this.state = {
        active: true,
        step,
        progress: Math.round(ratio * 100),
        clockA,
        clockB,
        sceneIndex,
        itemIndex,
        headline,
        subline,
      };
      this.onTick({ ...this.state });

      if (ratio >= 1) {
        clearInterval(this.timer);
        this.timer = null;
      }
    };

    update();
    this.timer = setInterval(update, 90);
  }
}
