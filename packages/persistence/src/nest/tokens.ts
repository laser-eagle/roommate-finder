import { assertIdentifier } from '../schema/catalog.js';
const token = (service:string, resource:string):string => `roommate/${assertIdentifier(service)}/${resource}`;
export const getConfigurationToken = (service:string):string => token(service, 'configuration');
export const getScopeToken = (service:string):string => token(service, 'scope');
export const getConnectionsToken = (service:string):string => token(service, 'connections');
export const getMongoClientToken = (service:string):string => token(service, 'mongo-client');
export const getMongoStoreToken = (service:string):string => token(service, 'mongo-store');
export const getGraphDriverToken = (service:string):string => token(service, 'graph-driver');
export const getGraphStoreToken = (service:string):string => token(service, 'graph-store');
