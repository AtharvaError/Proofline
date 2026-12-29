import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { day, money, useApi } from './api'
import { PageHead } from './art'
import { DataTable, Percent, SaveFinding, SourceReplay, TenderLink, type Item } from './InvestigationShared'
import { Failed, Loading, useTitle } from './ui'

export function FeaturedInvestigation() {
  const { data, error } = useApi<Item>('/api/discovery/summary')
  if (error) return <Failed error={error} />
  return <section className="panel p-5 space-y-3"><p className="font-semibold text-teal">Featured investigation</p><h2>17 Offices</h2><p>Follow related agricultural office projects, recorded awards and unanswered questions.</p>{data && <><p>{data.families} candidate families · {data.evaluations} evaluation comparisons · {data.reissues} reissue leads</p>{data.featured && <p className="font-head text-2xl"><Percent value={data.featured.complete.suppliers[0]?.annual[0]?.share} /> annual buyer share → <Percent value={data.featured.complete.suppliers[0]?.value_share} /> family value share</p>}</>}<div className="flex flex-wrap gap-3"><Link className="btn btn-main" to="/tenders/ocds-f5kvwu-2021_DAASC_23257_2">Open the agricultural office tender</Link><Link className="btn" to="/discover?family=2021_DAASC_23257">Discover 17 related projects</Link></div></section>
}

function Distribution({ d, title }: { d: Item; title: string }) {
  return <section className="space-y-2"><h3>{title}</h3><p>{d.tenders} tenders · {d.recorded_awards} recorded supplier awards · {d.missing_outcomes} missing outcomes · {d.excluded_amounts} excluded amounts</p><p>Eligible value denominator: {money(d.total_eligible_value)}. Count denominator: {d.recorded_awards} supplier awards.</p>{!d.concentration_available && <p>At least five tenders are required for concentration analysis.</p>}<DataTable caption="Supplier distribution" heads={['Supplier', 'Wins', 'Award count share', 'Eligible value', 'Family value share', 'Annual buyer share']} rows={d.suppliers.map((s: Item) => [<>{s.supplier}{s.uncertain_identity && <small className="block text-amber">Uncertain supplier identity</small>}</>, s.wins, <Percent value={s.count_share} />, money(s.value), d.concentration_available ? <Percent value={s.value_share} /> : 'Not calculated', s.annual.map((a: Item) => <span key={a.fy} className="block">{a.fy}: <Percent value={a.share} /> ({money(a.supplier_value)} / {money(a.total)}; {a.eligible_awards} eligible awards)</span>)])} /></section>
}

function Family({ id }: { id: string }) {
  const { data: f, error } = useApi<Item>(`/api/families/${encodeURIComponent(id)}`)
  const [excluded, setExcluded] = useState<string[]>([])
  if (error) return <Failed error={error} />
  if (!f) return <Loading what="the project family" />
  return <article className="panel p-5 space-y-5"><header><h2>{id}</h2><p className="mt-2 text-amber">Provisional automated grouping. Review membership before drawing conclusions.</p><p>{f.inconsistent_dates} records have inconsistent dates. Original dates are preserved.</p></header><Distribution d={f.complete} title="Complete candidate family" /><Distribution d={f.consistent} title="Date-consistent subset" /><DataTable caption="Family members and grouping decisions" heads={['Review', 'Tender', 'Source dates', 'Award', 'Grouping explanation']} rows={f.members.map((m: Item) => [<label className="flex gap-2"><input type="checkbox" checked={excluded.includes(m.ocid)} onChange={e => setExcluded(e.target.checked ? [...excluded, m.ocid] : excluded.filter(o => o !== m.ocid))} />Exclude in case</label>, <><TenderLink ocid={m.ocid} /> <p className="max-w-sm">{m.title}</p></>, <><p>Published: {day(m.published)}</p><p>Closes: {day(m.closes)}</p><p>Opens: {day(m.opens)}</p>{m.date_problems.map((p: string) => <b key={p} className="block text-red">{p}</b>)}</>, <>{money(m.award_value)}<p>{m.supplier ?? 'Missing outcome'}</p></>, <dl className="text-sm">{Object.entries(m.grouping_decision).map(([k, v]) => <div key={k}><dt className="inline font-semibold">{k}: </dt><dd className="inline">{String(v)}<br /></dd></div>)}</dl>])} /><p>Selected exclusions recalculate the family comparison when saved inside an investigation.</p><SaveFinding findingId={`family:${id}`} excluded={excluded} /><SourceReplay id={`family:${id}`} /><Link to={`/discover?tab=evaluations&batch=${encodeURIComponent(f.members[0].batch)}`}>Inspect differing bidder evaluation results</Link></article>
}

