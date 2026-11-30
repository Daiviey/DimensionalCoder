import type { BuiltinEmitter, EmitCtx } from "./builtins";
import { JULIA_API, JULIA_EMITTERS } from "./juliaBuiltins";

/**
 * The standard library as Ruby, Dart, PowerShell and Bash spell it.
 *
 * Each table is deliberately partial where the target genuinely lacks an
 * operation: Bash has no list or record operations, so those nodes stay out of
 * its palette instead of being emitted as something that would not run.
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

export const RUBY_API: Record<string, string> = {
  "math.abs": "x.abs",
  "math.min": "[a, b].min",
  "math.max": "[a, b].max",
  "math.pow": "base ** exp",
  "math.sqrt": "Math.sqrt(x)",
  "math.floor": "x.floor",
  "math.ceil": "x.ceil",
  "math.round": "x.round",
  "math.clamp": "[[x, low].max, high].min",
  "math.floorDiv": "a.div(b)",
  "math.randomInt": "rand(low..high)",
  "math.log": "Math.log(x).to_i",
  "math.exp": "Math.exp(x).to_i",
  "math.sign": "x <=> 0",
  "math.bitOr": "a | b",
  "math.bitAnd": "a & b",
  "math.bitXor": "a ^ b",
  "math.shiftLeft": "a << b",
  "math.shiftRight": "a >> b",
  "str.upper": "s.upcase",
  "str.lower": "s.downcase",
  "str.trim": "s.strip",
  "str.replace": "s.gsub(from, to)",
  "str.contains": "s.include?(needle)",
  "str.startsWith": "s.start_with?(prefix)",
  "str.endsWith": "s.end_with?(suffix)",
  "str.indexOf": "s.index(needle) || -1",
  "str.charAt": "s[i]",
  "str.substring": "s[start, len]",
  "str.toText": "v.to_s",
  "str.toNumber": "s.to_i",
  "list.append": "list + [value]",
  "list.sort": "list.sort",
  "list.reverse": "list.reverse",
  "list.get": "list[i]",
  "list.contains": "list.include?(value)",
  "list.sum": "list.sum",
  "list.min": "list.min",
  "list.max": "list.max",
  "list.indexOf": "list.index(value) || -1",
  "value.property": "object[\"field\"]",
  "method.call": "object.method(args)",
  "logic.ternary": "condition ? a : b",
  "list.slice": "list[start...stop]",
  "list.sliceFrom": "list[start..]",
  "list.sliceTo": "list[0...stop]",
  "list.concat": "a + b",
  "str.split": "s.split(sep)",
  "str.join": "list.join(sep)",
  "str.repeat": "s * n",
  "str.charCode": "s.bytes[i] || 0",
  "list.insert": "list.dup.insert(i, value)",
  "list.remove": "list.dup.tap { |copy| copy.delete_at(i) }",
  "list.sortDescending": "list.sort.reverse",
  "time.now": "(Time.now.to_f * 1000).to_i",
  "env.get": "ENV[name]",
  "file.read": "File.read(path)",
  "file.write": "File.write(path, text)",
  "json.stringify": "JSON.generate(v) · require \"json\"",
  "json.parse": "JSON.parse(s) · require \"json\"",
  "io.readline": "(gets || \"\").chomp",
  "io.readNumber": "gets.to_i",
};

export const DART_API: Record<string, string> = {
  "math.abs": "x.abs()",
  "math.min": "math.min(a, b)",
  "math.max": "math.max(a, b)",
  "math.pow": "math.pow(base, exp)",
  "math.sqrt": "math.sqrt(x)",
  "math.floor": "x.floor()",
  "math.ceil": "x.ceil()",
  "math.round": "x.round()",
  "math.clamp": "x.clamp(low, high)",
  "math.floorDiv": "(a / b).floor()",
  "math.randomInt": "low + math.Random().nextInt(high - low + 1) · dart:math",
  "math.log": "math.log(x).toInt() · dart:math",
  "math.exp": "math.exp(x).toInt() · dart:math",
  "math.sign": "x.sign",
  "math.bitOr": "a | b",
  "math.bitAnd": "a & b",
  "math.bitXor": "a ^ b",
  "math.shiftLeft": "a << b",
  "math.shiftRight": "a >> b",
  "str.upper": "s.toUpperCase()",
  "str.lower": "s.toLowerCase()",
  "str.trim": "s.trim()",
  "str.replace": "s.replaceAll(from, to)",
  "str.contains": "s.contains(needle)",
  "str.startsWith": "s.startsWith(prefix)",
  "str.endsWith": "s.endsWith(suffix)",
  "str.indexOf": "s.indexOf(needle)",
  "str.charAt": "s[i]",
  "str.substring": "s.substring(start, start + len)",
  "str.toText": "v.toString()",
  "str.toNumber": "int.parse(s)",
  "list.append": "[...list, value]",
  "list.sort": "([...list]..sort())",
  "list.reverse": "list.reversed.toList()",
  "list.get": "list[i]",
  "list.contains": "list.contains(value)",
  "list.sum": "list.fold(0, (a, b) => a + b)",
  "list.min": "list.reduce((a, b) => a < b ? a : b)",
  "list.max": "list.reduce((a, b) => a > b ? a : b)",
  "list.indexOf": "list.indexOf(value)",
  "value.property": "object[\"field\"]",
  "method.call": "object.method(args)",
  "logic.ternary": "condition ? a : b",
  "list.slice": "list.sublist(start, stop)",
  "list.sliceFrom": "list.sublist(start)",
  "list.sliceTo": "list.sublist(0, stop)",
  "list.concat": "[...a, ...b]",
  "str.split": "s.split(sep)",
  "str.join": "list.join(sep)",
  "str.repeat": "s * n",
  "str.charCode": "s.codeUnitAt(i)",
  "time.now": "DateTime.now().millisecondsSinceEpoch",
  "env.get": "Platform.environment[name] · dart:io",
  "file.read": "File(path).readAsStringSync() · dart:io",
  "file.write": "File(path).writeAsStringSync(text) · dart:io",
  "json.stringify": "jsonEncode(v) · dart:convert",
  "json.parse": "jsonDecode(s) · dart:convert",
  "io.readline": "stdin.readLineSync() ?? \"\" · dart:io",
  "io.readNumber": "int.tryParse(stdin.readLineSync() ?? \"\") ?? 0",
};

export const POWERSHELL_API: Record<string, string> = {
  "math.abs": "[Math]::Abs(x)",
  "math.min": "[Math]::Min(a, b)",
  "math.max": "[Math]::Max(a, b)",
  "math.pow": "[Math]::Pow(base, exp)",
  "math.sqrt": "[Math]::Sqrt(x)",
  "math.floor": "[Math]::Floor(x)",
  "math.ceil": "[Math]::Ceiling(x)",
  "math.round": "[Math]::Round(x)",
  "math.clamp": "[Math]::Max(low, [Math]::Min(x, high))",
  "math.floorDiv": "[Math]::Floor(a / b)",
  "math.randomInt": "Get-Random -Minimum low -Maximum (high + 1)",
  "math.log": "[long] [Math]::Log(x)",
  "math.exp": "[long] [Math]::Exp(x)",
  "math.sign": "[Math]::Sign(x)",
  "math.bitOr": "a -bor b",
  "math.bitAnd": "a -band b",
  "math.bitXor": "a -bxor b",
  "math.shiftLeft": "a -shl b",
  "math.shiftRight": "a -shr b",
  "str.upper": "s.ToUpper()",
  "str.lower": "s.ToLower()",
  "str.trim": "s.Trim()",
  "str.replace": "s.Replace(from, to)",
  "str.contains": "s.Contains(needle)",
  "str.startsWith": "s.StartsWith(prefix)",
  "str.endsWith": "s.EndsWith(suffix)",
  "str.indexOf": "s.IndexOf(needle)",
  "str.charAt": "s[i]",
  "str.substring": "s.Substring(start, len)",
  "str.toText": "[string] v",
  "str.toNumber": "[int] s",
  "list.append": "@(list + @(value))",
  "list.sort": "@(list | Sort-Object)",
  "list.reverse": "@(list | Select-Object -Last ([int]::MaxValue))",
  "list.get": "list[i]",
  "list.contains": "list -contains value",
  "list.sum": "(list | Measure-Object -Sum).Sum",
  "list.min": "(list | Measure-Object -Minimum).Minimum",
  "list.max": "(list | Measure-Object -Maximum).Maximum",
  "list.indexOf": "[array]::IndexOf(list, value)",
  "value.property": "object[\"field\"]",
  "method.call": "object.Method(args)",
  "logic.ternary": "condition ? a : b",
  "list.slice": "@(list[start..(stop - 1)])",
  "list.sliceFrom": "@(list[start..(list.Count - 1)])",
  "list.sliceTo": "@(list[0..(stop - 1)])",
  "list.concat": "@(a + b)",
  "str.split": "s -split [regex]::Escape(sep)",
  "str.join": "list -join sep",
  "str.repeat": "s * n",
  "str.charCode": "[int][char](s[i])",
  "time.now": "[DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()",
  "env.get": "[Environment]::GetEnvironmentVariable(name)",
  "file.read": "Get-Content -Raw -LiteralPath path",
  "file.write": "Set-Content -LiteralPath path -NoNewline",
  "json.stringify": "ConvertTo-Json -Compress",
  "json.parse": "ConvertFrom-Json s",
  "io.readline": "Read-Host",
  "io.readNumber": "[long] (Read-Host)",
};

export const BASH_API: Record<string, string> = {
  "math.abs": "$(( x < 0 ? -x : x ))",
  "math.min": "$(( a < b ? a : b ))",
  "math.max": "$(( a > b ? a : b ))",
  "math.pow": "$(( base ** exp ))",
  "math.floor": "integer arithmetic has no fractions",
  "math.ceil": "integer arithmetic has no fractions",
  "math.round": "integer arithmetic has no fractions",
  "math.clamp": "$(( x < low ? low : (x > high ? high : x) ))",
  "math.floorDiv": "$(( a / b ))",
  "math.randomInt": "$(( low + RANDOM % (high - low + 1) ))",
  "math.sign": "$(( x > 0 ? 1 : (x < 0 ? -1 : 0) ))",
  "math.bitOr": "$(( a | b ))",
  "math.bitAnd": "$(( a & b ))",
  "math.bitXor": "$(( a ^ b ))",
  "math.shiftLeft": "$(( a << b ))",
  "math.shiftRight": "$(( a >> b ))",
  "str.upper": "${s^^}",
  "str.lower": "${s,,}",
  "str.trim": "$(studio_trim s)",
  "str.replace": "$(studio_replace s from to)",
  "str.contains": "studio_contains s needle",
  "str.startsWith": "studio_starts s prefix",
  "str.endsWith": "studio_ends s suffix",
  "str.indexOf": "$(studio_index s needle)",
  "str.charAt": "$(studio_char s i)",
  "str.substring": "$(studio_sub s start len)",
  "str.toText": "${v}",
  "str.toNumber": "$(( s ))",
  "env.get": "$(printenv NAME)",
  "file.read": "$(cat -- path)",
};

export const RUBY_EMITTERS: Record<string, BuiltinEmitter> = {
  "math.abs": ([x], ctx) => `${ctx.receiver(x)}.abs`,
  "math.min": ([a, b]) => `[${a}, ${b}].min`,
  "math.max": ([a, b]) => `[${a}, ${b}].max`,
  "math.pow": ([b, e]) => `(${b} ** ${e})`,
  "math.sqrt": ([x]) => `Math.sqrt(${x})`,
  "math.floor": ([x], ctx) => `${ctx.receiver(x)}.floor`,
  "math.ceil": ([x], ctx) => `${ctx.receiver(x)}.ceil`,
  "math.round": ([x], ctx) => `${ctx.receiver(x)}.round`,
  "math.clamp": ([x, lo, hi]) => `[[${x}, ${lo}].max, ${hi}].min`,
  "math.floorDiv": ([a, b]) => `(${a}).div(${b})`,
  "math.log": ([x]) => `Math.log(${x}).to_i`,
  "math.exp": ([x]) => `Math.exp(${x}).to_i`,
  "math.sign": ([x]) => `((${x}) <=> 0)`,
  "math.randomInt": ([lo, hi]) => `rand(${lo}..${hi})`,
  "math.bitOr": ([a, b]) => `(${a} | ${b})`,
  "math.bitAnd": ([a, b]) => `(${a} & ${b})`,
  "math.bitXor": ([a, b]) => `(${a} ^ ${b})`,
  "math.shiftLeft": ([a, b]) => `(${a} << ${b})`,
  "math.shiftRight": ([a, b]) => `(${a} >> ${b})`,
  "str.upper": ([s], ctx) => `${ctx.receiver(s)}.upcase`,
  "str.lower": ([s], ctx) => `${ctx.receiver(s)}.downcase`,
  "str.trim": ([s], ctx) => `${ctx.receiver(s)}.strip`,
  "str.replace": ([s, from, to], ctx) => `${ctx.receiver(s)}.gsub(${from}, ${to})`,
  "str.contains": ([s, n], ctx) => `${ctx.receiver(s)}.include?(${n})`,
  "str.startsWith": ([s, p], ctx) => `${ctx.receiver(s)}.start_with?(${p})`,
  "str.endsWith": ([s, p], ctx) => `${ctx.receiver(s)}.end_with?(${p})`,
  "str.indexOf": ([s, n], ctx) => `((${ctx.receiver(s)}.index(${n})) || -1)`,
  "str.charAt": ([s, i], ctx) => `${ctx.receiver(s)}[${i}]`,
  "str.substring": ([s, start, len], ctx) =>
    `${ctx.receiver(s)}[${start}, ${len}]`,
  "str.toText": ([v]) => `(${v}).to_s`,
  "str.toNumber": ([s], ctx) => `${ctx.receiver(s)}.to_i`,
  "list.append": ([l, v], ctx) => `${ctx.receiver(l)} + [${v}]`,
  "list.sort": ([l], ctx) => `${ctx.receiver(l)}.sort`,
  "list.reverse": ([l], ctx) => `${ctx.receiver(l)}.reverse`,
  "list.get": ([l, i], ctx) => `${ctx.receiver(l)}[${i}]`,
  "list.contains": ([l, v], ctx) => `${ctx.receiver(l)}.include?(${v})`,
  "list.sum": ([l], ctx) => `${ctx.receiver(l)}.sum`,
  "list.min": ([l], ctx) => `${ctx.receiver(l)}.min`,
  "list.max": ([l], ctx) => `${ctx.receiver(l)}.max`,
  "list.indexOf": ([l, v], ctx) => `((${ctx.receiver(l)}.index(${v})) || -1)`,
  "value.property": ([object], ctx) => `${ctx.receiver(object)}["${memberName(ctx)}"]`,
  "method.call": (args, ctx) => {
    const [object, ...rest] = args;
    const values = argumentText(rest, ctx, String(ctx.data.args ?? ""));
    return `${ctx.receiver(object)}.${memberName(ctx)}(${values.join(", ")})`;
  },
  "logic.ternary": ([c, a, b]) => `((${c}) ? (${a}) : (${b}))`,
  "list.slice": ([l, from, to], ctx) => `${ctx.receiver(l)}[${from}...${to}]`,
  "list.sliceFrom": ([l, from], ctx) => `${ctx.receiver(l)}[${from}..]`,
  "list.sliceTo": ([l, to], ctx) => `${ctx.receiver(l)}[0...${to}]`,
  "list.concat": ([a, b], ctx) => `${ctx.receiver(a)} + ${b}`,
  "str.split": ([s, sep], ctx) => `${ctx.receiver(s)}.split(${sep})`,
  "str.join": ([l, sep], ctx) => `${ctx.receiver(l)}.join(${sep})`,
  "str.repeat": ([s, n]) => `((${s}) * (${n}))`,
  "str.charCode": ([s, i], ctx) => `(${ctx.receiver(s)}.bytes[${i}] || 0)`,
  "list.insert": ([l, i, v], ctx) => `${ctx.receiver(l)}.dup.insert(${i}, ${v})`,
  "list.remove": ([l, i], ctx) => `${ctx.receiver(l)}.dup.tap { |copy| copy.delete_at(${i}) }`,
  "list.sortDescending": ([l], ctx) => `${ctx.receiver(l)}.sort.reverse`,
  "time.now": () => `(Time.now.to_f * 1000).to_i`,
  "env.get": ([name]) => `(ENV[${name}] || "")`,
  "file.read": ([path]) => `(File.exist?(${path}) ? File.read(${path}) : "")`,
  "file.write": ([path, value]) => `(begin File.write(${path}, ${value}); true rescue false end)`,
  "json.stringify": ([value], ctx) => {
    ctx.use("json");
    return `JSON.generate(${value})`;
  },
  "json.parse": ([text], ctx) => {
    ctx.use("json");
    return `JSON.parse(${text})`;
  },
  "io.readline": () => `((gets || "")).chomp`,
  "io.readNumber": () => `gets.to_i`,
};

export const DART_EMITTERS: Record<string, BuiltinEmitter> = {
  "math.abs": ([x], ctx) => `${ctx.receiver(x)}.abs()`,
  "math.min": ([a, b], ctx) => {
    ctx.use("dart:math");
    return `math.min(${a}, ${b})`;
  },
  "math.max": ([a, b], ctx) => {
    ctx.use("dart:math");
    return `math.max(${a}, ${b})`;
  },
  "math.pow": ([b, e], ctx) => {
    ctx.use("dart:math");
    return `math.pow(${b}, ${e})`;
  },
  "math.sqrt": ([x], ctx) => {
    ctx.use("dart:math");
    return `math.sqrt(${x})`;
  },
  "math.floor": ([x], ctx) => `${ctx.receiver(x)}.floor()`,
  "math.ceil": ([x], ctx) => `${ctx.receiver(x)}.ceil()`,
  "math.round": ([x], ctx) => `${ctx.receiver(x)}.round()`,
  "math.clamp": ([x, lo, hi], ctx) => `${ctx.receiver(x)}.clamp(${lo}, ${hi})`,
  "math.floorDiv": ([a, b]) => `((${a}) / (${b})).floor()`,
  "math.log": ([x], ctx) => {
    ctx.use("dart:math");
    return `math.log(${x}).toInt()`;
  },
  "math.exp": ([x], ctx) => {
    ctx.use("dart:math");
    return `math.exp(${x}).toInt()`;
  },
  "math.sign": ([x]) => `(${x}).sign`,
  "math.randomInt": ([lo, hi], ctx) => {
    ctx.use("dart:math");
    return `((${lo}) + math.Random().nextInt((${hi}) - (${lo}) + 1))`;
  },
  "math.bitOr": ([a, b]) => `(${a} | ${b})`,
  "math.bitAnd": ([a, b]) => `(${a} & ${b})`,
  "math.bitXor": ([a, b]) => `(${a} ^ ${b})`,
  "math.shiftLeft": ([a, b]) => `(${a} << ${b})`,
  "math.shiftRight": ([a, b]) => `(${a} >> ${b})`,
  "str.upper": ([s], ctx) => `${ctx.receiver(s)}.toUpperCase()`,
  "str.lower": ([s], ctx) => `${ctx.receiver(s)}.toLowerCase()`,
  "str.trim": ([s], ctx) => `${ctx.receiver(s)}.trim()`,
  "str.replace": ([s, from, to], ctx) => `${ctx.receiver(s)}.replaceAll(${from}, ${to})`,
  "str.contains": ([s, n], ctx) => `${ctx.receiver(s)}.contains(${n})`,
  "str.startsWith": ([s, p], ctx) => `${ctx.receiver(s)}.startsWith(${p})`,
  "str.endsWith": ([s, p], ctx) => `${ctx.receiver(s)}.endsWith(${p})`,
  "str.indexOf": ([s, n], ctx) => `${ctx.receiver(s)}.indexOf(${n})`,
  "str.charAt": ([s, i], ctx) => `${ctx.receiver(s)}[${i}]`,
  "str.substring": ([s, start, len], ctx) =>
    `${ctx.receiver(s)}.substring(${start}, (${start}) + (${len}))`,
  "str.toText": ([v], ctx) => `${ctx.receiver(v)}.toString()`,
  "str.toNumber": ([s]) => `int.parse(${s})`,
  "list.append": ([l, v]) => `[...${l}, ${v}]`,
  "list.sort": ([l]) => `([...${l}]..sort())`,
  "list.reverse": ([l], ctx) => `${ctx.receiver(l)}.reversed.toList()`,
  "list.get": ([l, i], ctx) => `${ctx.receiver(l)}[${i}]`,
  "list.contains": ([l, v], ctx) => `${ctx.receiver(l)}.contains(${v})`,
  "list.sum": ([l], ctx) => `${ctx.receiver(l)}.fold(0, (a, b) => a + b)`,
  "list.min": ([l], ctx) =>
    `${ctx.receiver(l)}.map((v) => v as num).reduce((a, b) => a < b ? a : b)`,
  "list.max": ([l], ctx) =>
    `${ctx.receiver(l)}.map((v) => v as num).reduce((a, b) => a > b ? a : b)`,
  "list.indexOf": ([l, v], ctx) => `${ctx.receiver(l)}.indexOf(${v})`,
  "value.property": ([object], ctx) => `${ctx.receiver(object)}["${memberName(ctx)}"]`,
  "method.call": (args, ctx) => {
    const [object, ...rest] = args;
    const values = argumentText(rest, ctx, String(ctx.data.args ?? ""));
    return `${ctx.receiver(object)}.${memberName(ctx)}(${values.join(", ")})`;
  },
  "logic.ternary": ([c, a, b]) => `((${c}) ? (${a}) : (${b}))`,
  "list.slice": ([l, from, to], ctx) => `${ctx.receiver(l)}.sublist(${from}, ${to})`,
  "list.sliceFrom": ([l, from], ctx) => `${ctx.receiver(l)}.sublist(${from})`,
  "list.sliceTo": ([l, to], ctx) => `${ctx.receiver(l)}.sublist(0, ${to})`,
  "list.concat": ([a, b], ctx) => `[...${ctx.receiver(a)}, ...${b}]`,
  "str.split": ([s, sep], ctx) => `${ctx.receiver(s)}.split(${sep})`,
  "str.join": ([l, sep], ctx) => `${ctx.receiver(l)}.join(${sep})`,
  "str.repeat": ([s, n]) => `((${s}) * (${n}))`,
  "str.charCode": ([s, i], ctx) => `${ctx.receiver(s)}.codeUnitAt(${i})`,
  "time.now": () => `DateTime.now().millisecondsSinceEpoch`,
  "env.get": ([name], ctx) => {
    ctx.use("dart:io");
    return `(Platform.environment[${name}] ?? "")`;
  },
  "file.read": ([path], ctx) => {
    ctx.use("dart:io");
    return `(File(${path}).existsSync() ? File(${path}).readAsStringSync() : "")`;
  },
  "file.write": ([path, value], ctx) => {
    ctx.use("dart:io");
    return `(() { try { File(${path}).writeAsStringSync(${value}); return true; } catch (_) { return false; } })()`;
  },
  "json.stringify": ([value], ctx) => {
    ctx.use("dart:convert");
    return `jsonEncode(${value})`;
  },
  "json.parse": ([text], ctx) => {
    ctx.use("dart:convert");
    return `jsonDecode(${text})`;
  },
  "io.readline": (_args, ctx) => {
    ctx.use("dart:io");
    return `(stdin.readLineSync() ?? "")`;
  },
  "io.readNumber": (_args, ctx) => {
    ctx.use("dart:io");
    return `(int.tryParse(stdin.readLineSync() ?? "") ?? 0)`;
  },
};

export const POWERSHELL_EMITTERS: Record<string, BuiltinEmitter> = {
  "math.abs": ([x]) => `[Math]::Abs(${x})`,
  "math.min": ([a, b]) => `[Math]::Min(${a}, ${b})`,
  "math.max": ([a, b]) => `[Math]::Max(${a}, ${b})`,
  "math.pow": ([b, e]) => `[Math]::Pow(${b}, ${e})`,
  "math.sqrt": ([x]) => `[Math]::Sqrt(${x})`,
  "math.floor": ([x]) => `[Math]::Floor(${x})`,
  "math.ceil": ([x]) => `[Math]::Ceiling(${x})`,
  "math.round": ([x]) => `[Math]::Round(${x})`,
  "math.clamp": ([x, lo, hi]) => `[Math]::Max(${lo}, [Math]::Min(${x}, ${hi}))`,
  "math.floorDiv": ([a, b]) => `[Math]::Floor((${a}) / (${b}))`,
  "math.log": ([x]) => `[long] [Math]::Log(${x})`,
  "math.exp": ([x]) => `[long] [Math]::Exp(${x})`,
  "math.sign": ([x]) => `[Math]::Sign(${x})`,
  "math.randomInt": ([lo, hi]) => `(Get-Random -Minimum ${lo} -Maximum ((${hi}) + 1))`,
  "math.bitOr": ([a, b]) => `(${a} -bor ${b})`,
  "math.bitAnd": ([a, b]) => `(${a} -band ${b})`,
  "math.bitXor": ([a, b]) => `(${a} -bxor ${b})`,
  "math.shiftLeft": ([a, b]) => `(${a} -shl ${b})`,
  "math.shiftRight": ([a, b]) => `(${a} -shr ${b})`,
  "str.upper": ([s], ctx) => `${ctx.receiver(s)}.ToUpper()`,
  "str.lower": ([s], ctx) => `${ctx.receiver(s)}.ToLower()`,
  "str.trim": ([s], ctx) => `${ctx.receiver(s)}.Trim()`,
  "str.replace": ([s, from, to], ctx) => `${ctx.receiver(s)}.Replace(${from}, ${to})`,
  "str.contains": ([s, n], ctx) => `${ctx.receiver(s)}.Contains(${n})`,
  "str.startsWith": ([s, p], ctx) => `${ctx.receiver(s)}.StartsWith(${p})`,
  "str.endsWith": ([s, p], ctx) => `${ctx.receiver(s)}.EndsWith(${p})`,
  "str.indexOf": ([s, n], ctx) => `${ctx.receiver(s)}.IndexOf(${n})`,
  "str.charAt": ([s, i], ctx) => `${ctx.receiver(s)}[${i}]`,
  "str.substring": ([s, start, len], ctx) => `${ctx.receiver(s)}.Substring(${start}, ${len})`,
  "str.toText": ([v]) => `[string] (${v})`,
  "str.toNumber": ([s]) => `[int] (${s})`,
  "list.append": ([l, v], ctx) => `@(${ctx.receiver(l)} + @(${v}))`,
  "list.sort": ([l], ctx) => `@(${ctx.receiver(l)} | Sort-Object)`,
  "list.reverse": ([l], ctx) => `@(${ctx.receiver(l)} | Select-Object -Last ([int]::MaxValue))`,
  "list.get": ([l, i], ctx) => `${ctx.receiver(l)}[${i}]`,
  "list.contains": ([l, v], ctx) => `(${ctx.receiver(l)} -contains ${v})`,
  "list.sum": ([l], ctx) => `(${ctx.receiver(l)} | Measure-Object -Sum).Sum`,
  "list.min": ([l], ctx) => `(${ctx.receiver(l)} | Measure-Object -Minimum).Minimum`,
  "list.max": ([l], ctx) => `(${ctx.receiver(l)} | Measure-Object -Maximum).Maximum`,
  "list.indexOf": ([l, v], ctx) => `[array]::IndexOf(${ctx.receiver(l)}, ${v})`,
  "value.property": ([object], ctx) => `${ctx.receiver(object)}["${memberName(ctx)}"]`,
  "method.call": (args, ctx) => {
    const [object, ...rest] = args;
    const values = argumentText(rest, ctx, String(ctx.data.args ?? ""));
    return `${ctx.receiver(object)}.${memberName(ctx)}(${values.join(", ")})`;
  },
  "logic.ternary": ([c, a, b]) => `((${c}) ? (${a}) : (${b}))`,
  "list.slice": ([l, from, to], ctx) => `@(${ctx.receiver(l)}[${from}..((${to}) - 1)])`,
  "list.sliceFrom": ([l, from], ctx) =>
    `@(${ctx.receiver(l)}[${from}..(${ctx.receiver(l)}.Count - 1)])`,
  "list.sliceTo": ([l, to], ctx) => `@(${ctx.receiver(l)}[0..((${to}) - 1)])`,
  "list.concat": ([a, b], ctx) => `@(${ctx.receiver(a)} + ${b})`,
  "str.split": ([s, sep], ctx) => `@(${ctx.receiver(s)} -split [regex]::Escape(${sep}))`,
  "str.join": ([l, sep], ctx) => `(${ctx.receiver(l)} -join ${sep})`,
  "str.repeat": ([s, n]) => `((${s}) * (${n}))`,
  "str.charCode": ([s, i], ctx) => `[int][char]((${ctx.receiver(s)})[${i}])`,
  "time.now": () => `[DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()`,
  "env.get": ([name]) => `[string] [Environment]::GetEnvironmentVariable(${name})`,
  "file.read": ([path]) =>
    `(if (Test-Path -LiteralPath ${path}) { Get-Content -Raw -LiteralPath ${path} } else { "" })`,
  "file.write": ([path, value]) =>
    `(try { Set-Content -LiteralPath ${path} -Value ${value} -NoNewline; $true } catch { $false })`,
  "json.stringify": ([value]) => `(ConvertTo-Json -InputObject ${value} -Compress)`,
  "json.parse": ([text]) => `(ConvertFrom-Json ${text})`,
  "list.insert": ([l, i, v], ctx) =>
    `@(@(${ctx.receiver(l)})[0..((${i}) - 1)] + @(${v}) + @(${ctx.receiver(l)})[${i}..(${ctx.receiver(l)}.Count - 1)])`,
  "list.sortDescending": ([l], ctx) => `@(${ctx.receiver(l)} | Sort-Object -Descending)`,
  "io.readline": () => `(Read-Host)`,
  "io.readNumber": () => `[long] (Read-Host)`,
};

export const BASH_EMITTERS: Record<string, BuiltinEmitter> = {
  "math.abs": ([x]) => `$(( (${x}) < 0 ? -(${x}) : (${x}) ))`,
  "math.min": ([a, b]) => `$(( (${a}) < (${b}) ? (${a}) : (${b}) ))`,
  "math.max": ([a, b]) => `$(( (${a}) > (${b}) ? (${a}) : (${b}) ))`,
  "math.pow": ([b, e]) => `$(( (${b}) ** (${e}) ))`,
  "math.floor": ([x]) => `$(( ${x} ))`,
  "math.ceil": ([x]) => `$(( ${x} ))`,
  "math.round": ([x]) => `$(( ${x} ))`,
  "math.clamp": ([x, lo, hi]) =>
    `$(( (${x}) < (${lo}) ? (${lo}) : ((${x}) > (${hi}) ? (${hi}) : (${x})) ))`,
  "math.floorDiv": ([a, b]) => `$(( (${a}) / (${b}) ))`,
  "math.sign": ([x]) => `$(( (${x}) > 0 ? 1 : ((${x}) < 0 ? -1 : 0) ))`,
  "math.randomInt": ([lo, hi]) =>
    `$(( (${lo}) + RANDOM % ((${hi}) - (${lo}) + 1) ))`,
  "math.bitOr": ([a, b]) => `$(( (${a}) | (${b}) ))`,
  "math.bitAnd": ([a, b]) => `$(( (${a}) & (${b}) ))`,
  "math.bitXor": ([a, b]) => `$(( (${a}) ^ (${b}) ))`,
  "math.shiftLeft": ([a, b]) => `$(( (${a}) << (${b}) ))`,
  "math.shiftRight": ([a, b]) => `$(( (${a}) >> (${b}) ))`,
  "str.upper": ([s]) => `$(studio_upper "${s}")`,
  "str.lower": ([s]) => `$(studio_lower "${s}")`,
  "str.trim": ([s]) => `$(studio_trim "${s}")`,
  "str.replace": ([s, from, to]) => `$(studio_replace "${s}" ${from} ${to})`,
  "str.contains": ([s, n]) => `studio_contains "${s}" ${n}`,
  "str.startsWith": ([s, p]) => `studio_starts "${s}" ${p}`,
  "str.endsWith": ([s, p]) => `studio_ends "${s}" ${p}`,
  "str.indexOf": ([s, n]) => `$(studio_index "${s}" ${n})`,
  "str.charAt": ([s, i]) => `$(studio_char "${s}" ${i})`,
  "str.substring": ([s, start, len]) => `$(studio_sub "${s}" ${start} ${len})`,
  "str.toText": ([v]) => `${v}`,
  "str.toNumber": ([s]) => `$(( ${s} ))`,
  "env.get": ([name]) => `$(printenv ${name})`,
  "file.read": ([path]) => `$(cat -- ${path} 2>/dev/null)`,
};

/** Put the four tables onto the shared catalog, TypeScript-style. */
export const SWIFT_API: Record<string, string> = {
  "math.abs": "abs(x)",
  "math.min": "min(a, b)",
  "math.max": "max(a, b)",
  "math.pow": "pow(base, exp)",
  "math.sqrt": "sqrt(x)",
  "math.floor": "x.rounded(.down)",
  "math.ceil": "x.rounded(.up)",
  "math.round": "x.rounded()",
  "math.clamp": "min(max(x, low), high)",
  "math.floorDiv": "((a) / (b)).rounded(.down)",
  "math.randomInt": "Int.random(in: low...high)",
  "math.log": "Int(log(Double(x)))",
  "math.exp": "Int(exp(Double(x)))",
  "math.sign": "x.signum()",
  "math.bitOr": "a | b",
  "math.bitAnd": "a & b",
  "math.bitXor": "a ^ b",
  "math.shiftLeft": "a << b",
  "math.shiftRight": "a >> b",
  "str.upper": "s.uppercased()",
  "str.lower": "s.lowercased()",
  "str.trim": "s.trimmingCharacters(in: .whitespacesAndNewlines)",
  "str.replace": "s.replacingOccurrences(of: from, with: to)",
  "str.contains": "s.contains(needle)",
  "str.startsWith": "s.hasPrefix(prefix)",
  "str.endsWith": "s.hasSuffix(suffix)",
  "str.indexOf": "studioIndex(s, needle)",
  "str.charAt": "String(Array(s)[i])",
  "str.substring": "String(Array(s)[start..<(start + len)])",
  "str.toText": "String(describing: v)",
  "str.toNumber": "Int(s) ?? 0",
  "list.append": "list + [value]",
  "list.sort": "list.sorted()",
  "list.reverse": "list.reversed()",
  "list.get": "list[i]",
  "list.contains": "list.contains(value)",
  "list.sum": "list.reduce(0, +)",
  "list.min": "list.min() ?? 0",
  "list.max": "list.max() ?? 0",
  "list.indexOf": "(list.firstIndex(of: value) ?? -1)",
  "value.property": "object[\"field\"]",
  "method.call": "object.method(args)",
  "logic.ternary": "condition ? a : b",
  "list.slice": "Array(list[start..<stop])",
  "list.sliceFrom": "Array(list[start...])",
  "list.sliceTo": "Array(list[0..<stop])",
  "list.concat": "a + b",
  "str.split": "s.components(separatedBy: sep)",
  "str.join": "list.joined(separator: sep)",
  "str.repeat": "String(repeating: s, count: n)",
  "str.charCode": "Array(s)[i].asciiValue",
  "time.now": "Int64(Date().timeIntervalSince1970 * 1000)",
  "env.get": "ProcessInfo.processInfo.environment[name] · Foundation",
  "file.read": "String(contentsOfFile: path, encoding: .utf8)",
  "file.write": "text.write(toFile: path, atomically: true, encoding: .utf8)",
  "json.stringify": "JSONSerialization.data(withJSONObject:)",
  "json.parse": "JSONSerialization.jsonObject(with:)",
  "io.readline": "readLine() ?? \"\"",
  "io.readNumber": "Int(readLine() ?? \"\") ?? 0",
};

