import { describe, expect, it, afterAll } from 'vitest';
import { LEVELS, localizeLevels, nudgeText, setCodeMap, textOf, tok } from '../src/levels';
import { friendly, ES_ERRORS, RULES } from '../src/errors';
import { PACKS } from '../src/locales';
import { LOCALES } from '../src/i18n';
import { runLevel } from './harness';

const P = (body: string, imp = '"fmt"', pre = '') => `package main\n\nimport ${imp}\n\n${pre}func main() {\n${body}}\n`;
const PK = '(\n\t"fmt"\n\t"strings"\n)';
const ER = '(\n\t"errors"\n\t"fmt"\n)';
const COMPRAR = 'func comprar(oro int, precio int) (int, error) {\n\tif oro < precio {\n\t\treturn oro, errors.New("no te llega")\n\t}\n\treturn oro - precio, nil\n}\n\n';
const HEROE = 'type Heroe struct {\n\tNombre string\n\tVida   int\n}\n\nfunc (h *Heroe) Recibir(danio int) {\n\th.Vida -= danio\n}\n\n';
const CURAR = 'func (h *Heroe) Curar(n int) {\n\th.Vida += n\n\tif h.Vida > 10 {\n\t\th.Vida = 10\n\t}\n}\n\n';
const FORMAS = 'type Forma interface {\n\tArea() int\n}\n\ntype Cuadrado struct{ Lado int }\n\nfunc (c Cuadrado) Area() int { return c.Lado * c.Lado }\n\ntype Rect struct{ Ancho, Alto int }\n\n';
const SHOP = (buscarTail: string, extra: string) => `type Objeto struct {\n\tNombre string\n\tPrecio int\n}\n\nvar tienda = []Objeto{{"espada", 30}, {"pocion", 5}, {"escudo", 20}}\n\nfunc buscar(nombre string) (Objeto, error) {\n\tfor _, o := range tienda {\n\t\tif o.Nombre == nombre {\n\t\t\treturn o, nil\n\t\t}\n\t}\n${buscarTail}}\n\n${extra}`;
const COMPRA_OK = 'func comprar(oro int, nombres []string) (int, error) {\n\tfor _, n := range nombres {\n\t\to, err := buscar(n)\n\t\tif err != nil {\n\t\t\treturn oro, err\n\t\t}\n\t\tif o.Precio > oro {\n\t\t\treturn oro, errors.New("no te llega")\n\t\t}\n\t\toro -= o.Precio\n\t}\n\treturn oro, nil\n}\n\n';
const COMPRA_BAD = 'func comprar(oro int, nombres []string) (int, error) {\n\tfor _, n := range nombres {\n\t\to, _ := buscar(n)\n\t\toro -= o.Precio\n\t}\n\treturn oro, nil\n}\n\n';
const MAIN_SHOP = '\to, err := buscar("espada")\n\tfmt.Println(o.Nombre, o.Precio, err)\n';

