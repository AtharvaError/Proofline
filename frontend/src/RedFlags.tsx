import { Flag as HeadingIcon } from 'lucide-react'
import { Link } from 'react-router'
import { count, REASON, useApi, type RuleStats } from './api'
import { StateBar } from './Overview'
import { Loading, Out, PageError, useTitle } from './ui'

export default function RedFlags() {
  const { data, error, refetch } = useApi<RuleStats[]>('/api/indicators')
  useTitle('Red Flags')
  if (error) return <PageError title="Red Flags" error={error} retry={refetch} />
  if (!data) return <Loading what="the indicators" />
  return (
    <div className="page-wrap">
      <header className="page-heading"><span className="heading-icon" aria-hidden><HeadingIcon size={22} /></span><div><h1>Red flags and how they work</h1>
        <p className="mt-2 text-soft">Each check gives one of three answers: triggered, not triggered or cannot compute. There is no overall risk score. Risk indicators are not proof of corruption.</p>
        <p className="mt-3"><Link className="btn" to="/tenders?any_indicator=true">See all tenders with a triggered indicator</Link></p></div></header>
      {data.map((r) => (
        <section key={r.code} className="panel p-4 sm:p-5" aria-labelledby={r.code}>
          <h2 id={r.code}>{r.name} <span className="font-normal text-soft">({r.code}, version {r.version})</span></h2>
          <p className="mb-4 mt-1">{r.question} {r.why}</p>
          <StateBar r={r} />
          <div className="mt-5 grid gap-x-8 gap-y-5 md:grid-cols-2">
            <div><h3>Rule</h3><p className="mt-1"><Out href={r.rule_url}>{r.rule}</Out></p><p className="text-soft">{r.rule_kind}</p>
              <h3 className="mt-4">Formula</h3><p className="mt-1">{r.formula}</p><p className="text-soft">Needs: {r.required_fields.join(', ').toLowerCase()}</p></div>
            <div><h3>Why it could not be computed</h3><table className="table mt-1 w-full"><tbody>{r.reasons.map((x) => <tr key={x.reason}><td>{REASON[x.reason] ?? x.reason}</td><td className="num">{count(x.n)}</td></tr>)}</tbody></table></div>
          </div>
          <h3 className="mt-5">Limits</h3><ul className="mt-1 max-w-prose list-disc space-y-1 pl-5">{r.limitations.map((l) => <li key={l}>{l}</li>)}</ul>
        </section>
      ))}
    </div>
  )
}
