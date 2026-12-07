import { escape, docUrl, icon, label, paths, serviceUrl } from './library.js'

const guides = [
  ['Run the application locally', paths.setup],
  ['Register an account', paths.registration],
  ['Check an authorization decision', paths.decisions],
  ['Find the owner of a resource', paths.ownership],
  ['Inspect service data models', paths.data],
]

function referenceList(title, links) {
  const expanded = matchMedia('(min-width: 1101px)').matches ? ' open' : ''
  return '<details class="reference-group"' + expanded + '><summary>' + title + '</summary><ul>' +
    links.map(([name, href]) => '<li><a href="' + escape(href) + '">' + escape(name) + '</a></li>').join('') + '</ul></details>'
}

export function showOverview(main, items, details, filter, replaceFilter) {
  const services = [...new Set(items.map(item => item.service).filter(Boolean))].sort((a, b) => a.localeCompare(b))
  const contracts = items.filter(item => item.type === 'OpenAPI')
  document.title = 'Engineering documentation · Roommate Finder'
  main.innerHTML = '<header class="index-heading"><h1>Engineering documentation</h1></header><div class="index-layout">' +
    '<section class="service-index" aria-labelledby="service-heading"><div class="index-toolbar">' +
    '<h2 id="service-heading">Service directory</h2><label class="filter">' + icon('search') +
    '<input type="search" aria-label="Filter services" placeholder="Filter services"></label></div>' +
    '<table><thead><tr><th scope="col">Service</th><th scope="col">Responsibility</th></tr></thead>' +
    '<tbody></tbody></table><p class="empty" role="status" hidden>No services match this filter.</p></section>' +
    '<aside class="reference-rail" aria-label="Documentation resources">' +
    referenceList('Developer guides', guides.map(([name, key]) => [name, docUrl(key)])) +
    referenceList('API contracts', contracts.map(item => [item.title, item.href])) + '</aside></div>'

  const input = main.querySelector('input')
  input.value = filter || ''
  function filterServices() {
    const query = input.value.trim().toLowerCase()
    const matches = services.filter(name => [name, label(name), details[name] || ''].join(' ').toLowerCase().includes(query))
    main.querySelector('tbody').innerHTML = matches.map(name =>
      '<tr><th scope="row"><a href="' + serviceUrl(name) + '">' + escape(label(name)) + '</a></th><td>' +
      escape(details[name] || '—') + '</td></tr>').join('')
    main.querySelector('[role="status"]').hidden = matches.length > 0
  }
  input.addEventListener('input', () => {
    replaceFilter('filter', input.value)
    filterServices()
  })
  filterServices()
}
