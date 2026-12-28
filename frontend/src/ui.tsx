import { AlertTriangle, ChevronRight, CircleHelp, ExternalLink, Flag, Minus, X } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { FIX, STATE, type Coverage, type Indicator, type State } from './api'

const LOOK: Record<State, [typeof Flag, string]> = {
  TRIGGERED: [Flag, 'bg-redwash text-red border-red/30'],
  NOT_TRIGGERED: [Minus, 'bg-wash text-blue border-blue/25'],
  CANNOT_COMPUTE: [CircleHelp, 'bg-page text-soft border-line'],
}
export function StateTag({ state, children }: { state: State; children?: ReactNode }) {
  const [Icon, look] = LOOK[state]
  return <span className={`inline-flex shrink-0 items-center gap-1 rounded border px-1.5 py-0.5 text-[13px] font-medium ${look}`}><Icon size={13} aria-hidden />{children ?? STATE[state]}</span>
}

export function FixTag({ status }: { status: string }) {
  const look = status === 'CONFLICT' || status === 'INVALID' ? 'bg-amberwash text-amber border-amber/30' : 'bg-page text-soft border-line'
  return <span className={`inline-block rounded border px-1.5 text-[13px] font-medium ${look}`}>{FIX[status] ?? status}</span>
}

/** A title of its own for every page. The shell reads it out when it changes. */
export function useTitle(title: string | undefined) {
  useEffect(() => {
    if (!title) return
    document.title = `${title} | TenderLens`
    window.dispatchEvent(new Event('titlechange'))
  }, [title])
}

/** When the focused control has just gone away, put focus on the page and not at the very top of the document. */
export const keepFocus = () => setTimeout(() => { if (document.activeElement === document.body) document.getElementById('main')?.focus({ preventScroll: true }) }, 50)

export const Out = ({ href, children }: { href: string; children: ReactNode }) => <a href={href} target="_blank" rel="noreferrer">{children}<span className="whitespace-nowrap">{'\u2060'}<ExternalLink size={13} className="ml-1 inline align-baseline" aria-label="(opens in a new tab)" /></span></a>

/** Detail that most readers do not need at once. `fold` is a full-width row with a heading. */
export function More({ title, children, open, fold, note, id }: { title: string; children: ReactNode; open?: boolean; fold?: boolean; note?: ReactNode; id?: string }) {
  const [start] = useState(open) // only how it starts. After that the reader decides
  return (
    <details open={start} className={fold ? 'fold' : 'more'}>
      <summary><ChevronRight size={16} className="chev shrink-0" aria-hidden />{fold ? <h2 id={id}>{title}</h2> : title}{note != null && <span className="ml-auto pl-3 text-right text-sm font-normal text-soft">{note}</span>}</summary>
      <div className={fold ? 'px-4 pb-4 sm:px-5' : 'pt-2'}>{children}</div>
    </details>
  )
}

/** Holds a wide table. It becomes a tab stop only while it really scrolls, so the keyboard can scroll it. */
export function Wide({ children, className = '' }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const [scrolls, setScrolls] = useState(false)
  useEffect(() => {
    const box = ref.current
    if (!box || !('ResizeObserver' in window)) return
    const look = new ResizeObserver(() => setScrolls(box.scrollWidth > box.clientWidth + 1))
    look.observe(box)
    if (box.firstElementChild) look.observe(box.firstElementChild)
    return () => look.disconnect()
  }, [])
  return <div ref={ref} className={`overflow-x-auto ${className}`} {...(scrolls && { tabIndex: 0, role: 'group', 'aria-label': 'Table, scrolls sideways' })}>{children}</div>
}

/** A page that could not be shown. It still has a heading and a title. */
export function PageError({ title, error, retry, children }: { title: string; error: Error; retry?: () => void; children?: ReactNode }) {
  useTitle(title)
  return <div className="p-4 sm:p-6">{children}<h1 className="mt-2">{title}</h1><Failed error={error} retry={retry} /></div>
}

export const Loading = ({ what }: { what: string }) => <p role="status" className="p-6 text-soft">Loading {what}…</p>

export function Failed({ error, retry }: { error: Error; retry?: () => void }) {
  return (
    <div role="alert" className="panel m-4 flex flex-wrap items-center gap-3 border-amber/40 bg-amberwash p-4">
      <AlertTriangle size={18} className="text-amber" aria-hidden /><p>{error.message}</p>
      {retry && <button className="btn" onClick={retry}>Try again</button>}
    </div>
  )
}

