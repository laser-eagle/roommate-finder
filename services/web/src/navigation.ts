import { useLayoutEffect, useRef } from 'react'
import { useLocation, useNavigationType } from 'react-router'

export function useRouteFocus() {
  const location = useLocation()
  const action = useNavigationType()
  const previous = useRef(location)
  useLayoutEffect(() => {
    const from = previous.current
    previous.current = location
    if (from === location || action === 'POP') return
    if (from.pathname === location.pathname && from.search === location.search && from.hash !== location.hash) return
    let id = location.hash.slice(1)
    try { id = decodeURIComponent(id) } catch { /* Use the literal fragment. */ }
    const target = id && document.getElementById(id)
    if (target) {
      target.focus({ preventScroll: true })
      target.scrollIntoView()
    } else {
      const main = document.querySelector<HTMLElement>('#ops-content h1') ?? document.getElementById('main-content')
      main?.focus({ preventScroll: true })
      window.scrollTo(0, 0)
    }
  }, [location, action])
}
