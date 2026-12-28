/* For the Hindi test only: every English text the pages can show, read from their source code. */
import { readdirSync, readFileSync } from 'node:fs'
import { parseSync } from 'vite'

type Node = { type: string; start: number; [k: string]: any }
export type Text = { whole: string; parts: string[]; line: number }
const SAID = ['title', 'aria-label', 'placeholder', 'sub', 'alt', 'label', 'note']
const clean = (s: string) => s.replace(/\s*\n\s*/g, ' ')
const wordy = (s: string) => /[A-Za-z]{2}/.test(s.replace(/\{\d\}/g, ''))

/** Texts of one page. A text with values in it is given as "Page {0} of {1}", with its separate parts. */
export function textsOf(file: string): Text[] {
  const code = readFileSync(file, 'utf8'), out: Text[] = []
  const add = (whole: string, parts: string[], at: Node) => {
    const kept = parts.map((p) => p.trim()).filter(wordy)
    if (kept.length) out.push({ whole: whole.trim(), parts: kept, line: code.slice(0, at.start).split('\n').length })
  }
  /** The texts an expression can turn into: a ? 'one' : 'two' gives both. */
  const branches = (e: Node | null): void => {
    if (e?.type === 'Literal' && typeof e.value === 'string') add(e.value, [e.value], e)
    else if (e?.type === 'TemplateLiteral') { const t = e.quasis.map((q: Node, i: number) => (i ? `{${i - 1}}` : '') + q.value.cooked).join(''); add(t, [t], e) }
    else if (e?.type === 'ConditionalExpression') { branches(e.consequent); branches(e.alternate) }
    else if (e?.type === 'LogicalExpression') { branches(e.right); if (e.operator !== '&&') branches(e.left) }
  }
  const hasTag = (n: unknown): boolean => !!n && typeof n === 'object' && (/^JSX(Element|Fragment)$/.test((n as Node).type) || Object.values(n).some(hasTag))
  const visit = (n: unknown): void => {
    if (Array.isArray(n)) return n.forEach(visit)
    if (!n || typeof n !== 'object') return
    const x = n as Node
    if (x.type === 'JSXElement' || x.type === 'JSXFragment') {
      const kids: Node[] = x.children.filter((k: Node) => !(k.type === 'JSXText' && !k.value.trim() && k.value.includes('\n')))
      const texts = kids.filter((k) => k.type === 'JSXText').map((k) => clean(k.value))
      let gap = 0
      const simple = kids.every((k) => k.type === 'JSXText' || (k.type === 'JSXExpressionContainer' && !hasTag(k)))
      if (texts.length) add(simple ? kids.map((k) => (k.type === 'JSXText' ? clean(k.value) : `{${gap++}}`)).join('') : '', texts, x)
      for (const k of kids) if (k.type === 'JSXExpressionContainer') branches(k.expression)
    } else if (x.type === 'JSXAttribute' && x.value && SAID.includes(x.name.name)) branches(x.value.type === 'JSXExpressionContainer' ? x.value.expression : x.value)
    Object.values(x).forEach(visit)
  }
  visit(parseSync(file, code).program)
  return out
}
export const pages = () => readdirSync('src').filter((f) => f.endsWith('.tsx') && !f.includes('test')).map((f) => `src/${f}`)
