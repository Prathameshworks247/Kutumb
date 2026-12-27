import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { glsl, PALETTE } from "./palette";

test("canvases and pages use the same colours", () => {
  const css = readFileSync(`${import.meta.dirname}/../app/globals.css`, "utf8");
  for (const [name, hex] of Object.entries(PALETTE)) expect(css).toContain(`--color-${name}: ${hex};`);
  expect(glsl("#ff8000")).toBe("vec3(1.000, 0.502, 0.000)");
});
