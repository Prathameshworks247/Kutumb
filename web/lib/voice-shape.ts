/** A voice as a shape: loudness by pitch (rows, low to high) as it goes round (columns), like clay on a potter's wheel. */
export const [TURNS, PITCHES] = [24, 8];
export const TURN_SECONDS = 8; // the shortest recording, so the shape is always complete

export const newClay = () => new Uint8Array(TURNS * PITCHES);

/** Presses a moment of sound into the clay. `sound` is an analyser's frequency data, 0 to 255. */
export function press(clay: Uint8Array, sound: Uint8Array, hertz: number, seconds: number, passed: number) {
  const column = Math.floor((seconds / TURN_SECONDS) * TURNS) % TURNS;
  for (let pitch = 0; pitch < PITCHES; pitch++) {
    const [low, high] = [pitch, pitch + 1].map((n) => 100 * 60 ** (n / PITCHES)); // 100 to 6,000 Hz
    const from = Math.floor(low / hertz);
    const band = sound.subarray(from, Math.max(from + 1, Math.ceil(high / hertz)));
    const loud = Math.max(0, Math.max(...band) - 70) * (1 + pitch * 0.12); // room noise stays out, and high sounds are always quieter
    const at = pitch * TURNS + column;
    clay[at] += (Math.min(255, loud) - clay[at]) * Math.min(1, passed * 9);
  }
}

/** The shape in 192 digits, as it is saved. The loudest part becomes 9, so a quiet microphone doesn't matter. */
export function fire(clay: Uint8Array) {
  const most = Math.max(...clay);
  return most < 30 ? null : Array.from(clay, (value) => Math.round((value / most) * 9)).join("");
}

export const isShape = (value: unknown): value is string => typeof value === "string" && /^[0-9]{192}$/.test(value);

export const toClay = (shape: string) => Uint8Array.from(shape, (digit) => Number(digit) * 28);

/** Every voice keeps one of these pairs, low and high, so relatives differ in colour as well as shape. */
export const SILKS = [["#c2185b", "#ffb3cf"], ["#00786f", "#a4e4d6"], ["#6a3fb5", "#e2c9ff"], ["#c98a12", "#ffe7ad"], ["#1f63b8", "#b5dcff"]] as const;
export const silkOf = (shape: string) => SILKS[[...shape].reduce((sum, digit, i) => (sum * 31 + Number(digit) + i) % 9973, 7) % SILKS.length];
