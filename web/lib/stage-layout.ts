import type { Language } from "./languages";

export type Circle = { x: number; y: number; r: number };
type Input = {
  width: number;
  height: number;
  /** Languages with people in them, in a fixed order. */
  open: { language: Language; people: string[] }[];
  waiting: string[];
  /** Languages the host could still open, shown small along the bottom. */
  closed: Language[];
};

const GAP = 14;
/** Below this radius there is only room for faces, so names are hidden. */
export const TINY = 66;

/** Where every bubble and face goes. Bubbles are as big as fits, and never overlap. */
export function layoutStage({ width, height, open, waiting, closed }: Input) {
  const bubbles: Partial<Record<Language, Circle>> = {};
  const people: Record<string, Circle> = {};

  const perRow = width < 640 ? 6 : 12;
  const small = Math.min(36, width / perRow / 2 - 3);
  const rows = Math.ceil(closed.length / perRow);
  const tray = rows * (small * 2 + 6);
  closed.forEach((language, i) => {
    const row = Math.floor(i / perRow);
    const inRow = Math.min(perRow, closed.length - row * perRow);
    bubbles[language] = {
      x: width / 2 + ((i % perRow) - (inRow - 1) / 2) * (small * 2 + 6),
      y: height - tray + small + row * (small * 2 + 6),
      r: small,
    };
  });

  const top = waiting.length > 0 ? (width < 640 ? 112 : 140) : 0;
  const waitingStep = Math.min(104, width / Math.max(1, waiting.length));
  waiting.forEach((id, i) => {
    people[id] = { x: width / 2 + (i - (waiting.length - 1) / 2) * waitingStep, y: top / 2 + 4, r: width < 640 ? 23 : 32 };
  });

  // Try every number of columns and keep the one with the biggest bubbles.
  const room = height - top - tray - (tray ? GAP : 0);
  const count = open.length;
  let best = { columns: 1, r: 0 };
  for (let columns = 1; columns <= count; columns++) {
    const r = Math.min(width / columns, room / Math.ceil(count / columns)) / 2 - GAP / 2;
    if (r > best.r) best = { columns, r: Math.min(r, 230) };
  }
  const { columns, r } = best;
  const lines = Math.ceil(count / columns);
  const stepX = Math.min(width / columns, r * 2 + 70);
  const stepY = Math.min(room / Math.max(1, lines), r * 2 + 40);
  open.forEach(({ language, people: inside }, i) => {
    const line = Math.floor(i / columns);
    const inLine = Math.min(columns, count - line * columns);
    // A single row alternates up and down when there is room, so it floats instead of lining up.
    const sway = lines === 1 && count > 1 ? Math.min(28, room / 2 - r) * (i % 2 ? 1 : -1) : 0;
    const x = width / 2 + ((i % columns) - (inLine - 1) / 2) * stepX;
    const y = top + room / 2 + (line - (lines - 1) / 2) * stepY + sway;
    bubbles[language] = { x, y, r };

    // Again the arrangement with the biggest faces. The language's name fills the top of the bubble,
    // so they share the 1.08 r below it.
    let [across, down, face, nameHeight] = [1, 1, 0, 0];
    for (let columns = 1; columns <= inside.length; columns++) {
      const rows = Math.ceil(inside.length / columns);
      const name = r < TINY ? 0 : rows > 1 && r < 120 ? 20 : 30; // under each face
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
