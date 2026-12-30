import { ChevronRight, FileJson, FolderPlus, Link2, RotateCcw, Waypoints } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { CAUTION, day, money, REASON, show, useApi, type Detail, type Indicator, type Page, type Raw, type Tender } from './api'
import Life from './Life'
import { Show } from './motion'
import ReplayDialog from './Replay'
import SaveDialog from './SaveDialog'
import Sensitivity from './Sensitivity'
import { RelatedFindings } from './Discover'
import { Provisional } from './Suppliers'
import { BidCounts, Dialog, Failed, FixTag, Loading, More, Out, PriceRuler, StateTag, Tabs, ThresholdBar, TierTag, useTitle, Wide } from './ui'
import { Plain } from './Words'

const ORDER = ['TRIGGERED', 'NOT_TRIGGERED', 'CANNOT_COMPUTE']

export function EvidenceCard({ x, all, onReplay, onSave, onScenario }: { x: Indicator; all?: Indicator[]; onReplay: () => void; onSave?: () => void; onScenario?: () => void }) {
  const done = x.state !== 'CANNOT_COMPUTE'
  return (
    <article className="panel overflow-clip p-5 sm:p-6" aria-label={x.name}><Show>
      <header className="flex items-start justify-between gap-3"><h3 className="text-xl font-bold">{x.name}{x.code === 'F4' && <Provisional />}</h3><span className={x.state === 'TRIGGERED' ? 'a-stamp shrink-0' : 'shrink-0'}><StateTag state={x.state} /></span></header>
      <ThresholdBar x={x} all={all} />
      <PriceRuler x={x} />
      <BidCounts x={x} />
      {x.reason && x.reason !== 'MISSING' && !x.explanation.startsWith(REASON[x.reason]) && <p className="mt-2 text-sm font-semibold">{REASON[x.reason] ?? x.reason}</p>}
      <Plain className="mt-2 max-w-prose">{x.explanation}</Plain>
      {done && <p className="sum mt-3 w-fit"><span className="text-soft">Calculation: </span>{x.calculation}</p>}
      {x.ask && <div className="mt-4 rounded-xl bg-amberwash px-4 py-3"><h4 className="font-head font-bold text-amber">Question to ask</h4><p className="mt-0.5">{x.ask}</p></div>}
      <div className="noprint mt-4 flex flex-wrap items-center gap-2"><button className="btn btn-main" onClick={onReplay} aria-label={`Replay evidence for ${x.name}`}><RotateCcw size={16} aria-hidden />Replay evidence</button>
        {onSave && <button className="saves btn" onClick={onSave} aria-label={`Save evidence for ${x.name}`}><FolderPlus size={16} aria-hidden />Save evidence</button>}{onScenario && <button className="btn" onClick={onScenario}>What would change this finding?</button>}</div>
      <div className="mt-4"><More title="Show technical details">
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
    [t.awards > 1 ? 'Largest award winner' : 'Winner', d.winner?.kind === 'firm' ? <Link to={`/suppliers/${d.winner.id}`}>{t.supplier}</Link> : t.supplier ?? 'Not recorded'],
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
        <p className="max-w-3xl">{`This is record ${data.position.toLocaleString('en-IN')} in ${data.source.file}, before any cleaning. Lines used by the indicators are marked.`}{data.people_coded > 0 && ` Names of ${data.people_coded} individual ${data.people_coded === 1 ? 'contractor is' : 'contractors are'} replaced by a code.`} Contact details are withheld.</p>
        <p className="mt-2 break-all text-sm text-soft">SHA-256 of the full stored record: {data.sha256}</p>
        <p className="mt-2"><Out href={data.source.site}>Open the official tender website</Out><span className="mx-3" aria-hidden>|</span><Out href={data.source.link}>Open the open data page</Out></p>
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
    <section className="panel p-5"><h2>Same buyer, category and year</h2>
      {items.length ? <><ul className="mt-2 space-y-1.5">{items.map((x) => <li key={x.ocid}><Link to={`/tenders/${encodeURIComponent(x.ocid)}?${q}`}>{x.title}</Link> <span className="text-sm text-soft">{day(x.published)}</span></li>)}</ul><p className="mt-2"><Link to={`/tenders?${q}`}>See all {data!.total}</Link></p></>
        : data && <p className="mt-1 text-soft">No other tenders in this group.</p>}
    </section>
  )
}

