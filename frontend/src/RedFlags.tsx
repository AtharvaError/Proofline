import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'
import { count, REASON, useApi, type RuleStats } from './api'
import { Art } from './art'
import { tr } from './lang'
import { Show } from './motion'
import Sheets, { EACH, viewsOf } from './Sheets'
import { Loading, More, Out, PageError, useTitle } from './ui'

export default function RedFlags() {
  const { data, error, refetch } = useApi<RuleStats[]>('/api/indicators')
  useTitle('Red Flags')
  if (error) return <PageError title="Red Flags" error={error} retry={refetch} />
  if (!data) return <Loading what="the indicators" />
  return <Story rules={data} />
}

/** The sheets stay on screen and sort themselves again for the check being read. */
function Story({ rules }: { rules: RuleStats[] }) {
  const [view, setView] = useState('all')
  const text = useRef<HTMLDivElement>(null)
  const views = useMemo(() => viewsOf(Object.values(rules[0].counts).reduce((a, n) => a + n, 0), rules), [rules])
  useEffect(() => {
    if (!('IntersectionObserver' in window)) return
    const eye = new IntersectionObserver((seen) => seen.forEach((e) => { if (e.isIntersecting) setView((e.target as HTMLElement).dataset.view!) }), { rootMargin: '-55% 0px -44% 0px' }) // a thin line just below the middle
    text.current!.querySelectorAll('[data-view]').forEach((x) => eye.observe(x))
    return () => eye.disconnect()
  }, [])
  return (
    <div className="bg-page lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <div className="sticky top-0 z-10 flex h-[42dvh] flex-col overflow-hidden bg-band max-lg:border-b max-lg:border-line lg:top-16 lg:order-2 lg:h-[calc(100dvh-4rem)]">
        <p className="relative z-10 px-4 pt-3 font-head text-lg font-semibold sm:px-6 lg:pt-6 lg:text-2xl">{view === 'all' ? `All ${count(views.all[0].n)} tenders, ${EACH} to a paper` : rules.find((r) => r.code === view)!.name}</p>
        <Sheets view={view} views={views} className="min-h-0 flex-1" />
      </div>
      <div ref={text} className="[&_a]:scroll-mt-[46dvh] [&_summary]:scroll-mt-[46dvh] lg:[&_a]:scroll-mt-20 lg:[&_summary]:scroll-mt-20 px-4 pb-[30dvh] sm:px-6">
        <header data-view="all" className="flex min-h-[50dvh] flex-col items-start justify-center py-10 lg:min-h-[calc(100dvh-4rem)]"><h1 className="kinetic text-5xl sm:text-7xl">Red flags</h1><p className="mt-3 max-w-prose text-lg text-soft">Three answers, no overall score, and never proof of corruption. Scroll to sort every tender by each check.</p><Link className="btn mt-5" to="/tenders?any_indicator=true">See all triggered tenders</Link></header>
        {rules.map((r) => (
        <section key={r.code} data-view={r.code} className="flex min-h-[70dvh] flex-col justify-center py-8 lg:min-h-[95dvh]" aria-labelledby={r.code}><div className="panel overflow-hidden rounded-2xl">
          <Art name={r.code} className="h-48 bg-wash p-7 lg:h-60" />
          <Show className="min-w-0 p-5 sm:p-6">
          <h2 id={r.code} className="text-3xl font-bold">{r.name} <span className="font-normal text-soft">({r.code})</span></h2>
          <p className="mb-3 mt-1 text-lg">{r.question}</p>
          <p className="sum mb-3 mt-4"><span className="text-soft">Formula: </span>{r.formula}</p>
          <More title="Rule and limits">
            <p>{r.why}</p>
            <h3 className="mt-3">Rule</h3><p className="mt-1"><Out href={r.rule_url}>{r.rule}</Out> <span className="text-soft">({r.rule_kind}, version {r.version})</span></p>
            <p className="text-soft">Needs: {r.required_fields.map(tr).join(', ').toLowerCase()}</p>
            <h3 className="mt-3">Limits</h3><ul className="mt-1 max-w-prose list-disc space-y-1 pl-5">{r.limitations.map((l) => <li key={l}>{l}</li>)}</ul>
            <h3 className="mt-3">Why it could not be computed</h3><table className="table mt-1 w-full"><tbody>{r.reasons.map((x) => <tr key={x.reason}><td>{REASON[x.reason] ?? x.reason}</td><td className="num">{count(x.n)}</td></tr>)}</tbody></table>
          </More>
          </Show></div></section>
        ))}
      </div>
    </div>
  )
}
