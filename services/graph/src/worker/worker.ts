import { Injectable, Logger, type BeforeApplicationShutdown, type OnApplicationBootstrap } from '@nestjs/common';
import { setTimeout as delay } from 'node:timers/promises';
import { byKind } from '../persistence/mappings.js';
import { GraphRepositories } from '../persistence/database.module.js';
import { WorkQueue } from './work-queue.js';
import { ListingsCapture } from './listings-capture.js';

@Injectable()
export class GraphWorker implements OnApplicationBootstrap, BeforeApplicationShutdown {
  private readonly stop = new AbortController();
  private tasks: Promise<void>[] = [];
  constructor(private readonly queue: WorkQueue, private readonly capture: ListingsCapture,
    private readonly repositories: GraphRepositories) {}

  async onApplicationBootstrap() {
    const count = Number(process.env.GRAPH_WORKERS ?? 2);
    if (!Number.isInteger(count) || count < 1 || count > 8) throw Error('GRAPH_WORKERS must be 1 through 8');
    await this.repositories.neo4j.retirePreviousMappings();
    this.tasks = Array.from({ length: count }, () => this.loop('projection', () => this.queue.processOne(), 200));
    if (byKind.get('Listing')?.collection) this.tasks.push(this.loop('listing capture', async () => { await this.capture.listen(this.stop.signal); return false; }, 1000));
  }
  private async loop(name: string, work: () => Promise<boolean>, idle: number) {
    while (!this.stop.signal.aborted) {
      let wait = idle;
      try { if (await work()) continue; }
      catch (err) {
        if (!this.stop.signal.aborted) Logger.warn(name + ' will retry (' + (err instanceof Error ? err.name : 'error') + ')', 'GraphWorker');
        wait = 2000;
      }
      await delay(wait, undefined, { signal: this.stop.signal }).catch(() => {});
    }
  }
  async beforeApplicationShutdown() { this.stop.abort(); await Promise.allSettled(this.tasks); }
}
