import { BadRequestException, Controller, Get, NotFoundException, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { RequireAccess } from '@roommate/service-runtime/nest-access';
import { GraphRepositories } from '../persistence/database.module.js';
import { resourceKinds } from '../persistence/mappings.js';
import { WorkQueue } from '../worker/work-queue.js';
import { create, toJson } from '@bufbuild/protobuf';
import { GraphResourceResponseSchema } from '@roommate-contracts/graph';

@Controller()
export class GraphController {
  constructor(private readonly repositories: GraphRepositories, private readonly queue: WorkQueue) {}

  @Get()
  @RequireAccess('Graph', 'status')
  async status() { return { service: 'graph', ...await this.queue.status() }; }

  @Get('internal/graph/resources/:kind/:id')
  @RequireAccess('Graph', 'read')
  async resource(@Param('kind') kind: string, @Param('id', ParseUUIDPipe) id: string,
    @Query('after') after = '', @Query('limit') raw = '50') {
    if (!resourceKinds.includes(kind)) throw new BadRequestException('Unknown resource kind');
    const limit = Number(raw);
    if (typeof raw !== 'string' || !/^\d+$/.test(raw) || limit < 1 || limit > 100) throw new BadRequestException('limit must be 1 through 100');
    if (typeof after !== 'string' || after.length > 100) throw new BadRequestException('Invalid cursor');
    const result = await this.repositories.neo4j.resource(kind, id.toLowerCase(), after, limit);
    if (!result) throw new NotFoundException('Resource has not been projected');
    return toJson(GraphResourceResponseSchema, create(GraphResourceResponseSchema, result), { alwaysEmitImplicit: true });
  }
}
