import { $, escape, icon, label, groups, groupUrl, groupFor, rawUrl, serviceUrl, fetchOk, copyButton, copyButtons } from './library.js'

function codeBox(code, language) {
  return '<div class="codebox"><div class="codebar"><span>' + escape(language) + '</span>' + copyButton +
    '</div><pre><code>' + escape(code) + '</code></pre></div>'
}
function jsonBlock(value) { return codeBox(JSON.stringify(value, null, 2), 'JSON') }

function jsonExamples(media, caption) {
  if (!media) return ''
  if (Object.hasOwn(media, 'example')) return codeBox(JSON.stringify(media.example, null, 2), caption)
  return Object.entries(media.examples || {}).filter(([, example]) => Object.hasOwn(example, 'value'))
    .map(([name, example]) => codeBox(JSON.stringify(example.value, null, 2), caption + ' · ' + (example.summary || label(name)))).join('')
}

function responseView(status, response, spec) {
  const json = response.content?.['application/json']
  const example = status === '204' ? codeBox('HTTP/1.1 204 No Content', 'Example response') :
    jsonExamples(json, 'Example response · ' + status + ' · JSON')
  const sample = example && Number(status) >= 400 ?
    '<details><summary>Example error response</summary>' + example + '</details>' : example
  return '<div class="response"><p><code>' + escape(status) + '</code> ' + escape(response.description) + '</p>' +
    sample + (json?.schema ? '<details><summary>Response body</summary>' + schemaView(json.schema, spec) + '</details>' : '') + '</div>'
}

function schemaView(schema, spec) {
  if (!schema) return ''
  if (schema.$ref?.startsWith('#/components/schemas/')) schema = spec.components?.schemas?.[schema.$ref.split('/').at(-1)] || schema
  const fields = Object.entries(schema.properties || {})
  const typeName = field => Array.isArray(field.type) ? field.type.join(' | ') : field.type || field.$ref?.split('/').at(-1) || 'value'
  const table = fields.length ? '<div class="fields">' + fields.map(([name,field]) =>
    '<div><p><code>' + escape(name) + '</code> <span>' + escape(typeName(field)) + '</span>' +
    (schema.required?.includes(name) ? ' <em>Required</em>' : '') + '</p>' +
    (field.description || field.format ? '<p>' + escape(field.description || field.format) + '</p>' : '') + '</div>').join('') + '</div>' : ''
  return table + '<details class="schema"><summary>View JSON schema</summary>' + jsonBlock(schema) + '</details>'
}
function apiView(spec, title) {
  const operations = Object.entries(spec.paths).flatMap(([path, methods]) => Object.entries(methods)
    .filter(([, op]) => op.responses).map(([method, op]) => {
      const body = op.requestBody?.content?.['application/json']
      const params = [...(methods.parameters || []), ...(op.parameters || [])]
      const id = escape(op.operationId || method + '-' + path)
      const samples = (op['x-codeSamples'] || []).map(sample => codeBox(sample.source, sample.label || sample.lang)).join('')
      const outlineTitle = escape(op.summary || method.toUpperCase() + ' ' + path)
      const security = (op.security || spec.security || []).flatMap(rule => Object.keys(rule))
        .map(name => spec.components?.securitySchemes?.[name]?.description || name).join(' ')
      return '<section class="operation"><h2 class="route" data-outline="' + outlineTitle + '" id="' + id +
        '"><span>' + escape(method.toUpperCase()) + '</span> <code>' + escape(path) + '</code></h2>' +
        (op.summary ? '<p><strong>' + escape(op.summary) + '</strong></p>' : '') +
        (op.description ? '<p>' + escape(op.description) + '</p>' : '') +
        (security ? '<p><strong>Authentication</strong> ' + escape(security) + '</p>' : '') +
        (op['x-required-permission'] ? '<p>Required permission <code>' + escape(op['x-required-permission']) + '</code></p>' : '') +
        (samples ? '<h3 id="' + id + '-example-request">Example request</h3>' + samples : '') +
        (params.length ? '<h3 id="' + id + '-parameters">Parameters</h3>' + params.map(p => '<p><code>' + escape(p.name) + '</code> · ' + escape(p.in) +
          (p.required ? ' · Required' : '') + (p.description ? ' — ' + escape(p.description) : '') + '</p>').join('') : '') +
        (body ? '<h3 id="' + id + '-request">Request body</h3>' + schemaView(body.schema, spec) + jsonExamples(body, 'Example body · JSON') : '') +
        '<h3 id="' + id + '-responses">Responses</h3>' +
        Object.entries(op.responses).map(([status, response]) => responseView(status, response, spec)).join('') + '</section>'
    }))
  return '<h1>' + escape(title) + '</h1><p class="article-lead">' + escape(spec.info.title) + ' · OpenAPI ' +
    escape(spec.openapi) + ' · Version ' + escape(spec.info.version) + '</p>' +
    (spec.servers?.length ? '<p>Base URL <code>' + escape(spec.servers[0].url) + '</code></p>' : '') +
    (spec.info.description ? '<p>' + escape(spec.info.description) + '</p>' : '') + operations.join('')
}

