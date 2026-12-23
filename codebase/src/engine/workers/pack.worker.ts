/** Packs a save away from the screen: millions of letters to text and then to a small file. */
import { pack } from '@/lib/saveFiles';

self.onmessage = async (e: MessageEvent) => {
  const { n, meta, blob } = e.data;
  try { const bytes = await pack(meta, blob); (self as DedicatedWorkerGlobalScope).postMessage({ n, bytes }, [bytes.buffer]); }
  catch (err) { (self as DedicatedWorkerGlobalScope).postMessage({ n, error: String(err) }); }
};
