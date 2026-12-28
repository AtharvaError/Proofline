import { useState } from 'react'
import { Link } from 'react-router'
import { count, day, STATE, useApi, type Overview as Data, type RuleStats, type State } from './api'
import { CoverageTable, Loading, PageError, useTitle } from './ui'

export const FILL: Record<State, string> = { TRIGGERED: 'var(--color-red)', NOT_TRIGGERED: '#2f6ea5', CANNOT_COMPUTE: 'var(--color-unknown)' }
const STATES = Object.keys(FILL) as State[]
export const pct = (n: number, all: number) => { const p = (100 * n) / all; return n && p < 0.1 ? '<0.1%' : `${p.toFixed(1)}%` }

export function StateBar({ r }: { r: RuleStats }) {
  const all = STATES.reduce((a, s) => a + r.counts[s], 0)
  return (
    <div>
      <div className="mark flex h-5 gap-0.5" aria-hidden>{STATES.map((s) => <span key={s} title={`${STATE[s]}: ${count(r.counts[s])} (${pct(r.counts[s], all)})`} style={{ width: `${(100 * r.counts[s]) / all}%`, minWidth: r.counts[s] ? 3 : 0, background: FILL[s] }} />)}</div>
      <ul className="mt-1.5 flex flex-wrap gap-x-5 gap-y-1 text-sm">{STATES.map((s) => (
        <li key={s} className="flex items-center gap-1.5"><i className="mark size-3" style={{ background: FILL[s] }} />
          <Link className="hit" to={`/tenders?indicator=${r.code}&indicator_state=${s}`}>{STATE[s]}: {count(r.counts[s])}</Link><span className="text-soft">{pct(r.counts[s], all)}</span></li>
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
            <span className={`w-full max-w-10 rounded-t ${on === i ? 'bg-ink' : 'bg-[#2f6ea5]'}`} style={{ height: h(r.days) }} />
            {on === i && <span className="absolute z-10 w-max max-w-44 rounded border border-line bg-white px-2 py-1 text-left text-sm shadow-md" style={{ bottom: `calc(${h(r.days)} + 6px)` }}><b>{r.days} days</b><br />{count(r.n)} tenders</span>}
          </div>
        ))}</div>
      </div>
      <div aria-hidden className="flex gap-1.5 pt-1 text-center text-xs text-soft sm:text-sm">{rows.map((r) => <span key={r.fy} className="flex-1">{r.fy.slice(2, 4)}–{r.fy.slice(7)}</span>)}</div>
      <figcaption className="mt-2 text-sm text-soft">Assam tenders by financial year. Half of each year’s tenders had this many clear days or fewer. The 21-day rule began on 1 September 2021, for open bidding only.</figcaption>
      <details className="mt-2 text-sm"><summary className="text-blue">Show as a table</summary>
        <table className="table mt-1"><thead><tr><th scope="col">Year</th><th scope="col" className="num">Middle tender, clear days</th><th scope="col" className="num">Tenders</th></tr></thead>
          <tbody>{rows.map((r) => <tr key={r.fy}><td>{r.fy}</td><td className="num">{r.days}</td><td className="num">{count(r.n)}</td></tr>)}</tbody></table></details>
    </figure>
  )
}

export default function Overview() {
  const { data, error, refetch } = useApi<Data>('/api/overview')
  useTitle('Overview')
  if (error) return <PageError title="Overview" error={error} retry={refetch} />
  if (!data) return <Loading what="the overview" />
  const t = data.totals
  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <header className="max-w-3xl">
        <h1>{count(t.tenders)} public tenders and {data.indicators.length} checks you can rerun yourself</h1>
        <p className="mt-2 text-soft">{count(t.buyers)} government buyers in Assam and Himachal Pradesh, published from {day(t.first)} to {day(t.last)}. {count(t.with_indicator)} tenders triggered at least one indicator. In {count(t.with_conflict)}, the sources give different bidder counts, so we do not judge the number of bids.</p>
      </header>

      <section className="panel p-4 sm:p-5" aria-labelledby="checks">
        <h2 id="checks">What each check found</h2>
        <p className="mb-4 text-soft">Select a number to see those tenders.</p>
        <div className="space-y-5">{data.indicators.map((r) => <div key={r.code}><h3 className="mb-1.5">{r.name} <span className="font-normal text-soft">({r.code})</span></h3><StateBar r={r} /></div>)}</div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="panel min-w-0 p-4 sm:p-5" aria-labelledby="years"><h2 id="years" className="mb-4">Time given to bid in Assam</h2><YearChart rows={data.window_by_year} /></section>
        <section className="panel min-w-0 p-4 sm:p-5" aria-labelledby="gaps">
          <h2 id="gaps">What the source data holds</h2>
          <p className="mb-2 text-soft">Share of tenders with each field. A gap here is why a check often can’t be computed.</p>
          <CoverageTable rows={data.coverage} />
          <p className="mt-3"><Link to="/data-quality">See every repair and conflict</Link></p>
        </section>
      </div>

      <section className="panel p-4 sm:p-5" aria-labelledby="start">
        <h2 id="start">Where to start</h2>
        <ul className="mt-2 space-y-2">
          <li><Link to="/tenders?indicator=F2a&indicator_state=TRIGGERED&sort=window">Assam tenders with the shortest bidding time under the 21-day rule</Link></li>
          <li><Link to="/tenders?indicator=F1&indicator_state=TRIGGERED">Tenders where the record shows one bid</Link></li>
          <li><Link to="/tenders?indicator=F3&indicator_state=TRIGGERED&sort=gap">Awards furthest above the buyer’s own estimate</Link></li>
          <li><Link to="/tenders?indicator=F7&indicator_state=TRIGGERED">Tenders that were cancelled or put out again</Link></li>
          <li><Link to="/tenders?quality=CONFLICT&bidders=1">Tenders with one listed bid but a different bidder count, where we refuse to judge</Link></li>
        </ul>
      </section>
    </div>
  )
}