export const SWIFT_EMITTERS: Record<string, BuiltinEmitter> = {
  "math.abs": ([x]) => `abs(${x})`,
  "math.min": ([a, b]) => `min(${a}, ${b})`,
  "math.max": ([a, b]) => `max(${a}, ${b})`,
  "math.pow": ([b, e]) => `pow(Double(${b}), Double(${e}))`,
  "math.sqrt": ([x]) => `sqrt(${x})`,
  "math.floor": ([x], ctx) => `${ctx.receiver(x)}.rounded(.down)`,
  "math.ceil": ([x], ctx) => `${ctx.receiver(x)}.rounded(.up)`,
  "math.round": ([x], ctx) => `${ctx.receiver(x)}.rounded()`,
  "math.clamp": ([x, lo, hi]) => `min(max(${x}, ${lo}), ${hi})`,
  "math.floorDiv": ([a, b]) => `Int((Double(${a}) / Double(${b})).rounded(.down))`,
  "math.log": ([x]) => `Int(log(Double(${x})))`,
  "math.exp": ([x]) => `Int(exp(Double(${x})))`,
  "math.sign": ([x], ctx) => `(${ctx.receiver(x)}).signum()`,
  "math.randomInt": ([lo, hi]) => `Int.random(in: ${lo}...${hi})`,
  "math.bitOr": ([a, b]) => `(${a} | ${b})`,
  "math.bitAnd": ([a, b]) => `(${a} & ${b})`,
  "math.bitXor": ([a, b]) => `(${a} ^ ${b})`,
  "math.shiftLeft": ([a, b]) => `(${a} << ${b})`,
  "math.shiftRight": ([a, b]) => `(${a} >> ${b})`,
  "str.upper": ([s], ctx) => `${ctx.receiver(s)}.uppercased()`,
  "str.lower": ([s], ctx) => `${ctx.receiver(s)}.lowercased()`,
  "str.trim": ([s], ctx) => `${ctx.receiver(s)}.trimmingCharacters(in: .whitespacesAndNewlines)`,
  "str.replace": ([s, from, to], ctx) =>
    `${ctx.receiver(s)}.replacingOccurrences(of: ${from}, with: ${to})`,
  "str.contains": ([s, n], ctx) => `${ctx.receiver(s)}.contains(${n})`,
  "str.startsWith": ([s, p], ctx) => `${ctx.receiver(s)}.hasPrefix(${p})`,
  "str.endsWith": ([s, p], ctx) => `${ctx.receiver(s)}.hasSuffix(${p})`,
  "str.indexOf": ([s, n], ctx) => `studioIndex(${ctx.receiver(s)}, ${n})`,
  "str.charAt": ([s, i], ctx) => `String(Array(${ctx.receiver(s)})[${i}])`,
  "str.substring": ([s, start, len], ctx) =>
    `String(Array(${ctx.receiver(s)})[${start}..<(${start} + ${len})])`,
  "str.toText": ([v]) => `String(describing: ${v})`,
  "str.toNumber": ([s], ctx) => `(Int(${ctx.receiver(s)}) ?? 0)`,
  "list.append": ([l, v], ctx) => `${ctx.receiver(l)} + [${v}]`,
  "list.sort": ([l], ctx) => `${ctx.receiver(l)}.sorted()`,
  "list.reverse": ([l], ctx) => `${ctx.receiver(l)}.reversed()`,
  "list.get": ([l, i], ctx) => `${ctx.receiver(l)}[${i}]`,
  "list.contains": ([l, v], ctx) => `${ctx.receiver(l)}.contains(${v})`,
  "list.sum": ([l], ctx) => `${ctx.receiver(l)}.reduce(0, +)`,
  "list.min": ([l], ctx) => `(${ctx.receiver(l)}.min() ?? 0)`,
  "list.max": ([l], ctx) => `(${ctx.receiver(l)}.max() ?? 0)`,
  "list.indexOf": ([l, v], ctx) => `(${ctx.receiver(l)}.firstIndex(of: ${v}) ?? -1)`,
  "value.property": ([object], ctx) => `${ctx.receiver(object)}["${memberName(ctx)}"]`,
  "list.slice": ([l, start, stop], ctx) => `Array(${ctx.receiver(l)}[${start}..<${stop}])`,
  "list.sliceFrom": ([l, start], ctx) => `Array(${ctx.receiver(l)}[${start}...])`,
  "list.sliceTo": ([l, stop], ctx) => `Array(${ctx.receiver(l)}[0..<${stop}])`,
  "list.concat": ([a, b]) => `(${a} + ${b})`,
  "str.split": ([s, sep], ctx) => `${ctx.receiver(s)}.components(separatedBy: ${sep})`,
  "str.join": ([l, sep], ctx) => `${ctx.receiver(l)}.joined(separator: ${sep})`,
  "str.repeat": ([s, n]) => `String(repeating: ${s}, count: ${n})`,
  "str.charCode": ([s, i], ctx) =>
    `(Array(${s})[${i}].asciiValue.map { Int64($0) } ?? 0)`,
  "time.now": () => `Int64(Date().timeIntervalSince1970 * 1000)`,
  "env.get": ([name]) => `(ProcessInfo.processInfo.environment[${name}] ?? "")`,
  "file.read": ([path]) =>
    `((try? String(contentsOfFile: ${path}, encoding: .utf8)) ?? "")`,
  "file.write": ([path, value]) =>
    `((try? (${value}).write(toFile: ${path}, atomically: true, encoding: .utf8)) != nil)`,
  "json.stringify": ([value]) =>
    `((try? JSONSerialization.data(withJSONObject: ${value}, options: [.fragmentsAllowed])).flatMap { String(data: $0, encoding: .utf8) } ?? "")`,
  "json.parse": ([text]) =>
    `((try? JSONSerialization.jsonObject(with: Data((${text}).utf8), options: [.fragmentsAllowed])) ?? "")`,
  "list.insert": ([l, i, v], ctx) =>
    `{ var __c = ${ctx.receiver(l)}; __c.insert(${v}, at: ${i}); return __c }()`,
  "list.sortDescending": ([l], ctx) => `${ctx.receiver(l)}.sorted(by: >)`,
  "io.readline": () => `(readLine() ?? "")`,
  "io.readNumber": () => `(Int(readLine() ?? "") ?? 0)`,
};

