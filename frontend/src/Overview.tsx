import { RotateCcw } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { count, day, money, STATE, useApi, type Detail, type Overview as Data, type RuleStats, type State } from './api'
import { CoverageTable, Loading, PageError, useTitle, WindowRuler } from './ui'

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
            <span className={`w-full max-w-10 rounded-t ${on === i ? 'bg-ink' : 'bg-[#2f6ea5]'}`} style={{ height: h(r.days) }} />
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

/** One real tender, drawn, with the way into its evidence. */
function Feature() {
  const { data } = useApi<Detail>(`/api/tenders/${FEATURE}`)
  const x = data?.indicators.find((i) => i.code === 'F2a')
  if (!data || x?.value == null || x.threshold == null) return null
  const at = `/tenders/${FEATURE}`
  return (
    <section className="panel grid items-center gap-x-8 gap-y-4 p-5 sm:p-6 lg:grid-cols-[1fr_auto]" aria-labelledby="feature">
      <div className="min-w-0">
        <h2 id="feature" className="text-2xl">{x.value} days to bid. The rule asks for {x.threshold}.</h2>
        <p className="mt-1 text-soft">Road repair, {data.tender.org}. {money(data.tender.estimate)}</p>
        <WindowRuler x={x} />
      </div>
      <div className="flex flex-wrap gap-2 lg:flex-col"><Link className="btn btn-main" to={`${at}?replay=F2a`}><RotateCcw size={16} aria-hidden />Replay the evidence</Link><Link className="btn" to={at}>Open this tender</Link></div>
    </section>
  )
}

function Tile({ r }: { r: RuleStats }) {
  const all = STATES.reduce((a, s) => a + r.counts[s], 0)
  const to = (s: State) => `/tenders?indicator=${r.code}&indicator_state=${s}${s === 'TRIGGERED' ? SORT[r.code] ?? '' : ''}`
  return (
    <section className="panel flex flex-col p-4" aria-label={r.name}>
      <h3 className="text-base">{r.name}</h3>
      <p className="mt-1"><Link className="font-head text-4xl font-semibold !text-red no-underline hover:underline" to={to('TRIGGERED')}>{count(r.counts.TRIGGERED)}<span className="ml-1.5 text-base font-medium">triggered</span></Link></p>
      <div className="mark mt-2 flex h-3 gap-0.5" aria-hidden>{STATES.map((s) => <span key={s} title={`${STATE[s]}: ${pct(r.counts[s], all)}`} style={{ width: `${(100 * r.counts[s]) / all}%`, minWidth: r.counts[s] ? 3 : 0, background: FILL[s] }} />)}</div>
      <p className="mt-2 flex flex-wrap gap-x-4 text-sm"><Link className="hit" to={to('NOT_TRIGGERED')}>{count(r.counts.NOT_TRIGGERED)} not triggered</Link><Link className="hit" to={to('CANNOT_COMPUTE')}>{count(r.counts.CANNOT_COMPUTE)} cannot compute</Link></p>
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
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <header><h1>{count(t.tenders)} public tenders. {data.indicators.length} checks you can rerun yourself.</h1></header>
      <Feature />
      <section aria-labelledby="checks">
        <h2 id="checks">What the checks found</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {data.indicators.map((r) => <Tile key={r.code} r={r} />)}
          <section className="flex flex-col rounded-md border border-amber/40 bg-amberwash p-4" aria-label="Bid counts that disagree">
            <h3 className="text-base">Bid counts that disagree</h3>
            <p className="mt-1"><Link className="font-head text-4xl font-semibold !text-amber no-underline hover:underline" to="/tenders?quality=CONFLICT">{count(t.with_conflict)}<span className="ml-1.5 text-base font-medium">not judged</span></Link></p>
            <p className="mt-2 text-sm">Two sources, two numbers. We show both and do not guess.</p>
          </section>
        </div>
      </section>
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="panel min-w-0 p-4 sm:p-5" aria-labelledby="years"><h2 id="years" className="mb-4">Time given to bid in Assam</h2><YearChart rows={data.window_by_year} /></section>
        <section className="panel min-w-0 p-4 sm:p-5" aria-labelledby="gaps">
          <h2 id="gaps" className="mb-2">How complete the records are</h2>
          <CoverageTable rows={data.coverage} />
          <p className="mt-3"><Link to="/data-quality">See what we repaired</Link></p>
        </section>
      </div>
      <p className="text-sm text-soft">{count(t.buyers)} buyers in Assam and Himachal Pradesh, {day(t.first)} to {day(t.last)}. Risk indicators are not proof of corruption.</p>
    </div>
  )
}
