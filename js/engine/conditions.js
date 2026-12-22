// Rules that depend on a day, an age or a number of people. Every function reads the rows it is
// given and returns null when they do not settle the question, so that the rows are quoted instead.
import { weekdaysIn } from './clock.js?v=lens6';

const WEEK = [...'월화수목금토일'];
const CLOSED = /휴무|휴관|휴진|휴업|휴장|쉽니다|쉬는\s*날|문을\s*닫습니다/;
const NOT_CLOSED = /무휴|휴(?:무|관|진|업|장)(?:일)?(?:은|는|이|가)?\s*없|정상\s*(?:운영|영업|진료)|제외/;
// "The first Monday of the month" is not every Monday.
const SOMETIMES = /첫째|둘째|셋째|넷째|다섯째|첫\s*번째|두\s*번째|세\s*번째|네\s*번째|마지막|격주|매월|매달|임시/;

// Weekdays, with 평일 and 주말 spelled out. 공휴일 is kept as a day of its own.
export function daysIn(text) {
  const s = String(text || '');
  const days = weekdaysIn(s);
  if (/평일|주중/.test(s)) for (const d of WEEK.slice(0, 5)) days.add(d);
  if (/주말/.test(s)) for (const d of WEEK.slice(5)) days.add(d);
  if (/공휴일/.test(s)) days.add('공휴일');
  return days;
}
const TIME = /\d{1,2}:\d{2}|\d{1,2}\s*시(?!간)/;
const nameOf = (d) => (d === '공휴일' ? d : d + '요일');
const topicMark = (word) => ((word.charCodeAt(word.length - 1) - 0xac00) % 28 ? '은' : '는');
// "요금 · 뷔페 점심 요금 · 성인 1,000원" → everything before the value.
function labelOf(text) {
  if (/^Q\. /.test(text)) return '';
  const parts = text.split(' · ');
  const value = parts.findIndex((p) => /\d[\d,]*\s*원|\d{1,2}:\d{2}|\d+\s*(?:세|살|개월)/.test(p));
  return parts.slice(0, value < 0 ? -1 : value).join(' · ');
}

export function closedDays(text) {
  const open = new Set();
  const always = new Set();
  const sometimes = new Set();
  // "If Monday is a holiday, the next day" is a condition, not a closing day.
  const except = exceptionIn(text)?.part;
  const plain = String(text || '').replace(except && !/^[^·]* · /.test(except) ? except : '\0', '').replace(/[^.,|(※]*(?:경우|이면|겹치|겹칠)[^.,|)※]*/g, ' ');
  const inLabel = CLOSED.test(labelOf(plain)) && !TIME.test(plain);
  const parts = inLabel
    ? plain.split(/(?<=[.!?])\s+/)
    : plain
        .split(/(?<=[.!?])\s+|\s*[|※]\s*/)
        .flatMap((s) => (TIME.test(s) ? s.split(/,\s*|[()]|(?<=[고며])\s+/) : [s]));
  for (const part of parts) {
    if (TIME.test(part) && !CLOSED.test(part)) for (const d of daysIn(part)) open.add(d);
    if ((!inLabel && !CLOSED.test(part)) || NOT_CLOSED.test(part)) continue;
    for (const d of daysIn(part)) (SOMETIMES.test(part) ? sometimes : always).add(d);
  }
  return { always, sometimes, open };
}

// "7·8월은 휴장 없음" → the months of the exception, or all of them when it names none.
function exceptionIn(text) {
  const part = String(text || '').split(/(?<=[.!?])\s+|\s*[|※(),/]\s*/).find((p) => NOT_CLOSED.test(p) && !/연중무휴/.test(p));
  if (!part) return null;
  const months = new Set();
  for (const m of part.matchAll(/(\d{1,2})월?\s*[~\-–]\s*(\d{1,2})월/g))
    for (let i = Number(m[1]), n = 0; n < 12; i = (i % 12) + 1, n++) {
      months.add(i);
      if (i === Number(m[2])) break;
    }
  for (const m of part.matchAll(/(\d{1,2})(?=월|\s*[·,]\s*\d{1,2}월)/g)) months.add(Number(m[1]));
  return { part: part.trim(), months };
}

// A closing row without a name of its own speaks for the whole business.
export function speaksForAll(text) {
  const ask = /^Q\. (.+?) A\. /.exec(text)?.[1];
  if (ask && !CLOSED.test(ask)) return false;
  const label = ask || labelOf(text);
  const rest = (label || text)
    .replace(/매일|매주|매월|매달|정기|휴무|휴관|휴진|휴업|휴장|휴일|공휴일|평일|주말|쉽니다|쉬는|운영|영업|진료|관람|이용|개관|시간|안내|일정|기준|요일|[월화수목금토일](?=[\s·,~\-–]|$)|입니다|합니다|언제인가요|언제|인가요|야간|정기|과|와|은|는|및|날|일/g, '')
    .replace(/[^가-힣a-z]/gi, '');
  return rest.length <= 1;
}