export const PASCAL_API: Record<string, string> = {
  "math.abs": "Abs(x)",
  "math.min": "Min(a, b)",
  "math.max": "Max(a, b)",
  "math.pow": "Power(base, exp)",
  "math.sqrt": "Sqrt(x)",
  "math.floor": "Floor(x)",
  "math.ceil": "Ceil(x)",
  "math.round": "Round(x)",
  "math.clamp": "Min(Max(x, low), high)",
  "math.floorDiv": "Floor(a / b)",
  "math.randomInt": "low + Random(high - low + 1)",
  "math.log": "Trunc(Ln(x))",
  "math.exp": "Trunc(Exp(x))",
  "math.sign": "Sign(x)",
  "math.bitOr": "a or b",
  "math.bitAnd": "a and b",
  "math.bitXor": "a xor b",
  "math.shiftLeft": "a shl b",
  "math.shiftRight": "a shr b",
  "str.upper": "UpperCase(s)",
  "str.lower": "LowerCase(s)",
  "str.trim": "Trim(s)",
  "str.replace": "StringReplace(s, from, to, [rfReplaceAll])",
  "str.contains": "(Pos(needle, s) > 0)",
  "str.startsWith": "(Copy(s, 1, Length(prefix)) = prefix)",
  "str.endsWith": "EndsStr(suffix, s)",
  "str.indexOf": "(Pos(needle, s) - 1)",
  "str.charAt": "s[i + 1]",
  "str.substring": "Copy(s, start + 1, len)",
  "str.toText": "StudioNum(v)",
  "str.toNumber": "StrToFloat(s)",
  "env.get": "GetEnvironmentVariable(name)",
};

