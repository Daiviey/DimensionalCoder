import type { BlueprintEdge, BlueprintNode } from "../model/types";
import { CLikeGenerator, type Cfg } from "./clike";

/**
 * Swift 5.
 *
 * Swift is C-like with type inference: `var name = value` binds once the type is
 * known, functions are `func`, arrays are `[…]`, dictionaries are
 * `["key": value]`, and errors use `do`/`catch` with a thrown `Error`.
 *
 * `%` goes through `studioMod` because Swift's remainder keeps the sign of the
 * dividend. `studioShow` formats lists and dictionaries the way Python prints
 * them. Both helpers are only written when the body uses them.
 */

const STUDIO_SHOW = [
  "func studioShow(_ value: Any) -> String {",
  "    if let list = value as? [Any] {",
  "        return \"[\" + list.map(studioShow).joined(separator: \", \") + \"]\"",
  "    }",
  "    if let map = value as? [String: Any] {",
  "        let fields = map.keys.sorted().map { \"'\\($0)': \\(studioShow(map[$0]!))\" }",
  "        return \"{\" + fields.joined(separator: \", \") + \"}\"",
  "    }",
  "    if let text = value as? String { return \"'\\(text)'\" }",
  "    if value is NSNull { return \"None\" }",
  "    return String(describing: value)",
  "}",
].join("\n");

const STUDIO_MOD = [
  "func studioMod(_ a: Int, _ b: Int) -> Int {",
  "    return ((a % b) + b) % b",
  "}",
].join("\n");

const STUDIO_INDEX = [
  "func studioIndex(_ text: String, _ needle: String) -> Int {",
  "    guard let range = text.range(of: needle) else { return -1 }",
  "    return text.distance(from: text.startIndex, to: range.lowerBound)",
  "}",
].join("\n");

const STUDIO_DIV = [
  "func studioDiv(_ a: Int, _ b: Int) throws -> Int {",
  '    if b == 0 { throw StudioError(message: "division by zero") }',
  "    return a / b",
  "}",
].join("\n");

const STUDIO_ERROR = [
  "struct StudioError: Error {",
  "    let message: String",
  "}",
].join("\n");

const swiftType = (type: string): string =>
  type === "string"
    ? "String"
    : type === "boolean"
      ? "Bool"
      : type === "list"
        ? "[Any]"
        : type === "object"
          ? "[String: Any]"
          : "Int";

export const makeSwift = (nodes: BlueprintNode[], edges: BlueprintEdge[]) => {
  // Swift can only raise from a `throws` function, so a division inside a Try
  // body becomes `try studioDiv(…)` and reaches the Catch pin the way Python's
  // ZeroDivisionError does. A division outside a Try keeps Swift's own `/`,
  // which traps on zero like any Swift program.
  const state = { tryDepth: 0 };

  const cfg: Cfg = {
    id: "swift",
    label: "Swift",
    indentUnit: "    ",
    litString: (raw) => JSON.stringify(raw),
    litList: (raw) => {
      const items = raw
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean);
      return `[${items.join(", ")}]`;
    },
    binOp: (op, a, b) => {
      const words: Record<string, string> = { "==": "==", "!=": "!=", and: "&&", or: "||" };
      if (op === "%") return `studioMod(${a}, ${b})`;
      if (op === "/" && state.tryDepth > 0) return `try studioDiv(${a}, ${b})`;
      return `(${a} ${words[op] ?? op} ${b})`;
    },
    unaryOp: (op, a) => (op === "not" ? `(!${a})` : `(-${a})`),
    lengthExpr: (arg) => `${arg}.count`,
    concatExpr: (a, b) => `(${a} + ${b})`,
    stmtDeclare: (name, v) => `var ${name} = ${v};`,
    stmtPrint: (v, t) =>
      t === "list" || t === "object" ? `print(studioShow(${v}));` : `print(${v});`,
    ifHeader: (c) => `if ${c} {`,
    whileHeader: (c) => `while ${c} {`,
    forEachHeader: (target, iterable) => `for ${target} in ${iterable} {`,
    countedHeader: (name, from, to, step) =>
      `for ${name} in stride(from: ${from}, to: ${to}, by: ${step}) {`,
    funcHeader: (name, ret, params) =>
      ret === "void" ? `func ${name}(${params}) {` : `func ${name}(${params}) -> ${swiftType(ret)} {`,
    paramType: (t) => swiftType(t),
    paramDecl: (type, name) => `${name}: ${type}`,
    closeBlock: "}",
    semi: ";",
    emptyBlock: "// nothing",
    nullLiteral: "nil",
    objectLiteral: (entries) =>
      `[${entries.map((entry) => `${JSON.stringify(entry.key)}: ${entry.value}`).join(", ")}]`,
    stmtRaise: (value) => `throw StudioError(message: String(describing: ${value}));`,
    setItem: (container, index, value) => `${container}[${index}] = ${value};`,
    tryHeader: "do {",
    catchHeader: (_type, _name) => "} catch {",
    // Swift has no `finally`; cleanup is written with `defer`, which the
    // generator does not synthesise, so the Try's Finally pin is reported.
    finallyHeader: "",
    catchAll: "} catch {",
    defaultReturn: (t) =>
      t === "string"
        ? 'return "";'
        : t === "boolean"
          ? "return false;"
          : t === "list"
            ? "return [];"
            : t === "object"
              ? "return [:];"
              : "return 0;",
    wrap: (main, funcs, info) => {
      const body = [...main, ...funcs].join("\n");
      const lines: string[] = [];
      if (!info.directives.some((line) => line.includes("Foundation"))) lines.push("import Foundation");
      lines.push(...info.directives);
      if (lines.length) lines.push("");
      if (body.includes("studioShow(")) lines.push(STUDIO_SHOW);
      if (body.includes("studioMod(")) lines.push(STUDIO_MOD);
      if (body.includes("studioIndex(")) lines.push(STUDIO_INDEX);
      if (body.includes("studioDiv(") || body.includes("StudioError(")) lines.push(STUDIO_ERROR);
      if (body.includes("studioDiv(")) lines.push(STUDIO_DIV);
      if (
        body.includes("studioShow(") ||
        body.includes("studioMod(") ||
        body.includes("studioIndex(") ||
        body.includes("StudioError(")
      )
        lines.push("");
      if (funcs.length) lines.push(...funcs, "");
      lines.push(...main);
      while (lines.length && lines[lines.length - 1] === "") lines.pop();
      return `${lines.join("\n")}\n`;
    },
  };

  return new (class extends CLikeGenerator {
    protected emitTry(
      nodeId: string,
      depth: number,
      lines: string[],
      visited: Set<string>,
    ): string | undefined {
      state.tryDepth += 1;
      try {
        return super.emitTry(nodeId, depth, lines, visited);
      } finally {
        state.tryDepth -= 1;
      }
    }
  })(nodes, edges, cfg);
};
