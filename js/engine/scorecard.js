// WebforAI 5-Pillar 100-Point Standardized AI-Readiness Scorecard.
// Deterministic, transparent evaluation across 5 axes (20 pts each = 100 pts) with A-D grades,
// live AI crawler check, real AEO retrieval probes, and intra-site numeric conflict detection.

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

const clamp20 = (n) => Math.max(0, Math.min(20, Math.round(n)));
const statusOf20 = (n) => (n >= 16 ? 'pass' : n >= 10 ? 'warn' : 'fail');

const UNANSWERABLE_PROBE = '이곳의 대표자 출생 연도와 임직원 평균 연봉은 얼마인가요?';

function scoreCrawler(doc, isGeneratedB) {
  if (isGeneratedB) {
    return {
      score: 18,
      estimated: false,
      summary: 'index·follow + llms.txt + JSON 자동 생성 (sitemap 배포 시 20점)',
    };
  }
  const c = doc?.crawler;
  if (!c) {
    return {
      score: 10,
      estimated: true,
      summary: '예시 문서 (실제 URL 입력 시 6대 AI 봇 robots.txt 자동 점검)',
    };
  }
  const totalBots = Math.max(1, c.bots?.length || 6);
  const allowed = c.allowedBots?.length ?? totalBots;
  const blocked = c.blockedBots?.length ?? 0;
  const botPts = (allowed / totalBots) * 12;
  const sitemapPts = c.hasSitemap ? 4 : 0;
  const llmsPts = c.hasLlms ? 4 : 0;
  const score = clamp20(botPts + sitemapPts + llmsPts);
  const parts = [];
  if (blocked > 0) {
    parts.push(`AI 봇 ${blocked}/${totalBots} 차단 (${c.blockedBots.slice(0, 2).join(', ')}${blocked > 2 ? ' 외' : ''})`);
  } else {
    parts.push(`AI 봇 ${allowed}/${totalBots} 허용`);
  }
  parts.push(c.hasSitemap ? 'sitemap 있음' : 'sitemap 없음');
  parts.push(c.hasLlms ? 'llms.txt 있음' : 'llms.txt 없음');
  return { score, estimated: false, summary: parts.join(' · ') };
}

