import fr from './fr.json';
import en from './en.json';
import de from './de.json';
import es from './es.json';
import it from './it.json';
import pt from './pt.json';

/**
 * To add a language: create src/i18n/<code>.json with the same keys as fr.json (tests check it),
 * then add it here and in LANG_NAMES. Missing keys fall back to English.
 */
export type Lang = 'fr' | 'en' | 'de' | 'es' | 'it' | 'pt';
export type Key = keyof typeof fr;
export const DICTS: Record<Lang, Record<string, string>> = { fr, en, de, es, it, pt };
/** Each language in its own name, in the order of the settings row. */
export const LANG_NAMES: Record<Lang, string> = { fr: 'Français', en: 'English', de: 'Deutsch', es: 'Español', it: 'Italiano', pt: 'Português' };
export const LANGS = Object.keys(DICTS) as Lang[];
export const isLang = (v: unknown): v is Lang => typeof v === 'string' && v in DICTS;

let current: Lang = 'en';

/** The device language when the game has it, English otherwise. */
export function detectLang(languages: readonly string[] = typeof navigator !== 'undefined' ? navigator.languages ?? [navigator.language] : []): Lang {
  for (const l of languages) {
    const code = l.toLowerCase().split('-')[0];
    if (isLang(code)) return code;
  }
  return 'en';
}

export function setLang(l: Lang): void {
  current = l;
  if (typeof document !== 'undefined') document.documentElement.lang = l;
}

export const getLang = (): Lang => current;

/** Translate a key; `{name}` placeholders are replaced from params. */
export function t(key: Key, params?: Record<string, string | number>): string {
  let s = DICTS[current][key] ?? DICTS.en[key] ?? key;
  if (params) for (const [k, v] of Object.entries(params)) s = s.replace(`{${k}}`, String(v));
  return s;
}

/** Fill every [data-i18n] element under root (text) and [data-i18n-aria] (aria-label). */
export function translateDom(root: ParentNode = document): void {
  root.querySelectorAll<HTMLElement>('[data-i18n]').forEach((el) => {
    el.textContent = t(el.dataset.i18n as Key);
  });
  root.querySelectorAll<HTMLElement>('[data-i18n-aria]').forEach((el) => {
    el.setAttribute('aria-label', t(el.dataset.i18nAria as Key));
  });
}
