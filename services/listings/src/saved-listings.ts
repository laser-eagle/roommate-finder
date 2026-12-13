import { requestDecision } from '@roommate/service-runtime/decision-client';
import { Controller, ForbiddenException, Get, Inject, Injectable, Param, ParseUUIDPipe } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { OperationPolicy, type OperationContext } from '@roommate/service-runtime/authorization';
import { RequestIdentity } from '@roommate/service-runtime/nest-actor';
import { RequireAccess } from '@roommate/service-runtime/nest-access';
import type { VerifiedContext } from '@roommate/service-runtime/request-context';
import { parseUuid } from '@roommate/service-runtime/node';
import type { UUID } from 'node:crypto';
import type { Repository } from 'typeorm';
import { SavedListingEntity } from './persistence/postgresql/entities/saved_listing.entity.js';
import type { SavedListing } from './persistence/postgresql/models/saved_listing.js';

const operations = { isSaved: { permission: 'read' } } as const;
const policy = new OperationPolicy(
  operations,
  ({ actor, target }: OperationContext<VerifiedContext, UUID>) =>
    action => requestDecision(actor, 'SavedListing', action, { account_uuid: target }),
  () => new ForbiddenException('Saved listing permission denied.'),
);

@Injectable()
export class SavedListings {
  constructor(@InjectRepository(SavedListingEntity, 'listings') private readonly records: Repository<Pick<SavedListing, 'account_id_ref' | 'listing_id_ref'>>) {}

  readonly isSaved = policy.bind('isSaved', async (account: UUID, listing: UUID) => ({
    saved: await this.records.existsBy({ account_id_ref: account, listing_id_ref: listing }),
  }));
}

@Controller('internal/accounts/:accountUuid/saved-listings')
export class SavedListingsController {
  constructor(@Inject(SavedListings) private readonly listings: SavedListings) {}

  @RequireAccess('SavedListing', operations.isSaved.permission, request => ({
    account_uuid: String(request.params?.accountUuid ?? '').toLowerCase(),
  }))
  @Get(':listingUuid')
  isSaved(
    @RequestIdentity() actor: VerifiedContext,
    @Param('accountUuid', ParseUUIDPipe) account: string,
    @Param('listingUuid', ParseUUIDPipe) listing: string,
  ) {
    return this.listings.isSaved({ actor, target: parseUuid(account) }, parseUuid(listing));
  }
}

