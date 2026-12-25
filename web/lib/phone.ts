/** Turns what people type into +<country><number>. Ten digits means India. Null if it can't be a phone number. */
export function toPhone(typed: string): string | null {
  const text = typed.replace(/[\s().-]/g, "");
  if (/^0?[6-9]\d{9}$/.test(text)) return `+91${text.slice(-10)}`;
  return /^\+[1-9]\d{7,14}$/.test(text) ? text : null;
}
