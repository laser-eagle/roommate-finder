let traceRequest = 0
const traceClock = new Intl.DateTimeFormat(undefined, {
  hour: '2-digit', minute: '2-digit', second: '2-digit', fractionalSecondDigits: 3, hour12: false,
})

function clearTraces() {
  traceRequest++
  $('trace-rows').replaceChildren()
  $('trace-events').replaceChildren()
  $('trace-status').textContent = ''
  $('timeline-id').textContent = ''
  $('trace-id').value = ''
}

function httpResult(entry) {
  if (entry.status != null) return 'HTTP ' + entry.status
  return entry.outcome === 'aborted' ? 'Aborted' : 'No completion recorded'
}

function traceResultBadge(text, problem) {
  return node('span', text, problem ? 'badge security-ban' : 'badge')
}

function renderRecentTraces(requests) {
  for (const request of requests) {
    const link = node('a', [request.method, request.route].filter(Boolean).join(' ') || 'Service request', 'source-link')
    link.href = '#' + request.traceId
    const cell = node('div', undefined, 'trace-request')
    cell.append(link, node('code', request.traceId), node('small', request.source || 'Service logs', 'muted'))
    row($('trace-rows'), [cell, new Date(request.timestamp).toLocaleString(),
      traceResultBadge(httpResult(request), request.status >= 400 || request.outcome === 'aborted'),
      request.durationMs == null ? '—' : request.durationMs + ' ms', request.services.join(', ')])
  }
  if (!requests.length) emptyTable($('trace-rows'), 5, 'No trace events in the recent service logs.')
}

function renderTraceEvents(events) {
  const start = Date.parse(events[0].timestamp)
  for (const event of events) {
    const item = node('li')
    const time = node('time', traceClock.format(new Date(event.timestamp)))
    time.dateTime = event.timestamp
    const clock = node('div', undefined, 'trace-clock')
    clock.append(time, node('small', '+' + (Date.parse(event.timestamp) - start) + ' ms'))
    const body = node('div')
    const heading = node('div', undefined, 'trace-event-heading')
    heading.append(node('strong', event.service))
    let description
    switch (event.event) {
      case 'service.call.signed':
        description = 'Signed a call to ' + event.audience
        break
      case 'service.call.verified':
        description = 'Verified a call from ' + event.caller + ' · Origin ' + event.origin
        break
      case 'policy.evaluated':
        heading.append(traceResultBadge(event.outcome, event.outcome === 'deny'))
        description = event.resource + ' / ' + event.action + ' · ' + (event.rule || 'No matching rule') +
          ' · Role ' + event.role + ' · Caller ' + event.caller + ' · Origin ' + event.origin
        break
      case 'http.request.completed':
        heading.append(traceResultBadge(httpResult(event), event.status >= 400 || event.outcome === 'aborted'))
        description = [event.method, event.route].filter(Boolean).join(' ') + ' · ' + event.durationMs + ' ms'
        break
    }
    body.append(heading, node('p', description, 'muted'))
    item.append(clock, body)
    $('trace-events').append(item)
  }
}

async function refreshTraces() {
  if ($('workspace').hidden) return
  const id = location.hash.slice(1).toLowerCase()
  clearTraces()
  const request = traceRequest
  $('trace-recent').hidden = Boolean(id)
  $('trace-detail').hidden = !id
  $('trace-id').value = id
  $('timeline-id').textContent = id
  if (id && !/^[0-9a-f]{32}$/.test(id)) {
    $('trace-status').textContent = 'Enter a 32-character hexadecimal trace ID.'
    return
  }
  $('trace-status').textContent = 'Loading traces…'
  try {
    const data = await api(id ? '/api/traces/' + id : '/api/traces')
    if (request !== traceRequest) return
    if (id) renderTraceEvents(data.events)
    else renderRecentTraces(data.requests)
    const count = id ? data.source + ' · ' + data.events.length + ' events' : data.requests.length + ' recent requests'
    $('trace-status').textContent = count + ' in the recent log window.' +
      (data.partial ? ' Some service log data is unavailable or truncated.' : '')
  } catch (error) {
    if (request === traceRequest) $('trace-status').textContent = error.message
  }
}

if (isTracesPage) {
  document.title = 'Request traces · ' + document.body.dataset.environment + ' · Roommate Finder'
  $('traces-page').hidden = false
  $('trace-refresh').addEventListener('click', refreshTraces)
  window.addEventListener('hashchange', refreshTraces)
  $('trace-search').addEventListener('submit', event => {
    event.preventDefault()
    const id = $('trace-id').value.trim().toLowerCase()
    if (location.hash === '#' + id) refreshTraces()
    else location.hash = id
  })
}
