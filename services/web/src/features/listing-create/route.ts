export const createListingPath = '/listing/create'
export const managerCreateListingPath = '/listings/create'

export function isCreateListingPath(path: string): boolean {
  const pathname = path.replace(/\/+$/, '')
  return pathname === createListingPath || pathname === managerCreateListingPath
}
