import { useLocation, useNavigate } from 'react-router'

export const managerPaths = {
  listings: '/managers/listings', vacant: '/managers/vacant', notices: '/managers/notices',
  inquiries: '/managers/inquiries', tours: '/managers/tours', applications: '/managers/applications', leases: '/managers/leases', maintenance: '/managers/maintenance', team: '/managers/team',
  'pending-inquiries': '/managers/inquiries/pending', 'pending-tours': '/managers/tours/pending',
} as const
export type ManagerPage = keyof typeof managerPaths

export function useManagerRoute() {
  const { pathname, search } = useLocation()
  const navigate = useNavigate()
  const path = pathname.replace(/\/+$/, '')
  const page = path === '/managers' ? 'listings' : (Object.keys(managerPaths) as ManagerPage[]).find(key => managerPaths[key] === path)
  const listingId = new URLSearchParams(search).get('listing') ?? ''

  function goTo(next: ManagerPage, id = '') {
    const to = managerPaths[next] + (id ? '?listing=' + encodeURIComponent(id) : '')
    if (to !== pathname + search) void navigate(to)
  }
  return { page: page ?? 'not-found' as const, listingId, goTo }
}
