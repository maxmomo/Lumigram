import fr from './fr.json';
import en from './en.json';

export type Lang = 'fr' | 'en';
export type Key = keyof typeof fr;
export const DICTS: Record<Lang, Record<string, string>> = { fr, en };

let current: Lang = 'en';

/** French if the device is in French, English otherwise. */
export function detectLang(languages: readonly string[] = typeof navigator !== 'undefined' ? navigator.languages ?? [navigator.language] : []): Lang {
  const first = (languages[0] ?? 'en').toLowerCase();
  return first.startsWith('fr') ? 'fr' : 'en';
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
