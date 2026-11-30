import type { BuiltinEmitter, EmitCtx } from "./builtins";

/**
 * The standard library as Julia 1.x spells it.
 *
 * Julia's indexes are 1-based and its slices are inclusive on both ends, so the
 * seven operations whose canvas contract is Python's 0-based, end-exclusive
 * convention go through the `studio_` helpers the generator writes on demand.
 * Everything else is a plain Base call.
 */

const memberName = (ctx: EmitCtx) =>
  String(ctx.data.name ?? "")
    .trim()
    .replace(/^\./, "")
    .replace(/[^A-Za-z0-9_$]/g, "_");

const argumentText = (args: string[], ctx: EmitCtx, extra: string) => {
  const wired = args.filter((_, index) => ctx.connected[index + 1]);
  const suffix = extra.trim();
  if (suffix) wired.push(suffix);
  return wired;
};

export const JULIA_API: Record<string, string> = {
  "math.abs": "abs(x)",
  "math.min": "min(a, b)",
  "math.max": "max(a, b)",
  "math.pow": "base^exp",
  "math.sqrt": "sqrt(x)",
  "math.floor": "floor(Int, x)",
  "math.ceil": "ceil(Int, x)",
  "math.round": "round(Int, x)",
  "math.clamp": "clamp(x, low, high)",
  "math.floorDiv": "fld(a, b)",
  "math.randomInt": "rand(low:high)",
  "math.log": "floor(Int, log(x))",
  "math.exp": "floor(Int, exp(x))",
  "math.sign": "sign(x)",
  "math.matMul": "a * b",
  "math.bitOr": "a | b",
  "math.bitAnd": "a & b",
  "math.bitXor": "xor(a, b)",
  "math.shiftLeft": "a << b",
  "math.shiftRight": "a >> b",
  "str.upper": "uppercase(s)",
  "str.lower": "lowercase(s)",
  "str.trim": "strip(s)",
  "str.replace": "replace(s, from => to)",
  "str.contains": "occursin(needle, s)",
  "str.startsWith": "startswith(s, prefix)",
  "str.endsWith": "endswith(s, suffix)",
  "str.indexOf": "studio_index_of(s, needle)",
  "str.charAt": "studio_char_at(s, i)",
  "str.substring": "studio_substring(s, start, len)",
  "str.toText": "string(v)",
  "str.toNumber": "parse(Int, s)",
  "list.append": "push!(list, value)",
  "list.sort": "sort(list)",
  "list.reverse": "reverse(list)",
  "list.get": "list[i + 1]",
  "list.contains": "value in list",
  "list.sum": "sum(list)",
  "list.min": "minimum(list)",
  "list.max": "maximum(list)",
  "list.indexOf": "studio_list_index_of(list, value)",
  "value.property": 'object["field"]',
  "method.call": "object.method(args)",
  "logic.ternary": "condition ? a : b",
  "list.slice": "list[start + 1:stop]",
  "list.sliceFrom": "list[start + 1:end]",
  "list.sliceTo": "list[1:stop]",
  "list.concat": "vcat(a, b)",
  "str.split": "String.(split(s, sep))",
  "str.join": "join(list, sep)",
  "str.repeat": "repeat(s, n)",
  "str.charCode": "studio_char_code(s, i)",
  "list.insert": "insert!(list, i + 1, value)",
  "list.remove": "deleteat!(list, i + 1)",
  "list.sortDescending": "sort(list, rev = true)",
  "time.now": "time()",
  "env.get": "get(ENV, name, \"\")",
  "file.read": "read(path, String)",
  "file.write": "write(path, text)",
  "io.readline": "readline()",
  "io.readNumber": "studio_read_number()",
};

