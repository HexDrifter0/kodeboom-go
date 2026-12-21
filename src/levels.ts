// The Go course. Each level: working code -> break it on purpose -> fix it / build something.
import type { RunResult } from './go-core';
import { friendly } from './errors';

export interface Stage {
  goal: string;
  check?: string; // Go expression evaluated after the learner's program (can call its funcs/types); lands in result.check (via json)
  pass: (r: RunResult, code: string) => boolean;
  win: string;
  nudge?: (r: RunResult, code: string) => Nudge;
  nudges?: string[]; // hint texts (Spanish source; translated in locales/)
}
export type Nudge = { i: number; v?: Record<string, string | number> } | null;
const N = (i: number, v?: Record<string, string | number>): Nudge => ({ i, v });

// ---- code words per language (see the JS course for the idea) ----
// tok() translates Spanish words in code, inputs and expected outputs with the
// current language's map. Checks use the same map, so levels stay solvable.
let CODE: Record<string, string> = {};
let CODE_RE: RegExp | null = null;
export function setCodeMap(map: Record<string, string>): void {
  CODE = map;
  const keys = Object.keys(map).sort((a, b) => b.length - a.length).map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  CODE_RE = keys.length ? new RegExp(`(?<![\\p{L}\\p{N}_])(?:${keys.join('|')})(?![\\p{L}\\p{N}_])`, 'gu') : null;
}
export const tok = (s: string): string => (CODE_RE ? s.replace(CODE_RE, (m) => CODE[m] ?? m) : s);

export interface Level {
  id: string;
  n: number;
  title: string;
  tag: string;
  learn: string[];
  starter: string;
  breakIt: Stage;
  fixIt: Stage;
  final?: boolean;
}

const kind = (r: RunResult) => (r.error ? friendly(r.error).kind : null);
const ok = (r: RunResult) => !r.error;
const outs = (r: RunResult) => r.logs.filter((l) => l.level === 'log').map((l) => l.text.trim());
const has = (r: RunResult, t: string) => outs(r).includes(t);
const last = (r: RunResult) => outs(r).at(-1);
export const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const noComments = (c: string) => c.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');

const L = (o: Omit<Level, 'n'>) => o;

