// Shared by the worker and the tests: runs learner Go through the yaegi engine
// (public/go.wasm, built from engine/) and turns its output into structured errors.
import type { RawError } from './errors';

export interface LogLine {
  level: 'log' | 'error';
  text: string;
}
export interface RunResult {
  logs: LogLine[];
  error?: RawError;
  check?: unknown;
  checkError?: string;
}

/** The function engine/main.go installs on globalThis. */
export type GoRun = (code: string, check: string, ms: number) => string;

export const MAX_LINES = 400;
export const MAX_CODE = 20000;
export const ENGINE_MS = 4000;

const POS = /^(?:\.\/main\.go:|_\.go:)?(\d+):(\d+):\s*/;

export function parseError(raw: string): RawError {
  let message = raw.trim();
  if (message === 'kodeboom: timeout') return { name: 'Timeout', message: 'timeout' };
  if (message === 'kodeboom: too much output') return { name: 'Output', message: 'too much output' };
  const m = message.match(POS);
  if (m) {
    message = message.slice(m[0].length).replace(/^_\.go:\d+:\d+:\s*/, '');
    return { name: 'CompileError', message, line: Number(m[1]) };
  }
  message = message.replace(/^panic:\s*/, '');
  // yaegi runs on reflect: give back the message the real Go runtime prints.
  if (/^reflect: (slice|array|string) index out of range/.test(message)) message = 'runtime error: index out of range';
  else if (/on zero Value|nil pointer/.test(message)) message = 'runtime error: invalid memory address or nil pointer dereference';
  else if (/Maximum call stack|too much recursion/i.test(message)) message = 'runtime: goroutine stack exceeds 1000000000-byte limit\nfatal error: stack overflow';
  return { name: 'Panic', message };
}

export interface RunOpts {
  check?: string;
  onLog?: (l: LogLine) => void;
}

export function runWith(run: GoRun, code: string, opts: RunOpts = {}): RunResult {
  const res: RunResult = { logs: [] };
  const emit = (l: LogLine) => {
    if (res.logs.length < MAX_LINES) {
      res.logs.push(l);
      opts.onLog?.(l);
    } else if (res.logs.length === MAX_LINES) {
      const e: LogLine = { level: 'error', text: '… (too many lines, stopping here)' };
      res.logs.push(e);
      opts.onLog?.(e);
    }
  };
  let r: { out: string; err: string; check?: string; checkErr?: string };
  try {
    const raw = run(code.slice(0, MAX_CODE), opts.check ?? '', ENGINE_MS);
    if (typeof raw !== 'string') throw new Error('Go program has already exited');
    r = JSON.parse(raw);
  } catch (e) {
    r = { out: '', err: `panic: ${String((e as Error)?.message ?? e)}` };
  }
  const lines = r.out.split('\n');
  if (lines.at(-1) === '') lines.pop();
  for (const t of lines) emit({ level: 'log', text: t });
  if (r.err) {
    const e = parseError(r.err);
    res.error = e;
    const label = e.name === 'CompileError' ? `./main.go:${e.line}:` : 'panic:';
    emit({ level: 'error', text: e.name === 'Timeout' ? 'timeout' : `${label} ${e.message}` });
  } else if (opts.check) {
    if (r.checkErr) res.checkError = r.checkErr;
    else if (r.check !== undefined) {
      try {
        res.check = JSON.parse(r.check);
      } catch {
        res.checkError = 'check returned bad json';
      }
    }
  }
  return res;
}
