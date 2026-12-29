import { ChevronLeft, TriangleAlert } from 'lucide-react'
import { Link, useParams, useSearchParams } from 'react-router'
import { useApi, type Compare } from './api'
import { PageHead } from './art'
import InvestigationWorkspace from './InvestigationWorkspace'
import { Loading, PageError, StateTag, useTitle } from './ui'

const MOST = 4 // more columns than this can't be read side by side

export default function CompareTenders() {
  const { id } = useParams()
  const [params, setParams] = useSearchParams()
  const { data: c, error, refetch } = useApi<Compare>(`/api/cases/${encodeURIComponent(id ?? '')}/compare`)
  useTitle(c && `Compare tenders: ${c.title}`)
  const back = <Link to={`/cases/${id}`} className="hit gap-1"><ChevronLeft size={16} aria-hidden />Back to the case</Link>
  if (error) return <PageError title="Comparison not shown" error={error} retry={refetch}>{back}</PageError>
  if (!c) return <Loading what="the comparison" />
  const asked = params.getAll('t')
  const shown = c.tenders.map((_, i) => i).filter((i) => (asked.length ? asked.includes(c.tenders[i].ocid) : true)).slice(0, MOST)
  const onlyDifferent = params.get('different') === 'true'
  const differs = (cells: { text: string }[]) => new Set(shown.map((i) => cells[i].text)).size > 1
  const groups = c.parts.flatMap((p) => p.rows).find((r) => r.label === 'Compared with')?.cells ?? []
  const toggle = (i: number) => {
    const next = shown.includes(i) ? shown.filter((x) => x !== i) : [...shown, i]
    setParams((p) => { p.delete('t'); next.sort((a, b) => a - b).forEach((x) => p.append('t', c.tenders[x].ocid)); return p }, { replace: true, preventScrollReset: true })
  }
  return (
    <><PageHead title={`Compare tenders: ${c.title}`} back={back} art="F3" sub={<p className="font-semibold">{c.notice}</p>} />
    <div className="mx-auto max-w-6xl space-y-5 px-4 py-8 sm:px-6">
      <InvestigationWorkspace caseId={id ?? ""} mode="boq" />
      {c.tenders.length < 2 ? <p>A comparison needs at least two tenders. Add another from the <Link to="/tenders">Tender Explorer</Link>.</p> : <>
        <div className="noprint panel flex flex-wrap items-start gap-x-8 gap-y-3 p-4">
          <fieldset className="min-w-0"><legend className="text-sm font-medium">Tenders to show, 2 to {MOST}</legend>
            {c.tenders.map((t, i) => <label key={t.ocid} className="mt-1.5 flex items-start gap-2 text-sm"><input type="checkbox" className="mt-0.5 size-4 shrink-0" checked={shown.includes(i)} disabled={shown.includes(i) ? shown.length <= 2 : shown.length >= MOST} onChange={() => toggle(i)} /><span>{t.title} <span className="text-soft">({t.tender_id})</span></span></label>)}</fieldset>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4" checked={onlyDifferent} onChange={(e) => setParams((p) => { e.target.checked ? p.set('different', 'true') : p.delete('different'); return p }, { replace: true, preventScrollReset: true })} />Show only rows that differ</label>
        </div>
        {groups.length > 0 && (differs(groups) || shown.some((i) => !groups[i].known)) && <p className="flex gap-2.5 rounded-md border border-amber/40 bg-amberwash p-3"><TriangleAlert size={18} className="mt-0.5 shrink-0 text-amber" aria-hidden /><span className="max-w-prose">These tenders are not like for like. Their state, method, value band or financial year differs or is missing, so a gap between them may be normal. Each check compares a tender with its own group, shown in the row “Compared with”.</span></p>}
        <div className="panel overflow-x-auto" tabIndex={0} role="region" aria-label="Comparison table">
          <table className="table w-full table-fixed" style={{ minWidth: 150 + shown.length * 230 }}>
            <colgroup><col style={{ width: 150 }} />{shown.map((i) => <col key={i} />)}</colgroup>
            <thead><tr><th scope="col" className="sticky left-0 bg-white pl-4">Tender</th>{shown.map((i) => <th scope="col" key={i} className="!text-ink"><Link to={`/tenders/${encodeURIComponent(c.tenders[i].ocid)}`}>{c.tenders[i].title}</Link><br /><span className="text-soft">{c.tenders[i].tender_id}</span></th>)}</tr></thead>
            {c.parts.map((p) => {
              const rows = p.rows.filter((r) => !onlyDifferent || differs(r.cells))
              return <tbody key={p.name}><tr><th scope="rowgroup" colSpan={shown.length + 1} className="bg-page !text-ink"><span className="pl-4">{p.name}</span></th></tr>
                {rows.map((r) => <tr key={r.label}><th scope="row" className="sticky left-0 bg-white pl-4 !align-top">{r.label}</th>{shown.map((i) => {
                  const x = r.cells[i]
                  return <td key={i} className={`break-words ${x.known ? '' : 'text-soft'}`}>{x.state && <><StateTag state={x.state} /><br /></>}{x.text}{x.code && <span className="noprint"> <Link className="whitespace-nowrap" to={`/tenders/${encodeURIComponent(c.tenders[i].ocid)}?replay=${x.code}`} aria-label={`Replay ${r.label} for ${c.tenders[i].tender_id}`}>Replay</Link></span>}</td>
                })}</tr>)}
                {rows.length === 0 && <tr><td colSpan={shown.length + 1}><span className="pl-4 text-soft">All rows here are the same.</span></td></tr>}</tbody>
            })}
          </table></div>
      </>}
    </div></>
  )
}