export const PASCAL_EMITTERS: Record<string, BuiltinEmitter> = {
  "math.abs": ([x]) => `Abs(${x})`,
  "math.min": ([a, b]) => `Min(${a}, ${b})`,
  "math.max": ([a, b]) => `Max(${a}, ${b})`,
  "math.pow": ([b, e]) => `Power(${b}, ${e})`,
  "math.sqrt": ([x]) => `Sqrt(${x})`,
  "math.floor": ([x]) => `Floor(${x})`,
  "math.ceil": ([x]) => `Ceil(${x})`,
  "math.round": ([x]) => `Round(${x})`,
  "math.clamp": ([x, lo, hi]) => `Min(Max(${x}, ${lo}), ${hi})`,
  "math.floorDiv": ([a, b]) => `Floor(${a} / ${b})`,
  "math.log": ([x]) => `Trunc(Ln(${x}))`,
  "math.exp": ([x]) => `Trunc(Exp(${x}))`,
  "math.sign": ([x]) => `Sign(${x})`,
  "math.randomInt": ([lo, hi]) => `(${lo} + Random((${hi}) - (${lo}) + 1))`,
  "math.bitOr": ([a, b]) => `(${a} or ${b})`,
  "math.bitAnd": ([a, b]) => `(${a} and ${b})`,
  "math.bitXor": ([a, b]) => `(${a} xor ${b})`,
  "math.shiftLeft": ([a, b]) => `(${a} shl ${b})`,
  "math.shiftRight": ([a, b]) => `(${a} shr ${b})`,
  "str.upper": ([s], ctx) => `UpperCase(${ctx.receiver(s)})`,
  "str.lower": ([s], ctx) => `LowerCase(${ctx.receiver(s)})`,
  "str.trim": ([s], ctx) => `Trim(${ctx.receiver(s)})`,
  "str.replace": ([s, from, to], ctx) =>
    `StringReplace(${ctx.receiver(s)}, ${from}, ${to}, [rfReplaceAll])`,
  "str.contains": ([s, n], ctx) => `(Pos(${n}, ${ctx.receiver(s)}) > 0)`,
  "str.startsWith": ([s, p], ctx) => `(Copy(${ctx.receiver(s)}, 1, Length(${p})) = ${p})`,
  "str.endsWith": ([s, p], ctx) => `EndsStr(${p}, ${ctx.receiver(s)})`,
  "str.indexOf": ([s, n], ctx) => `(Pos(${n}, ${ctx.receiver(s)}) - 1)`,
  "str.charAt": ([s, i], ctx) => `${ctx.receiver(s)}[${i} + 1]`,
  "str.substring": ([s, start, len], ctx) => `Copy(${ctx.receiver(s)}, ${start} + 1, ${len})`,
  "str.toText": ([v]) => `StudioNum(${v})`,
  "str.toNumber": ([s], ctx) => `StrToFloat(${ctx.receiver(s)})`,
  "env.get": ([name]) => `GetEnvironmentVariable(${name})`,
};

