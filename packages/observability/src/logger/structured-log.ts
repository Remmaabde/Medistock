export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface StructuredLogEntry {
  timestamp: string;
  level: LogLevel;
  service: string;
  message: string;
  correlationId?: string;
  tenantId?: string;
  branchId?: string;
  meta?: Record<string, unknown>;
}

export function createServiceLogger(serviceName: string) {
  const emit = (
    level: LogLevel,
    message: string,
    context?: Omit<StructuredLogEntry, 'timestamp' | 'level' | 'service' | 'message'>,
  ) => {
    const entry: StructuredLogEntry = {
      timestamp: new Date().toISOString(),
      level,
      service: serviceName,
      message,
      ...context,
    };
    const line = JSON.stringify(entry);
    if (level === 'error') {
      console.error(line);
    } else if (level === 'warn') {
      console.warn(line);
    } else {
      console.log(line);
    }
  };

  return {
    debug: (msg: string, ctx?: Omit<StructuredLogEntry, 'timestamp' | 'level' | 'service' | 'message'>) =>
      emit('debug', msg, ctx),
    info: (msg: string, ctx?: Omit<StructuredLogEntry, 'timestamp' | 'level' | 'service' | 'message'>) =>
      emit('info', msg, ctx),
    warn: (msg: string, ctx?: Omit<StructuredLogEntry, 'timestamp' | 'level' | 'service' | 'message'>) =>
      emit('warn', msg, ctx),
    error: (msg: string, ctx?: Omit<StructuredLogEntry, 'timestamp' | 'level' | 'service' | 'message'>) =>
      emit('error', msg, ctx),
  };
}
