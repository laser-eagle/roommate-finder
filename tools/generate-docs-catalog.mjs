import { glob, readFile, writeFile } from 'node:fs/promises'
import { posix } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = new URL('../', import.meta.url)
const patterns = [
  'README.md', 'docs/**/*.{md,pdf,docx}', 'admin/README.md', 'packages/*/*.md',
  'infrastructure/*/*.md', 'tools/*/README.md', 'services/*/README.md',
  'services/*/src/persistence/README.md', 'services/*/*.openapi.json',
  'services/*/docs/**/*.{md,mmd,json,yaml,yml,pdf}',
]
const files = await Array.fromAsync(glob(patterns, { cwd: fileURLToPath(root) }))
const catalog = { application: [], services: {} }

async function titleFor(path) {
  if (path === 'README.md') return 'Project overview'
  if (path.endsWith('/src/persistence/README.md')) return 'Storage'
  if (/^services\/[^/]+\/README\.md$/.test(path)) return 'Overview'
  if (path.endsWith('.openapi.json')) return 'OpenAPI contract'
  if (path.endsWith('.mmd')) {
    const source = await readFile(new URL(path, root), 'utf8')
    return source.match(/^\s*accTitle:[ \t]*(.+)$/m)?.[1].trim() || posix.basename(path, '.mmd').replaceAll('-', ' ')
  }
  if (path.endsWith('.template.md')) return posix.basename(path, '.template.md').replaceAll('-', ' ') + ' template'
  if (path.endsWith('.md')) {
    const source = await readFile(new URL(path, root), 'utf8')
    const heading = source.match(/^#\s+(.+)$/m)
    if (heading) return heading[1].trim()
  }
  return posix.basename(path)
}

for (const path of files.map(file => file.replaceAll('\\', '/')).sort()) {
  if (path === 'docs/README.md') continue
  const entry = {
    title: await titleFor(path),
    href: posix.relative('docs', path).split('/').map(encodeURIComponent).join('/'),
  }
  const service = /^services\/([^/]+)\//.exec(path)?.[1]
  if (service) (catalog.services[service] ??= []).push(entry)
  else catalog.application.push(entry)
}

const link = entry => '[' + entry.title + '](' + entry.href + ')'
const page = [
  '# Developer documentation', '',
  'Run `pnpm docs:generate` from the workspace root to refresh the service references and this index.', '',
  'Documentation services can read the [JSON catalog](catalog.json). Resolve each `href` relative to the catalog in the repository.', '',
  '## Services', '', '| Service | Documentation |', '| --- | --- |',
]
for (const [service, entries] of Object.entries(catalog.services)) {
  page.push('| ' + service + ' | ' + entries.map(link).join(' · ') + ' |')
}
page.push('', '## Application guides', '', ...catalog.application.map(entry => '- ' + link(entry)), '')

await writeFile(new URL('docs/catalog.json', root), JSON.stringify(catalog, null, 2) + '\n')
await writeFile(new URL('docs/README.md', root), page.join('\n'))
