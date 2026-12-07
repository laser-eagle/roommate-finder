// Only the portal shell is a client route. Source files and downloads keep their native links.
export function startRouter(main, render) {
  const positions = new Map()
  let entry = history.state?.docsEntry || crypto.randomUUID()
  history.replaceState({ ...history.state, docsEntry: entry }, '')
  history.scrollRestoration = 'manual'
  let controller
  let renderedPage

  function replaceFilter(name, value) {
    const url = new URL(location.href)
    if (value) url.searchParams.set(name, value)
    else url.searchParams.delete(name)
    history.replaceState(history.state, '', url)
    renderedPage = url.pathname + url.search
  }

  async function visit(url, { restore, initial = false } = {}) {
    if (url.searchParams.get('doc') === 'services/authentication/docs/flowcharts/authentication-process.mmd') {
      url.searchParams.set('doc', 'services/authentication/docs/flowcharts/authentication-process.md')
      history.replaceState(history.state, '', url)
    }
    if (url.searchParams.get('group') === 'diagrams' && !url.searchParams.has('doc') && !url.searchParams.has('service')) {
      url.searchParams.set('group', 'services')
      history.replaceState(history.state, '', url)
    }
    const dialog = document.querySelector('#search-dialog')
    if (dialog.open) dialog.close()
    const drawer = document.querySelector('#nav-drawer')
    if (drawer.open) drawer.close()
    const page = url.pathname + url.search
    if (renderedPage !== page) {
      controller?.abort()
      controller = new AbortController()
      const { signal } = controller
      renderedPage = undefined
      main.setAttribute('aria-busy', 'true')
      try {
        await render(url.searchParams, signal, replaceFilter)
      } catch {
        if (signal.aborted) return
        document.title = 'Document unavailable · Roommate Finder'
        main.innerHTML = '<h1>Document unavailable</h1><p>Choose another document from the <a href="/">documentation index</a>.</p>'
      }
      if (signal.aborted) return
      renderedPage = page
      main.removeAttribute('aria-busy')
    }
    if (!initial && !dialog.open) main.focus({ preventScroll: true })
    if (restore !== undefined) window.scrollTo(0, restore)
    else {
      let target
      try { target = document.getElementById(decodeURIComponent(url.hash.slice(1))) } catch { /* Invalid fragment */ }
      if (target) target.scrollIntoView()
      else window.scrollTo(0, 0)
    }
  }

  document.addEventListener('click', event => {
    const link = event.target.closest('a[href]')
    if (!link || event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey ||
        event.altKey || event.shiftKey || link.hasAttribute('download') || link.target && link.target !== '_self') return
    const url = new URL(link.href)
    if (url.origin !== location.origin || url.pathname !== '/') return
    event.preventDefault()
    if (url.href !== location.href) {
      positions.set(entry, window.scrollY)
      entry = crypto.randomUUID()
      history.pushState({ docsEntry: entry }, '', url)
    }
    void visit(url)
  })
  window.addEventListener('popstate', () => {
    positions.set(entry, window.scrollY)
    entry = history.state?.docsEntry || crypto.randomUUID()
    void visit(new URL(location.href), { restore: positions.get(entry) })
  })
  return visit(new URL(location.href), { initial: true })
}