export function Dialog({ title, sub, onClose, children, small }: { title: string; sub?: string; onClose: () => void; children: ReactNode; small?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { ref.current?.showModal() }, [])
  return (
    <dialog ref={ref} aria-label={title} onClose={onClose} onClick={(e) => e.target === ref.current && ref.current?.close()}
      className={`m-auto rounded-2xl bg-white text-ink ${small ? 'max-h-[92dvh] w-[min(560px,96vw)]' : 'h-[92dvh] w-[min(1080px,96vw)]'}`}>
      <div className="flex h-full flex-col">
        <header className="night flex items-start justify-between gap-4 px-5 py-3">
          <div className="min-w-0"><h2 className="font-bold">{title}</h2>{sub && <p className="truncate text-sm text-white/80">{sub}</p>}</div>
          <button className="btn w-10 shrink-0 px-0" onClick={() => ref.current?.close()} aria-label="Close"><X size={18} aria-hidden /></button>
        </header>
        <div className="min-h-0 flex-1 overflow-auto">{children}</div>
      </div>
    </dialog>
  )
}

/** The bidding window drawn as a ruler, one tick per day, against the limit it is judged by. */
export function WindowRuler({ x, big }: { x: Indicator; big?: boolean }) {
  if (x.value == null || x.unit !== 'clear days') return null
  const marks = [
    x.threshold != null && { at: x.threshold, name: x.code === 'F2a' ? 'Rule minimum' : 'Shortest 5%', color: 'var(--color-ink)', dash: '' },
    x.peer?.median != null && { at: x.peer.median, name: 'Middle tender', color: 'var(--color-soft)', dash: '3 3' },
  ].filter((m) => !!m)
  const top = Math.max(x.value, ...marks.map((m) => m.at)) * 1.08 + 1
  const px = (d: number) => (d / top) * 600
  const step = top > 150 ? 30 : top > 70 ? 7 : 1
  const hit = x.state === 'TRIGGERED'
  const label = `${x.value} clear days. ${marks.map((m) => `${m.name}: ${+m.at.toFixed(1)}`).join('. ')}`
  const days = Math.ceil(Math.max(x.value, ...marks.map((m) => m.at)))
  return (
    <figure className="my-3">
      {days <= 31 ? <div role="img" aria-label={label} className="mark relative flex pb-2.5">{Array.from({ length: days }, (_, i) => (
        <span key={i} className={`min-w-0 flex-1 ${big ? 'p-0.5 sm:p-1' : 'p-px sm:p-0.5'}`}><span className={`block rounded-[4px] ${big ? 'h-14 sm:h-24' : 'h-11'} ${i < x.value! ? `a-pop ${hit ? 'bg-flame' : 'bg-not'}` : 'border-2 border-dashed border-[#9ba1cf]'}`} style={{ animationDelay: `${i * 0.06}s` }} /></span>))}
        {marks.map((m) => <i key={m.name} className="absolute bottom-0 top-[-6px] w-[3px]" style={{ left: `calc(${(100 * m.at) / days}% - 3px)`, background: m.dash ? `repeating-linear-gradient(${m.color} 0 5px, transparent 5px 9px)` : m.color }} />)}</div>
      : <svg viewBox="0 0 600 44" preserveAspectRatio="none" className="block h-11 w-full" role="img" aria-label={label}>
        <rect className="a-growx" x="0" y="10" width={px(x.value)} height="16" fill={hit ? 'var(--color-flame)' : 'var(--color-not)'} />
        <line x1="0" x2="600" y1="34" y2="34" stroke="var(--color-line)" />
        {Array.from({ length: Math.floor(top / step) + 1 }, (_, i) => (
          <line key={i} x1={px(i * step)} x2={px(i * step)} y1="34" y2={i % (step === 1 ? 7 : 5) ? 38 : 43} stroke="#8a97a8" vectorEffect="non-scaling-stroke" />
        ))}
        {marks.map((m) => <line key={m.name} x1={px(m.at)} x2={px(m.at)} y1="2" y2="34" stroke={m.color} strokeWidth="2.5" strokeDasharray={m.dash} vectorEffect="non-scaling-stroke" />)}
      </svg>}
      <figcaption className="mt-1 flex flex-wrap gap-x-5 gap-y-1 text-sm">
        <span className="flex items-center gap-1.5"><i className="mark h-2.5 w-4" style={{ background: hit ? 'var(--color-flame)' : 'var(--color-not)' }} />This tender: <b>{x.value} days</b></span>
        {marks.map((m) => <span key={m.name} className="flex items-center gap-1.5"><i className="mark h-3.5 border-l-[2.5px]" style={{ borderColor: m.color, borderStyle: m.dash ? 'dashed' : 'solid' }} />{m.name}: <b>{+m.at.toFixed(1)} days</b></span>)}
        <span className="text-soft">{days <= 31 ? 'One block per day' : step === 1 ? 'One tick per day' : `One tick per ${step} days`}</span>
      </figcaption>
    </figure>
  )
}

