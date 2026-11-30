import type { BuiltinEmitter, EmitCtx } from "./builtins";

/**
 * The standard library as JavaScript, TypeScript and PHP spell it.
 *
 * TypeScript shares JavaScript's emitters because it is a superset of the
 * language: the same expression is valid with or without types. PHP gets its
 * own table, since arrays, strings and concatenation all differ. An operation
 * missing here stays out of that target's palette, which is how the catalog
 * stays honest about what a language can express.
 */

/** The node's member field, cleaned into an identifier. */
const memberName = (ctx: EmitCtx) =>
  String(ctx.data.name ?? "")
    .trim()
    .replace(/^\./, "")
    .replace(/[^A-Za-z0-9_$]/g, "_");

/** Wired arguments in order, followed by the node's verbatim extra-argument text. */
const argumentText = (args: string[], ctx: EmitCtx, extra: string) => {
  const wired = args.filter((_, index) => ctx.connected[index + 1]);
  const suffix = extra.trim();
  if (suffix) wired.push(suffix);
  return wired;
};

export const JS_API: Record<string, string> = {
  "math.abs": "Math.abs(x)",
  "math.min": "Math.min(a, b)",
  "math.max": "Math.max(a, b)",
  "math.pow": "base ** exp",
  "math.sqrt": "Math.sqrt(x)",
  "math.floor": "Math.floor(x)",
  "math.ceil": "Math.ceil(x)",
  "math.round": "Math.round(x)",
  "math.clamp": "Math.max(low, Math.min(x, high))",
  "math.floorDiv": "Math.floor(a / b)",
  "math.randomInt": "low + Math.floor(Math.random() * (high - low + 1))",
  "math.log": "Math.floor(Math.log(x))",
  "math.exp": "Math.floor(Math.exp(x))",
  "math.sign": "Math.sign(x)",
  "math.bitOr": "a | b",
  "math.bitAnd": "a & b",
  "math.bitXor": "a ^ b",
  "math.shiftLeft": "a << b",
  "math.shiftRight": "a >> b",
  "str.upper": "s.toUpperCase()",
  "str.lower": "s.toLowerCase()",
  "str.trim": "s.trim()",
  "str.replace": "s.split(from).join(to) · replaces every match",
  "str.contains": "s.includes(needle)",
  "str.startsWith": "s.startsWith(prefix)",
  "str.endsWith": "s.endsWith(suffix)",
  "str.indexOf": "s.indexOf(needle) · -1 when absent",
  "str.charAt": "s[i]",
  "str.substring": "s.slice(start, start + len)",
  "str.toText": "String(v)",
  "str.toNumber": "Number.parseInt(s, 10)",
  "list.append": "[...list, value] · a new array",
  "list.sort": "[...list].sort((a, b) => a - b)",
  "list.reverse": "[...list].reverse()",
  "list.get": "list[i]",
  "list.contains": "list.includes(value)",
  "list.sum": "list.reduce((a, b) => a + b, 0)",
  "list.min": "Math.min(...list)",
  "list.max": "Math.max(...list)",
  "list.indexOf": "list.indexOf(value)",
  "value.property": "object.field",
  "method.call": "object.method(args)",
  "logic.ternary": "condition ? a : b",
  "list.slice": "list.slice(start, stop)",
  "list.sliceFrom": "list.slice(start)",
  "list.sliceTo": "list.slice(0, stop)",
  "list.concat": "a.concat(b)",
  "str.split": "s.split(sep)",
  "str.join": "list.join(sep)",
  "str.repeat": "s.repeat(n)",
  "str.charCode": "s.charCodeAt(i) · 0 when out of range",
  "list.insert": "[...list.slice(0, i), value, ...list.slice(i)]",
  "list.remove": "[...list.slice(0, i), ...list.slice(i + 1)]",
  "list.sortDescending": "[...list].sort((a, b) => b - a)",
  "time.now": "Date.now()",
  "env.get": "process.env[name] ?? ''",
  "file.read": 'readFileSync(path, "utf8") · node:fs',
  "file.write": 'writeFileSync(path, text) · node:fs',
  "json.stringify": "JSON.stringify(v)",
  "json.parse": "JSON.parse(s)",
  "io.readline": 'readFileSync(0, "utf8").trim() · node:fs',
  "io.readNumber": 'Number.parseInt(readFileSync(0, "utf8"), 10) || 0',
};

