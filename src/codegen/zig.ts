import type { BlueprintEdge, BlueprintNode } from "../model/types";
import { CLikeGenerator, type Cfg } from "./clike";

/**
 * Zig (0.11+).
 *
 * Whole numbers are `i64`, text is `[]const u8` and a boolean is `bool`. Zig
 * has no `+` for strings, so concatenation goes through `studioConcat`, and `%`
 * goes through `studioMod` (`@mod` already follows the divisor's sign, matching
 * Python). A list is a slice of `i64`: a literal is `&[_]i64{ … }`, For Each is
 * `for (list) |item|`, and the operations that must return a new list copy the
 * slice with the page allocator, the same way `studioConcat` already does.
 * Records and exceptions are still hidden for the target.
 */

const STUDIO_MOD = "fn studioMod(a: i64, b: i64) i64 {\n    return @mod(a, b);\n}";

const STUDIO_CONCAT = [
  "fn studioConcat(a: []const u8, b: []const u8) []const u8 {",
  "    const out = std.heap.page_allocator.alloc(u8, a.len + b.len) catch unreachable;",
  "    @memcpy(out[0..a.len], a);",
  "    @memcpy(out[a.len..], b);",
  "    return out;",
  "}",
].join("\n");

const zigType = (type: string): string =>
  type === "string"
    ? "[]const u8"
    : type === "boolean"
      ? "bool"
      : type === "list"
        ? "[]const i64"
        : "i64";

/** Slice helpers, written only when the program mentions one. */
const STUDIO_SLICE = [
  "fn studioListCopy(values: []const i64) []i64 {",
  "    const out = std.heap.page_allocator.alloc(i64, values.len) catch unreachable;",
  "    @memcpy(out, values);",
  "    return out;",
  "}",
  "",
  "fn studioListSum(values: []const i64) i64 {",
  "    var total: i64 = 0;",
  "    for (values) |value| total += value;",
  "    return total;",
  "}",
  "",
  "fn studioListGet(values: []const i64, index: i64) i64 {",
  "    if (index < 0 or index >= @as(i64, @intCast(values.len))) return 0;",
  "    return values[@intCast(index)];",
  "}",
  "",
  "fn studioListHas(values: []const i64, value: i64) bool {",
  "    for (values) |item| if (item == value) return true;",
  "    return false;",
  "}",
  "",
  "fn studioListSort(values: []const i64) []const i64 {",
  "    const out = studioListCopy(values);",
  "    std.mem.sort(i64, out, {}, std.sort.asc(i64));",
  "    return out;",
  "}",
  "",
  "fn studioListReverse(values: []const i64) []const i64 {",
  "    const out = studioListCopy(values);",
  "    std.mem.reverse(i64, out);",
  "    return out;",
  "}",
].join("\n");

/** Text helpers: `std.mem` has trim and indexOf, not replace or case. */
const STUDIO_TEXT = [
  'fn studioTrim(s: []const u8) []const u8 {',
  '    return std.mem.trim(u8, s, " \\t\\r\\n");',
  "}",
  "",
  "fn studioUpper(s: []const u8) []const u8 {",
  "    const out = std.heap.page_allocator.alloc(u8, s.len) catch unreachable;",
  "    for (s, 0..) |ch, i| out[i] = std.ascii.toUpper(ch);",
  "    return out;",
  "}",
  "",
  "fn studioLower(s: []const u8) []const u8 {",
  "    const out = std.heap.page_allocator.alloc(u8, s.len) catch unreachable;",
  "    for (s, 0..) |ch, i| out[i] = std.ascii.toLower(ch);",
  "    return out;",
  "}",
  "",
  "fn studioReplace(s: []const u8, from: []const u8, to: []const u8) []const u8 {",
  "    if (from.len == 0) return s;",
  "    var out = std.ArrayList(u8).init(std.heap.page_allocator);",
  "    var at: usize = 0;",
  "    while (std.mem.indexOfPos(u8, s, at, from)) |found| {",
  "        out.appendSlice(s[at..found]) catch unreachable;",
  "        out.appendSlice(to) catch unreachable;",
  "        at = found + from.len;",
  "    }",
  "    out.appendSlice(s[at..]) catch unreachable;",
  "    return out.items;",
  "}",
].join("\n");