export const LEVELS: Level[] = [
  L({
    id: 'hola', title: 'Hola, Go', tag: 'fmt.Println',
    learn: ['Todo programa Go empieza en `package main` y arranca en `func main()`. Lo de dentro de las llaves se ejecuta de arriba abajo.', '`import "fmt"` trae el paquete para escribir, y `fmt.Println("hola")` saca texto por la consola. Los textos van entre comillas dobles.'],
    starter: 'package main\n\nimport "fmt"\n\nfunc main() {\n\tfmt.Println("Hola, mundo")\n}\n',
    breakIt: {
      goal: 'Rómpelo: borra las comillas del final de "Hola, mundo" y dale a Ejecutar.',
      pass: (r) => kind(r) === 'unclosed-string',
      win: '¡Primer crash! Fíjate: Go ni lo ha ejecutado. Compila primero y te para antes de empezar.',
    },
    fixIt: {
      goal: 'Arréglalo y haz que la consola diga exactamente: Hola, Kodeboom',
      pass: (r) => ok(r) && has(r, tok('Hola, Kodeboom')),
      win: 'Tu primer programa en Go. El idioma de Docker, Kubernetes y media nube.',
      nudge: (r) => (ok(r) ? N(0) : null),
      nudges: ['Casi. Tiene que salir justo: Hola, Kodeboom'],
    },
  }),
  L({
    id: 'variables', title: 'Variables sin adorno', tag: ':= var',
    learn: ['`vidas := 3` crea una variable y Go adivina el tipo. También vale `var vidas int = 3`.', 'Go es estricto: si creas una variable y no la usas, no compila. Cero variables de adorno.'],
    starter: 'package main\n\nimport "fmt"\n\nfunc main() {\n\tnombre := "Boomy"\n\tvidas := 3\n\tfmt.Println(nombre, vidas)\n}\n',
    breakIt: {
      goal: 'Rómpelo: crea una variable nueva, por ejemplo oro := 10, y no la uses.',
      pass: (r) => kind(r) === 'unused-var',
      win: 'En casi cualquier otro lenguaje esto pasa. En Go, no. Y te ahorra un montón de basura en el código.',
    },
    fixIt: {
      goal: 'Arréglalo: usa oro, súmale 5 con oro = oro + 5, y que la última línea diga: Boomy 3 15',
      pass: (r, c) => ok(r) && last(r) === tok('Boomy 3 15') && new RegExp(`\\b${tok('oro')}\\s*(=|\\+=)`).test(noComments(c)),
      win: 'Crear con :=, cambiar con =. La regla de oro de Go.',
      nudge: (r) => (ok(r) ? N(0, { got: last(r) ?? '' }) : null),
      nudges: ['La última línea dice "{got}". Tiene que decir: Boomy 3 15'],
    },
  }),
  L({
    id: 'tipos', title: 'Tipos que no se mezclan', tag: 'string int',
    learn: ['Cada valor tiene tipo: `"hola"` es string, `3` es int, `2.5` es float64.', 'Go no mezcla tipos a escondidas: `"Puntos: " + 150` no compila. Para meter un número en un texto: `fmt.Sprintf("Puntos: %d", n)` o `strconv.Itoa(n)`.'],
    starter: 'package main\n\nimport "fmt"\n\nfunc main() {\n\tpuntos := 150\n\tfmt.Println("Puntos:", puntos)\n}\n',
    breakIt: {
      goal: 'Rómpelo: cambia la línea del Println por fmt.Println("Puntos: " + puntos)',
      pass: (r) => kind(r) === 'mismatched',
      win: 'string + int = no. JavaScript te habría dejado. Go prefiere pararte antes.',
    },
    fixIt: {
      goal: 'Arréglalo con fmt.Sprintf: guarda en una variable texto el resultado de fmt.Sprintf("Puntos: %d", puntos) e imprímela.',
      pass: (r, c) => ok(r) && last(r) === tok('Puntos: 150') && /Sprintf/.test(noComments(c)),
      win: '%d para enteros, %s para textos, %v para lo que sea. Sprintf es tu nuevo mejor amigo.',
      nudge: (r, c) => (!ok(r) ? null : !/Sprintf/.test(noComments(c)) ? N(0) : N(1)),
      nudges: ['Usa fmt.Sprintf para montar el texto.', 'Tiene que salir: Puntos: 150'],
    },
  }),
  L({
    id: 'paquetes', title: 'Paquetes y mayúsculas', tag: 'import strings',
    learn: ['Puedes importar varios paquetes: `import ("fmt"; "strings")`, uno por línea entre paréntesis.', 'Lo que un paquete deja usar empieza por MAYÚSCULA: `strings.ToUpper`, `fmt.Println`. Si empieza en minúscula, es privado.'],
    starter: 'package main\n\nimport (\n\t"fmt"\n\t"strings"\n)\n\nfunc main() {\n\tgrito := strings.ToUpper("boom")\n\tfmt.Println(grito)\n}\n',
    breakIt: {
      goal: 'Rómpelo: escribe fmt.println (con p minúscula).',
      pass: (r) => kind(r) === 'lowercase-export',
      win: 'Una letra. Go hasta te dice cuál querías. En Go, mayúscula = público.',
    },
    fixIt: {
      goal: 'Arréglalo y usa también strings.Repeat para que salga BOOMBOOMBOOM (el grito, 3 veces).',
      pass: (r, c) => ok(r) && has(r, 'BOOMBOOMBOOM') && /strings\.Repeat/.test(noComments(c)),
      win: 'Ya sabes moverte por la librería estándar. Ahí hay de todo.',
      nudge: (r, c) => (!ok(r) ? null : !/strings\.Repeat/.test(noComments(c)) ? N(0) : N(1)),
      nudges: ['Usa strings.Repeat(grito, 3).', 'Tiene que salir: BOOMBOOMBOOM'],
    },
  }),
  L({
    id: 'decisiones', title: 'Decisiones', tag: 'if else',
    learn: ['`if vidas == 0 { ... } else { ... }`. Sin paréntesis alrededor de la condición, pero las llaves son obligatorias.', 'Para comparar: `==` igual, `!=` distinto, `<`, `>`, `<=`, `>=`. Y `&&` (y), `||` (o).'],
    starter: 'package main\n\nimport "fmt"\n\nfunc main() {\n\tvidas := 0\n\tif vidas == 0 {\n\t\tfmt.Println("Game over")\n\t} else {\n\t\tfmt.Println("Sigue jugando")\n\t}\n}\n',
    breakIt: {
      goal: 'Rómpelo: en el if, cambia el == por un solo =.',
      pass: (r) => kind(r) === 'assign-in-if',
      win: 'En Go esto ni compila. En otros lenguajes se cuela y es un bug de los que duelen.',
    },
    fixIt: {
      goal: 'Arréglalo y añade un else if: con vidas 1 dice Última vida. Pon vidas := 1 para probarlo.',
      pass: (r, c) => ok(r) && has(r, tok('Última vida')) && /else\s+if/.test(noComments(c)),
      win: 'if, else if, else. Con eso decides cualquier cosa.',
      nudge: (r, c) => (!ok(r) ? null : !/else\s+if/.test(noComments(c)) ? N(0) : N(1)),
      nudges: ['Añade un else if vidas == 1 { ... } entre el if y el else.', 'Con vidas := 1 tiene que salir: Última vida'],
    },
  }),
  L({
    id: 'bucles', title: 'Un solo bucle', tag: 'for',
    learn: ['Go solo tiene un bucle: `for`. `for i := 1; i <= 3; i++ { ... }` cuenta de 1 a 3.', 'Sin nada más, `for condicion { }` hace de while. Y `for { }` a secas es infinito.'],
    starter: 'package main\n\nimport "fmt"\n\nfunc main() {\n\tfor i := 1; i <= 3; i++ {\n\t\tfmt.Println("Ronda", i)\n\t}\n}\n',
    breakIt: {
      goal: 'Rómpelo: borra el i++ (deja el ; antes) para que i no cambie nunca.',
      pass: (r) => kind(r) === 'timeout' || kind(r) === 'output',
      win: 'Bucle infinito, domado. Siempre que algo se cuelgue, mira si la condición llega a ser falsa.',
    },
    fixIt: {
      goal: 'Arréglalo: suma los números del 1 al 10 en una variable total y que la última línea diga: Total: 55',
      pass: (r, c) => ok(r) && last(r) === tok('Total: 55') && /\bfor\b/.test(noComments(c)) && !/55/.test(noComments(c).replace(/fmt\.Print[^\n]*/g, '')),
      win: 'El for de Go hace de todo. Un bucle para gobernarlos a todos.',
      nudge: (r) => (ok(r) ? N(0, { got: last(r) ?? '' }) : null),
      nudges: ['La última línea dice "{got}". Tiene que ser Total: 55, calculado con el for (nada de escribir 55 a mano).'],
    },
  }),
  L({
    id: 'funciones', title: 'Funciones con tipos', tag: 'func',
    learn: ['`func doble(n int) int { return n * 2 }`: cada parámetro lleva su tipo, y después del paréntesis va el tipo que devuelve.', 'La llamas con `doble(21)`. Tienes que pasarle justo lo que pide: ni más, ni menos, ni otro tipo.'],
    starter: 'package main\n\nimport "fmt"\n\nfunc doble(n int) int {\n\treturn n * 2\n}\n\nfunc main() {\n\tfmt.Println(doble(21))\n}\n',
    breakIt: {
      goal: 'Rómpelo: llama a doble sin nada dentro: doble()',
      pass: (r) => kind(r) === 'not-enough-args',
      win: 'Go comprueba cada llamada antes de ejecutar. Nada de undefined sorpresa.',
    },
    fixIt: {
      goal: 'Arréglalo y crea func area(ancho int, alto int) int que devuelva ancho por alto. area(3, 4) tiene que dar 12.',
      check: 'area(7, 6)',
      pass: (r) => ok(r) && r.check === 42,
      win: 'Funciones con tipos: si compila, ya sabes que le pasas lo que toca.',
      nudge: (r) => (ok(r) ? N(0, { got: String(r.check) }) : null),
      nudges: ['He probado area(7, 6) y da {got}. Tiene que dar 42 (ancho * alto).'],
    },
  }),
  L({
    id: 'errores', title: 'Los errores son valores', tag: 'error, err != nil',
    learn: ['En Go, las funciones que pueden fallar devuelven dos cosas: el resultado y un `error`. `return 0, errors.New("no te llega")`.', 'Quien llama recoge las dos y mira el error: `oro, err := comprar(10, 20)` y luego `if err != nil { ... }`.'],
    starter: 'package main\n\nimport (\n\t"errors"\n\t"fmt"\n)\n\nfunc comprar(oro int, precio int) (int, error) {\n\tif oro < precio {\n\t\treturn oro, errors.New("no te llega")\n\t}\n\treturn oro - precio, nil\n}\n\nfunc main() {\n\tresto, err := comprar(50, 20)\n\tfmt.Println(resto, err)\n}\n',
    breakIt: {
      goal: 'Rómpelo: recoge solo una cosa: resto := comprar(50, 20)',
      pass: (r) => kind(r) === 'assign-mismatch',
      win: 'Go no te deja ignorar el error sin querer. Si lo ignoras, que sea a propósito (con _).',
    },
    fixIt: {
      goal: 'Arréglalo y compra con comprar(10, 20). Si hay error, imprime Sin oro: y el error (Sin oro: no te llega). Si no, el resto.',
      pass: (r, c) => ok(r) && has(r, tok('Sin oro: no te llega')) && /err\s*!=\s*nil/.test(noComments(c)),
      win: 'if err != nil: lo vas a escribir mil veces. Es la forma Go de no esconder los fallos.',
      nudge: (r, c) => (!ok(r) ? null : !/err\s*!=\s*nil/.test(noComments(c)) ? N(0) : N(1)),
      nudges: ['Comprueba el error con if err != nil { ... }.', 'Tiene que salir: Sin oro: no te llega'],
    },
  }),
  L({
    id: 'slices', title: 'Listas (slices)', tag: '[]int append',
    learn: ['Un slice es una lista: `puntos := []int{120, 80, 300}`. Las posiciones empiezan en 0. `len(puntos)` dice cuántos hay.', '`puntos = append(puntos, 50)` añade al final. Y `for i, p := range puntos { }` los recorre.'],
    starter: 'package main\n\nimport "fmt"\n\nfunc main() {\n\tpuntos := []int{120, 80, 300}\n\tfmt.Println(puntos[0], len(puntos))\n}\n',
    breakIt: {
      goal: 'Rómpelo: pide una posición que no existe. Guarda i := 3 y luego imprime puntos[i].',
      pass: (r) => kind(r) === 'index-range',
      win: 'Con 3 cosas, las posiciones son 0, 1 y 2. Este panic es de los más famosos.',
    },
    fixIt: {
      goal: 'Arréglalo: añade 50 con append y suma todos con un for range. La última línea tiene que decir: Total: 550',
      pass: (r, c) => ok(r) && last(r) === tok('Total: 550') && /append/.test(noComments(c)) && /range/.test(noComments(c)),
      win: 'append y range: con eso manejas cualquier lista.',
      nudge: (r, c) => (!ok(r) ? null : !/append/.test(noComments(c)) ? N(0) : !/range/.test(noComments(c)) ? N(1) : N(2, { got: last(r) ?? '' })),
      nudges: ['Añade el 50 con puntos = append(puntos, 50).', 'Suma con for _, p := range puntos { ... }.', 'La última línea dice "{got}". Tiene que decir: Total: 550'],
    },
  }),
  L({
    id: 'maps', title: 'Diccionarios (maps)', tag: 'map[string]int',
    learn: ['Un map guarda pares clave → valor: `inv := map[string]int{"pocion": 2}`. Lees con `inv["pocion"]` y guardas con `inv["espada"] = 1`.', 'Un map hay que crearlo antes de usarlo: `make(map[string]int)` o `map[string]int{}`. Un map sin crear vale nil.'],
    starter: 'package main\n\nimport "fmt"\n\nfunc main() {\n\tinv := map[string]int{"pocion": 2}\n\tinv["espada"] = 1\n\tfmt.Println(inv["pocion"], inv["espada"])\n}\n',
    breakIt: {
      goal: 'Rómpelo: cambia la primera línea por var inv map[string]int (declarado, pero sin crear).',
      pass: (r) => kind(r) === 'nil-map',
      win: 'Un map nil se puede leer, pero no escribir. Go te lo dice a la cara.',
    },
    fixIt: {
      goal: 'Arréglalo con make, y cuenta el botín: recorre botin := []string{"oro", "gema", "oro"} y suma 1 a inv[cosa] por cada una. inv["oro"] tiene que dar 2.',
      pass: (r, c) => ok(r) && has(r, '2') && /make\s*\(/.test(noComments(c)) && /range/.test(noComments(c)) && new RegExp(`inv\\[\\s*"${tok('oro')}"\\s*\\]`).test(c) && /\+\+|\+=/.test(noComments(c)),
      win: 'Contar cosas con un map: lo vas a usar en todos lados.',
      nudge: (r, c) => (!ok(r) ? null : !/make\s*\(/.test(noComments(c)) ? N(0) : N(1)),
      nudges: ['Crea el map con make(map[string]int).', 'Recorre el botín con range, suma con inv[cosa]++ e imprime inv["oro"].'],
    },
  }),
  L({
    id: 'structs', title: 'Structs y métodos', tag: 'struct, (h *Heroe)',
    learn: ['Un struct junta datos: `type Heroe struct { Nombre string; Vida int }`. Lo creas con `h := Heroe{Nombre: "Boomy", Vida: 10}`.', 'Un método es una función pegada a un tipo: `func (h *Heroe) Curar(n int) { h.Vida += n }`. Con el * cambia el héroe de verdad, no una copia.'],
    starter: 'package main\n\nimport "fmt"\n\ntype Heroe struct {\n\tNombre string\n\tVida   int\n}\n\nfunc (h *Heroe) Recibir(danio int) {\n\th.Vida -= danio\n}\n\nfunc main() {\n\th := Heroe{Nombre: "Boomy", Vida: 10}\n\th.Recibir(3)\n\tfmt.Println(h.Nombre, h.Vida)\n}\n',
    breakIt: {
      goal: 'Rómpelo: en el Println, escribe h.vida (con v minúscula).',
      pass: (r) => kind(r) === 'field-case',
      win: 'Go hasta te dice cómo se llama de verdad. Las mayúsculas cuentan.',
    },
    fixIt: {
      goal: 'Arréglalo y añade el método Curar(n int) que suma vida sin pasar de 10. Después de recibir 3 y curar 5, la vida tiene que ser 10.',
      check: 'func kbCheck() int { x := &Heroe{Vida: 4}; x.Curar(3); y := &Heroe{Vida: 8}; y.Curar(5); return x.Vida*100 + y.Vida }',
      pass: (r) => ok(r) && r.check === 710 && has(r, `${tok('Boomy')} 10`),
      win: 'Structs con métodos: así se ordena el código en Go, sin clases.',
      nudge: (r) => (!ok(r) ? null : r.check !== 710 ? N(0) : N(1)),
      nudges: ['He probado Curar y no cuadra: tiene que sumar n a la vida, pero nunca pasar de 10 (y con receptor *Heroe).', 'Llama a h.Curar(5) en main: tiene que salir Boomy 10.'],
    },
  }),
  L({
    id: 'interfaces', title: 'Interfaces', tag: 'interface',
    learn: ['Una interfaz dice qué métodos tiene que tener algo: `type Forma interface { Area() int }`.', 'No se apunta nadie: si un tipo tiene el método `Area() int`, ya cumple la interfaz. Así puedes meter cosas distintas en la misma lista.'],
    starter: 'package main\n\nimport "fmt"\n\ntype Forma interface {\n\tArea() int\n}\n\ntype Cuadrado struct{ Lado int }\n\nfunc (c Cuadrado) Area() int { return c.Lado * c.Lado }\n\nfunc main() {\n\tformas := []Forma{Cuadrado{3}}\n\tfor _, f := range formas {\n\t\tfmt.Println(f.Area())\n\t}\n}\n',
    breakIt: {
      goal: 'Rómpelo: añade type Rect struct{ Ancho, Alto int } y mete Rect{2, 5} en la lista de formas (sin darle método Area).',
      pass: (r) => kind(r) === 'not-implement',
      win: 'Rect no tiene Area, así que no es una Forma. Go lo comprueba antes de ejecutar.',
    },
    fixIt: {
      goal: 'Arréglalo: dale a Rect su método Area. Y crea func total(fs []Forma) int que sume todas las áreas.',
      check: 'total([]Forma{Cuadrado{2}, Rect{3, 4}})',
      pass: (r) => ok(r) && r.check === 16,
      win: 'Interfaces: el superpoder de Go para que cosas distintas encajen igual.',
      nudge: (r) => (ok(r) ? N(0, { got: String(r.check) }) : null),
      nudges: ['He probado total con un cuadrado de 2 y un Rect{3, 4} y da {got}. Tiene que dar 16 (4 + 12).'],
    },
  }),
  L({
    id: 'proyecto', title: 'Proyecto: la tienda del héroe', tag: 'todo junto', final: true,
    learn: ['El jefe final: una tienda con structs, slices, un map y errores. Lo que haría cualquier backend en Go.', 'Tienes `Objeto`, un inventario y una función `comprar` que devuelve un error si no te llega el oro.'],
    starter: 'package main\n\nimport (\n\t"errors"\n\t"fmt"\n)\n\ntype Objeto struct {\n\tNombre string\n\tPrecio int\n}\n\nvar tienda = []Objeto{{"espada", 30}, {"pocion", 5}, {"escudo", 20}}\n\nfunc buscar(nombre string) (Objeto, error) {\n\tfor _, o := range tienda {\n\t\tif o.Nombre == nombre {\n\t\t\treturn o, nil\n\t\t}\n\t}\n\treturn Objeto{}, errors.New("no existe")\n}\n\nfunc main() {\n\to, err := buscar("espada")\n\tfmt.Println(o.Nombre, o.Precio, err)\n}\n',
    breakIt: {
      goal: 'Rómpelo: borra la última línea, return Objeto{}, errors.New("no existe").',
      pass: (r) => kind(r) === 'missing-return',
      win: 'Si no encuentra nada, ¿qué devuelve? Go no deja caminos sin return.',
    },
    fixIt: {
      goal: 'Arréglalo y crea func comprar(oro int, nombres []string) (int, error): busca cada objeto y resta su precio. Si alguno no existe o no te llega el oro, devuelve el error. comprar(60, []string{"espada", "escudo"}) da 10.',
      check: 'func kbCheck() []any { a, e1 := comprar(60, []string{"espada", "escudo"}); b, e2 := comprar(20, []string{"espada"}); _, e3 := comprar(99, []string{"dragon"}); return []any{a, e1 == nil, b, e2 != nil, e3 != nil} }',
      pass: (r, c) => ok(r) && same(r.check, [10, true, 20, true, true]) && /errors\.New|fmt\.Errorf/.test(noComments(c)),
      win: '¡Tienda abierta! Structs, slices, funciones y errores en un solo programa. Eso ya es Go de verdad.',
      nudge: (r) => {
        if (!ok(r)) return null;
        const c = r.check as unknown[] | undefined;
        if (!Array.isArray(c)) return N(0);
        if (c[0] !== 10 || !c[1]) return N(1, { got: String(c[0]) });
        if (!c[3]) return N(2);
        return N(3);
      },
      nudges: ['Falta func comprar(oro int, nombres []string) (int, error).', 'comprar(60, espada + escudo) da {got}. Tiene que dar 10 (60 - 30 - 20) y error nil.', 'Con 20 de oro y una espada (30) tiene que devolver un error.', 'Si el objeto no existe (dragon), tiene que devolver el error de buscar.'],
    },
  }),
].map((l, i) => ({ ...l, n: i + 1 }));

// ---- translation overlay ----
export interface LevelText {
  title: string;
  tag: string;
  learn: string[];
  breakGoal: string;
  breakWin: string;
  fixGoal: string;
  fixWin: string;
  breakNudges?: string[];
  fixNudges?: string[];
}
export type LevelsPack = Record<string, LevelText>;

export function textOf(l: Level): LevelText {
  return {
    title: l.title, tag: l.tag, learn: l.learn,
    breakGoal: l.breakIt.goal, breakWin: l.breakIt.win, fixGoal: l.fixIt.goal, fixWin: l.fixIt.win,
    ...(l.breakIt.nudges ? { breakNudges: l.breakIt.nudges } : {}),
    ...(l.fixIt.nudges ? { fixNudges: l.fixIt.nudges } : {}),
  };
}

export function localizeLevels(pack: LevelsPack | null, code: Record<string, string>): Level[] {
  setCodeMap(code);
  return LEVELS.map((l) => {
    const t = pack?.[l.id] ?? textOf(l);
    const st = (s: Stage, goal: string, win: string, nudges?: string[]): Stage => ({
      ...s, goal, win, check: s.check && tok(s.check), nudges: nudges ?? s.nudges,
    });
    return {
      ...l, title: t.title, tag: t.tag, learn: t.learn, starter: tok(l.starter),
      breakIt: st(l.breakIt, t.breakGoal, t.breakWin, t.breakNudges),
      fixIt: st(l.fixIt, t.fixGoal, t.fixWin, t.fixNudges),
    };
  });
}

export function nudgeText(st: Stage, n: Nudge): string | null {
  if (!n) return null;
  const s = st.nudges?.[n.i];
  return s ? s.replace(/\{(\w+)\}/g, (m, k: string) => (n.v && k in n.v ? String(n.v[k]) : m)) : null;
}