export function closingAnswer(question, rows) {
  const asked = [...daysIn(question)];
  if (!asked.length || /요금|가격|비용|얼마|전화번호|연락처/.test(question)) return null;
  if (!/가도|가면|갈\s|방문|도착|입장|접수|이용|여나|여는|열어|열리|열려|문\s|영업|운영|진료|관람|가능|되나|돼|받|휴무|휴관|휴진|쉬|수\s*있/.test(question))
    return null;
  // Hours written for the asked day speak against a closing day. Then the rows are only quoted.
  if (rows.some((row) => asked.some((d) => closedDays(row.text).open.has(d)))) return null;
  const same = (row) => (['휴관', '휴진', '휴무'].some((w) => question.includes(w) && row.text.includes(w)) ? 0 : 1);
  const found = rows.filter((row) => asked.every((d) => closedDays(row.text).always.has(d))).sort((a, b) => same(a) - same(b));
  const month = Number(question.match(/(\d{1,2})월/)?.[1] || 0);
  for (const row of found) {
    const other = exceptionIn(row.text);
    if (other && month && (!other.months.size || other.months.has(month))) return null;
    const note = other && !month ? ' 예외가 있으니 이용일을 확인하세요: ' + other.part : '';
    const word = /휴관/.test(row.text) ? '휴관일' : /휴진/.test(row.text) ? '휴진일' : /휴장/.test(row.text) ? '휴장일' : '휴무일';
    const names = asked.map(nameOf).join('·');
    return {
      method: '휴무일 확인',
      calc: names + ' = ' + word,
      answer: names + topicMark(names) + ' ' + word + '로 안내되어 있습니다.' + note,
      evidence: [row],
    };
  }
  return null;
}

const monthsOf = (n, unit) => (unit === '개월' ? n : n * 12);

// "만 16세 미만은 보호자가 있어도 이용 불가" → an age range and what happens inside it.
export function ageRules(text) {
  const rules = [];
  for (const m of String(text || '').matchAll(/(만\s*)?(\d+)\s*(세|살|개월)\s*(미만|이하|이상|초과)([^.,;|/]{0,60})/g)) {
    const clause = m[5];
    const barred = /불가|금지|제한|할\s*수\s*없|안\s*됩|없습니다/.test(clause) && !/제한\s*없/.test(clause);
    const kind = barred
      ? 'barred'
      : /보호자|부모|성인/.test(clause) && /동반|함께|같이|필수|필요/.test(clause)
        ? 'guardian'
        : /무료/.test(clause)
          ? 'free'
          : /필수|의무|착용/.test(clause)
            ? 'duty'
            : /가능|할\s*수\s*있|대상/.test(clause)
              ? 'allowed'
              : '';
    if (!kind) continue;
    const limit = monthsOf(Number(m[2]), m[3]);
    const range = m[1] ? '만 ' + m[2] + m[3] + ' ' + m[4] : m[2] + m[3] + ' ' + m[4];
    const within = (age, n, word) =>
      word === '미만' ? age < n : word === '이하' ? age <= n : word === '이상' ? age >= n : age > n;
    // "48개월 이상 7세 이하" is one range.
    const end = clause.match(/^\s*[~,]?\s*(만\s*)?(\d+)\s*(세|살|개월)\s*(미만|이하)/);
    const inside = (age) =>
      within(age, limit, m[4]) && (!end || within(age, monthsOf(Number(end[2]), end[3]), end[4]));
    rules.push({ kind, range: end ? range + ' ' + end[0].trim() : range, inside, clause, noGuardian: barred && /보호자|부모|성인/.test(clause) });
  }
  return rules;
}

