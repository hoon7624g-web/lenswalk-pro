// One hundred questions against two documents: does the page itself hold the answer? Both sides are
// read by the same rule, and every "yes" comes with the line that says so. This is not a test of how
// well an AI answers. It counts what an AI could find written there.
import { KINDS, questionsFor } from '../data/hundred.js?v=lens6';
import { pageName } from './external.js?v=lens6';
import { lineOf } from './making.js?v=lens6';

const NAMES = [
  ['villa', /펜션|풀\s*빌라|글램핑|캠핑|민박|독채/],
  ['clinic', /치과|의원|병원|클리닉|메디컬|\bclinic\b|\bhospital\b/i],
  ['dining', /레스토랑|다이닝|음식점|식당|중식당|한식당|일식당|스시|\brestaurant\b/i],
  ['hotel', /호텔|리조트|게스트\s*하우스|\bhotel\b|\bresort\b/i],
  ['cafe', /카페|커피|로스터|로스터리|베이커리|\bcafe\b|\bcoffee\b|\bbakery\b|\broasters?\b/i],
  ['sight', /박물관|미술관|전시관|기념관|과학관|식물원|동물원|수목원|테마파크|\bmuseum\b/i],
];
const BY_TYPE = { Hotel: 'hotel', MedicalClinic: 'clinic', Restaurant: 'dining', TouristAttraction: 'sight' };

// The name of the page says what the business is. Its text is asked only when the name does not.
export function kindOf(parsed, profile) {
  const title = [profile?.name, parsed.telemetry?.title].filter(Boolean).join(' ');
  const about = parsed.rows.find((r) => r.kind === '설명')?.text || '';
  for (const text of [title, about]) {
    const hit = NAMES.find(([, re]) => re.test(text));
    if (hit) return hit[0];
  }
  return BY_TYPE[profile?.schemaType] || 'any';
}