/** The award as a share of the estimate, against the usual range for similar tenders. */
export function PriceRuler({ x }: { x: Indicator }) {
  if (x.code !== 'F3' || x.value == null || x.peer?.low == null || x.peer.high == null) return null
  const low = Math.max(0, x.peer.low), high = x.peer.high
  const top = Math.max(x.value, high, 1) * 1.1
  const px = (v: number) => (v / top) * 600
  const pct = (v: number) => `${(100 * v).toFixed(1)}%`
  const color = x.state === 'TRIGGERED' ? 'var(--color-flame)' : 'var(--color-not)'
  return (
    <figure className="my-3">
      <svg viewBox="0 0 600 44" preserveAspectRatio="none" className="block h-11 w-full" role="img" aria-label={`Award ${pct(x.value)} of the estimate. Usual range ${pct(low)} to ${pct(high)}.`}>
        <rect x={px(low)} y="4" width={px(high) - px(low)} height="28" fill="var(--color-unknown)" opacity="0.7" />
        <rect className="a-growx" x="0" y="12" width={px(x.value)} height="12" fill={color} />
        <line x1="0" x2="600" y1="34" y2="34" stroke="#8a97a8" vectorEffect="non-scaling-stroke" />
        <line x1={px(1)} x2={px(1)} y1="2" y2="42" stroke="var(--color-ink)" strokeWidth="2" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
        <line x1={px(x.value)} x2={px(x.value)} y1="0" y2="34" stroke={color} strokeWidth="5" vectorEffect="non-scaling-stroke" />
      </svg>
      <figcaption className="mt-1 flex flex-wrap gap-x-5 gap-y-1 text-sm">
        <span className="flex items-center gap-1.5"><i className="mark h-3.5 w-1" style={{ background: color }} />This award: <b>{pct(x.value)} of the estimate</b></span>
        <span className="flex items-center gap-1.5"><i className="mark h-3 w-4 bg-unknown/55" />Usual range: <b>{pct(low)} to {pct(high)}</b></span>
        <span className="flex items-center gap-1.5"><i className="mark h-3.5 border-l-2 border-dashed border-ink" />Equal to the estimate</span>
      </figcaption>
    </figure>
  )
}

/** What each source says about the number of bids, side by side. */
export function BidCounts({ x }: { x: Indicator }) {
  const found = x.inputs.filter((i) => i.path && typeof i.value === 'number' && /bid/i.test(i.label))
  if (x.code !== 'F1' || !found.length) return null
  const clash = x.reason === 'CONFLICT'
  return (
    <ul className={`my-3 flex flex-wrap gap-3 ${clash ? 'a-clash' : ''}`}>{found.map((i, n) => (
      <li key={i.path} style={{ animationDelay: `${n * 0.12}s` }} className={`a-pop flex min-w-28 flex-col rounded-xl border-2 px-4 py-2 ${clash ? 'border-amber/40 bg-amberwash' : 'border-line bg-page'}`}><b className="font-head text-5xl font-bold leading-none">{String(i.value)}</b><span className="mt-1 text-sm text-soft">{i.label}</span></li>
    ))}</ul>
  )
}

export function CoverageTable({ rows }: { rows: Coverage[] }) {
  const states = [...new Set(rows.map((r) => r.state))]
  return (
    <Wide>
      <table className="table w-full">
        <caption className="sr-only">Share of tenders that have each field, by state</caption>
        <thead><tr><th scope="col">Field</th>{states.map((s) => <th scope="col" key={s}>{s}</th>)}</tr></thead>
        <tbody>{[...new Set(rows.map((r) => r.field))].map((f) => (
          <tr key={f}><td>{f}</td>{states.map((s) => {
            const r = rows.find((x) => x.field === f && x.state === s)!
            const share = (100 * r.present) / r.tenders
            return <td key={s}><div className="flex items-center gap-3"><span className="mark h-3 w-24 shrink-0 overflow-hidden rounded-full bg-rule"><span className="a-growx block h-full rounded-full bg-not" style={{ width: `${share}%` }} /></span>
              <span className={share < 50 ? 'font-semibold' : ''}>{share === 100 ? '100' : Math.min(99.9, share).toFixed(1)}%</span></div></td>
          })}</tr>
        ))}</tbody>
      </table>
    </Wide>
  )
}
