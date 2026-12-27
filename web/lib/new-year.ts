const DAY = 86_400_000;
const INDIA = 5.5 * 3_600_000; // ahead of UTC

/** From 26 December to 5 January in India: which year is coming or just began, and how long until it does. Otherwise null. */
export function newYearAt(now: Date) {
  const year = new Date(now.getTime() + INDIA + 7 * DAY).getUTCFullYear(); // the last week belongs to the next year
  const left = Date.UTC(year, 0, 1) - INDIA - now.getTime();
  return left <= 6 * DAY && left > -5 * DAY ? { year, left } : null;
}

const count = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;

/** "2027 is 4 days away", then hours, then a clock for the last hour. */
export function countdown({ year, left }: { year: number; left: number }) {
  if (left <= 0) return `Happy ${year}`;
  if (left >= DAY) return `${year} is ${count(Math.floor(left / DAY), "day")} away`;
  if (left >= DAY / 24) return `${year} is ${count(Math.floor(left / (DAY / 24)), "hour")} away`;
  const seconds = Math.ceil(left / 1000);
  return `${year} in ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
