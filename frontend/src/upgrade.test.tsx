import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import Discover, { ReissueTimeline } from './Discover'
import Explorer from './Explorer'
import InvestigationWorkspace from './InvestigationWorkspace'
import { type Workspace } from './InvestigationShared'
import Sensitivity from './Sensitivity'
import { EvidenceCard } from './TenderDetail'
import type { Indicator } from './api'

const empty = (): Workspace => ({ findings: [], documents: [], facts: [], scenarios: [], corrections: [], comparisons: [], requests: [], outcomes: [] })
const wrap = (element: React.ReactNode, path = '/') => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter initialEntries={[path]}>{element}</MemoryRouter></QueryClientProvider>)
const response = (value: unknown) => new Response(JSON.stringify(value), { headers: { 'content-type': 'application/json' } })
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

test('the evaluation matrix opens each recorded stage at its source bid evidence', async () => {
  vi.stubGlobal('fetch', async (url: string) => response(url.startsWith('/api/evaluations') ? { items: [{ id: 'evaluation-x', batch: 'SYNTHETIC_BATCH', firm: 'Synthetic Firm Ltd', rejected_ocid: 'a', accepted_ocid: 'b', rejected_stage: 'Rejected-Technical', accepted_stage: 'Accepted-Finance', rejected_estimate: 100, accepted_estimate: 100 }], total: 1, batches: 1, identical_estimates: 1 } : { items: [] }))
  wrap(<Discover />, '/discover?tab=evaluations')
  const cell = await screen.findByRole('link', { name: 'Rejected-Technical' })
  expect(cell.getAttribute('href')).toBe('/tenders/a?evidence=bid')
  expect(screen.getByText(/Differing outcomes alone/)).toBeTruthy()
  expect(screen.getByRole('table')).toBeTruthy()
})

test('reissue chart has an accessible table distinguishing scheduled and elapsed windows', () => {
  wrap(<ReissueTimeline r={{ original_publication: '2022-05-20', original_opening: '2022-06-22', cancellation: '2022-05-22', replacement_publication: '2022-08-23', replacement_opening: '2022-08-31', original_scheduled_clear_days: 32, elapsed_until_cancellation: 2, gap_days: 93, replacement_clear_days: 7, window_definition: 'Synthetic scheduled and elapsed windows are different' }} />)
  expect(screen.getByRole('table')).toBeTruthy()
  expect(screen.getByText('Original scheduled window')).toBeTruthy()
  expect(screen.getByText('Elapsed until cancellation')).toBeTruthy()
  expect(screen.getByText('93')).toBeTruthy()
})

test('all evidence cards expose sensitivity only when the action is supplied', async () => {
  const run = vi.fn()
  const x = { code: 'F1', name: 'Synthetic check', state: 'NOT_TRIGGERED', inputs: [], limitations: [], explanation: 'Synthetic result', calculation: '2 = 1 is false' } as unknown as Indicator
  render(<EvidenceCard x={x} onReplay={() => {}} onScenario={run} />)
  await userEvent.click(screen.getByRole('button', { name: 'What would change this finding?' }))
  expect(run).toHaveBeenCalledOnce()
})

test('sensitivity previews original and revised calculations and saves hypothetical assumptions', async () => {
  HTMLDialogElement.prototype.showModal = function () { this.open = true }
  const calls: { url: string; body: any }[] = []
  vi.stubGlobal('fetch', async (url: string, options?: RequestInit) => {
    if (url === '/api/cases') return response([{ id: 1, title: 'Synthetic investigation' }])
    calls.push({ url, body: JSON.parse(String(options?.body)) })
    return response({ original: { state: 'TRIGGERED', value: 1, calculation: '1 = 1', explanation: 'Original' }, recalculated: { state: 'NOT_TRIGGERED', value: 2, calculation: '2 ≠ 1', explanation: 'Changed' }, hypothetical: true, difference: 1, evidence_required: 'Certified bidder register' })
  })
  wrap(<Sensitivity ocid="synthetic" code="F1" onClose={() => {}} />)
  await userEvent.type(screen.getByLabelText('Confirmed bids in the bid list'), '2')
  await userEvent.click(screen.getByRole('button', { name: 'Recalculate scenario' }))
  expect(await screen.findByText('2 ≠ 1')).toBeTruthy()
  expect(screen.getByText(/Original public evidence remains unchanged/)).toBeTruthy()
  await userEvent.selectOptions(await screen.findByLabelText('Investigation'), '1')
  await userEvent.click(screen.getByRole('button', { name: 'Save hypothetical scenario' }))
  await waitFor(() => expect(calls.length).toBe(2))
  expect(calls[1]).toEqual({ url: '/api/cases/1/scenarios', body: { ocid: 'synthetic', code: 'F1', changes: { bid_list: 2 }, peer_changes: {} } })
})

