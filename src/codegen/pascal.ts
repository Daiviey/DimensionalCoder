import type { BlueprintEdge, BlueprintNode } from "../model/types";
import { CLikeGenerator } from "./clike";

/**
 * Free Pascal (FPC, `{$mode objfpc}`).
 *
 * Pascal wants every variable declared in a `var` block before `begin`, while a
 * graph declares names as the flow reaches them. The factory keeps a list of
 * declarations and the wrapper writes them above the program body, so a
 * mid-flow Declare becomes an assignment to a pre-declared variable.
 *
 * A list is a `TStringArray` — the dynamic array SysUtils already declares —
 * so the element type never has to be guessed at declaration time and a word
 * list and a number list share one representation. The numeric operations
 * convert with `StrToFloat`, which is the price of that choice and is stated
 * in each helper.
 *
 * A number prints through `StudioNum` so `2.0` reads as `2` rather than
 * Pascal's scientific form.
 */

const pascalType = (type: string): string =>
  type === "string"
    ? "String"
    : type === "boolean"
      ? "Boolean"
      : type === "list"
        ? "TStringArray"
        : "Double";

/** List helpers, written only when the program uses them. */
const PASCAL_HELPERS: [string, string][] = [
  [
    "StudioSum",
    [
      "function StudioSum(const values: TStringArray): Double;",
      "var i: Integer;",
      "begin",
      "  Result := 0;",
      "  for i := 0 to High(values) do Result := Result + StrToFloat(values[i]);",
      "end;",
    ].join("\n"),
  ],
  [
    "StudioSortNum",
    [
      "function StudioSortNum(const values: TStringArray): TStringArray;",
      "var i, j: Integer; swap: String;",
      "begin",
      "  Result := Copy(values, 0, Length(values));",
      "  for i := 0 to High(Result) - 1 do",
      "    for j := i + 1 to High(Result) do",
      "      if StrToFloat(Result[j]) < StrToFloat(Result[i]) then",
      "      begin",
      "        swap := Result[i];",
      "        Result[i] := Result[j];",
      "        Result[j] := swap;",
      "      end;",
      "end;",
    ].join("\n"),
  ],
  [
    "StudioReverse",
    [
      "function StudioReverse(const values: TStringArray): TStringArray;",
      "var i: Integer;",
      "begin",
      "  SetLength(Result, Length(values));",
      "  for i := 0 to High(values) do Result[High(values) - i] := values[i];",
      "end;",
    ].join("\n"),
  ],
  [
    "StudioHas",
    [
      "function StudioHas(const values: TStringArray; const value: String): Boolean;",
      "var i: Integer;",
      "begin",
      "  Result := False;",
      "  for i := 0 to High(values) do",
      "    if values[i] = value then Result := True;",
      "end;",
    ].join("\n"),
  ],
  [
    "StudioJoin",
    [
      "function StudioJoin(const values: TStringArray; const sep: String): String;",
      "var i: Integer;",
      "begin",
      "  Result := '';",
      "  for i := 0 to High(values) do",
      "  begin",
      "    if i > 0 then Result := Result + sep;",
      "    Result := Result + values[i];",
      "  end;",
      "end;",
    ].join("\n"),
  ],
];

const STUDIO_NUM = [
  "function StudioNum(const value: Double): String;",
  "begin",
  "  if Frac(value) = 0 then",
  "    Result := IntToStr(Trunc(value))",
  "  else",
  "    Result := FloatToStr(value);",
  "end;",
].join("\n");

const STUDIO_MOD = [
  "function StudioMod(const a, b: Double): Double;",
  "begin",
  "  Result := Fmod(Fmod(a, b) + b, b);",
  "end;",
].join("\n");