const CASES: Record<string, { broken: string; fixed: string; wrong?: string }> = {
  hola: { broken: P('\tfmt.Println("Hola, mundo)\n'), fixed: P('\tfmt.Println("Hola, Kodeboom")\n'), wrong: P('\tfmt.Println("Hola Kodeboom")\n') },
  variables: {
    broken: P('\tnombre := "Boomy"\n\tvidas := 3\n\toro := 10\n\tfmt.Println(nombre, vidas)\n'),
    fixed: P('\tnombre := "Boomy"\n\tvidas := 3\n\toro := 10\n\toro = oro + 5\n\tfmt.Println(nombre, vidas, oro)\n'),
    wrong: P('\tnombre := "Boomy"\n\tvidas := 3\n\toro := 15\n\tfmt.Println(nombre, vidas, oro)\n'),
  },
  tipos: {
    broken: P('\tpuntos := 150\n\tfmt.Println("Puntos: " + puntos)\n'),
    fixed: P('\tpuntos := 150\n\ttexto := fmt.Sprintf("Puntos: %d", puntos)\n\tfmt.Println(texto)\n'),
    wrong: P('\tpuntos := 150\n\tfmt.Println("Puntos:", puntos)\n'),
  },
  paquetes: {
    broken: P('\tgrito := strings.ToUpper("boom")\n\tfmt.println(grito)\n', PK),
    fixed: P('\tgrito := strings.ToUpper("boom")\n\tfmt.Println(strings.Repeat(grito, 3))\n', PK),
    wrong: P('\tgrito := strings.ToUpper("boom")\n\tfmt.Println(grito + grito + grito)\n', PK),
  },
  decisiones: {
    broken: P('\tvidas := 0\n\tif vidas = 0 {\n\t\tfmt.Println("Game over")\n\t} else {\n\t\tfmt.Println("Sigue jugando")\n\t}\n'),
    fixed: P('\tvidas := 1\n\tif vidas == 0 {\n\t\tfmt.Println("Game over")\n\t} else if vidas == 1 {\n\t\tfmt.Println("Última vida")\n\t} else {\n\t\tfmt.Println("Sigue jugando")\n\t}\n'),
    wrong: P('\tvidas := 1\n\tif vidas == 0 {\n\t\tfmt.Println("Game over")\n\t} else {\n\t\tfmt.Println("Última vida")\n\t}\n'),
  },
  bucles: {
    broken: P('\tfor i := 1; i <= 3; {\n\t\tfmt.Println("Ronda", i)\n\t}\n'),
    fixed: P('\ttotal := 0\n\tfor i := 1; i <= 10; i++ {\n\t\ttotal += i\n\t}\n\tfmt.Println("Total:", total)\n'),
    wrong: P('\ttotal := 0\n\tfor i := 1; i < 10; i++ {\n\t\ttotal += i\n\t}\n\tfmt.Println("Total:", total)\n'),
  },
  funciones: {
    broken: P('\tfmt.Println(doble())\n', '"fmt"', 'func doble(n int) int {\n\treturn n * 2\n}\n\n'),
    fixed: P('\tfmt.Println(doble(21), area(3, 4))\n', '"fmt"', 'func doble(n int) int {\n\treturn n * 2\n}\n\nfunc area(ancho int, alto int) int {\n\treturn ancho * alto\n}\n\n'),
    wrong: P('\tfmt.Println(doble(21), area(3, 4))\n', '"fmt"', 'func doble(n int) int {\n\treturn n * 2\n}\n\nfunc area(ancho int, alto int) int {\n\treturn ancho + alto + 5\n}\n\n'),
  },
  errores: {
    broken: P('\tresto := comprar(50, 20)\n\tfmt.Println(resto)\n', ER, COMPRAR),
    fixed: P('\tresto, err := comprar(10, 20)\n\tif err != nil {\n\t\tfmt.Println("Sin oro:", err)\n\t} else {\n\t\tfmt.Println(resto)\n\t}\n', ER, COMPRAR),
    wrong: P('\tresto, _ := comprar(10, 20)\n\tfmt.Println("Sin oro: no te llega", resto)\n', ER, COMPRAR),
  },
  slices: {
    broken: P('\tpuntos := []int{120, 80, 300}\n\ti := 3\n\tfmt.Println(puntos[i])\n'),
    fixed: P('\tpuntos := []int{120, 80, 300}\n\tpuntos = append(puntos, 50)\n\ttotal := 0\n\tfor _, p := range puntos {\n\t\ttotal += p\n\t}\n\tfmt.Println("Total:", total)\n'),
    wrong: P('\tpuntos := []int{120, 80, 300}\n\ttotal := 0\n\tfor _, p := range puntos {\n\t\ttotal += p\n\t}\n\tfmt.Println("Total:", total)\n'),
  },
  maps: {
    broken: P('\tvar inv map[string]int\n\tinv["espada"] = 1\n\tfmt.Println(inv["pocion"], inv["espada"])\n'),
    fixed: P('\tinv := make(map[string]int)\n\tbotin := []string{"oro", "gema", "oro"}\n\tfor _, cosa := range botin {\n\t\tinv[cosa]++\n\t}\n\tfmt.Println(inv["oro"])\n'),
    wrong: P('\tinv := map[string]int{}\n\tinv["oro"] = 2\n\tfmt.Println(inv["oro"])\n'),
  },
  structs: {
    broken: P('\th := Heroe{Nombre: "Boomy", Vida: 10}\n\th.Recibir(3)\n\tfmt.Println(h.Nombre, h.vida)\n', '"fmt"', HEROE),
    fixed: P('\th := Heroe{Nombre: "Boomy", Vida: 10}\n\th.Recibir(3)\n\th.Curar(5)\n\tfmt.Println(h.Nombre, h.Vida)\n', '"fmt"', HEROE + CURAR),
    wrong: P('\th := Heroe{Nombre: "Boomy", Vida: 10}\n\th.Recibir(3)\n\th.Curar(5)\n\tfmt.Println(h.Nombre, h.Vida)\n', '"fmt"', HEROE + 'func (h Heroe) Curar(n int) {\n\th.Vida += n\n}\n\n'),
  },
  interfaces: {
    broken: P('\tformas := []Forma{Cuadrado{3}, Rect{2, 5}}\n\tfor _, f := range formas {\n\t\tfmt.Println(f.Area())\n\t}\n', '"fmt"', FORMAS),
    fixed: P('\tformas := []Forma{Cuadrado{3}, Rect{2, 5}}\n\tfmt.Println(total(formas))\n', '"fmt"', FORMAS + 'func (r Rect) Area() int { return r.Ancho * r.Alto }\n\nfunc total(fs []Forma) int {\n\tt := 0\n\tfor _, f := range fs {\n\t\tt += f.Area()\n\t}\n\treturn t\n}\n\n'),
    wrong: P('\tformas := []Forma{Cuadrado{3}, Rect{2, 5}}\n\tfmt.Println(total(formas))\n', '"fmt"', FORMAS + 'func (r Rect) Area() int { return r.Ancho + r.Alto }\n\nfunc total(fs []Forma) int {\n\tt := 0\n\tfor _, f := range fs {\n\t\tt += f.Area()\n\t}\n\treturn t\n}\n\n'),
  },
  proyecto: {
    broken: P(MAIN_SHOP, ER, SHOP('', '')),
    fixed: P('\tresto, err := comprar(60, []string{"espada", "escudo"})\n\tfmt.Println(resto, err)\n', ER, SHOP('\treturn Objeto{}, errors.New("no existe")\n', COMPRA_OK)),
    wrong: P('\tresto, err := comprar(60, []string{"espada", "escudo"})\n\tfmt.Println(resto, err)\n', ER, SHOP('\treturn Objeto{}, errors.New("no existe")\n', COMPRA_BAD)),
  },
};