let renderer
function loadMermaid() {
  renderer ??= new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = '/assets/mermaid.min.js'
    script.onload = () => {
      window.mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', theme: 'base',
        themeVariables: { fontFamily: 'Inter, sans-serif', primaryColor: '#eff4f9', primaryTextColor: '#172c42',
          primaryBorderColor: '#8498ad', lineColor: '#62768a', edgeLabelBackground: '#ffffff' } })
      resolve(window.mermaid)
    }
    script.onerror = () => {
      script.remove()
      renderer = undefined
      reject(new Error('Diagram renderer unavailable'))
    }
    document.head.append(script)
  })
  return renderer
}

async function renderDiagrams(article, signal) {
  const nodes = [...article.querySelectorAll('pre.mermaid')]
  if (!nodes.length) return
  const mermaid = await loadMermaid()
  if (signal.aborted) return
  await mermaid.run({ nodes })
}

export async function showDocument(key, items, signal) {
  if (key.split(/[\\/]/).some(part => !part || part.startsWith('.'))) throw Error('Invalid document')
  const item = items.find(e => e.key === key)
  const title = item?.title || key.split('/').at(-1)
  const raw = rawUrl(key)
  const group = groupFor(item)
  const href = item?.service && group === 'services' ? serviceUrl(item.service) : groupUrl(group)
  let article
  if (key.endsWith('.md')) article = await (await fetchOk('/_pages' + raw + '.html', signal)).text()
  else if (key.endsWith('.mmd')) {
    const guide = items.find(entry => entry.key === key.slice(0, -4) + '.md')
    article = '<h1>' + escape(title) + '</h1>' +
      (guide ? '<p><a href="' + escape(guide.href) + '">' + escape(guide.title) + '</a></p>' : '') +
      '<pre class="mermaid">' + escape(await (await fetchOk(raw, signal)).text()) + '</pre>'
  }
  else if (key.endsWith('.openapi.json')) article = apiView(await (await fetchOk(raw, signal)).json(), title)
  else throw Error('Unsupported document')
  if (signal.aborted) return
  document.title = title + ' · Roommate Finder Docs'
  $('#main').innerHTML = '<div class="reader-grid"><div class="reader-body"><div class="reader-meta">' +
    '<div class="breadcrumb"><a href="/">Docs</a><span>/</span><a href="' + escape(href) + '">' +
    escape(item?.service && group === 'services' ? label(item.service) : groups[group]) + '</a></div>' +
    '<a class="source-link" href="' + escape(raw) + '" download>' + icon('download') + 'Download source</a></div>' +
    '<article>' + article + '</article></div><aside class="outline"></aside></div>'
  const articleEl = $('article')
  articleEl.querySelectorAll('pre > code').forEach(code => {
    if (code.closest('.codebox')) return
    const pre = code.parentElement
    const language = code.className.replace('language-','') || 'Code'
    const box = document.createElement('div')
    box.className = 'codebox'
    box.innerHTML = '<div class="codebar"><span>' + escape(language) + '</span>' + copyButton + '</div>'
    pre.replaceWith(box)
    box.append(pre)
  })
  copyButtons(articleEl)
  const headings = [...articleEl.querySelectorAll('h1[id],h2[id],h3[id]')].filter(el => el !== articleEl.querySelector('h1'))
  if (headings.length) {
    $('.outline').innerHTML = '<details open><summary>On this page</summary><nav aria-label="On this page">' +
      headings.map(h => '<a class="' + h.tagName + '" href="#' + encodeURIComponent(h.id) + '">' + escape(h.dataset.outline || h.textContent) + '</a>').join('') +
      '</nav></details>'
    const links = [...$('.outline nav').children]
    function setActive() {
      const current = headings.findLastIndex(h => h.getBoundingClientRect().top <= 90)
      links.forEach((a,i) => a.toggleAttribute('data-active', i === Math.max(current,0)))
    }
    window.addEventListener('scroll', setActive, { passive:true, signal })
    setActive()
  }
  if (matchMedia('(max-width: 1100px)').matches) {
    document.querySelectorAll('.outline details').forEach(el => {el.open = false})
  }
  try { await renderDiagrams(articleEl, signal) } catch {
    if (!signal.aborted) articleEl.insertAdjacentHTML('beforeend','<p>Diagram rendering failed. Use the source download to open it in a Mermaid viewer.</p>')
  }
}
