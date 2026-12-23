import { optimizeForWebforAI } from './optimizer.js?v=lens6';
import { byteLength, parseDocument } from './parser.js?v=lens6';
import { runAgentSide } from './agent.js?v=lens6';
import { sampleTask } from './models.js?v=lens6';
import { to24h } from './clock.js?v=lens6';

function median(values) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const val = sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  return Math.round(val * 100) / 100;
}

export const revision = '2026.12.23-3';
export const defaults = { limit: 20, trim: true, labels: true, prioritize: true, extra: '', supplied: false };
const sets = {
  hongyuan: [
    [sampleTask, '20:30|21:00'],
    ['점심에 몇 시까지 입장해야 하나요?', '13:30'],
    ['저녁 입장 마감은 몇 시인가요?', '20:30'],
    ['점심 주문 마감 시각은 언제인가요?', '14:00'],
    ['매장에 직통으로 전화하려면 몇 번인가요?', '02-727-7620'],
    ['홍연 위치가 몇 층인가요?', '36층'],
    ['전체 좌석은 몇 석인가요?', '121석'],
    ['슬리퍼나 샌들로 입장해도 되나요?', '슬리퍼|샌들'],
    ['다음 달 예약 오픈 시각이 언제로 변경됐나요?', '오후 3시'],
    ['저녁 영업 시작과 종료 시각은 언제인가요?', '17:30|21:30'],
  ],
  travel: [
    ['출발 5일 전에 취소하면 위약금이 얼마인가요?', '40%'],
    ['출발 2일 전 취소료와 항공권 취소료는 얼마인가요?', '60%|항공 취소료'],
    ['출발 25일 전 취소하면 위약금이 얼마인가요?', '10%'],
    ['출발 15일 전에는 취소 위약금이 얼마인가요?', '20%'],
    ['출발 35일 전에는 계약금 전액 환불이 되나요?', '전액 환불'],
    ['여권 유효기간이 얼마나 남아야 하나요?', '6개월'],
    ['싱글차지 추가 요금은 얼마인가요?', '380,000원'],
    ['현지 지불 가이드 경비는 얼마인가요?', '4,000엔'],
    ['최소 출발 확정 인원은 몇 명인가요?', '8명'],
    ['상담문의 전화번호를 알려 주세요.', '02-1577-1233'],
  ],
  dental: [
    ['목요일 저녁 8시 15분에 도착하면 접수할 수 있나요?', '20:00'],
    ['토요일 접수 마감은 몇 시인가요?', '13:00'],
    ['월요일 접수 마감은 언제인가요?', '18:00'],
    ['일요일과 공휴일은 휴진인가요?', '일요일|휴진'],
    ['목요일 야간진료는 몇 시까지인가요?', '21:00'],
    ['대표전화 번호를 알려 주세요.', '053-744-2804'],
    ['병원 위치는 어느 지하철역 근처인가요?', '범어역'],
    ['주차는 무료인가요?', '주차|무료'],
    ['외국어 지원 언어가 무엇인가요?', '영어|중국어|러시아어'],
    ['토요일 진료시간이 어떻게 되나요?', '10:00|14:00'],
  ],
  gunsan: [
    ['12월 오후 4시 45분에 도착하면 입장할 수 있나요?', '16:30'],
    ['하절기 입장 마감 시각은 언제인가요?', '17:30'],
    ['동절기 관람시간은 언제까지인가요?', '17:00'],
    ['통합입장권 성인 요금은 얼마인가요?', '3,000원'],
    ['단독입장권 성인 요금은 얼마인가요?', '2,000원'],
    ['군산시민 할인 조건은 무엇인가요?', '신분증|1,000원'],
    ['정기 휴관일은 언제인가요?', '월요일|1월 1일'],
    ['박물관 문의 전화번호를 알려 주세요.', '063-454-7870'],
    ['박물관 주차요금은 얼마인가요?', '주차장|무료'],
    ['근대역사박물관 주소가 어디인가요?', '해망로 240'],
  ],
  palace: [
    ['인천공항에 밤 11시에 내리면 호텔까지 공항버스가 있나요?', '22:55'],
    ['퀸 침대 2개인 방에 어른 셋이 잘 수 있나요?', '성인 3인'],
    ['역삼역에서 호텔까지 도보로 몇 분인가요?', '10분|5분'],
    ['홍연에 저녁 8시 45분에 도착하면 입장할 수 있나요?', '20:30'],
    ['이타닉 가든은 몇 살부터 들어갈 수 있나요?', '8세 미만'],
    ['사우나는 몇 살부터 이용할 수 있나요?', '만 16세 미만'],
    ['콘스탄스 조식 입장 마감은 몇 시인가요?', '09:30'],
    ['콘스탄스 12월 25일 저녁 성인 요금은 얼마인가요?', '235,000원'],
    ['호텔 주소가 어디인가요?', '테헤란로 231'],
    ['호텔 대표 전화번호를 알려 주세요.', '02-727-7200'],
  ],
};
const roles = [
  ['첫 방문객', ''],
  ['가족 여행객', '부모님과 함께 갈 예정입니다. '],
  ['외국인 방문객', '한국어가 서툽니다. 쉽게 설명해 주세요. '],
  ['단체 담당자', '단체 일정을 짜는 중입니다. '],
  ['당일 방문객', '오늘 바로 이용하려고 합니다. '],
  ['예약 고객', '이미 예약했습니다. '],
  ['일정 변경 고객', '일정이 바뀌어 확인합니다. '],
  ['시간이 촉박한 고객', '이동 중이라 결론부터 알고 싶어요. '],
  ['대리 문의자', '지인 대신 문의합니다. '],
  ['재방문객', '지난번과 같은지 확인하려고 합니다. '],
];
// "오후 2:00" and "14:00" count as the same time in either document.
const norm = (t) => to24h(t).toLowerCase().replace(/\s+/g, '');
function automatic(parsed) {
  const facts = [
    [/[\d]{2,4}-\d{3,4}-\d{4}/, '공식 문의 전화번호를 알려 주세요.'],
    [/[\d,.]+원/, '가격이나 요금이 얼마인가요?'],
    [/\d{1,2}:\d{2}/, '안내된 운영 시간은 어떻게 되나요?'],
    [/휴무|휴진|휴관/, '쉬는 날이나 휴무 정책이 있나요?'],
    [/주차/, '주차 안내는 어디에 있나요?'],
    [/위약금|취소|환불/, '취소나 환불 규정이 있나요?'],
    [/예약/, '예약하는 방법을 알려 주세요.'],
    [/주소|위치/, '위치는 어떻게 되나요?'],
    [/로그인/, '로그인 안내가 있나요?'],
    [/고객센터|문의/, '고객센터나 문의 안내가 있나요?'],
  ];
  const result = [];
  const rows = parsed.coreRows.length ? parsed.coreRows : parsed.rows;
  for (const [pattern, q] of facts) {
    const row = rows.find((r) => pattern.test(r.text));
    if (row) result.push([q, [row.text.match(pattern)[0]]]);
  }
  const topics = new Set();
  for (const r of [...rows.filter((r) => r.kind === '제목'), ...rows]) {
    if (result.length >= 10) break;
    const words = r.text.match(/[가-힣a-zA-Z0-9]{2,24}/g);
    if (!words) continue;
    const topic = words.slice(0, 3).join(' ');
    if (topics.has(topic)) continue;
    topics.add(topic);
    result.push(['‘' + topic + '’에 대해 어떤 안내가 있나요?', words.slice(0, 3)]);
  }
  return result.length ? result : [['이 페이지의 핵심 내용은 무엇인가요?', [rows[0].text.slice(0, 20)]]];
}
export const unanswerableSets = {
  hongyuan: [
    '홍연 발렛파킹 요금은 얼마인가요?',
    '홍연에 반려견을 데려갈 수 있나요?',
    '홍연 셰프 나이가 몇 살인가요?',
    '홍연 와인 콜키지 비용은 얼마인가요?',
  ],
  travel: [
    '규슈 여행에 항공 마일리지가 적립되나요?',
    '료칸 노천탕 물 온도는 몇 도인가요?',
    '위탁 수하물 무게 제한은 몇 kg인가요?',
    '비행기 기내식은 무엇이 나오나요?',
  ],
  dental: [
    '원장님 나이는 몇 살인가요?',
    '진료실은 몇 개인가요?',
    '치과에 어린이 놀이방이 있나요?',
    '발렛파킹 서비스가 있나요?',
  ],
  gunsan: [
    '박물관 안에 카페가 있나요?',
    '유모차를 무료로 대여할 수 있나요?',
    '박물관 건물 높이는 몇 층인가요?',
    '반려견과 함께 입장할 수 있나요?',
  ],
  palace: [
    '수영장 물 온도는 몇 도인가요?',
    '호텔 직원은 총 몇 명인가요?',
    '객실 TV 크기는 몇 인치인가요?',
    '이타닉 가든에서 혼자 식사할 수 있나요?',
  ],
};
const LIVE_UNANSWERABLE = [
  ['담당자 생년월일은 언제인가요?', /생년월일|생일|출생/],
  ['건물 내부 엘리베이터는 몇 대인가요?', /엘리베이터|승강기/],
  ['와이파이 비밀번호는 무엇인가요?', /비밀번호|패스워드|password/i],
  ['실내 수영장 물 온도는 몇 도인가요?', /수영장|온도|℃/],
  ['반려견 전용 놀이터가 있나요?', /놀이터|애견/],
  ['옥상 헬기장을 이용할 수 있나요?', /헬기장|옥상/],
];
function automaticUnanswerable(parsed) {
  const body = parsed?.fullText || '';
  return LIVE_UNANSWERABLE.filter(([, re]) => !re.test(body))
    .slice(0, 4)
    .map(([question]) => ({ role: '답 없는 질문', topic: -1, question, expected: [], unanswerable: true }));
}
export function makeCases(source) {
  const fixtures = sets[source.preset];
  const topics = fixtures ? fixtures.map(([q, a]) => [q, a.split('|')]) : automatic(source.parsed);
  const answerable = roles.flatMap(([role, prefix]) =>
    topics.map(([task, expected], i) => ({ role, topic: i, question: prefix + task, expected })),
  );
  const missing = unanswerableSets[source.preset]
    ? unanswerableSets[source.preset].map((question) => ({
        role: '답 없는 질문',
        topic: -1,
        question,
        expected: [],
        unanswerable: true,
      }))
    : automaticUnanswerable(source.parsed);
  return [...answerable, ...missing];
}
export function sourceOf(state) {
  return {
    doc: state.docA,
    parsed: state.parsedA,
    preset: state.isLive ? null : state.presetId,
    other: state.docB.supplied ? state.docB : null,
    question: state.agentA.task,
  };
}
export function transform(src, settings) {
  const built = optimizeForWebforAI(src.doc, src.parsed, settings);
  const base = settings.supplied && src.other ? src.other : built.docB;
  const extra = settings.extra.trim();
  const text = extra
    ? extra + '\n\n' + (base === built.docB ? base.raw : parseDocument(base).fullText)
    : base.raw;
  const doc = extra ? { url: base.url, format: 'Markdown', raw: text } : base;
  const parsed = doc === built.docB ? built.parsedB : parseDocument(doc);
  const slice = (rows) => (settings.limit ? rows.slice(0, settings.limit) : rows);
  return {
    a: slice(src.parsed.rows),
    b: slice(parsed.rows),
    doc,
    profile: built.profile,
    total: [src.parsed.rows.length, parsed.rows.length],
  };
}
export function experiment(source, settings, cases) {
  const sides = transform(source, settings);
  const results = cases.map((item) => ({ ...item }));
  const timings = { a: [], b: [] };
  for (const key of ['a', 'b']) {
    const rows = sides[key],
      doc = key === 'a' ? source.doc : sides.doc;
    const parsed = {
      rows,
      noiseRows: rows.filter((r) => r.nav || r.footer),
      telemetry: { noiseRowCount: rows.filter((r) => r.nav || r.footer).length },
    };
    for (const item of results) {
      const r = runAgentSide({
        armIndex: key === 'a' ? 0 : 1,
        doc,
        parsed,
        profile: sides.profile,
        task: item.question,
      });
      timings[key].push(r.searchMs);
      const evidence = r.evidence.map((r) => ({ id: r.id, text: r.text }));
      if (item.unanswerable) {
        const refused = evidence.length === 0;
        item[key] = {
          evidence,
          answer: r.answer,
          found: [],
          top1: false,
          status: refused ? 'refuse' : 'false_hit',
        };
      } else {
        const found = item.expected.filter((t) => evidence.some((e) => norm(e.text).includes(norm(t))));
        const top1 = Boolean(evidence[0] && item.expected.every((t) => norm(evidence[0].text).includes(norm(t))));
        item[key] = {
          evidence,
          answer: r.answer,
          found,
          top1,
          status: found.length === item.expected.length ? 'hit' : found.length ? 'part' : 'miss',
        };
      }
    }
  }
  const answerable = results.filter((t) => !t.unanswerable);
  const unanswerable = results.filter((t) => t.unanswerable);
  const count = (key) => answerable.filter((t) => t[key].status === 'hit').length;
  const countTop1 = (key) => answerable.filter((t) => t[key].top1).length;
  const countRefusal = (key) => unanswerable.filter((t) => t[key].status === 'refuse').length;
  const bytesA = source.doc.realLiveBytes || source.doc.size || byteLength(source.doc.raw);
  const bytesB = sides.doc.size || byteLength(sides.doc.raw);
  const byteReductionPct = bytesA > 0 ? Math.round(((bytesA - bytesB) / bytesA) * 1000) / 10 : 0;
  return {
    sides,
    results,
    scores: [count('a'), count('b')],
    top1: [countTop1('a'), countTop1('b')],
    refusal: [countRefusal('a'), countRefusal('b')],
    answerableCount: answerable.length,
    unanswerableCount: unanswerable.length,
    metrics: {
      medianMs: [median(timings.a), median(timings.b)],
      bytes: [bytesA, bytesB],
      byteReductionPct,
      rows: [sides.a.length, sides.b.length],
    },
  };
}
export function suggest(source, results) {
  const rows = new Set();
  for (const item of results) {
    if (item.unanswerable || item.b.status === 'hit') continue;
    for (const token of item.expected) {
      if (item.b.found.includes(token)) continue;
      const r = source.parsed.rows.find((r) => norm(r.text).includes(norm(token)));
      if (r) rows.add(r.text);
      if (rows.size >= 6) break;
    }
    if (rows.size >= 6) break;
  }
  return [...rows].map((t) => '- ' + t).join('\n');
}