describe('every level', () => {
  it('has a case and unique ids, 13 levels, last is final', () => {
    expect(LEVELS.length).toBe(13);
    expect(new Set(LEVELS.map((l) => l.id)).size).toBe(13);
    expect(LEVELS.at(-1)!.final).toBe(true);
    LEVELS.forEach((l, i) => expect(l.n).toBe(i + 1));
    for (const l of LEVELS) expect(CASES[l.id], l.id).toBeDefined();
  });

  for (const l of LEVELS) {
    describe(l.id, () => {
      it('starter runs clean and does not already pass the break stage', async () => {
        const r = await runLevel(l, l.starter, 'break');
        expect(r.error, JSON.stringify(r.error)).toBeUndefined();
        if (!l.final) expect(l.breakIt.pass(r, l.starter)).toBe(false);
      });
      it('starter does not already pass the fix stage', async () => {
        const r = await runLevel(l, l.starter, 'fix');
        expect(l.fixIt.pass(r, l.starter)).toBe(false);
      });
      {
        it('the break edit breaks it the expected way', async () => {
          const c = CASES[l.id].broken;
          const r = await runLevel(l, c, 'break');
          expect(r.error, 'should error').toBeDefined();
          expect(l.breakIt.pass(r, c), friendly(r.error!).kind + ' ' + r.error!.message).toBe(true);
          expect(friendly(r.error!).kind).not.toBe('unknown');
        });
      }
      it('a correct fix passes', async () => {
        const c = CASES[l.id].fixed;
        const r = await runLevel(l, c, 'fix');
        expect(r.error, JSON.stringify(r.error)).toBeUndefined();
        expect(l.fixIt.pass(r, c), JSON.stringify(r)).toBe(true);
      });
      if (CASES[l.id].wrong) {
        it('a wrong/hardcoded fix does not pass, and gets a nudge', async () => {
          const c = CASES[l.id].wrong!;
          const r = await runLevel(l, c, 'fix');
          expect(l.fixIt.pass(r, c), JSON.stringify(r)).toBe(false);
          if (!r.error && l.fixIt.nudge) expect(nudgeText(l.fixIt, l.fixIt.nudge(r, c))).toBeTruthy();
        });
      }
    });
  }

});

