// Document form and structure check: 4 pillars, 25 points each, measured by one set of functions.
// A is the page as published. A generated B is the HTML file the visitor saves, read back by the
// same parser. It says how a page is built, not whether an AI answers correctly or cites it.
// The server's robots.txt and sitemap.xml are reported beside the score, never inside it.

import { runAgentSide } from './agent.js?v=lens6';
import { suggestQuestions } from './questions.js?v=lens6';
import { buildPage } from './page.js?v=lens6';
import { parseDocument } from './parser.js?v=lens6';
import { withoutFax } from './passages.js?v=lens6';
import { auditReadability, extractMachineFacts } from './auditor.js?v=lens6';
import { botsByRole } from './crawler.js?v=lens6';
import { MODELS, countModelTokens } from './tokenizer.js?v=lens6';

export const GRADES = [
  { min: 85, letter: 'A', label: '형식·구조 양호', tone: 'ok' },
  { min: 70, letter: 'B', label: '일부 보완 권장', tone: 'good' },
  { min: 50, letter: 'C', label: '개선 필요', tone: 'warn' },
  { min: 0, letter: 'D', label: '형식·구조 미흡', tone: 'danger' },
];

export function gradeFor(score) {
  const n = Math.max(0, Math.min(100, Math.round(Number(score) || 0)));
  return GRADES.find((g) => n >= g.min) || GRADES[GRADES.length - 1];
}

const clamp25 = (n) => Math.max(0, Math.min(25, Math.round(n)));
const statusOf25 = (n) => (n >= 20 ? 'pass' : n >= 13 ? 'warn' : 'fail');

const UNANSWERABLE_PROBE = '이곳의 대표자 출생 연도와 임직원 평균 연봉은 얼마인가요?';

// The page a visitor gets from "HTML 저장", measured the way document A is.
function readPublishedPage(docB, { docA, parsedA, factsA }) {
  const raw = buildPage(docB);
  const doc = {
    url: docB.url,
    raw,
    format: 'HTML',
    size: new TextEncoder().encode(raw).length,
    checkedAt: docB.checkedAt || '',
  };
  const parsed = parseDocument(doc);
  const facts = extractMachineFacts(parsed);
  const audit = auditReadability({ docA, parsedA, factsA, docB: doc, parsedB: parsed, factsB: facts });
  return { doc, parsed, facts, audit };
}

// Live server crawler audit (kept separate from the document score).
function evaluateCrawlerGate(doc, isGeneratedB) {
  if (isGeneratedB) {
    return {
      measured: false,
      blockedCount: 0,
      trainingBlocked: [],
      status: 'draft',
      summary: '미게시 초안 (실제 도메인 배포 시 robots.txt 허용 · sitemap.xml 등록 필요)',
    };
  }
  const c = doc?.crawler;
  if (!c) {
    return {
      measured: false,
      blockedCount: 0,
      trainingBlocked: [],
      status: 'unmeasured',
      summary: '예시 문서 (실시간 URL 입력 시 AI 검색 봇 robots.txt · sitemap.xml 자동 점검)',
    };
  }
  const { search, blockedSearch, blockedTraining } = botsByRole(c);
  const blocked = blockedSearch.length;
  const status = blocked > 0 ? 'fail' : c.hasSitemap ? 'pass' : 'warn';
  const parts = [
    blocked > 0
      ? `AI 검색 봇 ${blocked}/${search.length} 차단 (${blockedSearch.slice(0, 2).map((b) => b.name).join(', ')}${blocked > 2 ? ' 외' : ''})`
      : `AI 검색 봇 ${search.length}/${search.length} 허용`,
    c.hasSitemap ? 'sitemap 있음' : 'sitemap 없음',
  ];
  if (blockedTraining.length)
    parts.push(`학습용 봇 ${blockedTraining.map((b) => b.name).join(', ')} 차단 (검색 노출과 별개 · 감점 없음)`);
  parts.push(`참고: llms.txt ${c.hasLlms ? '있음' : '없음'} (배점 제외)`);
  return {
    measured: true,
    blockedCount: blocked,
    allowedCount: search.length - blocked,
    totalBots: search.length,
    trainingBlocked: blockedTraining.map((b) => b.name),
    status,
    summary: parts.join(' · '),
  };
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
  } else {
    summary = `본문 비율 ${snrPct}% · 첫 핵심 정보 ${firstRow ? firstRow + '행' : '미발견'} (전체 ${parsed?.rows?.length || 0}행)`;
  }
  return { score, summary };
}

