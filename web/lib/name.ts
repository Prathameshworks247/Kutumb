export function isName(value: unknown): value is string {
  return typeof value === "string" && /^[\p{L}\p{M}\d][\p{L}\p{M}\d ._-]{0,29}$/u.test(value);
}
