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
  "math.randomInt": "math.random(low, high)",
  "math.log": "math.log(x)",
  "math.exp": "math.exp(x)",
  "math.sign": "x > 0 and 1 or (x < 0 and -1 or 0)",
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
  "list.min": "math.min(table.unpack(list))",
  "list.max": "math.max(table.unpack(list))",
  "list.indexOf": "dc_index(list, value) · -1 when absent",
  "value.property": "object.field",
  "method.call": "object:method(args)",
  "logic.ternary": "dc_choose(condition, a, b)",
  "list.slice": "dc_slice(list, start, stop)",
  "list.sliceFrom": "dc_slice_from(list, start)",
  "list.sliceTo": "dc_slice_to(list, stop)",
  "list.concat": "dc_concat(a, b)",
  "str.split": "dc_split(s, sep) · literal separator",
  "str.join": "dc_join(list, sep) · table.concat",
  "str.repeat": "dc_repeat(s, n)",
  "str.charCode": "string.byte(s, i + 1) · strings are 1-based",
  "io.readline": 'io.read("l") · nil at end of input',
  "io.readNumber": 'tonumber(io.read("l")) or 0',
  "time.now": "os.time() * 1000 · whole seconds",
  "env.get": "os.getenv(name)",
  "file.read": "io.open(path, \"r\"):read(\"a\")",
  "file.write": "io.open(path, \"w\"):write(text)",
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
  "math.randomInt": "low + int(rand(high - low + 1))",
  "math.log": "int(log(x))",
  "math.exp": "int(exp(x))",
  "math.sign": "x <=> 0",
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
  "list.min": "List::Util::min(list) · use List::Util",
  "list.max": "List::Util::max(list) · use List::Util",
  "value.property": "object->{field}",
  "method.call": "object->method(args)",
  "logic.ternary": "condition ? a : b",
  "list.slice": "list[start .. end - 1]",
  "list.sliceFrom": "@{ dc_slice_from([list], start) }",
  "list.sliceTo": "@{ dc_slice_to([list], end) }",
  "list.concat": "(a, b)",
  "str.split": "dc_split(s, sep) · a list in list context",
  "str.join": "join(sep, list)",
  "str.repeat": "s x n",
  "str.charCode": "ord(substr(s, i, 1))",
  "io.readline": "dc_read_line() · chomped",
  "io.readNumber": "dc_read_line() + 0",
  "time.now": "int(time() * 1000)",
  "env.get": "$ENV{name}",
  "file.read": "slurp a file handle",
  "file.write": "open + print",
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
  "math.randomInt": ([lo, hi]) => `math.random(${lo}, ${hi})`,
  "math.log": ([x]) => `math.floor(math.log(${x}))`,
  "math.exp": ([x]) => `math.floor(math.exp(${x}))`,
  "math.sign": ([x]) => `((${x}) > 0 and 1 or ((${x}) < 0 and -1 or 0))`,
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
  "list.min": ([l]) => `math.min(table.unpack(${l}))`,
  "list.max": ([l]) => `math.max(table.unpack(${l}))`,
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
  "str.split": ([s, sep]) => `dc_split(${s}, ${sep})`,
  "str.join": ([l, sep]) => `dc_join(${l}, ${sep})`,
  "str.repeat": ([s, n]) => `dc_repeat(${s}, ${n})`,
  "str.charCode": ([s, i]) => `(string.byte(${s}, (${i}) + 1) or 0)`,
  "io.readline": () => '(io.read("l") or "")',
  "io.readNumber": () => '(tonumber(io.read("l")) or 0)',
  "time.now": () => `(os.time() * 1000)`,
  "env.get": ([name]) => `(os.getenv(${name}) or "")`,
  "file.read": ([path]) =>
    `(function(__path) local __f = io.open(__path, "r") if not __f then return "" end local __data = __f:read("a") __f:close() return __data end)(${path})`,
  "file.write": ([path, value]) =>
    `(function(__path, __text) local __f = io.open(__path, "w") if not __f then return false end __f:write(__text) __f:close() return true end)(${path}, ${value})`,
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
  "math.randomInt": ([lo, hi]) => `((${lo}) + int(rand((${hi}) - (${lo}) + 1)))`,
  "math.log": ([x]) => `int(log(${x}))`,
  "math.exp": ([x]) => `int(exp(${x}))`,
  "math.sign": ([x]) => `((${x}) <=> 0)`,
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
  "list.min": ([l], ctx) => {
    ctx.use("List::Util");
    return `List::Util::min(${l})`;
  },
  "list.max": ([l], ctx) => {
    ctx.use("List::Util");
    return `List::Util::max(${l})`;
  },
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
  "str.split": ([s, sep]) => `dc_split(${s}, ${sep})`,
  "str.join": ([l, sep]) => `join(${sep}, ${l})`,
  "str.repeat": ([s, n]) => `((${s}) x (${n}))`,
  "str.charCode": ([s, i]) => `ord(substr(${s}, ${i}, 1))`,
  "io.readline": () => "dc_read_line()",
  "io.readNumber": () => "(dc_read_line() + 0)",
  "time.now": () => `int(time() * 1000)`,
  "env.get": ([name]) => `($ENV{${name}} // "")`,
  "file.read": ([path]) =>
    `(-e ${path} ? do { open(my $__fh, "<", ${path}); local $/; scalar <$__fh> } : "")`,
  "file.write": ([path, value]) =>
    `(do { if (open(my $__fh, ">", ${path})) { print $__fh ${value}; close($__fh); 1 } else { 0 } })`,
};

