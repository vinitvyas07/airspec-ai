import test from 'node:test'
import assert from 'node:assert/strict'
import cases from './expected.json' with { type: 'json' }
import { parse, match, workspace, examples } from '../src/sales.ts'
for (const [index, c] of cases.entries())
  test('v1 parity ' + (index + 1), () => {
    const p = parse(c.text)
    assert.deepEqual(p.fields, c.fields)
    assert.deepEqual(p.missing, c.missing)
    assert.equal(!!p.warnings.length, c.warnings)
    if (c.hits)
      assert.deepEqual(
        match(p.fields)
          .points.filter((x) => x.status === 'pass')
          .map((x) => x.id)
          .sort((a, b) => a - b),
        c.hits,
      )
    else assert.throws(() => match(p.fields))
  })
async function prepare(api, text = examples[0]) {
  const r = await api('/requests', { text })
  const { version } = await api('/requests/1', { version: 1, fields: r.fields }, 'PATCH')
  const result = await api('/requests/1/match', { version })
  const input = { request_id: 1, version, qty: +r.fields.qty, point: result.points[0].id }
  return { input, result, r }
}
test('Role switch, revisions, safe retry and isolated visitor records', async () => {
  const api = workspace()
  const { input, result, r } = await prepare(api)
  assert.equal(result.points[0].neck, 8)
  assert.equal(result.points[1].status, 'fail')
  await assert.rejects(api('/quotes', { ...input, point: result.points[1].id }, 'POST', 'badrow'))
  const q = await api('/quotes', input, 'POST', 'draft1')
  assert.equal(q.snapshot.pricing.total, '2437.50')
  await api('/quotes', input, 'POST', 'draft1')
  assert.equal((await api('/quotes')).length, 1)
  assert.equal((await workspace()('/quotes')).length, 0)
  await assert.rejects(api('/quotes/1/pdf'))
  const decision = { decision: 'approve', reason: 'Matches catalog', revision: 1 }
  await assert.rejects(api('/quotes/1/decision', decision))
  await api('/switch', {})
  await api('/quotes/1/decision', decision)
  await assert.rejects(api('/quotes/1/decision', decision))
  assert.equal((await api('/quotes/1/pdf')).state, 'approved')
  await api('/switch', {})
  await api('/requests/1', { version: 2, fields: { ...r.fields, tolerance: 0 } }, 'PATCH')
  await assert.rejects(api('/quotes/1/pdf'))
  await assert.rejects(api('/quotes', input, 'POST', 'old'))
})
test('low stock blocks approval', async () => {
  const api = workspace()
  const { input } = await prepare(api, examples[3])
  const q = await api('/quotes', input, 'POST', 'k')
  assert.equal(q.state, 'insufficient_stock')
  await api('/switch', {})
  await assert.rejects(
    api('/quotes/1/decision', { revision: 1, decision: 'approve', reason: 'ineligible' }),
  )
})
test('AI cannot change a confirmed numeric value', () => {
  const a = parse(examples[0], { qty: '38', max_nc: '31', cfm: '400 CFM' })
  assert.deepEqual(a.fields, cases[0].fields)
})
