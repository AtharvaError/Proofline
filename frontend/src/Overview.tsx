import { RotateCcw } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { count, day, money, STATE, useApi, type Detail, type Overview as Data, type RuleStats, type State } from './api'
import { Art } from './art'
import Dots, { type DotData, type Pile } from './Dots'
import { Show } from './motion'
import { CoverageTable, Loading, PageError, useTitle, WindowRuler } from './ui'

export const FILL: Record<State, string> = { TRIGGERED: 'var(--color-flame)', NOT_TRIGGERED: 'var(--color-not)', CANNOT_COMPUTE: 'var(--color-unknown)' }
const STATES = Object.keys(FILL) as State[]
export const pct = (n: number, all: number) => { const p = (100 * n) / all; return n && p < 0.1 ? '<0.1%' : `${p.toFixed(1)}%` }

export function StateBar({ r }: { r: RuleStats }) {
  const all = STATES.reduce((a, s) => a + r.counts[s], 0)
  return (
    <div>
      <div className="mark flex h-5 gap-0.5" aria-hidden>{STATES.map((s) => <span key={s} title={`${STATE[s]}: ${count(r.counts[s])} (${pct(r.counts[s], all)})`} style={{ width: `${(100 * r.counts[s]) / all}%`, minWidth: r.counts[s] ? 3 : 0, background: FILL[s] }} />)}</div>
      <ul className="mt-1.5 flex flex-wrap gap-x-5 gap-y-1 text-sm">{STATES.map((s) => (
        <li key={s} className="flex items-center gap-1.5"><i className="mark size-3" style={{ background: FILL[s] }} />
          <Link className="hit" to={`/tenders?indicator=${r.code}&indicator_state=${s}`}>{STATE[s]}: {count(r.counts[s])}</Link></li>
      ))}</ul>
    </div>
  )
}

function YearChart({ rows }: { rows: Data['window_by_year'] }) {
  const [on, setOn] = useState<number | null>(null)
  const top = Math.max(24, ...rows.map((r) => r.days)) * 1.12
  const h = (d: number) => `${(100 * d) / top}%`
  return (
    <figure>
      <p className="sr-only">Column chart. The same figures are in the table below it.</p>
      <div aria-hidden className="mark relative h-56 border-b border-[#8a97a8]">
        <div className="absolute right-0 border-t-2 border-ink" style={{ bottom: h(21), left: `${(100 * Math.max(0, rows.findIndex((r) => r.fy === '2021-2022'))) / rows.length}%` }}><span className="absolute right-0 bottom-0.5 whitespace-nowrap bg-white/90 px-1 text-sm font-medium">Rule minimum: 21 days</span></div>
        <div className="flex h-full items-end gap-1.5">{rows.map((r, i) => (
          <div key={r.fy} className="relative flex h-full flex-1 items-end justify-center" onMouseEnter={() => setOn(i)} onMouseLeave={() => setOn(null)}>
            <span className={`a-rise w-full max-w-12 rounded-t-lg ${on === i ? 'bg-ink' : 'bg-not'}`} style={{ height: h(r.days), transformOrigin: 'bottom', animationDelay: `${i * 0.07}s` }} />
            {on === i && <span className="absolute z-10 w-max max-w-44 rounded border border-line bg-white px-2 py-1 text-left text-sm shadow-md" style={{ bottom: `calc(${h(r.days)} + 6px)` }}><b>{r.days} days</b><br />{count(r.n)} tenders</span>}
          </div>
        ))}</div>
      </div>
      <div aria-hidden className="flex gap-1.5 pt-1 text-center text-xs text-soft sm:text-sm">{rows.map((r) => <span key={r.fy} className="flex-1">{r.fy.slice(2, 4)}–{r.fy.slice(7)}</span>)}</div>
      <figcaption className="mt-2 text-sm text-soft">Clear days for the middle tender of each year. The rule began on 1 September 2021, for open bidding only.</figcaption>
      <details className="mt-2 text-sm"><summary className="text-blue">Show as a table</summary>
        <table className="table mt-1"><thead><tr><th scope="col">Year</th><th scope="col" className="num">Middle tender, clear days</th><th scope="col" className="num">Tenders</th></tr></thead>
          <tbody>{rows.map((r) => <tr key={r.fy}><td>{r.fy}</td><td className="num">{r.days}</td><td className="num">{count(r.n)}</td></tr>)}</tbody></table></details>
    </figure>
  )
}

