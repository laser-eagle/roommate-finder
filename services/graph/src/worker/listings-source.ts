import { Injectable, OnModuleInit, OnApplicationShutdown } from '@nestjs/common';
import { MongoClient, type Collection } from 'mongodb';
import { byKind } from '../persistence/mappings.js';

export interface ListingRecord { _id: string; property_id_ref: string }

@Injectable()
export class ListingsSource implements OnModuleInit, OnApplicationShutdown {
  client: MongoClient;
  listings: Collection<ListingRecord>;

  async onModuleInit() {
    const mapping = byKind.get('Listing');
    if (!mapping?.collection) return;
    const url = process.env.GRAPH_LISTINGS_MONGODB_URL;
    if (!url) throw Error('GRAPH_LISTINGS_MONGODB_URL is required');
    this.client = new MongoClient(url, { serverSelectionTimeoutMS: 5000, connectTimeoutMS: 5000, socketTimeoutMS: 15000, maxPoolSize: 6 });
    this.listings = this.client.db(mapping.database).collection(mapping.collection!, { readConcern: { level: 'majority' } });
    await this.client.connect();
    const topology = await this.client.db('admin').command({ hello: 1 });
    if (!topology.setName && topology.msg !== 'isdbgrid') throw Error('Graph listing capture requires a MongoDB replica set or sharded cluster');
  }
  async onApplicationShutdown() { await this.client?.close(); }
}
