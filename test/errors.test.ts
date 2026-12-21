import { describe, expect, it } from 'vitest';
import { friendly, RULES, ES_ERRORS } from '../src/errors';
import { parseError } from '../src/go-core';
import { runGo } from './harness';

const P = (b: string, imp = '"fmt"', pre = '') => `package main\n\nimport ${imp}\n\n${pre}func main() {\n${b}\n}\n`;
// Real Go snippets -> the friendly kind they must map to (real go/types + yaegi messages).
const SNIPPETS: [string, string][] = [
  [P('\tfmt.Println("hola)'), 'unclosed-string'],
  [P('\tfmt.Println("hola"'), 'unclosed-paren'],
  [P('\tif true {\n\t\tfmt.Println(1)'), 'unclosed-brace'],
  [P('\tfor i := 0; i < 3; i++ \n\t\tfmt.Println(i)\n\t}'), 'missing-brace'],
  [P('\tx := 1\n\tif x = 1 {\n\t\tfmt.Println(x)\n\t}'), 'assign-in-if'],
  [P('\tfmt.Println(1 +)'), 'syntax'],
  [P('\tx := 1'), 'unused-var'],
  ['package main\n\nimport "fmt"\n\nfunc main() {\n}\n', 'unused-import'],
  [P('\tfmt.Println(1)', '(\n\t"fmt"\n\t"os"\n)'), 'import-unavailable'],
  [P('\tfmt.println(1)'), 'lowercase-export'],
  [P('\tfmt.Prinln(1)'), 'undefined-member'],
  [P('\tfmt.Println(y)'), 'undefined'],
  [P('\th := H{}\n\tfmt.Println(h.vida)', '"fmt"', 'type H struct{ Vida int }\n\n'), 'field-case'],
  [P('\th := H{}\n\th.Curar()\n\tfmt.Println(h)', '"fmt"', 'type H struct{ Vida int }\n\n'), 'no-field'],
  [P('\tvar f F = C{}\n\tfmt.Println(f)', '"fmt"', 'type F interface{ Area() int }\ntype C struct{}\n\n'), 'not-implement'],
  [P('\tn := 3\n\tfmt.Println("vidas: " + n)'), 'mismatched'],
  [P('\tvar s string = nil\n\tfmt.Println(s)'), 'nil-value'],
  [P('\tvar x int = "hola"\n\tfmt.Println(x)'), 'cannot-use'],
  [P('\tx := 5\n\tx := 6\n\tfmt.Println(x)'), 'no-new-vars'],
  [P('\tx := par()\n\tfmt.Println(x)', '"fmt"', 'func par() (int, int) { return 1, 2 }\n\n'), 'assign-mismatch'],
  [P('\tfmt.Println(d())', '"fmt"', 'func d(n int) int { return n }\n\n'), 'not-enough-args'],
  [P('\tfmt.Println(d(1, 2))', '"fmt"', 'func d(n int) int { return n }\n\n'), 'too-many-args'],
  [P('\tfmt.Println(d(1))', '"fmt"', 'func d(n int) int {\n\tn * 2\n}\n\n'), 'not-used'],
  [P('\tfmt.Println(d(1))', '"fmt"', 'func d(n int) int {\n\tif n > 0 {\n\t\treturn 1\n\t}\n}\n\n'), 'missing-return'],
  [P('\tconst x = 1\n\tx = 2\n\tfmt.Println(x)'), 'const-assign'],
  [P('\tvar a [3]int\n\ta[5] = 1\n\tfmt.Println(a)'), 'index-const'],
  [P('\tl := []int{1, 2, 3}\n\ti := 5\n\tfmt.Println(l[i])'), 'index-range'],
  [P('\tvar m map[string]int\n\tm["a"] = 1\n\tfmt.Println(m)'), 'nil-map'],
  [P('\tvar h *H\n\tfmt.Println(h.V)', '"fmt"', 'type H struct{ V int }\n\n'), 'nil-pointer'],
  [P('\ta, b := 1, 0\n\tfmt.Println(a / b)'), 'div-zero'],
  [P('\tfmt.Println(f(1))', '"fmt"', 'func f(n int) int { return f(n + 1) }\n\n'), 'stack-overflow'],
  [P('\tfmt.Println(1)\n\tpanic("boom")'), 'panic'],
  [P('\tfor i := 0; ; i++ {\n\t\tfmt.Println(i)\n\t}'), 'output'],
];

describe('friendly errors with the real engine', () => {
  for (const [code, kind] of SNIPPETS) {
    it(`${kind}`, async () => {
      const r = await runGo(code);
      expect(r.error, code).toBeDefined();
      expect(friendly(r.error!).kind, r.error!.message).toBe(kind);
    });
  }
  it('timeout maps', () => {
    expect(friendly(parseError('kodeboom: timeout')).kind).toBe('timeout');
  });
  it('every rule has Spanish text, and placeholders get filled', async () => {
    for (const r of RULES) expect(ES_ERRORS[r.kind], r.kind).toBeTruthy();
    const f = friendly((await runGo(P('\tfmt.println(1)'))).error!);
    expect(f.title).toContain('Println');
    expect(f.title).not.toMatch(/\{\w+\}/);
  });
  it('compile errors carry the line; panics show the real Go text', async () => {
    const r = await runGo(P('\tfmt.Println(1)\n\tfmt.Println(y)'));
    expect(r.error!.line).toBe(7);
    const p = await runGo(P('\tl := []int{}\n\ti := 2\n\tfmt.Println(l[i])'));
    expect(friendly(p.error!).real).toBe('panic: runtime error: index out of range');
  });
});

describe('sandbox', () => {
  it('only the allowed stdlib can be imported', async () => {
    for (const pkg of ['os', 'net/http', 'syscall', 'unsafe', 'syscall/js', 'reflect', 'io', 'os/exec']) {
      const r = await runGo(`package main\n\nimport x "${pkg}"\n\nvar _ = x.Foo\n\nfunc main() {}\n`);
      expect(friendly(r.error!).kind, pkg).toBe('import-unavailable');
    }
  });
  it('a goroutine panic kills the program, and the next run gets a fresh one', async () => {
    const r = await runGo(P('\tgo func() { panic("x") }()\n\tfor i := 0; i < 1000000; i++ {\n\t}\n\tfmt.Println(1)'));
    expect(r.error?.name).toBe('Panic');
    const r2 = await runGo(P('\tfmt.Println("vivo")'));
    expect(r2.logs[0]?.text).toBe('vivo');
  });
  it('checks can call the learner functions, and their output stays out', async () => {
    const r = await runGo(P('\tfmt.Println("una vez")', '"fmt"', 'func doble(n int) int { return n * 2 }\n\n'), 'doble(21)');
    expect(r.check).toBe(42);
    expect(r.logs.map((l) => l.text)).toEqual(['una vez']);
  });
  it('caps output', async () => {
    const r = await runGo(P('\tfor i := 0; i < 100000; i++ {\n\t\tfmt.Println("spam spam spam")\n\t}'));
    expect(r.logs.length).toBeLessThanOrEqual(401);
  });
});
