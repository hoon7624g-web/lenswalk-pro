// Limits for calls that cost money. The counts live in one server instance's memory, so they slow
// abuse down but are not a budget. The budget is the monthly spend limit set in Claude Console.
const HOUR = 3_600_000;

export function createQuota({ perVisitor, perDay, together, now = Date.now }) {
  const visits = new Map();
  let today = [];
  let active = 0;
  return {
    // Returns why the call is refused, or a function to call when it has ended.
    take(visitor) {
      const time = now();
      today = today.filter((t) => time - t < 24 * HOUR);
      for (const [key, times] of visits) {
        const recent = times.filter((t) => time - t < HOUR);
        if (recent.length) visits.set(key, recent);
        else visits.delete(key);
      }
      if (today.length >= perDay) return { refused: 'DAILY_LIMIT' };
      const mine = visits.get(visitor) || [];
      if (mine.length >= perVisitor) return { refused: 'VISITOR_LIMIT' };
      if (active >= together) return { refused: 'BUSY' };
      active++;
      today.push(time);
      visits.set(visitor, [...mine, time]);
      let open = true;
      return {
        done() {
          if (open) active--;
          open = false;
        },
      };
    },
  };
}