export function attachScriptingTargets(
  specs: {
    id: string;
    api: Partial<Record<string, string>>;
    emit: Partial<Record<string, BuiltinEmitter>>;
    languages?: import("./types").LanguageId[];
  }[],
): void {
  for (const spec of specs) {
    const ruby = RUBY_EMITTERS[spec.id];
    if (ruby) {
      spec.emit.ruby = ruby;
      spec.api.ruby = RUBY_API[spec.id];
    }
    const dart = DART_EMITTERS[spec.id];
    if (dart) {
      spec.emit.dart = dart;
      spec.api.dart = DART_API[spec.id];
    }
    const powershell = POWERSHELL_EMITTERS[spec.id];
    if (powershell) {
      spec.emit.powershell = powershell;
      spec.api.powershell = POWERSHELL_API[spec.id];
    }
    const bash = BASH_EMITTERS[spec.id];
    if (bash) {
      spec.emit.bash = bash;
      spec.api.bash = BASH_API[spec.id];
    }
    const swift = SWIFT_EMITTERS[spec.id];
    if (swift) {
      spec.emit.swift = swift;
      spec.api.swift = SWIFT_API[spec.id];
    }
    const julia = JULIA_EMITTERS[spec.id];
    if (julia) {
      spec.emit.julia = julia;
      spec.api.julia = JULIA_API[spec.id];
    }
    const pascal = PASCAL_EMITTERS[spec.id];
    if (pascal) {
      spec.emit.pascal = pascal;
      spec.api.pascal = PASCAL_API[spec.id];
    } else if (spec.languages) {
      // Pascal has no list or record value, so an operation the target cannot
      // express is hidden from its palette instead of failing at generation.
      spec.languages = spec.languages.filter((id) => id !== "pascal");
    }
    // C has no library call emitters yet: its Import node works, a call node is
    // hidden rather than generated with a fallback.
    if (spec.languages) {
      spec.languages = spec.languages.filter((id) => id !== "c" && id !== "cilk");
    }
  }
}
