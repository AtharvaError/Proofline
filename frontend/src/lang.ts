import { useSyncExternalStore } from 'react'
import baseWords from './hi.json'
import investigationWords from './hi-investigations.json'
const words = { ...baseWords, ...investigationWords }

/* English is written in the pages. Hindi comes from one dictionary, hi.json, with no translation service.
   A key may hold gaps: {0} is any text and {0#} is a number. Text caught by a gap is looked up too.
   Anything that is not in the dictionary, such as a tender's title, stays as the source wrote it. */
export type Lang = 'en' | 'hi'
let lang: Lang = 'en'
try { if (localStorage.getItem('lang') === 'hi') lang = 'hi' } catch { /* storage can be blocked */ }
document.documentElement.lang = lang

const plain = new Map<string, string>(), gaps: [RegExp, string, string[]][] = []
for (const [en, hi] of Object.entries(words as Record<string, string>)) {
  const names = [...en.matchAll(/\{(\d)#?\}/g)].map((m) => m[1])
  if (!names.length) plain.set(en, hi)
  else gaps.push([new RegExp(`^${en.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{\d#\}/g, '([₹]?[\\d,.]+%?)').replace(/\{\d\}/g, '(.+?)')}$`, 's'), hi, names])
}
const seen = new Map<string, string>()

/** Hindi for a text, or null when the dictionary does not have it. */
export function lookUp(text: string): string | null {
  const core = text.trim()
  if (!core || !/[A-Za-z]/.test(core)) return null
  let found = seen.get(core) ?? plain.get(core)
  if (found === undefined) for (const [test, hi, names] of gaps) {
    const m = test.exec(core)
    if (m) { found = hi.replace(/\{(\d)#?\}/g, (_, n) => { const part = m[names.indexOf(n) + 1]; return lookUp(part) ?? part }); break }
  }
  if (found === undefined) { // "Name: anything", when the name is known
    const m = /^([^:]{2,60}): (.+)$/s.exec(core), name = m && plain.get(m[1])
    if (name) found = `${name}: ${lookUp(m[2]) ?? m[2]}`
  }
  if (found === undefined) { // several sentences: Hindi only if the dictionary has every one of them
    const cuts = [...core.matchAll(/[.?!] (?=[A-Z\d₹])/g)].map((m) => m.index + 1)
    for (const c of cuts) {
      const first = lookUp(core.slice(0, c)), rest = first && lookUp(core.slice(c + 1))
      if (first && rest) { found = `${first} ${rest}`; break }
    }
  }
  if (found === undefined) return null
  if (seen.size < 5000) seen.set(core, found)
  return text.replace(core, () => found!)
}
export const tr = (text: string) => (lang === 'hi' ? lookUp(text) ?? text : text)
export const isHindi = () => lang === 'hi'

export function setLang(next: Lang) {
  lang = next
  document.documentElement.lang = next
  try { localStorage.setItem('lang', next) } catch { /* then it lasts until the page is closed */ }
  window.dispatchEvent(new Event('langchange'))
}
export const useLang = () => useSyncExternalStore((f) => { window.addEventListener('langchange', f); return () => window.removeEventListener('langchange', f) }, () => lang)
