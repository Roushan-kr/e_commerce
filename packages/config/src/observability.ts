export type LogSeverity = 'info' | 'warn' | 'error';

export interface StructuredLogEntry {
  timestamp: string;
  severity: LogSeverity;
  environment: string;
  requestId?: string;
  operation: string;
  tenantId?: string;
  orderId?: string;
  errorClassification?: string;
  durationMs?: number;
  message: string;
}

export function logStructured(entry: Omit<StructuredLogEntry, 'timestamp' | 'environment'>): void {
  const payload: StructuredLogEntry = {
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV ?? 'development',
    ...entry,
  };
  const line = JSON.stringify(payload);
  if (entry.severity === 'error') {
    console.error(line);
  } else if (entry.severity === 'warn') {
    console.warn(line);
  } else {
    console.info(line);
  }
}

export const operationalMetrics = {
  counters: new Map<string, number>(),
  increment(metric: string, by: number = 1): void {
    this.counters.set(metric, (this.counters.get(metric) ?? 0) + by);
  },
  snapshot(): Record<string, number> {
    return Object.fromEntries(this.counters.entries());
  },
};
