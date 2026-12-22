// Korean clock notation, such as "오전 10시~오후 7시 30분", written as 24-hour time.
// A time without 오전/오후 is left alone unless it closes a range that has one.
const PERIOD = '(오전|오후|새벽|아침|낮|저녁|밤)';
const CLOCK = '(\\d{1,2})(?::([0-5]\\d)|\\s*시(?!간)(?:\\s*([0-5]?\\d)\\s*분|\\s*(반))?)';
const RANGE = new RegExp(PERIOD + '\\s*' + CLOCK + '\\s*(?:~|-|–|—|부터)\\s*' + PERIOD + '?\\s*' + CLOCK, 'g');
const SINGLE = new RegExp(PERIOD + '\\s*' + CLOCK, 'g');

const minutes = (period, h, colon, min, half) => {
  let hour = Number(h);
  if (/오후|낮|저녁|밤/.test(period || '') && hour < 12) hour += 12;
  if (/오전|새벽|아침/.test(period || '') && hour === 12) hour = 0;
  if (period === '밤' && hour === 12) hour = 24;
  return hour * 60 + Number(colon || min || (half ? 30 : 0));
};
const show = (n) => String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0');

export function to24h(text) {
  return String(text ?? '')
    .replace(RANGE, (whole, p1, h1, c1, m1, b1, p2, h2, c2, m2, b2) => {
      const from = minutes(p1, h1, c1, m1, b1);
      let to = minutes(p2, h2, c2, m2, b2);
      if (!p2 && to <= from && to + 720 > from) to += 720;
      return from >= 1440 || to > 1440 ? whole : show(from) + '-' + show(to);
    })
    .replace(SINGLE, (whole, ...m) => {
      const at = minutes(...m);
      return at >= 1440 ? whole : show(at);
    });
}

// Weekdays named in a question or schedule row, such as "월·화·금", "월~금" or "목요일".
const WEEK = '월화수목금토일';
export function weekdaysIn(text) {
  const s = String(text || '');
  const days = new Set();
  const day = '([월화수목금토일])(?:요일)?';
  const start = '(?<![가-힣\\d])';
  const end = '(?=[은는에과]|[^가-힣]|$)';
  for (const m of s.matchAll(new RegExp(start + day + '\\s*[~\\-–]\\s*' + day + end, 'g'))) {
    const from = WEEK.indexOf(m[1]);
    const span = (WEEK.indexOf(m[2]) - from + 7) % 7;
    for (let i = 0; i <= span; i++) days.add(WEEK[(from + i) % 7]);
  }
  for (const m of s.matchAll(new RegExp(start + day + '(?:\\s*[·,/]\\s*' + day + ')+' + end, 'g')))
    for (const d of m[0].replace(/요일/g, '')) if (WEEK.includes(d)) days.add(d);
  for (const m of s.matchAll(/([월화수목금토일])요일/g)) days.add(m[1]);
  return days;
}