export const makePascal = (nodes: BlueprintNode[], edges: BlueprintEdge[]) => {
  /** Every name a Declare introduced, in first-declaration order. */
  const declarations = new Map<string, string>();
  /** The routine whose result the next Return node assigns to. */
  let routine = "";
  let usesSysUtils = false;
  let usesMath = false;

  return new CLikeGenerator(nodes, edges, {
    id: "pascal",
    label: "Pascal",
    indentUnit: "  ",
    litString: (raw) => `'${raw.replace(/'/g, "''")}'`,
    litList: (raw) => {
      const items = raw
        .split(",")
        .map((item) => item.trim())
        .filter((item) => item.length > 0);
      if (!items.length) return "TStringArray.Create()";
      return `[${items.map((item) => `'${item.replace(/'/g, "''")}'`).join(", ")}]`;
    },
    binOp: (op, a, b) => {
      if (op === "%") {
        usesMath = true;
        return `StudioMod(${a}, ${b})`;
      }
      const words: Record<string, string> = {
        "==": "=",
        "!=": "<>",
        and: "and",
        or: "or",
      };
      return `(${a} ${words[op] ?? op} ${b})`;
    },
    unaryOp: (op, a) => (op === "not" ? `(not ${a})` : `(-${a})`),
    lengthExpr: (arg) => `Length(${arg})`,
    concatExpr: (a, b) => `(${a} + ${b})`,
    // A declaration becomes an assignment; the `var` block is written by wrap.
    stmtDeclare: (name, value, type) => {
      if (!declarations.has(name)) declarations.set(name, pascalType(type));
      return `${name} := ${value};`;
    },
    // Pascal assigns with `:=`; a plain `=` is a comparison there.
    stmtAssign: (name, value) => `${name} := ${value};`,
    setItem: (container, index, value) => `${container}[${index}] := ${value};`,
    setProp: (object, name, value) => `${object}.${name} := ${value};`,
    // Any numeric value (including a function's result, whose static type is
    // often just `any`) goes through StudioNum so it never prints in Pascal's
    // scientific form.
    stmtPrint: (v, t) => {
      if (t === "boolean" || t === "string") return `writeln(${v});`;
      usesSysUtils = true;
      return `writeln(StudioNum(${v}));`;
    },
    ifHeader: (c) => `if ${c} then\nbegin`,
    elseHeader: "end\nelse\nbegin",
    whileHeader: (c) => `while ${c} do\nbegin`,
    forEachHeader: (target, iterable) => {
      if (!target || !iterable) return null;
      // `for..in` binds a String against the TStringArray a list is held in.
      if (!declarations.has(target)) declarations.set(target, "String");
      return `for ${target} in ${iterable} do\nbegin`;
    },
    countedHeader: (name, from, to, step) => {
      const negative = step.trim().startsWith("-");
      if (!declarations.has(name)) declarations.set(name, "Double");
      return negative
        ? `for ${name} := ${from} downto ${to} do\nbegin`
        : `for ${name} := ${from} to (${to}) - 1 do\nbegin`;
    },
    funcHeader: (name, ret, params) => {
      routine = name;
      const signature =
        ret === "void" ? `procedure ${name}(${params});` : `function ${name}(${params}): ${pascalType(ret)};`;
      return `${signature}\nbegin`;
    },
    paramType: (t) => pascalType(t),
    paramDecl: (type, name) => `${name}: ${type}`,
    closeBlock: "end;",
    semi: ";",
    emptyBlock: "// nothing",
    nullLiteral: "nil",
    objectLiteral: () => "nil",
    stmtRaise: (value) => {
      usesSysUtils = true;
      return `raise Exception.Create(${value});`;
    },
    stmtAugment: (name, op, v) => `${name} := ${name} ${op} ${v};`,
    stmtComment: (text) => text.split("\n").map((line) => `// ${line}`).join("\n"),
    // Pascal returns by assigning to the routine's own name.
    stmtReturn: (value) => `${routine} := ${value};`,
    stmtBreak: "break;",
    stmtContinue: "continue;",
    // FPC has try..except; the bare handler has no error object to bind, so the
    // Error var on the node stays unused rather than being faked.
    tryHeader: "try",
    catchHeader: (_type, name) => `except\n  // ${name} is not bound: Pascal's bare except has no exception variable`,
    finallyHeader: "",
    defaultReturn: () => "",
    wrap: (main, funcs, info) => {
      const lines = ["program Main;", "", "{$mode objfpc}{$H+}", ""];
      // Every `uses` line is merged into one clause: FPC accepts repeats, but a
      // single list is what hand-written Pascal looks like.
      const units = new Set(["SysUtils", "Math", "StrUtils"]);
      for (const line of info.directives) {
        const match = /^uses\s+(.+?);?$/i.exec(line.trim());
        if (match) for (const unit of match[1].split(",")) units.add(unit.trim());
      }
      void usesSysUtils;
      void usesMath;
      for (const unit of units) lines.push(`uses ${unit};`);
      lines.push("");
      if (declarations.size) {
        lines.push("var");
        for (const [name, type] of declarations) lines.push(`  ${name}: ${type};`);
        lines.push("");
      }
      // Helpers are declared before the routines that may call them.
      if (funcs.some((line) => line.includes("StudioNum(")) || main.some((line) => line.includes("StudioNum("))) {
        lines.push(STUDIO_NUM, "");
      }
      if (funcs.some((line) => line.includes("StudioMod(")) || main.some((line) => line.includes("StudioMod("))) {
        lines.push(STUDIO_MOD, "");
      }
      const body = [...main, ...funcs].join("\n");
      for (const [name, text] of PASCAL_HELPERS) {
        if (body.includes(`${name}(`)) lines.push(text, "");
      }
      if (funcs.length) lines.push(...funcs, "");
      // The program body sits one level in from `begin`, the way hand-written
      // Pascal is laid out; nested blocks keep their own extra level.
      // Random() repeats the same series on every run until it is seeded, so a
      // program that draws a random number seeds the generator first.
      const seed = body.includes("Random(") ? ["  Randomize;"] : [];
      lines.push(
        "begin",
        ...seed,
        ...main.map((line) => (line ? `  ${line}` : line)),
        "end.",
      );
      return `${lines.join("\n")}\n`;
    },
  });
};
