import { expect, test } from "vitest";
import { hourInIndia, skyAt } from "./sky";
import { elevation, terrainDots } from "./terrain";

test("the sky follows the time in India", () => {
  expect(hourInIndia(new Date("2026-12-26T18:30:00Z"))).toBeCloseTo(0);
  expect(hourInIndia(new Date("2026-12-26T06:30:00Z"))).toBeCloseTo(12);
  expect(skyAt(1).night).toBe(1);
  expect(skyAt(12).night).toBe(0);
  for (let hour = 0; hour <= 24; hour += 0.25) {
    const { land, sun, top } = skyAt(hour);
    for (const value of [...land, ...sun]) expect(Number.isFinite(value), `at ${hour}`).toBe(true);
    expect(top).toMatch(/^rgb\(\d+ \d+ \d+\)$/);
  }
  expect(skyAt(9).sun[0]).toBeGreaterThan(0); // morning light from the east
  expect(skyAt(15).sun[0]).toBeLessThan(0);
});

test("mountains are high, plains are flat, and phones can draw the dots", () => {
  expect(elevation(77.6, 34.6)).toBeGreaterThan(3);
  expect(elevation(80.9, 26.8)).toBeLessThan(0.3);
  const { positions, normals } = terrainDots(0.3);
  expect(normals).toHaveLength(positions.length);
  expect(positions.length / 3).toBeGreaterThan(2500);
  expect(positions.length / 3).toBeLessThan(6000);
});
