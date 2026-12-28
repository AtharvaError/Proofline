import { Building2, FileText, Landmark, Search, User, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { count, day, money, useApi, type Meta, type Net, type NetEdge, type NetNode, type Page, type Supplier, type Tender } from './api'
import { Provisional } from './Suppliers'
import { Failed, keepFocus, Loading, PageError, useTitle, Wide } from './ui'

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
  const columns = net.columns.filter(c => c.length)
  const height = Math.max(480, ...columns.map(c => c.length * 64 + 48))
  const width = Math.max(800, 180 + (columns.length - 1) * 300)
  const at = new Map<string, { x: number; y: number; w: number }>()
  columns.forEach((c, i) => c.forEach((n, j) => {
    const w = n.id === net.focus.id ? 140 : 218
    at.set(n.id, { x: i === 0 ? 20 : 180 + (i - 1) * 300 + 44, y: (height - c.length * 64) / 2 + j * 64 + 32, w })
  }))
  return (
    <Wide className="network-viewport">
      <div className="network-canvas" style={{ width, height }}>
        <svg aria-hidden className="absolute inset-0 size-full">
          <defs>
            <linearGradient id="link-light"><stop stopColor="#77766d" stopOpacity=".45"/><stop offset=".55" stopColor="#a53500"/><stop offset="1" stopColor="#a53500" stopOpacity=".75"/></linearGradient>
            <filter id="line-glow" x="-30%" y="-60%" width="160%" height="220%"><feGaussianBlur stdDeviation="3"/></filter>
          </defs>
          {net.edges.map(e => {
            const a = at.get(e.from), b = at.get(e.to)
            if (!a || !b) return null
            const [l, r] = a.x < b.x ? [a, b] : [b, a]
            const x1 = l.x + l.w, x2 = r.x, mid = (x1 + x2) / 2
            const path = `M${x1},${l.y} C${mid},${l.y} ${mid},${r.y} ${x2},${r.y}`
            const on = key(e) === chosen
            return <g key={key(e)} className="cursor-pointer" onClick={() => choose(e)}>
              <path d={path} fill="none" stroke="#a53500" strokeWidth={on ? 5 : 3} opacity=".32" />
              <path d={path} fill="none" stroke="url(#link-light)" strokeWidth={on ? 2.7 : 1.4} strokeDasharray={e.how === 'won' ? undefined : '5 4'}/>
              <circle cx={x2 - 5} cy={r.y} r="3" fill="#a53500"/>
              <path d={path} fill="none" stroke="transparent" strokeWidth="16"><title>{said(e)}</title></path>
            </g>
          })}
        </svg>
        <ul>{columns.flat().map(n => {
          const p = at.get(n.id)!, Icon = ICON[n.kind], focus = n.id === net.focus.id
          const style = { left: p.x, top: p.y, width: p.w }
          const inside = <><span className="network-node-icon"><Icon size={16} aria-hidden /></span><span className="min-w-0"><small>{KIND[n.kind]}</small><span className="line-clamp-2">{n.label}</span></span></>
          return <li key={n.id} title={n.label}>{focus ?
            <span id="network-focus" aria-current className="network-focus" style={style}><span className="network-orb"><Icon size={25} aria-hidden /></span><span>{n.label}</span><small>Current focus</small></span>
            : n.kind === 'person' ? <span className="network-node" style={style}>{inside}</span>
            : <Link to={centre(n, fy)} className="network-node" style={style}>{inside}</Link>}</li>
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

function Start({ meta }: { meta: Meta | undefined }) {
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const found = useApi<Page<Supplier>>(q ? `/api/suppliers?${new URLSearchParams({ q, won: 'true', size: '10' })}` : null)
  const [, go] = useSearchParams()
  const buyers = [...new Map(meta?.buyers.map((b) => [`${b.state}:${b.org}`, b])).values()].sort((a, b) => a.org.localeCompare(b.org))
  return (
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <section className="panel min-w-0 p-4 sm:p-5"><h2>Start from a firm</h2>
        <form role="search" className="mt-3 flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); setParams({ q: String(new FormData(e.currentTarget).get('q')).trim() }) }}>
          <label className="min-w-0 grow text-sm font-medium">Firm name, any spelling<input name="q" type="search" required maxLength={120} defaultValue={q} key={q} className="field mt-1 font-normal" /></label><button className="btn btn-main"><Search size={16} aria-hidden />Search</button></form>
        {found.error ? <Failed error={found.error} retry={found.refetch} /> : q && (!found.data ? <Loading what="firms" /> : <><p role="status" className="mt-3 text-sm">{found.data.total === 0 ? 'No firm that won a tender matches. Individual contractors are not shown.' : `${count(found.data.total)} firm${found.data.total === 1 ? '' : 's'} with a win${found.data.total > 10 ? ', first 10 shown' : ''}`}</p>
          <ul className="mt-1 divide-y divide-rule">{found.data.items.map((s) => <li key={s.supplier_id} className="py-1.5"><Link to={`/network?firm=${s.supplier_id}`}>{s.name}</Link> <span className="text-sm text-soft">won {count(s.wins)}</span></li>)}</ul></>)}</section>
      <section className="panel min-w-0 p-4 sm:p-5"><h2>Start from a buyer</h2>
        <form className="mt-3 flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); const b = buyers[+String(new FormData(e.currentTarget).get('buyer'))]; if (b) go({ org: b.org, state: b.state }) }}>
          <label className="min-w-0 grow text-sm font-medium">Buyer<select name="buyer" className="field mt-1 font-normal">{meta?.states.map((s) => <optgroup key={s} label={s}>{buyers.map((b, i) => b.state === s && <option key={i} value={i}>{b.org}</option>)}</optgroup>)}</select></label><button className="btn btn-main" disabled={!meta}>Show</button></form>
        <h2 className="mt-6">Start from a tender</h2><p className="mt-1">Open any tender in the <Link to="/tenders">Tender Explorer</Link> and choose “Show in network”.</p></section>
    </div>
  )
}

export default function Network() {
  const [params, setParams] = useSearchParams()
  const meta = useApi<Meta>('/api/meta').data
  const query = new URLSearchParams([...params].filter(([k, v]) => ['firm', 'org', 'state', 'tender', 'fy'].includes(k) && v))
  const started = query.has('firm') || query.has('org') || query.has('tender')
  const fy = query.get('fy') ?? ''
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
  const intro = <><h1>Relationship Network</h1><p className="mt-2 max-w-prose text-soft">Who bought from whom, one step at a time. Every link is a count of tenders in this data, and you can open the tenders behind it. Winning often is not a sign of wrongdoing.</p></>
  if (error) return <PageError title="Network not shown" error={error} retry={refetch}><Link to="/network">Choose another start</Link></PageError>
  if (!started) return <div className="mx-auto max-w-6xl space-y-5 p-4 sm:p-6"><header>{intro}</header><Provisional /><Start meta={meta} /></div>
  if (!net) return <Loading what="the network" />
  const names = new Map(net.columns.flat().map((n) => [n.id, n.label]))
  const isTender = net.focus.kind === 'tender'
  const choose = (e: NetEdge) => { setPicked({ query: query.toString(), edge: e }); setTimeout(() => document.getElementById('behind')?.focus(), 60) }
  const thing = net.focus.kind === 'buyer' ? 'firm' : 'buyer'
  return (
    <div className="mx-auto max-w-6xl space-y-5 p-4 sm:p-6">
      <header>{intro}</header>
      <Provisional />
      <section className={`panel ${isPlaceholderData ? 'opacity-60' : ''}`} aria-labelledby="centre">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line p-4">
          <div className="min-w-0"><p className="text-sm text-soft">{KIND[net.focus.kind]} at the centre</p><h2 id="centre" tabIndex={-1} className="scroll-mt-8">{net.focus.label}</h2><p className="mt-1 flex flex-wrap gap-x-4 text-sm"><Link className="hit" to={pageOf(net.focus)}>{net.focus.kind === 'firm' ? 'Open the firm’s page' : net.focus.kind === 'buyer' ? 'Open its tenders' : 'Open the tender'}</Link><Link className="hit" to="/network">Choose another start</Link></p></div>
          {!isTender && <label className="text-sm font-medium">Financial year<select className="field mt-1 font-normal" value={fy} onChange={(e) => setParams((p) => { e.target.value ? p.set('fy', e.target.value) : p.delete('fy'); return p }, { replace: true })}><option value="">All</option>{meta?.years.map((y) => <option key={y}>{y}</option>)}</select></label>}
        </div>
        {net.edges.length === 0 ? <p className="p-4">{net.note ?? `No wins by firms are recorded here${fy ? ` for ${fy}` : ''}.`}</p> : <>
          <Diagram net={net} fy={fy} chosen={edge ? key(edge) : ''} choose={choose} />
          <div className="space-y-1 border-t border-line p-4 text-sm text-soft">
            <p>{isTender ? 'Solid line: won. Dashed line: bid, or asked for bids.' : 'The number on a line is how many tenders the firm won from that buyer. Thicker lines mean more.'} Select a box to move it to the centre, or a line to see its records.</p>
            {!isTender && <p>{net.shown < net.of ? `Showing the ${net.shown} ${thing}s with the most tenders, of ${count(net.of)}.` : `Showing all ${count(net.of)} ${thing}${net.of === 1 ? '' : 's'}.`} The last column shows up to 3 more links for each, so it is not complete.</p>}
            {isTender && net.shown < net.of && <p>Showing {net.shown} of {count(net.of)} bidders.</p>}
            {net.note && <p>{net.note}</p>}
          </div></>}
      </section>
      {edge && <Behind key={key(edge)} e={edge} names={names} fy={fy} close={() => { setPicked(null); keepFocus() }} />}
      {net.edges.length > 0 && <section className="panel p-4 sm:p-5"><h2>The same links as a table</h2>
        <Wide><table className="table mt-1 w-full"><thead><tr>{isTender ? <><th scope="col">Name</th><th scope="col">Role</th></> : <><th scope="col">Firm</th><th scope="col">Buyer</th><th scope="col" className="num">Tenders won</th></>}<th scope="col"><span className="sr-only">Records</span></th></tr></thead>
          <tbody>{net.edges.map((e) => {
            const who = isTender ? names.get(e.from === net.focus.id ? e.to : e.from)! : names.get(`firm:${e.firm}`)!
            return <tr key={key(e)}><td>{who}</td>{isTender ? <td>{e.how}</td> : <><td>{e.org}<br /><span className="text-sm text-soft">{e.state}</span></td><td className="num">{count(e.n)}</td></>}
              <td className="text-right"><button className="btn" aria-label={`Show records: ${who}${e.org ? `, ${e.org}` : ''}`} onClick={() => choose(e)}>Show records</button></td></tr>
          })}</tbody></table></Wide></section>}
    </div>
  )
}