/**
 * Put the Lua and Perl emitters and API names onto the shared catalog. A target
 * with no entry for an operation leaves its palette node hidden, which is how
 * the catalog already stays honest about what a language can express.
 */
/**
 * Bash: integer arithmetic in `$(( ))` and text through the `studio_*` helpers.
 * Float maths (sqrt, floor, ceil, round) is left out because the shell has no
 * floating-point arithmetic without awk or bc, and inventing one would be
 * claiming a capability the target does not have.
 */
export const BASH_API: Record<string, string> = {
  "math.abs": "$(( x < 0 ? -x : x ))",
  "math.min": "$(( a < b ? a : b ))",
  "math.max": "$(( a > b ? a : b ))",
  "math.pow": "$(( a ** b ))",
  "math.floorDiv": "$(( a / b )) · truncates toward zero",
  "str.upper": "${s^^} · Bash 4",
  "str.lower": "${s,,} · Bash 4",
  "str.trim": "studio_trim s",
  "list.sum": "studio_sum words",
  "list.sort": "studio_sort words",
  "list.reverse": "studio_reverse words",
};

export const BASH_EMITTERS: Record<string, BuiltinEmitter> = {
  "math.abs": ([x]) => `$(( (${x}) < 0 ? -(${x}) : (${x}) ))`,
  "math.min": ([a, b]) => `$(( (${a}) < (${b}) ? (${a}) : (${b}) ))`,
  "math.max": ([a, b]) => `$(( (${a}) > (${b}) ? (${a}) : (${b}) ))`,
  "math.pow": ([a, b]) => `$(( (${a}) ** (${b}) ))`,
  "math.floorDiv": ([a, b]) => `$(( (${a}) / (${b}) ))`,
  "str.upper": ([s]) => `$(studio_upper ${s})`,
  "str.lower": ([s]) => `$(studio_lower ${s})`,
  "str.trim": ([s]) => `$(studio_trim ${s})`,
  "list.sum": ([l]) => `$(studio_sum "${l}")`,
  "list.sort": ([l]) => `$(studio_sort "${l}")`,
  "list.reverse": ([l]) => `$(studio_reverse "${l}")`,
};

