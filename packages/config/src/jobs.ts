export type JobStatus = 'completed' | 'failed' | 'dead_letter';

export interface JobExecutionRecord {
  jobName: string;
  idempotencyKey: string;
  attempt: number;
  status: JobStatus;
  durationMs: number;
  errorMessage?: string;
  executedAt: string;
}

export interface JobOptions {
  maxRetries?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
}

/**
 * Lightweight, Cloudflare Cron/Queues-compatible idempotent job runner
 * with bounded exponential backoff and dead-letter recording.
 */
export class JobRunner {
  private readonly completedKeys = new Set<string>();
  private readonly deadLetters: JobExecutionRecord[] = [];
  private readonly history: JobExecutionRecord[] = [];

  async run(
    jobName: string,
    idempotencyKey: string,
    fn: () => Promise<void>,
    options: JobOptions = {},
  ): Promise<JobExecutionRecord> {
    if (this.completedKeys.has(idempotencyKey)) {
      const record: JobExecutionRecord = {
        jobName,
        idempotencyKey,
        attempt: 0,
        status: 'completed',
        durationMs: 0,
        executedAt: new Date().toISOString(),
      };
      this.history.push(record);
      return record;
    }

    const maxRetries = options.maxRetries ?? 3;
    const baseDelayMs = options.baseDelayMs ?? 100;
    const maxDelayMs = options.maxDelayMs ?? 2000;

    let lastError: string | undefined;
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      const start = Date.now();
      try {
        await fn();
        this.completedKeys.add(idempotencyKey);
        const record: JobExecutionRecord = {
          jobName,
          idempotencyKey,
          attempt,
          status: 'completed',
          durationMs: Date.now() - start,
          executedAt: new Date().toISOString(),
        };
        this.history.push(record);
        return record;
      } catch (err) {
        lastError = err instanceof Error ? err.message : String(err);
        if (attempt < maxRetries) {
          const delay = Math.min(maxDelayMs, baseDelayMs * 2 ** (attempt - 1));
          await new Promise((resolve) => setTimeout(resolve, delay));
        }
      }
    }

    const deadLetter: JobExecutionRecord = {
      jobName,
      idempotencyKey,
      attempt: maxRetries,
      status: 'dead_letter',
      durationMs: 0,
      errorMessage: lastError,
      executedAt: new Date().toISOString(),
    };
    this.deadLetters.push(deadLetter);
    this.history.push(deadLetter);
    return deadLetter;
  }

  getDeadLetters(): JobExecutionRecord[] {
    return [...this.deadLetters];
  }

  getHistory(): JobExecutionRecord[] {
    return [...this.history];
  }
}
