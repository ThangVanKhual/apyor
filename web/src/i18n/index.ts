import { en } from './en';
import { my } from './my';
export type { Messages } from './en';

export type Language = 'en' | 'my';

export const messages = {
  en,
  my,
};

const LANGUAGE_STORAGE_KEY = 'books-friends-language';

export function getInitialLanguage(): Language {
  if (typeof window === 'undefined') {
    return 'en';
  }
  const storedLanguage = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
  if (storedLanguage === 'en' || storedLanguage === 'my') {
    return storedLanguage;
  }
  return 'en';
}

export function persistLanguage(language: Language) {
  if (typeof window === 'undefined') {
    return;
  }
  window.localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
}
