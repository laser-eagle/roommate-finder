import { $, escape, docUrl, icon, docIcon, paths, label, fetchOk } from './library.js'

export function installSearch(items) {
  const dialog = $('#search-dialog')
  const input = $('#query')
  const results = $('#search-results')
  let index = {}
  let loading
  let message = ''
  function result(item, section, query = '') {
    const text = (section?.summary || section?.text || '').replace(/\s+/g, ' ').trim()
    const at = Math.max(0, text.toLowerCase().indexOf(query.toLowerCase()) - 50)
    const snippet = text.slice(at, at + 130)
    const title = section?.title && section.title.toLowerCase() !== item.title.toLowerCase() ? section.title : item.title
    const href = section?.anchor ? docUrl(item.key, section.anchor) : item.href
    return '<a class="hit" href="' + escape(href) + '">' + icon(docIcon(item)) + '<span><small>' +
      escape([item.service ? label(item.service) : 'Application', item.title].join(' / ')) +
      '</small><strong>' + escape(title) + '</strong>' + (snippet ? '<span>' + (at ? '…' : '') +
      escape(snippet) + (text.length > at + 130 ? '…' : '') + '</span>' : '') + '</span></a>'
  }
  function render() {
    const query = input.value.trim().toLowerCase()
    if (!query) {
      results.innerHTML = '<h2>Quick links</h2>' + [paths.setup,paths.registration,paths.decisions].map(key =>
        items.find(item => item.key === key)).filter(Boolean).map(item => result(item)).join('')
      return
    }
    const terms = query.split(/\s+/)
    const matches = []
    for (const item of items) {
      const name = item.title.toLowerCase()
      const file = (item.key + ' ' + item.type + ' ' + item.service).toLowerCase()
      const candidates = [{ title:'', text:'', anchor:'' }, ...(index[item.key] || [])]
      const best = []
      for (const section of candidates) {
        const heading = section.title.toLowerCase()
        const body = section.text.toLowerCase()
        const all = [name, file, heading, body].join(' ')
        if (!terms.every(term => all.includes(term))) continue
        const score = (name === query ? 110 : 0) + (heading.includes(query) ? 70 : 0) +
          (name.includes(query) ? 45 : 0) + (body.includes(query) ? 28 : 0) +
          terms.reduce((n, term) => n + (heading.includes(term) ? 9 : body.includes(term) ? 2 : 0), 0) +
          (!section.anchor ? 4 : 0) + (item.type === 'OpenAPI' && heading.startsWith(terms[0] + ' ') ? 8 : 0)
        best.push({item, section, score})
      }
      matches.push(...best.sort((a,b) => b.score - a.score).slice(0,2))
    }
    matches.sort((a,b) => b.score - a.score || a.item.title.localeCompare(b.item.title))
    const output = matches.slice(0,20)
    results.innerHTML = message + (output.length ? '<h2>Search results</h2>' + output.map(hit => result(hit.item, hit.section, query)).join('') :
      '<p class="empty">No matches for <strong>' + escape(query) + '</strong>. Try an endpoint, command, or service name.</p>')
  }
  function open(query = '') {
    if ($('#nav-drawer').open) $('#nav-drawer').close()
    if (!dialog.open) dialog.showModal()
    input.value = query
    input.focus()
    render()
    if (!loading) {
      loading = fetchOk('/assets/search-index.json').then(response => response.json()).then(data => {
        index = data
        message = ''
      }).catch(() => { loading = null; message = '<p>Section search is unavailable. Showing title and path matches.</p>' })
        .finally(() => { if (dialog.open) render() })
    }
  }
  $('#open-search').addEventListener('click', () => open())
  $('#close-search').addEventListener('click', () => dialog.close())
  input.addEventListener('input', render)
  dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close() })
  dialog.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      event.preventDefault()
      dialog.close()
      return
    }
    const links = [...results.querySelectorAll('a')]
    if (!links.length) return
    if (event.key === 'Enter' && event.target === input) { event.preventDefault(); links[0].click() }
    if (!['ArrowUp','ArrowDown'].includes(event.key)) return
    event.preventDefault()
    const at = links.indexOf(document.activeElement)
    if (event.key === 'ArrowUp' && at <= 0) input.focus()
    else links[(at + (event.key === 'ArrowUp' ? -1 : 1) + links.length) % links.length].focus()
  })
  document.addEventListener('keydown', event => {
    if ((event.key.toLowerCase() === 'k' && (event.metaKey || event.ctrlKey)) ||
        (event.key === '/' && !event.ctrlKey && !event.metaKey && !event.target.closest('input,textarea,[contenteditable]'))) {
      event.preventDefault()
      open(input.value)
    }
  })
  return open
}
