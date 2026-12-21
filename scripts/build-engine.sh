#!/bin/sh
# Rebuilds public/go.wasm from engine/ (yaegi + a hand-picked stdlib). Needs Go 1.27+.
# The wasm is committed so CI and Pages don't need a Go toolchain; CI checks its hash
# matches engine/go.wasm.sha256 so it can't drift from the source unnoticed.
set -e
cd "$(dirname "$0")/../engine"
go run ./tools/mkexport
GOOS=js GOARCH=wasm go build -buildvcs=false -trimpath -ldflags="-s -w -buildid=" -o ../public/go.wasm .
cp "$(go env GOROOT)/lib/wasm/wasm_exec.js" ../src/wasm_exec.js
cd .. && sha256sum public/go.wasm | cut -d' ' -f1 > engine/go.wasm.sha256
