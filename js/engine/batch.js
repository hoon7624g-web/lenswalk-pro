// Phase 3: Franchise Multi-Branch Bulk Diagnostic Engine.
// Compares 2~10 branch URLs (or built-in sample branches) across 100pt form scores,
// AI search bot access, 5-Gate bottlenecks, 100 customer questions, and numeric conflicts.

import { normalizePublicUrl } from './fetcher.js?v=lens6';
import { parseDocument } from './parser.js?v=lens6';
import { optimizeForWebforAI } from './optimizer.js?v=lens6';
import { auditReadability, extractMachineFacts } from './auditor.js?v=lens6';
import { computeScorecard } from './scorecard.js?v=lens6';
import { askHundred } from './hundred.js?v=lens6';
import { buildNotConfirmedList, evaluateFiveGates } from './whitepaper.js?v=lens6';
import { hostOf } from './external.js?v=lens6';

export function parseBranchUrls(rawText, max = 10) {
  const tokens = String(rawText || '')
    .split(/[\n,]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const out = [];
  const seen = new Set();
  for (const t of tokens) {
    const normalized = normalizePublicUrl(t);
    if (seen.has(normalized)) continue;
    seen.add(normalized);
    out.push(normalized);
    if (out.length >= max) break;
  }
  return out;
}

export function analyzeBranchDocument(docA, { label = '', preset = null } = {}) {
  const parsedA = parseDocument(docA);
  const factsA = extractMachineFacts(parsedA);
  const { docB, parsedB, profile } = optimizeForWebforAI(docA, parsedA);
  const factsB = extractMachineFacts(parsedB);
  const audit = auditReadability({ docA, parsedA, factsA, docB, parsedB, factsB, profile });
  const hundred = askHundred({ parsedA, parsedB, docB, profile });
  docB.notConfirmed = buildNotConfirmedList(hundred);
  const scorecard = computeScorecard({
    docA,
    parsedA,
    factsA,
    docB,
    parsedB,
    factsB,
    profile,
    audit,
    preset,
  });
  const gates = evaluateFiveGates({ docA, parsedA, factsA, docB, parsedB, scorecard, hundred, profile });
  const bottleneck = gates.find((g) => g.status === 'fail') || gates.find((g) => g.status === 'warn') || null;
  const gateA = scorecard.crawlerGate?.a;
  const botStatus = !gateA?.measured
    ? '미측정(예시)'
    : gateA.status === 'fail'
      ? `차단 (${gateA.blockedCount}종)`
      : '허용';

  return {
    ok: true,
    name: label || profile.name || hostOf(docA.url),
    url: docA.url,
    host: hostOf(docA.url),
    kindName: hundred.kindName,
    totalA: scorecard.totalA,
    totalB: scorecard.totalB,
    gradeA: scorecard.gradeA.letter,
    gradeB: scorecard.gradeB.letter,
    botBlockedCount: gateA?.measured ? gateA.blockedCount : 0,
    botStatus,
    hundredA: hundred.a,
    hundredB: hundred.b,
    hundredTotal: hundred.total,
    internalConflicts: (docB.internalConflicts || []).length,
    externalConflicts: (docB.conflicts || []).length,
    notConfirmedCount: (docB.notConfirmed || []).length,
    bottleneck: bottleneck ? `${bottleneck.step}. ${bottleneck.name} (${bottleneck.value})` : '전 구간 양호',
    actGate: gates.find((g) => g.id === 'act')?.value || '',
    gates,
    docA,
    presetId: preset?.id || null,
  };
}

export function summarizeBranches(branches) {
  const okList = branches.filter((b) => b.ok);
  const n = okList.length;
  const avg = (fn) => (n ? Math.round(okList.reduce((acc, b) => acc + fn(b), 0) / n) : 0);
  const botBlockedBranches = okList.filter((b) => b.botBlockedCount > 0);
  const conflictBranches = okList.filter((b) => b.internalConflicts > 0);
  const missingActBranches = okList.filter((b) => b.gates?.find((g) => g.id === 'act')?.status === 'fail');
  const lowReadBranches = okList.filter((b) => b.gates?.find((g) => g.id === 'read')?.status === 'fail');

  const governanceFindings = [];
  if (botBlockedBranches.length) {
    governanceFindings.push(
      `AI 검색 봇 차단 지점 ${botBlockedBranches.length}/${n}곳 (${botBlockedBranches.map((b) => b.name).join(', ')}) — robots.txt 통합 정비가 최우선입니다.`,
    );
  }
  if (conflictBranches.length) {
    governanceFindings.push(
      `페이지 간 수치 충돌 감지 ${conflictBranches.length}/${n}곳 (${conflictBranches.map((b) => b.name).join(', ')}) — 지점별 공식 원문 값 통일이 필요합니다.`,
    );
  }
  if (lowReadBranches.length) {
    governanceFindings.push(
      `JS 실행 전 본문 부재 지점 ${lowReadBranches.length}/${n}곳 — 초기 HTML 본문(SSR 또는 순수 HTML) 전환이 필요합니다.`,
    );
  }
  if (missingActBranches.length) {
    governanceFindings.push(
      `예약·요금·취소 정보 미비 지점 ${missingActBranches.length}/${n}곳 — AI 비서 '일하기' 고비 대비를 위해 예약 경로와 취소 규정을 보강하세요.`,
    );
  }
  if (!governanceFindings.length && n > 0) {
    governanceFindings.push(
      `점검한 ${n}개 지점에서 치명적 봇 차단이나 JS 빈 껍데기는 발견되지 않았습니다. 미확인 질문 항목을 본문 또는 「공식 자료에 없음」으로 정비하면 일관성이 높아집니다.`,
    );
  }

  return {
    total: branches.length,
    succeeded: n,
    failed: branches.length - n,
    avgScoreA: avg((b) => b.totalA),
    avgScoreB: avg((b) => b.totalB),
    avgHundredA: avg((b) => b.hundredA),
    avgHundredB: avg((b) => b.hundredB),
    botBlockedCount: botBlockedBranches.length,
    conflictBranches: conflictBranches.length,
    missingActCount: missingActBranches.length,
    governanceFindings,
  };
}

// Runs multi-branch diagnostics with controlled concurrency (default 2) and progress updates.
export async function runMultiBranchAudit(items, { collectDoc, signal, onProgress, concurrency = 2 } = {}) {
  const results = new Array(items.length);
  let cursor = 0;
  let done = 0;

  async function worker() {
    while (cursor < items.length) {
      if (signal?.aborted) return;
      const idx = cursor++;
      const entry = items[idx];
      const targetUrl = typeof entry === 'string' ? entry : entry.url;
      onProgress?.(`다지점 점검 중 (${done + 1}/${items.length}) · ${hostOf(targetUrl)}`);
      try {
        const docA = typeof entry === 'object' && entry.docA ? entry.docA : await collectDoc(targetUrl, signal);
        signal?.throwIfAborted?.();
        results[idx] = analyzeBranchDocument(docA, {
          label: typeof entry === 'object' ? entry.label || '' : '',
          preset: typeof entry === 'object' ? entry.preset || null : null,
        });
      } catch (err) {
        if (signal?.aborted) return;
        results[idx] = {
          ok: false,
          name: (typeof entry === 'object' && entry.label) || hostOf(targetUrl),
          url: targetUrl,
          host: hostOf(targetUrl),
          error: err?.message || '수집에 실패했습니다.',
        };
      }
      done++;
      onProgress?.(`다지점 점검 진행 (${done}/${items.length})`);
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, Math.max(1, items.length)) }, () => worker());
  await Promise.all(workers);
  signal?.throwIfAborted?.();
  return {
    schema: 'webforai-multibranch/v1',
    generatedAt: new Date().toISOString(),
    branches: results,
    summary: summarizeBranches(results),
  };
}

const csvCell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;

export function formatMultiBranchCsv(report) {
  const headers = [
    '지점명',
    'URL',
    '업종',
    '기존 점수',
    '기존 등급',
    '위키 점수',
    'AI 검색 봇',
    '100문항 기존',
    '100문항 위키',
    '내부 충돌',
    '외부 상충',
    '미확인 목록',
    '주요 막힌 고비',
    '예약 준비',
    '오류',
  ];
  const rows = (report?.branches || []).map((b) =>
    [
      b.name,
      b.url,
      b.kindName || '',
      b.ok ? b.totalA : '',
      b.ok ? b.gradeA : '',
      b.ok ? b.totalB : '',
      b.ok ? b.botStatus : '',
      b.ok ? b.hundredA : '',
      b.ok ? b.hundredB : '',
      b.ok ? b.internalConflicts : '',
      b.ok ? b.externalConflicts : '',
      b.ok ? b.notConfirmedCount : '',
      b.ok ? b.bottleneck : '',
      b.ok ? b.actGate : '',
      b.error || '',
    ]
      .map(csvCell)
      .join(','),
  );
  return '\ufeff' + [headers.map(csvCell).join(','), ...rows].join('\r\n');
}
