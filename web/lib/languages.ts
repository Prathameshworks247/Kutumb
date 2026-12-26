// The 12 languages voice cloning supports. agent/sarvam.py has the same list.
export const LANGUAGES = {
  "en-IN": { name: "English", native: "English" },
  "hi-IN": { name: "Hindi", native: "हिन्दी" },
  "mr-IN": { name: "Marathi", native: "मराठी" },
  "bn-IN": { name: "Bengali", native: "বাংলা" },
  "ta-IN": { name: "Tamil", native: "தமிழ்" },
  "te-IN": { name: "Telugu", native: "తెలుగు" },
  "kn-IN": { name: "Kannada", native: "ಕನ್ನಡ" },
  "ml-IN": { name: "Malayalam", native: "മലയാളം" },
  "gu-IN": { name: "Gujarati", native: "ગુજરાતી" },
  "pa-IN": { name: "Punjabi", native: "ਪੰਜਾਬੀ" },
  "od-IN": { name: "Odia", native: "ଓଡ଼ିଆ" },
  "as-IN": { name: "Assamese", native: "অসমীয়া" },
} as const;

export type Language = keyof typeof LANGUAGES;

/**
 * Twelve hues, one per language; globals.css turns --hue into colours. They skip 45 to 110, which goes brown
 * when dark, and jump about so that languages next to each other in the list look different.
 */
export function languageHue(language: Language) {
  return 115 + ((Object.keys(LANGUAGES).indexOf(language) * 5 + 6) % 12) * 25;
}

export function isLanguage(value: unknown): value is Language {
  return typeof value === "string" && Object.hasOwn(LANGUAGES, value);
}