function EvaluationMatrix({ items }: { items: Item[] }) {
  const firms = [...new Set(items.map(r => r.firm))], tenders = [...new Set(items.flatMap(r => [r.rejected_ocid, r.accepted_ocid]))]
  return <DataTable caption="Recorded evaluation stages; cells open source evidence" heads={['Firm', ...tenders.map(o => o.replace(/^ocds-[^-]+-/, ''))]} rows={firms.map(f => [f, ...tenders.map(o => { const r = items.find(r => r.firm === f && [r.rejected_ocid, r.accepted_ocid].includes(o)); return r ? <Link to={`/tenders/${encodeURIComponent(o)}?evidence=bid`}>{r.rejected_ocid === o ? r.rejected_stage : r.accepted_stage}</Link> : 'No comparable entry' })])} />
}

function Evaluations({ batch }: { batch: string }) {
  const { data, error } = useApi<Item>(`/api/evaluations?batch=${encodeURIComponent(batch)}`)
  if (error) return <Failed error={error} />
  if (!data) return <Loading what="evaluation comparisons" />
  return <div className="space-y-5"><p>{data.total} candidate pairs across {data.batches} batches; {data.identical_estimates} pairs with identical estimates.</p><p className="panel bg-amberwash p-4">Review leads. Eligibility conditions, capacity restrictions and missing evaluation documents remain unresolved. Differing outcomes alone do not establish discriminatory evaluation.</p>{[...new Set(data.items.map((r: Item) => r.batch))].map((b) => <section key={String(b)} className="panel p-5 space-y-4"><h2>{String(b)}</h2><EvaluationMatrix items={data.items.filter((r: Item) => r.batch === b)} /><details><summary>Inspect differences, save and request records</summary>{data.items.filter((r: Item) => r.batch === b).map((r: Item) => <div className="border-t border-line py-4 space-y-2" key={r.id}><h3>{r.firm}</h3><p><TenderLink ocid={r.rejected_ocid} />: {r.rejected_stage} — {money(r.rejected_estimate)}</p><p><TenderLink ocid={r.accepted_ocid} />: {r.accepted_stage} — {money(r.accepted_estimate)}</p><p>{r.estimate_comparison}</p><SaveFinding findingId={r.id} /><SourceReplay id={r.id} /></div>)}</details></section>)}</div>
}

export function ReissueTimeline({ r }: { r: Item }) {
  const start = new Date(r.original_publication).getTime(), end = new Date(r.replacement_opening).getTime(), span = Math.max(1, end - start)
  const bar = (from: string, to: string, color: string) => <div className={`h-5 rounded ${color}`} style={{ marginLeft: `${Math.max(0, 100 * (new Date(from).getTime() - start) / span)}%`, width: `${Math.max(.5, 100 * (new Date(to).getTime() - new Date(from).getTime()) / span)}%` }} />
  return <section className="space-y-3"><div aria-hidden className="space-y-3 rounded-xl bg-wash p-4">{bar(r.original_publication, r.original_opening, 'bg-blue')}{bar(r.cancellation, r.replacement_publication, 'bg-amber')}{bar(r.replacement_publication, r.replacement_opening, 'bg-teal')}</div><DataTable caption="Timeline on one scale" heads={['Measurement', 'From', 'To', 'Days']} rows={[
    ['Original scheduled window', day(r.original_publication), day(r.original_opening), r.original_scheduled_clear_days], ['Elapsed until cancellation', day(r.original_publication), day(r.cancellation), r.elapsed_until_cancellation], ['Cancellation to republication', day(r.cancellation), day(r.replacement_publication), r.gap_days], ['Replacement window', day(r.replacement_publication), day(r.replacement_opening), r.replacement_clear_days],
  ]} /><p>{r.window_definition}</p></section>
}