function scoreSchema(doc, parsed, audit, isArmB) {
  const ld = isArmB ? audit?.ldB : audit?.ldA;
  const ldScore = ld?.score ?? 0;
  const t = parsed?.telemetry || {};
  const hasCanonical = /<link[^>]+rel=["']canonical["']/i.test(doc?.raw || '');
  const metaHits = [t.title, t.description, t.ogTitle, hasCanonical || t.hreflangs?.length].filter(Boolean).length;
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

// Counts questions for which the rules return at least one evidence row. Whether that row holds
// the right answer is not checked here, and the summary says so.
function scoreAeo({ docA, parsedA, docB, pageB, profile, scenes, preset }) {
  const questions = pickProbeQuestions(docA, docB, preset);
  const samples = [];
  let hitA = 0;
  let hitB = 0;

  for (const q of questions) {
    const a = runAgentSide({ armIndex: 0, doc: docA, parsed: parsedA, task: q, profile, scenes });
    const b = runAgentSide({ armIndex: 1, doc: pageB.doc, parsed: pageB.parsed, task: q, profile, scenes });
    const okA = (a.evidence?.length || 0) > 0;
    const okB = (b.evidence?.length || 0) > 0;
    if (okA) hitA++;
    if (okB) hitB++;
    samples.push({ q, aHit: okA, bHit: okB, unanswerable: false });
  }

  const refA = runAgentSide({ armIndex: 0, doc: docA, parsed: parsedA, task: UNANSWERABLE_PROBE, profile, scenes });
  const refB = runAgentSide({ armIndex: 1, doc: pageB.doc, parsed: pageB.parsed, task: UNANSWERABLE_PROBE, profile, scenes });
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
    aSummary: `대표 질문 ${hitA}/${questions.length}건에서 근거 행 반환 · 없는 정보 질문은 ${refusalA ? '정상 보류' : '근거 행을 잘못 반환'}`,
    bSummary:
      `대표 질문 ${hitB}/${questions.length}건에서 근거 행 반환 · 없는 정보 질문은 ${refusalB ? '정상 보류' : '근거 행을 잘못 반환'}` +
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

const digits = (s) => String(s || '').replace(/\D/g, '');

// One rule for both sides. A conflict between official pages stays until the owner fixes the
// source, so showing both values side by side earns nothing.
function scoreConsistency({ doc, parsed, facts, profile, internalConflicts, externalConflicts }) {
  const direct = digits(profile?.directPhone);
  const phones = (facts?.facts || []).filter((f) => f.category === 'phone');
  const footerPhone = direct
    ? parsed.rows
        .filter((r) => r.footer)
        .flatMap((r) => withoutFax(r.text).match(/(?:\+82[-.\s]?\d{1,2}|0\d{1,2})[-.\s]\d{3,4}[-.\s]\d{4}/g) || [])
        .find((p) => digits(p) !== direct) || null
    : null;
  const has = (category) => Boolean(facts?.facts?.some((f) => f.category === category));
  const hasException = has('exception');
  const phonePts = footerPhone ? 1 : direct && phones.some((f) => digits(f.value) === direct) ? 5 : 4;
  const exceptionPts = hasException ? 5 : has('policy') ? 3 : 1;
  const internalPts = internalConflicts.length === 0 ? 8 : internalConflicts.length === 1 ? 3 : 0;
  const externalPts = externalConflicts.length === 0 ? 4 : externalConflicts.length === 1 ? 2 : 1;
  const datePts = doc?.checkedAt || has('date') ? 3 : 1;

  const notes = [];
  if (internalConflicts.length) notes.push(`내부 페이지 수치 충돌 ${internalConflicts.length}건 (원문 수정 전까지 감점)`);
  if (footerPhone) notes.push(`하단 대표번호 혼재 (${footerPhone})`);
  if (externalConflicts.length) notes.push(`외부 출처 상충 ${externalConflicts.length}건`);
  if (!notes.length) notes.push(hasException ? '마감·예외 규정 있음 · 충돌 미발견' : '충돌 미발견');
  return {
    score: clamp25(phonePts + exceptionPts + internalPts + externalPts + datePts),
    summary: notes.join(' · '),
  };
}

function buildTopIssues({ docA, parsedA, factsA, profile, audit, aeo, internalConflicts, externalConflicts }) {
  const issues = [];
  const { blockedSearch } = botsByRole(docA?.crawler);
  if (blockedSearch.length) {
    const names = blockedSearch.map((b) => b.name).join(', ');
    issues.push({
      severity: 'high',
      pillar: 'AI 크롤러 접근성',
      title: `robots.txt가 AI 검색 봇 ${blockedSearch.length}종을 차단 중입니다`,
      detail: `${names} 접근이 제한되어 ${blockedSearch.map((b) => b.label).join(', ')}에서 이 페이지를 읽지 못할 수 있습니다.`,
      fix: `robots.txt에서 공개 안내 경로에 ${names} 허용 규칙을 추가하세요.`,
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
      pillar: '질문별 근거 반환',
      title: `대표 질문 ${aeo.aeoCheck.testedCount}건 중 ${missed}건에서 메인 페이지의 근거 행이 반환되지 않았습니다`,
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
  const pageB = isGeneratedB
    ? readPublishedPage(docB, { docA, parsedA, factsA })
    : { doc: docB, parsed: parsedB, facts: factsB, audit };

  const crawlerGateA = evaluateCrawlerGate(docA, false);
  const crawlerGateB = evaluateCrawlerGate(docB, isGeneratedB);
  const pStructA = scoreStructure(docA, parsedA, factsA, audit, false);
  const pStructB = scoreStructure(pageB.doc, pageB.parsed, pageB.facts, pageB.audit, true);
  const pSchemaA = scoreSchema(docA, parsedA, audit, false);
  const pSchemaB = scoreSchema(pageB.doc, pageB.parsed, pageB.audit, true);
  const pAeo = scoreAeo({ docA, parsedA, docB, pageB, profile, scenes, preset });
  const shared = { profile, internalConflicts, externalConflicts };
  const pConsA = scoreConsistency({ doc: docA, parsed: parsedA, facts: factsA, ...shared });
  const pConsB = scoreConsistency({ doc: pageB.doc, parsed: pageB.parsed, facts: pageB.facts, ...shared });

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
      name: '질문별 근거 반환 · AEO',
      shortName: '근거 반환 · AEO',
      basis: '근거 행이 반환됐는지만 셉니다. 답이 맞는지는 채점하지 않습니다.',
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
      aScore: pConsA.score,
      bScore: pConsB.score,
      aSummary: pConsA.summary,
      bSummary: pConsB.summary,
      statusA: statusOf25(pConsA.score),
      statusB: statusOf25(pConsB.score),
    },
  ];

  const totalA = pillars.reduce((acc, p) => acc + p.aScore, 0);
  const totalB = pillars.reduce((acc, p) => acc + p.bScore, 0);
  // A page that AI search bots may not read is graded D whatever its form. Training bots do not count.
  const blockedGateA = crawlerGateA.measured && crawlerGateA.blockedCount > 0;
  const gradeA = blockedGateA
    ? { letter: 'D', label: `AI 검색 봇 ${crawlerGateA.blockedCount}종 차단`, tone: 'danger' }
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
    // What B was measured on: the saved HTML, or the document supplied for comparison.
    measuredB: {
      format: pageB.doc.format,
      size: pageB.doc.size,
      tokens: countModelTokens(pageB.doc.raw, MODELS[0]),
      signalPct: Math.round(pageB.parsed.telemetry.htmlSignalPct || 0),
      rows: pageB.parsed.rows.length,
    },
    bHasExtraSources: (docB?.external?.length || 0) > 0,
  };
}
