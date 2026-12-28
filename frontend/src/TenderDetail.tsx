import { FileJson, FolderPlus, Link2, RotateCcw, Waypoints } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { CAUTION, day, money, REASON, show, useApi, type Detail, type Indicator, type Page, type Raw, type Tender } from './api'
import { Art } from './art'
import { Show } from './motion'
import ReplayDialog from './Replay'
import SaveDialog from './SaveDialog'
import { BidCounts, Dialog, Failed, FixTag, Loading, More, Out, PriceRuler, StateTag, useTitle, WindowRuler, Wide } from './ui'

const PORTAL: Record<string, string> = { assam: 'https://assamtenders.gov.in', hp: 'https://hptenders.gov.in' }
const ORDER = ['TRIGGERED', 'NOT_TRIGGERED', 'CANNOT_COMPUTE']

export function EvidenceCard({ x, onReplay, onSave }: { x: Indicator; onReplay: () => void; onSave?: () => void }) {
  const done = x.state !== 'CANNOT_COMPUTE'
  return (
    <article className="panel p-5" aria-label={x.name}><Show>
      {(x.code === 'F1' || x.code === 'F7') && x.state === 'TRIGGERED' && <Art name={x.code} className="night float-right mb-2 ml-4 h-24 w-40 rounded-xl p-3 max-sm:hidden" />}
      <header className="flex items-start justify-between gap-3"><h3 className="text-xl font-bold">{x.name}</h3><StateTag state={x.state} /></header>
      <WindowRuler x={done ? x : { ...x, value: null }} />
      <PriceRuler x={x} />
      <BidCounts x={x} />
      {x.reason && x.reason !== 'MISSING' && !x.explanation.startsWith(REASON[x.reason]) && <p className="mt-1 text-sm font-semibold">{REASON[x.reason] ?? x.reason}</p>}
      <p className="mt-1">{x.explanation}</p>
      {done && <p className="sum mt-2 w-fit"><span className="text-soft">Calculation: </span>{x.calculation}</p>}
      <div className="noprint mt-3 flex flex-wrap items-center gap-2"><button className="btn btn-main" onClick={onReplay} aria-label={`Replay evidence for ${x.name}`}><RotateCcw size={16} aria-hidden />Replay evidence</button>
        {onSave && <button className="btn" onClick={onSave} aria-label={`Save evidence for ${x.name}`}><FolderPlus size={16} aria-hidden />Save evidence</button>}</div>
      <div className="mt-3"><More title="Values, formula and rule">
        <Wide><table className="table w-full text-sm">
          <caption className="sr-only">Values used</caption>
          <thead><tr><th scope="col">Value used</th><th scope="col">In the source</th><th scope="col">After cleaning</th></tr></thead>
          <tbody>{x.inputs.map((i) => <tr key={i.path}><td>{i.label}<br /><span className="break-all text-soft">{i.path}</span></td><td>{show(i.raw)}</td><td>{show(i.value)}</td></tr>)}</tbody>
        </table></Wide>
        <dl className="mt-3 grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[7rem_1fr]">
          <dt className="text-soft">Formula</dt><dd>{x.formula}</dd>
          <dt className="text-soft">Rule</dt><dd><Out href={x.rule_url}>{x.rule}</Out> <span className="text-soft">({x.rule_kind}, version {x.version})</span></dd>
        </dl></More></div>
    </Show></article>
  )
}

/** The facts a reader looks for first. */
function KeyFacts({ d }: { d: Detail }) {
  const t = d.tender, counts = [...new Set(d.indicators.find((x) => x.code === 'F1')?.inputs.map((i) => i.value).filter((v) => typeof v === 'number') ?? [])]
  const cells: [string, React.ReactNode, boolean?][] = [
    ['Days to bid', t.clear_days ?? 'Not known'],
    ['Bids', counts.length ? counts.join(' or ') : 'Not recorded', counts.length > 1],
    ['Estimate', money(t.estimate)], ['Award', money(t.award_value)],
    ['Winner', d.winner?.kind === 'firm' ? <Link to={`/suppliers/${d.winner.id}`}>{t.supplier}</Link> : t.supplier ?? 'Not recorded'],
  ]
  return <dl className="mt-4 flex flex-wrap overflow-hidden rounded-xl bg-white text-ink">{cells.map(([k, v, warn]) => (
    <div key={k} className={`min-w-28 flex-1 border-b border-r border-rule px-3 py-2 ${warn ? 'bg-amberwash' : ''} ${k === 'Winner' ? 'basis-48' : ''}`}><dt className="text-sm text-soft">{k}{warn && ' (conflict)'}</dt><dd className={`font-head font-bold leading-tight ${k === 'Winner' || /^No/.test(String(v)) ? 'text-lg' : 'text-2xl'}`}>{v}</dd></div>))}</dl>
}