test('workspace keeps synthetic documents explicit and requires confirmed imported rows', async () => {
  const w = empty(); w.documents = [{ id: 4, filename: 'synthetic.csv', synthetic: true, bytes: 100, fingerprint: 'abc', warnings: [], locations: [{ location: 'row 1', values: ['description', 'unit'] }], rows: [], confirmed: false }]
  const posted: any[] = []
  vi.stubGlobal('fetch', async (_url: string, options?: RequestInit) => { if (options?.method === 'POST') posted.push(JSON.parse(String(options.body))); return response(w) })
  wrap(<InvestigationWorkspace caseId={1} />)
  await userEvent.click(await screen.findByRole('button', { name: 'Documents and facts' }))
  expect(screen.getByText(/Synthetic demonstration · 100 bytes/)).toBeTruthy()
  await userEvent.click(screen.getByText('Review rows and column mapping'))
  await userEvent.type(screen.getByLabelText('description', { selector: 'input[type="number"]' }), '0')
  await userEvent.click(screen.getByLabelText('I checked these rows and their source locations'))
  await userEvent.click(screen.getByRole('button', { name: 'Confirm extracted BOQ rows' }))
  await waitFor(() => expect(posted.length).toBe(1))
  expect(posted[0].confirmed).toBe(true)
  expect(posted[0].mapping).toEqual({ description: 0 })
})

test('BOQ comparison starts with the full genuine award difference unexplained', async () => {
  vi.stubGlobal('fetch', async () => response(empty()))
  wrap(<InvestigationWorkspace caseId={1} mode="boq" />)
  expect(await screen.findByText(/₹7,91,831.01 difference remains unexplained/)).toBeTruthy()
  expect(screen.getAllByRole('option', { name: 'No BOQ supplied' }).length).toBe(2)
  expect(screen.getByRole('link', { name: 'Export evidence, revisions and questions' }).getAttribute('href')).toBe('/api/cases/1/export')
})

test('case briefs include correction history and unanswered questions', async () => {
  vi.stubGlobal('fetch', async () => response(empty()))
  wrap(<InvestigationWorkspace caseId={1} mode="brief" />)
  expect(await screen.findByText('Chronological correction history')).toBeTruthy()
  expect(screen.getByText('Remaining unanswered questions')).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Confirm correction and recalculate' })).toBeNull()
})

function Path() { return <p data-testid="path">{useLocation().pathname}</p> }
test('changing Explorer filters clears the selected tender and hides old evidence for zero results', async () => {
  const t = { ocid: 'old-tender', title: 'Synthetic road', buyer: 'Synthetic buyer', tier: 'B', estimate: 1000, published: '2022-01-01', triggered: [] }
  vi.stubGlobal('fetch', async (url: string) => {
    if (url.startsWith('/api/tenders?')) return response({ total: url.includes('tier=A') ? 0 : 1, items: url.includes('tier=A') ? [] : [t] })
    if (url === '/api/meta') return response({ states: [], buyers: [], years: [], categories: [], indicators: [] })
    return new Response(JSON.stringify({ detail: 'Synthetic detail unavailable' }), { status: 404 })
  })
  wrap(<><Path /><Routes><Route path="/tenders/:ocid?" element={<Explorer />} /></Routes></>, '/tenders/old-tender?q=Synthetic')
  await userEvent.click(await screen.findByRole('button', { name: 'Tier A' }))
  expect(await screen.findByText('No tenders match these filters.')).toBeTruthy()
  expect(screen.getByTestId('path').textContent).toBe('/tenders')
  expect(screen.queryByRole('button', { name: 'Save to a case' })).toBeNull()
})
