import type { BlueprintEdge, BlueprintNode, PortType } from "../model/types";
import { CLikeGenerator } from "./clike";

/**
 * JavaScript and TypeScript.
 *
 * TypeScript is a superset of JavaScript, so both targets share one config: the
 * TypeScript entry adds parameter and return types to function signatures and
 * types the generated helpers. Declarations use `let` with an inferred type, so
 * a graph that changes a variable from a number to text stays valid.
 *
 * `studioShow` formats lists and records the way Python prints them, so the same
 * graph produces the same lines on every target. It is only written when a
 * Print node actually needs it.
 */

const STUDIO_SHOW_JS = [
  "function studioShow(value) {",
  "  if (Array.isArray(value)) return `[${value.map(studioShow).join(\", \")}]`;",
  "  if (value && typeof value === \"object\") {",
  "    const fields = Object.keys(value).map((key) => `'${key}': ${studioShow(value[key])}`);",
  "    return `{${fields.join(\", \")}}`;",
  "  }",
  "  if (typeof value === \"string\") return `'${value}'`;",
  "  if (value === null || value === undefined) return \"None\";",
  "  return String(value);",
  "}",
].join("\n");

const STUDIO_SHOW_TS = [
  "function studioShow(value: unknown): string {",
  "  if (Array.isArray(value)) return `[${value.map(studioShow).join(\", \")}]`;",
  "  if (value && typeof value === \"object\") {",
  "    const record = value as Record<string, unknown>;",
  "    const fields = Object.keys(record).map((key) => `'${key}': ${studioShow(record[key])}`);",
  "    return `{${fields.join(\", \")}}`;",
  "  }",
  "  if (typeof value === \"string\") return `'${value}'`;",
  "  if (value === null || value === undefined) return \"None\";",
  "  return String(value);",
  "}",
].join("\n");

/** Python's `%` keeps the sign of the divisor; JavaScript's does not. */
const STUDIO_MOD = [
  "function studioMod(a, b) {",
  "  return ((a % b) + b) % b;",
  "}",
].join("\n");

const STUDIO_MOD_TS = [
  "function studioMod(a: number, b: number): number {",
  "  return ((a % b) + b) % b;",
  "}",
].join("\n");

const tsType = (type: PortType | "void"): string =>
  type === "string"
    ? "string"
    : type === "boolean"
      ? "boolean"
      : type === "list"
        ? "number[]"
        : type === "object"
          ? "Record<string, unknown>"
          : type === "any"
            ? "unknown"
            : "number";

/** The helpers a file needs, decided by what the emitted body actually uses. */
function helpersFor(body: string, typescript: boolean): string[] {
  const helpers: string[] = [];
  if (body.includes("studioShow(")) helpers.push(typescript ? STUDIO_SHOW_TS : STUDIO_SHOW_JS);
  if (body.includes("studioMod(")) helpers.push(typescript ? STUDIO_MOD_TS : STUDIO_MOD);
  return helpers;
}

const jsConfig = (typescript: boolean) => ({
  id: (typescript ? "typescript" : "javascript") as "typescript" | "javascript",
  label: typescript ? "TypeScript" : "JavaScript",
  indentUnit: "  ",
  litString: (raw: string) => JSON.stringify(raw),
  litList: (raw: string) => {
    const items = raw
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
    return `[${items.join(", ")}]`;
  },
  binOp: (op: string, a: string, b: string) =>
    op === "%" ? `studioMod(${a}, ${b})` : `(${a} ${op} ${b})`,
  unaryOp: (op: string, a: string) => `(${op}${a})`,
  lengthExpr: (arg: string) => `${arg}.length`,
  concatExpr: (a: string, b: string) => `(${a} + ${b})`,
  stmtDeclare: (name: string, value: string) => `let ${name} = ${value};`,
  stmtPrint: (value: string, type: PortType) =>
    type === "list" || type === "object"
      ? `console.log(studioShow(${value}));`
      : `console.log(${value});`,
  ifHeader: (cond: string) => `if (${cond}) {`,
  whileHeader: (cond: string) => `while (${cond}) {`,
  forEachHeader: (target: string, iterable: string) => `for (const ${target} of ${iterable}) {`,
  countedHeader: (name: string, from: string, to: string, step: string) =>
    step.trim().startsWith("-")
      ? `for (let ${name} = ${from}; ${name} > ${to}; ${name} += ${step}) {`
      : `for (let ${name} = ${from}; ${name} < ${to}; ${name} += ${step}) {`,
  funcHeader: (name: string, ret: PortType | "void", params: string) =>
    typescript
      ? `function ${name}(${params}): ${ret === "void" ? "void" : tsType(ret)} {`
      : `function ${name}(${params}) {`,
  paramType: (type: PortType) => tsType(type),
  paramDecl: (type: string, name: string) => (typescript ? `${name}: ${type}` : name),
  closeBlock: "}",
  semi: ";",
  nullLiteral: "null",
  objectLiteral: (entries: { key: string; value: string }[]) =>
    `{ ${entries.map((entry) => `${JSON.stringify(entry.key)}: ${entry.value}`).join(", ")} }`,
  stmtRaise: (value: string) => `throw new Error(String(${value}));`,
  setItem: (container: string, index: string, value: string) =>
    `${container}[${index}] = ${value};`,
  tryHeader: "try {",
  catchHeader: (_type: string, name: string) => `} catch (${name || "error"}) {`,
  finallyHeader: "} finally {",
  catchAll: "} catch (error) {",
  // A JavaScript function that falls off its end returns undefined, which is
  // Python's None: adding a typed default would invent a value the graph never
  // produced.
  fallThroughReturn: false,
  defaultReturn: (type: PortType) =>
    type === "string"
      ? 'return "";'
      : type === "boolean"
        ? "return false;"
        : type === "list"
          ? "return [];"
          : type === "object"
            ? "return {};"
            : "return 0;",
  wrap: (
    main: string[],
    funcs: string[],
    info: { directives: string[]; imports: Set<string> },
  ) => {
    const body = [...main, ...funcs].join("\n");
    const helpers = helpersFor(body, typescript);
    // A standard-library node can need a Node module, such as node:fs for a
    // synchronous read of stdin. Only the module it names is imported.
    const modules = [...info.imports].map((name) =>
      name === "node:fs"
        ? 'import { existsSync, readFileSync, writeFileSync } from "node:fs";'
        : `import "${name}";`,
    );
    const lines: string[] = [...info.directives, ...modules];
    if (lines.length) lines.push("");
    if (helpers.length) lines.push(...helpers, "");
    if (funcs.length) lines.push(...funcs, "");
    lines.push(...main);
    while (lines.length && lines[lines.length - 1] === "") lines.pop();
    return `${lines.join("\n")}\n`;
  },
});

export const makeJavaScript = (nodes: BlueprintNode[], edges: BlueprintEdge[]) =>
  new CLikeGenerator(nodes, edges, jsConfig(false));

export const makeTypeScript = (nodes: BlueprintNode[], edges: BlueprintEdge[]) =>
  new CLikeGenerator(nodes, edges, jsConfig(true));