/** The same work put out more than once, in order. */
function Calls({ d }: { d: Detail }) {
  const step = (e: Detail['earlier'][number], name: string) => <li key={e.ocid} className="flex min-w-0 flex-1 basis-40 flex-col rounded border border-line bg-white px-3 py-2"><span className="text-sm text-soft">{name}</span><Link to={`/tenders/${encodeURIComponent(e.ocid)}`}>{e.tender_id}</Link><span className="text-sm">{day(e.published)}<br />{money(e.estimate)}</span></li>
  return (
    <section><h2>Tenders with the same title</h2>
      <ol className="mt-2 flex flex-wrap gap-2">
        {d.earlier.map((e) => step(e, 'Earlier'))}
        <li className="flex min-w-0 flex-1 basis-40 flex-col rounded border-2 border-ink bg-white px-3 py-2"><span className="text-sm text-soft">This tender</span><b>{d.tender.tender_id}</b><span className="text-sm">{day(d.tender.published)}<br />{money(d.tender.estimate)}</span></li>
        {d.later.map((e) => step(e, `Later, ${e.days === 0 ? 'same day' : `${e.days} day${e.days === 1 ? '' : 's'}`} after the change`))}
      </ol>
      <p className="mt-2 text-sm text-soft">Matched by buyer and title. The source does not link them.</p>
    </section>
  )
}

function RawDialog({ ocid, inputs, onClose }: { ocid: string; inputs: Indicator['inputs']; onClose: () => void }) {
  const { data, error } = useApi<Raw>(`/api/tenders/${encodeURIComponent(ocid)}/raw`)
  const keys = inputs.filter((i) => i.raw != null && i.raw !== '').map((i) => [`"${i.path.split('.').pop()}"`, String(i.raw)])
  return (
    <Dialog title="Source record" sub={ocid} onClose={onClose}>
      {error ? <Failed error={error} /> : !data ? <Loading what="the source record" /> : <div className="p-5">
        <p className="max-w-3xl">This is record {data.position.toLocaleString('en-IN')} in <b>{data.source.file}</b>, before any cleaning. Lines used by the indicators are marked.
          {data.people_coded > 0 && ` Names of ${data.people_coded} individual ${data.people_coded === 1 ? 'contractor is' : 'contractors are'} replaced by a code.`} Contact details are withheld.</p>
        <p className="mt-2 break-all text-sm text-soft">SHA-256 of the full stored record: {data.sha256}</p>
        <p className="mt-2"><Out href={data.source.link}>Open the published dataset</Out></p>
        <pre className="mt-4 overflow-x-auto rounded border border-line bg-page p-3 text-[13px] leading-relaxed" role="region" aria-label="Source record text" tabIndex={0}>{JSON.stringify(data.record, null, 2).split('\n').map((line, i) => keys.some(([k, v]) => line.includes(k) && line.includes(v)) ? <mark key={i} className="block bg-[#ffe9a8] font-semibold">{line}</mark> : line + '\n')}</pre>
      </div>}
    </Dialog>
  )
}

function Related({ t }: { t: Tender }) {
  const q = new URLSearchParams({ buyer: t.buyer_id, ...(t.category && { category: t.category }), ...(t.fy && { fy: t.fy }) })
  const { data } = useApi<Page<Tender>>(`/api/tenders?${q}&size=5`)
  const items = data?.items.filter((x) => x.ocid !== t.ocid).slice(0, 4) ?? []
  return (
    <More fold title="Same buyer, category and year">
      {items.length ? <><ul className="mt-2 space-y-1.5">{items.map((x) => <li key={x.ocid}><Link to={`/tenders/${encodeURIComponent(x.ocid)}?${q}`}>{x.title}</Link> <span className="text-sm text-soft">{day(x.published)}</span></li>)}</ul><p className="mt-2"><Link to={`/tenders?${q}`}>See all {data!.total}</Link></p></>
        : data && <p className="mt-1 text-soft">No other tenders in this group.</p>}
    </More>
  )
}

