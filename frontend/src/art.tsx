import { useState, type ReactNode } from 'react'
import { Show } from './motion'

/* One small moving drawing for each idea. They play once when they come into view, and again when pointed at.
   They are decoration: the words beside them say the same thing. */
const N = 'var(--color-not)', R = 'var(--color-flame)', M = 'var(--color-marigold)', P = '#fff', G = '#7d98a8', K = 'var(--color-ink)'
const late = (s: number) => ({ animationDelay: `${s}s` })
const Paper = ({ x, y, w = 54, h = 68, c = '', d = 0, children }: { x: number; y: number; w?: number; h?: number; c?: string; d?: number; children?: ReactNode }) => (
  <g className={c} style={late(d)}><rect x={x} y={y} width={w} height={h} rx="3" fill={P} stroke={G} strokeWidth="1.5" />{children ?? [0, 1, 2, 3].map((i) => <rect key={i} x={x + 8} y={y + 12 + i * 11} width={i === 3 ? w * 0.4 : w - 16} height="4" rx="2" fill="#bcd2de" />)}</g>
)

const DRAW: Record<string, ReactNode> = {
  // one envelope, three empty places
  F1: <>{[0, 1, 2, 3].map((i) => <rect key={i} x={10 + i * 46} y="70" width="38" height="28" rx="3" fill="none" stroke={G} strokeWidth="2" strokeDasharray="4 4" />)}
    <g className="a-drop"><rect x="10" y="70" width="38" height="28" rx="3" fill={R} /><path d="M11 72 L29 87 L47 72" fill="none" stroke={P} strokeWidth="2.5" /></g></>,
  // a calendar: four days filled, seventeen empty
  F2a: <>{Array.from({ length: 21 }, (_, i) => <rect key={i} x={24 + (i % 7) * 22} y={24 + Math.floor(i / 7) * 26} width="18" height="21" rx="3" fill={i < 4 ? R : 'none'} stroke={i < 4 ? R : G} strokeWidth="1.5" className={i < 4 ? 'a-pop' : ''} style={late(i * 0.13)} />)}</>,
  // a stopwatch that stops early
  F2b: <><circle cx="100" cy="66" r="42" fill="none" stroke={G} strokeWidth="4" /><rect x="93" y="8" width="14" height="10" rx="2" fill={G} />
    <circle cx="100" cy="66" r="34" fill="none" stroke={R} strokeWidth="10" pathLength="100" strokeDasharray="18 100" transform="rotate(-90 100 66)" className="a-arc" />
    <line x1="100" y1="66" x2="100" y2="36" stroke={K} strokeWidth="4" strokeLinecap="round" className="a-hand" style={{ transformOrigin: '100px 66px', transform: 'rotate(65deg)' }} /><circle cx="100" cy="66" r="5" fill={K} /></>,
  // a balance that tips
  F3: <><path d="M100 24 V104 M76 106 H124" stroke={G} strokeWidth="4" strokeLinecap="round" /><g className="a-tip" style={{ transformOrigin: '100px 28px', transform: 'rotate(11deg)' }}><path d="M44 28 H156" stroke={K} strokeWidth="4" strokeLinecap="round" />
    <path d="M44 28 V52 M156 28 V46" stroke={K} strokeWidth="2" /><rect x="30" y="52" width="28" height="16" rx="2" fill={N} /><rect x="136" y="46" width="40" height="36" rx="2" fill={R} /></g></>,
  // one slice takes most of the pie
  F4: <><circle cx="100" cy="62" r="30" fill="none" stroke={N} strokeWidth="34" opacity=".45" />
    <circle cx="100" cy="62" r="30" fill="none" stroke={R} strokeWidth="34" pathLength="100" strokeDasharray="62 100" transform="rotate(-90 100 62)" className="a-arc" /></>,
  // a stamp comes down on a notice
  F7: <><Paper x={66} y={18} w={70} h={92} /><g className="a-stamp" style={{ transformOrigin: '100px 66px', transform: 'rotate(-14deg)' }}><rect x="48" y="50" width="106" height="32" rx="4" fill="none" stroke={R} strokeWidth="4" /><rect x="60" y="62" width="82" height="8" rx="4" fill={R} /></g></>,
  // two slips that disagree
  CONFLICT: <><g className="a-left"><Paper x={36} y={26} h={74}><text x="63" y="78" textAnchor="middle" fontSize="42" fontWeight="700" fill="#12303f" className="font-head">1</text></Paper></g>
    <g className="a-right"><Paper x={110} y={26} h={74}><text x="137" y="78" textAnchor="middle" fontSize="42" fontWeight="700" fill="#12303f" className="font-head">5</text></Paper></g>
    <path d="M100 14 l-6 18 h10 l-6 18" fill="none" stroke={M} strokeWidth="4" strokeLinejoin="round" className="a-pop" style={late(0.45)} /></>,
  // day and month change places
  repair: <><rect x="14" y="38" width="172" height="50" rx="6" fill="#fff" stroke={G} strokeWidth="1.5" />{[['2022', 48, ''], ['17', 112, 'a-swap-a'], ['08', 156, 'a-swap-b']].map(([t, x, c]) => <g key={t} className={c as string} style={c === 'a-swap-a' ? { transform: 'translateX(44px)' } : c ? { transform: 'translateX(-44px)' } : undefined}><text x={x} y="72" textAnchor="middle" fontSize="27" fontWeight="700" fill={c ? '#b3301d' : K} className="font-head">{t}</text></g>)}</>,
  suppliers: <>{[[24, 34], [52, 60], [80, 46], [108, 84], [136, 28], [164, 52]].map(([x, h], i) => <g key={x} className="a-rise" style={{ ...late(i * 0.08), transformOrigin: `${x}px 106px` }}><rect x={x - 10} y={106 - h} width="22" height={h} fill={i === 3 ? M : N} />{Array.from({ length: Math.floor(h / 14) }, (_, j) => <rect key={j} x={x - 5} y={106 - h + 6 + j * 14} width="12" height="4" fill="#fff" opacity=".7" />)}</g>)}<path d="M8 107 H192" stroke={G} strokeWidth="2" /></>,
  network: <>{[[40, 62, 100, 26], [40, 62, 100, 62], [40, 62, 100, 98], [100, 26, 160, 40], [100, 62, 160, 40], [100, 98, 160, 88]].map((l, i) => <path key={i} d={`M${l[0]},${l[1]} L${l[2]},${l[3]}`} stroke={G} strokeWidth="2.5" pathLength="1" strokeDasharray="1" className="a-line" style={late(i > 2 ? 0.45 : 0.1)} />)}
    {[[40, 62, 13, M], [100, 26, 9, P], [100, 62, 9, P], [100, 98, 9, P], [160, 40, 8, N], [160, 88, 8, N]].map(([x, y, r, c], i) => <circle key={i} cx={x} cy={y} r={r} fill={c as string} stroke={K} strokeWidth="2" className="a-pop" style={late(i * 0.1)} />)}</>,
  cases: <><path d="M36 38 h42 l10 12 h76 v56 h-128 z" fill={N} /><Paper x={60} y={24} c="a-lift" d={0.1} /><Paper x={92} y={30} c="a-lift" d={0.25} /><path d="M28 60 h144 l-10 48 h-124 z" fill={M} /></>,
  rti: <><path d="M40 52 L100 16 L160 52 V106 H40 Z" fill={N} /><Paper x={62} y={22} w={76} h={70} c="a-lift" /><path d="M40 52 L100 90 L160 52 V106 H40 Z" fill={M} /></>,
}

