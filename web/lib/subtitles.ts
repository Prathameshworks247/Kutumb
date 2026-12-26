const LONGEST = 75;

/** Splits speech into pieces that fit on the caption line: whole sentences, or parts of very long ones. */
export function subtitles(text: string): string[] {
  const parts: string[] = [];
  for (const { segment } of new Intl.Segmenter(undefined, { granularity: "sentence" }).segment(text)) {
    let line = "";
    for (const word of segment.trim().split(/\s+/)) {
      if (line && line.length + word.length >= LONGEST) {
        parts.push(line);
        line = "";
      }
      line += (line && " ") + word;
    }
    // Keep a short sentence such as "Hello!" with the next one.
    const before = parts.at(-1);
    if (before && before.length < 15 && before.length + line.length < LONGEST) parts[parts.length - 1] = `${before} ${line}`;
    else if (line) parts.push(line);
  }
  return parts.length ? parts : [text];
}