/**
 * Common Lisp: lists are proper lists, so the operations are `reduce`, `sort`
 * on a copy, `subseq` and `member` rather than anything invented here.
 */
export const LISP_API: Record<string, string> = {
  "math.abs": "(abs x)",
  "math.min": "(min a b)",
  "math.max": "(max a b)",
  "math.sqrt": "(sqrt x)",
  "math.floor": "(floor x)",
  "math.floorDiv": "(floor a b)",
  "math.randomInt": "(+ low (random (+ 1 (- high low))))",
  "math.log": "(floor (log x))",
  "math.exp": "(floor (exp x))",
  "math.sign": "(signum x)",
  "str.replace": "(with-output-to-string …) · search/subseq loop",
  "list.sum": "(reduce #'+ list)",
  "list.min": "(reduce #'min list)",
  "list.max": "(reduce #'max list)",
  "list.sort": "(sort (copy-list list) #'<)",
  "list.reverse": "(reverse list)",
  "list.get": "(nth i list)",
  "list.contains": "(if (member value list) t nil)",
  "list.insert": "(append (subseq list 0 i) (list value) (subseq list i))",
  "list.remove": "(append (subseq list 0 i) (subseq list (1+ i)))",
  "str.trim": "(string-trim '(#\\Space #\\Tab #\\Newline) s)",
  "str.upper": "(string-upcase s)",
  "str.lower": "(string-downcase s)",
  "str.repeat": "(format nil \"~v@{~a~:*~}\" n s)",
  "env.get": "(sb-ext:posix-getenv name)",
};

export const LISP_EMITTERS: Record<string, BuiltinEmitter> = {
  "math.abs": ([x]) => `(abs ${x})`,
  "math.min": ([a, b]) => `(min ${a} ${b})`,
  "math.max": ([a, b]) => `(max ${a} ${b})`,
  "math.sqrt": ([x]) => `(sqrt ${x})`,
  "math.floor": ([x]) => `(floor ${x})`,
  "math.floorDiv": ([a, b]) => `(floor ${a} ${b})`,
  "math.randomInt": ([lo, hi]) => `(+ ${lo} (random (+ 1 (- ${hi} ${lo}))))`,
  "math.log": ([x]) => `(floor (log ${x}))`,
  "math.exp": ([x]) => `(floor (exp ${x}))`,
  "math.sign": ([x]) => `(signum ${x})`,
  // `substitute` replaces characters, not substrings, so this walks the string
  // with `search` and copies the pieces into an output string.
  "str.replace": ([s, from, to]) =>
    `(with-output-to-string (out) (loop with start = 0 for at = (search ${from} ${s} :start2 start) while at do (write-string (subseq ${s} start at) out) (write-string ${to} out) (setf start (+ at (length ${from}))) finally (write-string (subseq ${s} start) out)))`,
  "list.sum": ([l]) => `(reduce (function +) ${l})`,
  "list.min": ([l]) => `(reduce (function min) ${l})`,
  "list.max": ([l]) => `(reduce (function max) ${l})`,
  "list.sort": ([l]) => `(sort (copy-list ${l}) (function <))`,
  "list.reverse": ([l]) => `(reverse ${l})`,
  "list.get": ([l, i]) => `(nth ${i} ${l})`,
  "list.contains": ([l, v]) => `(if (member ${v} ${l}) t nil)`,
  "list.insert": ([l, i, v]) =>
    `(append (subseq ${l} 0 ${i}) (list ${v}) (subseq ${l} ${i}))`,
  "list.remove": ([l, i]) => `(append (subseq ${l} 0 ${i}) (subseq ${l} (1+ ${i})))`,
  "str.trim": ([s]) => `(string-trim '(#\\Space #\\Tab #\\Newline) ${s})`,
  "str.upper": ([s]) => `(string-upcase ${s})`,
  "str.lower": ([s]) => `(string-downcase ${s})`,
  "str.repeat": ([s, n]) => `(format nil "~v@{~a~:*~}" ${n} ${s})`,
  "env.get": ([name]) => `(or (sb-ext:posix-getenv ${name}) "")`,
};