function Reissues() {
  const { data, error } = useApi<Item>('/api/reissues')
  if (error) return <Failed error={error} />
  if (!data) return <Loading what="reissue timelines" />
  return <div className="space-y-5"><p>{data.total} candidate pairs. Review rule: unchanged estimate, gap of at least {data.rule.min_gap_days} days, shorter replacement window and F2a triggered. This review rule is separate from legal thresholds.</p>{[...data.items].sort((a, b) => Number(b.original_tender === '2022_APDCL_25618_1') - Number(a.original_tender === '2022_APDCL_25618_1')).map((r: Item) => <article className="panel p-5 space-y-4" key={r.id}><h2>{r.original_tender} → {r.replacement_tender}</h2><ReissueTimeline r={r} /><DataTable caption="Original and proposed replacement side by side" heads={['Field', 'Original source', 'Replacement source']} rows={['title', 'buyer', 'method', 'estimate'].map(k => [k, k === 'estimate' ? money(r[`original_${k}`]) : r[`original_${k}`], k === 'estimate' ? money(r[`replacement_${k}`]) : r[`replacement_${k}`]])} /><div className="flex gap-4"><TenderLink ocid={r.original_ocid}>Original source record</TenderLink><TenderLink ocid={r.replacement_ocid}>Replacement source record</TenderLink></div><p className="text-amber">{r.match_uncertainty}</p>{r.date_problems.map((p: string) => <p key={p} className="text-red">{p}</p>)}<SaveFinding findingId={r.id} /><SourceReplay id={r.id} /></article>)}</div>
}

export function RelatedFindings({ ocid }: { ocid: string }) {
  const { data } = useApi<Item>(`/api/families?ocid=${encodeURIComponent(ocid)}`)
  return <section className="panel p-4 space-y-2"><h2>Related investigation findings</h2>{data?.items.length ? data.items.map((f: Item) => <p key={f.id}><Link to={`/discover?family=${encodeURIComponent(f.id)}`}>{f.members} related projects: {f.id}</Link></p>) : <Link to="/discover">Explore provisional families, evaluation comparisons and reissues</Link>}</section>
}

export function DateQuality() {
  const { data, error } = useApi<Item[]>('/api/discovery/date-quality')
  return <section className="panel p-5"><h2>Date-order problems and comparison exclusions</h2>{error ? <Failed error={error} /> : !data ? <Loading what="date checks" /> : <><p>{data.length} records need date verification. Inconsistent family members remain visible and are excluded from the date-consistent comparison.</p><details><summary>Show affected records</summary><DataTable caption="Source dates preserved" heads={['Tender', 'Published', 'Closes', 'Opens']} rows={data.map(r => [<TenderLink ocid={r.ocid} />, day(r.published), day(r.closes), day(r.opens)])} /></details></>}</section>
}

export default function Discover() {
  useTitle('Discover')
  const [params, setParams] = useSearchParams(), tab = params.get('tab') ?? 'families'
  const [query, setQuery] = useState(params.get('q') ?? '')
  const { data, error } = useApi<Item>(`/api/families?q=${encodeURIComponent(params.get('q') ?? '')}&page=${params.get('page') ?? 1}`)
  return <><PageHead title="Discover" art="cases" sub="Provisional patterns, traceable evidence and alternative explanations." /><div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6"><nav aria-label="Discovery views" className="flex flex-wrap gap-2">{[['families', 'Project families'], ['evaluations', 'Evaluation consistency'], ['reissues', 'Cancellation and reissue']].map(([k, v]) => <button className={`btn ${tab === k ? 'btn-main' : ''}`} aria-pressed={tab === k} onClick={() => setParams({ tab: k })} key={k}>{v}</button>)}</nav>{tab === 'evaluations' ? <Evaluations batch={params.get('batch') ?? ''} /> : tab === 'reissues' ? <Reissues /> : params.get('family') ? <><Link to="/discover">All project families</Link><Family key={params.get('family')} id={params.get('family')!} /></> : <><form className="flex gap-2" onSubmit={e => { e.preventDefault(); setParams({ q: query }) }}><label className="grow">Search project families<input className="field mt-1" value={query} onChange={e => setQuery(e.target.value)} maxLength={200} /></label><button className="btn self-end">Search</button></form>{error ? <Failed error={error} /> : !data ? <Loading what="candidate project families" /> : <><p>{data.total} provisional families. At least two matching records form a candidate; five are needed for concentration.</p><DataTable caption="Candidate families" heads={['Family', 'Buyer', 'Members', 'Estimate', 'Inconsistent dates']} rows={data.items.map((f: Item) => [<Link to={`/discover?family=${encodeURIComponent(f.id)}`}>{f.id}</Link>, f.buyer, f.members, money(f.estimate), f.inconsistent_dates])} /><div className="flex gap-3"><button className="btn" disabled={data.page <= 1} onClick={() => setParams({ q: query, page: String(data.page - 1) })}>Previous</button><button className="btn" disabled={data.page * data.size >= data.total} onClick={() => setParams({ q: query, page: String(data.page + 1) })}>Next</button></div></>}</>}</div></>
}
