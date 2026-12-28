import { useState, useEffect, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Wind,
  Plus,
  FileCheck2,
  LibraryBig,
  Inbox,
  FileText,
  History,
  ExternalLink,
  Download,
  Search,
  SlidersHorizontal,
  X,
  CheckCircle2,
  AlertTriangle,
  ChevronRight,
} from 'lucide-react'
import './style.css'

import { api, examples, endpoint } from './sales'
import { download } from './proposal'
import {
  Sparkles,
  UserRoundCheck,
  RotateCcw,
  ClipboardCheck,
  CircleHelp,
  Layers,
  Equal,
  PackageOpen,
  Activity,
} from 'lucide-react'

type User = { name: string; role: 'rep' | 'reviewer'; provider: string }
type Fields = Record<string, string | number | null>
type Point = {
  id: number
  document: number
  family: string
  width: number
  height: number
  neck: number
  nc: number
  cfm: number
  velocity: number
  pressure: string
  throws?: number[]
  cells: Record<string, { raw: string; bbox: number[] }>
  notes: string
  source: string
  page: number
  col: number
  table_name: string
  revision: string
  status?: string
  reasons: string[]
  unknown: string[]
}
type Match = {
  points: Point[]
  bounds: string[]
  message: string
  search: string
  passages: { id: number; heading: string; body: string; page: number; source: string }[]
}
type RequestRow = {
  id: number
  original: string
  state: string
  model: string
  version: number
  missing: string[]
  evidence: Record<string, string>
  fields: Fields
  warnings: string[]
  result?: Match
}
type Quote = {
  id: number
  request_id: number
  qty: number
  revision: number
  state: string
  owner: string
  expired: boolean
  reason?: string
  snapshot: {
    fields: Fields
    point: Point
    pricing?: { stock: number; unit_price: string; currency: string; total: string; expiry: string }
  }
}
type DocumentRow = {
  id: number
  family: string
  revision: string
  source: string
  status: string
  flags: unknown[]
  digest: string
  job_state: string
  parser: string
  error?: string
}
type EventRow = {
  id: number
  actor: string
  action: string
  request_id: number
  created_at: string
}
type Run = (task: () => Promise<void>) => void
const num = (id: number) => String(id).padStart(4, '0')
const labels: Record<string, string> = {
  family: 'Product',
  qty: 'Quantity',
  width: 'Width (in.)',
  height: 'Height (in.)',
  neck: 'Neck (in.)',
  cfm: 'Airflow (CFM)',
  basis: 'Airflow basis',
  tolerance: 'Tolerance (%)',
  max_nc: 'Maximum NC',
  max_pressure: 'Max pressure (in. w.g.)',
  min_throw: 'Min T50 throw (ft)',
}
function Logo() {
  return (
    <div className="logo">
      <Wind size={30} />
      <b>
        AirSpec <em>AI</em>
      </b>
    </div>
  )
}
function Badge({ v }: { v: string }) {
  return <span className={'badge ' + v}>{v.replaceAll('_', ' ')}</span>
}
function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="empty">
      <Inbox />
      {children}
    </div>
  )
}
function Evidence({ p }: { p: Point }) {
  return (
    <details>
      <summary>
        Evidence · p. {p.page}, col. {p.col}
      </summary>
      <p>
        {p.table_name} · {p.velocity} fpm · {p.revision}
      </p>
      <a href={p.source + '#page=' + p.page} target="_blank" rel="noreferrer">
        Original catalog <ExternalLink size={13} />
      </a>
      <p className="notes">{p.notes}</p>
    </details>
  )
}
function Comparison({ rows, draft }: { rows: Point[]; draft?: (p: Point) => void }) {
  return (
    <div className="scroll compare">
      <table>
        <thead>
          <tr>
            <th>Model / Neck</th>
            <th>CFM</th>
            <th>NC</th>
            <th>
              Pressure
              <br />
              in. w.g.
            </th>
            <th>
              Throw
              <br />
              ft
            </th>
            <th>Verification</th>
            {draft && <th />}
          </tr>
        </thead>
        <tbody>
          {rows.map((p) => (
            <tr key={p.id}>
              <td>
                <strong>
                  {p.family} · {p.neck}″
                </strong>
                <small>
                  {p.width} × {p.height} in.
                </small>
              </td>
              <td data-col="CFM">{p.cfm}</td>
              <td data-col="NC">{p.nc ?? '—'}</td>
              <td data-col="Pressure (in. w.g.)">{p.pressure ?? '—'}</td>
              <td data-col="Throw (ft)">{p.throws?.join(' / ') ?? '—'}</td>
              <td>
                {p.status && <Badge v={p.status} />}
                <small>{[...(p.reasons || []), ...(p.unknown || [])].join(' · ')}</small>
                <Evidence p={p} />
              </td>
              {draft && (
                <td>
                  {p.status === 'pass' && <button onClick={() => draft(p)}>Draft quote</button>}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
function App() {
  const [about, setAbout] = useState(false)
  const [text, setText] = useState(examples[0])
  const [user, setUser] = useState<User | null>(null),
    [busy, setBusy] = useState(false),
    [err, error] = useState(''),
    [page, go] = useState('Requests')
  const [requests, setRequests] = useState<RequestRow[]>([]),
    [quotes, setQuotes] = useState<Quote[]>([]),
    [docs, setDocs] = useState<DocumentRow[]>([]),
    [events, setEvents] = useState<EventRow[]>([])
  const [current, setCurrent] = useState<RequestRow | null>(null),
    [reason, setReason] = useState(''),
    [fields, setFields] = useState<Fields>({})
  const [points, show] = useState<Point[]>([]),
    [doc, select] = useState<DocumentRow | null>(null)
  const [decision, note] = useState<Record<number, string>>({}),
    [draftKeys] = useState(new Map<string, string>())
  const run: Run = async (task) => {
    if (busy) return
    setBusy(true)
    error('')
    try {
      await task()
    } catch (e) {
      error((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  async function refresh(u = user) {
    if (!u) return
    const [r, q, d, e] = await Promise.all([
      u.role === 'rep' ? api<RequestRow[]>('/requests') : [],
      api<Quote[]>('/quotes'),
      api<DocumentRow[]>('/documents'),
      u.role !== 'rep' ? api<EventRow[]>('/audit') : [],
    ])
    setRequests(r)
    setQuotes(q)
    setDocs(d)
    setEvents(e)
  }
  function edit(r: RequestRow | null) {
    setCurrent(r)
    setFields(r?.fields || {})
    setReason('')
  }
  async function load() {
    const u = await api<User>('/me')
    setUser(u)
    go(u.role === 'rep' ? 'Requests' : 'Quotes')
    await refresh(u)
  }
  useEffect(() => {
    load().catch(() => {})
  }, [])
  const alert = err && (
    <div className="alert" role="alert">
      <AlertTriangle />
      {err}
      <button className="ghost" aria-label="Dismiss" onClick={() => error('')}>
        <X />
      </button>
    </div>
  )
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [page, current?.id, user?.role])
  useEffect(() => {
    if (err) window.scrollTo(0, 0)
  }, [err])
  if (!user) return <main className="content">Opening AirSpec AI…</main>
  const switchRole = () =>
    run(async () => {
      await api('/switch', {})
      edit(null)
      note({})
      select(null)
      await load()
    })
  const rep = user.role === 'rep',
    reviewer = user.role === 'reviewer'
  const tabs = [
    ...(rep ? ['Requests'] : []),
    ...(rep || reviewer ? ['Quotes'] : []),
    'Catalog',
    ...(!rep ? ['Activity'] : []),
  ]
  const icons: Record<string, ReactNode> = {
    Requests: <Inbox />,
    Quotes: <FileCheck2 />,
    Catalog: <LibraryBig />,
    Activity: <History />,
  }
  const open = (id: number) =>
    run(async () => {
      edit(await api<RequestRow>('/requests/' + id))
      go('Requests')
    })
  const submit = (ai: boolean) =>
    run(async () => {
      const r = await api<RequestRow>('/requests', { text, ai })
      edit(r)
      setText('')
      await refresh()
    })
  const confirm = () =>
    run(async () => {
      if (!current) return
      const url = '/requests/' + current.id
      const r = await api<RequestRow>(
        url,
        { version: current.version, fields, confirmed: true, resolution: reason },
        'PATCH',
      )
      edit(r)
      const result = await api<Match>(url + '/match', { version: r.version })
      edit({ ...r, result })
      requestAnimationFrame(() =>
        requestAnimationFrame(() =>
          document.getElementById('matches')?.scrollIntoView({ block: 'start' }),
        ),
      )
      await refresh()
    })
  const draft = (p: Point) =>
    run(async () => {
      if (!current) return
      const data = {
        request_id: current.id,
        version: current.version,
        qty: Number(fields.qty),
        point: p.id,
      }
      const signature = JSON.stringify(data)
      if (!draftKeys.has(signature)) draftKeys.set(signature, crypto.randomUUID())
      await api('/quotes', data, 'POST', draftKeys.get(signature))
      draftKeys.delete(signature)
      await refresh()
      go('Quotes')
      note({})
    })
  const choose = (d: DocumentRow) =>
    run(async () => {
      show(await api<Point[]>('/documents/' + d.id + '/points'))
      select(d)
    })
  const match = current?.result
  const edited = JSON.stringify(fields) !== JSON.stringify(current?.fields)
  return (
    <div className="layout" aria-busy={busy}>
      <aside>
        <Logo />
        <div className="eyebrow">Sales workspace</div>
        <nav>
          {tabs.map((t) => (
            <button
              key={t}
              className={page === t ? 'active' : ''}
              onClick={() => {
                go(t)
                error('')
              }}
            >
              {icons[t]}
              {t}
            </button>
          ))}
        </nav>
        <div className="profile">
          <div className="avatar">
            <UserRoundCheck size={20} />
          </div>
          <div>
            <strong>{user.name}</strong>
            <small>Guest role</small>
          </div>
        </div>
        <button className="role" disabled={busy} onClick={switchRole}>
          {rep ? 'Switch to reviewer' : 'Switch to sales rep'}
        </button>
      </aside>
      <main className="desk">
        <header>
          <div>
            AirSpec AI <ChevronRight /> <b>{page}</b>
          </div>
          <div className="utilities">
            <span className="guest">v1 guest demo</span>
            <button className="ghost" onClick={() => setAbout(true)}>
              <CircleHelp />
              How it works
            </button>
            <button
              className="ghost"
              disabled={busy}
              onClick={() => {
                if (
                  (!requests.length && !quotes.length) ||
                  window.confirm('Clear this tab’s requests and simulated quotes?')
                )
                  window.location.reload()
              }}
              title="Reset demo"
              aria-label="Reset demo"
            >
              <RotateCcw />
            </button>
          </div>
        </header>
        {about && (
          <dialog
            ref={(el) => {
              if (el && !el.open) el.showModal()
            }}
            onClose={() => setAbout(false)}
          >
            <div className="spread">
              <h2>About AirSpec AI</h2>
              <button className="ghost" aria-label="Close" onClick={() => setAbout(false)}>
                <X />
              </button>
            </div>
            <p>
              I built this independent prototype to explore how an HVAC sales rep could check a
              customer request against public Price Industries data.
            </p>
            <strong>Try the workflow</strong>
            <ol>
              <li>Extract the sample request and confirm its fields.</li>
              <li>
                Compare the two 314 CFM points. The 6-inch inlet is too loud for the example. Draft
                the 8-inch option.
              </li>
              <li>
                Switch to reviewer, record a reason and approve to download the simulated quote.
              </li>
            </ol>
            <strong>What runs here</strong>
            <p>
              {endpoint
                ? 'OpenAI identifies supporting phrases when you choose AI extraction. Local rules work independently.'
                : 'This build uses local rules to extract values from the request. The optional AI service is disconnected.'}{' '}
              The browser checks all 11 rows for the selected family, links to the exact catalog
              page and calculates a fictional price.
            </p>
            <p>
              This guest edition keeps records in memory in this tab. Refresh to clear them. Both
              roles are simulated. My private build uses FastAPI, PostgreSQL, pgvector and Ollama
              with separate logins and catalog review.
            </p>
            <b>Vinit Vyas</b>
            <small>Independent project. No affiliation with Price Industries.</small>
          </dialog>
        )}
        {busy && (
          <div className="busy" role="status">
            Working on your request…
          </div>
        )}
        <div className="content">
          {alert}
          <div className="spread">
            <div>
              <div className="eyebrow">Sales engineering</div>
              <h1>
                {page === 'Requests'
                  ? current
                    ? 'Request R-' + num(current.id)
                    : 'New request'
                  : page === 'Quotes'
                    ? reviewer
                      ? 'Review queue'
                      : 'Simulated quotes'
                    : page === 'Catalog'
                      ? 'Catalog evidence'
                      : 'Activity log'}
              </h1>
            </div>
            {rep && (page !== 'Requests' || current) && (
              <button
                onClick={() => {
                  edit(null)
                  error('')
                  setText('')
                  go('Requests')
                }}
              >
                <Plus /> New request
              </button>
            )}
          </div>
          {page === 'Requests' && !current && (
            <>
              <section className="card compose">
                <h2>
                  <FileText /> Customer request
                </h2>
                <p>Try a sample or enter your own SCD or SPD diffuser requirements.</p>
                <div className="examples">
                  {['Office · SCD', 'Pressure limit · SPD', 'Exact flow', 'Stock limit'].map(
                    (s, i) => {
                      const Icon = [Layers, Activity, Equal, PackageOpen][i]
                      return (
                        <button
                          key={i}
                          className="secondary"
                          aria-pressed={text === examples[i]}
                          onClick={() => setText(examples[i])}
                        >
                          <Icon />
                          {s}
                        </button>
                      )
                    },
                  )}
                </div>
                <textarea
                  aria-label="Customer request"
                  value={text}
                  maxLength={2000}
                  onChange={(e) => setText(e.target.value)}
                  placeholder="Include family, quantity, face size, airflow per unit or total and any limits."
                />
                <div className="spread runline">
                  <div className="privacy">
                    {endpoint
                      ? 'Use fictional data. AI extraction sends the request to OpenAI. Local rules keep it in this tab.'
                      : 'This demo uses local rules. Your sample stays in this tab and clears on refresh.'}
                  </div>
                  <div className="commands">
                    <button
                      className={endpoint ? 'secondary' : ''}
                      disabled={busy || text.trim().length < 3}
                      onClick={() => submit(false)}
                    >
                      {endpoint ? 'Use local rules' : 'Extract requirements'}
                    </button>
                    {endpoint && (
                      <button
                        disabled={busy || text.trim().length < 3}
                        onClick={() => submit(true)}
                      >
                        <Sparkles />
                        Extract with AI
                      </button>
                    )}
                  </div>
                </div>
              </section>
              {!requests.length ? (
                <section className="steps">
                  <div className="stepcopy">
                    <h2>From request to quote</h2>
                    <p>
                      <SlidersHorizontal />
                      Confirm the extracted requirements.
                    </p>
                    <p>
                      <Search />
                      Compare published performance data.
                    </p>
                    <p>
                      <ClipboardCheck />
                      Draft and review a simulated quote.
                    </p>
                  </div>
                  <img
                    src={import.meta.env.BASE_URL + 'diffuser.svg'}
                    alt="Section diagram of a square diffuser with a round duct inlet and a suspended face plate"
                  />
                </section>
              ) : (
                <>
                  <h2>Recent requests</h2>
                  <section className="card flush">
                    {requests.map((r) => (
                      <button key={r.id} className="row" onClick={() => open(r.id)}>
                        <b>R-{num(r.id)}</b>
                        <span>{r.original}</span>
                        <Badge v={r.state} />
                        <FileText />
                      </button>
                    ))}
                  </section>
                </>
              )}
            </>
          )}
          {page === 'Requests' && current && (
            <>
              <section className="card">
                <div className="spread">
                  <h2>
                    <SlidersHorizontal /> Confirm requirements
                  </h2>
                  <small>
                    v{current.version} · {current.model}
                  </small>
                </div>
                <blockquote>{current.original}</blockquote>
                {current.model.startsWith('Rules ·') && (
                  <p className="warn">
                    AI extraction was unavailable. Local rules filled the form. Verify the values
                    before matching.
                  </p>
                )}
                <button
                  className="secondary"
                  onClick={() => {
                    setText(current.original)
                    edit(null)
                    error('')
                  }}
                >
                  Edit as new request
                </button>
                {current.missing?.includes('basis') && (
                  <p className="warn">
                    Does the airflow apply to each diffuser or the whole order?
                  </p>
                )}
                <div className="formgrid">
                  {Object.keys(labels).map((k) => {
                    const options: Record<string, string[]> = {
                      family: ['SCD', 'SPD'],
                      basis: ['per_unit', 'total'],
                    }
                    const change = (v: string) => setFields({ ...fields, [k]: v || null })
                    return (
                      <label key={k}>
                        {labels[k]}
                        {options[k] ? (
                          <select value={fields[k] ?? ''} onChange={(e) => change(e.target.value)}>
                            <option value="">Choose…</option>
                            {options[k].map((v) => (
                              <option key={v} value={v}>
                                {v.replace('_', ' ')}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <input
                            type="number"
                            step="any"
                            min="0"
                            value={fields[k] ?? ''}
                            placeholder={
                              ['max_nc', 'neck', 'max_pressure', 'min_throw'].includes(k)
                                ? 'Optional'
                                : 'Required'
                            }
                            onChange={(e) => change(e.target.value)}
                          />
                        )}
                        <small>{current.evidence[k] || ' '}</small>
                      </label>
                    )
                  })}
                </div>
                {current.warnings.length > 0 && (
                  <>
                    <p className="warn">{current.warnings.join(' ')}</p>
                    <label>
                      Resolution
                      <input value={reason} onChange={(e) => setReason(e.target.value)} />
                    </label>
                  </>
                )}
                <div className="spread">
                  <small>
                    Confirm only supported conditions. New revisions invalidate earlier quotes.
                  </small>
                  <button disabled={busy} onClick={confirm}>
                    <Search /> Confirm and match
                  </button>
                </div>
              </section>
              {match && !edited && (
                <section id="matches" className="card">
                  <h2>
                    <ClipboardCheck /> Operating points
                  </h2>
                  <p>
                    {match.message} Allowed airflow {match.bounds.join(' – ')} CFM per unit.
                  </p>
                  {match.points.some((p) => p.status === 'pass') && (
                    <div className="insight">
                      <CheckCircle2 />
                      <div>
                        <b>
                          {match.points.filter((p) => p.status === 'pass').length} qualifying{' '}
                          {match.points.filter((p) => p.status === 'pass').length === 1
                            ? 'point'
                            : 'points'}{' '}
                          out of {match.points.length} checked
                        </b>
                        <br />
                        {match.points
                          .filter((p) => p.status === 'pass')
                          .slice(0, 3)
                          .map((p) => p.neck + '″ neck · ' + p.cfm + ' CFM · NC ' + p.nc)
                          .join(' / ')}
                        {match.points
                          .filter(
                            (p) =>
                              p.status === 'fail' && Number(p.cfm) === Number(match.points[0].cfm),
                          )
                          .slice(0, 1)
                          .map((p) => (
                            <div key={p.id}>
                              {p.neck}″ neck excluded · {p.reasons.join(' · ')}
                            </div>
                          ))}
                      </div>
                    </div>
                  )}
                  <Comparison
                    rows={match.points.slice(
                      0,
                      Math.max(2, match.points.filter((p) => p.status === 'pass').length),
                    )}
                    draft={draft}
                  />
                  {match.points.filter((p) => p.status === 'pass').length < match.points.length && (
                    <details>
                      <summary>All {match.points.length} operating points</summary>
                      <Comparison rows={match.points} draft={draft} />
                    </details>
                  )}
                  <details>
                    <summary>Supporting passages · {match.search}</summary>
                    {match.passages.map((h) => (
                      <p key={h.id}>
                        <a target="_blank" rel="noreferrer" href={h.source + '#page=' + h.page}>
                          {h.heading} · p. {h.page}
                        </a>
                        <br />
                        {h.body}
                      </p>
                    ))}
                  </details>
                </section>
              )}
            </>
          )}
          {page === 'Quotes' && (
            <>
              {!quotes.length && (
                <Empty>
                  {rep
                    ? 'Draft a quote from a passing operating point.'
                    : 'Switch to sales rep to prepare a draft for review.'}
                </Empty>
              )}
              {quotes.map((q) => {
                const p = q.snapshot.point,
                  price = q.snapshot.pricing
                const decide = (value: string) =>
                  run(async () => {
                    await api('/quotes/' + q.id + '/decision', {
                      decision: value,
                      reason: decision[q.id],
                      revision: q.revision,
                    })
                    await refresh()
                  })
                return (
                  <section className="card" key={q.id}>
                    <div className="spread">
                      <h2>
                        Q-{num(q.id)} · Rev {q.revision}
                      </h2>
                      <Badge v={q.expired ? 'expired' : q.state} />
                    </div>
                    <p>
                      R-{num(q.request_id)} · Prepared by {q.owner} · Simulated inventory and price
                    </p>
                    <div className="summary">
                      <div>
                        <strong>
                          {q.qty} × {p.family}
                        </strong>
                        <small>
                          {p.width} × {p.height} in. face · {p.neck} in. neck
                        </small>
                      </div>
                      <div>
                        <strong>{p.cfm} CFM</strong>
                        <small>
                          NC {p.nc} · {p.pressure} in. w.g.
                        </small>
                      </div>
                      <div>
                        <strong>{price ? 'CAD ' + price.total : 'Price pending'}</strong>
                        {price && (
                          <small>
                            {price.unit_price} CAD per unit · {price.stock} in stock
                          </small>
                        )}
                      </div>
                    </div>
                    {price && <small>Valid until {new Date(price.expiry).toLocaleString()}</small>}
                    <details>
                      <summary>Confirmed specifications</summary>
                      {Object.entries(q.snapshot.fields)
                        .filter(([, v]) => v != null)
                        .map(([k, v]) => (
                          <p key={k}>
                            {labels[k]} · {v}
                          </p>
                        ))}
                    </details>
                    <Evidence p={p} />
                    {rep && q.state === 'draft' && !q.expired && (
                      <div className="next">
                        <span>Inspect the evidence, then approve or reject this draft.</span>
                        <button disabled={busy} onClick={switchRole}>
                          <UserRoundCheck />
                          Switch to reviewer
                        </button>
                      </div>
                    )}
                    {q.state === 'insufficient_stock' && (
                      <p className="warn">
                        The request exceeds simulated stock by {q.qty - (price?.stock || 0)} units.
                        Approval is blocked.
                      </p>
                    )}
                    {q.reason && <p>Review note · {q.reason}</p>}
                    {reviewer && q.state === 'draft' && !q.expired && (
                      <>
                        <label>
                          Decision reason
                          <input
                            maxLength={500}
                            placeholder="Explain the review decision"
                            value={decision[q.id] || ''}
                            onChange={(e) => note({ ...decision, [q.id]: e.target.value })}
                          />
                        </label>
                        <div className="actions">
                          <button
                            className="secondary"
                            disabled={busy || !(decision[q.id]?.trim().length >= 3)}
                            onClick={() => decide('reject')}
                          >
                            Reject
                          </button>
                          <button
                            disabled={busy || !(decision[q.id]?.trim().length >= 3)}
                            onClick={() => decide('approve')}
                          >
                            <CheckCircle2 /> Approve
                          </button>
                        </div>
                      </>
                    )}
                    <div className="actions">
                      {rep && (
                        <button className="ghost" onClick={() => open(q.request_id)}>
                          Open request
                        </button>
                      )}
                      {q.state === 'approved' && !q.expired && (
                        <button
                          onClick={() =>
                            run(async () => {
                              download(await api<Quote>('/quotes/' + q.id + '/pdf'))
                              await refresh()
                            })
                          }
                        >
                          <Download /> Approved PDF
                        </button>
                      )}
                    </div>
                  </section>
                )
              })}
            </>
          )}
          {page === 'Catalog' && (
            <>
              <p>
                Browse the 22 published operating points in this demonstration. Each row links to
                the original catalog.
              </p>
              <section className="card flush">
                {docs.map((d) => (
                  <button key={d.id} className="row" onClick={() => choose(d)}>
                    <b>{d.family}</b>
                    <span>
                      {d.revision} · {d.parser} {d.error || ''}
                    </span>
                    <Badge v={d.job_state || d.status} />
                    <ChevronRight />
                  </button>
                ))}
              </section>
              {doc && (
                <section className="card">
                  <h2>
                    {doc.family} · {doc.revision}
                  </h2>
                  <p>
                    {points.length} indexed points. Select the evidence link on a row to inspect its
                    source.
                  </p>
                  <Comparison rows={points} />
                </section>
              )}
            </>
          )}
          {page === 'Activity' && (
            <section className="card flush scroll">
              <table>
                <thead>
                  <tr>
                    <th>Time</th>
                    <th>Actor</th>
                    <th>Action</th>
                    <th>Request</th>
                  </tr>
                </thead>
                <tbody>
                  {events.map((e) => (
                    <tr key={e.id}>
                      <td>{new Date(e.created_at).toLocaleString()}</td>
                      <td>{e.actor}</td>
                      <td>{e.action}</td>
                      <td>{e.request_id ? 'R-' + num(e.request_id) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}
          <footer>
            <strong>Vinit Vyas</strong> · Independent portfolio demo · Fictional pricing and stock
            <br />
            Public Price Industries data · Preliminary selections for engineering review
          </footer>
        </div>
      </main>
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
