import type { FindManyOptions, FindOptionsWhere, ObjectLiteral, Repository, ValueTransformer } from 'typeorm';
import { data, fields, page } from './values.js';
import type { Page } from './types.js';

/** PostgreSQL exact numeric columns must never pass through a JS number. */
export const exactDecimal:ValueTransformer = {
  to(value:unknown) {
    if (value === null || value === undefined) return value;
    if (typeof value !== 'string' || !/^-?\d+(?:\.\d+)?$/.test(value)) throw new Error('Exact numeric columns require a decimal string.');
    return value;
  },
  from(value:unknown) {
    if (value === null || value === undefined) return value;
    if (typeof value !== 'string') throw new Error('Expected an exact decimal string from PostgreSQL.');
    return value;
  },
};

/** Validate an entire key before a single-row lookup, update, or delete. */
export function primaryKey<Row extends ObjectLiteral>(repository:Repository<Row>, value:Partial<Row>):FindOptionsWhere<Row> {
  const keys=repository.metadata.primaryColumns.map(column=>column.propertyName);
  fields(value,keys,{empty:false});
  if (keys.some(key=>value[key]===null || value[key]===undefined)) throw new Error('Every primary-key field is required.');
  data(value);
  return value as FindOptionsWhere<Row>;
}

/** Validate explicit update fields; identity changes need a separate workflow. */
export function updateValues<Row extends ObjectLiteral>(repository:Repository<Row>, value:Partial<Row>):Partial<Row> {
  fields(value,repository.metadata.columns.map(column=>column.propertyName),{
    empty:false,excluded:[...repository.metadata.primaryColumns.map(column=>column.propertyName),'uuid'],
  });
  data(value);
  return value;
}

/** Bounded, stable ordering for user-facing lists. Use explicit IsNull() filters. */
export function sqlPage<Row extends ObjectLiteral>(repository:Repository<Row>, options:Page<Row> = {}):FindManyOptions<Row> {
  const {limit,offset,order}=page(options,repository.metadata.columns.map(column=>column.propertyName));
  for (const column of repository.metadata.primaryColumns) order[column.propertyName] ??= 'ASC';
  return {take:limit,skip:offset,order:order as FindManyOptions<Row>['order']};
}
