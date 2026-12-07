import { drawMap } from './graph-layout.js'

const get = id => document.getElementById(id)
const map = get('map'), drawing = get('drawing'), scene = get('scene')
const inputs = [get('accounts'), get('profiles')]
const url = new URL(location.href)
const prefsKey = 'developer.ownershipGraph.limits'
let saved
try { saved = JSON.parse(localStorage.getItem(prefsKey)) } catch { /* Preferences are optional. */ }
const valid = value => /^\d{1,3}$/.test(value) && Number(value) <= 100
for (const input of inputs) {
  const value = url.searchParams.get(input.id) ?? saved?.[input.id]
  if (valid(value)) input.value = String(Number(value))
}

let params = parameters(), data, fingerprint, timer, request
function parameters() {
  return new URLSearchParams(inputs.map(input => [input.id, input.value])).toString()
}
function message(text) {
  get('message').textContent = text
  get('message').hidden = !text
}
function status(state, text) {
  get('connection').dataset.state = state
  get('connection').textContent = text
}
function redraw() {
  if (data) drawMap(drawing, scene, data, map.clientWidth)
}
new ResizeObserver(redraw).observe(map)

async function refresh() {
  clearTimeout(timer)
  request?.abort()
  const current = new AbortController()
  request = current
  try {
    const response = await fetch('/api/local/graph?' + params, {
      cache: 'no-store', credentials: 'omit', signal: AbortSignal.any([current.signal, AbortSignal.timeout(8000)])
    })
    if (!response.ok) throw Error('Graph unavailable')
    const next = await response.json()
    if (current.signal.aborted) return
    const signature = JSON.stringify(next)
    if (signature !== fingerprint) {
      data = next
      redraw()
      fingerprint = signature
    }
    message(data.nodes.length ? '' : 'No nodes match these limits.')
    get('updated').textContent = 'Updated ' + new Date().toLocaleTimeString()
    status('live', 'Live')
  } catch {
    if (current.signal.aborted) return
    status('retrying', 'Disconnected · Retrying')
    if (!data) message('Waiting for the local graph…')
  } finally {
    if (!current.signal.aborted) timer = setTimeout(refresh, 5000)
  }
}

const settings = get('settings')
document.addEventListener('click', event => {
  if (settings.open && !settings.contains(event.target)) settings.open = false
})
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && settings.open) {
    settings.open = false
    settings.querySelector('summary').focus()
  }
})

get('limits').addEventListener('input', () => {
  if (!inputs.every(input => input.validity.valid && valid(input.value))) return
  params = parameters()
  const limits = Object.fromEntries(new URLSearchParams(params))
  for (const [key, value] of Object.entries(limits)) url.searchParams.set(key, value)
  history.replaceState(null, '', url)
  try { localStorage.setItem(prefsKey, JSON.stringify(limits)) } catch { /* The URL also preserves the limits. */ }
  request?.abort()
  clearTimeout(timer)
  timer = setTimeout(refresh, 160)
})
window.addEventListener('online', refresh)
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh() })
refresh()