export const PHP_API: Record<string, string> = {
  "math.abs": "abs(x)",
  "math.min": "min(a, b)",
  "math.max": "max(a, b)",
  "math.pow": "base ** exp",
  "math.sqrt": "sqrt(x)",
  "math.floor": "floor(x)",
  "math.ceil": "ceil(x)",
  "math.round": "round(x)",
  "math.clamp": "max(low, min(x, high))",
  "math.floorDiv": "(int) floor(a / b)",
  "math.randomInt": "random_int(low, high)",
  "math.log": "(int) log(x)",
  "math.exp": "(int) exp(x)",
  "math.sign": "(x <=> 0)",
  "math.bitOr": "a | b",
  "math.bitAnd": "a & b",
  "math.bitXor": "a ^ b",
  "math.shiftLeft": "a << b",
  "math.shiftRight": "a >> b",
  "str.upper": "strtoupper(s)",
  "str.lower": "strtolower(s)",
  "str.trim": "trim(s)",
  "str.replace": "str_replace(from, to, s) · replaces every match",
  "str.contains": "str_contains(s, needle) · PHP 8",
  "str.startsWith": "str_starts_with(s, prefix) · PHP 8",
  "str.endsWith": "str_ends_with(s, suffix) · PHP 8",
  "str.indexOf": "strpos(s, needle) · -1 when absent",
  "str.charAt": "substr(s, i, 1)",
  "str.substring": "substr(s, start, len)",
  "str.toText": "(string) v",
  "str.toNumber": "intval(s)",
  "list.append": "array_merge(list, [value]) · a new array",
  "list.sort": "dc_sort(list) · usort with <=>",
  "list.reverse": "dc_reverse(list)",
  "list.get": "list[i]",
  "list.contains": "dc_index(list, value) >= 0",
  "list.sum": "dc_sum(list)",
  "list.min": "min(list)",
  "list.max": "max(list)",
  "list.indexOf": "dc_index(list, value) · -1 when absent",
  "value.property": "object->field",
  "method.call": "object->method(args)",
  "logic.ternary": "condition ? a : b",
  "list.slice": "dc_slice(list, start, stop)",
  "list.sliceFrom": "dc_slice_from(list, start)",
  "list.sliceTo": "dc_slice_to(list, stop)",
  "list.concat": "array_merge(a, b)",
  "str.split": "explode(sep, s)",
  "str.join": "implode(sep, list)",
  "str.repeat": "str_repeat(s, n)",
  "str.charCode": "ord(substr(s, i, 1))",
  "time.now": "(int) (microtime(true) * 1000)",
  "env.get": "getenv(name)",
  "file.read": "file_get_contents(path)",
  "file.write": "file_put_contents(path, text)",
  "json.stringify": "json_encode(v)",
  "json.parse": "json_decode(s, true)",
  "io.readline": "trim(fgets(STDIN))",
  "io.readNumber": "intval(fgets(STDIN))",
};