/**
 * Free Pascal: lists are `TStringArray`, so text operations are direct and the
 * numeric ones go through the `Studio*` helpers that convert with StrToFloat.
 */
export const PASCAL_API: Record<string, string> = {
  "math.floorDiv": "Floor(a / b)",
  "list.sum": "StudioSum(list)",
  "list.sort": "StudioSortNum(list)",
  "list.reverse": "StudioReverse(list)",
  "list.get": "list[Trunc(i)]",
  "list.contains": "StudioHas(list, value)",
  "str.trim": "Trim(s)",
  "str.replace": "StringReplace(s, from, to, [rfReplaceAll])",
  "str.upper": "UpperCase(s)",
  "str.lower": "LowerCase(s)",
  "str.split": "SplitString(s, sep)",
  "str.join": "StudioJoin(list, sep)",
  "str.repeat": "DupeString(s, Trunc(n))",
  "str.charCode": "Ord(s[i + 1]) · strings are 1-based",
  "str.toNumber": "StrToFloat(s)",
};

export const PASCAL_EMITTERS: Record<string, BuiltinEmitter> = {
  "math.floorDiv": ([a, b]) => `Floor(${a} / ${b})`,
  "list.sum": ([l]) => `StudioSum(${l})`,
  "list.sort": ([l]) => `StudioSortNum(${l})`,
  "list.reverse": ([l]) => `StudioReverse(${l})`,
  "list.get": ([l, i]) => `${l}[Trunc(${i})]`,
  "list.contains": ([l, v]) => `StudioHas(${l}, ${v})`,
  "str.trim": ([s]) => `Trim(${s})`,
  "str.replace": ([s, from, to]) => `StringReplace(${s}, ${from}, ${to}, [rfReplaceAll])`,
  "str.upper": ([s]) => `UpperCase(${s})`,
  "str.lower": ([s]) => `LowerCase(${s})`,
  "str.split": ([s, sep]) => `SplitString(${s}, ${sep})`,
  "str.join": ([l, sep]) => `StudioJoin(${l}, ${sep})`,
  "str.repeat": ([s, n]) => `DupeString(${s}, Trunc(${n}))`,
  "str.charCode": ([s, i]) => `Ord(${s}[Trunc(${i}) + 1])`,
  "str.toNumber": ([s]) => `StrToFloat(${s})`,
};

/**
 * C and Cilk: one list model, a counted array of `long long`, reached through
 * the `studio_list_*` helpers the wrapper writes when a program uses one.
 */
export const C_API: Record<string, string> = {
  "math.floorDiv": "a / b",
  "env.get": "getenv(name)",
  "file.read": "studio_read_file(path)",
  "file.write": "studio_write_file(path, text)",
  "math.randomInt": "low + rand() % (high - low + 1)",
  "math.sign": "x > 0 ? 1 : (x < 0 ? -1 : 0)",
  "list.sum": "studio_list_sum(list)",
  "list.sort": "studio_list_sort(list)",
  "list.reverse": "studio_list_reverse(list)",
  "list.get": "studio_list_get(list, i)",
  "list.contains": "studio_list_has(list, value)",
  "str.trim": "studio_trim(s)",
  "str.replace": "studio_replace(s, from, to)",
  "str.upper": "studio_upper(s)",
  "str.lower": "studio_lower(s)",
  "str.toNumber": "atoll(s)",
};

