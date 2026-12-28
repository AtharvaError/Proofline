import { ChevronLeft, ChevronRight, Info, Search, Waypoints } from 'lucide-react'
import { useEffect } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { CAUTION, count, day, money, SOURCE, useApi, type Page, type Supplier, type SupplierDetail } from './api'
import { PageHead } from './art'
import Concentration from './Concentration'
import { Failed, Loading, PageError, Tabs, useTitle, Wide } from './ui'

/** Next to everything that rests on the name links, until two people have checked the pairs. */
export const Provisional = () => (
  <details className="group/p noprint inline-block align-middle font-sans text-sm font-normal"><summary className="ml-2 inline-flex list-none items-center gap-1 rounded-full bg-amberwash px-2.5 font-medium text-amber [&::-webkit-details-marker]:hidden"><Info size={14} aria-hidden />Provisional</summary>
    <p className="mt-2 max-w-prose rounded-lg bg-amberwash px-3 py-2 text-ink">Names are grouped by rules that no person has checked yet. <Link to="/data-quality?tab=names">How names are linked</Link></p></details>
)
/** Length compared with the longest in the same table. */
const Bar = ({ n, most }: { n: number; most: number }) => <span aria-hidden className="mark ml-auto mt-1 block h-2 w-28 rounded-full bg-rule"><span className="a-growx block h-full rounded-full bg-not" style={{ width: `${(100 * n) / Math.max(1, most)}%` }} /></span>
const total = (value: number | null, uncounted: number, wins: number) => value == null ? (wins ? 'No usable total' : 'None') : `${money(value)}${uncounted ? ' *' : ''}`

