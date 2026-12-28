import { readFile, writeFile, stat } from 'node:fs/promises'
import { join } from 'node:path'

// Canonical and social URLs must point at the published Pages project.
const origin = process.env.SITE_URL?.toLowerCase()
let html = await readFile('dist/index.html', 'utf8')
if (origin) {
  const base = new URL(origin)
  if (
    base.protocol !== 'https:' ||
    !/^[a-z0-9.-]+$/i.test(base.hostname) ||
    !/^\/[a-z0-9._/-]*$/i.test(base.pathname) ||
    base.username ||
    base.password ||
    base.search ||
    base.hash
  )
    throw Error('Expected a public HTTPS site URL')
  if (!base.pathname.endsWith('/')) base.pathname += '/'
  const preview = new URL('preview.png', base)
  html = html.replace(
    '</head>',
    [
      '  <link rel="canonical" href="' + base.href + '">',
      '  <meta property="og:url" content="' + base.href + '">',
      '  <meta property="og:image" content="' + preview.href + '">',
      '</head>',
    ].join('\n'),
  )
}
for (const [, file] of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
  if (file.startsWith('https://')) continue
  if (!file.startsWith('./') || file.includes('..') || !(await stat(join('dist', file))).isFile())
    throw Error('Invalid project asset ' + file)
}
for (const name of ['preview.png', 'diffuser.svg']) await stat('dist/' + name)
await writeFile('dist/index.html', html)
await writeFile('dist/.nojekyll', '')
console.log('Validated the entry point and GitHub Pages assets.')
