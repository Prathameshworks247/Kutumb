import { expect, test } from "vitest";
import { fire, isShape, newClay, PITCHES, press, silkOf, toClay, TURN_SECONDS, TURNS } from "./voice-shape";

const HERTZ = 48000 / 2048; // width of one analyser step

/** Speaks one steady pitch for a whole turn. */
function hum(pitch: number, loud = 200) {
  const clay = newClay();
  const sound = new Uint8Array(1024);
  sound[Math.round(pitch / HERTZ)] = loud;
  for (let time = 0; time < TURN_SECONDS; time += 1 / 60) press(clay, sound, HERTZ, time, 1 / 60);
  return clay;
}

test("different voices make different shapes, and all of the wheel is used", () => {
  const [low, high] = [fire(hum(130))!, fire(hum(3000))!];
  expect(isShape(low) && isShape(high)).toBe(true);
  expect(low).not.toBe(high);
  expect(low.slice(0, TURNS)).toBe("9".repeat(TURNS)); // the lowest row, all the way round
  expect(high.slice(0, TURNS)).toBe("0".repeat(TURNS));
  expect(toClay(low)).toHaveLength(TURNS * PITCHES);
  expect(silkOf(low)).toBe(silkOf(low));
});

test("a quiet microphone gives the same shape, and silence gives none", () => {
  expect(fire(hum(130, 130))).toBe(fire(hum(130, 250)));
  expect(fire(hum(130, 60))).toBeNull();
  expect(fire(newClay())).toBeNull();
  for (const bad of [null, "", "9".repeat(191), "x".repeat(192)]) expect(isShape(bad)).toBe(false);
});
