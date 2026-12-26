import { expect, test } from "vitest";
import { HOMETOWNS, hometownOnMap, isInIndia, MAP } from "./india";

test("the outline holds India, and none of its neighbours' cities", () => {
  const inside = { Gilgit: [74.3, 35.9], Skardu: [75.6, 35.3], Muzaffarabad: [73.6, 34.3], "Aksai Chin": [79.4, 35.1], Leh: [77.6, 34.2], Tawang: [91.9, 27.55], Jaisalmer: [70.9, 26.9], Kanyakumari: [77.55, 8.15], Nagpur: [79.1, 21.1] };
  const outside = { Lahore: [74.2, 31.5], Islamabad: [73.05, 33.7], Karachi: [67, 24.9], Kathmandu: [85.3, 27.7], Thimphu: [89.6, 27.5], Dhaka: [90.4, 23.8], Colombo: [79.9, 6.9], Jaffna: [80, 9.7], Mandalay: [96.1, 22] };
  for (const [name, [x, y]] of Object.entries(inside)) expect(isInIndia(x, y), name).toBe(true);
  for (const [name, [x, y]] of Object.entries(outside)) expect(isInIndia(x, y), name).toBe(false);
});

test("every hometown is on the map, under one name", () => {
  const towns = Object.values(HOMETOWNS).flatMap(Object.keys);
  expect(new Set(towns).size).toBe(towns.length);
  expect(Object.keys(HOMETOWNS)).toHaveLength(36); // 28 states and 8 union territories
  for (const town of towns) {
    const { x, y } = hometownOnMap(town)!;
    expect(x > 0 && x < MAP.width && y > 0 && y < MAP.height, town).toBe(true);
  }
  expect(hometownOnMap("Atlantis")).toBeUndefined();
  expect(hometownOnMap(null)).toBeUndefined();
});
