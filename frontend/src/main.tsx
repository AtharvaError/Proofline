import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Activity, Building2, Database, FileText, Flag, FolderOpen, LayoutDashboard, ListFilter, Menu, PanelsTopLeft, Network as NetworkIcon, X } from 'lucide-react'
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

const NAV = [
  { label: 'Explore', items: [['/', 'Overview', LayoutDashboard], ['/tenders', 'Tender Explorer', ListFilter], ['/red-flags', 'Red Flags', Flag], ['/suppliers', 'Suppliers', Building2], ['/network', 'Relationship Network', NetworkIcon]] },
  { label: 'Workspace', items: [['/data-quality', 'Data Quality', Database], ['/cases', 'Investigations', FolderOpen], ['/rti', 'RTI Briefs', FileText]] },
] as const

function NotFound() {
  useTitle('Page not found')
  return <div className="page-wrap"><h1>Page not found</h1><p className="mt-2">Go to the <Link to="/tenders">Tender Explorer</Link> to search for a tender.</p></div>
}

function Shell() {
  const { pathname } = useLocation()
  const meta = useApi<Meta>('/api/meta')
  const [said, setSaid] = useState('')
  const [menuOpen, setMenuOpen] = useState(false)
  const first = useRef(true)
  const current = NAV.flatMap(g => [...g.items]).find(([to]) => to === '/' ? pathname === '/' : pathname.startsWith(to))?.[1] ?? 'Workspace'
  useEffect(() => {
    const say = () => { if (!first.current) setSaid(document.title.replace(' | TenderLens', '')) }
    window.addEventListener('titlechange', say)
    return () => window.removeEventListener('titlechange', say)
  }, [])
  useEffect(() => {
    setMenuOpen(false)
    if (first.current) { const t = setTimeout(() => { first.current = false }, 1500); return () => clearTimeout(t) }
    keepFocus()
  }, [pathname])
  return (
    <div className="app-shell">
      <a href="#main" className="skip-link">Skip to content</a>
      {menuOpen && <button className="menu-scrim lg:hidden" aria-label="Close navigation" onClick={() => setMenuOpen(false)} />}
      <aside className={`sidebar ${menuOpen ? 'sidebar-open' : ''}`}>
        <div className="brand-row">
          <Link to="/" className="brand" aria-label="TenderLens home">
            <span className="brand-mark" aria-hidden><svg viewBox="0 0 36 36" fill="none"><path d="M18 5 30 12v12l-12 7-12-7V12L18 5Z" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round"/><path d="m6 12 12 7 12-7M18 19v12M12 8.5l12 7" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round"/></svg></span>
            <span><strong>TenderLens</strong><small>PUBLIC INTELLIGENCE</small></span>
          </Link>
          <button className="close-nav lg:hidden" aria-label="Close navigation" onClick={() => setMenuOpen(false)}><X size={20}/></button>
        </div>
        <nav aria-label="Main" className="side-nav">
          {NAV.map(group => <div className="nav-group" key={group.label}>
            <p>{group.label}</p>
            <ul>{group.items.map(([to, name, Icon]) => <li key={to}>
              <NavLink to={to} end={to === '/'} className={({ isActive }) => `nav-item ${isActive ? 'nav-active' : ''}`}><span className="nav-icon"><Icon size={19} strokeWidth={1.8} aria-hidden /></span><span>{name}</span></NavLink>
            </li>)}</ul>
          </div>)}
        </nav>
        <div className="sidebar-foot">
          <span className="side-foot-icon"><Activity size={18} aria-hidden /></span>
          <div><strong>Source transparency</strong><p>Results can be rechecked against public records.</p></div>
        </div>
      </aside>
      <div className="workspace">
        <header className="topbar noprint">
          <div className="flex min-w-0 items-center gap-3">
            <button className="menu-button lg:hidden" aria-label="Open navigation" aria-expanded={menuOpen} onClick={() => setMenuOpen(true)}><Menu size={21}/></button>
            <PanelsTopLeft size={19} className="hidden text-soft lg:block" aria-hidden />
            <span className="top-divider hidden lg:block" />
            <span className="top-context">Workspace</span><span className="text-soft" aria-hidden>/</span><strong className="truncate">{current}</strong>
          </div>
          <span className="top-badge"><span /> Public records</span>
        </header>
        <main id="main" tabIndex={-1} className="main-content">
          <p role="status" className="sr-only">{said}</p>
          {!!meta.data?.sample && <p className="sample-banner">This is a small test build with {meta.data.sample} records per source. Counts are not for the full data.</p>}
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
    </div>
  )
}

const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: 1, refetchOnWindowFocus: false } } })
createRoot(document.getElementById('root')!).render(
  <StrictMode><QueryClientProvider client={client}><BrowserRouter><Shell /></BrowserRouter></QueryClientProvider></StrictMode>,
)


