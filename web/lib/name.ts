export function isName(value: unknown): value is string {
  return typeof value === "string" && /^[\p{L}\p{M}\d][\p{L}\p{M}\d ._-]{0,29}$/u.test(value);
}

/** The first letter with its vowel sign, so मीरा gives मी and not म. */
export function firstLetter(name: string) {
  return [...new Intl.Segmenter().segment(name)][0]?.segment.toUpperCase();
}