export const JS_EMITTERS: Record<string, BuiltinEmitter> = {
  "math.abs": ([x]) => `Math.abs(${x})`,
  "math.min": ([a, b]) => `Math.min(${a}, ${b})`,
  "math.max": ([a, b]) => `Math.max(${a}, ${b})`,
  "math.pow": ([b, e]) => `(${b} ** ${e})`,
  "math.sqrt": ([x]) => `Math.sqrt(${x})`,
  "math.floor": ([x]) => `Math.floor(${x})`,
  "math.ceil": ([x]) => `Math.ceil(${x})`,
  "math.round": ([x]) => `Math.round(${x})`,
  "math.clamp": ([x, lo, hi]) => `Math.max(${lo}, Math.min(${x}, ${hi}))`,
  "math.floorDiv": ([a, b]) => `Math.floor(${a} / ${b})`,
  "math.randomInt": ([lo, hi]) =>
    `((${lo}) + Math.floor(Math.random() * ((${hi}) - (${lo}) + 1)))`,
  "math.log": ([x]) => `Math.floor(Math.log(${x}))`,
  "math.exp": ([x]) => `Math.floor(Math.exp(${x}))`,
  "math.sign": ([x]) => `Math.sign(${x})`,
  "math.bitOr": ([a, b]) => `(${a} | ${b})`,
  "math.bitAnd": ([a, b]) => `(${a} & ${b})`,
  "math.bitXor": ([a, b]) => `(${a} ^ ${b})`,
  "math.shiftLeft": ([a, b]) => `(${a} << ${b})`,
  "math.shiftRight": ([a, b]) => `(${a} >> ${b})`,
  "str.upper": ([s], ctx) => `${ctx.receiver(s)}.toUpperCase()`,
  "str.lower": ([s], ctx) => `${ctx.receiver(s)}.toLowerCase()`,
  "str.trim": ([s], ctx) => `${ctx.receiver(s)}.trim()`,
  "str.replace": ([s, from, to], ctx) =>
    `${ctx.receiver(s)}.split(${from}).join(${to})`,
  "str.contains": ([s, n], ctx) => `${ctx.receiver(s)}.includes(${n})`,
  "str.startsWith": ([s, p], ctx) => `${ctx.receiver(s)}.startsWith(${p})`,
  "str.endsWith": ([s, p], ctx) => `${ctx.receiver(s)}.endsWith(${p})`,
  "str.indexOf": ([s, n], ctx) => `${ctx.receiver(s)}.indexOf(${n})`,
  "str.charAt": ([s, i], ctx) => `${ctx.receiver(s)}[${i}]`,
  "str.substring": ([s, start, len], ctx) =>
    `${ctx.receiver(s)}.slice(${start}, (${start}) + (${len}))`,
  "str.toText": ([v]) => `String(${v})`,
  "str.toNumber": ([s]) => `Number.parseInt(${s}, 10)`,
  "list.append": ([l, v]) => `[...${l}, ${v}]`,
  "list.sort": ([l]) => `[...${l}].sort((a, b) => a - b)`,
  "list.reverse": ([l]) => `[...${l}].reverse()`,
  "list.get": ([l, i], ctx) => `${ctx.receiver(l)}[${i}]`,
  "list.contains": ([l, v], ctx) => `${ctx.receiver(l)}.includes(${v})`,
  "list.sum": ([l], ctx) => `${ctx.receiver(l)}.reduce((a, b) => a + b, 0)`,
  "list.min": ([l]) => `Math.min(...${l})`,
  "list.max": ([l]) => `Math.max(...${l})`,
  "list.indexOf": ([l, v], ctx) => `${ctx.receiver(l)}.indexOf(${v})`,
  "value.property": ([object], ctx) => `${ctx.receiver(object)}.${memberName(ctx)}`,
  "method.call": (args, ctx) => {
    const [object, ...rest] = args;
    const values = argumentText(rest, ctx, String(ctx.data.args ?? ""));
    return `${ctx.receiver(object)}.${memberName(ctx)}(${values.join(", ")})`;
  },
  "logic.ternary": ([c, a, b]) => `((${c}) ? (${a}) : (${b}))`,
  "list.slice": ([l, from, to], ctx) => `${ctx.receiver(l)}.slice(${from}, ${to})`,
  "list.sliceFrom": ([l, from], ctx) => `${ctx.receiver(l)}.slice(${from})`,
  "list.sliceTo": ([l, to], ctx) => `${ctx.receiver(l)}.slice(0, ${to})`,
  "list.concat": ([a, b], ctx) => `${ctx.receiver(a)}.concat(${b})`,
  "str.split": ([s, sep], ctx) => `${ctx.receiver(s)}.split(${sep})`,
  "str.join": ([l, sep], ctx) => `${ctx.receiver(l)}.join(${sep})`,
  "str.repeat": ([s, n], ctx) => `${ctx.receiver(s)}.repeat(${n})`,
  "str.charCode": ([s, i], ctx) => `(${ctx.receiver(s)}.charCodeAt(${i}) || 0)`,
  "list.insert": ([l, i, v], ctx) =>
    `[...${ctx.receiver(l)}.slice(0, ${i}), ${v}, ...${ctx.receiver(l)}.slice(${i})]`,
  "list.remove": ([l, i], ctx) =>
    `[...${ctx.receiver(l)}.slice(0, ${i}), ...${ctx.receiver(l)}.slice((${i}) + 1)]`,
  "list.sortDescending": ([l], ctx) => `[...${ctx.receiver(l)}].sort((a, b) => b - a)`,
  "time.now": () => `Date.now()`,
  "env.get": ([name]) => `(process.env[${name}] ?? "")`,
  "file.read": ([path], ctx) => {
    ctx.use("node:fs");
    return `(existsSync(${path}) ? readFileSync(${path}, "utf8") : "")`;
  },
  "file.write": ([path, value], ctx) => {
    ctx.use("node:fs");
    return `(() => { try { writeFileSync(${path}, ${value}); return true; } catch { return false; } })()`;
  },
  "json.stringify": ([value]) => `JSON.stringify(${value})`,
  "json.parse": ([text]) => `JSON.parse(${text})`,
  // Node reads all of stdin at once: a synchronous read keeps the generated
  // program a straight-line script instead of an async readline loop.
  "io.readline": (_args, ctx) => {
    ctx.use("node:fs");
    return 'readFileSync(0, "utf8").trim()';
  },
  "io.readNumber": (_args, ctx) => {
    ctx.use("node:fs");
    return '(Number.parseInt(readFileSync(0, "utf8").trim(), 10) || 0)';
  },
};

