/** batch.worker — runs the pure jobs of engine/jobs.ts for the batch lane. */
import { runJob } from '@/engine/batchLane';
import '@/engine/jobs';

self.onmessage = (e: MessageEvent<{ id: number; name: string; input: unknown }>) => {
  const { id, name, input } = e.data;
  (self as DedicatedWorkerGlobalScope).postMessage({ id, output: runJob(name, input) });
};
