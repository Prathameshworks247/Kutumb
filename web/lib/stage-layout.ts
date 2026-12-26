import { type Language, LANGUAGES } from "./languages";

export type Circle = { x: number; y: number; r: number };
type Input = {
  width: number;
  height: number;
  /** Languages with people in them, in a fixed order. */
  open: { language: Language; people: string[] }[];
  waiting: string[];
  /** Languages the host could still open, shown small, floating between the others. */
  closed: Language[];
};

/** Below this radius there is only room for faces, so names are hidden. */
export const TINY = 56;

type Body = Circle & { language?: Language; fixed?: boolean };

/** A number from 0 to 1 that looks random but is always the same for the same input. */
function chance(a: number, b: number, c: number) {
  const n = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453;
  return n - Math.floor(n);
}

/** Pushes bodies apart until none are closer than the gap. Returns whether that worked. */
export function settle(bodies: Body[], width: number, height: number, gap: number) {
  for (let step = 0; step < 90; step++) {
    for (const body of bodies) {
      if (body.fixed) continue;
      body.x = Math.min(width - body.r, Math.max(body.r, body.x));
      body.y = Math.min(height - body.r, Math.max(body.r, body.y));
    }
    let touching = false;
    for (let i = 0; i < bodies.length; i++) {
      for (let j = i + 1; j < bodies.length; j++) {
        const [a, b] = [bodies[i], bodies[j]];
        const [dx, dy] = [b.x - a.x || 0.1, b.y - a.y];
        const apart = a.r + b.r + gap;
        if (dx * dx + dy * dy >= (apart - 0.5) ** 2 || (a.fixed && b.fixed)) continue;
        const distance = Math.sqrt(dx * dx + dy * dy);
        const overlap = apart - distance;
        touching = true;
        // Small ones give way to big ones.
        const share = a.fixed ? 0 : b.fixed ? 1 : b.r ** 2 / (a.r ** 2 + b.r ** 2);
        const push = (overlap + 0.5) / distance;
        a.x -= dx * push * share;
        a.y -= dy * push * share;
        b.x += dx * push * (1 - share);
        b.y += dy * push * (1 - share);
      }
    }
    if (!touching) return true;
  }
  return false;
}

/**
 * Scatters the bubbles, as big as fits, with no rows or columns. If they were already on screen they stay
 * near where they were, so a bubble opens where you drop someone and the rest make room.
 */
function scatter({ width, height, open, closed }: Input, waiting: Body[], before?: Partial<Record<Language, Circle>>): Body[] {
  const gap = width < 640 ? 10 : 24;
  const index = (language: Language) => Object.keys(LANGUAGES).indexOf(language);
  const attempt = (size: number, seed: number): Body[] => [
    ...waiting,
    ...open.map(({ language, people }) => {
      const n = index(language);
      const r = Math.min(size * (0.74 + 0.26 * chance(n, 1, 0)) * (1 + 0.16 * (people.length - 1)), size * 1.4, height / 2, width / 2);
      return { language, r, x: width * (0.12 + 0.76 * chance(n, seed, 1)), y: height * (0.1 + 0.8 * chance(n, seed, 2)) };
    }),
    ...closed.map((language) => {
      const n = index(language);
      const r = Math.min(width < 640 ? 25 : 34, size * 0.7) * (0.9 + 0.22 * chance(n, 2, 0));
      return { language, r, x: width * chance(n, seed, 3), y: height * chance(n, seed, 4) };
    }),
  ];

  let bodies: Body[] = [];
  let found = 0;
  for (let size = Math.min(width, height, 350) / 2; size > Math.max(8, found * 0.75); size *= 0.94) {
    // Circles never fill more than about 80% of a space, so don't try sizes that would need it.
    const area = attempt(size, 1).reduce((sum, b) => sum + Math.PI * (b.r + gap / 2) ** 2, 0);
    if (area > (width + gap) * (height + gap) * 0.8) continue;
    if (before) {
      const same = attempt(size, 1).map((b) => (b.language ? { ...b, ...before[b.language], r: b.r } : b));
      if (settle(same, width, height, gap)) return same;
    }
    if (found) continue; // a fresh arrangement fits, but staying put at a slightly smaller size is better
    let best = -Infinity;
    for (let seed = 1; seed <= 14; seed++) {
      const next = attempt(size, seed);
      if (!settle(next, width, height, gap)) continue;
      // Of those that fit, prefer big bubbles at clearly different heights and spread over the width.
      const big = next.filter((b) => open.some((o) => o.language === b.language));
      const near = Math.min(...big.flatMap((b, i) => big.slice(i + 1).map((c) => Math.abs(b.y - c.y))), 60);
      const middle = big.reduce((sum, b) => sum + b.x, 0) / (big.length || 1);
      const score = near - Math.abs(middle - width / 2) / 2;
      if (score > best) [best, bodies] = [score, next];
    }
    if (best > -Infinity) found = size;
    if (found && !before) break;
  }
  return bodies;
}