export function ageAnswer(asked, rows) {
  // "8살 안 된 7살 아이" is seven years old.
  const question = asked.replace(/\d+\s*(?:살|세|개월)\s*(?:도\s*)?(?:안\s*된|못\s*된|미만|이하|이상|넘은)/g, '');
  const m = question.match(/(\d+)\s*(살|세|개월)/);
  if (!m || /몇\s*(?:살|세|개월)/.test(question)) return null;
  if (/요금|가격|비용|얼마|할인|무료|공짜/.test(question)) return null;
  if (!/가능|들어|이용|입장|가도|갈\s*수|데리고|데려|필수|의무|필요|되나|돼|탈\s*수|쓸\s*수|써도|해야|혼자|보내|태워|탈|맡/.test(question)) return null;
  const age = monthsOf(Number(m[1]), m[2]);
  const label = m[1] + m[2];
  const found = rows.flatMap((row) => ageRules(row.text).map((rule) => ({ ...rule, row })));
  // A question about something to wear is about that rule only.
  const words = (question.match(/[가-힣]{2,}/g) || []).map((w) => w.replace(/(?:을|를|은|는|이|가|도)$/, '')).filter((w) => w.length > 1);
  const duty = found.find((r) => r.kind === 'duty' && words.some((w) => r.clause.includes(w)));
  const say = (rule, verdict) => ({
    method: '연령 조건 검증',
    calc: label + ' → ' + rule.range + (rule.inside(age) ? ' 해당' : ' 해당 없음'),
    answer: verdict,
    evidence: [rule.row],
  });
  if (duty)
    return say(
      duty,
      duty.inside(age)
        ? label + topicMark(label) + ' ' + duty.range + ' 기준에 해당해 의무 대상입니다.'
        : label + topicMark(label) + ' ' + duty.range + ' 기준에 해당하지 않아 의무 대상이 아닙니다.',
    );
  const entry = found.filter((r) => ['barred', 'guardian', 'allowed'].includes(r.kind));
  if (!entry.length) return null;
  const verdictOf = (r) =>
    r.kind === 'barred' ? (r.inside(age) ? 'no' : 'yes') : r.kind === 'allowed' ? (r.inside(age) ? 'yes' : 'no') : r.inside(age) ? 'guardian' : 'yes';
  // Different places can have different rules. Without a clear subject they are quoted, not judged.
  const places = new Map();
  for (const r of entry) {
    const place = labelOf(r.row.text) || String(r.row.id);
    const rank = { no: 2, guardian: 1, yes: 0 };
    const v = verdictOf(r);
    if (!places.has(place) || rank[v] > rank[places.get(place).v]) places.set(place, { v, r });
  }
  if (new Set([...places.values()].map((x) => x.v)).size > 1) return null;
  const { v, r } = [...places.values()][0];
  const head = label + topicMark(label) + ' ' + r.range + ' ';
  if (v === 'no')
    return say(
      r,
      r.kind === 'allowed'
        ? head + '이용 기준에 해당하지 않아 이용할 수 없습니다.'
        : head + '제한에 해당해 ' + (r.noGuardian ? '보호자가 있어도 ' : '') + '이용할 수 없습니다.',
    );
  if (v === 'guardian') return say(r, head + '기준에 해당해 보호자 동반이 필요합니다.');
  return say(
    r,
    r.kind === 'allowed'
      ? head + '이용 기준에 해당합니다.'
      : head + (r.kind === 'guardian' ? '보호자 동반 대상이 아닙니다.' : '제한 대상이 아닙니다.'),
  );
}

const MEALS = [/조식|아침/, /점심|중식|런치/, /저녁|석식|디너/];
const LIMITED = /\d+월\s*\d+|연말|연시|성수기|비수기|특별|크리스마스|명절|설날|추석|방학|여름|겨울|하절기|동절기/;
const won = (s) => Number(s.replace(/,/g, ''));
const show = (n) => n.toLocaleString('ko-KR') + '원';
const priceOf = (text, who) => {
  const m = text.match(new RegExp('(?:' + who + ')\\)?\\s*[|:·]?\\s*(?:1\\s*(?:인|명)\\s*)?([\\d,]{4,})\\s*원'));
  return m ? won(m[1]) : null;
};

// "월-금 성인 1,000원, 어린이 500원. 주말 성인 …" → one part for each condition.
function priceParts(text) {
  const label = labelOf(text);
  const parts = [];
  for (const piece of text.slice(label ? label.length + 3 : 0).split(/(?<!\d)[,.|;/]\s*|,\s+|\.\s+/)) {
    const days = daysIn(piece);
    const meal = MEALS.findIndex((re) => re.test(piece));
    if (!parts.length || days.size || meal >= 0) parts.push({ days, text: piece });
    else parts.at(-1).text += ', ' + piece;
  }
  return { label, labelDays: daysIn(label), parts: parts.filter((p) => /\d\s*원/.test(p.text)) };
}
// How exactly "12월 24·25·31일" (2) or "12월 18-31일" (1) holds the asked date. 0 when it does not.
function holdsDate(text, month, day) {
  let best = 0;
  for (const m of text.matchAll(/(\d+)월\s*([\d·,\-~–\s]+)일/g)) {
    if (Number(m[1]) !== month) continue;
    for (const bit of m[2].split(/[·,]/)) {
      const [from, to] = bit.split(/[-~–]/).map(Number);
      if (to === undefined ? day === from : day >= from && day <= to) best = Math.max(best, to === undefined ? 2 : 1);
    }
  }
  return best;
}

