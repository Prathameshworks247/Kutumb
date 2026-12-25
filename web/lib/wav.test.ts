import { expect, test } from "vitest";
import { toWav } from "./wav";

test("writes a WAV header and clamps loud samples instead of wrapping them", async () => {
  const view = new DataView(await toWav(new Float32Array([0, 1.5, -1.5])).arrayBuffer());
  expect(view.byteLength).toBe(50);
  expect(view.getUint32(24, true)).toBe(24000);
  expect(view.getUint32(40, true)).toBe(6);
  expect([44, 46, 48].map((at) => view.getInt16(at, true))).toEqual([0, 32767, -32767]);
});