export default function TenderDetail({ ocid }: { ocid: string }) {
  const { data, error, refetch } = useApi<Detail>(`/api/tenders/${encodeURIComponent(ocid)}`)
  const [params, setParams] = useSearchParams()
  const { ocid: chosen } = useParams() // none when the first result is shown beside the list
  useTitle(chosen && data ? `${data.tender.title.slice(0, 80)}, ${data.tender.tender_id}` : undefined)
  const [raw, setRaw] = useState(false)
  const [scenario, setScenario] = useState('')
  const [others, setOthers] = useState(false)
  const [copied, setCopied] = useState('')
  const [saving, setSaving] = useState<{ code: string; name: string } | null>(null)
  if (error) return <Failed error={error} retry={refetch} />
  if (!data) return <Loading what="the tender" />
  const t = data.tender
  const setReplay = (code: string) => setParams((p) => { code ? p.set('replay', code) : p.delete('replay'); return p }, { replace: true })
  const replay = data.indicators.find((x) => x.code === params.get('replay'))
  const copy = () => navigator.clipboard.writeText(`${location.origin}/tenders/${encodeURIComponent(ocid)}`).then(() => setCopied('Link copied'), () => setCopied('Copy failed. Use the address bar'))
  const tab = ['timeline', 'bids', 'repairs', 'related', 'details'].find((x) => x === params.get('tab')) ?? (params.get('evidence') === 'bid' ? 'bids' : 'evidence')
  const sorted = [...data.indicators].sort((a, b) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state))
  const first = sorted.filter((x) => x.state === 'TRIGGERED'), rest = sorted.filter((x) => x.state !== 'TRIGGERED')
  const card = (x: Indicator) => <EvidenceCard key={x.code} x={x} all={data.indicators} onReplay={() => setReplay(x.code)} onSave={() => setSaving({ code: x.code, name: x.name })} onScenario={() => setScenario(x.code)} />
  const facts: [string, string][] = [
    ['Tender ID', t.tender_id],
    ['Method', t.method_raw ?? 'Not recorded'], ['Category', t.category ?? 'Not recorded'], ['Contract type', t.contract_type ?? 'Not recorded'],
    ['Place', [t.place, t.pincode].filter(Boolean).join(', ') || 'Not recorded'],
  ]
  return (
    <div>
      <header className="band px-4 py-6 sm:px-8">
        <p className="text-sm text-soft">{t.buyer}, {t.state}</p>
        <div className="mt-1 flex items-start gap-3"><TierTag tier={t.tier} /><h1 className="text-2xl sm:text-3xl">{t.title}</h1></div>
        <p className="mt-1 text-sm font-semibold">{data.headline}</p>
        <KeyFacts d={data} />
        <div className="mt-3"><More title="Read it in plain words"><p className="max-w-prose">{data.summary}</p></More></div>
        <div className="noprint mt-4 flex flex-wrap items-center gap-2">
          <button className="saves btn btn-main" onClick={() => setSaving({ code: '', name: '' })}><FolderPlus size={16} aria-hidden />Save to a case</button>
          <button className="btn" onClick={() => setRaw(true)}><FileJson size={16} aria-hidden />See source record</button>
          <Link className="btn" to={`/network?tender=${encodeURIComponent(ocid)}`}><Waypoints size={16} aria-hidden />Show in network</Link>
          <button className="btn" onClick={copy}><Link2 size={16} aria-hidden />Copy link</button><span role="status" className="text-sm">{copied}</span>
        </div>
      </header>
      <div className="px-4 pb-10 pt-5 sm:px-8">
      {data.date_problems?.length ? <p className="panel bg-amberwash p-4 mb-4">Closing dates need verification: {data.date_problems.join("; ")}. The scheduled window needs documentary verification.</p> : null}
      <div className="mb-5"><RelatedFindings ocid={ocid} /></div>
      <Tabs label="Parts of this tender" at={tab} go={(id) => setParams((p) => { id === 'evidence' ? p.delete('tab') : p.set('tab', id); return p }, { replace: true })}
        tabs={[['evidence', 'Evidence'], ['timeline', 'Timeline'], ['bids', 'Bids', data.bids.length], ['repairs', 'Repairs', data.ledger.length], ['related', 'Related'], ['details', 'Details']]}>
      {tab === 'evidence' && <div className="space-y-5">
        <h2 className="sr-only">Evidence</h2>
        {first.length ? first.map(card) : <p className="panel p-5">No defined risk indicators triggered. That does not clear the tender.</p>}
        {rest.length > 0 && <><button className="btn" aria-expanded={others} onClick={() => setOthers(!others)}><ChevronRight size={16} aria-hidden className={others ? 'rotate-90' : ''} />{others ? 'Hide other checks' : `Show other checks (${rest.length})`}</button>
          {others && rest.map(card)}</>}
      </div>}
      {tab === 'timeline' && <Life d={data} />}
      {tab === 'bids' && <section className="panel p-5"><h2>Bids</h2>
        {data.bids.length ? <Wide><table className="table mt-1 w-full"><thead><tr><th scope="col">Bidder</th><th scope="col">Submitted</th><th scope="col">Status</th></tr></thead>
          <tbody>{data.bids.map((b, i) => <tr key={i}><td>{b.bidder ?? 'Not named'}</td><td>{day(b.submitted)}</td><td>{b.status ?? 'Not recorded'}</td></tr>)}</tbody></table></Wide> : <p className="mt-1 text-soft">The source has no bid list for this tender.</p>}
        {data.cppp.length > 0 && <p className="mt-3">CPPP, the central portal, also lists this tender: {data.cppp.map((c) => `${c.bids ?? 'no'} bid${c.bids === 1 ? '' : 's'} recorded${c.award_date ? `, award dated ${day(c.award_date)}` : ''}`).join('; ')}.</p>}
      </section>}
      {tab === 'repairs' && <section className="panel p-5"><h2>Changes made to this record</h2>
        {data.ledger.length ? <Wide><table className="table mt-1 w-full text-sm"><thead><tr><th scope="col">Field</th><th scope="col">In the source</th><th scope="col">After cleaning</th><th scope="col">Status and reason</th></tr></thead>
          <tbody>{data.ledger.map((l, i) => <tr key={i}><td className="break-all">{l.field}</td><td>{show(l.original)}</td><td>{l.normalized ?? 'Left empty'}</td><td><FixTag status={l.status} /> {l.reason}</td></tr>)}</tbody></table></Wide> : <p className="mt-1">No changes were needed.</p>}
      </section>}
      {tab === 'related' && <div className="space-y-6">
        {(data.earlier.length > 0 || data.later.length > 0) && <Calls d={data} />}
        <Related t={t} /></div>}
      {tab === 'details' && <section className="panel p-5"><h2>Tender details</h2>
        <dl className="mt-2 grid gap-x-6 sm:grid-cols-2">{facts.map(([k, v]) => <div key={k} className="flex justify-between gap-4 border-b border-rule py-1.5"><dt className="text-soft">{k}</dt><dd className="text-right">{v}</dd></div>)}</dl>
        {data.winner && (data.winner.names.length > 1 || data.winner.caution) && <div className="mt-3 max-w-prose border-l-4 border-line pl-3">
          <h3>About the winner’s name</h3>
          {data.winner.names.length > 1 && <><p>These spellings are treated as one firm:</p><ul className="list-disc pl-5">{data.winner.names.map((n) => <li key={n}>{n}</li>)}</ul></>}
          {data.winner.links.map((l) => <p key={l.name_a + l.name_b} className="mt-1 text-sm text-soft">“{l.name_a}” and “{l.name_b}”: {l.why}.</p>)}
          {data.winner.caution && <p className="mt-1">{CAUTION[data.winner.caution]}</p>}
          <p className="mt-1"><Link to={`/tenders?supplier_id=${data.winner.id}`}>See tenders won under {data.winner.names.length > 1 ? 'these names' : 'this name'}</Link></p>
        </div>}
        {data.buyer_link.rule && data.buyer_link.rule !== 'SOURCE_LEVEL' && <p className="mt-3 max-w-prose">{`Buyer grouped with ${data.buyer_link.org}.`} {data.buyer_link.why[data.buyer_link.rule]}.</p>}
        {t.description && t.description !== t.title && <p className="mt-3 max-w-prose">{t.description}</p>}
        <h3 className="mt-6">Check it at the source</h3>
        <p className="mt-1 max-w-prose">This tender was published on the <Out href={data.source.site}>{data.source.site_name}</Out>{`. Search there for tender ID ${t.tender_id}. Older tenders may no longer be listed.`}</p>
        <p className="mt-2 max-w-prose"><Out href={data.source.link}>Open data page</Out>{`. Data: ${data.source.title}. Licence: ${data.source.licence}.`}</p>
      </section>}
      </Tabs>
      </div>
      {scenario && <Sensitivity ocid={ocid} code={scenario} onClose={() => setScenario("")} />}
      {saving && <SaveDialog ocid={ocid} code={saving.code} what={saving.name ? `“${saving.name}” for ${t.title}` : t.title} onClose={() => setSaving(null)} />}
      {raw && <RawDialog ocid={ocid} inputs={data.indicators.flatMap((x) => x.inputs)} onClose={() => setRaw(false)} />}
      {replay && <ReplayDialog ocid={ocid} all={data.indicators} code={replay.code} title={t.title} onClose={() => setReplay('')} onRaw={() => { setReplay(''); setRaw(true) }} />}
    </div>
  )
}
