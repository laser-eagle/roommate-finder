const isSecurityPage = location.pathname === '/admin/security'
const securityPageSize = 40
const securityLabels = {
  ban: 'New ban', restore: 'Restored ban', unban: 'Unban', failure: 'Failed attempt', service: 'Service activity',
}
let securityActivity = null
let securityPage = 0
let securityRequest = null
let sourceRequest = null
let uriRequest = null
let webActivity = null
let webPage = 0
let webRequest = null
const regionNames = new Intl.DisplayNames(navigator.languages, { type: 'region' })
const webBytes = new Intl.NumberFormat(navigator.languages, { style: 'unit', unit: 'byte', unitDisplay: 'narrow' })
const securityClock = new Intl.DateTimeFormat(navigator.languages, {
  year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
  second: '2-digit', timeZoneName: 'short',
})

$('developer-page').hidden = isSecurityPage || isTracesPage
$('security-page').hidden = !isSecurityPage
$(isTracesPage ? 'traces-link' : isSecurityPage ? 'security-link' : 'developer-link').setAttribute('aria-current', 'page')
if (isSecurityPage) document.title = 'Security activity · Testing/Staging · Roommate Finder'

const securityWarning = (event) => ['WARNING', 'ERROR', 'CRITICAL'].includes(event.level)
const securityReview = (event) => event.kind === 'ban' || event.repeated

function sourceLocation(source) {
  return securityActivity?.locations?.[source] ?? { country: securityActivity?.countries?.[source] }
}

function placeLabel(details = {}) {
  const country = /^[A-Z]{2}$/.test(details.country ?? '') ? regionNames.of(details.country) : null
  const parts = [details.city, details.region, country].filter(Boolean)
  return [...new Set(parts)].join(', ') || 'Location unavailable'
}

function networkLabel(details = {}) {
  return [details.network, details.asn ? `AS${details.asn}` : null].filter(Boolean).join(' · ')
}

function securityTime(at) {
  if (!at) return '—'
  const instant = new Date(at)
  if (!Number.isFinite(instant.getTime())) return '—'
  const time = node('time', securityClock.format(instant))
  time.dateTime = at
  time.title = instant.toISOString()
  return time
}

function sourceCell(event, details = sourceLocation(event.source)) {
  if (!event.source) return '—'
  const cell = node('div', undefined, 'source-cell')
  const address = event.at ? node('button', event.source, 'source-link') : node('span', event.source)
  if (event.at) {
    address.type = 'button'
    address.setAttribute('aria-label', `Review activity for ${event.source}`)
    address.addEventListener('click', () => openSourceReview(event, details))
  }
  const location = node('span', placeLabel(details), 'muted')
  location.title = 'Approximate location of the IP address'
  cell.append(address, location)
  const network = networkLabel(details)
  if (network) cell.append(node('span', network, 'muted source-network'))
  return cell
}

function requestFields(entry) {
  const target = node('div', undefined, 'request-target')
  const label = entry.method ? [entry.method, entry.path].filter(Boolean).join(' ') : 'Request line unavailable'
  if (entry.request_id) {
    const button = node('button', label, 'request-uri-trigger')
    button.type = 'button'
    button.title = 'View full request URI'
    button.setAttribute('aria-label', `${label}. View full request URI`)
    button.addEventListener('click', () => openRequestUri(entry))
    target.append(button)
  } else {
    target.append(node('strong', label))
  }
  if (entry.protocol) target.append(node('div', entry.protocol, 'muted'))
  return [entry.service, target, node('span', String(entry.status), `badge security-event${entry.status >= 400 ? ' security-warning' : ''}`),
    entry.bytes == null ? '—' : webBytes.format(entry.bytes), node('span', entry.client ?? '—', 'web-client')]
}

function clearRequestUri() {
  uriRequest = null
  $('request-uri-status').textContent = ''
  $('request-uri-context').textContent = ''
  $('request-uri-value').value = ''
  $('request-uri-content').hidden = true
}

async function openRequestUri(entry) {
  const dialog = $('request-uri')
  clearRequestUri()
  const request = {}
  uriRequest = request
  $('request-uri-context').append(entry.method, ' · ', securityTime(entry.at))
  $('request-uri-status').textContent = 'Loading request URI…'
  dialog.showModal()
  try {
    const data = await api('/api/vpn/action', { op: 'security-request-uri', id: entry.request_id })
    if (uriRequest !== request || !dialog.open) return
    $('request-uri-value').value = data.uri
    $('request-uri-status').textContent = data.masked ? 'Credential values were masked.' : ''
    $('request-uri-content').hidden = false
  } catch (error) {
    if (uriRequest === request && dialog.open) $('request-uri-status').textContent = error.message
  }
}

$('request-uri-close').addEventListener('click', () => $('request-uri').close())
$('request-uri').addEventListener('close', () => { if (!$('request-uri').open) clearRequestUri() })
$('request-uri-select').addEventListener('click', () => {
  const field = $('request-uri-value')
  field.focus()
  field.select()
})

