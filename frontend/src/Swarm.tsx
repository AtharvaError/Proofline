import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { count, useApi, type RuleStats, type State } from './api'
import Dots, { type DotData, type Pile } from './Dots'

export const SORT: Record<string, string> = { F2a: '&sort=window', F2b: '&sort=window', F3: '&sort=gap' }
const PLAIN: Record<State, string> = { TRIGGERED: 'triggered', NOT_TRIGGERED: 'not triggered', CANNOT_COMPUTE: 'cannot compute' }
export type Views = Record<string, { n: number; name: string; to: string; colour: number }[]>

/** What each view shows: number, words, link, colour. */
export const viewsOf = (tenders: number, indicators: RuleStats[]): Views => Object.fromEntries([
  ['all', [{ n: tenders, name: '', to: '', colour: 0 }]],
  ...indicators.map((x) => [x.code, (Object.keys(PLAIN) as State[]).map((s, i) => ({ n: x.counts[s], name: PLAIN[s], to: `/tenders?indicator=${x.code}&indicator_state=${s}${s === 'TRIGGERED' ? SORT[x.code] ?? '' : ''}`, colour: i + 1 }))]),
])

/** All tenders as dots, sorted into the groups of one view. The canvas fills the nearest positioned parent; the piles stand in this box. */
export default function Swarm({ view, views, className }: { view: string; views: Views; className: string }) {
  const [box, setBox] = useState({ w: 0, h: 0, top: 0 })
  const stage = useRef<HTMLDivElement>(null)
  const go = useNavigate()
  const { data: dots } = useApi<DotData>('/api/dots')
  useEffect(() => {
    const el = stage.current!
    const look = () => setBox({ w: el.clientWidth, h: el.clientHeight, top: el.offsetTop })
    look()
    if (!('ResizeObserver' in window)) return
    const eye = new ResizeObserver(look)
    eye.observe(el)
    return () => eye.disconnect()
  }, [])
  /** One spacing for every view, so the same number of tenders always covers the same area. */
  const gap = useMemo(() => {
    if (!box.w) return 0
    const slot = Math.min(150, box.w / 3.4), all = Object.values(views)
    let g = (box.h - 72) / 2 / Math.max(...all.flat().map((x) => Math.sqrt(x.n)))
    while (g > 0.2 && all.some((v) => v.reduce((a, x) => a + Math.max(slot, 2 * g * Math.sqrt(x.n)) + 12, 0) > box.w)) g *= 0.97
    return g
  }, [box, views])
  const piles = useMemo<Pile[]>(() => {
    if (gap <= 0) return []
    const slot = Math.min(150, box.w / 3.4), now = views[view], wide = now.map((x) => Math.max(slot, 2 * gap * Math.sqrt(x.n)))
    const space = (box.w - wide.reduce((a, x) => a + x, 0)) / (now.length + 1)
    let x = 0
    return now.map((g, i) => { x += space + wide[i]; return { x: x - wide[i] / 2, y: box.top + (box.h - (view === 'all' ? 10 : 64)) / 2, r: gap * Math.sqrt(g.n), colour: g.colour } })
  }, [gap, box, views, view])
  const pick = useCallback((v: number) => {
    if (view === 'all' || !dots) return 0
    const i = dots.codes.indexOf(view)
    return i < 0 ? (v >= 3 ** dots.codes.length ? 0 : 1) : Math.floor(v / 3 ** i) % 3
  }, [view, dots])
  const open = (i: number) => fetch(`/api/dots/${i}`).then((x) => x.json()).then((x) => go(`/tenders/${encodeURIComponent(x.ocid)}`)).catch(() => {})
  return (
    <>
      {dots && <Dots dots={dots} piles={piles} pick={pick} gap={gap} open={open} />}
      <div ref={stage} className={`relative ${className}`}>
        {view !== 'all' && piles.map((p, i) => { const g = views[view][i]; const text = <><b className="block font-head text-2xl font-bold leading-none sm:text-4xl">{count(g.n)}</b><span className="text-sm">{g.name}</span></>
          return <div key={view + i} className="step absolute bottom-3 w-28 -translate-x-1/2 text-center sm:w-36" style={{ left: p.x }}>{g.to ? <Link to={g.to} className="block rounded-lg py-1 hover:bg-white/10">{text}</Link> : text}</div> })}
      </div>
    </>
  )
}
