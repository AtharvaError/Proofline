/* Every element of the website is made here (see jsxImportSource in vite.config.ts), so this one place can put Hindi
   on the screen. In English it does nothing. */
import { createElement as make } from 'react'
import * as R from 'react/jsx-runtime'
import { isHindi, lookUp } from './lang'

const SAID = ['title', 'aria-label', 'placeholder', 'sub', 'alt']
const simple = (x: unknown) => typeof x === 'string' || typeof x === 'number'
const words = (x: unknown) => (typeof x === 'string' ? lookUp(x) ?? x : x)

function hindi(type: unknown, props: Record<string, unknown>) {
  const next = { ...props }
  for (const k of SAID) if (typeof next[k] === 'string') next[k] = words(next[k])
  const c = next.children
  if (type === 'option' && next.value === undefined && simple(c)) next.value = c // the value must stay English
  if (typeof c === 'string') next.children = words(c)
  else if (Array.isArray(c)) {
    const parts = c.filter((x) => x != null && x !== false && x !== true && x !== '')
    const whole = parts.length > 1 && parts.every(simple) ? lookUp(parts.join('')) : null // "Page 1 of 9" is one sentence
    next.children = whole ? c.map((_, i) => (i ? null : whole)) : c.map(words)
  }
  if (Array.isArray(props.children) && !Array.isArray(next.children)) next.children = [next.children]
  return next
}
type Make = (type: never, props: never, key?: never) => unknown
const through = (make: Make): Make => (type, props, key) => make(type, isHindi() ? (hindi(type, props) as never) : props, key)
export const Fragment = R.Fragment
export const jsx = through(R.jsx as Make), jsxs = through(R.jsxs as Make), jsxDEV = through(R.jsx as Make)
/** Used by the compiler when a key follows spread attributes. Those elements have no children. */
export const createElement: typeof make = ((type: never, props: never) => make(type, isHindi() ? (hindi(type, props) as never) : props)) as never