function clearSourceReview() {
  sourceRequest = null
  $('source-heading').textContent = 'Source activity'
  $('source-context').textContent = ''
  $('source-status').textContent = ''
  $('source-results').hidden = true
  $('source-auth').replaceChildren()
  $('source-web').replaceChildren()
}

async function openSourceReview(event, details) {
  const dialog = $('source-review')
  clearSourceReview()
  const request = {}
  sourceRequest = request
  $('source-heading').textContent = event.source
  const network = networkLabel(details)
  $('source-context').append(placeLabel(details), ' · ', ...(network ? [network, ' · '] : []), securityTime(event.at))
  $('source-status').textContent = 'Loading activity…'
  dialog.showModal()
  try {
    const data = await api('/api/vpn/action', { op: 'fail2ban-source', source: event.source, at: event.at })
    if (sourceRequest !== request || !dialog.open) return
    const auth = $('source-auth')
    for (const entry of data.auth) {
      const method = [entry.method, entry.key_type].filter(Boolean).join(' · ')
      row(auth, [securityTime(entry.at), entry.service, entry.outcome, entry.username ?? '—',
        method || '—', entry.port ?? '—'])
    }
    const web = $('source-web')
    for (const entry of data.requests) {
      row(web, [securityTime(entry.at), ...requestFields(entry)])
    }
    if (!data.auth.length) emptyTable(auth, 6, 'No matching authentication records in the available logs.')
    if (!data.requests.length) emptyTable(web, 6, 'No matching web requests in the available logs.')
    $('source-status').textContent = data.limited ? 'Some logs or results exceed the review limit.' : ''
    $('source-results').hidden = false
  } catch {
    if (sourceRequest === request && dialog.open) $('source-status').textContent = 'Source activity is unavailable. Close this view and try again.'
  }
}

$('source-close').addEventListener('click', () => $('source-review').close())
$('source-review').addEventListener('close', () => { if (!$('source-review').open) clearSourceReview() })

function clearSecurityActivity() {
  $('request-uri').close()
  clearRequestUri()
  $('source-review').close()
  clearSourceReview()
  securityActivity = null
  securityPage = 0
  securityRequest = null
  webActivity = null
  webPage = 0
  webRequest = null
  $('security-refresh').disabled = false
  $('security-search').value = ''
  $('security-kind').value = ''
  $('security-jail').replaceChildren(new Option('All jails', ''))
  $('security-events').replaceChildren()
  $('security-status').textContent = ''
  $('security-newer').disabled = true
  $('security-older').disabled = true
  $('web-search').value = ''
  $('web-status-filter').value = ''
  $('web-service').value = ''
  $('web-requests-rows').replaceChildren()
  $('web-status').textContent = ''
  $('web-newer').disabled = true
  $('web-older').disabled = true
  for (const id of ['ban', 'failure', 'source', 'warning']) $('security-' + id + '-count').textContent = '—'
}

function renderSecurityActivity() {
  if (!securityActivity) return
  const { events, limited } = securityActivity
  const search = $('security-search').value.trim().toLowerCase()
  const jail = $('security-jail').value
  const kind = $('security-kind').value
  const filtered = events.filter((event) => {
    const matchesKind = kind === 'review' ? securityReview(event)
      : kind === 'warning' ? securityWarning(event)
      : kind === 'service' ? event.kind === 'service' && !securityWarning(event)
      : !kind || event.kind === kind
    return matchesKind && (!jail || event.jail === jail) &&
      (!search || [event.message, event.source, event.jail, event.component, event.level, event.time,
        event.source ? placeLabel(sourceLocation(event.source)) : null,
        event.source ? networkLabel(sourceLocation(event.source)) : null]
        .some((value) => value?.toLowerCase().includes(search)))
  })
  securityPage = Math.min(securityPage, Math.max(0, Math.ceil(filtered.length / securityPageSize) - 1))
  const offset = securityPage * securityPageSize
  const displayed = filtered.slice(offset, offset + securityPageSize)
  const target = $('security-events')
  target.replaceChildren()
  for (const event of displayed) {
    const label = event.repeated ? 'Repeated failure' : securityWarning(event) ? event.level : securityLabels[event.kind]
    const emphasis = event.kind === 'ban' ? ' security-ban' : event.repeated || securityWarning(event) ? ' security-warning' : ''
    row(target, [securityTime(event.at), node('span', label, 'badge security-event' + emphasis),
      event.jail ?? '—', sourceCell(event), event.message])
  }
  if (!displayed.length) emptyTable(target, 5, events.length ? 'No events match these filters.' : 'The Fail2ban log is empty.')
  const shown = displayed.length ? `${offset + 1}–${offset + displayed.length} of ${filtered.length} matching` : '0 matching'
  $('security-status').textContent = `${shown} · ${events.length} loaded${limited ? ' · Recent entries only' : ''}`
  $('security-newer').disabled = offset === 0
  $('security-older').disabled = offset + displayed.length >= filtered.length
}

