import type { RecurringRunResultDto } from '@expense-tracker/contracts';
export interface WorkerProcessor {
  run(): Promise<RecurringRunResultDto>;
}
export interface RecurringWorker {
  stop(): Promise<void>;
}
export function startRecurringWorker(
  processor: WorkerProcessor,
  intervalMs: number,
  onResult: (result: RecurringRunResultDto) => void = () => undefined,
  onError: (error: unknown) => void = () => undefined,
): RecurringWorker {
  if (!Number.isFinite(intervalMs) || intervalMs < 1000)
    throw new RangeError('Worker interval must be at least one second.');
  let active: Promise<void> | null = null;
  let stopped = false;
  const tick = () => {
    if (stopped || active) return;
    active = processor
      .run()
      .then(onResult)
      .catch(onError)
      .finally(() => {
        active = null;
      });
  };
  const startup = setTimeout(tick, 1000);
  const timer = setInterval(tick, intervalMs);
  startup.unref?.();
  timer.unref?.();
  return {
    async stop() {
      stopped = true;
      clearTimeout(startup);
      clearInterval(timer);
      if (active) await active;
    },
  };
}
