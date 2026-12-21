// Go sandbox worker: loads the yaegi engine (go.wasm) once and runs code on request.
// Learner Go can only import the hand-picked stdlib in engine/syms (no os, net, syscall, unsafe).
// The page kills this worker if a run hangs (yaegi can't interrupt a tight loop).
import { GoEngine } from './go-engine';
import { lockWorkerGlobals } from './worker-lock';

const post = (m: unknown) => (self as unknown as Worker).postMessage(m);

const ready = (async () => {
  const engine = new GoEngine(await WebAssembly.compileStreaming(fetch('/go.wasm')));
  lockWorkerGlobals(); // the module is compiled; nothing below needs network or storage
  const r = await engine.exec('package main\nimport "fmt"\nfunc main() { fmt.Print(1) }');
  if (r.logs[0]?.text !== '1') throw new Error('Go did not start');
  return engine;
})();

ready.then(
  () => post({ type: 'ready' }),
  (e: unknown) => post({ type: 'boot-error', message: String((e as Error)?.message ?? e) }),
);

self.onmessage = async (ev: MessageEvent) => {
  const m = ev.data as { type: string; code: string; check?: string };
  if (m.type !== 'run') return;
  const engine = await ready;
  post({ type: 'start' });
  if (String(m.code).length > 20000) {
    post({ type: 'done', error: { name: 'Panic', message: 'kodeboom: code too long (max 20000 characters)' } });
    return;
  }
  try {
    const r = await engine.exec(String(m.code), { check: m.check });
    for (const l of r.logs) post({ type: 'log', ...l });
    post({ type: 'done', error: r.error, check: r.check, checkError: r.checkError });
  } catch (e) {
    post({ type: 'done', error: { name: 'Panic', message: String((e as Error)?.message ?? e) } });
  }
};
