import { createContext, useContext } from 'react'
import { FR } from './i18n-fr.js'

// The app is written in English. In French mode, each English sentence is looked up in FR.
// Use t('Text') or t('{n} new jobs', { n: 3 }). Missing translations fall back to English.

export const LANGS = ['en', 'fr']

export function startLang(saved) {
  if (saved === 'en' || saved === 'fr') return saved
  try {
    return navigator.language?.toLowerCase().startsWith('fr') ? 'fr' : 'en'
  } catch {
    return 'en'
  }
}

export function translate(lang, text, vars) {
  let out = lang === 'fr' ? FR[text] ?? text : text
  if (vars) out = out.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m))
  return out
}

export const LangContext = createContext('en')

export function useLang() {
  return useContext(LangContext)
}

export function useT() {
  const lang = useContext(LangContext)
  return (text, vars) => translate(lang, text, vars)
}

// "1 job" / "3 jobs" in either language.
export function plural(t, n, one, many) {
  return t(n === 1 ? one : many, { n })
}
