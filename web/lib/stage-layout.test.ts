import { expect, test } from "vitest";
import { type Language, LANGUAGES } from "./languages";
import { bubbleAt, layoutStage } from "./stage-layout";

const all = Object.keys(LANGUAGES) as Language[];

test("on phones and laptops, with any split of six people, nothing overlaps or leaves the stage", () => {
  for (const [width, height] of [[360, 460], [390, 560], [820, 700], [1440, 640]]) {
    for (let bubbles = 0; bubbles <= 6; bubbles++) {
      for (const waiting of [0, Math.min(2, 6 - bubbles)]) {
        const open = all.slice(0, bubbles).map((language, i) => ({
          language,
          people: i === 0 ? Array.from({ length: 7 - bubbles - waiting }, (_, n) => `first${n}`) : [`p${i}`],
        }));
        const stage = layoutStage({ width, height, open, waiting: ["w1", "w2"].slice(0, waiting), closed: all.slice(bubbles) });
        const circles = Object.values(stage.bubbles);
        expect(circles).toHaveLength(12);
        circles.forEach((a, i) => {
          expect(a.r).toBeGreaterThan(20);
          expect(Math.min(a.x - a.r, a.y - a.r, width - a.x - a.r, height - a.y - a.r)).toBeGreaterThanOrEqual(-0.5);
          for (const b of circles.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(a.r + b.r);
        });
        for (const { language, people } of open) {
          for (const id of people) {
            const { x, y, r } = stage.people[id];
            const home = stage.bubbles[language]!;
            expect(r).toBeGreaterThan(11); // big enough to touch
            expect(Math.hypot(x - home.x, y - home.y) + r).toBeLessThan(home.r);
            expect(y - r).toBeGreaterThan(home.y - home.r * 0.32); // clear of the name
            expect(bubbleAt(stage.bubbles, x, y)).toBe(language);
          }
        }
      }
    }
  }
});
