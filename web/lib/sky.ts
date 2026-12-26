type Colour = [red: number, green: number, blue: number];
export type Sky = { top: string; bottom: string; land: Colour; peak: Colour; sun: Colour; /** 0 by day, 1 at night */ night: number };

const look = (top: string, bottom: string, land: string, peak: string, night: number) => ({ top, bottom, land, peak, night });
const NIGHT = look("#0b0d24", "#2a2f66", "#46509c", "#c9d3ff", 1);
const EDGE = look("#3a3a7c", "#ff9a5c", "#5a4f94", "#ffe0c2", 0.75); // sunrise and sunset
const DAY = look("#c3cdff", "#fcfcfd", "#7f8bd6", "#38448f", 0);
const TIMES = [[0, NIGHT], [5, NIGHT], [6.1, EDGE], [7.6, DAY], [16.8, DAY], [18.3, EDGE], [19.6, NIGHT], [24, NIGHT]] as const;

const parse = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as Colour;

/** The hour in India, 0 to 24, wherever you are. */
export function hourInIndia(now: Date) {
  return ((now.getTime() / 3_600_000 + 5.5) % 24 + 24) % 24;
}

/** How India looks at that hour. */
export function skyAt(hour: number): Sky {
  const next = Math.max(1, TIMES.findIndex(([time]) => time >= hour));
  const [[start, from], [end, to]] = [TIMES[next - 1], TIMES[next]];
  const share = (hour - start) / (end - start);
  const mix = (a: string, b: string) => parse(a).map((value, i) => value + (parse(b)[i] - value) * share) as Colour;
  const css = (colour: Colour) => `rgb(${colour.map((value) => Math.round(value * 255)).join(" ")})`;
  // The sun crosses from east to west by day. At night the moon does.
  const turn = ((((hour + 18) % 12) / 12) * 2 - 1) * -1.1;
  return {
    top: css(mix(from.top, to.top)),
    bottom: css(mix(from.bottom, to.bottom)),
    land: mix(from.land, to.land),
    peak: mix(from.peak, to.peak),
    sun: [Math.sin(turn), Math.cos(turn), 0.45],
    night: from.night + (to.night - from.night) * share,
  };
}
