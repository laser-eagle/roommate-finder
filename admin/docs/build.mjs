import { copyFileSync, existsSync, mkdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, extname, join, posix, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import MarkdownIt from 'markdown-it'

const here = dirname(fileURLToPath(import.meta.url))
const root = realpathSync(resolve(here, '../..'))
const destination = join(here, '.temp', 'public')
// Local Vite builds publish the same repository paths as the Docker build context.
const allowedPaths = readFileSync(join(here, 'Dockerfile.dockerignore'), 'utf8')
  .split(/\r?\n/).filter(line => line.startsWith('!')).map(line => line.slice(1))
const catalog = JSON.parse(readFileSync(join(root, 'docs/catalog.json'), 'utf8'))
const origin = 'https://docs.roommatefinder.local'
const published = new Set()
const extensions = new Set(['.md', '.mmd', '.json', '.yml', '.yaml', '.ts', '.pdf', '.docx', '.png'])
const md = new MarkdownIt({ html: false })
const searchIndex = {}

function localFile(url) {
  const key = decodeURIComponent(url.pathname).slice(1)
  const workflowMedia = /^docs\/workflow-videos\/(?:index\.html|[\w-]+\.webm)$/.test(key)
  if ((!extensions.has(extname(key)) && !workflowMedia) || key.split(/[\\/]/).some(part => !part || part.startsWith('.'))) return
  if (!allowedPaths.some(pattern => posix.matchesGlob(key, pattern))) return
  const file = resolve(root, key)
  if (!existsSync(file) || !realpathSync(file).startsWith(root + sep) || !statSync(file).isFile()) return
  return key
}

function write(key, contents) {
  const file = join(destination, key)
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, contents)
}

function publish(key) {
  if (published.has(key)) return
  published.add(key)
  const bytes = readFileSync(join(root, key))
  write(key, bytes)
  if (key.endsWith('.md')) {
    const env = { key, headings: new Map() }
    const tokens = md.parse(bytes.toString('utf8'), env)
    write('_pages/' + key + '.html', md.renderer.render(tokens, md.options, env))
    const sections = [{ title: '', anchor: '', text: '' }]
    for (const [index, token] of tokens.entries()) {
      if (token.type === 'heading_open') {
        sections.push({ title: tokens[index + 1].content, anchor: token.attrGet('id'), text: '' })
      } else if (token.type === 'inline' && tokens[index - 1]?.type !== 'heading_open') {
        sections.at(-1).text += ' ' + (token.children || []).map(child => child.content).join('')
      } else if (token.type === 'fence') {
        sections.at(-1).text += ' ' + token.content
      }
    }
    searchIndex[key] = sections.filter(section => section.title || section.text.trim())
  } else if (key.endsWith('.openapi.json')) {
    const spec = JSON.parse(bytes)
    searchIndex[key] = Object.entries(spec.paths).flatMap(([path, methods]) =>
      Object.entries(methods).filter(([, op]) => op.responses).map(([method, op]) => ({
        title: method.toUpperCase() + ' ' + path, anchor: op.operationId || method + '-' + path,
        summary: op.summary,
        text: [op.operationId, op.summary, op.description, ...(op.tags || []),
          ...Object.values(op.responses).map(response => response.description)].filter(Boolean).join(' '),
      })))
  } else if (key.endsWith('.mmd')) {
    searchIndex[key] = [{ title: '', anchor: '', text: Array.from(bytes.toString().matchAll(/"([^"\n]+)"/g), match => match[1]).join(' ') }]
  }
}

function address(href, key, image = false) {
  const url = new URL(href, new URL('/' + key, origin))
  if (url.origin !== origin) return ['https:', 'http:', 'mailto:'].includes(url.protocol) ? url.href : null
  if (url.pathname === '/') return url.pathname + url.search + url.hash
  if (href.startsWith('#')) return href
  const target = localFile(url)
  if (!target) return null
  publish(target)
  if (!image && /\.(md|mmd|openapi\.json)$/i.test(target)) return '/?doc=' + encodeURIComponent(target) + url.hash
  return url.pathname + url.hash
}

md.renderer.rules.link_open = (tokens, index, options, env, renderer) => {
  const token = tokens[index]
  const href = token.attrGet('href')
  const link = address(href, env.key)
  if (link !== null) token.attrSet('href', link)
  else token.attrs = [['title', 'Repository file: ' + href], ['class', 'source-reference']]
  return renderer.renderToken(tokens, index, options)
}
const renderImage = md.renderer.rules.image
md.renderer.rules.image = (tokens, index, options, env, renderer) => {
  const token = tokens[index]
  const src = address(token.attrGet('src'), env.key, true)
  if (!src) return md.utils.escapeHtml(token.content)
  token.attrSet('src', src)
  return renderImage(tokens, index, options, env, renderer)
}
md.renderer.rules.heading_open = (tokens, index, options, env, renderer) => {
  const slug = tokens[index + 1].content.toLowerCase().replace(/[^\p{L}\p{N} _-]/gu, '').replaceAll(' ', '-')
  const count = env.headings.get(slug) || 0
  env.headings.set(slug, count + 1)
  tokens[index].attrSet('id', count ? slug + '-' + count : slug)
  return renderer.renderToken(tokens, index, options)
}
const renderFence = md.renderer.rules.fence
md.renderer.rules.fence = (tokens, index, ...args) => tokens[index].info.trim() === 'mermaid'
  ? '<pre class="mermaid">' + md.utils.escapeHtml(tokens[index].content) + '</pre>'
  : renderFence(tokens, index, ...args)

// Rebuild the generated public directory so removed documents stop being served.
rmSync(destination, { recursive: true, force: true })
function asset(source, target) {
  const file = join(destination, 'assets', target)
  mkdirSync(dirname(file), { recursive: true })
  copyFileSync(join(here, 'node_modules', source), file)
}
asset('mermaid/dist/mermaid.min.js', 'mermaid.min.js')
asset('mermaid/LICENSE', 'Mermaid-LICENSE')
asset('@fontsource-variable/inter/files/inter-latin-wght-normal.woff2', 'inter-latin-wght-normal.woff2')
asset('@fontsource-variable/inter/LICENSE', 'Inter-LICENSE')
asset('lucide-static/LICENSE', 'icons/LICENSE')
for (const name of ['book-open', 'menu', 'search', 'copy', 'check', 'layers', 'code-xml', 'file-text', 'workflow', 'download']) {
  asset('lucide-static/icons/' + name + '.svg', 'icons/' + name + '.svg')
}
publish('docs/catalog.json')
for (const entry of [...catalog.application, ...Object.values(catalog.services).flat()]) {
  const key = localFile(new URL(entry.href, origin + '/docs/catalog.json'))
  if (!key) throw new Error('Missing catalog document in the Docker build context: ' + entry.href)
  publish(key)
}
console.log('Published ' + published.size + ' documentation files.')
write('assets/search-index.json', JSON.stringify(searchIndex))
const serviceDetails = {}
const designIndex = readFileSync(join(root, 'docs/service-design/README.md'), 'utf8')
for (const line of designIndex.split(/\r?\n/)) {
  const service = line.match(/services\/([^/]+)\/_design\//)?.[1]
  const columns = line.split('|').map(cell => cell.trim())
  if (service && columns.length === 7) serviceDetails[service] = columns[4]
}
serviceDetails.authorization = 'Policy decisions for protected service operations'
write('assets/service-details.json', JSON.stringify(serviceDetails))