export default function Suppliers() {
  useTitle('Suppliers')
  const [params, setParams] = useSearchParams()
  const at = (k: string) => params.get(k) ?? ''
  const set = (changes: Record<string, string>) => setParams((old) => {
    const next = new URLSearchParams(old)
    for (const [k, v] of Object.entries({ page: '', ...changes })) v ? next.set(k, v) : next.delete(k)
    return next
  }, { preventScrollReset: true })
  const query = new URLSearchParams([...params].filter(([k, v]) => ['q', 'state', 'won', 'spelled', 'sort', 'page'].includes(k) && v))
  const { data, error, refetch, isPlaceholderData } = useApi<Page<Supplier>>(`/api/suppliers?${query}`, true)
  const most = Math.max(1, ...(data?.items.map((s) => s.wins) ?? []))
  const tab = at('tab') === 'buyers' ? 'buyers' : 'firms'
  const page = +(at('page') || 1), pages = Math.max(1, Math.ceil((data?.total ?? 0) / 25))
  return (
    <><PageHead title="Suppliers" art="suppliers" sub="Winning often is not a sign of wrongdoing." />
    <div className="mx-auto max-w-6xl space-y-5 px-4 py-8 sm:px-6">
      <Tabs label="Suppliers" at={tab} go={(id) => setParams(id === 'firms' ? {} : { tab: id })} tabs={[['firms', 'Firms'], ['buyers', 'Buyer concentration']]}>
      {tab === 'buyers' ? <><p className="mb-4"><Provisional /></p><Concentration state={at('state')} setState={(v) => set({ state: v })} /></> : <section className="panel p-4 sm:p-6" aria-label="Firms"><p className="mb-4"><Provisional /></p>
        <form role="search" className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); set({ q: String(new FormData(e.currentTarget).get('q')).trim() }) }}>
          <label className="min-w-0 grow text-sm font-medium sm:max-w-sm">Firm name, any spelling<input key={at('q')} name="q" type="search" maxLength={120} defaultValue={at('q')} className="field mt-1 font-normal" /></label>
          <button className="btn btn-main"><Search size={16} aria-hidden />Search</button>
          <label className="text-sm font-medium">State<select className="field mt-1 font-normal" value={at('state')} onChange={(e) => set({ state: e.target.value })}><option value="">All</option>{Object.entries(SOURCE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <label className="text-sm font-medium">Sort<select className="field mt-1 font-normal" value={at('sort') || 'wins'} onChange={(e) => set({ sort: e.target.value })}><option value="wins">Most wins</option><option value="value">Highest award total</option><option value="bids">Most bids</option><option value="name">Name</option></select></label>
          <div className="flex basis-full flex-wrap gap-x-6"><label className="flex min-h-10 items-center gap-2 text-sm"><input type="checkbox" className="size-4" checked={at('won') === 'true'} onChange={(e) => set({ won: e.target.checked ? 'true' : '' })} />Won at least once</label>
          <label className="flex min-h-10 items-center gap-2 text-sm"><input type="checkbox" className="size-4" checked={at('spelled') === 'true'} onChange={(e) => set({ spelled: e.target.checked ? 'true' : '' })} />Has several spellings</label></div>
        </form>
        {error ? <Failed error={error} retry={refetch} /> : !data ? <Loading what="suppliers" /> : <>
          <p role="status" className="mt-4 text-sm">{count(data.total)} firm{data.total === 1 ? '' : 's'}{(at('q') || at('state') || at('won') || at('spelled')) && <Link className="ml-3" to="/suppliers">Clear all</Link>}</p>
          {data.items.length ? <Wide className={`${isPlaceholderData ? 'opacity-60' : ''}`}><table className="table w-full">
            <thead><tr><th scope="col">Firm</th><th scope="col">State</th><th scope="col" className="num">Tenders won</th><th scope="col" className="num">Award total</th><th scope="col" className="num">Tenders bid on</th><th scope="col" className="num">Spellings</th></tr></thead>
            <tbody>{data.items.map((s) => <tr key={s.supplier_id}><td className="min-w-52"><Link to={`/suppliers/${s.supplier_id}`}>{s.name}</Link></td><td className="whitespace-nowrap">{s.sources.map((x) => SOURCE[x]).join(', ')}</td><td className="num">{count(s.wins)}<Bar n={s.wins} most={most} /></td>
              <td className="num whitespace-nowrap">{total(s.value, s.uncounted, s.wins)}</td><td className="num">{s.sources.includes('assam') ? count(s.bids) : 'No bid lists'}</td><td className="num">{s.spellings}</td></tr>)}</tbody></table></Wide>
            : <div className="py-6"><p className="font-medium">No firms match.</p><p className="text-soft">Try part of the name. If it is a person’s name, it is not listed here.</p></div>}
          <p className="mt-3 max-w-prose text-sm text-soft">* Some awards are left out of the total, because the value is missing or is more than 10 times apart from the estimate. Those are often unit rates. Bid lists exist only for Assam, and only for 9,994 tenders.</p>
          <div className="mt-3 flex items-center gap-3 text-sm"><button className="btn" disabled={page <= 1} onClick={() => set({ page: String(page - 1) })}><ChevronLeft size={16} aria-hidden />Previous</button><span role="status">Page {count(page)} of {count(pages)}</span><button className="btn" disabled={page >= pages} onClick={() => set({ page: String(page + 1) })}>Next<ChevronRight size={16} aria-hidden /></button></div>
        </>}
      </section>}</Tabs>
    </div></>
  )
}

