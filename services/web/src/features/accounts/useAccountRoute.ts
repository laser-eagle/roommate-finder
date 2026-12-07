import { useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { accountSections } from './accounts.mock'

export function useAccountRoute(onNavigate: () => void) {
  const { pathname, search, hash } = useLocation()
  const navigate = useNavigate()
  const path = pathname.replace(/\/+$/, '')
  const section = accountSections.find(item => item.path === (path === '/account' ? '/account/personal' : path))
  const canonical = section?.path

  useEffect(() => {
    if (canonical && pathname !== canonical) void navigate({ pathname: canonical, search, hash }, { replace: true })
  }, [canonical, pathname, search, hash, navigate])
  useEffect(onNavigate, [onNavigate, pathname])
  return section?.id
}
