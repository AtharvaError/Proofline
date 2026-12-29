import { ChevronLeft, ChevronRight, Search, SlidersHorizontal } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { count, day, money, STATE, useApi, type Meta, type Page, type State, type SupplierDetail, type Tender } from './api'
import { tr } from './lang'
import TenderDetail from './TenderDetail'
import { Failed, Loading, More, StateTag, TierTag, useTitle } from './ui'

const FILTERS = ['q', 'state', 'fy', 'category', 'org', 'buyer', 'supplier', 'supplier_id', 'pincode', 'min_value', 'max_value', 'bidders', 'indicator', 'indicator_state', 'any_indicator', 'quality', 'tier', 'sort', 'page']
const SHORT: Record<string, string> = { F1: 'Single bid', F2a: 'Under 21 days', F2b: 'Short for its group', F3: 'Far from estimate', F4: 'High share of award value', F7: 'Cancelled or re-tendered' }

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="block text-sm"><span className="mb-1 block font-medium">{label}</span>{children}</label>
}

/** Buyers grouped by organisation, as linked by the pipeline. */
const orgs = (meta: Meta, state: string) => {
  const sum = new Map<string, number>()
  for (const b of meta.buyers) if (b.state === state) sum.set(b.org, (sum.get(b.org) ?? 0) + b.n)
  return [...sum].sort(([a], [b]) => a.localeCompare(b))
}

function Row({ t, here, to }: { t: Tender; here: boolean; to: string }) {
  return (
    <li>
      <Link to={to} aria-current={here || undefined} className={`flex gap-3 border-b border-rule border-l-4 px-4 py-4 text-ink no-underline ${here ? 'border-l-blue bg-wash' : 'border-l-transparent hover:bg-page'}`}>
        <TierTag tier={t.tier} /><span className="min-w-0 flex-1">
        <span className="line-clamp-2 font-semibold leading-snug">{t.title}</span>
        <span className="mt-1 block truncate text-sm text-soft">{t.buyer}</span>
        <span className="block text-sm tabular-nums text-soft">{[t.estimate ? money(t.estimate) : tr('No estimate'), day(t.published)].map(tr).join(', ')}</span>
        {!!t.triggered?.length && <span className="mt-2 flex flex-wrap gap-1.5">{t.triggered.map((c) => <StateTag key={c} state="TRIGGERED">{SHORT[c] ?? c}</StateTag>)}</span>}</span>
      </Link>
    </li>
  )
}

const TIERS: [string, string][] = [['', 'All'], ['A', 'Tier A'], ['B', 'Tier B'], ['NONE', 'No flags'], ['UNKNOWN', 'Can’t compute']]

