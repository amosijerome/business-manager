/**
 * Simple logger utility
 * Can be extended with Winston or other logging libraries
 */

type LogLevel = 'info' | 'warn' | 'error' | 'debug'

class Logger {
  private formatMessage(level: LogLevel, message: string, meta?: unknown): string {
    const record = {
      timestamp: new Date().toISOString(),
      level,
      message,
      ...(meta !== undefined ? { meta } : {}),
    }
    return JSON.stringify(record, (_key, value: unknown) => {
      if (typeof value === 'bigint') return value.toString()
      if (value instanceof Error) return { name: value.name, message: value.message, stack: value.stack }
      return value
    })
  }

  info(message: string, meta?: unknown): void {
    console.log(this.formatMessage('info', message, meta))
  }

  warn(message: string, meta?: unknown): void {
    console.warn(this.formatMessage('warn', message, meta))
  }

  error(message: string, meta?: unknown): void {
    console.error(this.formatMessage('error', message, meta))
  }

  debug(message: string, meta?: unknown): void {
    if (process.env.NODE_ENV === 'development') {
      console.debug(this.formatMessage('debug', message, meta))
    }
  }
}

export const logger = new Logger()
