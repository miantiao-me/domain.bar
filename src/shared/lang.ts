export type Lang = "zh" | "en";

export interface Env {
  inputs: Record<string, unknown>;
}

function isZhLocale(locale: string): boolean {
  return /^zh(?:$|[-_](?:hans|cn|sg)(?:[-_]|$))/i.test(locale.trim());
}

function detectInitialLanguage(): Lang {
  try {
    const nav = globalThis.navigator as
      | { languages?: readonly string[]; language?: string }
      | undefined;
    const candidates = nav?.languages?.length ? nav.languages : nav?.language ? [nav.language] : [];
    for (const locale of candidates) {
      if (typeof locale === "string" && locale.trim()) {
        return isZhLocale(locale) ? "zh" : "en";
      }
    }
  } catch {
    // Ignore hosts without navigator locale metadata.
  }
  return "en";
}

let appLanguage: Lang = detectInitialLanguage();

export async function initLanguage(): Promise<void> {
  try {
    if (await $metrix.caniuse?.("app.locale")) {
      const locale = await $metrix.system("app.locale");
      const next: Lang = typeof locale === "string" && isZhLocale(locale) ? "zh" : "en";
      if (next !== appLanguage) {
        appLanguage = next;
        $metrix.invalidate();
      }
    }
  } catch {
    // Keep the pre-warmed language when host locale lookup fails.
  }
}

export function langOf(env: Env): Lang {
  const language = env.inputs.lang;
  return language === "zh" || language === "en" ? language : appLanguage;
}

export function t(lang: Lang, zh: string, en: string): string {
  return lang === "zh" ? zh : en;
}
