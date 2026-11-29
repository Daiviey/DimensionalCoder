import type { BlueprintEdge, BlueprintNode } from "../model/types";
import { CLikeGenerator } from "./clike";

/**
 * Julia 1.x.
 *
 * Julia is dynamic like Python: arrays are lists, `Dict` is a record, `nothing`
 * is `None`, and blocks close with `end` instead of braces, so the C-like
 * emitter's `closeBlock`/`semi` pair covers the shape while every header is
 * rewritten. `mod` keeps the divisor's sign the way Python's `%` does, and
 * `string(a, b)` joins two values the way `str(a) + str(b)` does.
 *
 * A handful of `studio_` helpers bridge the places where Julia's indexes and
 * bounds are 1-based and inclusive: they are only written when a node uses them.
 */

const escapeJulia = (text: string) =>
  text
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/\$/g, "\\$");

/** Python-style rendering of a boolean or missing value. */
const STUDIO_TEXT = [
  "function studio_text(value)",
  '    value === nothing && return "None"',
  '    value isa Bool && return value ? "True" : "False"',
  "    return string(value)",
  "end",
];

/** Python-style rendering of a list or a record, which Julia prints differently. */
const STUDIO_SHOW = [
  "function studio_show(value)",
  "    if value isa AbstractDict",
  `        items = ["'" * string(key) * "': " * studio_show(item) for (key, item) in value]`,
  `        return "{" * join(items, ", ") * "}"`,
  "    elseif value isa AbstractVector",
  `        return "[" * join(studio_show.(value), ", ") * "]"`,
  "    elseif value isa AbstractString",
  `        return "'" * value * "'"`,
  "    end",
  "    return studio_text(value)",
  "end",
];

/** `find` on text returns a 1-based range (or nothing); the canvas counts from 0. */
const STUDIO_INDEX_OF = [
  "function studio_index_of(text::AbstractString, needle::AbstractString)",
  "    found = findfirst(needle, text)",
  "    return found === nothing ? -1 : first(found) - 1",
  "end",
];

const STUDIO_LIST_INDEX_OF = [
  "function studio_list_index_of(items, value)",
  "    found = findfirst(item -> isequal(item, value), items)",
  "    return found === nothing ? -1 : found - 1",
  "end",
];

const STUDIO_CHAR_AT = [
  "function studio_char_at(text::AbstractString, index::Integer)",
  "    characters = collect(text)",
  `    return 1 <= index + 1 <= length(characters) ? string(characters[index + 1]) : ""`,
  "end",
];

const STUDIO_SUBSTRING = [
  "function studio_substring(text::AbstractString, start::Integer, size::Integer)",
  "    characters = collect(text)",
  "    first_index = start + 1",
  "    1 <= first_index <= length(characters) || return \"\"",
  "    last_index = min(first_index + size - 1, length(characters))",
  "    return join(characters[first_index:last_index])",
  "end",
];

const STUDIO_CHAR_CODE = [
  "function studio_char_code(text::AbstractString, index::Integer)",
  "    characters = collect(text)",
  "    return 1 <= index + 1 <= length(characters) ? Int(characters[index + 1]) : -1",
  "end",
];

/** Python raises on a zero divisor; `/` alone would return Inf or NaN. */
const STUDIO_DIV = [
  "function studio_div(left, right)",
  `    right == 0 && Base.error("division by zero")`,
  "    return left / right",
  "end",
];

const STUDIO_READ_NUMBER = [
  "function studio_read_number()",
  "    return parse(Int, strip(readline()))",
  "end",
];

/** Helpers, each written only when the program calls it. */
const HELPERS: [call: string, lines: string[]][] = [
  // studio_show renders numbers and strings through studio_text as well.
  ["studio_show(", [...STUDIO_TEXT, "", ...STUDIO_SHOW]],
  ["studio_text(", STUDIO_TEXT],
  ["studio_index_of(", STUDIO_INDEX_OF],
  ["studio_list_index_of(", STUDIO_LIST_INDEX_OF],
  ["studio_char_at(", STUDIO_CHAR_AT],
  ["studio_substring(", STUDIO_SUBSTRING],
  ["studio_char_code(", STUDIO_CHAR_CODE],
  ["studio_div(", STUDIO_DIV],
  ["studio_read_number(", STUDIO_READ_NUMBER],
];