export function Art({ name, className = '' }: { name: string; className?: string }) {
  const [again, setAgain] = useState(0)
  return <Show className={className}><svg key={again} viewBox="0 0 200 124" aria-hidden className="mark block size-full overflow-visible" onPointerEnter={() => setAgain(again + 1)}>{DRAW[name]}</svg></Show>
}

/** The dark band that opens a page. */
export function PageHead({ title, sub, art, back, children }: { title: string; sub?: ReactNode; art?: string; back?: ReactNode; children?: ReactNode }) {
  return (
    <header className="band">
      <div className={`mx-auto grid max-w-6xl items-center gap-x-8 px-4 py-6 sm:px-6 sm:py-8 ${art ? 'sm:grid-cols-[1fr_15rem]' : ''}`}>
        <div className="min-w-0">{back}<h1 className={`kinetic wrap-anywhere ${title.length > 24 ? 'text-3xl sm:text-4xl' : 'text-4xl sm:text-6xl'}`}>{title}</h1>{sub && <div className="mt-2 max-w-prose text-soft">{sub}</div>}{children && <div className="mt-4">{children}</div>}</div>
        {art && <Art name={art} className="h-36 max-sm:hidden" />}
      </div>
    </header>
  )
}

/** A date from the Assam file, with day and month changing places. */
export function DateSwap({ raw }: { raw: string }) {
  const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(raw)
  if (!m) return null
  const cell = 'inline-block w-[1.7em] rounded bg-marigold text-center text-ink'
  return (
    <Show className="my-1"><p className="font-head text-4xl font-bold tabular-nums"><span className="sr-only">{raw.slice(0, 10)} becomes {m[1]}-{m[3]}-{m[2]}</span>
      <span aria-hidden className="inline-flex items-center gap-[0.3em]"><span>{m[1]}</span><span className={`${cell} a-date-a`} style={{ transform: 'translateX(2em)' }}>{m[2]}</span><span className={`${cell} a-date-b`} style={{ transform: 'translateX(-2em)' }}>{m[3]}</span></span></p>
      <p className="mt-1 flex text-sm text-soft">The file wrote {m[1]}-{m[2]}-{m[3]}. Day and month change places.</p></Show>
  )
}
