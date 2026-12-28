import { ArrowRight } from 'lucide-react'
import { useEffect, useState } from 'react'
import { count, useApi, type Links } from './api'
import { Failed, Loading, More, Wide } from './ui'

const WHO: Record<string, string> = { draft_ai: 'Draft labels by an AI, not yet checked by a person', person_1: 'Labels by the first person', person_2: 'Labels by the second person' }
const STATE: Record<string, string> = { assam: 'Assam', hp: 'Himachal' }
const pct = (n: number) => `${(100 * n).toFixed(0)}%`

export default function NameLinks() {
  const [q, setQ] = useState('')
  const [rule, setRule] = useState('')
  const [page, setPage] = useState(1)
  const { data, error, refetch } = useApi<Links>(`/api/links?${new URLSearchParams({ q, rule, page: String(page), size: '10' })}`, true)
  const ready = !!data
  useEffect(() => { if (ready && location.hash === '#names') document.getElementById('names')?.scrollIntoView() }, [ready])
  if (error) return <Failed error={error} retry={refetch} />
  if (!data) return <Loading what="the name links" />
  const a = data.accuracy
  return (
    <More fold id="names" title="Different spellings of one name" open={location.hash === '#names'} note="Provisional">
      <ul className="grid gap-3 sm:grid-cols-2">{([['Firm names', data.firms.names, data.firms.suppliers, 'firms'], ['Buyer names', data.buyers.names, data.buyers.organisations, 'organisations']] as const).map(([name, from, to, unit]) => (
        <li key={name} className="rounded border border-line bg-page p-3"><span className="text-sm text-soft">{name}</span><span className="mt-0.5 flex items-center gap-2 font-head text-2xl font-semibold">{count(from)}<ArrowRight size={18} className="text-soft" aria-label="grouped into" />{count(to)} <span className="text-base font-medium">{unit}</span></span></li>))}</ul>
      <p className="mt-2 text-sm text-soft">Doubtful pairs stay separate. Individual contractors are never joined.</p>

      {a && <div className="mt-3"><More title="How accurate is this?">
        <ul className="max-w-prose list-disc space-y-1 pl-5">
          <li><b>Registered companies:</b> we ran the rules on {count(a.companies.companies)} companies with different registration numbers. {a.companies.wrong_merges} pairs were wrongly joined, all with practically identical names.</li>
          {a.labels.map((l) => <li key={l.labelled_by}><b>{WHO[l.labelled_by] ?? l.labelled_by}</b> ({l.pairs} pairs): {l.merged_same} of {l.merges_between_spellings} joined spellings were right{l.precision_range && ` (likely range ${pct(l.precision_range[0])} to ${pct(l.precision_range[1])})`}. The rules found {l.same_found} of {l.same_total} true matches ({pct(l.recall)}). They miss many on purpose.</li>)}
          {a.people_agree ? <li>The two people agreed with a kappa of {a.people_agree.kappa} on {a.people_agree.pairs} pairs.</li> : <li>No person has labelled the pairs yet, so treat these label results as provisional.</li>}
          <li>{count(data.people_repeated)} contractor names appear more than once in a single tender, so even an identical name may be two people.</li>
        </ul></More></div>}

      <h3 className="mt-5">Rules</h3>
      <Wide><table className="table w-full text-sm"><thead><tr><th scope="col">What the rule sees</th><th scope="col">Result</th><th scope="col" className="num">Pairs</th></tr></thead>
        <tbody>{data.rules.map((r) => <tr key={r.rule}><td>{r.why}</td><td className="whitespace-nowrap">{r.auto ? 'Joined' : 'Suggestion only'}</td><td className="num">{count(r.n)}</td></tr>)}</tbody></table></Wide>

      <h3 className="mt-5">Firm name pairs</h3>
      <div className="my-2 flex flex-wrap gap-3">
        <label className="text-sm font-medium">Find a firm<input type="search" maxLength={120} className="field mt-1 font-normal" value={q} onChange={(e) => { setQ(e.target.value); setPage(1) }} /></label>
        <label className="min-w-0 text-sm font-medium">Rule<select className="field mt-1 font-normal" value={rule} onChange={(e) => { setRule(e.target.value); setPage(1) }}><option value="">All</option>{data.rules.map((r) => <option key={r.rule} value={r.rule}>{r.why}</option>)}</select></label>
      </div>
      <p role="status" className="text-sm">{count(data.total)} pair{data.total === 1 ? '' : 's'}</p>
      {data.items.length > 0 && <Wide><table className="table w-full text-sm"><thead><tr><th scope="col">Name</th><th scope="col">Name</th><th scope="col">Result</th><th scope="col">Reason</th></tr></thead>
        <tbody>{data.items.map((l) => <tr key={[l.name_a, l.source_a, l.name_b, l.source_b].join('|')}><td>{l.name_a} <span className="text-soft">({STATE[l.source_a]})</span></td><td>{l.name_b} <span className="text-soft">({STATE[l.source_b]})</span></td>
          <td className="whitespace-nowrap font-medium">{l.merged ? 'Joined' : 'Kept separate'}</td><td>{data.rules.find((r) => r.rule === l.rule)?.why}</td></tr>)}</tbody></table></Wide>}
      <div className="mt-3 flex items-center gap-3 text-sm"><button className="btn" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button><span role="status">Page {page} of {Math.max(1, Math.ceil(data.total / 10))}</span><button className="btn" disabled={page * 10 >= data.total} onClick={() => setPage(page + 1)}>Next</button></div>

      <details className="mt-5"><summary className="text-blue">Show the {data.buyer_links.length} buyer names joined to another buyer</summary>
        <table className="table mt-2 w-full text-sm"><thead><tr><th scope="col">Name in the source</th><th scope="col">Grouped with</th></tr></thead><tbody>{data.buyer_links.map((b) => <tr key={b.state + b.name}><td>{b.name}</td><td>{b.org}</td></tr>)}</tbody></table></details>
    </More>
  )
}
