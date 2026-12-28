import { Database as HeadingIcon } from 'lucide-react'
import { Link, useSearchParams } from 'react-router'
import { count, day, FIX, show, useApi, type LedgerRow, type Page, type Quality as Data } from './api'
import NameLinks from './NameLinks'
import { CoverageTable, Failed, FixTag, Loading, Out, PageError, useTitle, Wide } from './ui'

const MEANING: Record<string, string> = {
  REPAIRED: 'Only one reading was possible', INFERRED: 'Two readings were possible, and one was chosen for a stated reason', FLAGGED: 'Kept or left empty, not guessed',
  CONFLICT: 'Two fields disagree. Both are kept', INVALID: 'The value can’t be used',
}

function Ledger({ kinds }: { kinds: Data['kinds'] }) {
  const [params, setParams] = useSearchParams()
  const at = (k: string) => params.get(k) ?? ''
  const set = (k: string, v: string) => setParams((p) => { v ? p.set(k, v) : p.delete(k); if (k !== 'page') p.delete('page'); return p }, { replace: true, preventScrollReset: true })
  const page = +(at('page') || 1)
  const { data, error, refetch } = useApi<Page<LedgerRow>>(`/api/quality/ledger?${new URLSearchParams({ status: at('status'), change: at('change'), page: String(page), size: '15' })}`, true)
  return (
    <section className="panel p-4 sm:p-5" aria-labelledby="ledger">
      <h2 id="ledger">Ledger</h2><p className="text-soft">Every change, field by field.</p>
      <div className="my-3 flex flex-wrap gap-3">
        <label className="text-sm font-medium">Status<select className="field mt-1 font-normal" value={at('status')} onChange={(e) => set('status', e.target.value)}><option value="">All</option>{Object.entries(FIX).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <label className="text-sm font-medium">Change<select className="field mt-1 font-normal" value={at('change')} onChange={(e) => set('change', e.target.value)}><option value="">All</option>{[...new Set(kinds.map((k) => k.transformation))].map((k) => <option key={k}>{k}</option>)}</select></label>
      </div>
      {error ? <Failed error={error} retry={refetch} /> : !data ? <Loading what="the ledger" /> : <>
        <p role="status" className="text-sm">{count(data.total)} entries</p>
        <Wide><table className="table w-full text-sm"><thead><tr><th scope="col">Tender</th><th scope="col">Field</th><th scope="col">In the source</th><th scope="col">After cleaning</th><th scope="col">Status and reason</th></tr></thead>
          <tbody>{data.items.map((l, i) => <tr key={i}><td className="break-all"><Link to={`/tenders/${encodeURIComponent(l.ocid!)}`}>{l.ocid}</Link></td><td className="break-all">{l.field}</td><td>{show(l.original)}</td><td>{l.normalized ?? 'Left empty'}</td><td className="min-w-56"><FixTag status={l.status} /> {l.reason}</td></tr>)}</tbody></table></Wide>
        <div className="mt-3 flex items-center gap-3 text-sm"><button className="btn" disabled={page <= 1} onClick={() => set('page', String(page - 1))}>Previous</button><span role="status">Page {count(page)} of {count(Math.max(1, Math.ceil(data.total / 15)))}</span><button className="btn" disabled={page * 15 >= data.total} onClick={() => set('page', String(page + 1))}>Next</button></div>
      </>}
    </section>
  )
}

export default function Quality() {
  const { data, error, refetch } = useApi<Data>('/api/quality')
  useTitle('Data Quality')
  if (error) return <PageError title="Data Quality" error={error} retry={refetch} />
  if (!data) return <Loading what="data quality" />
  const b = data.bid_counts, d = data.date_orders
  return (
    <div className="page-wrap">
      <header className="page-heading"><span className="heading-icon" aria-hidden><HeadingIcon size={22} /></span><div><h1>What was wrong with the data, and what we did</h1><p className="mt-2 text-soft">The source files are never changed. Each fix is written down with the original value, the new value and the reason.</p></div></header>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="panel p-4 sm:p-5"><h2>Bidder counts that disagree</h2>
          <p className="mt-2">{count(b.both_present)} Assam tenders have both a bid list and a bidder-count field. They disagree in <b>{count(b.disagree)}</b> of them ({Math.round((100 * b.disagree) / b.both_present)}%). We show both numbers and do not compute the single-bid check.</p>
          <p className="mt-2">For {count(b.checked)} of these, CPPP has one clear bid count. It matches the bid list in {b.list_right === b.checked ? 'all of them' : count(b.list_right)} and the field in {b.field_right ? count(b.field_right) : 'none'}. This hints that the bid list is right, but CPPP collects from the same state portals, so we do not treat it as proof.</p>
          <p className="mt-3"><Link to="/tenders?quality=CONFLICT">See the tenders with conflicting counts</Link></p></section>
        <section className="panel p-4 sm:p-5"><h2>Dates written year-day-month</h2>
          <p className="mt-2">The Assam file writes 23 September 2016 as 2016-23-09. In {count(d.certain ?? 0)} dates the middle number is above 12, so only one reading is possible.</p>
          <p className="mt-2">Another {count(d.inferred ?? 0)} could be read either way. No date in the file fits only the usual order, so we read these the same way and mark them “Inferred”.</p></section>
      </div>

      <section className="panel p-4 sm:p-5"><h2>Changes by type</h2>
        <dl className="my-3 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">{Object.entries(MEANING).map(([k, v]) => <div key={k} className="flex items-baseline gap-2"><dt><FixTag status={k} /></dt><dd className="text-soft">{v}</dd></div>)}</dl>
        <Wide><table className="table w-full text-sm"><thead><tr><th scope="col">Change</th><th scope="col">Status</th><th scope="col" className="num">Entries</th><th scope="col">Example: source</th><th scope="col">Example: after</th><th scope="col">Reason</th></tr></thead>
          <tbody>{data.kinds.map((k) => <tr key={k.transformation + k.status}><td>{k.transformation}</td><td><FixTag status={k.status} /></td><td className="num">{count(k.n)}</td><td>{show(k.original)}</td><td>{k.normalized ?? 'Left empty'}</td><td className="min-w-56">{k.reason}</td></tr>)}</tbody></table></Wide></section>

      <Ledger kinds={data.kinds} />

      <NameLinks />

      <section className="panel p-4 sm:p-5"><h2>Fields present in each source</h2><CoverageTable rows={data.coverage} /></section>

      <section className="panel p-4 sm:p-5"><h2>Source files</h2>
        <ul className="mt-2 space-y-4">{data.sources.map((s) => <li key={s.key}><Out href={s.link}>{s.title}</Out><br />Licence: {s.licence}. {(s.bytes / 1e6).toFixed(1)} MB.<br /><span className="break-all text-sm text-soft">{s.file}, SHA-256 {s.sha256}</span></li>)}</ul>
        <p className="mt-4 text-sm text-soft">Processed on {day(data.run.processed_at)} with cleaning rules version {data.run.normaliser_version}.</p></section>
    </div>
  )
}