async function refreshSecurityActivity() {
  if (securityRequest || $('workspace').hidden) return
  const request = {}
  securityRequest = request
  updateSecurityRefresh()
  $('notice').hidden = true
  if (!securityActivity) $('security-status').textContent = 'Loading Fail2ban events…'
  try {
    const data = await api('/api/vpn/security')
    if (securityRequest !== request) return
    securityActivity = data
    const { events } = data
    const selected = $('security-jail').value
    const jails = [...new Set(events.map((event) => event.jail).filter(Boolean))].sort()
    $('security-jail').replaceChildren(new Option('All jails', ''), ...jails.map((jail) => new Option(jail, jail)))
    $('security-jail').value = jails.includes(selected) ? selected : ''
    $('security-ban-count').textContent = events.filter((event) => event.kind === 'ban').length
    $('security-failure-count').textContent = events.filter((event) => event.kind === 'failure').length
    $('security-source-count').textContent = new Set(events.filter((event) => event.repeated).map((event) => event.source)).size
    $('security-warning-count').textContent = events.filter(securityWarning).length
    renderSecurityActivity()
  } catch (error) {
    if (securityRequest !== request) return
    if (!securityActivity) $('security-status').textContent = 'The log could not be loaded.'
    notify(securityActivity ? 'Refresh failed. The dashboard shows the last successful update.' : error.message, true)
  } finally {
    if (securityRequest === request) {
      securityRequest = null
      updateSecurityRefresh()
    }
  }
}

function webView() {
  return location.hash === '#web-requests'
}

function updateSecurityRefresh() {
  $('security-refresh').disabled = Boolean(webView() ? webRequest : securityRequest)
}

function renderWebActivity() {
  if (!webActivity) return
  const { requests, locations, limited, captured_at: capturedAt } = webActivity
  const search = $('web-search').value.trim().toLowerCase()
  const status = $('web-status-filter').value
  const service = $('web-service').value
  const filtered = requests.filter((entry) => {
    const details = locations[entry.source]
    return (!status || String(entry.status).startsWith(status)) && (!service || entry.service === service) &&
      (!search || [entry.source, entry.path, entry.method, entry.client, entry.service, String(entry.status),
        placeLabel(details), networkLabel(details)].some((value) => value?.toLowerCase().includes(search)))
  })
  webPage = Math.min(webPage, Math.max(0, Math.ceil(filtered.length / securityPageSize) - 1))
  const offset = webPage * securityPageSize
  const displayed = filtered.slice(offset, offset + securityPageSize)
  const target = $('web-requests-rows')
  target.replaceChildren()
  for (const entry of displayed) {
    row(target, [securityTime(entry.at), sourceCell(entry, locations[entry.source] ?? {}), ...requestFields(entry)])
  }
  if (!displayed.length) emptyTable(target, 7, requests.length ? 'No requests match these filters.' : 'The web request log is empty.')
  const shown = displayed.length ? `${offset + 1}–${offset + displayed.length} of ${filtered.length} matching` : '0 matching'
  $('web-status').replaceChildren(`${shown} · ${requests.length} loaded${limited ? ' · Recent entries only' : ''} · Updated `,
    securityTime(capturedAt))
  $('web-newer').disabled = offset === 0
  $('web-older').disabled = offset + displayed.length >= filtered.length
}

async function refreshWebActivity() {
  if (webRequest || $('workspace').hidden) return
  const request = {}
  webRequest = request
  updateSecurityRefresh()
  $('notice').hidden = true
  if (!webActivity) $('web-status').textContent = 'Loading web requests…'
  try {
    const data = await api('/api/vpn/security/requests')
    if (webRequest !== request) return
    webActivity = data
    renderWebActivity()
  } catch (error) {
    if (webRequest !== request) return
    if (!webActivity) $('web-status').textContent = 'The web request log could not be loaded.'
    if (webView()) notify(webActivity ? 'Refresh failed. The dashboard shows the last successful update.' : error.message, true)
  } finally {
    if (webRequest === request) {
      webRequest = null
      updateSecurityRefresh()
    }
  }
}

function refreshSecurityView() {
  const web = webView()
  $('security-event-view').hidden = web
  $('security-web-view').hidden = !web
  $('security-events-link').setAttribute('aria-current', web ? 'false' : 'page')
  $('security-web-link').setAttribute('aria-current', web ? 'page' : 'false')
  updateSecurityRefresh()
  return web ? refreshWebActivity() : refreshSecurityActivity()
}

for (const id of ['security-search', 'security-jail', 'security-kind']) {
  $(id).addEventListener(id === 'security-search' ? 'input' : 'change', () => {
    securityPage = 0
    renderSecurityActivity()
  })
}
$('security-refresh').addEventListener('click', refreshSecurityView)
$('security-newer').addEventListener('click', () => { securityPage -= 1; renderSecurityActivity() })
$('security-older').addEventListener('click', () => { securityPage += 1; renderSecurityActivity() })
for (const id of ['web-search', 'web-status-filter', 'web-service']) {
  $(id).addEventListener(id === 'web-search' ? 'input' : 'change', () => { webPage = 0; renderWebActivity() })
}
$('web-newer').addEventListener('click', () => { webPage -= 1; renderWebActivity() })
$('web-older').addEventListener('click', () => { webPage += 1; renderWebActivity() })
if (isSecurityPage) window.addEventListener('hashchange', refreshSecurityView)