export const makeJulia = (nodes: BlueprintNode[], edges: BlueprintEdge[]) =>
  new CLikeGenerator(nodes, edges, {
    id: "julia",
    label: "Julia",
    indentUnit: "    ",
    litString: (raw) => `"${escapeJulia(raw)}"`,
    litList: (raw) => {
      const items = raw
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean);
      return `[${items.join(", ")}]`;
    },
    // `rem` follows the dividend's sign; `mod` follows the divisor's, like Python.
    binOp: (op, a, b) => {
      if (op === "%") return `mod(${a}, ${b})`;
      if (op === "/") return `studio_div(${a}, ${b})`;
      return `(${a} ${op} ${b})`;
    },
    unaryOp: (op, a) => (op === "not" ? `(!${a})` : `(-${a})`),
    lengthExpr: (arg) => `length(${arg})`,
    concatExpr: (a, b) => `string(${a}, ${b})`,
    stmtDeclare: (name, v) => `${name} = ${v}`,
    varRef: (name) => name,
    stmtAssign: (name, v) => `${name} = ${v}`,
    stmtAugment: (name, op, v) => `${name} ${op}= ${v}`,
    // Lists and records print the way Python renders them; a boolean or a value
    // whose type is unknown goes through studio_text, so None and True/False
    // read the same as Python's. Numbers and text print as themselves.
    stmtPrint: (v, t) =>
      t === "list" || t === "object"
        ? `println(studio_show(${v}))`
        : t === "boolean" || t === "any"
          ? `println(studio_text(${v}))`
          : `println(${v})`,
    ifHeader: (c) => `if ${c}`,
    elseHeader: "else",
    whileHeader: (c) => `while ${c}`,
    forEachHeader: (target, iterable) => `for ${target} in ${iterable}`,
    countedHeader: (name, from, to, step) =>
      `for ${name} in (${from}):(${step}):(${to})`,
    funcHeader: (name, _ret, params) => `function ${name}(${params})`,
    paramType: () => "",
    paramDecl: (_type, name) => name,
    closeBlock: "end",
    semi: "",
    emptyBlock: "nothing",
    nullLiteral: "nothing",
    objectLiteral: (entries) =>
      entries.length
        ? `Dict{String, Any}(${entries.map((entry) => `${JSON.stringify(entry.key)} => ${entry.value}`).join(", ")})`
        : "Dict{String, Any}()",
    // `Base.error` rather than `error`: a Catch variable is often named `error`,
    // and inside that block an unqualified `error(...)` would call the bound
    // exception instead of the function.
    stmtRaise: (value) => (value ? `Base.error(string(${value}))` : "rethrow()"),
    setItem: (container, index, value) => `${container}[(${index}) + 1] = ${value}`,
    setProp: (object, name, value) => `${object}[${JSON.stringify(name)}] = ${value}`,
    stmtComment: (text) =>
      text
        .split("\n")
        .map((line) => `# ${line}`)
        .join("\n"),
    stmtReturn: (value) => (value ? `return ${value}` : "return"),
    stmtBreak: "break",
    stmtContinue: "continue",
    tryHeader: "try",
    catchHeader: (_type, name) => `catch ${name || "error"}`,
    finallyHeader: "finally",
    catchAll: "catch error",
    fallThroughReturn: false,
    defaultReturn: (type) =>
      type === "string"
        ? 'return ""'
        : type === "list"
          ? "return Int[]"
          : type === "boolean"
            ? "return false"
            : "return 0",
    wrap: (main, funcs, info) => {
      const body = [...main, ...funcs].join("\n");
      const lines = ["# Julia 1.x — generated by DimensionalCoder", ""];
      if (info.directives.length) lines.push(...info.directives, "");
      const written = new Set<string>();
      for (const [call, helper] of HELPERS) {
        if (!body.includes(call)) continue;
        // studio_show's block carries studio_text with it, so a program that
        // prints both a list and a boolean must not write it twice.
        const key = helper[0] ?? "";
        if (written.has(key)) continue;
        written.add(key);
        lines.push(...helper, "");
      }
      if (funcs.length) lines.push(...funcs, "");
      // Start's statements live in a function so a loop body shares main's
      // locals: at file scope Julia's soft scope turns a loop assignment into a
      // new local and warns about it. main() is called on the last line.
      lines.push("function main()");
      for (const line of main) lines.push(line ? `    ${line}` : "");
      lines.push("end", "", "main()");
      return `${lines.join("\n")}\n`;
    },
  });
