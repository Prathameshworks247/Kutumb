import { expect, test } from "vitest";
import { subtitles } from "./subtitles";

test("long speech becomes short pieces, with every word kept in order", () => {
  const hindi = "नमस्ते। मैं घर पर हूँ और आज मौसम बहुत अच्छा है। सुबह मैंने चाय बनाई और फिर बाज़ार से ताज़ी सब्ज़ियाँ ले आई। शाम को हम सब मिलकर खाना खाएँगे।";
  const rambling = "and then we walked ".repeat(20).trim();
  for (const text of [hindi, rambling, "Hello! How are you?", "ok"]) {
    const parts = subtitles(text);
    expect(parts.join(" ")).toBe(text);
    for (const part of parts) expect(part.length).toBeLessThanOrEqual(75);
  }
  expect(subtitles(hindi)).toHaveLength(3);
  expect(subtitles("Hello! How are you?")).toHaveLength(1);
  expect(subtitles("")).toEqual([""]);
});
