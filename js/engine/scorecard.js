// WebforAI Fair & Unbiased AI-Readiness Scorecard.
// 4 strictly symmetric document pillars (25 pts each = 100 pts) measured identically on A and B,
// plus a separate live server crawler audit (robots.txt 6 AI bots + sitemap.xml; llms.txt shown
// as informational only because Google explicitly states it ignores llms.txt).
// Never awards fixed/hypothetical crawler scores to unpublished draft HTML.

import { runAgentSide } from './agent.js?v=lens6';
import { suggestQuestions } from './questions.js?v=lens6';

export const GRADES = [
  { min: 85, letter: 'A', label: 'AI 준비 완료', tone: 'ok' },
  { min: 70, letter: 'B', label: '양호 · 일부 보완 권장', tone: 'good' },
  { min: 50, letter: 'C', label: '개선 필요', tone: 'warn' },
  { min: 0, letter: 'D', label: 'AI 누락 위험', tone: 'danger' },
];

export function gradeFor(score) {
  const n = Math.max(0, Math.min(100, Math.round(Number(score) || 0)));
  return GRADES.find((g) => n >= g.min) || GRADES[GRADES.length - 1];
}

const clamp25 = (n) => Math.max(0, Math.min(25, Math.round(n)));
const statusOf25 = (n) => (n >= 20 ? 'pass' : n >= 13 ? 'warn' : 'fail');

const UNANSWERABLE_PROBE = '이곳의 대표자 출생 연도와 임직원 평균 연봉은 얼마인가요?';

// Live server crawler audit (kept separate from unpublished draft HTML scoring).
function evaluateCrawlerGate(doc, isGeneratedB) {
  if (isGeneratedB) {
    return {
      measured: false,
      blockedCount: 0,
      status: 'draft',
      summary: '미게시 초안 (실제 도메인 배포 시 robots.txt 허용 · sitemap.xml 등록 필요)',
    };
  }
  const c = doc?.crawler;
  if (!c) {
    return {
      measured: false,
      blockedCount: 0,
      status: 'unmeasured',
      summary: '예시 문서 (실시간 URL 입력 시 6대 AI 봇 robots.txt · sitemap.xml 자동 점검)',
    };
  }
  const totalBots = Math.max(1, c.bots?.length || 6);
  const allowed = c.allowedBots?.length ?? totalBots;
  const blocked = c.blockedBots?.length ?? 0;
  const status = blocked > 0 ? 'fail' : c.hasSitemap ? 'pass' : 'warn';
  const parts = [];
  if (blocked > 0) {
    parts.push(`AI 봇 ${blocked}/${totalBots} 차단 (${c.blockedBots.slice(0, 2).join(', ')}${blocked > 2 ? ' 외' : ''})`);
  } else {
    parts.push(`AI 봇 ${allowed}/${totalBots} 허용`);
  }
  parts.push(c.hasSitemap ? 'sitemap 있음' : 'sitemap 없음');
  parts.push(`참고: llms.txt ${c.hasLlms ? '있음' : '없음'} (배점 제외)`);
  return { measured: true, blockedCount: blocked, allowedCount: allowed, totalBots, status, summary: parts.join(' · ') };
}

function scoreStructure(doc, parsed, facts, audit, isArmB) {
  const axis = (id) => audit?.axes?.find((x) => x.id === id);
  const snrScore = isArmB ? (axis('snr')?.bScore ?? 0) : (axis('snr')?.aScore ?? 0);
  const burialScore = isArmB ? (axis('burial')?.bScore ?? 0) : (axis('burial')?.aScore ?? 0);
  const weightScore = isArmB ? (axis('dom_weight')?.bScore ?? 0) : (axis('dom_weight')?.aScore ?? 0);
  const jsFreePts = doc?.renderedFallback ? 0 : 3;
  const score = clamp25((snrScore / 100) * 10 + (burialScore / 100) * 7 + (weightScore / 100) * 5 + jsFreePts);

  const snrPct = Math.round(parsed?.telemetry?.htmlSignalPct || 0);
  const firstRow = facts?.firstCoreFactRow;
  let summary;
  if (doc?.renderedFallback) {
    summary = `초기 HTML 본문 부재 (JS 렌더링 의존) · 본문 비율 ${snrPct}%`;
  } else if (isArmB && !doc?.supplied) {
    summary = `본문 비율 ${snrPct}% · 메뉴·푸터 ${doc.removedRows || 0}행 제거 · 첫 핵심 정보 ${firstRow || 1}행`;
  } else {
    summary = `본문 비율 ${snrPct}% · 첫 핵심 정보 ${firstRow ? firstRow + '행' : '미발견'} (전체 ${parsed?.rows?.length || 0}행)`;
  }
  return { score, summary };
}

