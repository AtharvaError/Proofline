import { Link, useLocation, useSearchParams } from 'react-router'
import { count, day, FIX, show, useApi, type LedgerRow, type Page, type Quality as Data } from './api'
import { DateSwap, PageHead } from './art'
import { Show } from './motion'
import NameLinks from './NameLinks'
import { DateQuality } from './Discover'
import { CoverageTable, Failed, FixTag, Loading, More, Out, PageError, Tabs, useTitle, Wide } from './ui'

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
    <section className="panel p-5"><h2>Every change</h2>
      <div className="my-3 flex flex-wrap gap-3">
        <label className="text-sm font-medium">Status<select className="field mt-1 font-normal" value={at('status')} onChange={(e) => set('status', e.target.value)}><option value="">All</option>{Object.entries(FIX).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <label className="text-sm font-medium">Change<select className="field mt-1 font-normal" value={at('change')} onChange={(e) => set('change', e.target.value)}><option value="">All</option>{[...new Set(kinds.map((k) => k.transformation))].map((k) => <option key={k} value={k}>{k}</option>)}</select></label>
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

/** One bar cut into parts, with the figures underneath. */
const Split = ({ parts }: { parts: [number, string, string][] }) => {
  const all = parts.reduce((a, [n]) => a + n, 0)
  return <Show><div className="a-growx mark mt-4 flex h-6 gap-0.5 overflow-hidden rounded-full" aria-hidden>{parts.map(([n, name, fill]) => <span key={name} style={{ width: `${(100 * n) / all}%`, background: fill }} />)}</div>
    <ul className="mt-1.5 flex flex-wrap gap-x-5 text-sm">{parts.map(([n, name, fill]) => <li key={name} className="flex items-center gap-1.5"><i className="mark size-3" style={{ background: fill }} /><b>{count(n)}</b> {name}</li>)}</ul></Show>
}

export default function Quality() {
  const [params, setParams] = useSearchParams()
  const location = useLocation()
  const { data, error, refetch } = useApi<Data>('/api/quality')
  useTitle('Data Quality')
  if (error) return <PageError title="Data Quality" error={error} retry={refetch} />
  if (!data) return <Loading what="data quality" />
  const tab = location.hash === '#names' ? 'names' : ['log', 'names', 'sources'].find((x) => x === params.get('tab')) ?? 'summary'
  const b = data.bid_counts, d = data.date_orders
  return (
    <><PageHead title="What we repaired" art="repair" sub="Every fix keeps the original value and a reason." />
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6">

      <DateQuality />
      <Tabs label="Data quality" at={tab} go={(id) => setParams(id === 'summary' ? {} : { tab: id }, { replace: true })} tabs={[['summary', 'Summary'], ['log', 'Repair log'], ['names', 'Name matching'], ['sources', 'Sources']]}>
      {tab === 'summary' && <div className="space-y-10"><div className="grid gap-6 lg:grid-cols-2">
        <section className="panel p-4 sm:p-5" aria-labelledby="dates"><h2 id="dates">Dates written back to front</h2>
          <div className="mt-3"><DateSwap raw="2016-23-09" /></div>
          <p className="mt-1 text-sm text-soft">There is no month 23, so it is the day.</p>
          <Split parts={[[d.certain ?? 0, 'only one reading possible', 'var(--color-not)'], [d.inferred ?? 0, 'could be either, marked “Inferred”', 'var(--color-unknown)']]} /></section>
        <section className="panel p-4 sm:p-5" aria-labelledby="counts"><h2 id="counts">Bid counts that disagree</h2>
          <Show className="mt-3"><p className="flex flex-wrap items-center gap-3 font-head text-3xl font-bold sm:text-4xl"><span className="a-left rounded-lg bg-amberwash px-3">1 bid</span><span className="text-amber" aria-label="is not equal to">≠</span><span className="a-right rounded-lg bg-amberwash px-3">5 bids</span></p></Show>
          <p className="mt-1 text-sm text-soft"><Link to="/tenders/ocds-f5kvwu-2022_PWD_26636_1">One real tender</Link>. We show both numbers and do not judge.</p>
          <Split parts={[[b.disagree, 'disagree', 'var(--color-marigold)'], [b.both_present - b.disagree, 'agree', 'var(--color-not)']]} />
          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1"><Link className="hit" to="/tenders?quality=CONFLICT">See these tenders</Link>
            <More title="Which one is right?"><p className="max-w-prose text-sm">For {count(b.checked)} of them CPPP has one clear count. It matches the bid list in {b.list_right === b.checked ? 'all of them' : count(b.list_right)} and the field in {b.field_right ? count(b.field_right) : 'none'}. But CPPP collects from the same state portals, so we do not treat it as proof.</p></More></div></section>
      </div>

      <section aria-labelledby="fixes"><h2 id="fixes">Every change has a status</h2>
        <ul className="mt-3 grid gap-3 sm:grid-cols-3 xl:grid-cols-5">{Object.entries(MEANING).map(([k, v]) => <li key={k} className="panel p-3"><FixTag status={k} /><b className="mt-1 block font-head text-3xl">{count(data.statuses.find((s) => s.status === k)?.n ?? 0)}</b><span className="text-sm text-soft">{v}</span></li>)}</ul></section>

      </div>}
      {tab === 'log' && <div className="space-y-6"><Ledger kinds={data.kinds} />
        <section className="panel p-5"><h2>Changes by type</h2>
          <Wide><table className="table w-full text-sm"><thead><tr><th scope="col">Change</th><th scope="col">Status</th><th scope="col" className="num">Entries</th><th scope="col">Example: source</th><th scope="col">Example: after</th><th scope="col">Reason</th></tr></thead>
            <tbody>{data.kinds.map((k) => <tr key={k.transformation + k.status}><td>{k.transformation}</td><td><FixTag status={k.status} /></td><td className="num">{count(k.n)}</td><td>{show(k.original)}</td><td>{k.normalized ?? 'Left empty'}</td><td className="min-w-56">{k.reason}</td></tr>)}</tbody></table></Wide></section></div>}
      {tab === 'names' && <NameLinks />}
      {tab === 'sources' && <div className="space-y-6"><section className="panel p-5"><h2>How complete each source is</h2><CoverageTable rows={data.coverage} /></section>
        <section className="panel p-5"><h2>Source files</h2>
          <ul className="space-y-4 pt-2">{data.sources.map((s) => <li key={s.key}><h3>{s.title}</h3><p className="mt-0.5 flex flex-wrap gap-x-5"><Out href={s.site}>{s.site_name}</Out><Out href={s.link}>Open data page</Out></p>{`Licence: ${s.licence}. ${(s.bytes / 1e6).toFixed(1)} MB.`}{s.note && <span className="block">{s.note}</span>}<br /><span className="break-all text-sm text-soft">{s.file}, SHA-256 {s.sha256}</span></li>)}</ul>
          <p className="mt-4 text-sm text-soft">Processed on {day(data.run.processed_at)} with cleaning rules version {data.run.normaliser_version}.</p></section></div>}
      </Tabs>
    </div>
    </>
  )
}