export const JULIA_EMITTERS: Record<string, BuiltinEmitter> = {
  "math.abs": ([x]) => `abs(${x})`,
  "math.min": ([a, b]) => `min(${a}, ${b})`,
  "math.max": ([a, b]) => `max(${a}, ${b})`,
  "math.pow": ([b, e]) => `(${b})^(${e})`,
  "math.sqrt": ([x]) => `sqrt(${x})`,
  "math.floor": ([x]) => `floor(Int, ${x})`,
  "math.ceil": ([x]) => `ceil(Int, ${x})`,
  "math.round": ([x]) => `round(Int, ${x})`,
  "math.clamp": ([x, lo, hi]) => `clamp(${x}, ${lo}, ${hi})`,
  "math.floorDiv": ([a, b]) => `fld(${a}, ${b})`,
  "math.randomInt": ([lo, hi]) => `rand(${lo}:${hi})`,
  "math.log": ([x]) => `floor(Int, log(${x}))`,
  "math.exp": ([x]) => `floor(Int, exp(${x}))`,
  "math.sign": ([x]) => `sign(${x})`,
  "math.matMul": ([a, b]) => `(${a} * ${b})`,
  "math.bitOr": ([a, b]) => `(${a} | ${b})`,
  "math.bitAnd": ([a, b]) => `(${a} & ${b})`,
  "math.bitXor": ([a, b]) => `xor(${a}, ${b})`,
  "math.shiftLeft": ([a, b]) => `(${a} << ${b})`,
  "math.shiftRight": ([a, b]) => `(${a} >> ${b})`,
  "str.upper": ([s]) => `uppercase(${s})`,
  "str.lower": ([s]) => `lowercase(${s})`,
  "str.trim": ([s]) => `strip(${s})`,
  "str.replace": ([s, from, to]) => `replace(${s}, ${from} => ${to})`,
  "str.contains": ([s, n]) => `occursin(${n}, ${s})`,
  "str.startsWith": ([s, p]) => `startswith(${s}, ${p})`,
  "str.endsWith": ([s, p]) => `endswith(${s}, ${p})`,
  "str.indexOf": ([s, n]) => `studio_index_of(${s}, ${n})`,
  "str.charAt": ([s, i]) => `studio_char_at(${s}, ${i})`,
  "str.substring": ([s, start, len]) => `studio_substring(${s}, ${start}, ${len})`,
  "str.toText": ([v]) => `string(${v})`,
  "str.toNumber": ([s]) => `parse(Int, strip(${s}))`,
  "list.append": ([l, v]) => `push!(${l}, ${v})`,
  "list.sort": ([l]) => `sort(${l})`,
  "list.reverse": ([l]) => `reverse(${l})`,
  "list.get": ([l, i], ctx) => `${ctx.receiver(l)}[(${i}) + 1]`,
  "list.contains": ([l, v]) => `in(${v}, ${l})`,
  "list.sum": ([l]) => `sum(${l})`,
  "list.min": ([l]) => `minimum(${l})`,
  "list.max": ([l]) => `maximum(${l})`,
  "list.indexOf": ([l, v]) => `studio_list_index_of(${l}, ${v})`,
  "value.property": ([object], ctx) => `${ctx.receiver(object)}[${JSON.stringify(memberName(ctx))}]`,
  "method.call": (args, ctx) => {
    const [object, ...rest] = args;
    const values = argumentText(rest, ctx, String(ctx.data.args ?? ""));
    return `${ctx.receiver(object)}.${memberName(ctx)}(${values.join(", ")})`;
  },
  "logic.ternary": ([c, a, b]) => `((${c}) ? (${a}) : (${b}))`,
  "list.slice": ([l, from, to], ctx) => `${ctx.receiver(l)}[(${from}) + 1:(${to})]`,
  "list.sliceFrom": ([l, from], ctx) => `${ctx.receiver(l)}[(${from}) + 1:end]`,
  "list.sliceTo": ([l, to], ctx) => `${ctx.receiver(l)}[1:(${to})]`,
  "list.concat": ([a, b]) => `vcat(${a}, ${b})`,
  "str.split": ([s, sep], ctx) => `String.(split(${ctx.receiver(s)}, ${sep}))`,
  "str.join": ([l, sep]) => `join(${l}, ${sep})`,
  "str.repeat": ([s, n]) => `repeat(${s}, ${n})`,
  "str.charCode": ([s, i]) => `studio_char_code(${s}, ${i})`,
  "list.insert": ([l, i, v], ctx) => `insert!(${ctx.receiver(l)}, (${i}) + 1, ${v})`,
  "list.remove": ([l, i], ctx) => `deleteat!(${ctx.receiver(l)}, (${i}) + 1)`,
  "list.sortDescending": ([l]) => `sort(${l}, rev = true)`,
  "time.now": () => "time()",
  "env.get": ([name]) => `get(ENV, ${name}, "")`,
  "file.read": ([path]) => `(isfile(${path}) ? read(${path}, String) : "")`,
  "file.write": ([path, value]) => `(try; write(${path}, ${value}); true; catch; false; end)`,
  "io.readline": () => "readline()",
  "io.readNumber": () => "studio_read_number()",
};