export function SupplierPage() {
  const { id = '' } = useParams()
  const { data, error, refetch } = useApi<SupplierDetail>(`/api/suppliers/${encodeURIComponent(id)}`)
  useEffect(() => { window.scrollTo(0, 0) }, [id])
  useTitle(data && `${data.supplier.name}, supplier`)
  const back = <Link to="/suppliers" className="hit gap-1"><ChevronLeft size={16} aria-hidden />All suppliers</Link>
  if (error) return <PageError title="Firm not shown" error={error} retry={refetch}>{back}</PageError>
  if (!data) return <Loading what="the firm" />
  const s = data.supplier
  return (
    <><PageHead title={s.name} back={back} art="suppliers" sub={<p>{s.wins ? <>Won {count(s.wins)} tender{s.wins === 1 ? '' : 's'} from {data.buyers.length} buyer{data.buyers.length === 1 ? '' : 's'} in this data.</> : 'No wins are recorded in this data.'}{s.bids > 0 && ` Appears in ${count(s.bids)} Assam bid list${s.bids === 1 ? '' : 's'}.`}{s.value != null && ` The awards that can be added up come to ${money(s.value)}.`}</p>}>{s.wins > 0 && <Link className="btn" to={`/network?firm=${id}`}><Waypoints size={16} aria-hidden />Show in network</Link>}</PageHead>
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        {s.uncounted > 0 && <p className="mt-1 max-w-prose text-soft">{count(s.uncounted)} award{s.uncounted === 1 ? ' is' : 's are'} left out of the total, because the value is missing or more than 10 times apart from the estimate.</p>}
        {s.caution && <p className="mt-2 max-w-prose font-medium text-amber">{CAUTION[s.caution]}</p>}
      <Provisional />

      <section className="panel p-4 sm:p-5"><h2>{data.spellings.length === 1 ? 'Name in the source' : `${data.spellings.length} spellings treated as one firm`}</h2>
        <Wide><table className="table mt-1 w-full"><thead><tr><th scope="col">As written</th><th scope="col">State</th><th scope="col" className="num">Won</th><th scope="col" className="num">Bid on</th></tr></thead>
          <tbody>{data.spellings.map((x) => <tr key={x.name + x.source}><td>{x.name}</td><td className="whitespace-nowrap">{SOURCE[x.source]}</td><td className="num">{count(x.wins)}</td><td className="num">{x.source === 'assam' ? count(x.bids) : 'No bid lists'}</td></tr>)}</tbody></table></Wide>
        {data.spellings.length > 1 && <div className="mt-3 max-w-prose text-sm"><h3>Why they are joined</h3>{data.links.length ? <ul className="mt-1 list-disc pl-5">{data.links.map((l) => <li key={l.name_a + l.name_b}>“{l.name_a}” and “{l.name_b}”: {l.why}.</li>)}</ul> : <p>They are the same once spacing, punctuation, capitals, M/s and short forms such as Co and Pvt are ignored.</p>}</div>}
        {data.similar.length > 0 && <div className="mt-4"><h3>Similar names kept separate</h3><p className="text-sm text-soft">These may or may not be the same firm. Their wins are not included here.</p>
          <ul className="mt-1 list-disc space-y-1 pl-5">{data.similar.map((x) => <li key={x.id}><Link to={`/suppliers/${x.id}`}>{x.name}</Link> <span className="text-sm text-soft">{x.why}.</span></li>)}</ul></div>}
      </section>

      {data.buyers.length > 0 && <section className="panel p-4 sm:p-5"><h2>Wins by buyer</h2>
        <Wide><table className="table mt-1 w-full"><thead><tr><th scope="col">Buyer</th><th scope="col" className="num">Won</th><th scope="col" className="num">Award total</th><th scope="col">Tenders published</th></tr></thead>
          <tbody>{data.buyers.map((b) => <tr key={b.state + b.org}><td><Link to={`/tenders?${new URLSearchParams({ supplier_id: id, org: b.org, state: b.state })}`}>{b.org}</Link><br /><span className="text-sm text-soft">{b.state}</span></td><td className="num">{count(b.wins)}<Bar n={b.wins} most={Math.max(...data.buyers.map((x) => x.wins))} /></td><td className="num whitespace-nowrap">{total(b.value, b.uncounted, b.wins)}</td>
            <td className="whitespace-nowrap">{day(b.first)}{b.last !== b.first && ` to ${day(b.last)}`}</td></tr>)}</tbody></table></Wide>
        {data.buyers.some((b) => b.uncounted > 0 && b.value != null) && <p className="mt-2 text-sm text-soft">* Some awards are left out of this total.</p>}</section>}

      {data.wins.length > 0 && <section className="panel p-4 sm:p-5"><h2>Tenders won</h2>
        <Wide><table className="table mt-1 w-full"><thead><tr><th scope="col">Tender</th><th scope="col">Published</th><th scope="col" className="num">Estimate</th><th scope="col" className="num">Award as recorded</th></tr></thead>
          <tbody>{data.wins.map((w) => <tr key={w.ocid}><td className="min-w-60"><Link to={`/tenders/${encodeURIComponent(w.ocid)}?supplier_id=${id}`}>{w.title}</Link><br /><span className="text-sm text-soft">{w.org}</span></td><td className="whitespace-nowrap">{day(w.published)}</td><td className="num whitespace-nowrap">{money(w.estimate)}</td>
            <td className="num whitespace-nowrap">{money(w.value)}{w.value != null && !w.counted && <><br /><span className="text-sm text-amber">Not a usable total</span></>}</td></tr>)}</tbody></table></Wide>
        <p className="mt-3"><Link to={`/tenders?supplier_id=${id}`}>Open {s.wins > data.wins.length ? `all ${count(s.wins)}` : 'these'} in the Tender Explorer</Link></p></section>}
    </div></>
  )
}