// Every UI language: same keys as Spanish, same {placeholders}, and every level still
// solvable once its code words are translated (solutions go through the same map).
const ph = (x: string) => (x.match(/\{\w+\}/g) ?? []).sort().join();
for (const { id } of LOCALES) {
  describe(`locale ${id}`, () => {
    const pk = PACKS[id];
    it('has every UI key with the same placeholders', () => {
      const es = PACKS.es.ui as Record<string, unknown>;
      const ui = pk.ui as Record<string, unknown>;
      for (const [k, v] of Object.entries(es)) {
        expect(ui[k], `${id}.ui.${k}`).toBeTruthy();
        if (typeof v === 'string') expect(ph(ui[k] as string), `${id}.ui.${k}`).toBe(ph(v));
      }
    });
    it('has every error text with the same placeholders', () => {
      for (const kind of [...RULES.map((r) => r.kind), 'unknown']) {
        for (const [k, v] of Object.entries(ES_ERRORS[kind])) {
          expect(pk.errors[kind]?.[k], `${id}.errors.${kind}.${k}`).toBeTruthy();
          expect(ph(pk.errors[kind][k]), `${id}.errors.${kind}.${k}`).toBe(ph(v));
        }
      }
    });
    it('has text for every level, nudges included', () => {
      if (!pk.levels) return;
      for (const l of LEVELS) {
        const es = textOf(l);
        const t = pk.levels[l.id];
        expect(t, `${id} ${l.id}`).toBeTruthy();
        expect(t.learn.length, `${id} ${l.id} learn`).toBe(es.learn.length);
        for (const k of ['breakNudges', 'fixNudges'] as const) {
          expect(t[k]?.length ?? 0, `${id} ${l.id} ${k}`).toBe(es[k]?.length ?? 0);
          es[k]?.forEach((n, i) => expect(ph(t[k]![i]), `${id} ${l.id} ${k}[${i}]`).toBe(ph(n)));
        }
        for (const k of ['title', 'tag', 'breakGoal', 'breakWin', 'fixGoal', 'fixWin'] as const) expect(t[k], `${id} ${l.id} ${k}`).toBeTruthy();
      }
    });
    if (id === 'es') return;
    for (const l0 of LEVELS) {
      it(`${l0.id}: starter runs, solutions pass in ${id}`, async () => {
        const l = localizeLevels(pk.levels, pk.code).find((x) => x.id === l0.id)!;
        const r0 = await runLevel(l, l.starter, 'break');
        expect(r0.error, `${id} ${l.id} starter ${JSON.stringify(r0.error)}`).toBeUndefined();
        if (!l.final) expect(l.breakIt.pass(r0, l.starter)).toBe(false);
        const { broken, fixed, wrong } = CASES[l.id];
        if (broken) {
          const r = await runLevel(l, tok(broken), 'break');
          expect(l.breakIt.pass(r, tok(broken)), `${id} ${l.id} brk ${JSON.stringify(r)}`).toBe(true);
        }
        const rf = await runLevel(l, tok(fixed), 'fix');
        expect(l.fixIt.pass(rf, tok(fixed)), `${id} ${l.id} fix ${JSON.stringify(rf)}`).toBe(true);
        if (wrong) {
          const rw = await runLevel(l, tok(wrong), 'fix');
          expect(l.fixIt.pass(rw, tok(wrong)), `${id} ${l.id} wrong`).toBe(false);
        }
      }, 60_000);
    }
    afterAll(() => setCodeMap({}));
  });
}
