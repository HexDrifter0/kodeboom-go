//go:build js && wasm

// Kodeboom Go engine: the yaegi interpreter compiled to WebAssembly, with a
// hand-picked standard library (no os, net, io/fs, syscall, unsafe, reflect).
package main

import (
	"bytes"
	"embed"
	"context"
	"encoding/json"
	"fmt"
	"go/ast"
	"go/parser"
	"go/scanner"
	"go/token"
	"go/types"
	"strings"
	"syscall/js"
	"time"

	"github.com/traefik/yaegi/interp"
	"golang.org/x/tools/go/gcexportdata"
	"kodeboom/goeng/syms"
)

const maxOut = 64 * 1024

var errTooMuch = fmt.Errorf("kodeboom: too much output")

type capped struct{ b bytes.Buffer }

func (c *capped) Write(p []byte) (int, error) {
	if c.b.Len()+len(p) > maxOut {
		// fmt.Println ignores write errors, so a loop would keep going forever: stop it hard.
		panic(errTooMuch)
	}
	return c.b.Write(p)
}

//go:embed export/*.x
var exportFS embed.FS

// stdImporter gives go/types the real types of the stdlib packages learners may
// import (compiler export data embedded at build time), so compile errors are
// exactly what "go build" prints. Anything else isn't available here.
type stdImporter struct {
	fset *token.FileSet
	pkgs map[string]*types.Package
}

func (im *stdImporter) Import(path string) (*types.Package, error) {
	if p := im.pkgs[path]; p != nil && p.Complete() {
		return p, nil
	}
	b, err := exportFS.ReadFile("export/" + strings.ReplaceAll(path, "/", "_") + ".x")
	if err != nil {
		return nil, fmt.Errorf("package %s is not available in Kodeboom", path)
	}
	return gcexportdata.Read(bytes.NewReader(b), im.fset, im.pkgs, path)
}

// typecheck returns the first compile error the real Go compiler would give, or "".
func typecheck(code string) string {
	fset := token.NewFileSet()
	f, err := parser.ParseFile(fset, "main.go", code, parser.AllErrors|parser.SkipObjectResolution)
	if err != nil {
		if l, ok := err.(scanner.ErrorList); ok && len(l) > 0 {
			return fmt.Sprintf("./main.go:%d:%d: syntax error: %s", l[0].Pos.Line, l[0].Pos.Column, l[0].Msg)
		}
		return err.Error()
	}
	first := ""
	conf := types.Config{Importer: &stdImporter{fset, map[string]*types.Package{}}, Error: func(e error) {
		if te, ok := e.(types.Error); ok && first == "" {
			pos := fset.Position(te.Pos)
			first = fmt.Sprintf("./main.go:%d:%d: %s", pos.Line, pos.Column, te.Msg)
		}
	}}
	_, _ = conf.Check("main", fset, []*ast.File{f}, nil)
	return first
}

type result struct {
	Out      string `json:"out"`
	Err      string `json:"err"`
	Check    string `json:"check,omitempty"`
	CheckErr string `json:"checkErr,omitempty"`
}

// run evaluates the learner's program (which runs main), then, if given, a Go
// expression in the same interpreter so level checks can call the learner's
// functions and read package-level variables. The check value comes back as JSON.
func run(code, check string, ms int) (res result) {
	res.Out, res.Err = exec(code, check, ms, &res)
	return
}

func exec(code, check string, ms int, res *result) (out, errOut string) {
	if u := typecheck(code); u != "" {
		return "", u
	}
	o, e := &capped{}, &capped{}
	i := interp.New(interp.Options{Stdout: o, Stderr: e, Stdin: strings.NewReader(""), GoPath: "/nonexistent"})
	if err := i.Use(syms.Symbols); err != nil {
		return "", err.Error()
	}
	ctx, cancel := context.WithTimeout(context.Background(), time.Duration(ms)*time.Millisecond)
	defer cancel()
	defer func() {
		if r := recover(); r != nil {
			errOut = fmt.Sprintf("panic: %v", r)
			if strings.Contains(errOut, errTooMuch.Error()) {
				errOut = errTooMuch.Error()
			}
			out = o.b.String()
		}
	}()
	_, err := i.EvalWithContext(ctx, code)
	out = o.b.String()
	if err != nil {
		if ctx.Err() != nil {
			return out, "kodeboom: timeout"
		}
		return out, err.Error()
	}
	errOut = e.b.String()
	if check != "" {
		// yaegi runs main again after evaluating in package main: silence that run.
		o.b.Reset()
		func() {
			defer func() {
				if r := recover(); r != nil {
					res.CheckErr = fmt.Sprint(r)
				}
			}()
			expr := check
			// A check can be a helper declaration: "func kbCheck() T { ... }". Declare it, then call it.
			if strings.HasPrefix(check, "func kbCheck()") {
				if _, cerr := i.EvalWithContext(ctx, check); cerr != nil {
					res.CheckErr = cerr.Error()
					return
				}
				expr = "kbCheck()"
			}
			v, cerr := i.EvalWithContext(ctx, expr)
			if cerr != nil {
				res.CheckErr = cerr.Error()
				return
			}
			var val any
			if v.IsValid() && v.CanInterface() {
				val = v.Interface()
			}
			b, jerr := json.Marshal(val)
			if jerr != nil {
				res.CheckErr = jerr.Error()
				return
			}
			res.Check = string(b)
		}()
	}
	return out, errOut
}

func main() {
	js.Global().Set("kbGoRun", js.FuncOf(func(this js.Value, a []js.Value) any {
		b, _ := json.Marshal(run(a[0].String(), a[1].String(), a[2].Int()))
		return string(b)
	}))
	select {}
}
