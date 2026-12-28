import { useState } from 'react'
import { Link } from 'react-router'
import { CASE_STATUS, useApi, useSend, type CaseRow } from './api'
import { Dialog, Failed, Loading } from './ui'

/** Save a tender, or one result with its tender, to an existing case or a new one. */
export default function SaveDialog({ ocid, code, what, onClose }: { ocid: string; code: string; what: string; onClose: () => void }) {
  const { data, error } = useApi<CaseRow[]>('/api/cases')
  const save = useSend()
  const [saved, setSaved] = useState<{ id: number; title: string; added: number } | null>(null)
  const into = async (id: number, title: string) => {
    const r = await save.mutateAsync(['POST', `/api/cases/${id}/items`, { ocid, code }]).catch(() => null)
    if (r) setSaved({ id, title, added: r.added })
  }
  const create = async (title: string) => {
    const r = await save.mutateAsync(['POST', '/api/cases', { title }]).catch(() => null)
    if (r) await into(r.id, title)
  }
  return (
    <Dialog title={code ? 'Save evidence to a case' : 'Save tender to a case'} sub={what} onClose={onClose} small>
      <div className="space-y-5 p-5">
        {save.error && <Failed error={save.error} />}
        {saved ? <div role="status"><p className="font-medium">{saved.added ? `Saved to “${saved.title}”.` : `This is already in “${saved.title}”.`}</p>
          <div className="mt-4 flex flex-wrap gap-2"><Link className="btn btn-main" to={`/cases/${saved.id}`}>Open the case</Link><button className="btn" onClick={onClose}>Stay on this tender</button></div></div> : <>
          <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); create(String(new FormData(e.currentTarget).get('title')).trim()) }}>
            <label className="min-w-0 grow text-sm font-medium">New case<input name="title" required maxLength={120} pattern=".*\S.*" placeholder="For example: Short bidding times, 2022" className="field mt-1 font-normal" /></label>
            <button className="btn btn-main" disabled={save.isPending}>Create and save</button>
          </form>
          {error ? <Failed error={error} /> : !data ? <Loading what="your cases" /> : data.length > 0 && <div><h3>Or choose a case</h3>
            <ul className="mt-2 divide-y divide-rule border-y border-rule">{data.map((c) => <li key={c.id} className="flex items-center justify-between gap-3 py-2"><span className="min-w-0"><span className="block truncate">{c.title}</span><span className="text-sm text-soft">{CASE_STATUS[c.status]}, {c.tenders} tender{c.tenders === 1 ? '' : 's'}</span></span>
              <button className="btn shrink-0" disabled={save.isPending} onClick={() => into(c.id, c.title)} aria-label={`Save here: ${c.title}`}>Save here</button></li>)}</ul></div>}
        </>}
      </div>
    </Dialog>
  )
}
