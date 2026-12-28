import assert from 'node:assert/strict'
import test from 'node:test'
import { extractionURL } from '../src/connection.ts'
import { examples, workspace } from '../src/sales.ts'
import { documentBytes } from '../src/proposal.ts'

test('Optional extraction accepts only clean HTTPS origins', () => {
  for (const origin of [
    undefined,
    '',
    'http://example.invalid',
    'https://x.invalid/path',
    'javascript:123',
    'https://user@example.invalid',
    'https://x.invalid/?secret=1',
  ])
    assert.equal(extractionURL(origin), null)
  assert.equal(extractionURL('https://example.invalid/'), 'https://example.invalid/api/v1/extract')
})
test('Default guest mode processes the complete sample locally and marks the PDF as simulated', async (t) => {
  const spy = t.mock.method(globalThis, 'fetch', async () => {
    throw Error('No network expected')
  })
  const api = workspace()
  const r = await api('/requests', { text: examples[0] })
  assert.equal(r.model, 'Local rules')
  const { version } = await api('/requests/1', { version: r.version, fields: r.fields }, 'PATCH')
  const result = await api('/requests/1/match', { version })
  const q = await api(
    '/quotes',
    { request_id: r.id, version, point: result.points[0].id, qty: 50 },
    'POST',
    'sample',
  )
  assert.throws(() => documentBytes(q))
  await api('/switch', {})
  await api('/quotes/1/decision', { revision: 1, decision: 'approve', reason: 'Checked source' })
  const pdf = documentBytes(await api('/quotes/1/pdf'))
  assert.ok(pdf.startsWith('%PDF-1.4'))
  assert.match(pdf, /Simulated quotation/)
  assert.match(pdf, /2,437\.50/)
  assert.match(pdf, /314 CFM per unit/)
  assert.match(pdf, /priceindustries\.com\/.*#page=6/)
  assert.equal(spy.mock.callCount(), 0)
})
test('Field clarification stops a request from matching without a flow basis', async () => {
  const api = workspace()
  const r = await api('/requests', { text: '50 SCD diffusers, 24 x 24 in. face, 314 CFM, NC 25.' })
  await assert.rejects(
    api('/requests/1', { version: r.version, fields: r.fields }, 'PATCH'),
    /airflow basis/,
  )
  await assert.rejects(api('/requests/1/match', { version: r.version }), /Confirm/)
})
test('The 0% sample produces no passing points', async () => {
  const api = workspace()
  const r = await api('/requests', { text: examples[2] })
  const { version } = await api('/requests/1', { version: r.version, fields: r.fields }, 'PATCH')
  const result = await api('/requests/1/match', { version })
  assert.equal(result.points.filter((p) => p.status === 'pass').length, 0)
})
