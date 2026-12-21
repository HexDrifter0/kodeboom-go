// Friendly "colega" error engine for Go: maps real Go compiler / runtime errors to a friendly line + hint.
// The real error is always shown too (small), so people learn to read it.

export interface RawError {
  name: string;
  message: string;
  line?: number;
}

export interface FriendlyError {
  kind: string;
  title: string;
  hint: string;
  real: string;
  line?: number;
}

type M = RegExpMatchArray | null;
interface Rule {
  kind: string;
  test: (e: RawError) => RegExpMatchArray | boolean | null;
  vars?: (m: M, e: RawError) => Record<string, string>;
}

export interface ErrText {
  title: string;
  hint: string;
  [variant: string]: string;
}
export type ErrPack = Record<string, ErrText>;

// Spanish is the source. Other languages come in through setErrorPack().
export const ES_ERRORS: ErrPack = {
  timeout: { title: 'Boom. Tu programa se ha quedado colgado y he tenido que pararlo.', hint: 'Lo normal: un for que nunca acaba (¿cambia la variable de la condición?). O un canal esperando algo que nadie envía.' },
  output: { title: 'Tu programa está escribiendo sin parar. He cortado la manguera.', hint: 'Seguramente un bucle con un Println dentro que no acaba nunca.' },
  'stack-overflow': { title: 'Una función que se llama a sí misma sin parar. Se ha llenado la pila.', hint: 'Toda función recursiva necesita un caso en el que NO se llama a sí misma (if n <= 1 { return 1 }).' },
  'unclosed-string': { title: 'Te has dejado unas comillas abiertas. Un texto empieza con " y acaba con ".', hint: 'Busca el texto de esa línea y cierra las comillas.' },
  'unclosed-paren': { title: 'Has abierto un paréntesis y no lo cierras (o falta una coma).', hint: 'Cada ( necesita su ). Mira el final de la línea marcada.' },
  'unclosed-brace': { title: 'Has abierto una llave { y no la cierras.', hint: 'Cada { necesita su }. Cuenta las del if, el for o la función.' },
  'missing-brace': { title: 'En Go, if, for y func siempre llevan llaves { }. Aunque sea una sola línea.', hint: 'Pon { al final de la línea marcada (en la misma línea, no en la siguiente) y cierra con }.' },
  'assign-in-if': { title: 'En el if has puesto = (guardar) en vez de == (comparar).', hint: 'Para preguntar "¿es igual?" se usan dos: if x == 1 {' },
  syntax: { title: 'Go no entiende cómo está escrita esa línea.', hint: 'Suele ser algo que sobra o falta: una coma, un paréntesis, una llave. El mensaje de abajo dice qué esperaba.' },
  'unused-var': { title: 'Has creado {name} y no la usas. En Go eso no compila. Nada de variables de adorno.', hint: 'Úsala (por ejemplo, imprímela) o bórrala. Si de verdad te sobra un valor, ponle _ como nombre.' },
  'unused-import': { title: 'Importas "{name}" y no lo usas. Go no te deja traer paquetes de adorno.', hint: 'Usa algo de {name} o borra esa línea del import.' },
  'import-unavailable': { title: 'El paquete {name} no está disponible aquí.', hint: 'En Kodeboom tienes fmt, strings, strconv, math, errors, sort, unicode, slices, maps, math/rand y time.' },
  'lowercase-export': { title: '{pkg}.{name} no existe: lo que sale de un paquete empieza por MAYÚSCULA. Es {want}.', hint: 'En Go, mayúscula = público, minúscula = privado. Escribe {pkg}.{want}.' },
  'undefined-member': { title: 'El paquete {pkg} no tiene nada que se llame {name}.', hint: 'Mira cómo se escribe, letra a letra (y con la primera en mayúscula).' },
  undefined: { title: 'Estás usando {name}, pero no existe (o no lo has escrito igual).', hint: 'Mira cómo se escribe. En Go las mayúsculas cuentan: vidas no es Vidas.' },
  'field-case': { title: '{type} no tiene {name}, pero sí {want}. Ojo a la mayúscula.', hint: 'Escríbelo igual que en el struct: {want}.' },
  'no-field': { title: '{type} no tiene ningún campo ni método {name}.', hint: 'Mira cómo se llama en el struct, o añade ese método si de verdad lo necesitas.' },
  mismatched: { title: 'Estás mezclando un {a} y un {b} en la misma cuenta. Go no convierte nada a escondidas.', hint: 'Para meter un número en un texto: fmt.Sprintf("Puntos: %d", n), strconv.Itoa(n), o pásalos separados a fmt.Println.' },
  'cannot-use': { title: 'Ahí va un {want}, y le estás dando un {given}.', hint: 'Los tipos en Go no se negocian. Cambia el valor, o convierte (strconv.Itoa, strconv.Atoi, float64(n)...).' },
  'nil-value': { title: 'Un {want} no puede ser nil. nil es solo para punteros, slices, maps, interfaces y errores.', hint: 'Usa su valor vacío: "" para textos, 0 para números, false para bool.' },
  'not-implement': { title: '{type} no cumple la interfaz {iface}: le falta el método {name}.', hint: 'Añade a {type} un método {name} con la misma firma que pide la interfaz.' },
  'no-new-vars': { title: 'Usas := con una variable que ya existe. := es solo para crear.', hint: 'Para cambiar una variable que ya tienes, usa = a secas.' },
  'assign-mismatch': { title: '{fn} devuelve {got} cosas y solo recoges {have}.', hint: 'Recoge todas: valor, err := {fn}(...). Si alguna no la quieres, pon _ en su sitio.' },
  'not-enough-args': { title: 'A {fn}() le faltan cosas por pasarle.', hint: 'Mira cuántos parámetros tiene la función y pásale todos, en orden.' },
  'too-many-args': { title: 'A {fn}() le pasas más cosas de las que pide.', hint: 'Mira la firma de la función: cuántos parámetros tiene.' },
  'not-used': { title: 'Calculas algo y no lo usas para nada. ¿Te falta un return?', hint: 'Si es lo que la función tiene que devolver, pon return delante.' },
  'missing-return': { title: 'La función promete devolver algo y hay un camino en el que no devuelve nada.', hint: 'Mira el final de la función: le falta un return.' },
  'const-assign': { title: 'Estás intentando cambiar algo que no se puede cambiar (una constante).', hint: 'Las const no cambian nunca. Si tiene que cambiar, usa var.' },
  'index-const': { title: 'Ese índice se sale del array, y Go lo ha pillado antes de ejecutar.', hint: 'Un array de 3 tiene posiciones 0, 1 y 2.' },
  'index-range': { title: 'Has pedido una posición que no existe en la lista.', hint: 'Las posiciones empiezan en 0: con 3 cosas son 0, 1 y 2. len(lista) te dice cuántas hay.' },
  'nil-map': { title: 'Estás guardando en un map que no existe todavía (vale nil).', hint: 'Créalo antes: m := map[string]int{} o m := make(map[string]int).' },
  'nil-pointer': { title: 'Estás usando un puntero que apunta a nada (nil). Es como abrir un cajón que no existe.', hint: 'Crea el valor antes (h := &Heroe{}) o comprueba if h != nil.' },
  'div-zero': { title: 'Has dividido entre cero. Ni Go, ni tu profe de mates.', hint: 'Antes de dividir, comprueba que el divisor no es 0.' },
  panic: { title: 'Tu programa ha hecho panic: "{msg}".', hint: 'Un panic para el programa en seco. Mira qué lo provoca, o devuelve un error en vez de hacer panic.' },
  unknown: { title: 'Algo raro ha pasado y ni yo sé muy bien qué. Pasa hasta en las mejores familias.', hint: 'Deshaz lo último que cambiaste y prueba otra vez.' },
};