export default function TenderDetail({ ocid }: { ocid: string }) {
  const { data, error, refetch } = useApi<Detail>(`/api/tenders/${encodeURIComponent(ocid)}`)
  const [params, setParams] = useSearchParams()
  const { ocid: chosen } = useParams() // none when the first result is shown beside the list
  useTitle(chosen && data ? `${data.tender.title.slice(0, 80)}, ${data.tender.tender_id}` : undefined)
  const [raw, setRaw] = useState(false)
  const [copied, setCopied] = useState('')
  const [saving, setSaving] = useState<{ code: string; name: string } | null>(null)
  if (error) return <Failed error={error} retry={refetch} />
  if (!data) return <Loading what="the tender" />
  const t = data.tender
  const setReplay = (code: string) => setParams((p) => { code ? p.set('replay', code) : p.delete('replay'); return p }, { replace: true })
  const replay = data.indicators.find((x) => x.code === params.get('replay'))
  const copy = () => navigator.clipboard.writeText(`${location.origin}/tenders/${encodeURIComponent(ocid)}`).then(() => setCopied('Link copied'), () => setCopied('Copy failed. Use the address bar'))
  const facts: [string, string][] = [
    ['Tender ID', t.tender_id],
    ['Method', t.method_raw ?? 'Not recorded'], ['Category', t.category ?? 'Not recorded'], ['Contract type', t.contract_type ?? 'Not recorded'],
    ['Place', [t.place, t.pincode].filter(Boolean).join(', ') || 'Not recorded'],
  ]
  return (
    <div>
      <header className="night px-4 py-6 sm:px-8">
        <p className="text-sm text-white/80">{t.buyer}, {t.state}</p>
        <h1 className="mt-1 text-2xl sm:text-3xl">{t.title}</h1>
        <p className="mt-1 text-sm font-semibold">{data.headline}</p>
        <KeyFacts d={data} />
        <div className="mt-3"><More title="Read it in plain words"><p className="max-w-prose">{data.summary}</p></More></div>
        <div className="noprint mt-4 flex flex-wrap items-center gap-2">
          <button className="btn btn-main" onClick={() => setSaving({ code: '', name: '' })}><FolderPlus size={16} aria-hidden />Save to a case</button>
          <button className="btn" onClick={() => setRaw(true)}><FileJson size={16} aria-hidden />See source record</button>
          <Link className="btn" to={`/network?tender=${encodeURIComponent(ocid)}`}><Waypoints size={16} aria-hidden />Show in network</Link>
          <button className="btn" onClick={copy}><Link2 size={16} aria-hidden />Copy link</button><span role="status" className="text-sm">{copied}</span>
        </div>
      </header>
      <div className="space-y-8 p-4 sm:p-8">

      <section><h2 className="mb-3">Evidence</h2><div className="space-y-4">{[...data.indicators].sort((a, b) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state)).map((x) => <EvidenceCard key={x.code} x={x} onReplay={() => setReplay(x.code)} onSave={() => setSaving({ code: x.code, name: x.name })} />)}</div></section>

      <section><h2>Timeline</h2>
        <Show><ol className="relative mt-4 grid gap-y-3 sm:auto-cols-fr sm:grid-flow-col"><li aria-hidden role="presentation" className="a-growx absolute left-0 top-0 h-1 w-full rounded bg-not max-sm:hidden" />{data.timeline.map((e, n) => (
          <li key={e.label} className="relative border-line pl-5 pr-2 max-sm:border-l-2 sm:pl-0 sm:pt-5"><i style={{ animationDelay: `${n * 0.14}s` }} className={`a-pop absolute size-4 rounded-full border-2 max-sm:-left-[9px] max-sm:top-1 sm:-top-1.5 sm:left-0 ${e.at ? 'border-blue bg-blue' : 'border-[#8a97a8] bg-page'}`} />
            <span className="block text-sm font-medium leading-snug">{e.label}</span><span className={`text-sm ${e.at ? '' : 'text-soft'}`}>{day(e.at, true)}</span></li>
        ))}</ol></Show>
      </section>

      {(data.earlier.length > 0 || data.later.length > 0) && <Calls d={data} />}

      <div>
      <More fold title="Tender details" note={t.method_raw}>
        <dl className="mt-2 grid gap-x-6 sm:grid-cols-2">{facts.map(([k, v]) => <div key={k} className="flex justify-between gap-4 border-b border-rule py-1.5"><dt className="text-soft">{k}</dt><dd className="text-right">{v}</dd></div>)}</dl>
        {data.winner && (data.winner.names.length > 1 || data.winner.caution) && <div className="mt-3 max-w-prose border-l-4 border-line pl-3">
          <h3>About the winner’s name</h3>
          {data.winner.names.length > 1 && <><p>These spellings are treated as one firm:</p><ul className="list-disc pl-5">{data.winner.names.map((n) => <li key={n}>{n}</li>)}</ul></>}
          {data.winner.links.map((l) => <p key={l.name_a + l.name_b} className="mt-1 text-sm text-soft">“{l.name_a}” and “{l.name_b}”: {l.why}.</p>)}
          {data.winner.caution && <p className="mt-1">{CAUTION[data.winner.caution]}</p>}
          <p className="mt-1"><Link to={`/tenders?supplier_id=${data.winner.id}`}>See tenders won under {data.winner.names.length > 1 ? 'these names' : 'this name'}</Link></p>
        </div>}
        {data.buyer_link.rule && data.buyer_link.rule !== 'SOURCE_LEVEL' && <p className="mt-3 max-w-prose">Buyer grouped with <b>{data.buyer_link.org}</b>. {data.buyer_link.why[data.buyer_link.rule]}.</p>}
        {t.description && t.description !== t.title && <p className="mt-3 max-w-prose">{t.description}</p>}
      </More>

      <More fold title="Bids" note={data.bids.length ? `${data.bids.length} listed` : 'No bid list'}>
        {data.bids.length ? <Wide><table className="table mt-1 w-full"><thead><tr><th scope="col">Bidder</th><th scope="col">Submitted</th><th scope="col">Status</th></tr></thead>
          <tbody>{data.bids.map((b, i) => <tr key={i}><td>{b.bidder ?? 'Not named'}</td><td>{day(b.submitted)}</td><td>{b.status ?? 'Not recorded'}</td></tr>)}</tbody></table></Wide> : <p className="mt-1 text-soft">The source has no bid list for this tender.</p>}
        {data.cppp.length > 0 && <p className="mt-3">CPPP, the central portal, also lists this tender: {data.cppp.map((c) => `${c.bids ?? 'no'} bid${c.bids === 1 ? '' : 's'} recorded${c.award_date ? `, award dated ${day(c.award_date)}` : ''}`).join('; ')}.</p>}
      </More>

      <More fold title="Changes made to this record" note={data.ledger.length}>
        {data.ledger.length ? <Wide><table className="table mt-1 w-full text-sm"><thead><tr><th scope="col">Field</th><th scope="col">In the source</th><th scope="col">After cleaning</th><th scope="col">Status and reason</th></tr></thead>
          <tbody>{data.ledger.map((l, i) => <tr key={i}><td className="break-all">{l.field}</td><td>{show(l.original)}</td><td>{l.normalized ?? 'Left empty'}</td><td><FixTag status={l.status} /> {l.reason}</td></tr>)}</tbody></table></Wide> : <p className="mt-1">No changes were needed.</p>}
      </More>

      <Related t={t} />

      <More fold title="Check it at the source" note={t.tender_id}>
        <p className="mt-1 max-w-prose">This record comes from <Out href={data.source.link}>{data.source.title}</Out> (licence: {data.source.licence}). You can also search for tender ID <b>{t.tender_id}</b> on the <Out href={PORTAL[t.source]}>official state portal</Out>, though older tenders may no longer be listed.</p>
      </More>
      </div>

      </div>
      {saving && <SaveDialog ocid={ocid} code={saving.code} what={saving.name ? `“${saving.name}” for ${t.title}` : t.title} onClose={() => setSaving(null)} />}
      {raw && <RawDialog ocid={ocid} inputs={data.indicators.flatMap((x) => x.inputs)} onClose={() => setRaw(false)} />}
      {replay && <ReplayDialog ocid={ocid} code={replay.code} title={t.title} onClose={() => setReplay('')} onRaw={() => { setReplay(''); setRaw(true) }} />}
    </div>
  )
}
