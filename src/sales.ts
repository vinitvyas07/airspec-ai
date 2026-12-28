import data from './release.json' with { type: 'json' }
import { extractionURL } from './connection.ts'

export const endpoint = extractionURL(import.meta.env?.VITE_EXTRACTION_ORIGIN)
type Fields = Record<string, string | number | null>
type Values = Record<string, string>
export const examples = [
  '50 SCD diffusers with a 24 × 24 in. face, 315 CFM per unit, an explicitly allowed 1% airflow tolerance and a maximum sound rating of NC 25.',
  '40 SPD diffusers with a 24 x 24 in. face, 350 CFM per unit, 2% airflow tolerance, maximum NC 27, maximum total pressure of 0.120 in. w.g. and minimum T50 throw of 10 ft.',
  '50 SCD diffusers, 24 x 24 in. face, 315 CFM each, 0% airflow tolerance, maximum NC 25.',
  '100 SPD diffusers, 24 x 24 in. face, 314 CFM per unit, maximum NC 23.',
]
const labels: Values = {
  family: 'product family',
  qty: 'quantity',
  basis: 'airflow basis',
  cfm: 'airflow',
  width: 'width',
  height: 'height',
  neck: 'neck',
  tolerance: 'tolerance',
  max_nc: 'maximum NC',
  max_pressure: 'pressure limit',
  min_throw: 'minimum throw',
}
export function gaps(f: Fields) {
  const keys = ['family', 'qty', 'width', 'height', 'cfm']
  if (Number(f.qty) !== 1) keys.push('basis')
  return keys.filter((k) => f[k] == null || f[k] === '')
}
export function parse(t: string, hints: Values = {}) {
  const text = t.replace(/(\d),(?=\d{3}\b)/g, '$1')
  const fields: Fields = {},
    evidence: Values = {},
    warnings: string[] = []
  for (const [k, pattern] of Object.entries(data.patterns)) {
    fields[k] = k === 'tolerance' ? '0' : null
    const matches = Array.from(text.matchAll(new RegExp(pattern, 'gi')))
    if (matches.length === 0) continue
    if (new Set(matches.map((m) => m[1].toLowerCase())).size > 1) {
      warnings.push('Confirm a single ' + labels[k] + '. Multiple values found.')
      continue
    }
    const m = matches[0],
      raw = m[1]
    if (k === 'tolerance' && !/toleran|allow|±|\+\/-|within|variation/i.test(text)) {
      warnings.push('Check the allowed airflow tolerance.')
      continue
    }
    if (k === 'min_throw' && !/T[- ]?50\b/i.test(text)) {
      warnings.push('Confirm the minimum T50 throw in feet.')
      continue
    }
    if (k === 'max_pressure' && !/pressure/i.test(text)) {
      warnings.push('Confirm the total pressure ceiling.')
      continue
    }
    fields[k] =
      k === 'family'
        ? raw.toUpperCase()
        : k === 'basis'
          ? /total|combined/i.test(raw)
            ? 'total'
            : 'per_unit'
          : ['qty', 'width', 'height', 'neck', 'max_nc'].includes(k)
            ? Number(raw)
            : raw
    const hint = hints[k]
    evidence[k] =
      typeof hint === 'string' && hint.length <= 140 && text.includes(hint) && hint.includes(m[0])
        ? hint
        : m[0]
  }
  if (
    !fields.qty &&
    typeof hints.qty === 'string' &&
    text.includes(hints.qty) &&
    /^(order|need|supply|request)\s+\d{1,5}$/i.test(hints.qty)
  ) {
    fields.qty = Number(hints.qty.split(/\s+/)[1])
    evidence.qty = hints.qty
  }
  if (
    /\b(?:mm|cm|l\/s|pa|db|dba|T100|T150|static pressure|minimum sound|minimum NC|minimum (?:total )?pressure|maximum throw)\b/i.test(
      text,
    )
  )
    warnings.push(
      'Check unsupported units or limit directions. Use inches, CFM, NC, total pressure in inches of water and T50 in feet.',
    )
  if (/(?:^|\s)-\d|[0-9]\s*[-–]\s*[0-9]|[<>](?!=)/.test(text))
    warnings.push('Check ranges, signs and strict inequalities.')
  if (
    /\b\d+\s*(?:and|or|\/|vs\.?)\s*\d+\s*(?:in\.?|inch(?:es)?|["″])\s*(?:inlets?|necks?)\b/i.test(
      text,
    )
  )
    warnings.push('Select one neck or leave it blank to test both.')
  for (const [k, re] of Object.entries({
    max_nc: /\bNC\b/i,
    max_pressure: /\bpressure\b/i,
    min_throw: /\bthrow\b/i,
    neck: /\d\s*(?:in\.?|inch)\s*(?:neck|inlet)/i,
  })) {
    if (fields[k] === null && re.test(text))
      warnings.push('Resolve the ' + labels[k] + ' before matching.')
  }
  if (!fields.basis && fields.qty === 1) fields.basis = 'per_unit'
  return { fields, evidence, warnings, missing: gaps(fields) }
}
const limits: Record<string, number[]> = {
  qty: [1, 100000],
  width: [1, 120],
  height: [1, 120],
  neck: [1, 60],
  cfm: [0, 100000000],
  max_nc: [0, 120],
  tolerance: [0, 100],
  max_pressure: [0, 100],
  min_throw: [0, 500],
}
function validate(f: Fields) {
  const missing = gaps(f)
  if (missing.length)
    throw Error('Please fill in ' + missing.map((k) => labels[k]).join(', ') + '.')
  if (
    !['SCD', 'SPD'].includes(String(f.family)) ||
    !['per_unit', 'total'].includes(String(f.basis ?? 'per_unit'))
  )
    throw Error('Check product and flow basis.')
  for (const [k, [lo, hi]] of Object.entries(limits)) {
    if (f[k] == null || f[k] === '') continue
    const n = Number(f[k])
    if (
      !/^(?:\d+(?:\.\d{0,8})?|\.\d{1,8})$/.test(String(f[k])) ||
      !Number.isFinite(n) ||
      n < lo ||
      n > hi ||
      (k === 'cfm' && n === 0) ||
      (k === 'tolerance' && n === 100) ||
      (['qty', 'width', 'height', 'neck', 'max_nc'].includes(k) && !Number.isInteger(n))
    )
      throw Error(
        'Check ' +
          labels[k] +
          '. ' +
          (k === 'tolerance'
            ? 'Use 0 to less than 100%.'
            : k === 'cfm'
              ? 'Airflow must be positive.'
              : 'Use a valid value between ' + lo + ' and ' + hi + '.'),
      )
  }
}
// Cross-multiply scaled integers so an inclusive boundary never depends on rounded display values.
function fixed(value: unknown) {
  const [a, b = ''] = String(value ?? 0).split('.')
  return BigInt(a || 0) * 100000000n + BigInt(b.padEnd(8, '0'))
}
const fmt = (v: number) => Number(v.toFixed(8)).toString()
export function match(f: Fields) {
  validate(f)
  const div = f.basis === 'total' ? Number(f.qty) : 1
  const target = Number(f.cfm) / div,
    delta = (target * Number(f.tolerance)) / 100
  const bounds = [fmt(target - delta), fmt(target + delta)]
  const center = fixed(f.cfm),
    pct = fixed(f.tolerance),
    hundred = fixed(100)
  const lo = center * (hundred - pct),
    hi = center * (hundred + pct)
  const points = data.points
    .filter((p) => p.family === f.family)
    .map((p) => {
      const reasons: string[] = [],
        unknown: string[] = []
      for (const k of ['width', 'height', 'neck'] as const)
        if (f[k] != null && Number(f[k]) !== p[k])
          reasons.push(labels[k] + ' requires ' + f[k] + ', found ' + p[k])
      const value = fixed(p.cfm) * BigInt(div) * hundred
      if (value < lo || value > hi)
        reasons.push(p.cfm + ' CFM outside ' + bounds.join('–') + ' CFM')
      for (const [k, name, v, direction] of [
        ['max_nc', 'NC', p.nc, 1],
        ['max_pressure', 'Total pressure', p.pressure, 1],
        ['min_throw', 'T50', p.throws?.[2], -1],
      ] as const) {
        if (f[k] == null) continue
        if (v == null) {
          unknown.push('Missing ' + name)
          continue
        }
        const diff = (fixed(v) - fixed(f[k])) * BigInt(direction)
        if (diff > 0n)
          reasons.push(
            name +
              ' is ' +
              fmt(Number(diff) / 1e8) +
              (direction === 1 ? ' above ' : ' below ') +
              f[k],
          )
      }
      return {
        ...p,
        status: reasons.length ? 'fail' : unknown.length ? 'unknown' : 'pass',
        reasons,
        unknown,
      }
    })
  const rank = ['pass', 'unknown', 'fail']
  points.sort(
    (a, b) =>
      rank.indexOf(a.status) - rank.indexOf(b.status) ||
      Math.abs(a.cfm - target) - Math.abs(b.cfm - target) ||
      a.reasons.length - b.reasons.length ||
      a.nc - b.nc,
  )
  const passages = points
    .slice(0, 5)
    .map((p) => ({
      id: p.id,
      heading: p.table_name + ' · ' + p.neck + ' in. neck',
      page: p.page,
      source: p.source,
      body:
        p.family +
        ' at ' +
        p.cfm +
        ' CFM, NC ' +
        p.nc +
        ', ' +
        p.pressure +
        ' in. w.g. total pressure. T50 ' +
        p.throws[2] +
        ' ft.',
    }))
  return {
    points,
    bounds,
    search: 'catalog rows',
    passages,
    message:
      points[0]?.status === 'pass'
        ? 'Preliminary shortlist for engineering review.'
        : 'No verified match. Review the failed checks or revise the requirements.',
  }
}
type Input = {
  text: string
  ai: boolean
  version: number
  fields: Fields
  resolution: string
  qty: number
  request_id: number
  point: number
  decision: string
  reason: string
  revision: number
}
type Q = {
  id: number
  request_id: number
  qty: number
  revision: number
  state: string
  owner: string
  reason?: string
  key?: string
  signature: string
  snapshot: {
    fields: Fields
    point: ReturnType<typeof match>['points'][number]
    pricing: { stock: number; unit_price: string; total: string; currency: string; expiry: string }
  }
}
type R = ReturnType<typeof parse> & {
  id: number
  state: string
  version: number
  model: string
  original: string
  result?: ReturnType<typeof match>
}
type Event = { id: number; actor: string; action: string; request_id: number; created_at: string }
async function interpret(text: string, ai: boolean) {
  if (ai && endpoint) {
    try {
      const r = await fetch(endpoint, {
        method: 'POST',
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        redirect: 'error',
        headers: { 'Content-Type': 'application/json', 'X-AirSpec': 'sales' },
        body: JSON.stringify({ text }),
        signal: AbortSignal.timeout(18000),
      })
      const x = await r.json()
      if (r.ok && x.phrases) return { ...parse(text, x.phrases), model: 'OpenAI + rules' }
      if (r.status === 429) return { ...parse(text), model: 'Rules · AI limit reached' }
    } catch {}
    return { ...parse(text), model: 'Rules · AI unavailable' }
  }
  return { ...parse(text), model: 'Local rules' }
}
// Per-tab guest workspace. A refresh discards all state. No records or login tokens are shared.
export function workspace() {
  const requests: R[] = [],
    quotes: Q[] = [],
    events: Event[] = []
  let role = 'rep'
  const check = (who: string) => {
    if (role !== who) throw Error('Switch to ' + who + ' to continue.')
  }
  const log = (action: string, request_id: number) =>
    events.unshift({
      id: events.length + 1,
      actor: role,
      action,
      request_id,
      created_at: new Date().toISOString(),
    })
  const expire = (q: Pick<Q, 'snapshot'>) => Date.parse(q.snapshot.pricing.expiry) <= Date.now()
  const supersede = (id: number) =>
    quotes
      .filter((q) => q.request_id === id && ['draft', 'approved', 'pending'].includes(q.state))
      .forEach((q) => (q.state = 'superseded'))
  async function dispatch(path: string, b: Input, method: string, key?: string) {
    if (path === '/me')
      return { name: role === 'rep' ? 'Sales rep' : 'Reviewer', role, provider: 'Guest demo' }
    if (path === '/identity') return { entra: false }
    if (path === '/switch') {
      role = role === 'rep' ? 'reviewer' : 'rep'
      return
    }
    if (path === '/audit') {
      check('reviewer')
      return events
    }
    if (path === '/documents') return data.docs
    if (path.startsWith('/documents/'))
      return data.points.filter((p) => p.document === Number(path.split('/')[2]))
    if (path === '/quotes' && method === 'GET')
      return quotes.map(({ signature, key, ...q }) => ({ ...q, expired: expire(q) }))
    if (path.startsWith('/quotes/')) {
      const q = quotes.find((x) => x.id === Number(path.split('/')[2]))
      if (!q || expire(q)) throw Error('Pricing expired. Draft a new quote.')
      if (path.endsWith('/pdf')) {
        if (q.state !== 'approved')
          throw Error('Only the current approved revision can be exported.')
        log('Exported Q-' + q.id, q.request_id)
        return q
      }
      check('reviewer')
      if (
        q.state !== 'draft' ||
        b.revision !== q.revision ||
        !['approve', 'reject'].includes(b.decision) ||
        b.reason?.trim().length < 3 ||
        !b.reason
      )
        throw Error('Review the latest draft and enter a reason.')
      q.reason = b.reason.trim()
      q.state = b.decision === 'approve' ? 'approved' : 'rejected'
      log('Quote ' + q.state + ' · Q-' + q.id, q.request_id)
      return q
    }
    check('rep')
    if (path === '/requests') {
      if (method === 'GET') return requests
      if (!b.text || b.text.trim().length < 3 || b.text.length > 2000)
        throw Error('Use 3 to 2,000 characters.')
      const x = await interpret(b.text, b.ai)
      const r = {
        ...x,
        original: b.text,
        id: requests.length + 1,
        state: x.missing.length || x.warnings.length ? 'clarify' : 'review',
        version: 1,
      }
      requests.unshift(r)
      log('Extracted requirements', r.id)
      return r
    }
    const id = path === '/quotes' ? b.request_id : Number(path.split('/')[2])
    const r = requests.find((v) => v.id === id)
    if (!r) throw Error('Start a new request.')
    if (method === 'GET') return r
    if (b.version !== r.version) throw Error('Reopen the latest version of this request.')
    if (method === 'PATCH') {
      validate(b.fields)
      if (r.warnings.length && (!b.resolution || b.resolution.trim().length < 3))
        throw Error('Explain how the warning was resolved.')
      for (const k in b.fields)
        if (String(r.fields[k]) !== String(b.fields[k])) r.evidence[k] = 'Edited by rep'
      supersede(r.id)
      Object.assign(r, {
        fields: { ...b.fields },
        version: r.version + 1,
        missing: [],
        state: 'confirmed',
        result: undefined,
        resolution: b.resolution,
        warnings: [],
      })
      log('Confirmed v' + r.version, r.id)
      return r
    }
    if (path.endsWith('/match')) {
      if (!['confirmed', 'matched', 'unmatched'].includes(r.state))
        throw Error('Confirm the requirements first.')
      r.result = match(r.fields)
      r.state = r.result.points.some((p) => p.status === 'pass') ? 'matched' : 'unmatched'
      log('Checked ' + r.result.points.length + ' points · ' + r.state, r.id)
      return r.result
    }
    if (path === '/quotes') {
      const signature = JSON.stringify(b)
      if (!key) throw Error('Missing draft identifier.')
      const prior = quotes.find((q) => q.key === key)
      if (prior) {
        if (prior.signature !== signature) throw Error('Different draft.')
        return prior
      }
      const p = match(r.fields).points.find((p) => p.id === b.point)
      if (!p || p.status !== 'pass' || r.state !== 'matched' || Number(r.fields.qty) !== b.qty)
        throw Error('Only a confirmed, passing point can be quoted.')
      const [cents, stock] = (data.stock as Record<string, number[]>)[p.family + p.neck]
      supersede(r.id)
      const pricing = {
        currency: 'CAD',
        stock,
        unit_price: (cents / 100).toFixed(2),
        total: ((cents * b.qty) / 100).toFixed(2),
        expiry: new Date(Date.now() + 86400000).toISOString(),
      }
      const q = {
        id: quotes.length + 1,
        revision: quotes.filter((q) => q.request_id === id).length + 1,
        owner: 'sales rep',
        request_id: id,
        qty: b.qty,
        key,
        signature,
        state: stock < b.qty ? 'insufficient_stock' : 'draft',
        snapshot: { fields: { ...r.fields }, point: p, pricing },
      }
      quotes.unshift(q)
      log('Created Q-' + q.id + ' · ' + q.state.replaceAll('_', ' '), id)
      return q
    }
    throw Error('This action is unavailable in the guest workspace.')
  }
  return async function api<T>(
    path: string,
    body?: object,
    method = body ? 'POST' : 'GET',
    key?: string,
  ): Promise<T> {
    return structuredClone(await dispatch(path, (body || {}) as Input, method, key)) as T
  }
}
export const api = workspace()
