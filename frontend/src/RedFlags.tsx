import { Link } from 'react-router'
import { count, REASON, useApi, type RuleStats } from './api'
import { StateBar } from './Overview'
import { Loading, More, Out, PageError, useTitle } from './ui'

export default function RedFlags() {
  const { data, error, refetch } = useApi<RuleStats[]>('/api/indicators')
  useTitle('Red Flags')
  if (error) return <PageError title="Red Flags" error={error} retry={refetch} />
  if (!data) return <Loading what="the indicators" />
  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <header className="flex flex-wrap items-center justify-between gap-3"><div><h1>Red flags</h1><p className="mt-1 text-soft">Three answers, no overall score, and never proof of corruption.</p></div>
        <Link className="btn btn-main" to="/tenders?any_indicator=true">See all triggered tenders</Link></header>
      <div className="grid items-start gap-4 lg:grid-cols-2">{data.map((r) => (
        <section key={r.code} className="panel p-4 sm:p-5" aria-labelledby={r.code}>
          <h2 id={r.code}>{r.name} <span className="font-normal text-soft">({r.code})</span></h2>
          <p className="mb-3 mt-1">{r.question}</p>
          <StateBar r={r} />
          <p className="sum mb-3 mt-4"><span className="text-soft">Formula: </span>{r.formula}</p>
          <More title="Rule and limits">
            <p>{r.why}</p>
            <h3 className="mt-3">Rule</h3><p className="mt-1"><Out href={r.rule_url}>{r.rule}</Out> <span className="text-soft">({r.rule_kind}, version {r.version})</span></p>
            <p className="text-soft">Needs: {r.required_fields.join(', ').toLowerCase()}</p>
            <h3 className="mt-3">Limits</h3><ul className="mt-1 max-w-prose list-disc space-y-1 pl-5">{r.limitations.map((l) => <li key={l}>{l}</li>)}</ul>
            <h3 className="mt-3">Why it could not be computed</h3><table className="table mt-1 w-full"><tbody>{r.reasons.map((x) => <tr key={x.reason}><td>{REASON[x.reason] ?? x.reason}</td><td className="num">{count(x.n)}</td></tr>)}</tbody></table>
          </More>
        </section>
      ))}</div>
    </div>
  )
}
