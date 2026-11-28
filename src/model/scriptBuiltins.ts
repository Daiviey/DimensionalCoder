import type { BuiltinEmitter, EmitCtx } from "./builtins";

/**
 * The standard library as Lua and Perl spell it.
 *
 * Both languages are dynamic and their catalog entries are longer than the
 * C-like ones, so they live in one table keyed by built-in id instead of being
 * woven through every spec. `attachScriptTargets` puts them back on the specs,
 * which is still the one source of truth the palette, the docs and the
 * generators read.
 */

/** The node's member field, cleaned into an identifier. */
const memberName = (ctx: EmitCtx) =>
  String(ctx.data.name ?? "")
    .trim()
    .replace(/^\\./, "")
    .replace(/[^A-Za-z0-9_$]/g, "_");

/** Wired arguments in order, followed by the node's verbatim extra-argument text. */
const argumentText = (args: string[], ctx: EmitCtx, extra: string) => {
  const wired = args.filter((_, index) => ctx.connected[index + 1]);
  const suffix = extra.trim();
  if (suffix) wired.push(suffix);
  return wired;
};

export const LUA_API: Record<string, string> = {
  "math.abs": "math.abs(x)",
  "math.min": "math.min(a, b)",
  "math.max": "math.max(a, b)",
  "math.pow": "base ^ exp",
  "math.sqrt": "math.sqrt(x)",
  "math.floor": "math.floor(x)",
  "math.ceil": "math.ceil(x)",
  "math.round": "math.floor(x + 0.5) · no round() in Lua",
  "math.clamp": "math.max(low, math.min(x, high))",
  "math.floorDiv": "a // b · Lua 5.3+",
  "math.bitOr": "a | b · Lua 5.3+",
  "math.bitAnd": "a & b · Lua 5.3+",
  "math.bitXor": "a ~ b · Lua 5.3+",
  "math.shiftLeft": "a << b · Lua 5.3+",
  "math.shiftRight": "a >> b · Lua 5.3+",
  "str.upper": "string.upper(s)",
  "str.lower": "string.lower(s)",
  "str.trim": "dc_trim(s) · ^%s+ / %s+$ gsub",
  "str.replace": "dc_replace(s, from, to) · plain-text find",
  "str.contains": "string.find(s, needle, 1, true) ~= nil",
  "str.startsWith": "string.sub(s, 1, #prefix) == prefix",
  "str.endsWith": "string.sub(s, -#suffix) == suffix",
  "str.indexOf": "string.find(s, needle, 1, true) - 1",
  "str.charAt": "string.sub(s, i + 1, i + 1)",
  "str.substring": "string.sub(s, start + 1, start + len)",
  "str.toText": "tostring(v)",
  "str.toNumber": "tonumber(s) or 0",
  "list.append": "dc_append(list, value)",
  "list.sort": "dc_sort(list) · table.sort",
  "list.reverse": "dc_reverse(list)",
  "list.get": "list[i + 1] · tables are 1-based",
  "list.contains": "dc_index(list, value) >= 0",
  "list.sum": "dc_sum(list)",
  "list.indexOf": "dc_index(list, value) · -1 when absent",
  "value.property": "object.field",
  "method.call": "object:method(args)",
  "logic.ternary": "dc_choose(condition, a, b)",
  "list.slice": "dc_slice(list, start, stop)",
  "list.sliceFrom": "dc_slice_from(list, start)",
  "list.sliceTo": "dc_slice_to(list, stop)",
  "list.concat": "dc_concat(a, b)",
};

export const PERL_API: Record<string, string> = {
  "math.abs": "abs(x)",
  "math.min": "a < b ? a : b",
  "math.max": "a > b ? a : b",
  "math.pow": "base ** exp",
  "math.sqrt": "sqrt(x)",
  "math.floor": "POSIX::floor(x)",
  "math.ceil": "POSIX::ceil(x)",
  "math.round": "POSIX::floor(x + 0.5)",
  "math.clamp": "nested ternary",
  "math.floorDiv": "POSIX::floor(a / b)",
  "math.bitOr": "a | b",
  "math.bitAnd": "a & b",
  "math.bitXor": "a ^ b",
  "math.shiftLeft": "a << b",
  "math.shiftRight": "a >> b",
  "str.upper": "uc(s)",
  "str.lower": "lc(s)",
  "str.trim": "dc_trim(s)",
  "str.replace": "dc_replace(s, from, to) · s/\\Q…\\E/…/g",
  "str.contains": "index(s, needle) >= 0",
  "str.startsWith": "substr(s, 0, length(prefix)) eq prefix",
  "str.endsWith": "substr(s, -length(suffix)) eq suffix",
  "str.indexOf": "index(s, needle) · -1 when absent",
  "str.charAt": "substr(s, i, 1)",
  "str.substring": "substr(s, start, len)",
  "str.toText": "'' . v",
  "str.toNumber": "s + 0",
  "list.append": "(list, value)",
  "list.sort": "sort { $a <=> $b } list",
  "list.reverse": "reverse list",
  "list.get": "list[i]",
  "list.contains": "dc_index([list], value) >= 0",
  "list.sum": "dc_sum([list])",
  "list.indexOf": "dc_index([list], value)",
  "value.property": "object->{field}",
  "method.call": "object->method(args)",
  "logic.ternary": "condition ? a : b",
  "list.slice": "list[start .. end - 1]",
  "list.sliceFrom": "@{ dc_slice_from([list], start) }",
  "list.sliceTo": "@{ dc_slice_to([list], end) }",
  "list.concat": "(a, b)",
};

