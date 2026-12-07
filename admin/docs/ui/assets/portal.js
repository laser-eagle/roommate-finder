import { $, escape, icon, paths, label, groups, groupFor, docUrl, serviceUrl, documentRow,
  library, fetchOk } from './library.js'
import { installSearch } from './search.js'
import { showDocument } from './reader.js'
import { startRouter } from './router.js'
import { showOverview } from './overview.js'
import { installSidebar } from './sidebar.js'

const main = $('#main')
const guideTopics = {
  'Local development': [paths.setup, 'infrastructure/Development/SERVER.md', paths.databases, 'admin/README.md', 'README.md', 'tools/security/README.md'],
  'Accounts and identity': [paths.registration, paths.policies, paths.identifiers],
  'Architecture and storage': [paths.ownership, paths.data, 'packages/persistence/README.md', 'packages/persistence/runtime.md', 'docs/conceptual-data-table.md'],
}

const descriptions = {
  guides:'Setup instructions, design decisions, and operational guides for the application.',
  services:'Find a service by responsibility and open its implementation and storage guides.',
  api:'HTTP operations, request fields, and responses from the service-owned OpenAPI contracts.',
}
function directory(items, details, group, service, operations, query, replaceFilter) {
  const title = service ? label(service) : groups[group]
  const intro = service ? details[service] : descriptions[group]
  document.title = title + ' · Roommate Finder Docs'
  main.innerHTML = '<div class="directory"><div class="breadcrumb"><a href="/">Docs</a><span>/</span>' +
    (service ? '<a href="/?group=services">Services</a><span>/</span>' : '') + escape(title) + '</div><h1>' + escape(title) +
    '</h1>' + (intro ? '<p class="lead">' + escape(intro) + '</p>' : '') +
    '<label class="filter">' + icon('search') + '<input type="search" id="filter" aria-label="Filter this collection" placeholder="Filter this collection"></label><div id="list"></div></div>'
  const filter = $('#filter')
  filter.value = query || ''
  function paint() {
    const query = filter.value.toLowerCase().trim()
    const matches = words => words.toLowerCase().includes(query)
    const entries = items.filter(item => matches([item.title, item.key, item.service, item.type].join(' ')))
    const list = []
    const block = (heading, rows) => {
      if (rows.length) list.push((heading ? '<h2>' + heading + '</h2>' : '') + '<div class="resource-list">' + rows.join('') + '</div>')
    }
    if (service) {
      const owned = entries.filter(item => item.service === service)
      block('', owned.filter(item => item.type !== 'Flowchart').map(item => documentRow(item, item.type)))
      block('Flowcharts', owned.filter(item => item.type === 'Flowchart').map(item => documentRow(item)))
    } else if (group === 'services') {
      const names = [...new Set(items.map(item => item.service).filter(Boolean))]
      block('', names.filter(name => matches(name + ' ' + (details[name] || ''))).map(name =>
        '<a class="doc-row" href="' + serviceUrl(name) + '">' + icon('layers') + '<span><strong>' + escape(label(name)) +
        '</strong><small>' + escape(details[name] || '') + '</small></span></a>'))
    } else if (group === 'guides') {
      const curated = new Set(Object.values(guideTopics).flat())
      for (const [topic, keys] of Object.entries(guideTopics)) {
        block(topic, keys.map(key => entries.find(item => item.key === key)).filter(Boolean).map(item => documentRow(item)))
      }
      block('More application guides', entries.filter(item => !item.service && !curated.has(item.key)).map(item => documentRow(item, item.type)))
    } else if (group === 'api') {
      for (const item of items.filter(entry => entry.type === 'OpenAPI')) {
        const routes = (operations[item.key] || []).filter(op => matches(item.title + ' ' + op.title + ' ' + op.text))
        if (!routes.length) continue
        list.push('<h2><a class="api-title" href="' + item.href + '">' + escape(item.title) + '</a></h2><div class="resource-list">' +
          routes.map(op => {
            const [method, path] = op.title.split(' ')
            return '<a class="doc-row endpoint-row" href="' + docUrl(item.key, op.anchor) + '"><span class="method">' +
              escape(method) + '</span><span><code>' + escape(path) + '</code>' +
              (op.summary ? '<small>' + escape(op.summary) + '</small>' : '') + '</span></a>'
          }).join('') + '</div>')
      }
    }
    $('#list').innerHTML = list.join('') || '<p role="status">No matching documents.</p>'
  }
  filter.addEventListener('input', () => {
    replaceFilter('q', filter.value)
    paint()
  })
  paint()
}

async function start() {
  const [items, details] = await Promise.all([
    library(),
    fetchOk('/assets/service-details.json').then(response => response.json()),
  ])
  const search = installSearch(items)
  const select = installSidebar(items)

  await startRouter(main, async (params, signal, replaceFilter) => {
    const key = params.get('doc')
    const service = params.get('service')
    const group = key ? groupFor(items.find(item => item.key === key)) :
      service ? 'services' : params.get('group') || 'all'
    select(group, service, key)
    if (key) await showDocument(key, items, signal)
    else if (service || group !== 'all' && Object.hasOwn(groups, group)) {
      const operations = group === 'api' ? await (await fetchOk('/assets/search-index.json', signal)).json() : {}
      if (!signal.aborted) directory(items, details, group, service, operations, params.get('q'), replaceFilter)
    } else {
      showOverview(main, items, details, params.get('filter'), replaceFilter)
      if (params.get('q')) search(params.get('q'))
    }
  })
}

start().catch(() => {
  main.innerHTML = '<h1>Documentation unavailable</h1><p>The catalog could not be loaded. <a href="/">Reload the documentation index</a>.</p>'
})