export const C_EMITTERS: Record<string, BuiltinEmitter> = {
  "math.floorDiv": ([a, b]) => `((${a}) / (${b}))`,
  "env.get": ([name]) => `(getenv(${name}) ? getenv(${name}) : "")`,
  "file.read": ([path]) => `studio_read_file(${path})`,
  "file.write": ([path, value]) => `studio_write_file(${path}, ${value})`,
  "math.randomInt": ([lo, hi]) =>
    `((${lo}) + rand() % ((${hi}) - (${lo}) + 1))`,
  "math.sign": ([x]) => `(((${x}) > 0) ? 1 : (((${x}) < 0) ? -1 : 0))`,
  "list.sum": ([l]) => `studio_list_sum(${l})`,
  "list.sort": ([l]) => `studio_list_sort(${l})`,
  "list.reverse": ([l]) => `studio_list_reverse(${l})`,
  "list.get": ([l, i]) => `studio_list_get(${l}, ${i})`,
  "list.contains": ([l, v]) => `studio_list_has(${l}, ${v})`,
  "str.trim": ([s]) => `studio_trim(${s})`,
  "str.replace": ([s, from, to]) => `studio_replace(${s}, ${from}, ${to})`,
  "str.upper": ([s]) => `studio_upper(${s})`,
  "str.lower": ([s]) => `studio_lower(${s})`,
  "str.toNumber": ([s]) => `atoll(${s})`,
};

/**
 * Zig: a list is a slice of `i64`; the helpers copy with the page allocator,
 * the same way `studioConcat` already does for text.
 */
export const ZIG_API: Record<string, string> = {
  "math.floorDiv": "@divTrunc(a, b)",
  "math.randomInt": "std.crypto.random.intRangeAtMost(i64, low, high)",
  "list.sum": "studioListSum(list)",
  "list.sort": "studioListSort(list)",
  "list.reverse": "studioListReverse(list)",
  "list.get": "studioListGet(list, i)",
  "list.contains": "studioListHas(list, value)",
  "str.trim": "std.mem.trim(u8, s, \" \\t\\r\\n\")",
  "str.replace": "studioReplace(s, from, to)",
  "str.upper": "studioUpper(s)",
  "str.lower": "studioLower(s)",
  "str.toNumber": "std.fmt.parseInt(i64, s, 10)",
};

export const ZIG_EMITTERS: Record<string, BuiltinEmitter> = {
  "math.floorDiv": ([a, b]) => `@divTrunc(${a}, ${b})`,
  "math.randomInt": ([lo, hi]) =>
    `std.crypto.random.intRangeAtMost(i64, ${lo}, ${hi})`,
  "list.sum": ([l]) => `studioListSum(${l})`,
  "list.sort": ([l]) => `studioListSort(${l})`,
  "list.reverse": ([l]) => `studioListReverse(${l})`,
  "list.get": ([l, i]) => `studioListGet(${l}, ${i})`,
  "list.contains": ([l, v]) => `studioListHas(${l}, ${v})`,
  "str.trim": ([s]) => `studioTrim(${s})`,
  "str.replace": ([s, from, to]) => `studioReplace(${s}, ${from}, ${to})`,
  "str.upper": ([s]) => `studioUpper(${s})`,
  "str.lower": ([s]) => `studioLower(${s})`,
  "str.toNumber": ([s]) => `(std.fmt.parseInt(i64, ${s}, 10) catch 0)`,
};

/**
 * Lean 4: `List.sum`, `String.trim`/`replace`/`toUpper` are core functions, and
 * sorting goes through the `studioSortInts` helper the wrapper writes.
 */
export const LEAN_API: Record<string, string> = {
  "math.floorDiv": "a / b · Int.ediv",
  "list.sum": "list.sum",
  "list.sort": "studioSortInts list",
  "list.reverse": "list.reverse",
  "str.trim": "s.trim",
  "str.replace": "s.replace from to",
  "str.upper": "s.toUpper",
  "str.lower": "s.toLower",
};

