import { CheckCircle2, ChevronLeft, ChevronRight, XCircle } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { count, REASON, show, useApi, type Indicator, type Input, type LedgerRow, type Replay } from './api'
import { DateSwap } from './art'
import Sensitivity from './Sensitivity'
import { Dialog, Failed, FixTag, Loading, Out, PriceRuler, StateTag, ThresholdBar, Wide } from './ui'

const Table = ({ head, rows }: { head: string[]; rows: ReactNode[][] }) => (
  <Wide><table className="table w-full"><thead><tr>{head.map((h) => <th scope="col" key={h}>{h}</th>)}</tr></thead>
    <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className="break-words">{c}</td>)}</tr>)}</tbody></table></Wide>
)
const Facts = ({ rows }: { rows: [string, ReactNode][] }) => <dl>{rows.map(([k, v]) => <div key={k} className="grid gap-x-4 border-b border-rule py-2 sm:grid-cols-[11rem_1fr]"><dt className="text-soft">{k}</dt><dd className="min-w-0 break-words">{v}</dd></div>)}</dl>

/** Day and month really did change places in this repair. */
const swapped = (l: LedgerRow) => { const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(String(l.original)); return !!m && m[2] !== m[3] && !!l.normalized?.startsWith(`${m[1]}-${m[3]}-${m[2]}`) }

function Step({ r, all, k, d, onRaw }: { r: Replay; all?: Indicator[]; k: string; d: any; onRaw: () => void }) {
  const x = r.indicator
  switch (k) {
    case 'record': return <><p className="mb-3">Everything starts from this one record in the published file.</p>
      <Facts rows={[['Official website', <Out href={d.site}>{d.site_name}</Out>], ['Dataset', <Out href={d.link}>{d.source}</Out>], ['File', d.file], ['Position in file', `Record ${count(d.position)}`], ['Record ID', d.ocid], ['Licence', d.licence], ['Record SHA-256', <span className="break-all">{d.record_sha256}</span>], ['File SHA-256', <span className="break-all">{d.file_sha256}</span>]]} />
      <button className="btn mt-4" onClick={onRaw}>See source record</button></>
    case 'fields': return <Table head={['Field', 'Where it is in the source', 'Value in the source']} rows={(d as Input[]).map((i) => [i.label, <span className="break-all">{i.path}{i.source === 'cppp' && ' (CPPP file)'}{i.source === 'ocp131' && ' (OCP 131 file)'}</span>, <b>{show(i.raw)}</b>])} />
    case 'repairs': return d.length ? <>{(d as LedgerRow[]).filter(swapped).slice(0, 1).map((l) => <div key={l.field} className="mb-5"><DateSwap raw={String(l.original)} /></div>)}<Table head={['Field', 'In the source', 'After cleaning', 'What was done and why']} rows={(d as LedgerRow[]).map((l) => [<span className="break-all">{l.field}</span>, show(l.original), l.normalized ?? 'Left empty', <><FixTag status={l.status} /> {l.transformation}. {l.reason}.</>])} /></>
      : <p>None of the fields used here needed a change.</p>
    case 'values': return <Table head={['Value', 'In the source', 'Used in the calculation']} rows={(d as Input[]).map((i) => [i.label, show(i.raw), <b>{show(i.value)}</b>])} />
    case 'rule': return <Facts rows={[['Rule', <Out href={d.url}>{d.rule}</Out>], ['Kind of rule', d.kind], ['Formula', d.formula], ['Threshold', !d.unit ? 'None. The event is recorded or it is not' : d.threshold == null ? 'Not set for this tender' : `${+d.threshold.toFixed(2)} ${d.unit}`], ['Our rule version', d.version],
      ...(d.peer ? [['Compared with', <>{d.peer.key}<br />{count(d.peer.n)} similar tenders</>] as [string, ReactNode]] : [])]} />
    case 'calculation': return <><ThresholdBar x={x} all={all} /><PriceRuler x={x} /><p className="font-head text-4xl font-bold leading-snug tabular-nums">{d.calculation}</p>
      {d.problems.length > 0 && <ul className="mt-3 list-disc pl-5">{d.problems.map((p: string) => <li key={p}>{p}</li>)}</ul>}</>
    case 'result': return <><StateTag state={d.state} />{d.reason && <p className="mt-3 font-semibold">{REASON[d.reason] ?? d.reason}</p>}<p className="mt-2 text-lg">{d.explanation}</p>
      <p className="mt-3 text-soft">A result is a reason to look closer. It is not proof of wrongdoing, and an untriggered check does not clear a tender.</p></>
    default: return <ul className="list-disc space-y-2 pl-5">{(d as string[]).map((l) => <li key={l}>{l}</li>)}</ul>
  }
}