export default function Explorer() {
  const { ocid } = useParams(), navigate = useNavigate()
  useTitle(ocid ? undefined : 'Tender Explorer')
  const [params] = useSearchParams()
  const [open, setOpen] = useState(false)
  const meta = useApi<Meta>('/api/meta').data
  const query = new URLSearchParams([...params].filter(([k, v]) => FILTERS.includes(k) && v))
  const list = useApi<Page<Tender>>(`/api/tenders?${query}`, true)
  const at = (k: string) => params.get(k) ?? ''
  const set = (changes: Record<string, string>) => {
    const next = new URLSearchParams(params)
    for (const [k, v] of Object.entries({ page: '', ...changes })) v ? next.set(k, v) : next.delete(k)
    next.delete('replay')
    navigate(`/tenders?${next}`)
  }
  const pick = (k: string) => ({ className: 'field', value: at(k), onChange: (e: { target: { value: string } }) => set({ [k]: e.target.value }) })
  /** Text boxes apply on Enter or on leaving the box, so a half-typed word is never searched. */
  const text = (k: string, extra = {}) => ({ key: `${k}=${at(k)}`, className: 'field', defaultValue: at(k), onBlur: (e: React.FocusEvent<HTMLInputElement>) => { const v = e.target.value.trim(); if (v !== at(k) && e.target.validity.valid) set({ [k]: v }) }, ...extra })
  const used = [...query.keys()].filter((k) => !['q', 'sort', 'page', 'tier', 'indicator_state'].includes(k)).length
  const offices = meta?.buyers.filter((b) => b.org === at('org') && (!at('state') || b.state === at('state'))) ?? []
  const firm = useApi<SupplierDetail>(at('supplier_id') ? `/api/suppliers/${encodeURIComponent(at('supplier_id'))}` : null).data?.supplier
  const items = list.data?.items ?? []
  const shown = ocid ?? items[0]?.ocid
  const page = +(at('page') || 1), pages = Math.max(1, Math.ceil((list.data?.total ?? 0) / 25))
  const back = `/tenders?${query}`

  return (
    <div className="lg:grid lg:h-[calc(100dvh-4rem)] lg:grid-cols-[minmax(340px,2fr)_minmax(0,3fr)]">
      <section aria-label="Find tenders" className={`flex min-h-0 flex-col border-r border-line bg-white ${ocid ? 'max-lg:hidden' : ''}`}>
        <header className="px-4 pt-4"><h1 className="text-2xl">{at('sort') && at('sort') !== 'review' ? 'Tenders' : 'Tenders to review first'}</h1>
          <More title="How the tiers work"><ul className="list-disc space-y-1 pl-5 text-sm"><li>Tier A: two or more independent flags.</li><li>Tier B: one independent flag.</li><li>The two checks on bidding time count as one, because they measure the same thing.</li><li>Inside a tier, rarer flags come first, then the larger estimate. There is no score.</li></ul></More></header>
        <form role="search" className="border-b border-line p-3" onSubmit={(e) => { e.preventDefault(); const data = new FormData(e.currentTarget); set(Object.fromEntries(['q', 'supplier', 'pincode', 'min_value', 'max_value', 'bidders'].filter((k) => data.has(k)).map((k) => [k, String(data.get(k)).trim()]))) }}>
          <div className="flex gap-2">
            <input name="q" type="search" aria-label="Search tenders" placeholder="Title, tender ID, buyer, firm or place" maxLength={200} {...text('q')} key={`q=${at('q')}`} />
            <button className="btn btn-main" aria-label="Search"><Search size={17} aria-hidden /></button>
            <button type="button" className="btn" aria-expanded={open} aria-controls="filters" onClick={() => setOpen(!open)}><SlidersHorizontal size={16} aria-hidden />Filters{used > 0 && ` (${used})`}</button>
          </div>
          <div id="filters" hidden={!open} className="mt-3 max-h-[55dvh] overflow-y-auto">
            <div className="grid grid-cols-2 gap-3 p-1">
              <Field label="State"><select {...pick('state')}><option value="">All</option>{meta?.states.map((s) => <option key={s} value={s}>{s}</option>)}</select></Field>
              <Field label="Financial year"><select {...pick('fy')}><option value="">All</option>{meta?.years.map((s) => <option key={s} value={s}>{s}</option>)}</select></Field>
              <div className="col-span-2"><Field label="Buyer"><select {...pick('org')} onChange={(e) => set({ org: e.target.value, buyer: '' })}><option value="">All</option>{meta?.states.map((s) => <optgroup key={s} label={s}>{orgs(meta, s).map(([name, n]) => <option key={name} value={name}>{name} ({count(n)})</option>)}</optgroup>)}</select></Field></div>
              {offices.length > 1 && <div className="col-span-2"><Field label="Office or name as written"><select {...pick('buyer')}><option value="">All {offices.length}</option>{offices.map((b) => <option key={b.id} value={b.id}>{b.name} ({count(b.n)})</option>)}</select></Field></div>}
              <Field label="Category"><select {...pick('category')}><option value="">All</option>{meta?.categories.map((s) => <option key={s} value={s}>{s}</option>)}</select></Field>
              <Field label="Winning firm"><input name="supplier" maxLength={120} {...text('supplier')} key={`s=${at('supplier')}`} /></Field>
              <Field label="Pincode starts with"><input name="pincode" inputMode="numeric" pattern="\d{0,6}" title="Up to 6 digits" {...text('pincode')} key={`p=${at('pincode')}`} /></Field>
              <Field label="Number of bidders"><input name="bidders" type="number" min={1} max={1000} {...text('bidders')} key={`b=${at('bidders')}`} /></Field>
              <Field label="Estimate from (₹)"><input name="min_value" type="number" min={0} step="any" {...text('min_value')} key={`a=${at('min_value')}`} /></Field>
              <Field label="Estimate to (₹)"><input name="max_value" type="number" min={0} step="any" {...text('max_value')} key={`z=${at('max_value')}`} /></Field>
              <Field label="Indicator"><select {...pick('indicator')} onChange={(e) => set({ indicator: e.target.value, ...(e.target.value ? {} : { indicator_state: '' }) })}><option value="">Any</option>{meta?.indicators.map((i) => <option key={i.code} value={i.code}>{i.name}</option>)}</select></Field>
              <Field label="Indicator result"><select {...pick('indicator_state')} disabled={!at('indicator')} value={at('indicator_state') || 'TRIGGERED'}>{(Object.keys(STATE) as State[]).map((s) => <option key={s} value={s}>{STATE[s]}</option>)}</select></Field>
              <Field label="Data quality"><select {...pick('quality')}><option value="">All</option><option value="CONFLICT">Bidder counts conflict</option><option value="INVALID">Has an unusable value</option><option value="CLEAR">No conflict or unusable value</option></select></Field>
              <label className="flex items-center gap-2 self-end pb-2 text-sm"><input type="checkbox" className="size-4" checked={at('any_indicator') === 'true'} onChange={(e) => set({ any_indicator: e.target.checked ? 'true' : '' })} />Any indicator triggered</label>
            </div>
            <p className="p-1 text-sm text-soft">The sources have no district field, so use a pincode or a place name. Individual contractors are shown by code and can’t be searched by name.</p>
          </div>
        </form>
        {at('supplier_id') && <p className="border-b border-line bg-wash px-3 py-2 text-sm">Won by {firm ? <Link to={`/suppliers/${firm.supplier_id}`}>{firm.name}</Link> : 'one supplier'} (provisional name grouping). <button className="text-blue underline underline-offset-2" onClick={() => set({ supplier_id: '' })}>Show all winners</button></p>}
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-line px-3 py-2 text-sm">
          <p role="status">{list.data ? `${count(list.data.total)} tender${list.data.total === 1 ? '' : 's'}` : 'Searching…'}{used + (at('q') ? 1 : 0) > 0 && <Link className="ml-3" to="/tenders">Clear all</Link>}</p>
          <label className="flex items-center gap-2">Sort<select className="field w-auto" value={at('sort') || 'review'} onChange={(e) => set({ sort: e.target.value })}><option value="review">Review first</option><option value="newest">Newest</option><option value="oldest">Oldest</option><option value="value">Highest estimate</option><option value="window">Shortest bidding time</option><option value="gap">Highest award against estimate</option></select></label>
        </div>
        <div role="group" aria-label="Review tier" className="flex gap-1.5 overflow-x-auto border-b border-line px-4 py-2">{TIERS.map(([id, name]) => <button key={id} aria-pressed={at('tier') === id} onClick={() => set({ tier: id })} className={`min-h-9 shrink-0 rounded-full px-3 text-sm font-semibold ${at('tier') === id ? 'bg-blue text-white' : 'bg-wash text-ink hover:bg-band'}`}>{name}</button>)}</div>
        <div className={`min-h-0 flex-1 lg:overflow-y-auto ${list.isPlaceholderData ? 'opacity-60' : ''}`}>
          {list.error ? <Failed error={list.error} retry={list.refetch} /> : !list.data ? <Loading what="tenders" /> : items.length ? (
            <ul>{items.map((t) => <Row key={t.ocid} t={t} here={t.ocid === shown} to={`/tenders/${encodeURIComponent(t.ocid)}?${query}`} />)}</ul>
          ) : <div className="p-6"><p className="font-medium">No tenders match these filters.</p><p className="mt-1 text-soft">Try fewer words, or <Link to="/tenders">clear all filters</Link>.</p></div>}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-1 border-t border-line px-3 py-2 text-sm">
          <button className="btn" disabled={page <= 1} onClick={() => set({ page: String(page - 1) })}><ChevronLeft size={16} aria-hidden />Previous</button>
          <span role="status" className="tabular-nums">Page {count(page)} of {count(pages)}</span>
          <button className="btn" disabled={page >= pages} onClick={() => set({ page: String(page + 1) })}>Next<ChevronRight size={16} aria-hidden /></button>
        </div>
      </section>
      <section aria-label="Tender details" className={`relative min-w-0 lg:overflow-y-auto ${ocid ? '' : 'max-lg:hidden'}`}>
        <Link to={back} className="hit m-3 gap-1 lg:hidden"><ChevronLeft size={16} aria-hidden />Back to the list</Link>
        {shown && <TenderDetail key={shown} ocid={shown} />}
      </section>
    </div>
  )
}
