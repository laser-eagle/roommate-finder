export const $ = selector => document.querySelector(selector)
export const escape = value => String(value ?? '').replace(/[&<>"']/g, char =>
  ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[char])
export const label = name => name.replaceAll('_', ' ').replace(/^./, c => c.toUpperCase())
export const docUrl = (key, anchor = '') => '/?doc=' + encodeURIComponent(key) + (anchor ? '#' + encodeURIComponent(anchor) : '')
export const rawUrl = key => '/' + key.split('/').map(encodeURIComponent).join('/')
export const serviceUrl = service => '/?service=' + encodeURIComponent(service)
export const icon = name => '<i aria-hidden="true" class="icon i-' + name + '"></i>'
export const groups = { all:'Overview', guides:'Guides', api:'API reference', services:'Services' }
export const groupUrl = key => key === 'all' ? '/' : '/?group=' + key
export const paths = {
  setup:'docs/local-development.md', registration:'docs/service-design/registration.md',
  ownership:'docs/service-design/ownership.md', data:'docs/service-design/README.md',
  policies:'docs/service-design/authorization.md', identifiers:'docs/service-design/identifiers.md',
  decisions:'services/authorization/docs/api.md', databases:'infrastructure/Development/README.md',
}
export async function fetchOk(url, signal) {
  const response = await fetch(url, { signal })
  if (!response.ok) throw new Error('Unable to load ' + url)
  return response
}
function record(entry, service) {
  const key = decodeURIComponent(new URL(entry.href, location.origin + '/docs/catalog.json').pathname.slice(1))
  const type = key.endsWith('.openapi.json') ? 'OpenAPI' : key.endsWith('.mmd') ? 'Flowchart' :
    key.endsWith('.md') ? 'Guide' : key.split('.').at(-1).toUpperCase()
  let title = entry.title
  if (type === 'OpenAPI') title = label(service) + ' API'
  if (service && ['Overview', 'Storage'].includes(title)) title = label(service) + ' ' + title.toLowerCase()
  if (key === paths.data) title = 'Service data models'
  return { key, title, service, type, href:['OpenAPI','Flowchart','Guide'].includes(type) ? docUrl(key) : rawUrl(key) }
}
export async function library() {
  const catalog = await (await fetchOk('/docs/catalog.json')).json()
  return [...catalog.application.map(item => record(item, '')),
    ...Object.entries(catalog.services).flatMap(([service, items]) => items.map(item => record(item, service)))]
}
export const groupFor = item => item?.type === 'OpenAPI' ? 'api' : item?.service ? 'services' : 'guides'
export const docIcon = item => item.type === 'OpenAPI' ? 'code' : item.type === 'Flowchart' ? 'flow' : 'file'
export function documentRow(item, note) {
  return '<a class="doc-row" href="' + escape(item.href) + '">' + icon(docIcon(item)) +
    '<span><strong>' + escape(item.title) + '</strong>' +
    (note ? '<small>' + escape(note) + '</small>' : '') + '</span></a>'
}
export function copyButtons(root) {
  for (const button of root.querySelectorAll('[data-copy]')) {
    button.addEventListener('click', async () => {
      const code = button.closest('.codebox').querySelector('code')
      try {
        await navigator.clipboard.writeText(code.textContent)
        button.innerHTML = icon('check') + 'Copied'
      } catch { button.textContent = 'Select code to copy' }
    })
  }
}
export const copyButton = '<button type="button" class="copy" data-copy aria-label="Copy code">' + icon('copy') + 'Copy</button>'
