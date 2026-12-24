import { expect, test } from "vitest";
import { shouldHear } from "./should-hear";

const agent = { identity: "agent-1", bubble: undefined, isAgent: true };
const aai = { identity: "aai", bubble: "mr-IN", isAgent: false };
const rohan = { identity: "rohan", bubble: "en-IN" };
const meera = { identity: "meera", bubble: "mr-IN" };
const waiting = { identity: "new", bubble: "waiting" };

test("same bubble hears the real voice and no translation", () => {
  expect(shouldHear(meera, aai, "mic")).toBe(true);
  expect(shouldHear(meera, agent, "tr:aai:en-IN")).toBe(false);
});

test("another bubble hears only the translation into its language", () => {
  expect(shouldHear(rohan, aai, "mic")).toBe(false);
  expect(shouldHear(rohan, agent, "tr:aai:en-IN")).toBe(true);
  expect(shouldHear(rohan, agent, "tr:aai:hi-IN")).toBe(false);
});

test("the waiting area hears real voices only", () => {
  expect(shouldHear(waiting, aai, "mic")).toBe(true);
  expect(shouldHear(waiting, agent, "tr:aai:en-IN")).toBe(false);
});

test("nobody hears their own translation, even after moving into its bubble", () => {
  expect(shouldHear({ identity: "aai", bubble: "en-IN" }, agent, "tr:aai:en-IN")).toBe(false);
});