export const makeZig = (nodes: BlueprintNode[], edges: BlueprintEdge[]) =>
  new CLikeGenerator(nodes, edges, {
    id: "zig",
    label: "Zig",
    indentUnit: "    ",
    litString: (raw) => JSON.stringify(raw),
    litList: (raw) => {
      const items = raw
        .split(",")
        .map((item) => item.trim())
        .filter((item) => item.length > 0);
      if (!items.length) return "&[_]i64{}";
      return `&[_]i64{ ${items.join(", ")} }`;
    },
    binOp: (op, a, b) => {
      if (op === "%") return `studioMod(${a}, ${b})`;
      const words: Record<string, string> = { "==": "==", "!=": "!=", and: "and", or: "or" };
      return `(${a} ${words[op] ?? op} ${b})`;
    },
    unaryOp: (op, a) => (op === "not" ? `(!${a})` : `(-${a})`),
    lengthExpr: (arg) => `(@as(i64, @intCast(${arg}.len)))`,
    concatExpr: (a, b) => `studioConcat(${a}, ${b})`,
    stmtDeclare: (name, value, type) => `var ${name}: ${zigType(type)} = ${value};`,
    stmtPrint: (value, type) =>
      type === "list"
        ? `std.debug.print("{any}\\n", .{${value}});`
        : type === "string"
        ? `std.debug.print("{s}\\n", .{${value}});`
        : type === "boolean"
          ? `std.debug.print("{}\\n", .{${value}});`
          : `std.debug.print("{d}\\n", .{${value}});`,
    ifHeader: (cond) => `if (${cond}) {`,
    whileHeader: (cond) => `while (${cond}) {`,
    forEachHeader: (target, iterable) =>
      // Zig's for-capture binds the item, so no declaration is written.
      target && iterable ? `for (${iterable}) |${target}| {` : null,
    countedHeader: (name, from, to, step) =>
      `var ${name}: i64 = ${from};\nwhile (${name} < ${to}) : (${name} += ${step}) {`,
    funcHeader: (name, ret, params) =>
      `fn ${name}(${params}) ${ret === "void" ? "void" : zigType(ret)} {`,
    paramType: (type) => zigType(type),
    paramDecl: (type, name) => `${name}: ${type}`,
    closeBlock: "}",
    semi: ";",
    nullLiteral: "null",
    objectLiteral: () => "null",
    stmtRaise: (value) => `@panic(${value});`,
    tryHeader: null,
    finallyHeader: "",
    defaultReturn: (type) =>
      type === "string" ? 'return "";' : type === "boolean" ? "return false;" : "return 0;",
    wrap: (main, funcs) => {
      const body = [...main, ...funcs].join("\n");
      const helpers: string[] = [];
      if (body.includes("studioMod(")) helpers.push(STUDIO_MOD);
      if (body.includes("studioConcat(")) helpers.push(STUDIO_CONCAT);
      if (body.includes("studioList")) helpers.push(STUDIO_SLICE);
      if (body.includes("studioTrim(") || body.includes("studioReplace(") ||
          body.includes("studioUpper(") || body.includes("studioLower(")) {
        helpers.push(STUDIO_TEXT);
      }
      const lines = ["const std = @import(\"std\");", ""];
      if (helpers.length) lines.push(...helpers, "");
      if (funcs.length) lines.push(...funcs, "");
      lines.push("pub fn main() void {", ...main.map((line) => (line ? `    ${line}` : line)), "}");
      return `${lines.join("\n")}\n`;
    },
  } satisfies Cfg);