export const LUA_EMITTERS: Record<string, BuiltinEmitter> = {
  "math.abs": ([x]) => `math.abs(${x})`,
  "math.min": ([a, b]) => `math.min(${a}, ${b})`,
  "math.max": ([a, b]) => `math.max(${a}, ${b})`,
  "math.pow": ([b, e]) => `(${b} ^ ${e})`,
  "math.sqrt": ([x]) => `math.sqrt(${x})`,
  "math.floor": ([x]) => `math.floor(${x})`,
  "math.ceil": ([x]) => `math.ceil(${x})`,
  // Lua has no round(): half away from zero is the closest simple equivalent.
  "math.round": ([x]) => `math.floor((${x}) + 0.5)`,
  "math.clamp": ([x, lo, hi]) => `math.max(${lo}, math.min(${x}, ${hi}))`,
  "math.floorDiv": ([a, b]) => `(${a} // ${b})`,
  "math.bitOr": ([a, b]) => `(${a} | ${b})`,
  "math.bitAnd": ([a, b]) => `(${a} & ${b})`,
  "math.bitXor": ([a, b]) => `(${a} ~ ${b})`,
  "math.shiftLeft": ([a, b]) => `(${a} << ${b})`,
  "math.shiftRight": ([a, b]) => `(${a} >> ${b})`,
  "str.upper": ([s]) => `string.upper(${s})`,
  "str.lower": ([s]) => `string.lower(${s})`,
  "str.trim": ([s]) => `dc_trim(${s})`,
  "str.replace": ([s, from, to]) => `dc_replace(${s}, ${from}, ${to})`,
  "str.contains": ([s, n]) => `(string.find(${s}, ${n}, 1, true) ~= nil)`,
  "str.startsWith": ([s, p]) => `(string.sub(${s}, 1, #(${p})) == ${p})`,
  "str.endsWith": ([s, p]) => `(string.sub(${s}, -#(${p})) == ${p})`,
  "str.indexOf": ([s, n]) => `((string.find(${s}, ${n}, 1, true) or 0) - 1)`,
  "str.charAt": ([s, i]) => `string.sub(${s}, (${i}) + 1, (${i}) + 1)`,
  "str.substring": ([s, start, len]) =>
    `string.sub(${s}, (${start}) + 1, (${start}) + (${len}))`,
  "str.toText": ([v]) => `tostring(${v})`,
  "str.toNumber": ([s]) => `(tonumber(${s}) or 0)`,
  "list.append": ([l, v]) => `dc_append(${l}, ${v})`,
  "list.sort": ([l]) => `dc_sort(${l})`,
  "list.reverse": ([l]) => `dc_reverse(${l})`,
  "list.get": ([l, i]) => `(${l})[(${i}) + 1]`,
  "list.contains": ([l, v]) => `(dc_index(${l}, ${v}) >= 0)`,
  "list.sum": ([l]) => `dc_sum(${l})`,
  "list.indexOf": ([l, v]) => `dc_index(${l}, ${v})`,
  "value.property": ([object], ctx) =>
    `${ctx.receiver(object)}.${memberName(ctx)}`,
  "method.call": (args, ctx) => {
    const [object, ...rest] = args;
    const values = argumentText(rest, ctx, String(ctx.data.args ?? ""));
    return `${ctx.receiver(object)}:${memberName(ctx)}(${values.join(", ")})`;
  },
  "logic.ternary": ([c, a, b]) => `dc_choose(${c}, ${a}, ${b})`,
  "list.slice": ([l, from, to]) => `dc_slice(${l}, ${from}, ${to})`,
  "list.sliceFrom": ([l, from]) => `dc_slice_from(${l}, ${from})`,
  "list.sliceTo": ([l, to]) => `dc_slice_to(${l}, ${to})`,
  "list.concat": ([a, b]) => `dc_concat(${a}, ${b})`,
};

