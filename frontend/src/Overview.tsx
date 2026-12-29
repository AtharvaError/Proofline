import { RotateCcw } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { count, day, money, useApi, type Concentration, type Detail, type Overview as Data, type Page, type Tender } from './api'
import { Art } from './art'
import { Ring } from './Concentration'
import { FeaturedInvestigation } from './Discover'
import Sheets, { EACH, SORT, viewsOf, type Views } from './Sheets'
import { Show } from './motion'
import { Loading, PageError, TierTag, useTitle, WindowRuler } from './ui'

function YearChart({ rows }: { rows: Data['window_by_year'] }) {
  const [on, setOn] = useState<number | null>(null)
  const top = Math.max(24, ...rows.map((r) => r.days)) * 1.12
  const h = (d: number) => `${(100 * d) / top}%`
  return (
    <figure>
      <p className="sr-only">Column chart. The same figures are in the table below it.</p>
      <div aria-hidden className="mark relative h-56 border-b border-[#738e9e]">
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

/** The opening: the tenders as sheets of paper that sort themselves into the results of a check. */
function Hero({ data }: { data: Data }) {
  const [view, setView] = useState('all')
  const t = data.totals, r = data.indicators.find((x) => x.code === view)
  const groups = useMemo<Views>(() => ({ ...viewsOf(t.tenders, data.indicators),
    CONFLICT: [{ n: t.with_conflict, name: 'sources disagree', to: '/tenders?quality=CONFLICT', colour: 4 }, { n: t.tenders - t.with_conflict, name: 'no conflict found', to: '', colour: 3 }] }), [data, t])
  const chip = (id: string, name: string) => <button key={id} aria-pressed={view === id} onClick={() => setView(id)} className={`min-h-10 shrink-0 rounded-full border px-4 text-sm font-semibold ${view === id ? 'border-blue bg-blue text-white' : 'border-line bg-white hover:border-blue'}`}>{name}</button>
  return (
    <section className="band relative flex min-h-[calc(100dvh-7.5rem)] lg:min-h-[calc(100dvh-4rem)] flex-col overflow-hidden" aria-label="All tenders">
      <div className="pointer-events-none relative z-10 px-4 pt-6 sm:px-8 lg:pt-8">
        <h1 className="kinetic text-4xl sm:text-6xl xl:text-7xl">{count(t.tenders)} public tenders.</h1>
        <p role="status" className="mt-1 text-lg text-soft">{view === 'all' ? `Each paper stands for ${EACH} of them.` : view === 'CONFLICT' ? 'Two sources, two bid counts. We refuse to guess.' : r!.question}<span className="sr-only">{view !== 'all' && ` ${groups[view].map((g) => `${count(g.n)} ${g.name}`).join(', ')}.`}</span></p>
        <div className="pointer-events-auto mt-4 flex gap-2 max-sm:-mx-4 max-sm:overflow-x-auto max-sm:px-4 max-sm:py-1 sm:flex-wrap" role="group" aria-label="Sort the tenders by a check">{chip('all', 'All')}{data.indicators.map((x) => chip(x.code, x.name))}{chip('CONFLICT', 'Bid counts that disagree')}</div>
      </div>
      <Sheets view={view} views={groups} className="min-h-80 flex-1" />
    </section>
  )
}

/** The first five of the review queue, exactly as the Tender Explorer lists them. */
function Queue({ tiers }: { tiers: Data['tiers'] }) {
  const { data } = useApi<Page<Tender>>('/api/tenders?size=5')
  return (
    <section aria-labelledby="queue"><div className="flex flex-wrap items-end justify-between gap-3"><h2 id="queue" className="text-3xl font-bold">Tenders to review first</h2><Link className="btn btn-main" to="/tenders">Open the review queue</Link></div>
      <p className="mt-1 text-soft">Sorted by plain rules, not by a score.</p>
      <ul className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-4">{(['A', 'B', 'NONE', 'UNKNOWN'] as const).map((k) => <li key={k}><Link to={`/tenders?tier=${k}`} className="panel flex h-full items-center gap-3 p-4 !text-ink !no-underline hover:bg-wash"><TierTag tier={k} /><span className="min-w-0"><b className="block font-head text-2xl leading-none">{count(tiers[k])}</b><span className="text-sm text-soft">{{ A: 'Two or more flags', B: 'One flag', NONE: 'No defined flags', UNKNOWN: 'Can’t compute' }[k]}</span></span></Link></li>)}</ul>
      <ul className="panel mt-4 divide-y divide-rule overflow-hidden">{data?.items.map((t) => <li key={t.ocid}><Link to={`/tenders/${encodeURIComponent(t.ocid)}`} className="flex items-center gap-4 px-5 py-4 !text-ink !no-underline hover:bg-wash"><TierTag tier={t.tier} /><span className="min-w-0 flex-1"><span className="line-clamp-1 font-semibold">{t.title}</span><span className="block truncate text-sm text-soft">{t.buyer}</span></span><span className="hidden shrink-0 tabular-nums sm:block">{money(t.estimate)}</span></Link></li>)}</ul>
    </section>
  )
}

function Money() {
  const { data } = useApi<Concentration>('/api/concentration')
  return <section className="min-w-0" aria-labelledby="money"><h2 id="money" className="mb-4 text-3xl font-bold">Does the money go to a few firms?</h2><div className="panel p-5">{data && <><Ring data={data} state="Assam" /><p className="mt-4 text-sm text-soft">{`Assam buyers with at least ${data.rule.min_awards} usable awards.`} <Link to="/suppliers?tab=buyers">See each buyer</Link></p></>}</div></section>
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
      <Show className="mt-6"><WindowRuler x={x} /></Show>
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
        <FeaturedInvestigation />
        <Feature />
        <Queue tiers={data.tiers} />
        <section aria-labelledby="checks">
          <h2 id="checks" className="text-3xl font-bold">What each check looks for</h2>
          <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[...data.indicators.map((r) => ({ id: r.code, name: r.name, text: r.question, n: r.counts.TRIGGERED, word: 'triggered', to: `/tenders?indicator=${r.code}&indicator_state=TRIGGERED${SORT[r.code] ?? ''}` })),
              { id: 'CONFLICT', name: 'Bid counts that disagree', text: 'Two sources, two numbers. We show both and do not guess.', n: t.with_conflict, word: 'not judged', to: '/tenders?quality=CONFLICT' }].map((c) => (
              <li key={c.id} className="panel overflow-hidden rounded-2xl"><Link to={c.to} className="group flex h-full flex-col !text-ink !no-underline"><Art name={c.id} className="h-44 bg-wash p-5" />
                <span className="flex flex-1 flex-col p-5"><span className="font-head text-xl font-semibold leading-tight">{c.name}</span><span className="mt-1 text-soft">{c.text}</span>
                  <span className="mt-auto pt-3 font-head text-4xl font-bold group-hover:underline">{count(c.n)}<span className="ml-2 text-base font-medium">{c.word}</span></span></span></Link></li>))}
          </ul>
        </section>
        <div className="grid gap-10 lg:grid-cols-2">
          <section className="min-w-0" aria-labelledby="years"><h2 id="years" className="mb-4 text-3xl font-bold">Time given to bid in Assam</h2><div className="panel p-5"><Show><YearChart rows={data.window_by_year} /></Show></div></section>
          <Money />
        </div>
        <p className="text-sm text-soft">{count(t.buyers)} buyers in Assam and Himachal Pradesh, {day(t.first)} to {day(t.last)}. Risk indicators are not proof of corruption.</p>
      </div>
    </>
  )
}
