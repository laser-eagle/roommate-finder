const $ = (id) => document.getElementById(id)
const isTracesPage = location.pathname === '/admin/traces'
let busy = false
let latest = null
const date = (value) => new Date(value * 1000).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })
const node = (tag, text, className) => {
  const element = document.createElement(tag)
  if (text !== undefined) element.textContent = text
  if (className) element.className = className
  return element
}
function notify(message, error = false) {
  $('notice').textContent = message
  $('notice').className = error ? 'notice error' : 'notice'
  $('notice').hidden = false
}
async function api(path, payload) {
  const response = await fetch(path, {
    method: payload ? 'POST' : 'GET', credentials: 'same-origin', cache: 'no-store',
    headers: payload ? { 'Content-Type': 'application/json', 'X-Requested-With': 'RoommateAdmin' } : {},
    body: payload ? JSON.stringify(payload) : undefined,
  })
  if (response.status === 401 || response.status === 403) {
    showAccessRequired()
    throw new Error('Administration access is required on this VPN device.')
  }
  const data = await response.json()
  if (!response.ok) throw new Error(data.error || 'The request could not be completed.')
  return data
}
function action(label, op, fields, danger = false) {
  const button = node('button', label, `button compact${danger ? ' danger' : ''}`)
  button.type = 'button'
  button.disabled = busy
  button.addEventListener('click', async () => {
    if (danger && !window.confirm(op === 'disable-email'
      ? `Disable ${fields.email}? This revokes their available tokens and enrolled devices.`
      : 'Revoke this access?')) return
    await mutate(async () => api('/api/vpn/action', { op, ...fields }))
  })
  return button
}
function emptyTable(target, columns, message) {
  const row = node('tr')
  const cell = node('td', message, 'empty')
  cell.colSpan = columns
  row.append(cell)
  target.append(row)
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
function actions(...buttons) {
  const wrapper = node('div', undefined, 'actions')
  wrapper.append(...buttons)
  return wrapper
}
function render(data) {
  latest = data
  const available = data.tokens.filter((token) => token.status === 'available')
  $('count-emails').textContent = data.emails.filter((email) => email.enabled).length
  $('count-tokens').textContent = available.length
  $('count-requests').textContent = data.requests.length
  $('count-devices').textContent = data.devices.filter((device) => !device.revoked).length
  $('requests-badge').textContent = `${data.requests.length} pending`
  $('delivery').className = data.delivery.enabled ? 'delivery ready' : 'delivery'
  $('delivery').textContent = data.delivery.enabled
    ? `Email delivery is enabled · ${data.delivery.sender}`
    : `Email delivery is awaiting domain setup · ${data.delivery.sender}. Tokens can be prepared, but queued emails will wait.`
  $('requests').replaceChildren()
  if (!data.requests.length) $('requests').append(node('p', 'No requests need approval.', 'empty'))
  for (const request of data.requests) {
    const item = node('div', undefined, 'request-row')
    const identity = node('div')
    identity.append(node('strong', request.email), node('small', `Requested ${date(request.created)}`))
    item.append(identity, actions(action('Approve & email', 'approve-request', { id: request.id }),
      action('Decline', 'deny-request', { id: request.id })))
    $('requests').append(item)
  }
  $('emails').replaceChildren()
  if (!data.emails.length) emptyTable($('emails'), 4, 'Add your first developer email address above.')
  for (const email of data.emails) {
    const count = available.filter((token) => token.email === email.email).length
    const send = action('Email token', 'send-token', { email: email.email })
    send.disabled = busy || !count || !email.enabled
    const generate = action('Generate token', 'generate-token', { email: email.email })
    generate.disabled = busy || !email.enabled || count >= 10
    row($('emails'), [email.email, count, node('span', email.enabled ? 'Allowed' : 'Disabled',
      email.enabled ? 'badge' : 'badge disabled'), email.enabled
      ? actions(generate, send, action('Disable', 'disable-email', { email: email.email }, true))
      : actions(action('Enable', 'allow-email', { email: email.email }))])
  }
  $('tokens').replaceChildren()
  if (!available.length) emptyTable($('tokens'), 4, 'No unused tokens are available.')
  for (const token of available) row($('tokens'), [token.email, token.id.slice(0, 8), date(token.expires),
    actions(action('Revoke', 'revoke-token', { id: token.id }, true))])
  $('devices').replaceChildren()
  if (!data.devices.length) emptyTable($('devices'), 5, 'No computers have enrolled yet.')
  const services = { 5432: 'PostgreSQL', 27017: 'MongoDB', 8080: 'Adminer', 8081: 'mongo-express', 22: 'SSH', 9090: 'Administration', 9185: 'Staging app' }
  for (const device of data.devices) row($('devices'), [device.email || device.label, device.address,
    JSON.parse(device.ports).map((port) => services[port] || `TCP ${port}`).join(', '),
    node('span', device.revoked ? 'Revoked' : 'Active', device.revoked ? 'badge disabled' : 'badge'),
    device.revoked ? '' : actions(action('Revoke', 'revoke-device', { id: device.id }, true))])
  $('mail').replaceChildren()
  if (!data.mail.length) $('mail').append(node('p', 'No token emails have been requested.', 'empty'))
  for (const mail of data.mail.slice(0, 8)) {
    const item = node('div', undefined, 'history-row')
    const status = mail.status === 'submitted' ? 'Submitted to mail server' : mail.status
    item.append(node('strong', mail.email), node('span', `${status} · ${date(mail.created)}${mail.last_error ? ` · ${mail.last_error}` : ''}`))
    $('mail').append(item)
  }
  $('audit').replaceChildren()
  if (!data.audit.length) $('audit').append(node('p', 'Changes will appear here.', 'empty'))
  for (const event of data.audit.slice(0, 8)) {
    const item = node('div', undefined, 'history-row')
    item.append(node('strong', event.event.replaceAll('-', ' ')), node('span', `${event.detail} · ${date(event.at)}`))
    $('audit').append(item)
  }
}
async function refresh() {
  try { render(await api('/api/vpn/state')) }
  catch (error) { notify(error.message, true) }
}
async function mutate(operation) {
  if (busy) return
  busy = true
  document.querySelectorAll('button').forEach((button) => { button.disabled = true })
  try { await operation(); notify('Saved.'); return true }
  catch (error) { notify(error.message, true); return false }
  finally {
    busy = false
    document.querySelectorAll('button').forEach((button) => { button.disabled = false })
    await refresh()
  }
}
$('add-form').addEventListener('submit', async (event) => {
  event.preventDefault()
  const email = $('email').value.trim()
  const success = await mutate(async () => {
    await api('/api/vpn/action', { op: 'allow-email', email })
    if ($('pregenerate').checked) await api('/api/vpn/action', { op: 'generate-token', email })
  })
  if (success) $('email').value = ''
})
$('refresh').addEventListener('click', refresh)
setInterval(() => {
  if (!busy && !isSecurityPage && !isTracesPage && !document.hidden && !$('workspace').hidden) refresh()
}, 30000)