export const PERL_EMITTERS: Record<string, BuiltinEmitter> = {
  "math.abs": ([x]) => `abs(${x})`,
  "math.min": ([a, b]) => `((${a}) < (${b}) ? (${a}) : (${b}))`,
  "math.max": ([a, b]) => `((${a}) > (${b}) ? (${a}) : (${b}))`,
  "math.pow": ([b, e]) => `(${b} ** ${e})`,
  "math.sqrt": ([x]) => `sqrt(${x})`,
  "math.floor": ([x], ctx) => {
    ctx.use("POSIX");
    return `POSIX::floor(${x})`;
  },
  "math.ceil": ([x], ctx) => {
    ctx.use("POSIX");
    return `POSIX::ceil(${x})`;
  },
  "math.round": ([x], ctx) => {
    ctx.use("POSIX");
    return `POSIX::floor((${x}) + 0.5)`;
  },
  "math.clamp": ([x, lo, hi]) =>
    `((${x}) < (${lo}) ? (${lo}) : ((${x}) > (${hi}) ? (${hi}) : (${x})))`,
  "math.floorDiv": ([a, b], ctx) => {
    ctx.use("POSIX");
    return `POSIX::floor((${a}) / (${b}))`;
  },
  "math.bitOr": ([a, b]) => `(${a} | ${b})`,
  "math.bitAnd": ([a, b]) => `(${a} & ${b})`,
  "math.bitXor": ([a, b]) => `(${a} ^ ${b})`,
  "math.shiftLeft": ([a, b]) => `(${a} << ${b})`,
  "math.shiftRight": ([a, b]) => `(${a} >> ${b})`,
  "str.upper": ([s]) => `uc(${s})`,
  "str.lower": ([s]) => `lc(${s})`,
  "str.trim": ([s]) => `dc_trim(${s})`,
  "str.replace": ([s, from, to]) => `dc_replace(${s}, ${from}, ${to})`,
  "str.contains": ([s, n]) => `(index(${s}, ${n}) >= 0)`,
  "str.startsWith": ([s, p]) => `(substr(${s}, 0, length(${p})) eq ${p})`,
  "str.endsWith": ([s, p]) => `(substr(${s}, -length(${p})) eq ${p})`,
  "str.indexOf": ([s, n]) => `index(${s}, ${n})`,
  "str.charAt": ([s, i]) => `substr(${s}, ${i}, 1)`,
  "str.substring": ([s, start, len]) => `substr(${s}, ${start}, ${len})`,
  "str.toText": ([v]) => `("" . ${v})`,
  "str.toNumber": ([s]) => `((${s}) + 0)`,
  "list.append": ([l, v]) => `((${l}), ${v})`,
  "list.sort": ([l]) => `(sort { $a <=> $b } (${l}))`,
  "list.reverse": ([l]) => `(reverse (${l}))`,
  "list.get": ([l, i]) => `((${l})[${i}])`,
  "list.contains": ([l, v]) => `(dc_index([${l}], ${v}) >= 0)`,
  "list.sum": ([l]) => `dc_sum([${l}])`,
  "list.indexOf": ([l, v]) => `dc_index([${l}], ${v})`,
  "value.property": ([object], ctx) =>
    `${ctx.receiver(object)}->{${memberName(ctx)}}`,
  "method.call": (args, ctx) => {
    const [object, ...rest] = args;
    const values = argumentText(rest, ctx, String(ctx.data.args ?? ""));
    return `${ctx.receiver(object)}->${memberName(ctx)}(${values.join(", ")})`;
  },
  "logic.ternary": ([c, a, b]) => `((${c}) ? (${a}) : (${b}))`,
  "list.slice": ([l, from, to]) => `((${l})[${from} .. (${to}) - 1])`,
  "list.sliceFrom": ([l, from]) => `@{ dc_slice_from([${l}], ${from}) }`,
  "list.sliceTo": ([l, to]) => `@{ dc_slice_to([${l}], ${to}) }`,
  "list.concat": ([a, b]) => `((${a}), (${b}))`,
};

/**
 * Put the Lua and Perl emitters and API names onto the shared catalog. A target
 * with no entry for an operation leaves its palette node hidden, which is how
 * the catalog already stays honest about what a language can express.
 */
export function attachScriptTargets(
  specs: { id: string; api: Partial<Record<string, string>>; emit: Partial<Record<string, BuiltinEmitter>> }[],
): void {
  for (const spec of specs) {
    const lua = LUA_EMITTERS[spec.id];
    const perl = PERL_EMITTERS[spec.id];
    if (lua) {
      spec.emit.lua = lua;
      spec.api.lua = LUA_API[spec.id];
    }
    if (perl) {
      spec.emit.perl = perl;
      spec.api.perl = PERL_API[spec.id];
    }
  }
}