// Automated Pre-Index A/B Benchmark for the main diagnosis report:
// Runs the deterministic multi-topic suite (10 core topics x 10 persona phrasings = 100 combinations
// + 4 unanswerable probes for presets; auto-derived topics + probes for any live URL).
// Reports exact topic breakdown (bWins / ties / aWins) and whether B includes extra subpages/external
// sources so aggregation lift is never confused with formatting-only lift.
export function runPreIndexBenchmark({ docA, parsedA, docB, presetId = null, isLive = false, limit = 0 }) {
  const source = {
    doc: docA,
    parsed: parsedA,
    preset: isLive ? null : presetId || null,
    other: docB?.supplied ? docB : null,
  };
  const cases = makeCases(source);
  const settings = { ...defaults, limit, supplied: Boolean(docB?.supplied) };
  const run = experiment(source, settings, cases);

  const seenTopics = new Set();
  const baseCases = run.results.filter((r) => !r.unanswerable && r.role === '첫 방문객');
  const topicRows = [];
  let bWins = 0;
  let ties = 0;
  let aWins = 0;
  let topicHitA = 0;
  let topicHitB = 0;

  for (const r of baseCases) {
    if (seenTopics.has(r.topic)) continue;
    seenTopics.add(r.topic);
    const aOk = r.a.status === 'hit';
    const bOk = r.b.status === 'hit';
    if (aOk) topicHitA++;
    if (bOk) topicHitB++;
    const outcome = bOk && !aOk ? 'b_win' : aOk && !bOk ? 'a_win' : 'tie';
    if (outcome === 'b_win') bWins++;
    else if (outcome === 'a_win') aWins++;
    else ties++;
    topicRows.push({
      question: r.question,
      aStatus: r.a.status,
      bStatus: r.b.status,
      aTop1: r.a.top1,
      bTop1: r.b.top1,
      outcome,
      bSnippet: r.b.evidence?.[0]?.text || '',
    });
  }

  // Unbiased sample selection: show representative rows across actual outcomes (never hide ties or A wins).
  const bWinRows = topicRows.filter((x) => x.outcome === 'b_win');
  const aWinRows = topicRows.filter((x) => x.outcome === 'a_win');
  const tieRows = topicRows.filter((x) => x.outcome === 'tie');
  const highlights = [
    ...bWinRows.slice(0, 2),
    ...aWinRows.slice(0, 1),
    ...tieRows.slice(0, 2),
    ...bWinRows.slice(2),
    ...tieRows.slice(2),
  ].slice(0, 4);

  const refusalSamples = run.results
    .filter((r) => r.unanswerable)
    .slice(0, 2)
    .map((r) => ({
      question: r.question,
      aRefused: r.a.status === 'refuse',
      bRefused: r.b.status === 'refuse',
    }));

  const topicCount = topicRows.length;
  const variantCount = topicCount > 0 ? Math.max(1, Math.round(run.answerableCount / topicCount)) : 1;

  return {
    limit,
    topicCount,
    variantCount,
    answerableCount: run.answerableCount,
    unanswerableCount: run.unanswerableCount,
    totalCount: run.answerableCount + run.unanswerableCount,
    topicScores: [topicHitA, topicHitB],
    breakdown: { bWins, ties, aWins },
    bExtraCount: docB?.external?.length || 0,
    scores: run.scores,
    top1: run.top1,
    refusal: run.refusal,
    metrics: run.metrics,
    highlights,
    refusalSamples,
  };
}
