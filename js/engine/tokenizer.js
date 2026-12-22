// Multi-model calibrated BPE token analyzer & monthly agent/crawler cost simulator.
// Calibrated separately for Korean Hangul syllables, Latin word-pieces, digits, and HTML/JSON markup.

export const MODELS = [
  {
    id: 'o200k',
    name: 'GPT-5 · GPT-5 mini',
    encoding: 'o200k_base',
    hangulFactor: 1.16,
    latinWordFactor: 1.24,
    digitGroupFactor: 1.15,
    markupFactor: 0.52,
    inputPricePer1M: 1.25, // USD / 1M input tokens (reference standard tier)
  },
  {
    id: 'claude',
    name: 'Claude · Haiku 5.5',
    encoding: 'Anthropic BPE',
    hangulFactor: 1.34,
    latinWordFactor: 1.25,
    digitGroupFactor: 1.18,
    markupFactor: 0.54,
    // https://platform.claude.com/docs/en/about-claude/pricing (2026-12-22)
    inputPricePer1M: 0.1,
    longPrompt: { over: 100_000, inputPricePer1M: 0.5 },
  },
  {
    id: 'gemini',
    name: 'Gemini 2.5 · 3.1 Flash',
    encoding: 'SentencePiece 256k',
    hangulFactor: 1.06,
    latinWordFactor: 1.2,
    digitGroupFactor: 1.12,
    markupFactor: 0.48,
    inputPricePer1M: 0.3,
  },
  {
    id: 'gpt4o',
    name: 'GPT-4o · GPT-4.1',
    encoding: 'o200k_base',
    hangulFactor: 1.16,
    latinWordFactor: 1.24,
    digitGroupFactor: 1.15,
    markupFactor: 0.52,
    inputPricePer1M: 2.5,
  },
];

export const KRW_PER_USD = 1420;

// Some models charge the whole prompt at a higher rate once it passes a length.
export function inputUsd(model, tokens) {
  const { longPrompt } = model;
  const rate = longPrompt && tokens > longPrompt.over ? longPrompt.inputPricePer1M : model.inputPricePer1M;
  return (tokens / 1_000_000) * rate;
}

export function countModelTokens(text, model) {
  const s = String(text || '');
  if (!s) return 0;
  const hangul = (s.match(/[가-힣]/g) || []).length;
  const latinWords = (s.match(/[A-Za-z]+/g) || []).length;
  const numbers = (s.match(/\d+/g) || []).length;
  const tags = (s.match(/<\/?[a-zA-Z][^>]*>/g) || []).length;
  const punct = (s.match(/[{}[\]():;,|./\\\-+=!?"'<>@#%&*]/g) || []).length;

  const est =
    hangul * model.hangulFactor +
    latinWords * model.latinWordFactor +
    numbers * model.digitGroupFactor +
    tags * 2.1 +
    punct * model.markupFactor;

  return Math.max(1, Math.round(est));
}

export function visionTokensForScenes(scenes) {
  if (!scenes?.length) {
    // Typical 3-4 viewport desktop page scroll for a Computer-Use agent
    return { viewports: 4, perViewport: 1105, total: 4420 };
  }
  const perViewport = 1105; // 1280x720 high-detail tile formula: 6 tiles * 170 + 85
  const total = scenes.reduce((acc, s) => acc + (s.visionTokens || perViewport), 0);
  return { viewports: scenes.length, perViewport, total };
}

export function buildRagPromptText(rows, task) {
  const system =
    'Select the passage IDs needed to answer the question from the numbered web excerpts. Use only verified facts. Preserve time limits, exceptions, and units.';
  const excerpts = rows.slice(0, 5).map((r, i) => `${i + 1}. [§${r.id}] ${r.text.slice(0, 145)}`);
  const user = `Question: ${task}\n${excerpts.join('\n')}`;
  return `SYSTEM\n${system}\n\nUSER\n${user}`;
}

export function analyzeTokens({ docA, parsedA, docB, parsedB, agentA, agentB, task, scenes }) {
  const rawA = docA.raw || '';
  const rawB = docB.raw || '';
  const bodyA = parsedA.fullText || '';
  const bodyB = parsedB.fullText || '';
  const promptA = buildRagPromptText(
    agentA?.topCandidates || parsedA.rows.slice(0, 5),
    task || '페이지 핵심 정보 요약',
  );
  const promptB = buildRagPromptText(
    agentB?.topCandidates || parsedB.rows.slice(0, 5),
    task || '페이지 핵심 정보 요약',
  );

  // Calibrate raw HTML token projection accurately to real page bytes (~4.0 bytes/token for HTML markup)
  const effectiveBytesA = docA.realLiveBytes || docA.size;

  const perModel = MODELS.map((m) => {
    const aRawMeasured = countModelTokens(rawA, m);
    const aRaw =
      docA.realLiveBytes && docA.realLiveBytes > docA.size
        ? Math.round(aRawMeasured + ((effectiveBytesA - docA.size) / 4.2) * (m.markupFactor / 0.52))
        : aRawMeasured;
    const bRaw = countModelTokens(rawB, m);
    const aBody = countModelTokens(bodyA, m);
    const bBody = countModelTokens(bodyB, m);
    const aPrompt = countModelTokens(promptA, m);
    const bPrompt = countModelTokens(promptB, m);

    const rawReductionPct = Math.round(((aRaw - bRaw) / Math.max(1, aRaw)) * 1000) / 10;
    const bodyReductionPct = Math.round(((aBody - bBody) / Math.max(1, aBody)) * 1000) / 10;
    const promptReductionPct = Math.round(((aPrompt - bPrompt) / Math.max(1, aPrompt)) * 1000) / 10;

    return {
      ...m,
      aRaw,
      bRaw,
      aRawMeasured,
      aBody,
      bBody,
      aPrompt,
      bPrompt,
      rawReductionPct,
      bodyReductionPct,
      promptReductionPct,
    };
  });

  const visual = visionTokensForScenes(scenes);
  const vision = docA.format === 'HTML' ? visual : { ...visual, viewports: 0, total: 0 };
  const primary = perModel[0]; // o200k_base (GPT-5/4o)

  return {
    perModel,
    primary,
    vision,
    promptA,
    promptB,
    rawScaleApplied: Boolean(docA.realLiveBytes && docA.realLiveBytes > docA.size),
    computeMonthlyCost(monthlyVisits, modelId = 'o200k', mode = 'raw') {
      const m = perModel.find((x) => x.id === modelId) || perModel[0];
      const tokA = mode === 'vision' ? vision.total + m.aBody : mode === 'body' ? m.aBody : m.aRaw;
      const tokB =
        docB.supplied && docB.format === 'HTML'
          ? mode === 'vision'
            ? visual.total + m.bBody
            : mode === 'body'
              ? m.bBody
              : m.bRaw
          : m.bRaw;
      const usdA = inputUsd(m, tokA) * monthlyVisits;
      const usdB = inputUsd(m, tokB) * monthlyVisits;
      const savedUsd = usdA - usdB;
      return {
        modelName: m.name,
        tokA,
        tokB,
        usdA,
        usdB,
        savedUsd,
        krwA: Math.round(usdA * KRW_PER_USD),
        krwB: Math.round(usdB * KRW_PER_USD),
        savedKrw: Math.round(savedUsd * KRW_PER_USD),
        savedPct: Math.round(((tokA - tokB) / Math.max(1, tokA)) * 1000) / 10,
      };
    },
  };
}