export const PHP_EMITTERS: Record<string, BuiltinEmitter> = {
  "math.abs": ([x]) => `abs(${x})`,
  "math.min": ([a, b]) => `min(${a}, ${b})`,
  "math.max": ([a, b]) => `max(${a}, ${b})`,
  "math.pow": ([b, e]) => `(${b} ** ${e})`,
  "math.sqrt": ([x]) => `sqrt(${x})`,
  "math.floor": ([x]) => `floor(${x})`,
  "math.ceil": ([x]) => `ceil(${x})`,
  "math.round": ([x]) => `round(${x})`,
  "math.clamp": ([x, lo, hi]) => `max(${lo}, min(${x}, ${hi}))`,
  "math.floorDiv": ([a, b]) => `(int) floor((${a}) / (${b}))`,
  "math.randomInt": ([lo, hi]) => `random_int(${lo}, ${hi})`,
  "math.log": ([x]) => `(int) log(${x})`,
  "math.exp": ([x]) => `(int) exp(${x})`,
  "math.sign": ([x]) => `(${x} <=> 0)`,
  "math.bitOr": ([a, b]) => `(${a} | ${b})`,
  "math.bitAnd": ([a, b]) => `(${a} & ${b})`,
  "math.bitXor": ([a, b]) => `(${a} ^ ${b})`,
  "math.shiftLeft": ([a, b]) => `(${a} << ${b})`,
  "math.shiftRight": ([a, b]) => `(${a} >> ${b})`,
  "str.upper": ([s]) => `strtoupper(${s})`,
  "str.lower": ([s]) => `strtolower(${s})`,
  "str.trim": ([s]) => `trim(${s})`,
  "str.replace": ([s, from, to]) => `str_replace(${from}, ${to}, ${s})`,
  "str.contains": ([s, n]) => `str_contains(${s}, ${n})`,
  "str.startsWith": ([s, p]) => `str_starts_with(${s}, ${p})`,
  "str.endsWith": ([s, p]) => `str_ends_with(${s}, ${p})`,
  "str.indexOf": ([s, n]) => `(strpos(${s}, ${n}) === false ? -1 : strpos(${s}, ${n}))`,
  "str.charAt": ([s, i]) => `substr(${s}, ${i}, 1)`,
  "str.substring": ([s, start, len]) => `substr(${s}, ${start}, ${len})`,
  "str.toText": ([v]) => `(string) (${v})`,
  "str.toNumber": ([s]) => `intval(${s})`,
  "list.append": ([l, v]) => `array_merge(${l}, [${v}])`,
  "list.sort": ([l]) => `dc_sort(${l})`,
  "list.reverse": ([l]) => `dc_reverse(${l})`,
  "list.get": ([l, i], ctx) => `${ctx.receiver(l)}[${i}]`,
  "list.contains": ([l, v]) => `(dc_index(${l}, ${v}) >= 0)`,
  "list.sum": ([l]) => `dc_sum(${l})`,
  "list.min": ([l]) => `min(${l})`,
  "list.max": ([l]) => `max(${l})`,
  "list.indexOf": ([l, v]) => `dc_index(${l}, ${v})`,
  "value.property": ([object], ctx) =>
    `${ctx.receiver(object)}->{${memberName(ctx)}}`,
  "method.call": (args, ctx) => {
    const [object, ...rest] = args;
    const values = argumentText(rest, ctx, String(ctx.data.args ?? ""));
    return `${ctx.receiver(object)}->${memberName(ctx)}(${values.join(", ")})`;
  },
  "logic.ternary": ([c, a, b]) => `((${c}) ? (${a}) : (${b}))`,
  "list.slice": ([l, from, to]) => `dc_slice(${l}, ${from}, ${to})`,
  "list.sliceFrom": ([l, from]) => `dc_slice_from(${l}, ${from})`,
  "list.sliceTo": ([l, to]) => `dc_slice_to(${l}, ${to})`,
  "list.concat": ([a, b]) => `array_merge(${a}, ${b})`,
  "str.split": ([s, sep]) => `explode(${sep}, ${s})`,
  "str.join": ([l, sep]) => `implode(${sep}, ${l})`,
  "str.repeat": ([s, n]) => `str_repeat(${s}, ${n})`,
  "str.charCode": ([s, i]) => `ord(substr(${s}, ${i}, 1))`,
  "time.now": () => `(int) (microtime(true) * 1000)`,
  "env.get": ([name]) => `((string) getenv(${name}))`,
  "file.read": ([path]) => `((string) @file_get_contents(${path}))`,
  "file.write": ([path, value]) => `(file_put_contents(${path}, ${value}) !== false)`,
  "json.stringify": ([value]) => `json_encode(${value})`,
  "json.parse": ([text]) => `json_decode(${text}, true)`,
  "io.readline": () => `trim((string) fgets(STDIN))`,
  "io.readNumber": () => `intval(fgets(STDIN))`,
};

/**
 * Put the JavaScript, TypeScript and PHP emitters onto the shared catalog.
 * TypeScript reads JavaScript's entry directly, because every expression the
 * JavaScript generator writes is also valid TypeScript.
 */
export function attachWebTargets(
  specs: {
    id: string;
    api: Partial<Record<string, string>>;
    emit: Partial<Record<string, BuiltinEmitter>>;
  }[],
): void {
  for (const spec of specs) {
    const js = JS_EMITTERS[spec.id];
    if (js) {
      spec.emit.javascript = js;
      spec.emit.typescript = js;
      spec.api.javascript = JS_API[spec.id];
      spec.api.typescript = JS_API[spec.id];
    }
    const php = PHP_EMITTERS[spec.id];
    if (php) {
      spec.emit.php = php;
      spec.api.php = PHP_API[spec.id];
    }
  }
}
