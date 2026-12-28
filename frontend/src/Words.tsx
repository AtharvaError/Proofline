import { BookOpen, X } from 'lucide-react'
import { useState } from 'react'
import { tr } from './lang'
import { Dialog } from './ui'

/** Procurement words in plain language. */
const WORDS: [string, string][] = [
  ['clear days', 'Whole days between the day a tender is published and the day bids are opened. Neither of those two days is counted.'],
  ['tender', 'A public notice in which a government office asks firms to offer to do some work or supply goods.'],
  ['bid', 'One firm’s offer, with its price.'],
  ['award', 'The decision to give the work to one firm, and the amount agreed.'],
  ['estimate', 'What the office expected the work to cost before it asked for bids.'],
  ['similar tenders', 'Tenders from the same state and year, with the same method and about the same value.'],
  ['shortest 5%', 'If 100 similar tenders are lined up by bidding time, these are the five with the least time.'],
  ['usual range', 'The band where most similar tenders fall. A value outside it is rare, not wrong.'],
  ['re-tendered', 'Cancelled and put out again.'],
  ['open bidding', 'Any firm that meets the conditions may bid.'],
  ['unit rate', 'A price for one unit, such as one metre, and not for the whole work.'],
  ['HHI', 'A number from 0 to 10,000 that shows how far a buyer’s money goes to few firms. Many equal firms give a low number. One firm alone gives 10,000.'],
  ['provisional', 'Not checked by a person yet, so it may change.'],
  ['CPPP', 'The central government’s portal, which collects tenders from the state portals.'],
  ['RTI', 'The Right to Information Act, 2005. Any citizen can ask a public office for copies of its records.'],
]

/** Text in which the words from the guide can be pressed to see what they mean. */
export function Plain({ children, className = '' }: { children: string; className?: string }) {
  const [open, setOpen] = useState('')
  const terms = WORDS.map(([w]) => tr(w)).sort((a, b) => b.length - a.length)
  const parts = tr(children).split(new RegExp(`(?<![\\p{L}\\p{M}])(${terms.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?![\\p{L}\\p{M}])`, 'u'))
  const used = new Set<string>()
  return (
    <div className={className}><p>{parts.map((p, i) => {
      if (i % 2 === 0 || used.has(p)) return p
      used.add(p)
      return <button key={i} aria-expanded={open === p} onClick={() => setOpen(open === p ? '' : p)} className="cursor-help underline decoration-blue decoration-dotted decoration-2 underline-offset-4">{p}</button>
    })}</p>
      {open && <p role="status" className="step mt-2 flex items-start gap-2 rounded-lg bg-wash px-3 py-2 text-sm"><BookOpen size={16} className="mt-0.5 shrink-0 text-blue" aria-hidden /><span className="flex-1"><b>{open}</b>: {tr(WORDS.find(([w]) => tr(w) === open)![1])}</span><button onClick={() => setOpen('')} aria-label="Close" className="grid size-6 place-items-center"><X size={15} aria-hidden /></button></p>}</div>
  )
}

export const WordGuide = ({ onClose }: { onClose: () => void }) => (
  <Dialog title="What the words mean" onClose={onClose} small><dl className="space-y-4 p-5">{WORDS.map(([w, means]) => <div key={w}><dt className="font-head text-lg font-semibold">{w}</dt><dd>{means}</dd></div>)}</dl></Dialog>
)
