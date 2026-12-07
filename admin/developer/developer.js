const $ = id => document.getElementById(id)
const isTracesPage = location.pathname === '/admin/traces'
const node = (tag, text, className) => {
  const element = document.createElement(tag)
  if (text !== undefined) element.textContent = text
  if (className) element.className = className
  return element
}
function row(target, cells) {
  const result = node('tr')
  for (const value of cells) {
    const cell = node('td')
    cell.append(value instanceof Node ? value : document.createTextNode(String(value)))
    result.append(cell)
  }
  target.append(result)
}
function emptyTable(target, columns, message) {
  const cell = node('td', message, 'empty')
  cell.colSpan = columns
  const result = node('tr')
  result.append(cell)
  target.append(result)
}
async function api(path) {
  const response = await fetch(path, { cache: 'no-store', credentials: 'omit' })
  const data = await response.json()
  if (!response.ok) throw new Error(data.error || 'The request could not be completed.')
  return data
}
async function refreshServices() {
  $('service-refresh').disabled = true
  $('service-status').textContent = 'Checking local ports…'
  try {
    const data = await api('/api/local/services')
    $('service-rows').replaceChildren()
    for (const service of data.services) {
      const label = node(service.url ? 'a' : 'span', service.name)
      if (service.url) label.href = service.url
      row($('service-rows'), [label, '127.0.0.1:' + service.port,
        node('span', service.reachable ? 'Reachable' : 'Not reachable', 'badge')])
    }
    $('service-status').textContent = 'Updated ' + new Date().toLocaleTimeString() +
      ' · Port checks show reachability, not application health. Ports shown are the local defaults.'
  } catch (error) {
    $('service-rows').replaceChildren()
    $('service-status').textContent = error.message
  } finally { $('service-refresh').disabled = false }
}
$('services-page').hidden = isTracesPage
$(isTracesPage ? 'traces-link' : 'services-link').setAttribute('aria-current', 'page')
$('service-refresh').addEventListener('click', refreshServices)
window.addEventListener('DOMContentLoaded', () => {
  if (isTracesPage) refreshTraces()
  else refreshServices()
})
