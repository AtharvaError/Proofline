import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Building2, Database, FileText, Flag, FolderOpen, LayoutList, Table2, Waypoints } from 'lucide-react'
import { StrictMode, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Link, NavLink, Route, Routes, useLocation } from 'react-router'
import { useApi, type Meta } from './api'
import Explorer from './Explorer'
import Cases, { CaseBrief, CasePage } from './Cases'
import CompareTenders from './Compare'
import './index.css'
import Network from './Network'
import Overview from './Overview'
import Quality from './Quality'
import RedFlags from './RedFlags'
import RtiHome, { RtiDrafts } from './Rti'
import Suppliers, { SupplierPage } from './Suppliers'
import { keepFocus, useTitle } from './ui'

const NAV = [['/', 'Overview', Table2], ['/tenders', 'Tender Explorer', LayoutList], ['/red-flags', 'Red Flags', Flag], ['/suppliers', 'Suppliers', Building2], ['/network', 'Relationship Network', Waypoints], ['/data-quality', 'Data Quality', Database], ['/cases', 'Investigations', FolderOpen], ['/rti', 'RTI Briefs', FileText]] as const
const LATER = [['Price Intelligence', 2]] as const

function NotFound() {
  useTitle('Page not found')
  return <div className="p-6"><h1>Page not found</h1><p className="mt-2">Go to the <Link to="/tenders">Tender Explorer</Link> to search for a tender.</p></div>
}

function Shell() {
  const { pathname } = useLocation()
  const meta = useApi<Meta>('/api/meta')
  const [said, setSaid] = useState('')
  const first = useRef(true)
  useEffect(() => {
    const say = () => { if (!first.current) setSaid(document.title.replace(' | TenderLens', '')) }
    window.addEventListener('titlechange', say)
    return () => window.removeEventListener('titlechange', say)
  }, [])
  useEffect(() => { // the first page is announced by the browser itself
    if (first.current) { const t = setTimeout(() => { first.current = false }, 1500); return () => clearTimeout(t) }
    keepFocus()
  }, [pathname])
  return (
    <div className="lg:flex">
      <a href="#main" className="btn absolute left-2 top-2 z-20 -translate-y-20 focus:translate-y-0">Skip to content</a>
      <nav aria-label="Main" className="bg-ink text-white lg:sticky lg:top-0 lg:flex lg:h-dvh lg:w-56 lg:shrink-0 lg:flex-col lg:overflow-y-auto">
        <Link to="/" className="block px-4 pb-1 pt-3 font-head text-2xl font-semibold text-white no-underline lg:pt-5">TenderLens</Link>
        <p className="hidden px-4 pb-4 text-sm text-white/75 lg:block">Every result can be rechecked from its source</p>
        <ul className="flex overflow-x-auto px-2 pb-2 lg:block">
          {NAV.map(([to, name, Icon]) => (
            <li key={to}><NavLink to={to} end={to === '/'} className={({ isActive }) => `flex min-h-11 items-center gap-2.5 whitespace-nowrap rounded px-3 text-white no-underline focus-visible:outline-white ${isActive ? 'bg-white/18 font-semibold' : 'hover:bg-white/10'}`}><Icon size={17} aria-hidden />{name}</NavLink></li>
          ))}
        </ul>
        <div className="hidden px-5 pt-5 text-sm text-white/70 lg:block">
          <p className="mb-1.5 border-t border-white/20 pt-4">Not built yet</p>
          <ul>{LATER.map(([name, phase]) => <li key={name} className="flex justify-between py-1"><span>{name}</span><span className="whitespace-nowrap">Phase {phase}</span></li>)}</ul>
        </div>
        <p className="mt-auto hidden p-5 text-sm text-white/75 lg:block">Real public records from Assam and Himachal Pradesh, 2012 to 2023. Risk indicators are not proof of corruption.</p>
      </nav>
      <main id="main" tabIndex={-1} className="min-w-0 flex-1">
        <p role="status" className="sr-only">{said}</p>
        {!!meta.data?.sample && <p className="bg-amberwash px-4 py-2 text-amber">This is a small test build with {meta.data.sample} records per source. Counts are not for the full data.</p>}
        <Routes>
          <Route path="/" element={<Overview />} />
          <Route path="/tenders/:ocid?" element={<Explorer />} />
          <Route path="/red-flags" element={<RedFlags />} />
          <Route path="/suppliers" element={<Suppliers />} />
          <Route path="/suppliers/:id" element={<SupplierPage />} />
          <Route path="/network" element={<Network />} />
          <Route path="/data-quality" element={<Quality />} />
          <Route path="/cases" element={<Cases />} />
          <Route path="/cases/:id" element={<CasePage />} />
          <Route path="/cases/:id/brief" element={<CaseBrief />} />
          <Route path="/cases/:id/compare" element={<CompareTenders />} />
          <Route path="/rti" element={<RtiHome />} />
          <Route path="/rti/:id" element={<RtiDrafts />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
    </div>
  )
}

const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: 1, refetchOnWindowFocus: false } } })
createRoot(document.getElementById('root')!).render(
  <StrictMode><QueryClientProvider client={client}><BrowserRouter><Shell /></BrowserRouter></QueryClientProvider></StrictMode>,
)