const FEATURE = 'ocds-f5kvwu-2022_PWD_26636_1' // the first case study. Its figures come from the API like any other
const SORT: Record<string, string> = { F2a: '&sort=window', F2b: '&sort=window', F3: '&sort=gap' }
const PLAIN: Record<State, string> = { TRIGGERED: 'triggered', NOT_TRIGGERED: 'not triggered', CANNOT_COMPUTE: 'cannot compute' }

/** The opening: every tender is a dot, and the dots sort themselves into the results of a check. */
function Hero({ data }: { data: Data }) {
  const [view, setView] = useState('all')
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
  const t = data.totals, r = data.indicators.find((x) => x.code === view)
  /** What each view shows: number, words, link, colour. */
  const groups = useMemo(() => Object.fromEntries([
    ['all', [{ n: t.tenders, name: '', to: '', colour: 0 }]],
    ...data.indicators.map((x) => [x.code, STATES.map((s, i) => ({ n: x.counts[s], name: PLAIN[s], to: `/tenders?indicator=${x.code}&indicator_state=${s}${s === 'TRIGGERED' ? SORT[x.code] ?? '' : ''}`, colour: i + 1 }))]),
    ['CONFLICT', [{ n: t.with_conflict, name: 'sources disagree', to: '/tenders?quality=CONFLICT', colour: 4 }, { n: t.tenders - t.with_conflict, name: 'no conflict found', to: '', colour: 3 }]],
  ]) as Record<string, { n: number; name: string; to: string; colour: number }[]>, [data, t])
  /** One spacing for every view, so the same number of tenders always covers the same area. */
  const gap = useMemo(() => {
    if (!box.w) return 0
    const slot = Math.min(150, box.w / 3.4), all = Object.values(groups)
    let g = (box.h - 72) / 2 / Math.max(...all.flat().map((x) => Math.sqrt(x.n)))
    while (g > 0.2 && all.some((v) => v.reduce((a, x) => a + Math.max(slot, 2 * g * Math.sqrt(x.n)) + 12, 0) > box.w)) g *= 0.97
    return g
  }, [box, groups])
  const piles = useMemo<Pile[]>(() => {
    if (!gap) return []
    const slot = Math.min(150, box.w / 3.4), now = groups[view], wide = now.map((x) => Math.max(slot, 2 * gap * Math.sqrt(x.n)))
    const space = (box.w - wide.reduce((a, x) => a + x, 0)) / (now.length + 1)
    let x = 0
    return now.map((g, i) => { x += space + wide[i]; return { x: x - wide[i] / 2, y: box.top + (box.h - (view === 'all' ? 10 : 64)) / 2, r: gap * Math.sqrt(g.n), colour: g.colour } })
  }, [gap, box, groups, view])
  const pick = useCallback((v: number) => {
    if (view === 'all' || !dots) return 0
    const i = dots.codes.indexOf(view)
    return i < 0 ? (v >= 3 ** dots.codes.length ? 0 : 1) : Math.floor(v / 3 ** i) % 3
  }, [view, dots])
  const open = (i: number) => fetch(`/api/dots/${i}`).then((x) => x.json()).then((x) => go(`/tenders/${encodeURIComponent(x.ocid)}`)).catch(() => {})
  const chip = (id: string, name: string) => <button key={id} aria-pressed={view === id} onClick={() => setView(id)} className={`min-h-10 shrink-0 rounded-full border px-4 text-sm font-semibold ${view === id ? 'border-white bg-white text-night' : 'border-white/40 text-white hover:bg-white/15'}`}>{name}</button>
  return (
    <section className="night relative flex min-h-[calc(100dvh-7.5rem)] lg:min-h-[calc(100dvh-4rem)] flex-col overflow-hidden" aria-label="All tenders">
      {dots && <Dots dots={dots} piles={piles} pick={pick} gap={gap} open={open} />}
      <div className="pointer-events-none relative z-10 px-4 pt-6 sm:px-8 lg:pt-8">
        <h1 className="kinetic text-4xl sm:text-6xl xl:text-7xl">{count(t.tenders)} public tenders.</h1>
        <p role="status" className="mt-1 text-lg text-white/85">{view === 'all' ? 'Every dot is one of them.' : view === 'CONFLICT' ? 'Two sources, two bid counts. We refuse to guess.' : r!.question}<span className="sr-only">{view !== 'all' && ` ${groups[view].map((g) => `${count(g.n)} ${g.name}`).join(', ')}.`}</span></p>
        <div className="pointer-events-auto mt-4 flex gap-2 max-sm:-mx-4 max-sm:overflow-x-auto max-sm:px-4 max-sm:py-1 sm:flex-wrap" role="group" aria-label="Sort the tenders by a check">{chip('all', 'All')}{data.indicators.map((x) => chip(x.code, x.name))}{chip('CONFLICT', 'Bid counts that disagree')}</div>
      </div>
      <div ref={stage} className="relative min-h-80 flex-1">
        {view !== 'all' && piles.map((p, i) => { const g = groups[view][i]; const text = <><b className="block font-head text-3xl font-bold leading-none sm:text-4xl">{count(g.n)}</b><span className="text-sm">{g.name}</span></>
          return <div key={view + i} className="step absolute bottom-3 w-36 -translate-x-1/2 text-center" style={{ left: p.x }}>{g.to ? <Link to={g.to} className="block rounded-lg py-1 hover:bg-white/10">{text}</Link> : text}</div> })}
      </div>
      <p className="relative z-10 px-4 pb-3 text-sm text-white/75 max-lg:hidden sm:px-8">Move the pointer over the dots to look closer. Select one to open that tender.</p>
    </section>
  )
}

