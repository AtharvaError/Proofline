import { Building2, FileText, Landmark, Search, User, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { count, day, money, useApi, type Meta, type Net, type NetEdge, type NetNode, type Page, type Supplier, type Tender } from './api'
import { PageHead } from './art'
import { Provisional } from './Suppliers'
import { Failed, keepFocus, Loading, PageError, Switch, useTitle, Wide } from './ui'

const COL = 250, GAP = 120, ROW = 62, NODE = 50
const ICON = { buyer: Landmark, firm: Building2, tender: FileText, person: User }
const KIND = { buyer: 'Buyer', firm: 'Firm', tender: 'Tender', person: 'Individual contractor' }

/** The address that puts this node at the centre. */
function centre(n: NetNode, fy: string) {
  const q = new URLSearchParams(n.firm ? { firm: n.firm } : n.org ? { org: n.org, state: n.state! } : { tender: n.tender! })
  if (fy && !n.tender) q.set('fy', fy)
  return `/network?${q}`
}
const pageOf = (n: NetNode) => (n.firm ? `/suppliers/${n.firm}` : n.org ? `/tenders?${new URLSearchParams({ org: n.org, state: n.state! })}` : `/tenders/${encodeURIComponent(n.tender!)}`)
const key = (e: NetEdge) => `${e.from}|${e.to}`
const said = (e: NetEdge) => (e.how === 'won' ? (e.org ? `won ${count(e.n)} tender${e.n === 1 ? '' : 's'}` : 'won') : e.how)

function Diagram({ net, fy, chosen, choose }: { net: Net; fy: string; chosen: string; choose: (e: NetEdge) => void }) {
  const columns = net.columns.filter((c) => c.length)
  const height = Math.max(...columns.map((c) => c.length)) * ROW
  const at = new Map<string, { x: number; y: number }>()
  columns.forEach((c, i) => c.forEach((n, j) => at.set(n.id, { x: i * (COL + GAP), y: (height - c.length * ROW) / 2 + j * ROW + ROW / 2 })))
  const wins = new Set(columns.flat().filter((n) => n.kind === 'firm' || n.kind === 'person').map((n) => n.id))
  return (
    <Wide className="band p-6">
      <div className="relative" style={{ width: columns.length * COL + (columns.length - 1) * GAP, height }}>
        <svg aria-hidden className="mark absolute inset-0 size-full">{net.edges.map((e) => {
          const a = at.get(e.from)!, b = at.get(e.to)!
          const [l, r] = a.x < b.x ? [a, b] : [b, a], right = a.x < b.x ? e.to : e.from
          const x1 = l.x + COL, x2 = r.x, mid = (x1 + x2) / 2, on = key(e) === chosen
          const path = `M${x1},${l.y} C${mid},${l.y} ${mid},${r.y} ${x2},${r.y}`
          return <g key={key(e)} className="cursor-pointer" onClick={() => choose(e)}>
            <path d={path} fill="none" stroke={on ? '#12303f' : e.how === 'won' ? '#3f8fc0' : '#7d98a8'} strokeWidth={1.5 + Math.min(e.n, 24) / 5 + (on ? 1.5 : 0)} {...(e.how === 'won' ? { pathLength: 1, strokeDasharray: 1, className: 'a-line' } : { strokeDasharray: '5 4' })} />
            {e.how === 'won' && <path d={path} fill="none" stroke="#12303f" strokeWidth="4" strokeLinecap="round" strokeDasharray="0.1 31.9" className="a-flow" style={{ animationDirection: wins.has(right) ? 'normal' : 'reverse' }} />}
            <path d={path} fill="none" stroke="transparent" strokeWidth="14"><title>{said(e)}</title></path>
            {e.org && <text x={x2 - 14} y={r.y - 6} textAnchor="end" className="fill-ink text-[14px] font-bold" stroke="var(--color-band)" strokeWidth="4" paintOrder="stroke">{e.n}</text>}</g>
        })}</svg>
        <ul>{columns.flat().map((n) => {
          const p = at.get(n.id)!, Icon = ICON[n.kind], focus = n.id === net.focus.id
          const look = `a-pop absolute flex items-center gap-2 rounded-xl px-3 text-sm leading-tight ${focus ? 'bg-blue font-bold !text-white ring-4 ring-white' : n.kind === 'person' ? 'border border-soft/50 text-ink' : 'border border-line bg-white !text-ink hover:border-blue'}`
          const inside = <><Icon size={16} className="shrink-0" aria-hidden /><span className="min-w-0"><span className="sr-only">{KIND[n.kind]}: </span><span className="line-clamp-2">{n.label}</span></span></>
          return <li key={n.id} title={n.label}>{focus || n.kind === 'person' ? <span aria-current={focus || undefined} className={look} style={{ left: p.x, top: p.y - NODE / 2, width: COL, height: NODE }}>{inside}</span>
            : <Link to={centre(n, fy)} className={`${look} no-underline`} style={{ left: p.x, top: p.y - NODE / 2, width: COL, height: NODE }}>{inside}</Link>}</li>
        })}</ul>
      </div>
    </Wide>
  )
}

/** The records behind one link. They come from the same search as the Tender Explorer. */
function Behind({ e, names, fy, close }: { e: NetEdge; names: Map<string, string>; fy: string; close: () => void }) {
  const q = new URLSearchParams(e.org ? { supplier_id: e.firm!, org: e.org, state: e.state!, ...(fy && { fy }) } : {})
  const { data, error, refetch } = useApi<Page<Tender>>(e.org ? `/api/tenders?${q}&size=25` : null)
  return (
    <section className="panel p-4 sm:p-5" aria-labelledby="behind">
      <div className="flex items-start justify-between gap-3"><h2 id="behind" tabIndex={-1}>{e.org ? 'Tenders behind this link' : 'The record behind this link'}</h2><button className="btn w-10 px-0" onClick={close} aria-label="Close this list"><X size={18} aria-hidden /></button></div>
      <p className="mt-1">{e.org ? `${names.get(`firm:${e.firm}`)} won ${count(e.n)} from ${e.org}, ${e.state}${fy && `, in ${fy}`}` : e.how === 'asked for bids' ? `${names.get(e.from)} asked for bids: ${names.get(e.to)}` : `${names.get(e.to)} ${e.how === 'won' ? 'won' : 'bid for'}: ${names.get(e.from)}`}.</p>
      {e.tender ? <p className="mt-2"><Link to={`/tenders/${encodeURIComponent(e.tender)}`}>Open the tender with its bids and source record</Link></p>
        : error ? <Failed error={error} retry={refetch} /> : !data ? <Loading what="the tenders" /> : <>
          <ul className="mt-3 divide-y divide-rule">{data.items.map((t) => <li key={t.ocid} className="py-2"><Link to={`/tenders/${encodeURIComponent(t.ocid)}`}>{t.title}</Link><br /><span className="text-sm text-soft">{t.tender_id}, published {day(t.published)}. Estimate: {money(t.estimate)}. </span><Link className="text-sm" to={`/network?tender=${encodeURIComponent(t.ocid)}`} >Show in network<span className="sr-only">: {t.tender_id}</span></Link></li>)}</ul>
          {data.total > data.items.length && <p className="mt-2"><Link to={`/tenders?${q}`}>Open all {count(data.total)} in the Tender Explorer</Link></p>}</>}
    </section>
  )
}

/** One box finds firms, buyers and tenders. */
function Start({ meta }: { meta: Meta | undefined }) {
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? '', words = q.toLowerCase().split(/\s+/).filter(Boolean)
  const firms = useApi<Page<Supplier>>(q ? `/api/suppliers?${new URLSearchParams({ q, won: 'true', size: '6' })}` : null)
  const tenders = useApi<Page<Tender>>(q ? `/api/tenders?${new URLSearchParams({ q, size: '6' })}` : null)
  const buyers = q && meta ? [...new Map(meta.buyers.map((b) => [`${b.state}:${b.org}`, b])).values()].filter((b) => words.every((w) => b.org.toLowerCase().includes(w))).slice(0, 6) : []
  const error = firms.error ?? tenders.error
  const groups: [string, { to: string; name: string; note: string }[]][] = [
    ['Buyers', buyers.map((b) => ({ to: `/network?${new URLSearchParams({ org: b.org, state: b.state })}`, name: b.org, note: b.state }))],
    ['Firms', (firms.data?.items ?? []).map((s) => ({ to: `/network?firm=${s.supplier_id}`, name: s.name, note: `won ${count(s.wins)}` }))],
    ['Tenders', (tenders.data?.items ?? []).map((t) => ({ to: `/network?tender=${encodeURIComponent(t.ocid)}`, name: t.title, note: t.tender_id }))],
  ]
  const found = groups.filter(([, items]) => items.length), ready = !q || (firms.data && tenders.data && meta)
  return (
    <section className="panel p-5 sm:p-7"><form role="search" className="mx-auto flex max-w-3xl items-end gap-2" onSubmit={(e) => { e.preventDefault(); setParams({ q: String(new FormData(e.currentTarget).get('q')).trim() }) }}>
      <label className="min-w-0 grow font-medium">Find a firm, a buyer or a tender<input name="q" type="search" required maxLength={120} defaultValue={q} key={q} className="field mt-1.5 !min-h-12 !text-base font-normal" /></label><button className="btn btn-main !min-h-12"><Search size={16} aria-hidden />Search</button></form>
      {error ? <Failed error={error} /> : !ready ? <Loading what="the results" /> : q && <div role="status" className="mt-6">{found.length ? <div className="grid gap-8 lg:grid-cols-3">{found.map(([name, items]) => <div key={name} className="min-w-0"><h2>{name}</h2><ul className="mt-1 divide-y divide-rule">{items.map((x) => <li key={x.to} className="py-2.5"><Link to={x.to} className="line-clamp-2">{x.name}</Link><span className="text-sm text-soft">{x.note}</span></li>)}</ul></div>)}</div>
        : <p>Nothing matches. Try fewer words. Individual contractors can’t be searched by name.</p>}</div>}
    </section>
  )
}

export default function Network() {
  const [params, setParams] = useSearchParams()
  const meta = useApi<Meta>('/api/meta').data
  const query = new URLSearchParams([...params].filter(([k, v]) => ['firm', 'org', 'state', 'tender', 'fy'].includes(k) && v))
  const started = query.has('firm') || query.has('org') || query.has('tender')
  const fy = query.get('fy') ?? '', view = params.get('view') === 'table' ? 'table' : 'diagram'
  const { data: net, error, refetch, isPlaceholderData } = useApi<Net>(started ? `/api/network?${query}` : null, true) // the old picture stays until the new one is ready, so focus is not lost
  const [picked, setPicked] = useState<{ query: string; edge: NetEdge } | null>(null)
  const edge = picked?.query === query.toString() ? picked.edge : null // a new centre clears the choice
  const before = useRef('')
  const now = net?.focus.id ?? ''
  useEffect(() => { // a box was moved to the centre: bring the diagram back into view
    if (before.current && now && before.current !== now) document.getElementById('centre')?.focus()
    if (now) before.current = now
  }, [now])
  useTitle(!started ? 'Relationship Network' : net && `Network: ${net.focus.label.slice(0, 80)}`)
  const intro = <PageHead title="Relationship Network" art="network" sub="Who bought from whom. Winning often is not a sign of wrongdoing." />
  if (error) return <PageError title="Network not shown" error={error} retry={refetch}><Link to="/network">Choose another start</Link></PageError>
  if (!started) return <>{intro}<div className="mx-auto max-w-6xl space-y-5 px-4 py-8 sm:px-6"><Start meta={meta} /></div></>
  if (!net) return <Loading what="the network" />
  const names = new Map(net.columns.flat().map((n) => [n.id, n.label]))
  const isTender = net.focus.kind === 'tender'
  const choose = (e: NetEdge) => { setPicked({ query: query.toString(), edge: e }); setTimeout(() => document.getElementById('behind')?.focus(), 60) }
  const table = (
    <Wide className="p-5"><table className="table mt-1 w-full"><thead><tr>{isTender ? <><th scope="col">Name</th><th scope="col">Role</th></> : <><th scope="col">Firm</th><th scope="col">Buyer</th><th scope="col" className="num">Tenders won</th></>}<th scope="col"><span className="sr-only">Records</span></th></tr></thead>
          <tbody>{net.edges.map((e) => {
            const who = isTender ? names.get(e.from === net.focus.id ? e.to : e.from)! : names.get(`firm:${e.firm}`)!
            return <tr key={key(e)}><td>{who}</td>{isTender ? <td>{e.how}</td> : <><td>{e.org}<br /><span className="text-sm text-soft">{e.state}</span></td><td className="num">{count(e.n)}</td></>}
              <td className="text-right"><button className="btn" aria-label={`Show records: ${who}${e.org ? `, ${e.org}` : ''}`} onClick={() => choose(e)}>Show records</button></td></tr>
          })}</tbody></table></Wide>
  )
  const thing = net.focus.kind === 'buyer' ? 'firm' : 'buyer'
  return (
    <>{intro}
    <div className="mx-auto max-w-6xl space-y-5 px-4 py-8 sm:px-6">
      <section className={`panel overflow-hidden ${isPlaceholderData ? 'opacity-60' : ''}`} aria-labelledby="centre">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line p-4">
          <div className="min-w-0"><p className="text-sm text-soft">{KIND[net.focus.kind]} at the centre</p><h2 id="centre" tabIndex={-1} className="scroll-mt-8">{net.focus.label}</h2><Provisional /><p className="mt-1 flex flex-wrap gap-x-4 text-sm"><Link className="hit" to={pageOf(net.focus)}>{net.focus.kind === 'firm' ? 'Open the firm’s page' : net.focus.kind === 'buyer' ? 'Open its tenders' : 'Open the tender'}</Link><Link className="hit" to="/network">Choose another start</Link></p></div>
          <div className="flex flex-wrap items-end gap-3">{net.edges.length > 0 && <Switch label="View" at={view} go={(v) => setParams((p) => { v === 'table' ? p.set('view', v) : p.delete('view'); return p }, { replace: true })} items={[['diagram', 'Diagram'], ['table', 'Table']]} />}
          {!isTender && <label className="text-sm font-medium">Financial year<select className="field mt-1 font-normal" value={fy} onChange={(e) => setParams((p) => { e.target.value ? p.set('fy', e.target.value) : p.delete('fy'); return p }, { replace: true })}><option value="">All</option>{meta?.years.map((y) => <option key={y} value={y}>{y}</option>)}</select></label>}</div>
        </div>
        {net.edges.length === 0 ? <p className="p-4">{net.note ?? `No wins by firms are recorded here${fy ? ` for ${fy}` : ''}.`}</p> : <>
          {view === 'diagram' ? <Diagram net={net} fy={fy} chosen={edge ? key(edge) : ''} choose={choose} /> : table}
          <div className="space-y-1 border-t border-line p-4 text-sm text-soft">
            <p>{isTender ? 'Solid line: won. Dashed line: bid, or asked for bids.' : 'Numbers are tenders won. Moving dots run from the buyer to the winner.'} Select a box to centre it, or a line to see its tenders.</p>
            {!isTender && <p>{net.shown < net.of ? `Showing the ${net.shown} ${thing}s with the most tenders, of ${count(net.of)}.` : `Showing all ${count(net.of)} ${thing}${net.of === 1 ? '' : 's'}.`} The last column shows up to 3 more for each.</p>}
            {isTender && net.shown < net.of && <p>Showing {net.shown} of {count(net.of)} bidders.</p>}
            {net.note && <p>{net.note}</p>}
          </div></>}
      </section>
      {edge && <Behind key={key(edge)} e={edge} names={names} fy={fy} close={() => { setPicked(null); keepFocus() }} />}
    </div></>
  )
}
