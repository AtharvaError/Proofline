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

/** One paper stands for this many tenders. A group is rounded up, so a small group is never invisible. */
export const EACH = 200
/** A written page with a folded corner, as an image so that hundreds of them stay light. */
const page = (paper: string, ink: string) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 26"><path d="M1.5 1h11.5l5.5 5.5v18.5h-17z" fill="${paper}" stroke="${ink}" stroke-width="1.4" stroke-linejoin="round"/><path d="M13 1v5.5h5.5" fill="#fff" stroke="${ink}" stroke-width="1.2" stroke-linejoin="round"/><path d="M5 11h10M5 15h10M5 19h6" stroke="${ink}" stroke-width="1.5" stroke-linecap="round"/></svg>`)}")`
const PAPER = [page('#ffffff', '#6f93a7'), page('#f7b9ab', '#c03f28'), page('#b9d9ec', '#2f77a4'), page('#dfe7ec', '#8299a7'), page('#fbdd9f', '#b97a0c')] // all, triggered, not triggered, cannot compute, sources disagree
const TRAY = ['', '#c03f28', '#2f77a4', '#8299a7', '#b97a0c']
const TALL = 1.3 // height of a paper against its width
const sheets = (n: number) => Math.ceil(n / EACH)
const wide = (n: number) => Math.ceil(Math.sqrt(sheets(n) * TALL)) // columns that make a stack about square

/** The tenders as papers that lie still on the desk, and glide into one tray for each group of the chosen view. */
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
  const slot = Math.min(150, box.w / 3.4), room = box.h - 96 // room above the figures
  /** One sheet size for every view, so the same number of tenders always covers the same area. */
  const size = useMemo(() => {
    let s = 34
    const fits = () => Object.values(views).every((v) => v.reduce((a, g) => a + Math.max(slot, wide(g.n) * s + 20) + 14, 0) <= box.w && v.every((g) => Math.ceil(sheets(g.n) / wide(g.n)) * s * TALL <= room))
    while (s > 3 && !fits()) s *= 0.96
    return s
  }, [views, box.w, room, slot])
  const most = useMemo(() => Math.max(...Object.values(views).map((v) => v.reduce((a, g) => a + sheets(g.n), 0))), [views])

  const now = views[view], widths = now.map((g) => (view === 'all' ? box.w : Math.max(slot, wide(g.n) * size + 20)))
  const space = (box.w - widths.reduce((a, x) => a + x, 0)) / (now.length + 1)
  let edge = 0
  const middle = now.map((_, i) => { edge += space + widths[i]; return edge - widths[i] / 2 })
  const places = box.w ? now.flatMap((g, i) => {
    const n = sheets(g.n)
    if (view === 'all') { // spread out over the whole stage
      const W = box.w * 0.94, H = box.h - 32, columns = Math.max(1, Math.round(Math.sqrt((n * W * TALL) / H))), rows = Math.ceil(n / columns)
      return Array.from({ length: n }, (_, k) => ({ x: (box.w - W) / 2 + ((k % columns) + 0.5) * (W / columns) - size * 0.41, y: 16 + (Math.floor(k / columns) + 0.5) * (H / rows) - size * TALL * 0.42, colour: 0, turn: ((k * 47) % 15) - 7 }))
    }
    const columns = Math.min(n, wide(g.n))
    return Array.from({ length: n }, (_, k) => ({ x: middle[i] + ((k % columns) - columns / 2) * size, y: room - (Math.floor(k / columns) + 1) * size * TALL, colour: g.colour, turn: 0 }))
  }) : []
  return (
    <div ref={stage} className={`relative ${className}`}>
      <div aria-hidden className="mark">{places.length > 0 && Array.from({ length: most }, (_, k) => { const p = places[k] ?? places[places.length - 1]
        return <i key={k} className="sheet a-pop absolute left-0 top-0 bg-contain bg-no-repeat" style={{ width: size * 0.88, height: size * TALL * 0.88, translate: `${p.x}px ${p.y}px`, rotate: `${p.turn}deg`, backgroundImage: PAPER[p.colour], animationDelay: `${k * 1.2}ms`, transitionDelay: `${(k * 37) % 260}ms` }} /> })}</div>
      {view !== 'all' && box.w > 0 && now.map((g, i) => <i key={view + i} aria-hidden className="step mark absolute h-5 rounded-b-lg border-x-4 border-b-[6px]" style={{ top: room - 11, left: middle[i] - (wide(g.n) * size) / 2 - 10, width: wide(g.n) * size + 18, borderColor: TRAY[g.colour] }} />)}
      {view !== 'all' && box.w > 0 && now.map((g, i) => { const text = <><b className="block font-head text-2xl font-bold leading-none sm:text-4xl">{count(g.n)}</b><span className="text-sm">{g.name}</span></>
        return <div key={view + i} className="step absolute bottom-3 w-28 -translate-x-1/2 text-center sm:w-36" style={{ left: middle[i] }}>{g.to ? <Link to={g.to} className="block rounded-lg py-1 !text-ink hover:bg-white/60">{text}</Link> : text}</div> })}
    </div>
  )
}