let last: { key: string; width: number; height: number; stage: ReturnType<typeof arrange> } | undefined;

/** Where every bubble and face goes. Remembers the last answer, because dragging asks on every movement. */
export function layoutStage(input: Input) {
  const key = JSON.stringify(input);
  if (last?.key !== key) {
    const { width, height } = input;
    const sameSize = last?.width === width && last.height === height;
    last = { key, width, height, stage: arrange(input, sameSize ? last?.stage.bubbles : undefined) };
  }
  return last.stage;
}

function arrange(input: Input, before?: Partial<Record<Language, Circle>>) {
  const { width, height, open, waiting } = input;
  const bubbles: Partial<Record<Language, Circle>> = {};
  const people: Record<string, Circle> = {};
  if (width === 0 || height === 0) return { bubbles, people };

  const compact = width < 640;
  const step = Math.min(compact ? 92 : 116, width / Math.max(1, waiting.length));
  const keepClear = waiting.map((id, i): Body => {
    const x = width / 2 + (i - (waiting.length - 1) / 2) * step;
    people[id] = { x, y: compact ? 58 : 74, r: compact ? 23 : 32 };
    return { x, y: compact ? 50 : 62, r: compact ? 50 : 62, fixed: true }; // the face, its name and "Waiting"
  });
  for (const { language, x, y, r } of scatter(input, keepClear, before)) if (language) bubbles[language] = { x, y, r };

  open.forEach(({ language, people: inside }) => {
    const bubble = bubbles[language];
    if (!bubble) return;
    const { x, y, r } = bubble;
    // The arrangement with the biggest faces. The language's name fills the top of the bubble,
    // so they share the 1.08 r below it.
    let [across, down, face, nameHeight] = [1, 1, 0, 0];
    for (let columns = 1; columns <= inside.length; columns++) {
      const rows = Math.ceil(inside.length / columns);
      const name = r < TINY ? 0 : r < 80 || (rows > 1 && r < 120) ? 20 : 30; // under each face
      const size = Math.min(48, ((r * 1.08) / rows - name) / 2, (r * 0.72) / columns);
      if (size > face) [across, down, face, nameHeight] = [columns, rows, size, name];
    }
    inside.forEach((id, n) => {
      const row = Math.floor(n / across);
      const inRow = Math.min(across, inside.length - row * across);
      people[id] = {
        x: x + ((n % across) - (inRow - 1) / 2) * face * 2.45,
        y: y + r * 0.26 - nameHeight / 2 + (row - (down - 1) / 2) * (face * 2 + nameHeight),
        r: face,
      };
    });
  });
  return { bubbles, people };
}

/** The bubble under the pointer. Small ones are easier to hit than they look. */
export function bubbleAt(bubbles: Partial<Record<Language, Circle>>, x: number, y: number): Language | undefined {
  return Object.entries(bubbles).find(([, b]) => Math.hypot(b.x - x, b.y - y) < b.r + 8)?.[0] as Language | undefined;
}