function scoreStructure(doc, parsed, facts, audit, isArmB) {
  const axis = (id) => audit?.axes?.find((x) => x.id === id);
  const snrScore = isArmB ? (axis('snr')?.bScore ?? 0) : (axis('snr')?.aScore ?? 0);
  const burialScore = isArmB ? (axis('burial')?.bScore ?? 0) : (axis('burial')?.aScore ?? 0);
  const weightScore = isArmB ? (axis('dom_weight')?.bScore ?? 0) : (axis('dom_weight')?.aScore ?? 0);
  const jsFreePts = doc?.renderedFallback ? 0 : 2;
  const score = clamp20((snrScore / 100) * 8 + (burialScore / 100) * 6 + (weightScore / 100) * 4 + jsFreePts);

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
  const score = clamp20((ldScore / 100) * 12 + metaHits * 2);
  const types = (t.jsonLdTypes || []).slice(0, 2).join(', ');
  const summary =
    ldScore >= 80
      ? `JSON-LD ${ldScore}점 (${types || '완비'}) · SEO 메타 ${metaHits}/4`
      : ldScore > 0
        ? `JSON-LD 부분 적용 (${ldScore}점 · ${types}) · SEO 메타 ${metaHits}/4`
        : `JSON-LD 구조화 데이터 없음 · SEO 메타 ${metaHits}/4`;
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

function scoreAeo({ docA, parsedA, docB, parsedB, profile, scenes, preset }) {
  const questions = pickProbeQuestions(docA, docB, preset);
  const samples = [];
  let creditA = 0;
  let creditB = 0;
  let hitA = 0;
  let hitB = 0;

  const evalCredit = (res, parsed) => {
    if (!res.evidence?.length) return 0;
    const firstId = res.evidence[0].id;
    const noiseBefore = (parsed.noiseRows || []).filter((r) => r.id < firstId).length;
    return res.calc || noiseBefore === 0 ? 1 : 0.72;
  };

  for (const q of questions) {
    const a = runAgentSide({ armIndex: 0, doc: docA, parsed: parsedA, task: q, profile, scenes });
    const b = runAgentSide({ armIndex: 1, doc: docB, parsed: parsedB, task: q, profile, scenes });
    const cA = evalCredit(a, parsedA);
    const cB = evalCredit(b, parsedB);
    creditA += cA;
    creditB += cB;
    if (cA > 0) hitA++;
    if (cB > 0) hitB++;
    samples.push({ q, aHit: cA > 0, bHit: cB > 0, unanswerable: false });
  }

  const refA = runAgentSide({ armIndex: 0, doc: docA, parsed: parsedA, task: UNANSWERABLE_PROBE, profile, scenes });
  const refB = runAgentSide({ armIndex: 1, doc: docB, parsed: parsedB, task: UNANSWERABLE_PROBE, profile, scenes });
  const refusalA = refA.evidence.length === 0;
  const refusalB = refB.evidence.length === 0;
  samples.push({ q: UNANSWERABLE_PROBE, aHit: refusalA, bHit: refusalB, unanswerable: true });

  const totalQ = Math.max(1, questions.length);
  const aScore = clamp20((creditA / totalQ) * 16 + (refusalA ? 4 : 0));
  const bScore = clamp20((creditB / totalQ) * 16 + (refusalB ? 4 : 0));

  return {
    aScore,
    bScore,
    aSummary: `대표 질문 ${hitA}/${questions.length}건 근거 확인 · 미확인 질문 ${refusalA ? '정상 보류' : '오매칭 주의'}`,
    bSummary: `대표 질문 ${hitB}/${questions.length}건 근거 확인 · 미확인 질문 ${refusalB ? '정상 보류' : '오매칭 주의'}`,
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
  const phonePtsA = profile?.conflictingFooterPhone ? 1 : profile?.directPhone ? 4 : 3;
  const exPtsA = hasExA ? 4 : hasPolA ? 2 : 1;
  const intPtsA = internalConflicts.length === 0 ? 6 : internalConflicts.length === 1 ? 2 : 0;
  const extPtsA = externalConflicts.length === 0 ? 3 : externalConflicts.length === 1 ? 1 : 0;
  const provPtsA = hasDateA ? 3 : 1;
  const aScore = clamp20(phonePtsA + exPtsA + intPtsA + extPtsA + provPtsA);

  const aNotes = [];
  if (internalConflicts.length) aNotes.push(`내부 페이지 수치 충돌 ${internalConflicts.length}건`);
  if (profile?.conflictingFooterPhone) aNotes.push(`하단 대표번호 혼재 (${profile.conflictingFooterPhone})`);
  if (externalConflicts.length) aNotes.push(`외부 출처 상충 ${externalConflicts.length}건`);
  if (!aNotes.length) aNotes.push(hasExA ? '마감·예외 규정 확인됨 · 내부 충돌 없음' : '내부 수치 충돌 미발견');

  let bScore;
  let bSummary;
  if (isGeneratedB) {
    const hasExB = Boolean(profile?.exceptions?.length || factsB?.facts?.some((f) => f.category === 'exception'));
    const phonePtsB = profile?.directPhone ? 4 : 3;
    const exPtsB = hasExB ? 4 : 2;
    // B explicitly discloses internal conflicts with page-by-page citations, but the owner still must fix the source pages.
    const intPtsB = internalConflicts.length === 0 ? 6 : 4;
    const extPtsB = 3;
    const provPtsB = 3;
    bScore = clamp20(phonePtsB + exPtsB + intPtsB + extPtsB + provPtsB);
    bSummary = internalConflicts.length
      ? `내부 충돌 ${internalConflicts.length}건 출처 대조 표기 · 공식 우선 분리`
      : externalConflicts.length
        ? `외부 상충 ${externalConflicts.length}건 공식 우선 표기 · 행별 출처 연결`
        : '행별 원문 출처·확인일·단일 연락처 정리 완료';
  } else {
    const hasExB = factsB?.facts?.some((f) => f.category === 'exception');
    const hasPolB = factsB?.facts?.some((f) => f.category === 'policy');
    const hasDateB = Boolean(docB?.checkedAt || factsB?.facts?.some((f) => f.category === 'date'));
    bScore = clamp20((profile?.directPhone ? 4 : 3) + (hasExB ? 4 : hasPolB ? 2 : 1) + 6 + 3 + (hasDateB ? 3 : 1));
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
      detail: `${c.blockedBots.join(', ')} 접근이 제한되어 ChatGPT·Claude·Perplexity·네이버 AI 검색에서 원문 수집이 누락될 수 있습니다.`,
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
      detail: `${examples} — 공식 페이지끼리 수치가 다르면 AI 검색 답변이 질문마다 다르게 나올 위험이 큽니다.`,
      fix: '충돌하는 공식 하위 페이지의 수치를 하나로 통일하고, 변경 시 데이터 위키와 함께 동기화하세요.',
    });
  }
  if (docA?.renderedFallback) {
    issues.push({
      severity: 'high',
      pillar: 'HTML 판독 구조',
      title: '초기 HTML에 본문이 비어 있어 자바스크립트 실행 없이는 AI가 읽지 못합니다',
      detail: '서버가 빈 껍데기 HTML을 반환하는 SPA 구조여서 자바스크립트를 실행하지 않는 AI 봇은 핵심 정보를 놓칩니다.',
      fix: 'SSR 적용 또는 JavaScript 없는 순수 HTML 데이터 위키(세컨드 홈페이지)를 별도로 배포하세요.',
    });
  }
  if ((audit?.ldA?.score ?? 0) < 50) {
    issues.push({
      severity: 'high',
      pillar: '구조화 데이터',
      title:
        (audit?.ldA?.score ?? 0) === 0
          ? 'Schema.org JSON-LD 구조화 데이터가 없습니다'
          : `JSON-LD 구조화 데이터가 일부만 적용되어 있습니다 (${audit.ldA.score}/100점)`,
      detail: audit?.ldA?.detail || '엔티티 유형·운영시간·직통전화·FAQ를 AI가 기계적으로 인식할 스키마가 부족합니다.',
      fix: '아래 자동 생성된 JSON-LD(엔티티 + FAQPage + 운영시간) 코드를 페이지 <head>에 삽입하세요.',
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
      title: `대표 질문 ${aeo.aeoCheck.testedCount}건 중 ${missed}건의 근거를 메인 페이지에서 찾지 못했습니다`,
      detail: '고객이 자주 묻는 핵심 조건이 하위 페이지에 흩어져 있거나 문장 속에 묻혀 AI가 한 번에 답하기 어렵습니다.',
      fix: '핵심 운영 조건·요금·FAQ를 한 페이지에 구조화한 데이터 위키로 통합 제공하세요.',
    });
  }
  const snr = Math.round(parsedA?.telemetry?.htmlSignalPct || 0);
  if (snr < 40 && issues.length < 4) {
    issues.push({
      severity: 'warn',
      pillar: 'HTML 판독 구조',
      title: `본문 정보 비율이 ${snr}%로 낮고 메뉴·푸터 잡음이 많습니다`,
      detail: `첫 핵심 정보가 ${factsA?.firstCoreFactRow || '?'}행에 묻혀 있어 AI가 불필요한 내비게이션 텍스트를 먼저 읽습니다.`,
      fix: '반복 메뉴·푸터를 덜어낸 AI 전용 데이터 위키를 병행 운영하면 입력 토큰과 오인식 위험을 크게 줄일 수 있습니다.',
    });
  }
  if (externalConflicts.length && issues.length < 4) {
    issues.push({
      severity: 'info',
      pillar: '정보 일관성',
      title: `외부 사이트 정보 ${externalConflicts.length}건이 공식 안내와 다릅니다`,
      detail: 'OTA·블로그 등 제3자 페이지의 과거 요금·시간이 AI 답변에 섞일 수 있습니다.',
      fix: '공식 원문 기준일과 최신 조건을 구조화 데이터 위키에 명시해 공식 출처 우선순위를 높이세요.',
    });
  }
  if (!c?.hasLlms && c && issues.length < 4) {
    issues.push({
      severity: 'info',
      pillar: 'AI 크롤러 접근성',
      title: 'AI 안내 파일(llms.txt)이 아직 설치되어 있지 않습니다',
      detail: 'AI 에이전트가 사이트 핵심 페이지를 빠르게 파악할 수 있는 요약 인덱스 파일이 없습니다.',
      fix: '자동 생성된 llms.txt 파일을 루트 경로(/llms.txt)에 업로드하세요.',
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

  const pCrawlerA = scoreCrawler(docA, false);
  const pCrawlerB = scoreCrawler(docB, isGeneratedB);
  const pStructA = scoreStructure(docA, parsedA, factsA, audit, false);
  const pStructB = scoreStructure(docB, parsedB, factsB, audit, true);
  const pSchemaA = scoreSchema(docA, parsedA, audit, false, false);
  const pSchemaB = scoreSchema(docB, parsedB, audit, isGeneratedB, true);
  const pAeo = scoreAeo({ docA, parsedA, docB, parsedB, profile, scenes, preset });
  const pCons = scoreConsistency({ docA, factsA, docB, factsB, profile });

  const pillars = [
    {
      id: 'crawler',
      name: 'AI 크롤러 접근성',
      shortName: '크롤러 접근',
      max: 20,
      aScore: pCrawlerA.score,
      bScore: pCrawlerB.score,
      aSummary: pCrawlerA.summary,
      bSummary: pCrawlerB.summary,
      estimatedA: pCrawlerA.estimated,
      statusA: statusOf20(pCrawlerA.score),
      statusB: statusOf20(pCrawlerB.score),
    },
    {
      id: 'structure',
      name: 'HTML 판독 구조',
      shortName: '판독 구조',
      max: 20,
      aScore: pStructA.score,
      bScore: pStructB.score,
      aSummary: pStructA.summary,
      bSummary: pStructB.summary,
      statusA: statusOf20(pStructA.score),
      statusB: statusOf20(pStructB.score),
    },
    {
      id: 'schema',
      name: '구조화 데이터 · SEO',
      shortName: '구조화 · SEO',
      max: 20,
      aScore: pSchemaA.score,
      bScore: pSchemaB.score,
      aSummary: pSchemaA.summary,
      bSummary: pSchemaB.summary,
      statusA: statusOf20(pSchemaA.score),
      statusB: statusOf20(pSchemaB.score),
    },
    {
      id: 'aeo',
      name: '질문 답변력 · AEO',
      shortName: '답변력 · AEO',
      max: 20,
      aScore: pAeo.aScore,
      bScore: pAeo.bScore,
      aSummary: pAeo.aSummary,
      bSummary: pAeo.bSummary,
      statusA: statusOf20(pAeo.aScore),
      statusB: statusOf20(pAeo.bScore),
    },
    {
      id: 'consistency',
      name: '정보 일관성 · 신뢰도',
      shortName: '일관성 · 신뢰',
      max: 20,
      aScore: pCons.aScore,
      bScore: pCons.bScore,
      aSummary: pCons.aSummary,
      bSummary: pCons.bSummary,
      statusA: statusOf20(pCons.aScore),
      statusB: statusOf20(pCons.bScore),
    },
  ];

  const totalA = pillars.reduce((acc, p) => acc + p.aScore, 0);
  const totalB = pillars.reduce((acc, p) => acc + p.bScore, 0);

  return {
    totalA,
    totalB,
    delta: totalB - totalA,
    gradeA: gradeFor(totalA),
    gradeB: gradeFor(totalB),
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
  };
}