export const LEAN_EMITTERS: Record<string, BuiltinEmitter> = {
  "math.floorDiv": ([a, b]) => `(${a} / ${b})`,
  "list.sum": ([l]) => `(${l}).sum`,
  "list.sort": ([l]) => `(studioSortInts ${l})`,
  "list.reverse": ([l]) => `(${l}).reverse`,
  "str.trim": ([s]) => `(${s}).trim`,
  "str.replace": ([s, from, to]) => `((${s}).replace ${from} ${to})`,
  "str.upper": ([s]) => `(${s}).toUpper`,
  "str.lower": ([s]) => `(${s}).toLower`,
};

/**
 * ILE RPG: the built-in functions are `%TRIM`, `%UPPER`, `%LOWER`, `%SCAN` and
 * `%DIV` (checked against the ILE RPG Reference: `%SCAN` returns 0 when the
 * string is absent, `%DIV` returns the integer portion of n/m, `%SUBST` is
 * 1-based, and `%UPPER`/`%LOWER` need 7.2 TR / 7.3 TR10 plus PTFs). A list is deliberately absent: RPG has no dynamic array,
 * and its fixed-size arrays cannot be returned from a subprocedure, so a node
 * whose result *is* a list (Sort, Reverse, Insert) has no honest spelling here.
 * Those nodes stay gated in the registry rather than being faked.
 */
export const RPG_API: Record<string, string> = {
  "math.floorDiv": "%div(a : b)",
  "str.trim": "%trim(s)",
  "str.upper": "%upper(s)",
  "str.lower": "%lower(s)",
  "str.contains": "%scan(needle : s) > 0",
};

export const RPG_EMITTERS: Record<string, BuiltinEmitter> = {
  "math.floorDiv": ([a, b]) => `%div(${a} : ${b})`,
  "str.trim": ([s]) => `%trim(${s})`,
  "str.upper": ([s]) => `%upper(${s})`,
  "str.lower": ([s]) => `%lower(${s})`,
  "str.contains": ([s, needle]) => `(%scan(${needle} : ${s}) > 0)`,
  // Character Code is not offered: %CHAR converts numeric data *to* character
  // data, and no verified ILE RPG built-in returns the ordinal value of a
  // character, so there is nothing to emit here.
};

export function attachScriptTargets(
  specs: { id: string; api: Partial<Record<string, string>>; emit: Partial<Record<string, BuiltinEmitter>> }[],
): void {
  for (const spec of specs) {
    const lua = LUA_EMITTERS[spec.id];
    const perl = PERL_EMITTERS[spec.id];
    const bash = BASH_EMITTERS[spec.id];
    if (bash) {
      spec.emit.bash = bash;
      if (BASH_API[spec.id]) spec.api.bash = BASH_API[spec.id];
    }
    const lisp = LISP_EMITTERS[spec.id];
    if (lisp) {
      spec.emit.lisp = lisp;
      if (LISP_API[spec.id]) spec.api.lisp = LISP_API[spec.id];
    }
    const pascal = PASCAL_EMITTERS[spec.id];
    if (pascal) {
      spec.emit.pascal = pascal;
      if (PASCAL_API[spec.id]) spec.api.pascal = PASCAL_API[spec.id];
    }
    const rpg = RPG_EMITTERS[spec.id];
    if (rpg) {
      spec.emit.rpg = rpg;
      if (RPG_API[spec.id]) spec.api.rpg = RPG_API[spec.id];
    }
    const lean = LEAN_EMITTERS[spec.id];
    if (lean) {
      spec.emit.lean = lean;
      if (LEAN_API[spec.id]) spec.api.lean = LEAN_API[spec.id];
    }
    const zig = ZIG_EMITTERS[spec.id];
    if (zig) {
      spec.emit.zig = zig;
      if (ZIG_API[spec.id]) spec.api.zig = ZIG_API[spec.id];
    }
    const c = C_EMITTERS[spec.id];
    if (c) {
      spec.emit.c = c;
      spec.emit.cilk = c;
      if (C_API[spec.id]) {
        spec.api.c = C_API[spec.id];
        spec.api.cilk = C_API[spec.id];
      }
    }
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
