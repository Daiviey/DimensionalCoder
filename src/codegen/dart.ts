import type { BlueprintEdge, BlueprintNode } from "../model/types";
import { CLikeGenerator } from "./clike";

/**
 * Dart 3.
 *
 * Dart is C-like but dynamic enough for the graph: declarations are `dynamic`,
 * so a name may hold a number and later text exactly as it can in the source
 * graph, while functions stay untyped for the same reason. Lists are `List`,
 * records are `Map<String, dynamic>`, and `print` writes a line.
 *
 * `studioShow` formats lists and maps the way Python prints them, and
 * `studioMod` keeps Python's sign rule for `%` (Dart's `%` follows the
 * dividend). Both are written only when the body uses them.
 */

const STUDIO_SHOW = [
  "String studioShow(Object? value) {",
  "  if (value is List) return '[${value.map(studioShow).join(', ')}]';",
  "  if (value is Map) {",
  "    final fields = value.entries.map((entry) => \"'${entry.key}': ${studioShow(entry.value)}\");",
  "    return '{${fields.join(', ')}}';",
  "  }",
  "  if (value is String) return \"'$value'\";",
  "  if (value == null) return 'None';",
  "  return value.toString();",
  "}",
].join("\n");

const STUDIO_MOD = ["num studioMod(num a, num b) {", "  return ((a % b) + b) % b;", "}"].join("\n");

export const makeDart = (nodes: BlueprintNode[], edges: BlueprintEdge[]) =>
  new CLikeGenerator(nodes, edges, {
    id: "dart",
    label: "Dart",
    indentUnit: "  ",
    litString: (raw) => JSON.stringify(raw),
    litList: (raw) => {
      const items = raw
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean);
      return `[${items.join(", ")}]`;
    },
    binOp: (op, a, b) => (op === "%" ? `studioMod(${a}, ${b})` : `(${a} ${op} ${b})`),
    unaryOp: (op, a) => (op === "not" ? `(!${a})` : `(-${a})`),
    lengthExpr: (arg) => `${arg}.length`,
    concatExpr: (a, b) => `(${a} + ${b})`,
    stmtDeclare: (name, v) => `dynamic ${name} = ${v};`,
    stmtPrint: (v, t) =>
      t === "list" || t === "object" ? `print(studioShow(${v}));` : `print(${v});`,
    ifHeader: (c) => `if (${c}) {`,
    whileHeader: (c) => `while (${c}) {`,
    forEachHeader: (target, iterable) => `for (final ${target} in ${iterable}) {`,
    countedHeader: (name, from, to, step) =>
      step.trim().startsWith("-")
        ? `for (var ${name} = ${from}; ${name} > ${to}; ${name} += ${step}) {`
        : `for (var ${name} = ${from}; ${name} < ${to}; ${name} += ${step}) {`,
    funcHeader: (name, ret, params) =>
      ret === "void" ? `void ${name}(${params}) {` : `dynamic ${name}(${params}) {`,
    paramType: () => "dynamic",
    paramDecl: (type, name) => `${type} ${name}`,
    closeBlock: "}",
    semi: ";",
    emptyBlock: "// nothing",
    nullLiteral: "null",
    objectLiteral: (entries) =>
      `{ ${entries.map((entry) => `${JSON.stringify(entry.key)}: ${entry.value}`).join(", ")} }`,
    stmtRaise: (value) => `throw Exception(${value});`,
    setItem: (container, index, value) => `${container}[${index}] = ${value};`,
    tryHeader: "try {",
    catchHeader: (_type, name) => `} catch (${name || "error"}) {`,
    finallyHeader: "} finally {",
    catchAll: "} catch (error) {",
    fallThroughReturn: false,
    defaultReturn: (type) =>
      type === "string"
        ? 'return "";'
        : type === "boolean"
          ? "return false;"
          : type === "list"
            ? "return [];"
            : type === "object"
              ? "return {};"
              : "return 0;",
    wrap: (main, funcs, info) => {
      const body = [...main, ...funcs].join("\n");
      const lines = [...info.directives];
      // `math.min`/`sqrt`/`pow` ask for this module through `ctx.use`.
      if (info.imports.has("dart:math")) lines.push("import 'dart:math' as math;");
      // `Platform.environment`, `File` and `stdin` ask for this through ctx.use.
      if (info.imports.has("dart:io")) lines.push("import 'dart:io';");
      // JSON nodes ask for this module through ctx.use.
      if (info.imports.has("dart:convert")) lines.push("import 'dart:convert';");
      if (lines.length) lines.push("");
      if (body.includes("studioShow(")) lines.push(STUDIO_SHOW);
      if (body.includes("studioMod(")) lines.push(STUDIO_MOD);
      if (body.includes("studioShow(") || body.includes("studioMod(")) lines.push("");
      if (funcs.length) lines.push(...funcs, "");
      // Dart runs from `main`: the Start flow becomes its body, indented one
      // level, and routines stay above it as top-level functions.
      lines.push("void main() {", ...main.map((line) => (line ? `  ${line}` : line)), "}");
      while (lines.length && lines[lines.length - 1] === "") lines.pop();
      return `${lines.join("\n")}\n`;
    },
  });
