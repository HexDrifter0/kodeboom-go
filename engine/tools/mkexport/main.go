//go:build !wasm

// mkexport writes the compiler export data (types only, no code) of the stdlib
// packages learners may import into ../export, for go/types inside the wasm.
package main

import (
	"bufio"
	"io"
	"os"
	"os/exec"
	"strings"

	"golang.org/x/tools/go/gcexportdata"
)

var Pkgs = []string{"fmt", "strings", "strconv", "math", "errors", "sort", "unicode", "unicode/utf8", "slices", "maps", "math/rand", "time"}

func main() {
	out, err := exec.Command("go", append([]string{"list", "-export", "-f", "{{.ImportPath}} {{.Export}}"}, Pkgs...)...).Output()
	if err != nil {
		panic(err)
	}
	for _, l := range strings.Split(strings.TrimSpace(string(out)), "\n") {
		p, f, _ := strings.Cut(l, " ")
		in, err := os.Open(f)
		if err != nil {
			panic(err)
		}
		r, err := gcexportdata.NewReader(bufio.NewReader(in))
		if err != nil {
			panic(err)
		}
		b, _ := io.ReadAll(r)
		in.Close()
		if err := os.WriteFile("export/"+strings.ReplaceAll(p, "/", "_")+".x", b, 0o644); err != nil {
			panic(err)
		}
	}
}