export default function ReplayDialog({ ocid, all, code, title, onClose, onRaw }: { ocid: string; all?: Indicator[]; code: string; title: string; onClose: () => void; onRaw: () => void }) {
  const { data: r, error } = useApi<Replay>(`/api/tenders/${encodeURIComponent(ocid)}/indicators/${code}/replay`)
  const [at, setAt] = useState(0)
  const [scenario, setScenario] = useState(false)
  if (scenario) return <Sensitivity ocid={ocid} code={code} onClose={() => setScenario(false)} />
  return (
    <Dialog title={r ? `Evidence replay: ${r.indicator.name}` : 'Evidence replay'} sub={title} onClose={onClose}>
      {error ? <Failed error={error} /> : !r ? <Loading what="the replay" /> : (
        <div className="flex min-h-full flex-col">
          <details className={`border-b px-5 py-2.5 ${r.verification.ok ? 'border-teal/30 bg-[#e4f2f1]' : 'border-red/30 bg-redwash'}`} open={!r.verification.ok}>
            <summary className={`font-semibold ${r.verification.ok ? 'text-teal' : 'text-red'}`}>{r.verification.ok ? 'Recalculated just now from the source record. It matches the stored result.' : 'The recalculated result does not match the stored one. Do not rely on it.'}</summary>
            <ul className="mt-2 space-y-1">{r.verification.checks.map((c) => <li key={c.name} className="flex items-center gap-2">{c.ok ? <CheckCircle2 size={16} className="text-teal" aria-label="Passed" /> : <XCircle size={16} className="text-red" aria-label="Failed" />}{c.name}</li>)}</ul>
            <p className="mt-2 break-all text-sm text-soft">{`Stored result: ${r.indicator.fingerprint}`}<br />{`Recalculated: ${r.verification.recalculated.fingerprint}`}</p>
          </details>
          <button className="btn m-4 self-start" onClick={() => setScenario(true)}>What would change this finding?</button>
          <div className="grid flex-1 md:grid-cols-[17rem_1fr]">
            <ol className="flex overflow-x-auto border-line max-md:border-b md:block md:border-r md:py-3">{r.steps.map((s, i) => (
              <li key={s.key}><button onClick={() => setAt(i)} aria-current={i === at ? 'step' : undefined} className={`flex min-h-11 w-full items-center gap-3 whitespace-nowrap px-4 text-left ${i === at ? 'bg-wash font-semibold' : 'hover:bg-page'}`}>
                <span className={`grid size-6 shrink-0 place-items-center rounded-full text-sm ${i <= at ? 'bg-blue text-white' : 'border border-[#738e9e] text-soft'}`}>{i + 1}</span>{s.title}</button></li>
            ))}</ol>
            <div className="flex min-w-0 flex-col p-5">
              <div key={at} className="step flex-1"><h3 className="mb-3 text-3xl font-bold">{r.steps[at].title}</h3><Step r={r} all={all} k={r.steps[at].key} d={r.steps[at].data} onRaw={onRaw} /></div>
              <div className="mt-6 flex items-center justify-between"><button className="btn" disabled={at === 0} onClick={() => setAt(at - 1)}><ChevronLeft size={16} aria-hidden />Back</button><span role="status" className="text-sm text-soft">{`Step ${at + 1} of ${r.steps.length}`}<span className="sr-only">: {r.steps[at].title}</span></span>
                {at < r.steps.length - 1 ? <button className="btn btn-main" onClick={() => setAt(at + 1)}>Next step<ChevronRight size={16} aria-hidden /></button> : <button className="btn" onClick={() => setAt(0)}>Start again</button>}</div>
            </div>
          </div>
        </div>
      )}
    </Dialog>
  )
}
