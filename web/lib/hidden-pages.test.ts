import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

// Next keeps the page you left in the document, hidden. A rule that reacts to it breaks the page you are on.
test("page-wide styles ignore pages that are hidden", () => {
  const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
  const pageWide = css.match(/\b(?:body|main):has\(\.[^{]*\{/g)!;
  expect(pageWide.length).toBeGreaterThan(5);
  expect(pageWide.filter((rule) => !/^\w+:has\(\.[\w-]+:not\(\[style\*="display: none"\]/.test(rule))).toEqual([]);
});
