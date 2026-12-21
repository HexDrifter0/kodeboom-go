// Runs learner code on the same engine as the worker (public/go.wasm), so tests see real Go errors.
import { readFileSync } from 'node:fs';
import { GoEngine } from '../src/go-engine';
import type { RunResult } from '../src/go-core';
import type { Level } from '../src/levels';

let engine: Promise<GoEngine> | null = null;
export const getEngine = () =>
  (engine ??= WebAssembly.compile(readFileSync(new URL('../public/go.wasm', import.meta.url))).then((m) => new GoEngine(m)));

export async function runGo(code: string, check?: string): Promise<RunResult> {
  return (await getEngine()).exec(code, { check });
}

export async function runLevel(level: Level, code: string, stage: 'break' | 'fix'): Promise<RunResult> {
  const st = stage === 'break' ? level.breakIt : level.fixIt;
  return runGo(code, st.check);
}