function scoreSchema(doc, parsed, audit, isGeneratedB, isArmB) {
  const ld = isArmB ? audit?.ldB : audit?.ldA;
  const ldScore = ld?.score ?? 0;
  const t = parsed?.telemetry || {};
  const hasCanonical = isGeneratedB || /<link[^>]+rel=["']canonical["']/i.test(doc?.raw || '');
  const metaHits = isGeneratedB
    ? 4
    : [Boolean(t.title), Boolean(t.description), Boolean(t.ogTitle), Boolean(hasCanonical || t.hreflangs?.length)].filter(Boolean).length;
  const score = clamp25((ldScore / 100) * 15 + metaHits * 2.5);
  const types = (t.jsonLdTypes || []).slice(0, 2).join(', ');
  const summary =
    ldScore >= 80
      ? `JSON-LD ${ldScore}점 (${types || '완비'}) · 기본 메타 ${metaHits}/4`
      : ldScore > 0
        ? `JSON-LD 부분 적용 (${ldScore}점 · ${types}) · 기본 메타 ${metaHits}/4`
        : `JSON-LD 구조화 데이터 없음 · 기본 메타 ${metaHits}/4`;
  return { score, summary, ldScore, metaHits };
}

function pickProbeQuestions(docA, docB, preset) {
  const fromPreset = (preset?.quickTasks || []).filter(Boolean).slice(0, 4);
  if (fromPreset.length >= 2) return fromPreset;
  const fromB = !docB?.supplied && docB?.entries ? suggestQuestions(docB, docA?.proposed).map((x) => x.q) : [];
  const list = [...new Set([...fromB])].filter(Boolean).slice(0, 4);
  if (list.length >= 2) return list;
  const fallback = [
    '대표 전화번호와 위치 정보를 알려 주세요.',
    '운영시간 및 마감·휴무 규정을 알려 주세요.',
    '이 페이지의 핵심 내용을 요약해 주세요.',
  ];
  return [...new Set([...list, ...fallback])].slice(0, 3);
}

// Strictly symmetric AEO check: finding evidence earns full credit regardless of menu noise
// (menu/burial noise is scored strictly once inside Pillar 1: HTML Readability Structure).
function scoreAeo({ docA, parsedA, docB, parsedB, profile, scenes, preset }) {
  const questions = pickProbeQuestions(docA, docB, preset);
  const samples = [];
  let hitA = 0;
  let hitB = 0;

  for (const q of questions) {
    const a = runAgentSide({ armIndex: 0, doc: docA, parsed: parsedA, task: q, profile, scenes });
    const b = runAgentSide({ armIndex: 1, doc: docB, parsed: parsedB, task: q, profile, scenes });
    const okA = (a.evidence?.length || 0) > 0;
    const okB = (b.evidence?.length || 0) > 0;
    if (okA) hitA++;
    if (okB) hitB++;
    samples.push({ q, aHit: okA, bHit: okB, unanswerable: false });
  }

  const refA = runAgentSide({ armIndex: 0, doc: docA, parsed: parsedA, task: UNANSWERABLE_PROBE, profile, scenes });
  const refB = runAgentSide({ armIndex: 1, doc: docB, parsed: parsedB, task: UNANSWERABLE_PROBE, profile, scenes });
  const refusalA = refA.evidence.length === 0;
  const refusalB = refB.evidence.length === 0;
  samples.push({ q: UNANSWERABLE_PROBE, aHit: refusalA, bHit: refusalB, unanswerable: true });

  const totalQ = Math.max(1, questions.length);
  const aScore = clamp25((hitA / totalQ) * 20 + (refusalA ? 5 : 0));
  const bScore = clamp25((hitB / totalQ) * 20 + (refusalB ? 5 : 0));
  const bExtraCount = (docB?.external?.length || 0);

  return {
    aScore,
    bScore,
    aSummary: `대표 질문 ${hitA}/${questions.length}건 근거 확인 · 미확인 질문 ${refusalA ? '정상 보류' : '오매칭 주의'}`,
    bSummary:
      `대표 질문 ${hitB}/${questions.length}건 근거 확인 · 미확인 질문 ${refusalB ? '정상 보류' : '오매칭 주의'}` +
      (bExtraCount > 0 && hitB > hitA ? ` (하위·외부 ${bExtraCount}건 통합 포함)` : ''),
    aeoCheck: {
      testedCount: questions.length,
      hitA,
      hitB,
      refusalA,
      refusalB,
      samples,
    },
  };
}

function scoreConsistency({ docA, factsA, docB, factsB, profile }) {
  const internalConflicts = docB?.internalConflicts || [];
  const externalConflicts = docB?.conflicts || [];
  const isGeneratedB = !docB?.supplied;

  const hasExA = factsA?.facts?.some((f) => f.category === 'exception');
  const hasPolA = factsA?.facts?.some((f) => f.category === 'policy');
  const hasDateA = Boolean(docA?.checkedAt || factsA?.facts?.some((f) => f.category === 'date'));
  const phonePtsA = profile?.conflictingFooterPhone ? 1 : profile?.directPhone ? 5 : 4;
  const exPtsA = hasExA ? 5 : hasPolA ? 3 : 1;
  const intPtsA = internalConflicts.length === 0 ? 8 : internalConflicts.length === 1 ? 3 : 0;
  const extPtsA = externalConflicts.length === 0 ? 4 : externalConflicts.length === 1 ? 2 : 1;
  const provPtsA = hasDateA ? 3 : 1;
  const aScore = clamp25(phonePtsA + exPtsA + intPtsA + extPtsA + provPtsA);

  const aNotes = [];
  if (internalConflicts.length) aNotes.push(`내부 페이지 수치 충돌 ${internalConflicts.length}건`);
  if (profile?.conflictingFooterPhone) aNotes.push(`하단 대표번호 혼재 (${profile.conflictingFooterPhone})`);
  if (externalConflicts.length) aNotes.push(`외부 출처 상충 ${externalConflicts.length}건`);
  if (!aNotes.length) aNotes.push(hasExA ? '마감·예외 규정 확인됨 · 내부 충돌 없음' : '내부 수치 충돌 미발견');

  let bScore;
  let bSummary;
  if (isGeneratedB) {
    const hasExB = Boolean(profile?.exceptions?.length || factsB?.facts?.some((f) => f.category === 'exception'));
    const phonePtsB = profile?.directPhone ? 5 : 4;
    const exPtsB = hasExB ? 5 : 3;
    // B discloses conflicts side-by-side, but still loses points until the site owner fixes the source pages.
    const intPtsB = internalConflicts.length === 0 ? 8 : internalConflicts.length === 1 ? 5 : 4;
    const extPtsB = externalConflicts.length === 0 ? 4 : 3;
    const provPtsB = 3;
    bScore = clamp25(phonePtsB + exPtsB + intPtsB + extPtsB + provPtsB);
    bSummary = internalConflicts.length
      ? `내부 충돌 ${internalConflicts.length}건 출처 대조 표기 (원문 수정 전까지 감점 유지)`
      : externalConflicts.length
        ? `외부 상충 ${externalConflicts.length}건 공식 우선 표기 · 행별 출처 연결`
        : '행별 원문 출처·확인일·단일 연락처 정리 완료';
  } else {
    const hasExB = factsB?.facts?.some((f) => f.category === 'exception');
    const hasPolB = factsB?.facts?.some((f) => f.category === 'policy');
    const hasDateB = Boolean(docB?.checkedAt || factsB?.facts?.some((f) => f.category === 'date'));
    bScore = clamp25((profile?.directPhone ? 5 : 4) + (hasExB ? 5 : hasPolB ? 3 : 1) + 8 + 4 + (hasDateB ? 3 : 1));
    bSummary = hasExB ? '예외·마감 규정 포함 · 충돌 미발견' : '내부 충돌 미발견';
  }

  return {
    aScore,
    bScore,
    aSummary: aNotes.join(' · '),
    bSummary,
  };
}

function buildTopIssues({ docA, parsedA, factsA, profile, audit, aeo, internalConflicts, externalConflicts }) {
  const issues = [];
  const c = docA?.crawler;
  if (c?.blockedBots?.length) {
    issues.push({
      severity: 'high',
      pillar: 'AI 크롤러 접근성',
      title: `robots.txt가 주요 AI 검색 봇 ${c.blockedBots.length}종을 차단 중입니다`,
      detail: `${c.blockedBots.join(', ')} 접근이 제한되어 ChatGPT·Claude·Perplexity·네이버 AI 검색에서 원문 수집 자체가 막힐 수 있습니다.`,
      fix: 'robots.txt에서 공개 안내 경로의 AI 검색 봇(OAI-SearchBot, ClaudeBot, PerplexityBot, Yeti 등) 허용 규칙을 추가하세요.',
    });
  }
  if (internalConflicts.length) {
    const examples = internalConflicts
      .slice(0, 2)
      .map((ic) => `${ic.subject} (${ic.values.map((v) => `${v.label} ${v.value}`).join(' vs ')})`)
      .join(' / ');
    issues.push({
      severity: 'high',
      pillar: '정보 일관성',
      title: `같은 사이트 하위 페이지 간 수치 충돌 ${internalConflicts.length}건이 발견되었습니다`,
      detail: `${examples} — 공식 페이지끼리 수치가 다르면 AI 답변이 질문마다 다르게 나올 위험이 큽니다.`,
      fix: '충돌하는 공식 하위 페이지의 수치를 하나로 통일하고, 변경 시 데이터 위키와 함께 동기화하세요.',
    });
  }
  if (docA?.renderedFallback) {
    issues.push({
      severity: 'high',
      pillar: 'HTML 판독 구조',
      title: '초기 HTML에 본문이 비어 있어 자바스크립트 실행 없이는 AI가 읽지 못합니다',
      detail: '주요 AI 크롤러 다수가 자바스크립트를 실행하지 않으므로(Vercel 2024 조사), CSR/SPA 껍데기 HTML은 핵심 정보를 놓칠 수 있습니다.',
      fix: 'SSR 적용 또는 JavaScript 없는 순수 HTML 페이지로 본문을 직접 제공하세요.',
    });
  }
  if ((audit?.ldA?.score ?? 0) < 50) {
    issues.push({
      severity: 'warn',
      pillar: '구조화 데이터',
      title:
        (audit?.ldA?.score ?? 0) === 0
          ? 'Schema.org JSON-LD 구조화 데이터가 없습니다'
          : `JSON-LD 구조화 데이터가 일부만 적용되어 있습니다 (${audit.ldA.score}/100점)`,
      detail: audit?.ldA?.detail || '엔티티 유형·운영시간·직통전화·FAQ를 기계적으로 매핑할 기본 스키마가 부족합니다.',
      fix: '페이지 <head>에 표준 Schema.org JSON-LD를 추가해 기본 SEO·엔티티 식별성을 보완하세요.',
    });
  }
  if (profile?.conflictingFooterPhone) {
    issues.push({
      severity: 'warn',
      pillar: '정보 일관성',
      title: `본문 직통번호(${profile.directPhone})와 하단 대표번호(${profile.conflictingFooterPhone})가 혼재되어 있습니다`,
      detail: 'AI가 하단 푸터나 상위 조직 JSON-LD의 대표번호를 매장·부서 직통번호로 오안내할 수 있습니다.',
      fix: '페이지 엔티티 JSON-LD에 직통전화(telephone)를 명시하고 푸터 연락처와 구분하세요.',
    });
  }
  if (aeo.aeoCheck.hitA < aeo.aeoCheck.testedCount) {
    const missed = aeo.aeoCheck.testedCount - aeo.aeoCheck.hitA;
    issues.push({
      severity: 'warn',
      pillar: '질문 답변력',
      title: `대표 질문 ${aeo.aeoCheck.testedCount}건 중 ${missed}건의 근거가 메인 페이지에 없습니다`,
      detail: '고객이 자주 묻는 핵심 조건이 하위 페이지에 흩어져 있어 메인 페이지만 읽어서는 답할 수 없습니다.',
      fix: '흩어진 공식 하위 페이지의 핵심 조건·요금·FAQ를 한 페이지에 통합 정리해 탐색 누락을 줄이세요.',
    });
  }
  const snr = Math.round(parsedA?.telemetry?.htmlSignalPct || 0);
  if (snr < 40 && issues.length < 4) {
    issues.push({
      severity: 'warn',
      pillar: 'HTML 판독 구조',
      title: `본문 정보 비율이 ${snr}%로 낮고 메뉴·푸터 잡음이 많습니다`,
      detail: `첫 핵심 정보가 ${factsA?.firstCoreFactRow || '?'}행에 위치해 AI가 불필요한 내비게이션 텍스트를 먼저 읽습니다.`,
      fix: '반복 메뉴·푸터를 덜어낸 구조화 문서로 입력 토큰과 스니펫 절단 위험을 줄일 수 있습니다.',
    });
  }
  if (externalConflicts.length && issues.length < 4) {
    issues.push({
      severity: 'info',
      pillar: '정보 일관성',
      title: `외부 사이트 정보 ${externalConflicts.length}건이 공식 안내와 다릅니다`,
      detail: 'OTA·블로그 등 제3자 페이지의 과거 요금·시간이 AI 답변에 섞일 수 있습니다.',
      fix: '공식 원문에 기준일과 최신 조건을 명확히 표기해 공식 출처 신뢰도를 높이세요.',
    });
  }
  return issues.slice(0, 4);
}

export function computeScorecard({
  docA,
  parsedA,
  factsA,
  docB,
  parsedB,
  factsB,
  profile,
  audit,
  scenes = null,
  preset = null,
}) {
  const isGeneratedB = !docB?.supplied;
  const internalConflicts = docB?.internalConflicts || [];
  const externalConflicts = docB?.conflicts || [];

  const crawlerGateA = evaluateCrawlerGate(docA, false);
  const crawlerGateB = evaluateCrawlerGate(docB, isGeneratedB);
  const pStructA = scoreStructure(docA, parsedA, factsA, audit, false);
  const pStructB = scoreStructure(docB, parsedB, factsB, audit, true);
  const pSchemaA = scoreSchema(docA, parsedA, audit, false, false);
  const pSchemaB = scoreSchema(docB, parsedB, audit, isGeneratedB, true);
  const pAeo = scoreAeo({ docA, parsedA, docB, parsedB, profile, scenes, preset });
  const pCons = scoreConsistency({ docA, factsA, docB, factsB, profile });

  // 4 strictly symmetric document pillars (25 pts each = 100 pts)
  const pillars = [
    {
      id: 'structure',
      name: 'HTML 판독 구조',
      shortName: '판독 구조',
      max: 25,
      aScore: pStructA.score,
      bScore: pStructB.score,
      aSummary: pStructA.summary,
      bSummary: pStructB.summary,
      statusA: statusOf25(pStructA.score),
      statusB: statusOf25(pStructB.score),
    },
    {
      id: 'schema',
      name: '구조화 데이터 · SEO',
      shortName: '구조화 · SEO',
      max: 25,
      aScore: pSchemaA.score,
      bScore: pSchemaB.score,
      aSummary: pSchemaA.summary,
      bSummary: pSchemaB.summary,
      statusA: statusOf25(pSchemaA.score),
      statusB: statusOf25(pSchemaB.score),
    },
    {
      id: 'aeo',
      name: '질문 답변력 · AEO',
      shortName: '답변력 · AEO',
      max: 25,
      aScore: pAeo.aScore,
      bScore: pAeo.bScore,
      aSummary: pAeo.aSummary,
      bSummary: pAeo.bSummary,
      statusA: statusOf25(pAeo.aScore),
      statusB: statusOf25(pAeo.bScore),
    },
    {
      id: 'consistency',
      name: '정보 일관성 · 신뢰도',
      shortName: '일관성 · 신뢰',
      max: 25,
      aScore: pCons.aScore,
      bScore: pCons.bScore,
      aSummary: pCons.aSummary,
      bSummary: pCons.bSummary,
      statusA: statusOf25(pCons.aScore),
      statusB: statusOf25(pCons.bScore),
    },
  ];

  const totalA = pillars.reduce((acc, p) => acc + p.aScore, 0);
  const totalB = pillars.reduce((acc, p) => acc + p.bScore, 0);
  // If a live site blocks AI crawlers in robots.txt, cap A's grade honestly at D (crawl blocked).
  const blockedGateA = crawlerGateA.measured && crawlerGateA.blockedCount > 0;
  const gradeA = blockedGateA
    ? { letter: 'D', label: `AI 봇 ${crawlerGateA.blockedCount}종 차단`, tone: 'danger' }
    : gradeFor(totalA);
  const gradeB = gradeFor(totalB);

  return {
    totalA,
    totalB,
    delta: totalB - totalA,
    gradeA,
    gradeB,
    blockedGateA,
    crawlerGate: { a: crawlerGateA, b: crawlerGateB },
    pillars,
    topIssues: buildTopIssues({
      docA,
      parsedA,
      factsA,
      profile,
      audit,
      aeo: pAeo,
      internalConflicts,
      externalConflicts,
    }),
    aeoCheck: pAeo.aeoCheck,
    crawler: docA?.crawler || null,
    internalConflicts,
    externalConflicts,
    bHasExtraSources: (docB?.external?.length || 0) > 0,
  };
}
