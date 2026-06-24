export interface PoolJob<T> {
  run(): Promise<T>;
}

export async function runPool<T>(
  jobs: PoolJob<T>[],
  concurrency = 4,
): Promise<PromiseSettledResult<T>[]> {
  if (jobs.length === 0) return [];
  const settled: PromiseSettledResult<T>[] = new Array(jobs.length);
  const cap = Math.min(concurrency, jobs.length);
  let next = 0;

  async function worker() {
    while (true) {
      const i = next++;
      if (i >= jobs.length) return;
      try {
        settled[i] = { status: "fulfilled", value: await jobs[i].run() };
      } catch (err) {
        settled[i] = { status: "rejected", reason: err };
      }
    }
  }

  await Promise.allSettled(Array.from({ length: cap }, worker));
  return settled;
}
