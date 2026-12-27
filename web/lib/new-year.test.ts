import { expect, test } from "vitest";
import { countdown, newYearAt } from "./new-year";

const at = (time: string) => newYearAt(new Date(`${time}+05:30`));
const says = (time: string) => countdown(at(time)!);

test("New Year runs from 26 December to 5 January, by the clock in India", () => {
  expect(at("2026-12-25T23:59:59")).toBeNull();
  expect(at("2026-12-26T00:00:00")?.year).toBe(2027);
  expect(at("2027-01-05T23:59:59")?.year).toBe(2027);
  expect(at("2027-01-06T00:00:00")).toBeNull();
  expect(at("2027-06-01T12:00:00")).toBeNull();
});

test("it counts down to midnight", () => {
  expect(says("2026-12-27T17:00:00")).toBe("2027 is 4 days away");
  expect(says("2026-12-30T23:00:00")).toBe("2027 is 1 day away");
  expect(says("2026-12-31T20:30:00")).toBe("2027 is 3 hours away");
  expect(says("2026-12-31T23:00:01")).toBe("2027 in 59:59");
  expect(says("2026-12-31T23:59:51")).toBe("2027 in 0:09");
  expect(says("2027-01-01T00:00:00")).toBe("Happy 2027");
});
