export { Long, Decimal128 } from 'mongodb';
export type { Environment, GraphContract, CollectionDefinition } from '../schema/types.js';
export type JsonValue = null | boolean | number | string | JsonValue[] | { [key:string]:JsonValue };
export interface Page<Row> { limit?:number; offset?:number; order?:Partial<Record<keyof Row, 'ASC' | 'DESC'>> }
export interface DocumentRepositoryContract<Row extends { _id:string }> {
  findById(id:string):Promise<Row | null>;
  findMany(filter?:Partial<Row>, options?:Page<Row>):Promise<Row[]>;
  insert(value:Row):Promise<Row>;
  updateById(id:string, changes:Partial<Omit<Row, '_id'>>, expected?:Partial<Omit<Row, '_id'>>):Promise<boolean>;
  deleteById(id:string, expected?:Partial<Omit<Row, '_id'>>):Promise<boolean>;
}
export interface GraphNodeRepository<Row> {
  findById(id:string):Promise<Row | null>;
  put(value:Row):Promise<{ value:Row; applied:boolean }>;
  deleteById(id:string):Promise<boolean>;
}
export interface GraphRelationshipRepository<Row, Key extends keyof Row> {
  findById(id:string):Promise<Row | null>;
  findFrom(sourceId:string, options?:Page<Pick<Row, Key>>):Promise<Row[]>;
  put(sourceId:string, destinationId:string, value:Row):Promise<{ value:Row; applied:boolean }>;
  deleteById(id:string):Promise<boolean>;
}
export type Transactional<Repositories> = Readonly<Repositories> & {
  transaction<Result>(work:(repositories:Readonly<Repositories>) => Promise<Result>):Promise<Result>;
};
export interface GraphRepositorySet {
  nodes:Record<string, GraphNodeRepository<Record<string, unknown>>>;
  relationships:Record<string, GraphRelationshipRepository<Record<string, unknown>, string>>;
}
