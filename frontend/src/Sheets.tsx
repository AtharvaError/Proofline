import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'
import { count, type RuleStats, type State } from './api'

export const SORT: Record<string, string> = { F2a: '&sort=window', F2b: '&sort=window', F3: '&sort=gap' }
const PLAIN: Record<State, string> = { TRIGGERED: 'triggered', NOT_TRIGGERED: 'not triggered', CANNOT_COMPUTE: 'cannot compute' }
export type Views = Record<string, { n: number; name: string; to: string; colour: number }[]>

/** What each view shows: number, words, link, colour. */
export const viewsOf = (tenders: number, indicators: RuleStats[]): Views => Object.fromEntries([
  ['all', [{ n: tenders, name: '', to: '', colour: 0 }]],
  ...indicators.map((x) => [x.code, (Object.keys(PLAIN) as State[]).map((s, i) => ({ n: x.counts[s], name: PLAIN[s], to: `/tenders?indicator=${x.code}&indicator_state=${s}${s === 'TRIGGERED' ? SORT[x.code] ?? '' : ''}`, colour: i + 1 }))]),
])

/** One sheet stands for this many tenders. A group is rounded up, so a small group is never invisible. */
export const EACH = 100
const COLOUR = ['#8b95d6', '#f0705c', '#7f8ff0', '#4a5190', '#e5ad45'] // all, triggered, not triggered, cannot compute, sources disagree: soft on purpose
const TALL = 1.3 // height of a sheet against its width
const sheets = (n: number) => Math.ceil(n / EACH)
const wide = (n: number) => Math.ceil(Math.sqrt(sheets(n) * TALL)) // columns that make a stack about square

/** The tenders as sheets of paper that lie still, and glide into one stack for each group of the chosen view. */
export default function Sheets({ view, views, className }: { view: string; views: Views; className: string }) {
  const [box, setBox] = useState({ w: 0, h: 0 })
  const stage = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = stage.current!
    const look = () => setBox({ w: el.clientWidth, h: el.clientHeight })
    look()
    if (!('ResizeObserver' in window)) return
    const eye = new ResizeObserver(look)
    eye.observe(el)
    return () => eye.disconnect()
  }, [])
  const slot = Math.min(150, box.w / 3.4), room = box.h - 88 // room above the figures
  /** One sheet size for every view, so the same number of tenders always covers the same area. */
  const size = useMemo(() => {
    let s = 24
    const fits = () => Object.values(views).every((v) => v.reduce((a, g) => a + Math.max(slot, wide(g.n) * s) + 12, 0) <= box.w && v.every((g) => Math.ceil(sheets(g.n) / wide(g.n)) * s * TALL <= room))
    while (s > 3 && !fits()) s *= 0.96
    return s
  }, [views, box.w, room, slot])
  const most = useMemo(() => Math.max(...Object.values(views).map((v) => v.reduce((a, g) => a + sheets(g.n), 0))), [views])

  const now = views[view], widths = now.map((g) => (view === 'all' ? box.w : Math.max(slot, wide(g.n) * size)))
  const space = (box.w - widths.reduce((a, x) => a + x, 0)) / (now.length + 1)
  let edge = 0
  const middle = now.map((_, i) => { edge += space + widths[i]; return edge - widths[i] / 2 })
  const places = box.w ? now.flatMap((g, i) => {
    const n = sheets(g.n)
    if (view === 'all') { // spread out over the whole stage
      const W = box.w * 0.94, H = box.h - 32, columns = Math.max(1, Math.round(Math.sqrt((n * W * TALL) / H))), rows = Math.ceil(n / columns)
      return Array.from({ length: n }, (_, k) => ({ x: (box.w - W) / 2 + ((k % columns) + 0.5) * (W / columns) - size * 0.41, y: 16 + (Math.floor(k / columns) + 0.5) * (H / rows) - size * TALL * 0.42, colour: COLOUR[0] }))
    }
    const columns = Math.min(n, wide(g.n))
    return Array.from({ length: n }, (_, k) => ({ x: middle[i] + ((k % columns) - columns / 2) * size, y: room - (Math.floor(k / columns) + 1) * size * TALL, colour: COLOUR[g.colour] }))
  }) : []
  return (
    <div ref={stage} className={`relative ${className}`}>
      <div aria-hidden className="mark">{places.length > 0 && Array.from({ length: most }, (_, k) => { const p = places[k] ?? places[places.length - 1]
        return <i key={k} className="sheet a-pop absolute left-0 top-0 rounded-[2px]" style={{ width: size * 0.82, height: size * TALL * 0.84, translate: `${p.x}px ${p.y}px`, background: p.colour, animationDelay: `${k * 1.2}ms`, transitionDelay: `${(k * 37) % 260}ms` }} /> })}</div>
      {view !== 'all' && box.w > 0 && now.map((g, i) => { const text = <><b className="block font-head text-2xl font-bold leading-none sm:text-4xl">{count(g.n)}</b><span className="text-sm">{g.name}</span></>
        return <div key={view + i} className="step absolute bottom-3 w-28 -translate-x-1/2 text-center sm:w-36" style={{ left: middle[i] }}>{g.to ? <Link to={g.to} className="block rounded-lg py-1 hover:bg-white/10">{text}</Link> : text}</div> })}
    </div>
  )
}
