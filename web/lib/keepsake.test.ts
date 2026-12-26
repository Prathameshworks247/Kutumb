import { expect, test } from "vitest";
import { meet, newKeepsake, summary, weave } from "./keepsake";

test("a keepsake knows who spoke to whom, and holds none of the words", () => {
  const keepsake = newKeepsake("Patil");
  meet(keepsake, [{ identity: "a", name: "आई", bubble: "mr-IN" }, { identity: "r", name: "Rohan", bubble: "en-IN" }, { identity: "m", name: "Meera", bubble: undefined }]);
  weave(keepsake, "a", ["a", "r", "m", "stranger"], 40);
  weave(keepsake, "stranger", ["a"], 10);
  meet(keepsake, [{ identity: "r", name: "Rohan", bubble: "ta-IN" }]); // moved
  weave(keepsake, "r", ["a", "r"], 12);
  expect(keepsake.said).toEqual([{ from: "a", to: ["r", "m"], length: 40 }, { from: "r", to: ["a"], length: 12 }]);
  keepsake.ended = keepsake.began + 4 * 60_000;
  expect(summary(keepsake)).toEqual(["4 minutes together", "2 things said in 3 languages"]);
  expect(summary({ ...keepsake, ended: keepsake.began, said: [keepsake.said[0]], languages: ["en-IN"] })).toEqual(["1 minute together", "1 thing said in 1 language"]);
});
