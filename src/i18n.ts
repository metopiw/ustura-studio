export type Language = "tr" | "en";

export const ui = (language: Language, turkish: string, english: string) =>
  language === "en" ? english : turkish;

export const locale = (language: Language) => language === "en" ? "en-US" : "tr-TR";