let TEXT: ErrPack = ES_ERRORS;
export function setErrorPack(p: ErrPack): void {
  TEXT = p;
}
const fillT = (s: string, v: Record<string, string>) => s.replace(/\{(\w+)\}/g, (x, k: string) => v[k] ?? x);
const g1 = (k: string) => (m: M) => ({ [k]: m?.[1] ?? '' });
const comp = (re: RegExp) => (e: RawError) => (e.name === 'CompileError' ? e.message.match(re) : null);
const rt = (re: RegExp) => (e: RawError) => (e.name === 'Panic' ? e.message.match(re) : null);

export const RULES: Rule[] = [
  { kind: 'timeout', test: (e) => e.name === 'Timeout' },
  { kind: 'output', test: (e) => e.name === 'Output' },
  { kind: 'stack-overflow', test: rt(/stack overflow/) },
  { kind: 'unclosed-string', test: comp(/string literal not terminated|raw string literal not terminated|rune literal not terminated/) },
  { kind: 'assign-in-if', test: comp(/expected boolean expression, found assignment/) },
  { kind: 'missing-brace', test: comp(/expected '\{', found/) },
  { kind: 'unclosed-paren', test: comp(/missing ',' before newline|expected '\)'/) },
  { kind: 'unclosed-brace', test: comp(/expected '\}', found 'EOF'|expected ';', found 'EOF'/) },
  { kind: 'syntax', test: comp(/^syntax error: (.*)/), vars: g1('msg') },
  { kind: 'unused-var', test: comp(/declared and not used: (\w+)/), vars: g1('name') },
  { kind: 'unused-import', test: comp(/"([\w/]+)" imported and not used/), vars: g1('name') },
  { kind: 'import-unavailable', test: comp(/could not import ([\w/.]+)/), vars: g1('name') },
  { kind: 'lowercase-export', test: comp(/^undefined: (\w+)\.(\w+) \(but have (\w+)\)/), vars: (m) => ({ pkg: m?.[1] ?? '', name: m?.[2] ?? '', want: m?.[3] ?? '' }) },
  { kind: 'undefined-member', test: comp(/^undefined: (\w+)\.(\w+)$/), vars: (m) => ({ pkg: m?.[1] ?? '', name: m?.[2] ?? '' }) },
  { kind: 'undefined', test: comp(/^undefined: (\w+)$/), vars: g1('name') },
  { kind: 'field-case', test: comp(/\.(\w+) undefined \(type \*?(\w+) has no field or method \w+, but does have (?:field|method) (\w+)\)/), vars: (m) => ({ name: m?.[1] ?? '', type: m?.[2] ?? '', want: m?.[3] ?? '' }) },
  { kind: 'no-field', test: comp(/\.(\w+) undefined \(type \*?(\w+) has no field or method/), vars: (m) => ({ name: m?.[1] ?? '', type: m?.[2] ?? '' }) },
  { kind: 'not-implement', test: comp(/(\w+) does not implement (\w+) \(missing method (\w+)\)/), vars: (m) => ({ type: m?.[1] ?? '', iface: m?.[2] ?? '', name: m?.[3] ?? '' }) },
  { kind: 'mismatched', test: comp(/mismatched types (?:untyped )?(\w+) and (?:untyped )?(\w+)/), vars: (m) => ({ a: m?.[1] ?? '', b: m?.[2] ?? '' }) },
  { kind: 'nil-value', test: comp(/cannot use nil as (\S+) value/), vars: g1('want') },
  { kind: 'cannot-use', test: comp(/cannot use .+? \((?:untyped )?(?:value of (?:struct )?type |variable of (?:struct )?type )?(\w+)(?: constant)?[^)]*\) as (\S+) value/), vars: (m) => ({ given: m?.[1] ?? '', want: m?.[2] ?? '' }) },
  { kind: 'no-new-vars', test: comp(/no new variables on left side of :=/) },
  { kind: 'assign-mismatch', test: comp(/assignment mismatch: (\d+) variables? but (?:[\w.]+\.)?(\w+)(?:\(\))? returns (\d+) values?/), vars: (m) => ({ have: m?.[1] ?? '', fn: m?.[2] ?? '', got: m?.[3] ?? '' }) },
  { kind: 'not-enough-args', test: comp(/not enough arguments in call to (?:[\w.]+\.)?(\w+)/), vars: g1('fn') },
  { kind: 'too-many-args', test: comp(/too many arguments in call to (?:[\w.]+\.)?(\w+)/), vars: g1('fn') },
  { kind: 'not-used', test: comp(/is not used$/) },
  { kind: 'missing-return', test: comp(/missing return/) },
  { kind: 'const-assign', test: comp(/cannot assign to/) },
  { kind: 'index-const', test: comp(/index .* out of bounds|out of range/) },
  { kind: 'index-range', test: rt(/index out of range/) },
  { kind: 'nil-map', test: rt(/assignment to entry in nil map/) },
  { kind: 'nil-pointer', test: rt(/nil pointer dereference/) },
  { kind: 'div-zero', test: rt(/divide by zero/) },
  { kind: 'panic', test: rt(/^(.*)$/s), vars: (m) => ({ msg: (m?.[1] ?? '').split('\n')[0] }) },
];

export function friendly(e: RawError): FriendlyError {
  const real = e.name === 'Timeout' ? 'timeout' : e.name === 'CompileError' ? e.message : e.name === 'Panic' ? `panic: ${e.message}` : e.message || e.name;
  for (const r of RULES) {
    const res = r.test(e);
    if (res) {
      const mm = typeof res === 'object' ? res : null;
      const v = r.vars?.(mm, e) ?? {};
      const t = TEXT[r.kind] ?? ES_ERRORS[r.kind];
      return { kind: r.kind, title: fillT(t.title, v), hint: fillT(t.hint, v), real, line: e.line };
    }
  }
  const u = TEXT.unknown ?? ES_ERRORS.unknown;
  return { kind: 'unknown', title: u.title, hint: u.hint, real, line: e.line };
}