/** One real tender, drawn, with the way into its evidence. */
function Feature() {
  const { data } = useApi<Detail>(`/api/tenders/${FEATURE}`)
  const x = data?.indicators.find((i) => i.code === 'F2a')
  if (!data || x?.value == null || x.threshold == null) return null
  const at = `/tenders/${FEATURE}`
  return (
    <section aria-labelledby="feature">
      <h2 id="feature" className="text-4xl font-extrabold tracking-tight sm:text-6xl" style={{ fontStretch: '112%' }}><span className="text-red">{x.value} days</span> to bid.<br />The rule asks for {x.threshold}.</h2>
      <Show className="mt-6"><WindowRuler x={x} big /></Show>
      <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3"><Link className="btn btn-main" to={`${at}?replay=F2a`}><RotateCcw size={16} aria-hidden />Replay the evidence</Link><Link className="btn" to={at}>Open this tender</Link><p className="text-soft">Road repair, {data.tender.org}. {money(data.tender.estimate)}</p></div>
    </section>
  )
}

export default function Overview() {
  const { data, error, refetch } = useApi<Data>('/api/overview')
  useTitle('Overview')
  if (error) return <PageError title="Overview" error={error} retry={refetch} />
  if (!data) return <Loading what="the overview" />
  const t = data.totals
  return (
    <>
      <Hero data={data} />
      <div className="mx-auto max-w-6xl space-y-16 px-4 py-14 sm:px-6">
        <Feature />
        <section aria-labelledby="checks">
          <h2 id="checks" className="text-3xl font-bold">What each check looks for</h2>
          <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[...data.indicators.map((r) => ({ id: r.code, name: r.name, text: r.question, n: r.counts.TRIGGERED, word: 'triggered', to: `/tenders?indicator=${r.code}&indicator_state=TRIGGERED${SORT[r.code] ?? ''}` })),
              { id: 'CONFLICT', name: 'Bid counts that disagree', text: 'Two sources, two numbers. We show both and do not guess.', n: t.with_conflict, word: 'not judged', to: '/tenders?quality=CONFLICT' }].map((c) => (
              <li key={c.id} className="night overflow-hidden rounded-2xl"><Link to={c.to} className="group flex h-full flex-col !no-underline"><Art name={c.id} className="h-44 bg-white/6 p-5" />
                <span className="flex flex-1 flex-col p-5"><span className="font-head text-xl font-semibold leading-tight">{c.name}</span><span className="mt-1 text-white/80">{c.text}</span>
                  <span className="mt-auto pt-3 font-head text-4xl font-bold group-hover:underline">{count(c.n)}<span className="ml-2 text-base font-medium">{c.word}</span></span></span></Link></li>))}
          </ul>
        </section>
        <div className="grid gap-10 lg:grid-cols-2">
          <section className="min-w-0" aria-labelledby="years"><h2 id="years" className="mb-4 text-3xl font-bold">Time given to bid in Assam</h2><div className="panel p-5"><Show><YearChart rows={data.window_by_year} /></Show></div></section>
          <section className="min-w-0" aria-labelledby="gaps"><h2 id="gaps" className="mb-4 text-3xl font-bold">How complete the records are</h2>
            <div className="panel p-5"><Show><CoverageTable rows={data.coverage} /></Show><p className="mt-3"><Link to="/data-quality">See what we repaired</Link></p></div></section>
        </div>
        <p className="text-sm text-soft">{count(t.buyers)} buyers in Assam and Himachal Pradesh, {day(t.first)} to {day(t.last)}. Risk indicators are not proof of corruption.</p>
      </div>
    </>
  )
}
