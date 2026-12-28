type Proposal = {
  id: number
  revision: number
  state: string
  qty: number
  request_id: number
  snapshot: {
    point: {
      family: string
      neck: number
      cfm: number
      nc: number
      pressure: string
      throws?: number[]
      revision: string
      page: number
      col: number
      velocity: number
      source: string
    }
    pricing?: { stock: number; total: string; unit_price: string; expiry: string }
  }
}
// Simple one-page proposal with a clickable catalog reference. Only controlled ASCII catalog data.
export function documentBytes(q: Proposal) {
  const p = q.snapshot.point,
    price = q.snapshot.pricing
  if (q.state !== 'approved' || !price || Date.parse(price.expiry) <= Date.now())
    throw Error('A current approved draft is required.')
  const clean = (s: string) =>
    String(s)
      .replace(/[^\x20-\x7E]/g, ' ')
      .replace(/[\\()]/g, '\\$&')
  let stream = ''
  const navy = '0.055 0.18 0.26',
    teal = '0.012 0.38 0.38',
    ink = '0.14 0.25 0.34',
    fog = '0.93 0.96 0.97'
  const rect = (x: number, y: number, w: number, h: number, c: string) =>
    (stream += c + ' rg ' + x + ' ' + (792 - y - h) + ' ' + w + ' ' + h + ' re f\n')
  const line = (x: number, y: number, size: number, txt: string, b = false, c = ink) =>
    (stream +=
      c +
      ' rg BT /F' +
      (b ? '2' : '1') +
      ' ' +
      size +
      ' Tf ' +
      x +
      ' ' +
      (792 - y) +
      ' Td (' +
      clean(txt) +
      ') Tj ET\n')
  const number = 'Q-' + String(q.id).padStart(4, '0')
  rect(0, 0, 612, 142, navy)
  line(42, 44, 14, 'AirSpec AI     /     SALES ENGINEERING', true, '0.44 0.9 0.84')
  line(42, 102, 28, 'Simulated quotation', true, '1 1 1')
  line(447, 100, 13, number + '   /   Rev ' + q.revision, true, '1 1 1')
  line(42, 176, 11, 'INDEPENDENT DEMO    /    FICTIONAL PRICES AND INVENTORY', true, teal)
  line(
    42,
    200,
    11,
    'Guest review complete. This document cannot be used to order equipment or approve a design.',
  )
  line(
    42,
    232,
    11,
    'Request R-' +
      String(q.request_id).padStart(4, '0') +
      '     /     Sales rep and reviewer roles simulated in one guest session.',
  )
  rect(42, 257, 528, 33, fog)
  const heads = ['Configuration', 'Qty', 'Unit price', 'Total CAD']
  const cells = [
    p.family + '  24 x 24 in.   /   ' + p.neck + ' in. neck',
    String(q.qty),
    'CAD ' + price.unit_price,
    Number(price.total).toLocaleString('en-CA', { minimumFractionDigits: 2 }),
  ]
  ;[52, 291, 352, 474].forEach((x, i) => {
    line(x, 278, 10, heads[i], true)
    line(x, 317, 12, cells[i], true)
  })
  line(
    42,
    362,
    11,
    'Simulated stock     ' +
      price.stock +
      ' units        /        Valid until ' +
      new Date(price.expiry).toUTCString(),
  )
  line(42, 419, 18, 'Operating point', true, navy)
  line(
    42,
    451,
    12,
    p.cfm +
      ' CFM per unit     /     NC ' +
      p.nc +
      '     /     ' +
      p.pressure +
      ' in. w.g. total pressure     /     T50 ' +
      p.throws?.[2] +
      ' ft',
  )
  line(
    42,
    483,
    11,
    p.velocity +
      ' fpm    /    ' +
      p.family +
      ' 24 x 24 in.    /    p. ' +
      p.page +
      ', data column ' +
      p.col +
      '    /    Revision ' +
      p.revision,
  )
  line(42, 518, 11, 'Open the manufacturer catalog', true, teal)
  line(42, 585, 11, 'Check the source table and application conditions with a qualified engineer.')
  line(42, 610, 11, 'Excludes taxes, freight and installation. No order was placed.')
  rect(42, 710, 528, 1, navy)
  line(
    42,
    737,
    10,
    'AirSpec AI     /     Independent project by Vinit Vyas     /     No commercial value',
    true,
  )
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Count 1 /Kids [3 0 R] >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R /Annots [7 0 R] >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>',
    '<< /Length ' + stream.length + ' >>\nstream\n' + stream + 'endstream',
    '<< /Type /Annot /Subtype /Link /Rect [42 270 234 289] /Border [0 0 0] /A << /S /URI /URI (' +
      clean(p.source + '#page=' + p.page) +
      ') >> >>',
  ]
  let pdf = '%PDF-1.4\n',
    xref = 'xref\n0 8\n0000000000 65535 f \n'
  objects.forEach((o, i) => {
    xref += String(pdf.length).padStart(10, '0') + ' 00000 n \n'
    pdf += i + 1 + ' 0 obj\n' + o + '\nendobj\n'
  })
  return pdf + xref + 'trailer\n<< /Size 8 /Root 1 0 R >>\nstartxref\n' + pdf.length + '\n%%EOF\n'
}
export function download(q: Proposal) {
  const href = URL.createObjectURL(new Blob([documentBytes(q)], { type: 'application/pdf' }))
  const link = document.createElement('a')
  link.href = href
  link.download = 'AirSpec-Simulated-Q' + q.id + '.pdf'
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(href), 60000)
}
