# Kodeboom Go

**Aprende Go rompiéndolo.** 13 niveles + una tienda como proyecto final. Go de verdad (el idioma de Docker, Kubernetes y media nube) en tu navegador, con los errores del compilador explicados de colega a colega. Gratis, sin cuentas.

Live: https://kodeboom-go.pages.dev · Roadmap: https://kodeboom.pages.dev

Every level has two steps:

1. **Rómpelo 💥:** you get working code and a challenge to break it in a specific way. The real Go error (compile error, as `go build` would print it, or a runtime panic) is caught and explained "de colega a colega", with the raw message next to it.
2. **Arréglalo 🔧:** you fix it and hit a goal that is checked automatically (a hidden Go expression runs after your `main` and can call your functions and types).

Levels: `fmt.Println`, `:=` and unused variables, types that don't mix, packages and capital letters, if/else, the one `for`, functions with types, errors as values (`err != nil`), slices, maps, structs with methods, interfaces, and the final project **the hero's shop**.

## How it works

The [yaegi](https://github.com/traefik/yaegi) Go interpreter (Apache-2.0) plus the official `go/types` type checker, compiled with Go to one WebAssembly file, run in a Web Worker. The type checker uses real compiler export data for the allowed packages, so compile errors match `go build` (unused variables and imports included). Only a small stdlib whitelist can be imported: no `os`, no network, no `unsafe`, no `syscall/js`. Endless loops are stopped by killing the worker. Nothing is sent to a server. Details in [ARCHITECTURE.md](ARCHITECTURE.md).

## Run it

```bash
bun install
bun run dev
bun run check          # typecheck + tests (real engine) + build
bun run verify-engine  # public/go.wasm matches engine/go.wasm.sha256
```

The engine (`public/go.wasm`, ~16 MB) is not committed. Build it with `sh scripts/build-engine.sh` (Go 1.27.5) before `bun run dev`; the build is reproducible and must match `engine/go.wasm.sha256`.

## UI polish checklist (also the prompt for any AI touching the UI)

Keep every change inside these rules:

- No layout shift: reserve space for async content (console, status, fonts).
- Touch targets at least 44×44 px.
- Tabular numbers for counters, XP and line numbers.
- Line length around 65ch for reading text.
- No widows: `text-wrap: balance` on headings, `pretty` on paragraphs.
- Motion: ease-out, small stagger, interruptible (CSS transitions, no JS-locked animations), and off with `prefers-reduced-motion`.
- Clear affordance: buttons look pressable, visible focus ring.
- Skeleton/loading states instead of blank areas while the engine loads.
- Good empty and completed states (empty console, level done, course done).
- Progressive disclosure: hints and raw errors after the friendly line, not before.
- Safe area insets on notched phones.
- Tinted neutrals (no pure grey), themes written in OKLCH.
- Colour 60-30-10: 60% neutral paper, 30% ink/surfaces, 10% accent.
- One accent per language site (Go: gopher cyan, `--accent`), used in at most 3 places: the main CTA (Run), progress, and the active level. Neutrals are tinted toward it.
- Blur test: blur the screenshot; the CTA and the active level must still be the first things you see.

AI helpers: answer tersely, send minimal diffs, and don't change behaviour you weren't asked to change.

## Languages

Español, English, Português (BR), Français, Deutsch, Italiano. Add `?lang=en` (or pt, fr, de, it) to force one.

## License

MIT for this code. Go's standard library and `go/types` are BSD-3-Clause, yaegi is Apache-2.0. Part of Kodeboom by HexDrifter.
