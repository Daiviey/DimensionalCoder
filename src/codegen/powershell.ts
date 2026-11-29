import type { BlueprintEdge, BlueprintNode } from "../model/types";
import { CLikeGenerator } from "./clike";

/**
 * PowerShell 7.
 *
 * PowerShell is a shell with objects: `$name` reads, arrays are `@(…)`,
 * hashtables are `@{ "key" = value }`, and comparisons are operators
 * (`-eq`, `-gt`, …) rather than symbols. Blocks end with `}` like C, so the
 * shared config carries almost everything; the statement hooks supply the `$`
 * sigil and the operator spelling.
 *
 * `StudioShow` formats lists and hashtables the way Python prints them, and
 * `StudioMod` keeps Python's sign rule for `%`. Both are written only when the
 * body uses them.
 */

const STUDIO_SHOW = [
  "function StudioShow($value) {",
  "    if ($value -is [System.Collections.IDictionary]) {",
  '        $fields = foreach ($key in $value.Keys) { "\'$key\': " + (StudioShow $value[$key]) }',
  '        return "{" + ($fields -join ", ") + "}"',
  "    }",
  "    if ($value -is [System.Collections.IEnumerable] -and $value -isnot [string]) {",
  '        return "[" + (($value | ForEach-Object { StudioShow $_ }) -join ", ") + "]"',
  "    }",
  '    if ($value -is [string]) { return "\'$value\'" }',
  '    if ($null -eq $value) { return "None" }',
  "    return [string] $value",
  "}",
].join("\n");

const STUDIO_MOD = [
  "function StudioMod($a, $b) {",
  "    return (($a % $b) + $b) % $b",
  "}",
].join("\n");

/** Text as a PowerShell double-quoted string: `$` and backticks expand. */
const psString = (text: string) =>
  `"${text.replace(/`/g, "``").replace(/"/g, '`"').replace(/\$/g, "`$")}"`;

const psType = () => "";

export const makePowerShell = (nodes: BlueprintNode[], edges: BlueprintEdge[]) =>
  new CLikeGenerator(nodes, edges, {
    id: "powershell",
    label: "PowerShell",
    indentUnit: "    ",
    litString: psString,
    litBool: (raw) => (raw.trim().toLowerCase() === "true" ? "$true" : "$false"),
    litList: (raw) => {
      const items = raw
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean);
      return `@(${items.join(", ")})`;
    },
    binOp: (op, a, b) => {
      if (op === "%") return `(StudioMod ${a} ${b})`;
      const words: Record<string, string> = {
        "==": "-eq",
        "!=": "-ne",
        "<": "-lt",
        "<=": "-le",
        ">": "-gt",
        ">=": "-ge",
        and: "-and",
        or: "-or",
      };
      const spelled = words[op];
      return spelled ? `(${a} ${spelled} ${b})` : `(${a} ${op} ${b})`;
    },
    unaryOp: (op, a) => (op === "not" ? `(-not ${a})` : `(-${a})`),
    lengthExpr: (arg, type) => (type === "string" ? `${arg}.Length` : `${arg}.Count`),
    concatExpr: (a, b) => `(${a} + ${b})`,
    stmtDeclare: (name, v) => `$${name} = ${v}`,
    stmtAssign: (name, v) => `$${name} = ${v}`,
    stmtAugment: (name, op, v) => `$${name} ${op}= ${v}`,
    varRef: (name) => `$${name}`,
    stmtPrint: (v, t) =>
      t === "list" || t === "object" ? `Write-Output (StudioShow ${v})` : `Write-Output ${v}`,
    ifHeader: (c) => `if (${c}) {`,
    whileHeader: (c) => `while (${c}) {`,
    forEachHeader: (target, iterable) => `foreach ($${target} in ${iterable}) {`,
    countedHeader: (name, from, to, step) =>
      step.trim().startsWith("-")
        ? `for ($${name} = ${from}; $${name} -gt ${to}; $${name} += ${step}) {`
        : `for ($${name} = ${from}; $${name} -lt ${to}; $${name} += ${step}) {`,
    funcHeader: (name, _ret, params) =>
      params ? `function ${name} {\n    param(${params})` : `function ${name} {`,
    paramType: psType,
    paramDecl: (_type, name) => `$${name}`,
    closeBlock: "}",
    semi: "",
    emptyBlock: "# nothing",
    nullLiteral: "$null",
    objectLiteral: (entries) =>
      `@{ ${entries.map((entry) => `${JSON.stringify(entry.key)} = ${entry.value}`).join("; ")} }`,
    stmtRaise: (value) => `throw ${value}`,
    setItem: (container, index, value) => `${container}[${index}] = ${value}`,
    setProp: (object, name, value) => `${object}[${JSON.stringify(name)}] = ${value}`,
    stmtComment: (text) => text.split("\n").map((line) => `# ${line}`).join("\n"),
    stmtReturn: (value) => (value ? `return ${value}` : "return"),
    tryHeader: "try {",
    catchHeader: (_type, _name) => "} catch {",
    finallyHeader: "} finally {",
    catchAll: "} catch {",
    fallThroughReturn: false,
    defaultReturn: (type) =>
      type === "string"
        ? 'return ""'
        : type === "boolean"
          ? "return $false"
          : type === "list"
            ? "return @()"
            : type === "object"
              ? "return @{}"
              : "return 0",
    wrap: (main, funcs, info) => {
      const body = [...main, ...funcs].join("\n");
      // `using namespace` has to be the first statement in a script, so those
      // lines are hoisted above the Import-Module ones.
      const using = info.directives.filter((line) => line.startsWith("using "));
      const modules = info.directives.filter((line) => !line.startsWith("using "));
      const lines: string[] = [...using, ...modules];
      if (lines.length) lines.push("");
      if (body.includes("StudioShow ")) lines.push(STUDIO_SHOW);
      if (body.includes("StudioMod ")) lines.push(STUDIO_MOD);
      if (body.includes("StudioShow ") || body.includes("StudioMod ")) lines.push("");
      if (funcs.length) lines.push(...funcs, "");
      lines.push(...main);
      while (lines.length && lines[lines.length - 1] === "") lines.pop();
      return `${lines.join("\n")}\n`;
    },
  });
