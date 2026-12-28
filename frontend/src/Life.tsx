import { RotateCcw } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { count, day, type Detail } from './api'
import { Show, useMotion } from './motion'

const RUN = 4.5 // seconds for the light to cross. The same number is in .a-run
const EDGE = 4.5 // percent kept free at each end, so the numbers are not cut off
const MOST = 60 // envelopes drawn. One record lists 1,380 bids
const ms = (s: string) => new Date(s).getTime()

/** The tender's recorded dates played in order, to scale. It draws what the record says and judges nothing. */
export default function Life({ d }: { d: Detail }) {
  const [turn, setTurn] = useState(0)
  const motion = useMotion()
  const light = useRef<HTMLDivElement>(null), clock = useRef<HTMLSpanElement>(null)
  const events = d.timeline.filter((e) => e.at).sort((a, b) => ms(a.at!) - ms(b.at!)).map((e, i) => ({ ...e, i, t: ms(e.at!) }))
  const missing = d.timeline.filter((e) => !e.at)
  const dated = d.bids.filter((b) => b.submitted).map((b) => ms(b.submitted!)).sort((a, b) => a - b)
  const all = [...events.map((e) => e.t), ...dated]
  const from = Math.min(...all), span = Math.max(...all) - from
  const at = (t: number) => EDGE + ((100 - 2 * EDGE) * (t - from)) / span // percent across
  const wait = (t: number) => ({ animationDelay: `${(RUN * at(t)) / 100}s` })

  useEffect(() => { // the date follows the light itself, so it is always the true date at that point
    if (!motion || !(span > 0) || !light.current?.getAnimations) return
    let frame = 0
    const tick = () => {
      const run = light.current?.getAnimations()[0], k = run ? Number(run.currentTime ?? 0) / (RUN * 1000) : 1
      const part = Math.min(1, Math.max(0, (k * 100 - EDGE) / (100 - 2 * EDGE)))
      if (clock.current) clock.current.textContent = day(new Date(from + part * span - new Date(from).getTimezoneOffset() * 60000).toISOString().slice(0, 19))
      if (run && k < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [motion, turn, from, span])

  const start = events.find((e) => e.label === 'Published')?.t, end = events.find((e) => e.label === 'Bidding closes')?.t
  const short = d.indicators.some((x) => x.code === 'F2a' && x.state === 'TRIGGERED')
  const clash = d.indicators.some((x) => x.code === 'F1' && x.reason === 'CONFLICT')
  const step = [1, 7, 30, 365].find((n) => span / (n * 864e5) <= 70)! * 864e5
  const levels: number[] = []
  events.forEach((e, i) => { const near = events.slice(0, i).filter((o) => at(e.t) - at(o.t) < 5).map((o) => levels[o.i]); let n = 0; while (near.includes(n)) n++; levels.push(n) })
  const slots = new Map<number, number>()
  const bids = dated.slice(0, MOST).map((t) => { const s = Math.round(at(t) / 3); const n = slots.get(s) ?? 0; slots.set(s, n + 1); return { t, s, n } })

  return (
    <section className="night px-4 pb-7 sm:px-8" aria-labelledby="life">
      <div className="flex min-h-10 items-center justify-between gap-3 border-t border-white/20 pt-5"><h2 id="life" className="text-2xl font-bold">Timeline</h2>
        {span > 0 && <span className="flex items-center gap-4"><span ref={clock} aria-hidden className="whitespace-nowrap font-head text-lg font-bold tabular-nums text-marigold sm:text-2xl">{day(new Date(from + span - new Date(from).getTimezoneOffset() * 60000).toISOString().slice(0, 19))}</span>
          {motion && <button className="btn" onClick={() => setTurn(turn + 1)}><RotateCcw size={16} aria-hidden />Play again</button>}</span>}</div>
      {span > 0 && <Show key={turn}><div aria-hidden className="mark relative mt-3 h-56 overflow-hidden rounded-xl bg-white/6">
        {Array.from({ length: Math.floor(span / step) + 1 }, (_, i) => <i key={i} className="absolute bottom-9 h-2 w-px bg-white/45" style={{ left: `${at(from + i * step)}%` }} />)}
        <i className="absolute inset-x-0 bottom-11 h-1 bg-white/25" />
        {start != null && end != null && end > start && <i className={`a-window absolute bottom-11 h-3 rounded-full ${short ? 'bg-flame' : 'bg-not'}`} style={{ left: `${at(start)}%`, width: `${at(end) - at(start)}%`, ...wait(start), animationDuration: `${(RUN * (at(end) - at(start))) / 100}s` }} />}
        {bids.map((b, i) => { const lift = Math.min(17, 118 / slots.get(b.s)!)
          return <span key={i} className="absolute" style={{ left: `calc(${at(b.t)}% - 13px)`, bottom: 60 + b.n * lift }}><svg viewBox="0 0 26 18" width="26" height="18" className="a-fall block" style={wait(b.t)}><rect width="26" height="18" rx="2.5" fill="#fff" stroke="#0f1240" /><path d="M1 2 L13 11 L25 2" fill="none" stroke="#5b6cf0" strokeWidth="2" /></svg></span> })}
        {events.map((e) => { const change = e.label.startsWith('Change')
          return <span key={e.label} className="absolute top-3 bottom-11 w-px bg-white/40" style={{ left: `${at(e.t)}%`, top: 12 + levels[e.i] * 32 }}><b className={`a-pop absolute -left-3.5 top-0 grid size-7 place-items-center rounded-full font-head text-base leading-none text-night ${change ? 'bg-flame' : 'bg-white'}`} style={wait(e.t)}>{e.i + 1}</b></span> })}
        <div ref={light} className="a-run pointer-events-none absolute inset-0"><i className="absolute inset-y-0 right-0 w-40 bg-linear-to-l from-marigold/35 to-transparent" /><i className="absolute bottom-[38px] right-0 size-5 translate-x-1/2 rounded-full bg-marigold shadow-[0_0_28px_10px_rgb(255_182_39/0.6)]" /></div>
      </div></Show>}
      <ol className="mt-4 grid gap-x-6 gap-y-3 sm:grid-cols-2 xl:grid-cols-4">{events.map((e) => <li key={e.label} className="flex gap-2.5"><b className="grid size-7 shrink-0 place-items-center rounded-full bg-white/15 font-head">{e.i + 1}</b><span className="min-w-0"><span className="block text-sm font-semibold leading-snug">{e.label}</span><span className="text-sm text-white/85">{day(e.at, true)}</span></span></li>)}</ol>
      {missing.length > 0 && <p className="mt-3 text-sm text-white/80">Not recorded: {missing.map((e) => e.label.toLowerCase()).join(', ')}.</p>}
      <p className="mt-2 text-sm text-white/80">{dated.length ? `${dated.length === 1 ? 'The envelope is the one bid' : `Envelopes are the ${dated.length > MOST ? `first ${MOST} of ${count(dated.length)}` : count(dated.length)} bids`} in the source’s bid list, on the date sent in.` : 'The source lists no dated bids, so no envelopes are drawn.'}{clash && ' Another field gives a different number of bids, so we do not judge the count.'}</p>
    </section>
  )
}