const NUMBER = { 한: 1, 하나: 1, 두: 2, 둘: 2, 세: 3, 셋: 3, 네: 4, 넷: 4, 다섯: 5, 여섯: 6 };
const ADULT = '성인|어른|대인';
const CHILD = '어린이|아이|소아|아동|초등학생';
const SOMEONE = new RegExp('(?:' + ADULT + '|' + CHILD + '|유아|아기|애기|중학생|고등학생|청소년|학생|경로|어르신|노인|할머니|할아버지|군인|장애인)', 'g');

export function groupPriceAnswer(asked0, rows) {
  // "어른 두 명" and "아이 하나"
  const question = asked0
    .replace(/(한|두|세|네|다섯|여섯)\s*(?:명|사람)/g, (m, n) => NUMBER[n] + '명')
    .replace(new RegExp('(' + SOMEONE.source + ')\\s*(하나|둘|셋|넷|다섯|여섯)', 'g'), (m, who, n) => who + ' ' + NUMBER[n] + '명');
  if (!/총|합계|얼마|요금|가격|비용/.test(question)) return null;
  const count = (who) => {
    const m = question.match(new RegExp('(?:' + who + ')\\s*(\\d+)\\s*(?:명|인)'));
    return m ? Number(m[1]) : 0;
  };
  const adults = count(ADULT);
  const children = count(CHILD);
  // Everyone who is named has to be in the total, or there is no total.
  if ((question.match(SOMEONE) || []).length !== (adults ? 1 : 0) + (children ? 1 : 0)) return null;
  if (adults + children < 2) return null;
  const asked = [...daysIn(question)];
  const meal = MEALS.findIndex((re) => re.test(question));
  const date = /크리스마스/.test(question) ? [0, '12', '25'] : question.match(/(\d+)월\s*(\d+)일/);
  const found = [];
  let limited = null;
  const exact = date ? Math.max(0, ...rows.map((r) => holdsDate(r.text, Number(date[1]), Number(date[2])))) : 0;
  for (const row of rows) {
    if (/위약금|취소|추가\s*요금|싱글차지/.test(row.text)) continue;
    // A reduced price needs a reason that the question may only hint at.
    const reduced = row.text.match(/시민|도민|주민|회원|단체|경로|장애|국가유공/g) || [];
    if (reduced.some((w) => question.includes(w))) return null;
    const { label, labelDays, parts } = priceParts(row.text);
    if (LIMITED.test(label) || (/^Q\. /.test(row.text) && LIMITED.test(row.text))) {
      if (!date || !exact || holdsDate(row.text, Number(date[1]), Number(date[2])) < exact) {
        if (!/^Q\. /.test(row.text)) limited ||= row;
        continue;
      }
    } else if (date) continue;
    if (meal >= 0 && !MEALS[meal].test(row.text)) continue;
    for (const part of parts) {
      if (meal >= 0 && MEALS.some((re) => re.test(part.text)) && !MEALS[meal].test(part.text)) continue;
      const days = part.days.size ? part.days : labelDays;
      if (asked.length && days.size && !asked.every((d) => days.has(d))) continue;
      const adult = adults ? priceOf(part.text, '성인|어른|대인') ?? priceOf(label + ' ' + part.text, '성인|어른|대인') : 0;
      const child = children ? priceOf(part.text, '어린이|소아|아동|아이') : 0;
      if (adult === null || child === null) continue;
      const total = adults * adult + children * child;
      const sum = [adults && '성인 ' + show(adult) + '×' + adults, children && '어린이 ' + show(child) + '×' + children].filter(Boolean).join(' + ');
      const when = part.days.size ? part.text.split(/\s*(?:성인|어른|대인|어린이|소아|아동)/)[0].trim() : '';
      if (!found.some((x) => x.total === total && x.when === when)) found.push({ total, sum, when, label, row });
    }
  }
  if (!found.length || found.length > 4) return null;
  const evidence = [...new Set([...found.map((x) => x.row), ...(limited ? [limited] : [])])];
  const note = limited ? ' 기간에 따라 다른 요금이 있으니 이용일을 확인하세요: ' + (labelOf(limited.text) || limited.text.slice(0, 40)) : '';
  const method = '인원별 요금 계산';
  if (found.length === 1) {
    const [x] = found;
    return {
      method,
      calc: x.sum + ' = ' + show(x.total),
      answer: (x.when ? x.when + ' ' : '') + '안내 단가 기준 합계는 ' + show(x.total) + '입니다 (' + x.sum + ').' + note,
      evidence,
    };
  }
  const name = (x) => [new Set(found.map((y) => y.label)).size > 1 && x.label, x.when].filter(Boolean).join(' ') || x.label;
  return {
    method,
    calc: found.map((x) => name(x) + ' ' + show(x.total)).join(' · '),
    answer: '조건에 따라 합계가 다릅니다. ' + found.map((x) => name(x) + ' ' + show(x.total) + ' (' + x.sum + ')').join(', ') + '.' + note,
    evidence,
  };
}
