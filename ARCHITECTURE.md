# Architecture

## Files

- `engine/`: the Go side. `main.go` exposes `kbGoRun(code, check, ms)` to JS. It first type-checks the program with `go/types`, using compiler export data for the allowed packages embedded from `engine/export/*.x` (built by `tools/mkexport`), so compile errors are the ones `go build` gives. Then it runs it with yaegi, using only the symbols in `engine/syms` (fmt, strings, strconv, math, errors, sort, unicode, unicode/utf8, slices, maps, math/rand, time). Output goes into a 64 KB capped buffer; going over it panics the run (Println ignores write errors, so a soft error would loop forever). The level check is evaluated after `main` in the same interpreter (output silenced) and returned as JSON. A check can also be a `func kbCheck() T {...}` declaration, which is declared and then called.
- `scripts/build-engine.sh`: reproducible build (`-trimpath`, fixed flags) to `public/go.wasm` (~16 MB, cached a week, not committed) and its sha256 in `engine/go.wasm.sha256`. CI builds it and runs `verify-engine`.
- `src/go-core.ts`: `runWith` and `parseError`: turns the engine JSON into console lines and one error (`CompileError` with line, `Panic`, `Timeout`, `Output`). Reflect panics from the interpreter are mapped to the messages the real Go runtime prints.
- `src/go-engine.ts`: loads `wasm_exec.js` + the wasm. If a goroutine panics, the Go runtime exits; the engine catches the crash output and starts a fresh instance.
- `src/exec-worker.ts`: built separately (`vite.worker.config.ts`) to `dist/exec-worker.js`. Calls `lockWorkerGlobals` before the engine starts.
- `src/runner.ts`: one warm worker, timeout. yaegi cannot interrupt a tight `for {}`, so the page terminates the worker and starts a fresh one.
- `src/levels.ts`: the 13 levels. `src/errors.ts`: real Go error -> friendly text.
- `src/progress.ts`, `src/theme.*`, `public/theme-boot.js`, `src/main.ts`: same as the other Kodeboom courses.

## Security model

| Layer | What it does |
| --- | --- |
| Imports | Only the whitelisted stdlib packages exist, both for the type checker and the interpreter. `os`, `io`, `net/*`, `syscall`, `syscall/js`, `unsafe`, `reflect`, `os/exec` fail as "could not import" (tested). |
| Interpreter | yaegi with no `unsafe`, no syscalls and no file system; it cannot reach the page, the disk or the network. |
| Worker | `lockWorkerGlobals` removes fetch, XHR, WebSocket, importScripts, IndexedDB, caches and friends from the worker before the engine runs. No DOM, cookies or page storage. Worker CSP: `script-src 'self' 'wasm-unsafe-eval'` (needed to compile wasm, no JS eval), `connect-src 'self'` (only to fetch `/go.wasm`). |
| Page CSP | `default-src 'none'`, no `unsafe-*`, `frame-ancestors 'none'`. |
| Limits | 64 KB / 400 lines of output, 20k chars of code, engine context timeout plus a hard worker timeout. |

`test/headers.test.ts` fails CI if either CSP loosens; `test/errors.test.ts` checks the import whitelist and goroutine-panic recovery. CI builds `go.wasm` from `engine/` with a pinned Go 1.27.5 (the wasm is not committed), checks it against the reviewed `engine/go.wasm.sha256`, and runs `govulncheck` on the engine's Go dependencies.

## Simplify pass

2026-12-21, by ChatGPT (a different AI from the builder), before the security review: two behaviour-preserving cuts in `engine/main.go` (a redundant `||` branch in the type-check error filter, and a duplicate `out = o.b.String()`). Tests green after.

## Pre-release security review

Reviewed on 2026-12-21 by ChatGPT (a different AI from the one that wrote the code; DeepSeek was unavailable), 12 points:

| # | Point | Result |
| --- | --- | --- |
| 1 | Secrets | PASS |
| 2 | Headers / CSP | PASS |
| 3 | CORS | NA |
| 4 | Rate limits | NA |
| 5 | Upload limits | NA |
| 6 | Dependencies | NA (JS audited; Go deps now covered by govulncheck) |
| 7 | Debug off | PASS |
| 8 | Private files exposed | PASS |
| 9 | Sandbox escape / input validation | PASS |
| 10 | XSS | PASS |
| 11 | Storage / privacy | PASS |
| 12 | CI security | FAIL -> fixed |

Fixed: #12, `verify-engine` alone only compared the committed wasm with a committed hash (both replaceable together). the wasm is no longer committed: CI builds it from source with a pinned toolchain and checks the hash. Also added `govulncheck` (v1.11.0, no vulnerabilities found).
