import { expect, test } from "vitest";
import { toPhone } from "./phone";

test("accepts the ways people write Indian and foreign numbers", () => {
  for (const typed of ["98765 43210", "098765-43210", "+91 98765 43210"]) expect(toPhone(typed)).toBe("+919876543210");
  expect(toPhone("+1 (415) 555-0123")).toBe("+14155550123");
});

test("rejects things that can't be a phone number", () => {
  for (const typed of ["", "12345", "1234567890", "+0123456789", "98765abcde"]) expect(toPhone(typed)).toBeNull();
});
