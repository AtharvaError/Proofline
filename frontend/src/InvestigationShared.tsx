import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { useApi, useSend, type CaseRow } from './api'
import { Failed, Loading, Wide } from './ui'

export type Item = Record<string, any>
export type Workspace = Record<'findings' | 'documents' | 'facts' | 'scenarios' | 'corrections' | 'comparisons' | 'requests', Item[]> & { outcomes: string[]; current_revisions?: Item[] }
export const OUTCOMES = ['Awaiting documents', 'Evidence received', 'Partially resolved', 'Finding supported', 'Finding revised', 'Finding withdrawn', 'Insufficient evidence']

export function DataTable({ caption, heads, rows }: { caption: string; heads: string[]; rows: ReactNode[][] }) {
  return <Wide><table className="table w-full"><caption className="text-left font-semibold py-2">{caption}</caption><thead><tr>{heads.map(h => <th scope="col" key={h}>{h}</th>)}</tr></thead><tbody>{rows.map((r, i) => <tr key={i}>{r.map((v, j) => <td key={j}>{v ?? 'Not recorded'}</td>)}</tr>)}</tbody></table></Wide>
}
export const TenderLink = ({ ocid, children }: { ocid: string; children?: ReactNode }) => <Link to={`/tenders/${encodeURIComponent(ocid)}`}>{children ?? ocid.replace(/^ocds-[^-]+-/, '')}</Link>
export const Percent = ({ value }: { value?: number | null }) => <>{value == null ? 'Not calculated' : `${(100 * value).toFixed(1)}%`}</>

export function CasePicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { data, error } = useApi<CaseRow[]>('/api/cases')
  return <label className="block text-sm font-medium">Investigation<select className="field mt-1" value={value} required onChange={e => onChange(e.target.value)}><option value="">Choose an investigation</option>{data?.map(c => <option value={c.id} key={c.id}>{c.title}</option>)}</select>{error && <Failed error={error} />}{data?.length === 0 && <Link to="/cases">Create an investigation</Link>}</label>
}

export function SaveFinding({ findingId, excluded = [] }: { findingId: string; excluded?: string[] }) {
  const [open, setOpen] = useState(false), [caseId, setCase] = useState(''), [saved, setSaved] = useState(false)
  const send = useSend()
  return <div className="saves noprint space-y-2"><button className="btn btn-main" onClick={() => setOpen(!open)}>Save comparison</button>{open && <form className="panel p-4 space-y-3" onSubmit={async e => { e.preventDefault(); setSaved(false); await send.mutateAsync(['POST', `/api/cases/${caseId}/findings`, { finding_id: findingId, excluded }]).then(() => setSaved(true)).catch(() => {}) }}><CasePicker value={caseId} onChange={setCase} /><button className="btn" disabled={send.isPending}>Save finding and evidence snapshot</button>{saved && <p role="status">Saved. <Link to={`/cases/${caseId}`}>Open investigation</Link></p>}{send.error && <Failed error={send.error} />}</form>}</div>
}

export function SourceReplay({ id }: { id: string }) {
  const [open, setOpen] = useState(false)
  const { data, error } = useApi<Item>(open ? `/api/findings/${encodeURIComponent(id)}/replay` : null)
  return <details onToggle={e => setOpen(e.currentTarget.open)}><summary>Replay grouping and source evidence</summary>{error ? <Failed error={error} /> : !data ? open && <Loading what="source evidence" /> : <div className="space-y-2"><p>Rule version: {data.rule_version}. Processed: {data.processed_at}</p><p className="break-all text-sm">Rules SHA-256: {data.rules_sha256}</p><DataTable caption="Source citations" heads={['Tender', 'Source', 'Record', 'SHA-256']} rows={data.sources.map((s: Item) => [<TenderLink ocid={s.ocid} />, s.source, s.record_number, <span className="break-all text-xs">{s.sha256}</span>])} /></div>}</details>
}
