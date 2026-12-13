/** Graph publishes the two ownership directions under their public names in Neo4j Browser. */
export function ownsRelationshipType(service: string, type: string): boolean {
  return type.startsWith(service.toUpperCase() + '_') ||
    (service === 'graph' && (type === 'owns' || type === 'owned_by'));
}
