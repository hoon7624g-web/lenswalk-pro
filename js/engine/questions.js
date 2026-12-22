import { parseDocument } from './parser.js?v=lens6';
import { runAgentSide } from './agent.js?v=lens6';

// Questions to try once document B exists. Each one says where it came from:
//  page   made from a passage of B, and kept only if the search finds an answer there
//  common what customers of this kind of business ask, answered or not
//  ai     proposed by the web research model
const COMMON = {
  Hotel: ['반려동물과 함께 묵을 수 있나요?', '체크인과 체크아웃은 몇 시인가요?', '조식은 몇 시까지 이용할 수 있나요?'],
  MedicalClinic: ['주말에도 진료하나요?', '주차할 수 있나요?', '예약 없이 가도 되나요?'],
  Restaurant: ['아이와 함께 가도 되나요?', '콜키지가 가능한가요?', '주차할 수 있나요?'],
  TouristTrip: ['혼자서도 예약할 수 있나요?', '취소하면 수수료가 얼마인가요?', '식사는 몇 번 포함되나요?'],
  TouristAttraction: ['반려동물과 함께 들어갈 수 있나요?', '쉬는 날이 언제인가요?', '주차할 수 있나요?'],
  WebPage: ['문의는 어디로 하나요?', '이용 요금이 얼마인가요?', '이용할 수 있는 시간은 언제인가요?'],
};
const FROM_TYPE = {
  hours: (name) => name + ' 이용 시간과 마감 시각은 언제인가요?',
  closed: () => '쉬는 날은 언제인가요?',
  parking: () => '주차는 어떻게 하나요?',
  price: () => '요금은 얼마인가요?',
  cancel: () => '취소하면 수수료가 얼마인가요?',
  booking: () => '예약은 어떻게 하나요?',
  place: () => '찾아가는 길을 알려 주세요.',
  phone: () => '문의 전화번호를 알려 주세요.',
};

export function suggestQuestions(docB, proposed = []) {
  const out = [];
  const add = (q, origin) => {
    const text = String(q || '').replace(/\s+/g, ' ').trim();
    if (text.length > 3 && text.length <= 120 && !out.some((x) => x.q === text)) out.push({ q: text, origin });
  };
  for (const q of proposed.slice(0, 5)) add(q, 'ai');
  // Questions that other pages answered, from the site itself first.
  const ready = (docB.external || []).filter((e) => e.qa);
  for (const same of [true, false])
    for (const e of ready.filter((x) => !!x.source.same === same).slice(0, same ? 3 : 2)) add(e.qa.q, 'page');
  for (const q of COMMON[docB.profile.schemaType] || COMMON.WebPage) add(q, 'common');
  const types = [...new Set((docB.entries || []).filter((e) => e.rank <= 2 && !e.qa).map((e) => e.type))];
  const parsed = types.length ? parseDocument(docB) : null;
  const answered = (task) =>
    runAgentSide({ armIndex: 1, doc: docB, parsed, task, profile: docB.profile }).evidence.length > 0;
  let made = 0;
  for (const type of types) {
    if (made === 3) break;
    const q = FROM_TYPE[type]?.(docB.profile.name);
    if (!q || !answered(q)) continue;
    add(q, 'page');
    made++;
  }
  return out;
}
export const ORIGINS = { ai: 'AI 제안', common: '업종 공통', page: 'B 문서 기반', typed: '직접 입력' };
