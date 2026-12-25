import { LANGUAGES } from "@/lib/languages";

export function LanguageSelect() {
  return (
    <select name="language" required className="rounded border p-3">
      {Object.entries(LANGUAGES).map(([code, { name, native }]) => (
        <option key={code} value={code}>{name === native ? name : `${native} (${name})`}</option>
      ))}
    </select>
  );
}