const NOTE = /\s*\((?:외부 출처|출처|같은 안내):.*$/;
const ABOUT_ITSELF = /^(?:분류|출처|다른 이름) · /;
// "제1조 … 회원의 개인정보를" holds every word a customer could ask about, and answers nothing.
const LEGAL = /개인정보(?!\s*(?:처리|취급|보호)?\s*(?:방침|정책))|정보주체|관련\s*법령|이용\s*약관에|수집\s*(?:항목|방법|목적)|보유\s*기간|민원\s*처리|제\s*\d+\s*조(?![가-힣])/;

// A list of search words for engines ("강릉호텔, 바다호텔, …") tells the visitor nothing.
function isKeywords(text) {
  const parts = text.replace(/^[^,]*? · /, '').split(',').map((t) => t.trim());
  if (parts.length < 10) return false;
  const most = (ends) => {
    const seen = new Map();
    for (const t of ends) seen.set(t, (seen.get(t) || 0) + 1);
    return [...seen.values()].reduce((a, b) => Math.max(a, b), 0);
  };
  return parts.length / 2 <= Math.max(most(parts.map((t) => t.slice(-2))), most(parts.map((t) => t.slice(0, 2))));
}

// A question without its answer: "주차는 어떻게 되나요? | 등록일 01-26".
const ASKS = /(?:[?？]|알려\s*주세요\.?|궁금(?:해요|합니다)\.?)\s*(?:\|?\s*등록일.*)?$/;
const isQuestion = (text) => ASKS.test(text) && !/[?？]\s*A\.\s/.test(text);

const count = (text, mark) => text.split(mark).length - 1;

// The wiki joins short lines of one section with " / ". Taken as one line, words that stood far apart
// on the page would look like one answer, so both documents are cut at the same places.
function cutUp(text) {
  if (text.includes(' | ')) return [text];
  const out = [];
  for (const part of text.split(/\s+\/\s+/)) {
    const last = out.at(-1);
    if (last && last.length < PIECE && count(last, '(') > count(last, ')')) out[out.length - 1] = last + ' / ' + part;
    else if (part.trim()) out.push(part.trim());
  }
  return out;
}

// The text comes from any page a visitor types in, and the time a rule takes grows with the length of
// an unbroken run and of the document. Honest pages stay far below these: on the pages measured the
// longest word had 62 letters and the longest document 70,000.
const RUN = 100;
const PIECE = 2000;
const TOTAL = 300000;
const pieces = (text, size) => text.match(new RegExp('.{1,' + size + '}', 'gsu')) || [];
const loosen = (text) => text.replace(/\s+/g, ' ').replace(/\S{101,}/g, (run) => pieces(run, RUN).join(' '));

// Lines of a document in the shape both sides share.
function linesOf(parsed) {
  const out = [];
  let head = '';
  let since = 0;
  let left = TOTAL;
  for (const row of parsed.rows) {
    if (left <= 0) break;
    const whole = row.text.slice(0, left);
    left -= whole.length;
    // "@graph.1.checkinTime · 15:00": the last name of the path is the one that means something.
    const plain = row.zone === 'ldjson' ? whole.replace(/^(?:\S*\.)?([A-Za-z]\w*)(?:\.\d+)*(?= · )/, '$1') : whole;
    const text = loosen(plain).replace(NOTE, '').trim();
    if (!text || ABOUT_ITSELF.test(text) || LEGAL.test(text) || isKeywords(text)) continue;
    if (row.kind === '제목') {
      head = row.zone === 'meta' ? '' : text;
      since = 0;
    } else since++;
    // A heading speaks for the lines right below it, not for the rest of the page.
    let above = row.kind !== '제목' && since <= 12 && head.length <= 60 ? head : '';
    let parts = cutUp(text).flatMap((part) => pieces(part, PIECE));
    const label = parts.length > 1 && parts[0].match(/^(.{1,60}?) · (.+)$/);
    if (label) [above, parts] = [label[1], [label[2], ...parts.slice(1)]];
    parts.forEach((part, i) => {
      // The tail of a bracket that was cut off elsewhere.
      if (count(part, ')') > count(part, '(')) return;
      out.push({
        id: row.id,
        row: row.text,
        text: part,
        above,
        first: i === 0,
        asks: isQuestion(part),
        nav: Boolean(row.nav),
        footer: Boolean(row.footer),
        data: row.zone === 'ldjson',
      });
    });
  }
  return { lines: out, whole: left > 0 };
}

const BEFORE = 30;
const AFTER = 80;
const every = (re) => new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g');

// Where the subject and its value stand close together. A long paragraph can hold both by chance.
function together(text, { about, holds, not }) {
  // "Q. … A. …" on one line: the answer has to be in the answer.
  const cut = text.search(/[?？]\s*A\.\s/) + 1;
  if (cut && about.test(text.slice(0, cut)) && !not?.test(text.slice(0, cut))) {
    const v = holds ? text.slice(cut, cut + AFTER * 2).match(holds) : { index: 0, 0: '' };
    if (v) return { from: 0, to: cut + v.index + v[0].length };
  }
  // A short line is about one thing, so a look-alike anywhere in it rules it out.
  if (not && text.length <= 160 && not.test(text)) return null;
  for (const m of text.matchAll(every(about))) {
    if (m.index < cut) continue;
    const start = Math.max(cut, m.index - BEFORE);
    const part = text.slice(start, m.index + m[0].length + AFTER);
    if (not?.test(part)) continue;
    if (!holds) return { from: m.index, to: m.index + m[0].length };
    const v = part.match(holds);
    if (v) return { from: Math.min(m.index, start + v.index), to: Math.max(m.index + m[0].length, start + v.index + v[0].length) };
  }
  return null;
}

const CLIP = 120;
function clip(text, { from, to }) {
  if (text.length <= CLIP) return text;
  const start = Math.max(0, Math.min(from - 20, text.length - CLIP));
  const end = Math.max(start + CLIP, Math.min(to + 10, start + CLIP + 60));
  return (start ? '…' : '') + text.slice(start, end).trim() + (end < text.length ? '…' : '');
}

function find(lines, item) {
  const { about, holds, not } = item;
  let best = null;
  const keep = (rank, line, text, at) => {
    const score = rank * 100 - (line.footer ? 40 : 0) - (line.data ? 60 : 0) - Math.min(30, text.length / 20);
    if (!best || score > best.score) best = { score, id: line.id, text: clip(text, at), row: line.row, data: line.data };
  };
  lines.forEach((line, i) => {
    // "웨딩" in a menu or among the links at the bottom names a page. It does not answer a question.
    const link = line.nav || (line.footer && line.text.length <= 20 && !/ · |\d|@/.test(line.text));
    if (line.asks || link) return;
    const at = together(line.text, item);
    if (at) {
      // A line taken out of a joined section is shown with the name of the section.
      const lead = line.row.startsWith(line.above + ' · ') ? line.above + ' · ' : '';
      return keep(2, line, lead + line.text, { from: lead.length + at.from, to: lead.length + at.to });
    }
    if (!holds || not?.test(line.text.slice(0, AFTER * 2))) return;
    const before = lines[i - 1];
    const isLabel = before && !before.nav && (before.asks ? before.text.length <= 60 : before.text.length <= 20 && !/ · |\d/.test(before.text));
    const label = isLabel ? before.text : '';
    const name = [line.above, label].find((t) => t && about.test(t));
    const v = name && !not?.test(name) && line.text.slice(0, AFTER * 2).match(holds);
    if (v) keep(1, line, name + ' · ' + line.text, { from: 0, to: name.length + 3 + v.index + v[0].length });
  });
  return best && { id: best.id, text: best.text, row: best.row, data: best.data };
}

export function askHundred({ parsedA, parsedB, docB, profile, kind = null }) {
  const picked = KINDS[kind] ? kind : kindOf(parsedA, profile);
  const a = linesOf(parsedA);
  const b = linesOf(parsedB);
  const from = new Map((docB.external || []).map((e) => [lineOf(e), e.source]));
  const sourceOf = (text) => from.get(text) || [...from].find(([line]) => text.startsWith(line.slice(0, 60)))?.[1] || null;
  const items = questionsFor(picked).map((item) => {
    const hitA = find(a.lines, item);
    const hitB = find(b.lines, item);
    const source = hitB && sourceOf(hitB.row);
    const name = source && (pageName(source, profile?.name || '') || source.title || source.url);
    return { q: item.q, group: item.group, a: hitA, b: hitB && { ...hitB, source: source && { name, url: source.url, same: Boolean(source.same) } } };
  });
  const howMany = (test) => items.filter(test).length;
  return {
    kind: picked,
    kindName: KINDS[picked].name,
    total: items.length,
    // How many pages each document was made from: the first one always read a single page.
    places: 1 + new Set((docB.external || []).map((e) => e.source.url)).size,
    items,
    // False when a document was too long to be read to its end.
    whole: a.whole && b.whole,
    a: howMany((x) => x.a),
    b: howMany((x) => x.b),
    both: howMany((x) => x.a && x.b),
    // Answers the wiki brought in, and answers it left out.
    gained: howMany((x) => !x.a && x.b),
    lost: howMany((x) => x.a && !x.b),
  };
}

// The one sentence a result opens with. "늘었습니다" is said only of a wiki made from the page itself.
export function headline(r, docB) {
  if (r.a === r.b)
    return r.a === r.total
      ? '질문 ' + r.total + '개의 답이 모두 적혀 있습니다'
      : '질문 ' + r.total + '개 중 ' + (r.total - r.a) + '개는 답을 찾지 못했습니다';
  if (r.b > r.a && !docB?.supplied) return '답이 적힌 질문이 ' + r.a + '개에서 ' + r.b + '개로 늘었습니다';
  return '답이 적힌 질문은 기존 웹 ' + r.a + '개, ' + (docB?.supplied ? '비교 문서' : '위키') + ' ' + r.b + '개입니다';
}
