import { Link } from 'react-router'
import { count, money, useApi, type Band, type Concentration as Data } from './api'
import { Show } from './motion'
import { Failed, Loading, More, Out } from './ui'

const BANDS: [Band, string, string][] = [['HIGH', 'High', 'var(--color-flame)'], ['MODERATE', 'Moderate', 'var(--color-marigold)'], ['LOW', 'Low', 'var(--color-not)']]
const SLICE = ['#0b5f85', '#3f8fc0', '#7fb6d8', '#aed0e6', '#cfe3f0'] // the five largest firms, darkest first

/** How many buyers are in each band, as a ring. `state` empty means all. */
export function Ring({ data, state }: { data: Data; state: string }) {
  const buyers = data.buyers.filter((b) => !state || b.state === state), n = (b: Band) => buyers.filter((x) => x.band === b).length
  let start = 0
  const range = { HIGH: `HHI above ${count(data.rule.high)}`, MODERATE: `HHI ${count(data.rule.moderate)} to ${count(data.rule.high)}`, LOW: `HHI below ${count(data.rule.moderate)}` }
  return (
    <Show className="flex flex-wrap items-center gap-x-8 gap-y-4">
      <div className="relative size-44 shrink-0"><svg viewBox="0 0 120 120" aria-hidden className="mark size-full -rotate-90">{BANDS.map(([b, , colour]) => {
        const part = (100 * n(b)) / buyers.length, from = start
        start += part
        return part > 0 && <circle key={b} cx="60" cy="60" r="47" fill="none" stroke={colour} strokeWidth="20" pathLength="100" strokeDasharray={`${Math.max(0, part - 1)} 100`} strokeDashoffset={-from} className="a-arc" />
      })}</svg>
        <p className="absolute inset-0 grid place-content-center text-center"><b className="font-head text-4xl font-bold leading-none">{n('HIGH')}</b><span className="text-sm">{`of ${buyers.length} buyers`}</span></p></div>
      <ul className="space-y-2">{BANDS.map(([b, name, colour]) => <li key={b} className="flex items-center gap-2.5"><i className="mark size-4 rounded" style={{ background: colour }} /><b className="w-7 font-head text-xl">{n(b)}</b><span><span className="font-medium">{name}</span><span className="block text-sm text-soft">{range[b]}</span></span></li>)}</ul>
    </Show>
  )
}

export default function Concentration({ state, setState }: { state: string; setState: (s: string) => void }) {
  const { data, error, refetch } = useApi<Data>('/api/concentration')
  if (error) return <Failed error={error} retry={refetch} />
  if (!data) return <Loading what="the buyers" />
  const buyers = data.buyers.filter((b) => !state || b.state === state)
  return (
    <div className="space-y-6">
      <section className="panel p-5 sm:p-6" aria-labelledby="ring"><div className="flex flex-wrap items-start justify-between gap-3"><h2 id="ring" className="text-2xl font-bold">Does the money go to a few firms?</h2>
        <label className="text-sm font-medium">State<select className="field mt-1 font-normal" value={state} onChange={(e) => setState(e.target.value)}><option value="">All</option>{[...new Set(data.buyers.map((b) => b.state))].map((s) => <option key={s} value={s}>{s}</option>)}</select></label></div>
        <Ring data={data} state={state} />
        <div className="mt-4"><More title="How this is worked out"><p className="max-w-prose">{data.rule.formula}. <Out href={data.rule.rule_url}>{data.rule.rule}</Out></p>
          <ul className="mt-2 max-w-prose list-disc space-y-1 pl-5"><li>{`Only buyers with at least ${data.rule.min_awards} usable awards are shown. ${data.too_few} smaller buyers are left out.`}</li><li>A high number can be normal when few firms do the work. It puts no flag on any tender.</li><li>It uses only awards in this data, for all years together. Most Assam tenders have no recorded award.</li></ul></More></div></section>
      <ul className="space-y-3">{buyers.map((b) => {
        const band = BANDS.find(([x]) => x === b.band)!, rest = 1 - b.top.reduce((a, x) => a + x.share, 0)
        return <li key={b.state + b.org} className="panel p-5"><div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-1"><div className="min-w-0"><h3><Link to={`/network?${new URLSearchParams({ org: b.org, state: b.state })}`}>{b.org}</Link></h3><p className="text-sm text-soft">{b.state}, {`${count(b.awards)} awards, ${count(b.firms)} winners`}, {money(b.total)}</p></div>
          <p className="flex items-center gap-2"><i className="mark size-3.5 rounded" style={{ background: band[2] }} /><span className="text-sm">{band[1]}</span><b className="font-head text-2xl leading-none">{count(Math.round(b.hhi))}</b></p></div>
          <div aria-hidden className="mark mt-3 flex h-6 gap-0.5 overflow-hidden rounded-lg">{b.top.map((x, i) => <span key={x.id} title={`${x.name}: ${(100 * x.share).toFixed(1)}%`} style={{ width: `${100 * x.share}%`, background: SLICE[i] }} />)}{rest > 0.001 && <span className="flex-1 bg-rule" />}</div>
          <p className="mt-1.5 text-sm">{b.top[0].name}: <b>{`${(100 * b.top[0].share).toFixed(1)}%`}</b></p></li>
      })}</ul>
    </div>
  )
}
