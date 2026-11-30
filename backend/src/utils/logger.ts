/**
 * NurAuto File Logger
 * - All logs → logs/app.log (JSON-lines, day-rotated)
 * - Errors  → logs/error.log (JSON-lines, day-rotated)
 * - Keeps last 14 days of each, auto-creates dirs
 * - Console output preserved as before (pm2 also captures it)
 */

import fs from 'fs';
import path from 'path';

export enum LogLevel {
  INFO = 'INFO',
  WARN = 'WARN',
  ERROR = 'ERROR',
  DEBUG = 'DEBUG',
}

const LOG_DIR = path.join(process.cwd(), 'logs');
const KEEP_DAYS = 14;

let ensured = false;

function ensureDir(): void {
  if (ensured) return;
  try {
    fs.mkdirSync(LOG_DIR, { recursive: true });

    // Purge logs older than KEEP_DAYS
    const cutoff = Date.now() - KEEP_DAYS * 24 * 60 * 60 * 1000;
    for (const f of fs.readdirSync(LOG_DIR)) {
      const m = f.match(/^(app|error)-(\d{4}-\d{2}-\d{2})\.log$/);
      if (!m) continue;
      const t = new Date(`${m[2]}T00:00:00Z`).getTime();
      if (!Number.isNaN(t) && t < cutoff) {
        try { fs.unlinkSync(path.join(LOG_DIR, f)); } catch { /* ignore */ }
      }
    }
  } catch {
    // disk issues — console still works
  }
  ensured = true;
}

function dayStamp(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function append(file: string, line: string): void {
  ensureDir();
  try {
    fs.appendFileSync(path.join(LOG_DIR, file), line, { encoding: 'utf-8' });
  } catch {
    // never crash the app on log write
  }
}

class Logger {
  private write(level: LogLevel, message: string, ...args: any[]): void {
    const timestamp = new Date().toISOString();
    const formattedMessage = `[${timestamp}] [${level}] ${message}`;

    // Console (unchanged behavior — pm2 captures it too)
    if (level === LogLevel.ERROR) {
      console.error(formattedMessage, ...args);
    } else if (level === LogLevel.WARN) {
      console.warn(formattedMessage, ...args);
    } else if (level === LogLevel.DEBUG && process.env.NODE_ENV !== 'production') {
      console.debug(formattedMessage, ...args);
    } else {
      console.log(formattedMessage, ...args);
    }

    // File — JSON lines for easy parsing
    const now = new Date();
    const entry = {
      ts: timestamp,
      level,
      message,
      ...(args.length === 1 && args[0] instanceof Error
        ? { error: args[0].message, stack: args[0].stack }
        : {}),
      ...(args.length === 1 && !(args[0] instanceof Error) ? { detail: safe(args[0]) } : {}),
      ...(args.length > 1 ? { args: args.map((a) => safe(a)) } : {}),
    };
    const line = JSON.stringify(entry) + '\n';

    append(`app-${dayStamp(now)}.log`, line);
    if (level === LogLevel.ERROR || level === LogLevel.WARN) {
      append(`error-${dayStamp(now)}.log`, line);
    }
  }

  info(message: string, ...args: any[]): void {
    this.write(LogLevel.INFO, message, ...args);
  }

  warn(message: string, ...args: any[]): void {
    this.write(LogLevel.WARN, message, ...args);
  }

  error(message: string, ...args: any[]): void {
    this.write(LogLevel.ERROR, message, ...args);
  }

  debug(message: string, ...args: any[]): void {
    this.write(LogLevel.DEBUG, message, ...args);
  }
}

function safe(v: unknown): unknown {
  if (v === undefined) return undefined;
  try {
    if (v instanceof Error) return { error: v.message, stack: v.stack };
    return JSON.parse(JSON.stringify(v));
  } catch {
    return String(v);
  }
}

export const logger = new Logger();
