// Owns the Go runtime instance. An unrecovered panic in a learner goroutine makes the
// whole Go program exit (that's real Go too), so after any crash we start a fresh
// instance from the already-compiled module. Shared by the worker and the tests.
import './wasm_exec.js';
import { runWith, type GoRun, type RunOpts, type RunResult } from './go-core';

declare const Go: new () => {
  importObject: WebAssembly.Imports; exited: boolean; run(i: WebAssembly.Instance): Promise<void>;
  _scheduledTimeouts: Map<number, ReturnType<typeof setTimeout>>; _resume(): void;
};

// wasm_exec sends the Go runtime's own stdout/stderr (crash reports) here.
let crashOut = '';
const fsShim = (globalThis as unknown as { fs: { writeSync(fd: number, b: Uint8Array): number } }).fs;
const dec = new TextDecoder();
fsShim.writeSync = (_fd, b) => {
  if (crashOut.length < 4000) crashOut += dec.decode(b);
  return b.length;
};

export class GoEngine {
  private run: GoRun | null = null;
  private go: InstanceType<typeof Go> | null = null;
  constructor(private readonly module: WebAssembly.Module) {}

  private async start(): Promise<GoRun> {
    const go = new Go();
    const instance = await WebAssembly.instantiate(this.module, go.importObject);
    delete (globalThis as { kbGoRun?: GoRun }).kbGoRun;
    void go.run(instance);
    const run = (globalThis as { kbGoRun?: GoRun }).kbGoRun;
    if (!run) throw new Error('Go did not start');
    this.go = go;
    return (this.run = run);
  }

  async exec(code: string, opts: RunOpts = {}): Promise<RunResult> {
    const run = this.run && !this.go?.exited ? this.run : await this.start();
    crashOut = '';
    const res = runWith(run, code, opts);
    if (this.go?.exited || res.error?.message.includes('already exited')) {
      this.run = null;
      // The dead instance may still have timers queued (time.Sleep, the scheduler): drop them.
      if (this.go) {
        for (const t of this.go._scheduledTimeouts.values()) clearTimeout(t);
        this.go._scheduledTimeouts.clear();
        this.go._resume = () => {};
      }
      // "panic: boom\n\ngoroutine 7 [running]: ..." -> keep the first line, like a terminal would show first.
      const msg = crashOut.match(/panic: ([^\n]*)/)?.[1] ?? crashOut.split('\n')[0] ?? 'crash';
      const err = { name: 'Panic', message: msg.replace(/ \[recovered[^\]]*\]$/, '') };
      res.logs = res.logs.filter((l) => l.level !== 'error');
      res.logs.push({ level: 'error', text: `panic: ${err.message}` });
      res.error = err;
      delete res.check;
    }
    return res;
  }
}
