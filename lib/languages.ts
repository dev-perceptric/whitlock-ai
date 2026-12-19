// Languages Whitlock can translate into. Safe to use in the browser.

export const LANGUAGES: Record<string, string> = {
  en: "English",
  fr: "French",
  de: "German",
  es: "Spanish",
  it: "Italian",
  pt: "Portuguese",
  nl: "Dutch",
  ja: "Japanese",
  zh: "Chinese",
};
export type Language = keyof typeof LANGUAGES;
export const isLanguage = (v: unknown): v is Language => typeof v === "string" && Object.hasOwn(LANGUAGES, v);
