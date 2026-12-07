import { $, escape, groups, groupUrl, icon, label, paths, serviceUrl } from './library.js'

const glyphs = { all: 'book', guides: 'file', api: 'code' }

function relatedLinks(entries, key) {
  return '<ul class="nav-children">' + entries.map(item =>
    '<li><a href="' + escape(item.href) + '"' + (item.key === key ? ' aria-current="page"' : '') + '>' +
    escape(item.title) + '</a></li>').join('') + '</ul>'
}

export function installSidebar(items) {
  const nav = $('#library-nav')
  const drawer = $('#nav-drawer')
  const menu = $('#open-nav')
  const compact = matchMedia('(max-width: 540px)')
  const services = [...new Set(items.map(item => item.service).filter(Boolean))].sort()
  const guides = [paths.setup, paths.registration, paths.policies, paths.ownership, paths.data, paths.databases]
    .map(key => items.find(item => item.key === key)).filter(Boolean)

  function revealSelection() {
    const active = nav.querySelector('[aria-current="page"]')
    if (!active || compact.matches && !drawer.open) return
    const pane = compact.matches ? drawer : $('#desktop-nav')
    const bounds = pane.getBoundingClientRect()
    const row = active.getBoundingClientRect()
    if (row.top < bounds.top) pane.scrollTop += row.top - bounds.top - 12
    else if (row.bottom > bounds.bottom) pane.scrollTop += row.bottom - bounds.bottom + 12
  }
  function positionNav() {
    if (drawer.open) drawer.close()
    const container = compact.matches ? drawer : $('#desktop-nav')
    container.append(nav)
  }
  positionNav()
  compact.addEventListener('change', positionNav)
  menu.addEventListener('click', () => {
    drawer.showModal()
    revealSelection()
  })
  $('#close-nav').addEventListener('click', () => drawer.close())
  drawer.addEventListener('click', event => {
    if (event.target.closest('a') && !event.ctrlKey && !event.metaKey && !event.shiftKey) drawer.close()
    else if (event.target === drawer && event.clientX > drawer.getBoundingClientRect().right) drawer.close()
  })

  return function select(group, service, key) {
    const item = items.find(entry => entry.key === key)
    const owner = service || item?.service
    $('#tabs').innerHTML = Object.entries(glyphs).map(([id, glyph]) => {
      const current = id === group
      const section = '<a href="' + groupUrl(id) + '"' + (current ? ' class="nav-section-active"' : '') +
        (current && !key ? ' aria-current="page"' : '') + '>' + icon(glyph) + groups[id] + '</a>'
      if (id !== 'guides' || !item || owner) return section
      return section + relatedLinks(guides.includes(item) ? guides : [...guides, item], key)
    }).join('')
    const directory = $('#services-link')
    if (group === 'services' && !owner && !key) directory.setAttribute('aria-current', 'page')
    else directory.removeAttribute('aria-current')
    $('#service-tree').innerHTML = services.map(name => {
      const selected = name === owner
      const children = selected ? relatedLinks(items.filter(entry => entry.service === name), key) : ''
      return '<li><a href="' + serviceUrl(name) + '"' + (selected && !key ? ' aria-current="page"' : '') +
        (selected ? ' class="nav-parent"' : '') + '>' + escape(label(name)) + '</a>' + children + '</li>'
    }).join('')
    revealSelection()
  }
}
