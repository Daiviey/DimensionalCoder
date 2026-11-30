/**
 * Call names found in imported source → studio operation.
 *
 * Two places need this table: the graph builder, which turns a name into a node,
 * and the CPython importer, which uses it to decide whether a method call can
 * become a node at all or has to stay as source. Keeping it here means the two
 * cannot disagree about what DimensionalCoder supports.
 */

const STUDIO_CALLS: Record<string, string> = {
  len: "len",
  size: "len",
  length: "len",
  count: "len",
  abs: "math.abs",
  min: "math.min",
  max: "math.max",
  pow: "math.pow",
  sqrt: "math.sqrt",
  floor: "math.floor",
  ceil: "math.ceil",
  ceiling: "math.ceil",
  round: "math.round",
  clamp: "math.clamp",
  randint: "math.randomInt",
  upper: "str.upper",
  toupper: "str.upper",
  touppercase: "str.upper",
  studioupper: "str.upper",
  lower: "str.lower",
  tolower: "str.lower",
  tolowercase: "str.lower",
  studiolower: "str.lower",
  trim: "str.trim",
  strip: "str.trim",
  trimspace: "str.trim",
  studiotrim: "str.trim",
  replace: "str.replace",
  replaceall: "str.replace",
  studioreplace: "str.replace",
  contains: "str.contains",
  studiocontains: "list.contains",
  startswith: "str.startsWith",
  hasprefix: "str.startsWith",
  studioendswith: "str.endsWith",
  endswith: "str.endsWith",
  hassuffix: "str.endsWith",
  indexof: "str.indexOf",
  find: "str.indexOf",
  studioindexof: "list.indexOf",
  charat: "str.charAt",
  nth: "str.charAt",
  at: "list.get",
  get: "list.get",
  substring: "str.substring",
  substr: "str.substring",
  tostring: "str.toText",
  totext: "str.toText",
  format: "str.toText",
  sprint: "str.toText",
  studiototext: "str.toText",
  studiotostring: "str.toText",
  parse: "str.toNumber",
  int: "str.toNumber",
  // `float(x)` is a different operation from To Number (which is a whole
  // number): mapping it there turned `float("1.5")` into `int("1.5")`, which
  // raises. It stays a plain call, which is what the source wrote.
  str: "str.toText",
  parseint: "str.toNumber",
  parseint64: "str.toNumber",
  atoi: "str.toNumber",
  stoll: "str.toNumber",
  stoi: "str.toNumber",
  studiotonumber: "str.toNumber",
  studiotoint: "str.toNumber",
  append: "list.append",
  push: "list.append",
  studioappend: "list.append",
  sort: "list.sort",
  sorted: "list.sort",
  studiosort: "list.sort",
  reverse: "list.reverse",
  reversed: "list.reverse",
  studioreverse: "list.reverse",
  sum: "list.sum",
  studiosum: "list.sum",
  // `repeat(text, n)` is how Julia spells the Repeat Text node, so the call
  // comes back as the node that writes it. `mod(a, b)` is handled by the Julia
  // parser, because Modulo is a binary node (`math.mod`) rather than a `fn.*`
  // built-in and this table only names built-ins.
  repeat: "str.repeat",
  // The runtime helpers Lua and Perl write (`dc_sum`, `dc_split`) are the
  // targets' own spelling of these nodes. Reading them as the node makes the
  // emitter write the helper — brackets, sigils and all — exactly as it was.
  dcsum: "list.sum",
  dcsort: "list.sort",
  dcreverse: "list.reverse",
  dcindex: "list.indexOf",
  dcappend: "list.append",
  dcconcat: "list.concat",
  dcslice: "list.slice",
  dcjoin: "str.join",
  // `join(list, sep)` is Julia's order, which is the node's order too; Perl's
  // `join(sep, list)` is the reverse and stays a plain call.
  studiojoin: "str.join",
  dcsplit: "str.split",
  dctrim: "str.trim",
  dcreplace: "str.replace",
  dcrepeat: "str.repeat",
  // Operators the importers emit as built-in calls: floor division, matrix
  // multiplication and the bitwise family.
  mathfloordiv: "math.floorDiv",
  floordiv: "math.floorDiv",
  mathmatmul: "math.matMul",
  matmul: "math.matMul",
  mathbitor: "math.bitOr",
  bitor: "math.bitOr",
  mathbitand: "math.bitAnd",
  bitand: "math.bitAnd",
  mathbitxor: "math.bitXor",
  bitxor: "math.bitXor",
  mathshiftleft: "math.shiftLeft",
  shiftleft: "math.shiftLeft",
  mathshiftright: "math.shiftRight",
  shiftright: "math.shiftRight",
  // Namespaced studio builtin ids, so `list.contains` is never confused with
  // the string operation of the same name.
  listappend: "list.append",
  listcontains: "list.contains",
  listget: "list.get",
  listreverse: "list.reverse",
  listsort: "list.sort",
  listconcat: "list.concat",
  listslice: "list.slice",
  listslicefrom: "list.sliceFrom",
  listsliceto: "list.sliceTo",
  // Names the Python importer emits for constructs that used to stay as text.
  strconcat: "str.concat",
  logicternary: "logic.ternary",
  methodcall: "method.call",
  valueproperty: "value.property",
};

/** `Foo.Bar` → `foobar`: the form the table is keyed by. */
export const normalizeCallName = (name: string) =>
  name.toLowerCase().replace(/[^a-z0-9]/g, "");

/** The part after the last `.` or `:` — `System.out.println` → `println`. */
export const lastSegment = (name: string) =>
  name.split(/[.:]/).filter(Boolean).pop() ?? name;

/**
 * Studio operation for a call, e.g. `items.get` → `list.get`, or null when the
 * studio has no node for it. A fully qualified studio id wins over the bare
 * method name.
 */
export function resolveStudioCall(name: string): string | null {
  return (
    STUDIO_CALLS[normalizeCallName(name)] ??
    STUDIO_CALLS[normalizeCallName(lastSegment(name))] ??
    null
  );
}
