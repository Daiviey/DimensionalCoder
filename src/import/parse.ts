import type { LanguageId } from "../model/types";
import { hasContinue, lowerCountedLoop, lowerListLoop } from "./lower";
import { resolveStudioCall } from "./ops";
import { parseJulia, parseLua, parsePascal, parsePerl } from "./blocks";
import { parsePythonWithAst } from "./pythonAst";
import { parseSql } from "./sql";

/* ------------------------------------------------------------------ */
/* AST                                                                 */
/* ------------------------------------------------------------------ */

export type Expr =
  | { k: "num"; v: string }
  | { k: "str"; v: string }
  /** A `/pattern/flags` literal: `pattern` is the text between the slashes. */
  | { k: "regex"; pattern: string; flags?: string }
  | { k: "bool"; v: string }
  | { k: "list"; items: Expr[] }
  | { k: "object"; entries: { key: string; value: Expr }[] }
  | { k: "bin"; op: string; a: Expr; b: Expr }
  | { k: "un"; op: string; a: Expr }
  | {
      k: "call";
      fn: string;
      args: Expr[];
      /** Text fields for the node, e.g. a method or member name. */
      fields?: Record<string, string>;
    }
  | { k: "index"; obj: Expr; idx: Expr }
  | { k: "var"; name: string }
  | { k: "none" }
  | { k: "raw"; text: string };

type StmtShape =
  | { k: "declare"; name: string; value: Expr; /** Type kept from a SQL DECLARE section. */ type?: string }
  | { k: "assign"; name: string; value: Expr }
  /** `x += y`: the target's own compound assignment, so aliasing behaves. */
  | { k: "augment"; name: string; op: string; value: Expr }
  /** `items[key] = value`: a write into a list or record. */
  | { k: "setitem"; container: Expr; index: Expr; value: Expr }
  /** `object.field = value`: a write into a named field. */
  | { k: "setprop"; object: Expr; name: string; value: Expr }
  | { k: "print"; value: Expr }
  | { k: "if"; cond: Expr; then: Stmt[]; else: Stmt[] }
  | { k: "while"; cond: Expr; body: Stmt[] }
  | {
      k: "func";
      name: string;
      body: Stmt[];
      params?: string[];
      signature?: string;
      /** SQL return type, kept so the imported header round-trips. */
      returnType?: string;
    }
  | { k: "with"; header: string; body: Stmt[] }
  /**
   * `for <header>:` — the header is kept exactly as written (`obj in meshes`,
   * `k, v in counts.items()`), so the loop is never rebuilt from pieces.
   */
  | { k: "foreach"; header: string; target: string; body: Stmt[]; iterable?: Expr }
  | { k: "return"; value?: Expr }
  | { k: "comment"; text: string }
  | { k: "expr"; value: Expr }
  | { k: "break" }
  | { k: "continue" }
  | { k: "raise"; value?: Expr; cause?: Expr }
  | {
      k: "try";
      body: Stmt[];
      /** Whether the source had a handler at all, even an empty one. */
      hasCatch: boolean;
      /** Name the handler binds the error to; empty when it does not. */
      catchName: string;
      /** Type the handler catches, e.g. `Exception`; empty means all. */
      catchType: string;
      catchBody: Stmt[];
      finallyBody: Stmt[];
    }
  | { k: "import"; text: string }
  /** Verbatim SQL kept inside a block (never hoisted to file scope). */
  | { k: "raw"; text: string; line: number; inBlock?: boolean }
  | { k: "passthrough"; text: string };

/**
 * A statement from the source, plus how many blank lines came before it. The
 * gap is what keeps a regenerated file's layout from collapsing; it is not part
 * of any statement's meaning.
 */
export type Stmt = StmtShape & { gap?: number };

export interface SourceParse {
  statements: Stmt[];
  warnings: string[];
  /** Which parser produced the statements, for the import report. */
  engine?: string;
}

/* ------------------------------------------------------------------ */
/* Tokenizer                                                           */
/* ------------------------------------------------------------------ */

interface Token {
  t: "id" | "num" | "str" | "op" | "punc" | "comment";
  v: string;
  line: number;
  /** A `/…/` literal: `v` holds the pattern, not a string's contents. */
  regex?: boolean;
  /** Trailing flags of a `/…/` literal, such as `gi`. */
  flags?: string;
}

/**
 * A `/` opens a regex literal only where a value is expected. After a value it
 * is division (`total / count`), after a value-like keyword it is too, and after
 * an operator, bracket or comma a pattern is the only thing it can be.
 */
function regexCanStart(prev: Token | undefined): boolean {
  if (!prev) return true;
  if (prev.t === "op") return true;
  if (prev.t === "punc") return /^[([{,;:]$/.test(prev.v);
  return prev.t === "id" && /^(return|case|when|match|typeof|in)$/.test(prev.v);
}

const OPS2 = [
  "==", "!=", "<=", ">=", "&&", "||", ":=", "->", "::", "+=", "-=", "*=", "/=",
  "%=", "&=", "|=", "^=", "**", "<<", ">>",
];

/** Three-character operators, longest first: `<<=` must not lex as `<<` then `=`. */
const OPS3 = ["<<=", ">>=", "**="];

const OPERATORS = "+-*/%=!&|<>~";
const PUNCS = "(){}[];,.:?@$";

const ESC: Record<string, string> = {
  n: "\n",
  t: "\t",
  r: "\r",
  "0": "\0",
  "\\": "\\",
  '"': '"',
  "'": "'",
};

/**
 * Source text to tokens.
 *
 * `comments` keeps `//` and `/* … *\/` as tokens. Only the C-family parser asks
 * for that: in Python `//` is floor division, so the same text must lex as an
 * operator there.
 */
export function tokenize(text: string, options: { comments?: boolean } = {}): Token[] {
  const toks: Token[] = [];
  let i = 0;
  let line = 1;

  while (i < text.length) {
    const c = text[i];
    if (c === "\n") {
      line++;
      i++;
      continue;
    }
    if (c === " " || c === "\t" || c === "\r") {
      i++;
      continue;
    }
    if (c === "/" && text[i + 1] === "/") {
      const start = i + 2;
      while (i < text.length && text[i] !== "\n") i++;
      if (options.comments) {
        toks.push({ t: "comment", v: text.slice(start, i).replace(/^\s/, ""), line });
      }
      continue;
    }
    if (c === "#") {
      // Preprocessor lines (`#include`, `#define`) and Python comments alike:
      // nothing after the marker on that line is a statement this model holds.
      while (i < text.length && text[i] !== "\n") i++;
      continue;
    }
    if (c === "/" && text[i + 1] === "*") {
      const start = i + 2;
      const startLine = line;
      i += 2;
      while (i < text.length && !(text[i] === "*" && text[i + 1] === "/")) {
        if (text[i] === "\n") line++;
        i++;
      }
      const end = i;
      i += 2;
      if (options.comments) {
        toks.push({ t: "comment", v: text.slice(start, end).trim(), line: startLine });
      }
      continue;
    }
    if (c === '"' || c === "'") {
      const quote = c;
      let value = "";
      let startLine = line;
      i++;
      while (i < text.length && text[i] !== quote) {
        if (text[i] === "\\" && i + 1 < text.length) {
          const esc = text[i + 1];
          value += ESC[esc] ?? esc;
          i += 2;
          continue;
        }
        if (text[i] === "\n") line++;
        value += text[i];
        i++;
      }
      i++;
      toks.push({ t: "str", v: value, line: startLine });
      continue;
    }
    if (c === "/" && regexCanStart(toks[toks.length - 1])) {
      let j = i + 1;
      let pattern = "";
      let closed = false;
      while (j < text.length && text[j] !== "\n") {
        if (text[j] === "\\" && j + 1 < text.length) {
          pattern += text[j] + text[j + 1];
          j += 2;
          continue;
        }
        if (text[j] === "/") {
          closed = true;
          break;
        }
        pattern += text[j];
        j += 1;
      }
      if (closed) {
        j += 1;
        let flags = "";
        while (j < text.length && /[a-z]/.test(text[j])) {
          flags += text[j];
          j += 1;
        }
        toks.push({ t: "str", v: pattern, line, regex: true, flags });
        i = j;
        continue;
      }
    }
    if (/[0-9]/.test(c) || (c === "." && /[0-9]/.test(text[i + 1] ?? ""))) {
      let s = "";
      while (i < text.length && /[0-9.]/.test(text[i])) {
        s += text[i];
        i++;
      }
      // Numeric suffixes: Java/C# 1L and 2.5f, and never the start of a word.
      if (i < text.length && /[LlFfDd]/.test(text[i]) && !/[A-Za-z0-9_$]/.test(text[i + 1] ?? "")) {
        i++;
      }
      toks.push({ t: "num", v: s, line });
      continue;
    }
    if (/[A-Za-z_$]/.test(c)) {
      let s = "";
      while (i < text.length && /[A-Za-z0-9_$]/.test(text[i])) {
        s += text[i];
        i++;
      }
      toks.push({ t: "id", v: s, line });
      continue;
    }
    const three = text.slice(i, i + 3);
    if (OPS3.includes(three)) {
      toks.push({ t: "op", v: three, line });
      i += 3;
      continue;
    }
    const two = text.slice(i, i + 2);
    if (OPS2.includes(two)) {
      toks.push({ t: "op", v: two, line });
      i += 2;
      continue;
    }
    if (OPERATORS.includes(c)) {
      toks.push({ t: "op", v: c, line });
      i++;
      continue;
    }
    if (PUNCS.includes(c)) {
      toks.push({ t: "punc", v: c, line });
      i++;
      continue;
    }
    // Unknown character: drop it rather than derailing the whole parse.
    i++;
  }
  return toks;
}

/* ------------------------------------------------------------------ */
/* Expression parser (shared by every C-like dialect and by Python)     */
/* ------------------------------------------------------------------ */

class Cursor {
  i = 0;
  constructor(readonly toks: Token[]) {}
  peek(offset = 0): Token | undefined {
    return this.toks[this.i + offset];
  }
  next(): Token | undefined {
    return this.toks[this.i++];
  }
  is(value: string, offset = 0): boolean {
    return this.peek(offset)?.v === value;
  }
}

/**
 * Operator precedence, loosest first, in steps of ten so a new operator can be
 * slotted in at the language's own level instead of renumbering the table. The
 * bitwise and shift operators sit where C puts them, which is also where the
 * flags-and-masks code that needs them expects them to bind.
 */
const PREC: Record<string, number> = {
  or: 10,
  "||": 10,
  and: 20,
  "&&": 20,
  "|": 25,
  "^": 26,
  "&": 27,
  "==": 30,
  "!=": 30,
  "<": 40,
  "<=": 40,
  ">": 40,
  ">=": 40,
  "<<": 45,
  ">>": 45,
  "+": 50,
  "-": 50,
  "*": 60,
  "/": 60,
  "%": 60,
  "**": 70,
};

const LEN_PROPS = new Set(["Count", "Length", "len", "size"]);

/** `+=`, `<<=`, `&=`: the compound assignments a statement can keep as itself. */
const AUGMENT_OPS = new Set([
  "+=", "-=", "*=", "/=", "%=", "<<=", ">>=", "&=", "|=", "^=", "**=",
]);

/** Namespaces and package prefixes whose `.member` really is a path. */
const PACKAGES = new Set([
  "std", "math", "strings", "fmt", "strconv", "sort", "os", "strings2",
  "Math", "Console", "System", "Convert", "Enumerable", "Environment",
  "int", "long", "double", "float", "char", "string", "i64", "i32", "f64",
]);

/** Only treat `<…>` as a generic argument list when it holds type tokens. */
function looksLikeGenerics(c: Cursor): boolean {
  let j = c.i + 1;
  let depth = 1;
  let count = 0;
  while (j < c.toks.length && count < 12) {
    const tk = c.toks[j];
    if (tk.v === "<") depth++;
    else if (tk.v === ">") {
      depth--;
      if (depth === 0) return true;
    } else if (
      !(
        tk.t === "id" ||
        tk.v === "," ||
        tk.v === "::" ||
        tk.v === "[" ||
        tk.v === "]" ||
        tk.v === "&"
      )
    ) {
      return false;
    }
    j++;
    count++;
  }
  return false;
}

const CASTS = new Set([
  "float64", "float32", "int", "int32", "int64", "double", "long", "size_t",
  "bool", "i32", "i64", "u32", "u64", "string", "interface",
  "String", "Long", "Integer", "Boolean", "Character",
]);

/** Methods that only reshape a value, so the value itself is what matters. */
const IDENTITY_METHODS = new Set([
  "clone", "iter", "into_iter", "iter_mut", "to_owned", "as_str", "as_ref",
  "borrow", "unwrap_or", "to_vec", "collect",
]);

const normOp = (op: string) =>
  op === "&&" ? "and" : op === "||" ? "or" : op === "!" ? "not" : op;

function skipType(c: Cursor) {
  // `as u32`, `as usize`, `as long long` — consume an identifier path.
  while (c.peek()?.t === "id" || c.is("::") || c.is(".")) {
    if (c.is("::") || c.is(".")) {
      c.next();
      continue;
    }
    c.next();
  }
}

function skipGenerics(c: Cursor) {
  if (!c.is("<")) return;
  let depth = 0;
  while (c.peek()) {
    const v = c.next()!.v;
    if (v === "<") depth++;
    if (v === ">") {
      depth--;
      if (depth <= 0) break;
    }
  }
}

function parseArgs(c: Cursor): Expr[] {
  const args: Expr[] = [];
  c.next(); // (
  if (c.is(")")) {
    c.next();
    return args;
  }
  while (c.peek()) {
    args.push(parseExpr(c));
    if (c.is(",")) {
      c.next();
      continue;
    }
    if (c.is(")")) {
      c.next();
      break;
    }
    if (!c.peek()) break;
    c.next();
  }
  return args;
}

function balancedText(c: Cursor, open: string, close: string): string {
  const parts: string[] = [];
  let depth = 0;
  let opened = false;
  while (c.peek()) {
    const tk = c.next()!;
    if (tk.v === open) {
      depth++;
      opened = true;
    } else if (tk.v === close) {
      if (depth === 0) break;
      depth--;
    }
    parts.push(tk.t === "str" ? JSON.stringify(tk.v) : tk.v);
    // Stop as soon as the group that was opened here closes again.
    if (opened && depth === 0) break;
  }
  return parts.join(" ");
}

function parsePrimary(c: Cursor): Expr {
  while (c.peek()?.t === "comment") c.next();
  const tk = c.peek();
  if (!tk) return { k: "raw", text: "" };

  if (tk.t === "num") {
    c.next();
    return { k: "num", v: tk.v };
  }
  if (tk.t === "str") {
    c.next();
    if (tk.regex) return { k: "regex", pattern: tk.v, flags: tk.flags ?? "" };
    return { k: "str", v: tk.v };
  }
  if (tk.t === "id") {
    if (/^(null|nullptr|nil|None|undefined)$/.test(tk.v)) {
      c.next();
      return { k: "none" };
    }
    if (/^(true|True|false|False)$/.test(tk.v)) {
      c.next();
      return { k: "bool", v: /^(true|True)$/.test(tk.v) ? "true" : "false" };
    }
  }
  if (tk.t === "punc" && tk.v === "(") {
    // C-style cast: (long) value, (int) (value)
    const castType = c.peek(1);
    const castClose = c.peek(2);
    const afterCast = c.peek(3);
    if (
      castType?.t === "id" &&
      CASTS.has(castType.v) &&
      castClose?.v === ")" &&
      afterCast &&
      ![";", ")", ",", "}"].includes(afterCast.v)
    ) {
      c.next();
      c.next();
      c.next();
      return parseUnary(c);
    }
    c.next();
    const inner = parseExpr(c);
    if (c.is(")")) c.next();
    return inner;
  }
  if (tk.t === "punc" && tk.v === "[") {
    c.next();
    // Go `[]int{…}` — empty brackets followed by a type then a literal.
    if (c.is("]")) {
      c.next();
      if (c.peek()?.t === "id") c.next();
      skipGenerics(c);
      if (c.is("{")) return parseBraceList(c);
      return { k: "list", items: [] };
    }
    const items: Expr[] = [];
    while (c.peek() && !c.is("]")) {
      items.push(parseExpr(c));
      if (c.is(",")) c.next();
      else break;
    }
    if (c.is("]")) c.next();
    return { k: "list", items };
  }
  if (tk.t === "punc" && tk.v === "{") {
    // A brace list, unless it is a statement block (Rust clone-and-sort).
    let j = c.i;
    let depth = 0;
    let isBlock = false;
    for (; j < c.toks.length; j++) {
      const v = c.toks[j].v;
      if (v === "{") depth++;
      else if (v === "}") {
        depth--;
        if (depth === 0) break;
      } else if (v === ";" || v === "let") isBlock = true;
    }
    if (isBlock) {
      c.next();
      return { k: "raw", text: `{ ${balancedText(c, "{", "}")} }` };
    }
    return parseBraceObject(c) ?? parseBraceList(c);
  }
  if (tk.t === "id") {
    if (/^(true|True)$/.test(tk.v)) {
      c.next();
      return { k: "bool", v: "true" };
    }
    if (/^(false|False)$/.test(tk.v)) {
      c.next();
      return { k: "bool", v: "false" };
    }
    if (tk.v === "new") {
      c.next();
      let type = "";
      while (c.peek() && (c.peek()!.t === "id" || c.is(".") || c.is("::"))) {
        type += c.next()!.v;
      }
      if (c.is("<")) skipGenerics(c);
      // C# collection initialiser: new List<int>{1, 2}
      if (c.is("{")) return parseBraceList(c);
      // Java constructor call: new ArrayList<>(Arrays.asList(1L, 2L))
      if (c.is("(")) return { k: "call", fn: `new ${type}`, args: parseArgs(c) };
      return { k: "raw", text: `new ${type}` };
    }
    if (tk.v === "vec" && c.is("!", 1) && c.is("[", 2)) {
      c.next();
      c.next();
      return parsePrimary(c);
    }
    if (tk.v === "func" && c.is("(", 1)) {
      // A Go closure: skip it whole and record a placeholder.
      c.next();
      c.next();
      let depth = 1;
      while (c.peek() && depth > 0) {
        const v = c.next()!.v;
        if (v === "(") depth++;
        else if (v === ")") depth--;
      }
      while (c.peek() && !c.is("{")) c.next();
      if (c.is("{")) {
        let braces = 0;
        while (c.peek()) {
          const v = c.next()!.v;
          if (v === "{") braces++;
          else if (v === "}") {
            braces--;
            if (braces === 0) break;
          }
        }
      }
      if (c.is("(")) {
        c.next();
        if (c.is(")")) c.next();
      }
      return { k: "raw", text: "func() { … }" };
    }
    if (tk.v === "static_cast" && c.is("<", 1)) {
      c.next();
      skipGenerics(c);
      if (c.is("(")) {
        c.next();
        const inner = parseExpr(c);
        if (c.is(")")) c.next();
        return inner;
      }
      return { k: "raw", text: "static_cast" };
    }

    // identifier path: std::cout, Math.Max, i64::pow, s.Trim
    c.next();
    const parts = [tk.v];
    // The path as written, separators included: `String::from` in Rust is not
    // `String.from`, and the call has to come back the way it went in.
    let path = tk.v;
    const isPrefix = () => PACKAGES.has(parts[0]) || /^[A-Z]/.test(parts[0]);
    while (c.is("::") || (c.is(".") && isPrefix() && c.peek(1)?.t === "id")) {
      const sep = c.next()!.v;
      const id = c.next();
      if (!id || id.t !== "id") break;
      path += sep + id.v;
      parts.push(id.v);
    }
    const last = parts[parts.length - 1];

    // Generic type arguments followed by a brace initialiser: std::vector<int>{…}
    if (c.is("<") && looksLikeGenerics(c)) {
      skipGenerics(c);
      if (c.is("{")) return parseBraceList(c);
    }

    // macro call: println!(…), format!(…)
    if (c.is("!") && c.is("(", 1)) {
      c.next();
      const args = parseArgs(c);
      // `format!("{}{}", a, b)` is how the Rust target writes a concatenation of
      // two values; it turns back into that value, so the same text comes out.
      if (path === "format" && args.length === 3 && args[0].k === "str") {
        const template = String((args[0] as { v?: string }).v ?? "");
        if (template.replace(/\{\}/g, "") === "" && template.split("{}").length - 1 === 2) {
          return { k: "bin", op: "+", a: args[1], b: args[2] };
        }
      }
      return { k: "call", fn: `${path}!`, args };
    }
    // `vec![1, 2, 3]` is a list literal with a macro in front.
    if (c.is("!") && c.is("[", 1)) {
      c.next();
      return parsePrimary(c);
    }

    if (c.is("(")) {
      const args = parseArgs(c);
      // `String::from("text")` is how the Rust target writes a string literal, and
      // `format!("{}{}", a, b)` is how it writes a concatenation of two values.
      // Both are turned back into the value they stand for, so the generator
      // writes the same text again instead of a call to a missing function.
      if (path === "String::from" && args.length === 1 && args[0].k === "str") {
        return args[0];
      }
      // A lone cast such as float64(x), int(x) or std::string(x) is transparent.
      if ((parts.length === 1 || parts[0] === "std") && CASTS.has(last) && args.length === 1) {
        return args[0];
      }
      return { k: "call", fn: path, args };
    }

    if (parts.length > 1 && LEN_PROPS.has(last)) {
      return { k: "call", fn: "len", args: [{ k: "var", name: parts.slice(0, -1).join(".") }] };
    }
    if (parts.length > 1) {
      // `Math.PI`, `std::numbers::pi`, `obj.field` → nested Property nodes.
      let owner: Expr = { k: "var", name: parts[0] };
      for (const name of parts.slice(1)) {
        owner = { k: "call", fn: "value.property", args: [owner], fields: { name } };
      }
      return owner;
    }
    return { k: "var", name: parts[0] };
  }
  c.next();
  return { k: "raw", text: tk.v };
}

/**
 * `{ "noun": word, "verb": verb }` — a keyed record.
 *
 * Returns null when the braces hold a plain list or something this parser does
 * not recognise, so the caller can fall back to list parsing.
 */
function parseBraceObject(c: Cursor): Expr | null {
  const start = c.i;
  const entries: { key: string; value: Expr }[] = [];
  c.next(); // {
  while (c.peek() && !c.is("}")) {
    const key = c.peek();
    if (!key || !(key.t === "str" || key.t === "num" || key.t === "id")) {
      c.i = start;
      return null;
    }
    c.next();
    if (!c.is(":")) {
      c.i = start;
      return null;
    }
    c.next();
    entries.push({ key: key.v, value: parseExpr(c) });
    if (c.is(",")) c.next();
    else break;
  }
  if (!c.is("}")) {
    c.i = start;
    return null;
  }
  c.next();
  return { k: "object", entries };
}

function parseBraceList(c: Cursor): Expr {
  if (!c.is("{")) return { k: "list", items: [] };
  c.next();
  const items: Expr[] = [];
  while (c.peek() && !c.is("}")) {
    items.push(parseExpr(c));
    if (c.is(",")) c.next();
    else break;
  }
  if (c.is("}")) c.next();
  return { k: "list", items };
}

function parsePostfix(c: Cursor, start: Expr): Expr {
  let left = start;
  for (;;) {
    if (c.is("[")) {
      c.next();
      const idx = parseExpr(c);
      if (c.is("]")) c.next();
      if (c.is("as")) {
        c.next();
        skipType(c);
      }
      left = { k: "index", obj: left, idx };
      continue;
    }
    if (c.is(".")) {
      c.next();
      const id = c.next();
      if (!id || id.t !== "id") break;
      // Turbo-fish generics: parse::<i64>(), sum::<i64>()
      if (c.is("::")) {
        c.next();
        if (c.is("<")) skipGenerics(c);
      }
      if (c.is("(")) {
        if (IDENTITY_METHODS.has(id.v)) {
          parseArgs(c);
          continue;
        }
        const args = parseArgs(c);
        // A studio operation keeps its own node; anything else is a Method Call
        // node, which keeps the receiver instead of dropping it.
        if (resolveStudioCall(id.v)) {
          const receiver = left.k === "var" ? left.name : left.k === "call" ? left.fn : "value";
          left = { k: "call", fn: `${receiver}.${id.v}`, args: [left, ...args] };
        } else {
          left = methodCall(left, id.v, args);
        }
        continue;
      }
      if (LEN_PROPS.has(id.v)) {
        left = { k: "call", fn: "len", args: [left] };
        continue;
      }
      left = { k: "call", fn: "value.property", args: [left], fields: { name: id.v } };
      continue;
    }
    if (c.is("as")) {
      c.next();
      skipType(c);
      continue;
    }
    break;
  }
  return left;
}

function describe(e: Expr): string {
  if (e.k === "var") return e.name;
  if (e.k === "call") return e.fn;
  return "expr";
}

function parseUnary(c: Cursor): Expr {
  const tk = c.peek();
  if (tk && ((tk.t === "op" && (tk.v === "-" || tk.v === "!")) || (tk.t === "id" && tk.v === "not"))) {
    c.next();
    const operand = parseUnary(c);
    const op = tk.v === "not" ? "not" : normOp(tk.v);
    return { k: "un", op, a: operand };
  }
  return parsePostfix(c, parsePrimary(c));
}

/** `obj.method(a, b)` as a Method Call node; surplus arguments become text. */
function methodCall(target: Expr, name: string, args: Expr[]): Expr {
  const fields: Record<string, string> = { name };
  if (args.length > 3) fields.args = args.slice(3).map(exprCode).join(", ");
  return { k: "call", fn: "method.call", args: [target, ...args.slice(0, 3)], fields };
}

/** A short source form of an expression, used for verbatim argument text. */
function exprCode(expr: Expr): string {
  switch (expr.k) {
    case "num":
      return expr.v;
    case "str":
      return JSON.stringify(expr.v);
    case "regex":
      return `/${expr.pattern}/${expr.flags ?? ""}`;
    case "bool":
      return expr.v;
    case "var":
      return expr.name;
    case "none":
      return "null";
    case "list":
      return `[${expr.items.map(exprCode).join(", ")}]`;
    case "object":
      return `{${expr.entries
        .map((entry) => `${JSON.stringify(entry.key)}: ${exprCode(entry.value)}`)
        .join(", ")}}`;
    case "bin":
      return `(${exprCode(expr.a)} ${expr.op} ${exprCode(expr.b)})`;
    case "un":
      return `(${expr.op}${exprCode(expr.a)})`;
    case "index":
      return `${exprCode(expr.obj)}[${exprCode(expr.idx)}]`;
    case "call":
      return `${expr.fn}(${expr.args.map(exprCode).join(", ")})`;
    default:
      return expr.text;
  }
}

export function parseExpr(c: Cursor, minPrec = 0): Expr {
  let left = parseUnary(c);
  for (;;) {
    const tk = c.peek();
    if (!tk) break;
    const op = tk.t === "op" || (tk.t === "id" && (tk.v === "and" || tk.v === "or")) ? tk.v : null;
    if (!op) break;
    const prec = PREC[op];
    if (prec === undefined || prec <= minPrec) break;
    c.next();
    const right = parseExpr(c, op === "**" ? prec - 1 : prec);
    left = { k: "bin", op: normOp(op), a: left, b: right };
  }
  // `cond ? a : b` binds loosest; `?.` and `?[` are null-conditional access.
  if (minPrec === 0 && c.is("?") && !c.is(".", 1) && !c.is("[", 1)) {
    c.next();
    const whenTrue = parseExpr(c);
    if (c.is(":")) c.next();
    const whenFalse = parseExpr(c);
    return { k: "call", fn: "logic.ternary", args: [left, whenTrue, whenFalse] };
  }
  return left;
}

/** Parse one expression from source text; leftover tokens become a warning. */
export function parseExpressionText(text: string): Expr {
  // Kept for the Python indentation parser, which parses text, not tokens.
  const c = new Cursor(tokenize(text));
  const expr = parseExpr(c);
  return expr;
}

/* ------------------------------------------------------------------ */
/* Python (indentation) parser                                         */
/* ------------------------------------------------------------------ */

interface PyLine {
  indent: number;
  text: string;
  line: number;
}

/** Bracket nesting of one line, ignoring brackets inside strings. */
function bracketDepth(text: string): number {
  let depth = 0;
  let quote: string | null = null;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quote) {
      if (ch === "\\") i += 1;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") quote = ch;
    else if (ch === "(" || ch === "[" || ch === "{") depth += 1;
    else if (ch === ")" || ch === "]" || ch === "}") depth -= 1;
  }
  return depth;
}

function pyLines(source: string): PyLine[] {
  const out: PyLine[] = [];
  const raw = source.split(/\r?\n/);
  for (let index = 0; index < raw.length; index += 1) {
    if (!raw[index].trim()) continue;
    const expanded = raw[index].replace(/\t/g, "    ");
    const indent = expanded.length - expanded.trimStart().length;
    let text = expanded.trim();
    const line = index + 1;
    // A statement continues over lines while a bracket is open — a comma list, a
    // multi-line call, a dict literal. Joining them lets the expression parser
    // see the whole statement instead of a broken first line.
    let depth = bracketDepth(text);
    while (depth > 0 && index + 1 < raw.length) {
      index += 1;
      const next = raw[index].replace(/\t/g, "    ").trim();
      text = `${text} ${next}`;
      depth += bracketDepth(next);
    }
    out.push({ indent, text, line });
  }
  return out;
}

/**
 * A keyed literal on one line, in the shapes the targets declare lookup tables in:
 *
 *   const KEYWORDS: Record<string, string> = { if: "KW_IF" };   (TS, C#, JS)
 *   var keywords = map[string]string{"if": "KW_IF"}            (Go)
 *   KEYWORDS = { "if": "KW_IF" }                               (Python, Ruby, PHP)
 *   static Map<String,String> M = Map.of("if", "KW_IF");       (Java)
 *
 * Either side may use `:`, `=>` or Go's `:` inside the braces. The keys become a
 * Record node's fields, so a keyword table is editable instead of raw source.
 */
function dictionaryDeclaration(
  text: string,
): { name: string; entries: { key: string; value: string }[] } | null {
    const match =
    /^\s*(?:(?:const|let|var|val|auto|my|static|final|private|public)\s+)*([A-Za-z_]\w*)\s*(?::\s*[^=]+?)?\s*(?::=|=|=>)\s*(?:(?:map|Map|HashMap|Dictionary|dict|Record|std::map|object|new)\b[^{=]*)?\{([^{}]*)\}\s*;?\s*$/.exec(
      text,
    );
  if (!match) return null;
  const body = match[2].trim();
  if (!body) return { name: match[1], entries: [] };

  const entries: { key: string; value: string }[] = [];
  for (const part of splitTopLevel(body)) {
    const pair = topLevelPair(part);
    if (!pair) return null;
    const key = pair[0].trim().replace(/^["']|["']$/g, "").replace(/^:(?=\w)/, "");
    if (!key) return null;
    entries.push({ key: key.replace(/\s+/g, " "), value: pair[1].trim() });
  }
  return { name: match[1], entries };
}

/** Splits at commas that are not inside quotes or brackets. */
function splitTopLevel(text: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let quote = "";
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quote) {
      if (ch === quote && text[i - 1] !== "\\") quote = "";
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") quote = ch;
    else if (ch === "(" || ch === "[" || ch === "{") depth++;
    else if (ch === ")" || ch === "]" || ch === "}") depth--;
    else if (ch === "," && depth === 0) {
      parts.push(text.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(text.slice(start));
  return parts;
}

/** Splits `k: v`, `k => v` or `k = v` at the first separator outside quotes. */
function topLevelPair(part: string): [string, string] | null {
  let quote = "";
  let depth = 0;
  for (let i = 0; i < part.length; i++) {
    const ch = part[i];
    if (quote) {
      if (ch === quote && part[i - 1] !== "\\") quote = "";
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") quote = ch;
    else if (ch === "(" || ch === "[" || ch === "{") depth++;
    else if (ch === ")" || ch === "]" || ch === "}") depth--;
    else if (depth === 0) {
      if (ch === ":") return [part.slice(0, i), part.slice(i + 1)];
      if (ch === "=" && part[i + 1] === ">") return [part.slice(0, i), part.slice(i + 2)];
      if (ch === "=" && part[i + 1] !== "=") return [part.slice(0, i), part.slice(i + 1)];
    }
  }
  return null;
}

/** Split `name = expr` at the first top-level assignment operator. */
function splitAssignment(text: string): { name: string; op: string; rest: string } | null {
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === "(" || ch === "[" || ch === "{") depth++;
    else if (ch === ")" || ch === "]" || ch === "}") depth--;
    else if (ch === "=" && depth === 0) {
      const before = text.slice(0, i);
      const after = text[i + 1];
      const prev = text[i - 1];
      if (after === "=" || prev === "=" || prev === "<" || prev === ">" || prev === "!") continue;
      const name = before.trim();
      if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) return null;
      return { name, op: "=", rest: text.slice(i + 1).trim() };
    }
  }
  return null;
}

/**
 * `items[key] = value` at the top level of a line.
 *
 * The left side has to be a plain name and one bracket group, which keeps this
 * from claiming `a == b` or a comparison inside a call.
 */
function asSetItem(text: string): Stmt | null {
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === "(" || ch === "[" || ch === "{") depth++;
    else if (ch === ")" || ch === "]" || ch === "}") depth--;
    else if (ch === "=" && depth === 0) {
      const after = text[i + 1];
      const prev = text[i - 1];
      if (after === "=" || prev === "=" || prev === "<" || prev === ">" || prev === "!") continue;
      const lhs = text.slice(0, i).trim();
      const rhs = text.slice(i + 1).trim();
      const match = /^([A-Za-z_]\w*)\s*\[([\s\S]+)\]$/.exec(lhs);
      if (!match || !rhs) return null;
      return {
        k: "setitem",
        container: { k: "var", name: match[1] },
        index: parseExpressionText(match[2]),
        value: parseExpressionText(rhs),
      };
    }
  }
  return null;
}

/** `a.b.c` as nested Property reads. */
function propertyChain(dotted: string): Expr {
  const parts = dotted.split(".");
  let owner: Expr = { k: "var", name: parts[0] };
  for (const name of parts.slice(1)) {
    owner = { k: "call", fn: "value.property", args: [owner], fields: { name } };
  }
  return owner;
}

/** `object.field = value` at the top level of a line. */
function asSetProperty(text: string): Stmt | null {
  const match = /^([A-Za-z_]\w*(?:\.[A-Za-z_]\w*)+)\s*=\s*(.+)$/.exec(text);
  if (!match || match[2].startsWith("=")) return null;
  const parts = match[1].split(".");
  return {
    k: "setprop",
    object: propertyChain(parts.slice(0, -1).join(".")),
    name: parts[parts.length - 1],
    value: parseExpressionText(match[2]),
  };
}

const TYPE_WORDS = new Set([  "int", "int8", "int16", "int32", "int64", "uint", "uint8", "uint16", "uint32", "uint64",
  "float", "float32", "float64", "double", "long", "short", "char", "byte", "rune", "string",
  "bool", "boolean", "void", "object", "any", "interface", "error", "decimal", "number",
]);

/**
 * Parameter names from a C-like signature.
 *
 * C, C++, C#, Java and Rust write `type name`, Go writes `name type`, so the
 * last identifier is the name unless that identifier is itself a type word.
 */
function cParamNames(list: Token[]): string[] {
  const groups: Token[][] = [[]];
  let depth = 0;
  for (const tk of list) {
    if (tk.v === "(" || tk.v === "[" || tk.v === "<" || tk.v === "{") depth += 1;
    else if (tk.v === ")" || tk.v === "]" || tk.v === ">" || tk.v === "}") depth -= 1;
    if (tk.v === "," && depth === 0) {
      groups.push([]);
      continue;
    }
    groups[groups.length - 1].push(tk);
  }

  const names: string[] = [];
  for (const group of groups) {
    const cut = group.findIndex((tk) => tk.v === "=" || tk.v === ":");
    const head = cut >= 0 ? group.slice(0, cut) : group;
    const ids = head.filter(
      (tk) => tk.t === "id" && !/^(final|const|mut|ref|in|out|params|this|self)$/.test(tk.v),
    );
    if (!ids.length) continue;
    const last = ids[ids.length - 1].v;
    if (ids.length === 1 && TYPE_WORDS.has(last.toLowerCase())) continue;
    names.push(ids.length > 1 && TYPE_WORDS.has(last.toLowerCase()) ? ids[0].v : last);
  }
  return names;
}

/** `a, b: int = 1` → ["a", "b"]. */
export function pythonParamNames(list: string): string[] {
  const names: string[] = [];
  let depth = 0;
  let current = "";

  const push = () => {
    const entry = current.trim();
    current = "";
    if (!entry || entry === "*" || entry === "/") return;
    const name = entry
      .split("=")[0]
      .split(":")[0]
      .replace(/^\*{1,2}/, "")
      .trim();
    if (/^[A-Za-z_]\w*$/.test(name)) names.push(name);
  };

  for (const ch of list) {
    if (ch === "(" || ch === "[" || ch === "{") depth += 1;
    else if (ch === ")" || ch === "]" || ch === "}") depth -= 1;
    if (ch === "," && depth === 0) {
      push();
      continue;
    }
    current += ch;
  }
  push();
  return names;
}

/** List methods that rebuild their list, matching the CPython importer. */
const LIST_MUTATIONS: Record<string, { id: string; args: number }> = {
  append: { id: "list.append", args: 1 },
  sort: { id: "list.sort", args: 0 },
  reverse: { id: "list.reverse", args: 0 },
};

/** `rows.append(v)` → `rows = list.append(rows, v)`, like the CPython importer. */
function asListMutation(expr: Expr): Stmt | null {
  if (expr.k !== "call") return null;
  const receiver = expr.args[0];
  if (!receiver || receiver.k !== "var") return null;
  const dot = expr.fn.lastIndexOf(".");
  if (dot < 0) return null;
  const mutation = LIST_MUTATIONS[expr.fn.slice(dot + 1)];
  if (!mutation || expr.args.length - 1 !== mutation.args) return null;
  return {
    k: "assign",
    name: receiver.name,
    value: { k: "call", fn: mutation.id, args: [receiver, ...expr.args.slice(1)] },
  };
}

/**
 * `print(a, b)` writes its values separated by a space, but a studio Print node
 * shows one value: join them here, the way the CPython importer does.
 */
function foldPrint(args: Expr[], _warnings: string[]): Expr {
  if (!args.length) return { k: "str", v: "" };
  if (args.length === 1) return args[0];
  // Concatenating with " " only works for text, so the call is kept whole.
  return { k: "call", fn: "print", args };
}

/**
 * `for i in range(…)` and `for x in items` from a source line.
 *
 * This only turns the iterator text into an expression; the shape of the
 * resulting While comes from `lower`, which the CPython importer uses too.
 */
function lowerPythonFor(
  name: string,
  iterator: string,
  body: Stmt[],
  warnings: string[],
): Stmt[] | null {
  const iter = parseExpressionText(iterator);
  if (iter.k === "call" && iter.fn === "range") {
    return lowerCountedLoop(name, iter.args, body, (m) => warnings.push(m), iterator);
  }
  if (iter.k === "var") {
    return lowerListLoop(name, iter.name, body);
  }
  return null;
}

export function parsePython(source: string): SourceParse {
  const lines = pyLines(source);
  const warnings: string[] = [];
  let index = 0;
  /** Names already bound in the current scope: a repeat assigns, never declares. */
  let declared = new Set<string>();

  const parseBlock = (indent: number): Stmt[] => {
    const stmts: Stmt[] = [];
    /**
     * Source lines as written, indented relative to the block's own column, so a
     * kept block re-emits with its layout instead of collapsing to column 0.
     */
    const verbatim = (from: number, to: number): string =>
      lines
        .slice(from, to)
        .map((entry) => " ".repeat(Math.max(entry.indent - indent, 0)) + entry.text)
        .join("\n");
    /** The first line after `from` that is not indented deeper than this block. */
    const endOfIndented = (from: number): number => {
      let j = from;
      while (j < lines.length && lines[j].indent > indent) j += 1;
      return j;
    };
    while (index < lines.length) {
      const line = lines[index];
      if (line.indent < indent) break;
      if (line.indent > indent) {
        // An indented run with no modelled header above it is one opaque block:
        // keeping it whole preserves its formatting instead of emitting a bare
        // line per statement and a warning per line.
        const start = index;
        index = endOfIndented(start);
        stmts.push({ k: "raw", text: verbatim(start, index), line: line.line });
        warnings.push(`Line ${line.line}: unparsed indented block kept as source, verbatim.`);
        continue;
      }
      index++;

      if (line.text.startsWith("#")) {
        stmts.push({ k: "comment", text: line.text.replace(/^#\s?/, "") });
        continue;
      }
      if (/^(import|from)\s/.test(line.text)) {
        stmts.push({ k: "passthrough", text: line.text });
        continue;
      }

      const block = (): Stmt[] => {
        const child = lines[index];
        const childIndent = child && child.indent > indent ? child.indent : indent + 1;
        return parseBlock(childIndent);
      };

      /** `if … / elif … / else:` chains nest the way DimensionalCoder's else pin does. */
      const parseChain = (header: string): Stmt => {
        const cond = header.replace(/^(if|elif)\b\s*/, "").replace(/:\s*$/, "");
        const then = block();
        let otherwise: Stmt[] = [];
        const next = lines[index];
        if (next && next.indent === indent && /^elif\b/.test(next.text)) {
          index += 1;
          otherwise = [parseChain(next.text)];
        } else if (next && next.indent === indent && /^else\s*:/.test(next.text)) {
          index += 1;
          otherwise = block();
        }
        return { k: "if", cond: parseExpressionText(cond), then, else: otherwise };
      };

      if (/^if\s/.test(line.text) || line.text === "if") {
        stmts.push(parseChain(line.text));
        continue;
      }
      if (/^while\s/.test(line.text)) {
        const cond = line.text.replace(/^while\s*/, "").replace(/:\s*$/, "");
        const body = block();
        stmts.push({ k: "while", cond: parseExpressionText(cond), body });
        continue;
      }
      if (/^for\s/.test(line.text)) {
        const header = /^for\s+([A-Za-z_]\w*)\s+in\s+(.+?):\s*$/.exec(line.text);
        const start = index;
        if (header) declared.add(header[1]);
        const body = block();
        const lowered = header ? lowerPythonFor(header[1], header[2], body, warnings) : null;
        if (lowered) {
          stmts.push(...lowered);
          continue;
        }
        // The loop is kept whole, header and body verbatim, rather than losing
        // everything the graph cannot index: iterating a call result or a dict's
        // items survives as source instead of disappearing.
        stmts.push({ k: "raw", text: verbatim(start - 1, index), line: line.line });
        warnings.push(
          `Line ${line.line}: "${line.text}" is a loop over a value DimensionalCoder cannot index; the loop was kept as source, verbatim.`,
        );
        continue;
      }
      if (/^def\s|^async\s+def\s/.test(line.text)) {
        const signature = /^(?:async\s+)?def\s+([A-Za-z_]\w*)\s*\((.*)\)/.exec(line.text);
        const name = signature ? signature[1] : line.text.replace(/^(async\s+)?def\s*/, "").replace(/\(.*$/, "").trim();
        const params = signature ? pythonParamNames(signature[2]) : [];
        const outer = declared;
        declared = new Set(params);
        const body = block();
        declared = outer;
        if (params.length > 2) {
          warnings.push(`"${name}" takes ${params.length} parameters; a studio Function node carries two.`);
        }
        stmts.push({ k: "func", name, body, params });
        continue;
      }
      if (/^return\b/.test(line.text)) {
        const rest = line.text.replace(/^return\b\s*/, "");
        stmts.push({ k: "return", value: rest ? parseExpressionText(rest) : undefined });
        continue;
      }
      if (/^raise\b/.test(line.text)) {
        const rest = line.text.replace(/^raise\b\s*/, "");
        stmts.push({ k: "raise", value: rest ? parseExpressionText(rest) : undefined });
        continue;
      }
      if (/^try\s*:/.test(line.text)) {
        const body = block();
        let hasCatch = false;
        let catchName = "";
        let catchType = "";
        let catchBody: Stmt[] = [];
        let finallyBody: Stmt[] = [];
        const handler = lines[index];
        if (handler && handler.indent === indent && /^except\b/.test(handler.text)) {
          index += 1;
          const clause = (/^except\s*(.*?)\s*:\s*$/.exec(handler.text)?.[1] ?? "").trim();
          const alias = /^(.*?)\s+as\s+([A-Za-z_]\w*)$/.exec(clause);
          catchType = (alias ? alias[1] : clause).trim();
          catchName = alias ? alias[2] : "";
          catchBody = block();
          hasCatch = true;
        }
        const cleanup = lines[index];
        if (cleanup && cleanup.indent === indent && /^finally\s*:/.test(cleanup.text)) {
          index += 1;
          finallyBody = block();
        }
        stmts.push({ k: "try", body, hasCatch, catchName, catchType, catchBody, finallyBody });
        continue;
      }
      if (/^with\s/.test(line.text)) {
        const header = /^with\s+(.+):\s*$/.exec(line.text);
        const body = block();
        if (header) {
          stmts.push({ k: "with", header: header[1].trim(), body });
          continue;
        }
        stmts.push({ k: "passthrough", text: line.text });
        continue;
      }
      // A compound statement the model has no node for (a class, a match block,
      // an async context manager) is kept whole: header plus its indented body,
      // verbatim, so nothing inside it is rewritten or dropped.
      const opaqueCompound =
        (/^(class|match)\b/.test(line.text) && /:\s*(#.*)?$/.test(line.text)) ||
        /^async\s+(with|for)\b/.test(line.text);
      if (opaqueCompound) {
        const start = index - 1;
        index = endOfIndented(index);
        stmts.push({ k: "raw", text: verbatim(start, index), line: line.line });
        const what = /^class\b/.test(line.text) ? "class" : "block";
        warnings.push(`Line ${line.line}: ${what} kept as source, verbatim; its body is not modelled.`);
        continue;
      }
      if (
        /^(try|except|finally|@|assert|global|nonlocal|del)\b/.test(line.text) ||
        /^(else:|elif\b)/.test(line.text)
      ) {
        stmts.push({ k: "passthrough", text: line.text });
        continue;
      }

      const assign = splitAssignment(line.text);
      if (assign) {
        const known = declared.has(assign.name);
        declared.add(assign.name);
        stmts.push({
          k: known ? "assign" : "declare",
          name: assign.name,
          value: parseExpressionText(assign.rest),
        });
        continue;
      }
      const setItem = asSetItem(line.text);
      if (setItem) {
        stmts.push(setItem);
        continue;
      }
      const setProp = asSetProperty(line.text);
      if (setProp) {
        stmts.push(setProp);
        continue;
      }

      const expr = parseExpressionText(line.text);
      if (expr.k === "call" && /^print!?$/.test(expr.fn)) {
        stmts.push({ k: "print", value: foldPrint(expr.args, warnings) });
        continue;
      }
      const mutation = asListMutation(expr);
      if (mutation) {
        stmts.push(mutation);
        continue;
      }
      // Any other bare call is a statement for its effect: `parser.parse_args()`.
      // The Expression node keeps it in the graph.
      if (expr.k === "call" && !expr.fn.startsWith("value.property")) {
        stmts.push({ k: "expr", value: expr });
        continue;
      }
      if (expr.k === "raw") {
        stmts.push({ k: "comment", text: line.text });
        warnings.push(`Line ${line.line}: could not translate "${line.text}", kept as a comment.`);
        continue;
      }
      stmts.push({ k: "comment", text: line.text });
      warnings.push(`Line ${line.line}: "${line.text}" is not a statement DimensionalCoder models; kept as a comment.`);
    }
    return stmts;
  };

  const statements = parseBlock(0);
  return { statements, warnings };
}

/* ------------------------------------------------------------------ */
/* C-like (braces) parser: C++, C#, Go, Rust                           */
/* ------------------------------------------------------------------ */

const SKIP_TOP = new Set([
  "using", "import", "package", "include", "include_once", "require", "require_once",
  "use", "extern", "namespace", "pragma",
]);

export function parseCLike(source: string): SourceParse {
  // The C family keeps `//` and `/* … */` as tokens so a comment is a statement
  // that survives the round trip, not whitespace that disappears.
  const c = new Cursor(tokenize(source, { comments: true }));
  const warnings: string[] = [];
  const sourceLines = source.split(/\r?\n/);
  /** Counter behind the `items1`, `items2` lists that loops bind their input to. */
  let loopTemps = 0;
  /** The original text of a line, so a Raw node carries real code, not a placeholder. */
  const sourceLine = (line: number) => (sourceLines[line - 1] ?? "").trim();

  /** Tokens joined back into source text: `a + 1`, `"text"`. */
  const tokensText = (toks: Token[]) =>
    toks.map((tk) => (tk.t === "str" ? JSON.stringify(tk.v) : tk.v)).join(" ");

  /** Text of the statement under the cursor, leaving the cursor on its terminator. */
  const rawTo = (): string => {
    const firstLine = c.peek()?.line ?? 1;
    const parts: Token[] = [];
    let round = 0;
    let braces = 0;
    while (c.peek()) {
      const tk = c.next()!;
      if (tk.v === "(" || tk.v === "[") round++;
      if (tk.v === ")" || tk.v === "]") round--;
      if (tk.v === "{") braces++;
      if (tk.v === "}") {
        if (braces === 0 && round <= 0) {
          c.i--;
          break;
        }
        braces--;
        if (braces === 0 && round <= 0) {
          // A balanced `{ … }` (a struct literal, a block) ends the statement.
          parts.push(tk);
          if (c.is(";")) c.next();
          break;
        }
      }
      if (tk.v === ";" && round <= 0 && braces <= 0) break;
      parts.push(tk);
    }
    // The statement is kept as the source wrote it, not as re-spaced tokens: this
    // text is compile-checked code, so `&T{…}` and `T { a: b }` have to survive
    // exactly, punctuation included.
    const lastLine = c.toks[Math.max(c.i - 1, 0)]?.line ?? firstLine;
    const original = sourceLines.slice(firstLine - 1, lastLine).join("\n").trim();
    return original || tokensText(parts);
  };

  const eatSemi = () => {
    if (c.is(";")) c.next();
  };

  /**
   * Go and Rust end a statement with a newline rather than a `;`. A token that
   * starts the next line, and could start a statement, ends this one.
   */
  const startsNewLine = () => {
    const next = c.peek();
    const prev = c.toks[c.i - 1];
    return (
      !!next &&
      !!prev &&
      next.line > prev.line &&
      (next.t === "id" || next.t === "str" || next.t === "num")
    );
  };

  const parseBlockBraces = (): Stmt[] => {
    if (!c.is("{")) {
      const one = parseStatement();
      if (!one) return [];
      return Array.isArray(one) ? one : [one];
    }
    c.next();
    const body = parseStatements();
    if (c.is("}")) c.next();
    return body;
  };

  const parseCondition = (): Expr => {
    if (c.is("(")) {
      c.next();
      const expr = parseExpr(c);
      if (c.is(")")) c.next();
      return expr;
    }
    return parseExpr(c);
  };

  /** Skip an `else`/`else if` chain the caller has already decided to keep. */
  const skipElseChain = () => {
    while (c.is("else")) {
      c.next();
      if (c.is("if")) {
        while (c.peek() && !c.is("{")) c.next();
      }
      skipBracedBlock();
    }
  };

  const parseIf = (): Stmt => {
    const line = c.peek()!.line;
    c.next(); // if
    // Go's `if x := f(); cond {` puts a statement in the header, which no pin holds.
    let hasInit = false;
    for (let j = c.i, depth = 0; j < c.toks.length; j++) {
      const v = c.toks[j].v;
      if (v === "(" || v === "[") depth += 1;
      else if (v === ")" || v === "]") depth -= 1;
      else if (depth === 0 && v === ";") {
        hasInit = true;
        break;
      } else if (depth === 0 && (v === "{" || v === "}")) break;
    }
    if (hasInit) {
      while (c.peek() && !c.is("{")) c.next();
      skipBracedBlock();
      skipElseChain();
      const closeLine = c.toks[Math.max(c.i - 1, 0)]?.line ?? line;
      return { k: "raw", text: sourceLines.slice(line - 1, closeLine).join("\n"), line };
    }
    const cond = parseCondition();
    if (cond.k === "raw") {
      // `if let Some(x) = v {`, `if (a = b) {`: the test cannot be a value, so the
      // whole statement is kept as written instead of losing what it tests.
      while (c.peek() && !c.is("{")) c.next();
      skipBracedBlock();
      skipElseChain();
      const closeLine = c.toks[Math.max(c.i - 1, 0)]?.line ?? line;
      return { k: "raw", text: sourceLines.slice(line - 1, closeLine).join("\n"), line };
    }
    const then = parseBlockBraces();
    let otherwise: Stmt[] = [];
    if (c.is("else")) {
      c.next();
      if (c.is("if")) otherwise = [parseIf()];
      else otherwise = parseBlockBraces();
    }
    return { k: "if", cond, then, else: otherwise };
  };

  /** Split a header on its two top-level semicolons: init ; test ; step. */
  const splitOnSemicolons = (toks: Token[]): Token[][] | null => {
    const parts: Token[][] = [[], [], []];
    let part = 0;
    let depth = 0;
    for (const tk of toks) {
      if (tk.v === "(" || tk.v === "[") depth += 1;
      else if (tk.v === ")" || tk.v === "]") depth -= 1;
      else if (depth === 0 && tk.v === ";") {
        part += 1;
        if (part > 2) return null;
        continue;
      }
      parts[part].push(tk);
    }
    return part === 2 ? parts : null;
  };

  /**
   * Loop-header tokens, with the cursor left on the body's `{`: either what is
   * inside `for ( … )` or everything before the brace of Go's `for … {`.
   */
  const headerTokens = (parenthesised: boolean): Token[] => {
    const toks: Token[] = [];
    let depth = 0;
    while (c.peek()) {
      const tk = c.peek()!;
      if (parenthesised && depth === 0 && tk.v === "(") {
        depth = 1;
        c.next();
        continue;
      }
      if (tk.v === "(" || tk.v === "[") {
        depth += 1;
      } else if (tk.v === ")" || tk.v === "]") {
        depth -= 1;
        if (parenthesised && depth === 0) {
          c.next();
          break;
        }
      } else if (!parenthesised && depth === 0 && tk.v === "{") {
        break;
      }
      toks.push(tk);
      c.next();
    }
    return toks;
  };

  /** `for (int i = 0; …)` and Go's `for i := 0; …`: init ; test ; step. */
  const splitForHeader = (): Token[][] | null => {
    const start = c.i;
    const parts = splitOnSemicolons(headerTokens(c.is("(")));
    if (!parts) c.i = start;
    return parts;
  };

  /** `int i = 0`, `i = n`, `i += 2`, `i++,` — the parts of a counted loop. */
  const statementFromTokens = (toks: Token[]): Stmt | null => {
    if (!toks.length) return null;
    const opIndex = toks.findIndex((tk) => ["=", ":=", "+=", "-=", "*=", "/="].includes(tk.v));
    if (opIndex > 0) {
      const lhs = toks.slice(0, opIndex);
      const nameToken = [...lhs].reverse().find((tk) => tk.t === "id");
      const valueText = tokensText(toks.slice(opIndex + 1)).trim();
      if (!nameToken || !valueText) return null;
      const op = toks[opIndex].v;
      const value = parseExpressionText(valueText);
      if (op === "=" || op === ":=") {
        const declares =
          op === ":=" ||
          lhs.length > 1 ||
          ["let", "var", "auto", "const", "mut", "static"].includes(lhs[0].v);
        return { k: declares ? "declare" : "assign", name: nameToken.v, value };
      }
      return {
        k: "assign",
        name: nameToken.v,
        value: { k: "bin", op: op[0], a: { k: "var", name: nameToken.v }, b: value },
      };
    }
    // `i++` / `++i` tokenize as two separate signs.
    const ids = toks.filter((tk) => tk.t === "id");
    const signs = toks.filter((tk) => tk.v === "+" || tk.v === "-");
    if (ids.length === 1 && signs.length === 2 && signs[0].v === signs[1].v) {
      return {
        k: "assign",
        name: ids[0].v,
        value: {
          k: "bin",
          op: signs[0].v,
          a: { k: "var", name: ids[0].v },
          b: { k: "num", v: "1" },
        },
      };
    }
    return null;
  };

  const skipBracedBlock = () => {
    while (c.peek() && !c.is("{")) c.next();
    if (!c.is("{")) return;
    let depth = 0;
    while (c.peek()) {
      const v = c.next()!.v;
      if (v === "{") depth++;
      else if (v === "}") {
        depth--;
        if (depth === 0) return;
      }
    }
  };

  /** `for (int i = 0; i < n; i++)` → declare i, then a While whose body bumps i. */
  const parseCountedFor = (): Stmt[] | null => {
    const start = c.i;
    const header = splitForHeader();
    if (!header) {
      c.i = start;
      return null;
    }
    const [initToks, condToks, stepToks] = header;
    const init = statementFromTokens(initToks);
    const step = statementFromTokens(stepToks);
    if ((initToks.length && !init) || (stepToks.length && !step)) {
      c.i = start;
      return null;
    }
    const condText = tokensText(condToks).trim();
    const body = parseBlockBraces();

    // The step sits at the end of the lowered body, so a `continue` would jump
    // over it and the While would never finish. Keep the loop as written when the
    // closing brace ends its line, so the raw text cannot swallow what follows.
    if (hasContinue(body)) {
      const close = c.toks[c.i - 1];
      const after = c.toks[c.i];
      const line = c.toks[start]?.line ?? close?.line ?? 1;
      if (close && (!after || after.line > close.line)) {
        warnings.push(
          "A counted loop with a continue was kept as source: lowering it to a While would skip its step.",
        );
        return [{ k: "raw", text: sourceLines.slice(line - 1, close.line).join("\n"), line }];
      }
    }

    const stmts: Stmt[] = [];
    if (init) stmts.push(init);
    stmts.push({
      k: "while",
      cond: condText ? parseExpressionText(condText) : { k: "bool", v: "true" },
      body: step ? [...body, step] : body,
    });
    return stmts;
  };

  /** `for (int x : nums)`, `for x in nums`, Go's `for _, x := range nums`. */
  const parseEachLoop = (): Stmt[] | null => {
    const start = c.i;
    const header = headerTokens(c.is("("));

    let name = "";
    let listName = "";
    const rangeAt = header.findIndex((tk) => tk.v === "range");
    if (rangeAt > 0) {
      const before = header.slice(0, rangeAt).filter((tk) => tk.t === "id");
      const after = header.slice(rangeAt + 1).filter((tk) => tk.t === "id");
      if (!before.length || after.length !== 1) {
        c.i = start;
        return null;
      }
      name = before[before.length - 1].v;
      listName = after.length === 1 && after[0].t === "id" ? after[0].v : "";
    } else {
      const separator = header.findIndex(
        (tk) => tk.v === ":" || tk.v === "in" || tk.v === ":=",
      );
      if (separator < 1) {
        c.i = start;
        return null;
      }
      const names = header.slice(0, separator).filter((tk) => tk.t === "id");
      const values = header.slice(separator + 1);
      if (!names.length || !values.length) {
        c.i = start;
        return null;
      }
      name = names[names.length - 1].v;
      listName = values.length === 1 && values[0].t === "id" ? values[0].v : "";
    }

    const body = parseBlockBraces();

    // The C++ generator prints a list as `for (auto&& item : xs) { cout << item << " "; }`.
    // Recognising that idiom turns it back into the Print node it came from, so
    // importing the generated file reproduces the graph instead of nesting loops.
    const only = body.length === 1 ? body[0] : null;
    if (
      only &&
      only.k === "raw" &&
      new RegExp(`cout\\s*<<\\s*${name}\\s*<<`).test(only.text)
    ) {
      return [{ k: "print", value: { k: "var", name: listName } }];
    }

    // The loop is kept whole. `for (auto&& item : xs)` and `k, v := range m` are
    // written back exactly as they came in, so the source's declared types and
    // its iteration stay intact instead of being rebuilt as an index loop.
    const headerText = tokensText(header).trim();
    if (headerText) return [{ k: "foreach", header: headerText, target: name, body }];
    return null;
  };

  /** Go's `for i < n { … }`, and `for { … }` as `while (true)`. */
  const parseBareFor = (): Stmt | null => {
    const toks = headerTokens(c.is("("));
    if (toks.some((tk) => tk.v === ":" || tk.v === "in")) return null;
    const text = tokensText(toks).trim();
    const body = parseBlockBraces();
    return { k: "while", cond: text ? parseExpressionText(text) : { k: "bool", v: "true" }, body };
  };

  const parseLoop = (keyword: string): Stmt | Stmt[] => {
    if (keyword === "for") {
      c.next();
      const counted = parseCountedFor();
      if (counted) return counted;
      const each = parseEachLoop();
      if (each) return each;
      const bare = parseBareFor();
      if (bare) return bare;
      skipBracedBlock();
      warnings.push("A for loop of this shape has no studio equivalent; it was kept as a comment.");
      return { k: "comment", text: "for … (this loop shape is not modelled)" };
    }
    if (keyword === "do") {
      c.next();
      const body = parseBlockBraces();
      if (!c.is("while")) return { k: "while", cond: { k: "bool", v: "true" }, body };
      c.next();
      const cond = parseCondition();
      eatSemi();
      // `do … while (c)` runs the body once and repeats while the test holds: a
      // While(true) whose body leaves through `if (!c) break` at the end.
      return {
        k: "while",
        cond: { k: "bool", v: "true" },
        body: [
          ...body,
          {
            k: "if",
            cond: { k: "un", op: "not", a: cond },
            then: [{ k: "break" }],
            else: [],
          },
        ],
      };
    }
    c.next();
    const cond = parseCondition();
    const body = parseBlockBraces();
    return { k: "while", cond, body };
  };

  /** Several print values joined into one expression, the way the target writes them. */
  const foldPrint = (values: Expr[], separator: string): Expr => {
    const parts = values.map((value): Expr =>
      value.k === "str" ? value : { k: "call", fn: "str.toText", args: [value] },
    );
    return parts.reduce((left, right): Expr => {
      const joined: Expr = separator
        ? { k: "bin", op: "+", a: left, b: { k: "str", v: separator } }
        : left;
      return { k: "bin", op: "+", a: joined, b: right };
    });
  };

  /** `<call>(value)`: one value becomes a Print node, anything else stays verbatim. */
  const printCall = (label: string, line: number): Stmt => {
    const args = parseArgs(c);
    eatSemi();
    if (args.length === 1) return { k: "print", value: args[0] };
    warnings.push(`${label} with several values was kept as a raw statement.`);
    return { k: "raw", text: sourceLine(line) || `${label}(…)`, line };
  };

  const parsePrintable = (): Stmt | null => {
    const tk = c.peek();
    if (!tk) return null;
    // println!("{}", x)
    if (tk.v === "println" && c.is("!", 1) && c.is("(", 2)) {
      c.next();
      c.next();
      const args = parseArgs(c);
      eatSemi();
      const values = args.filter((a) => !(a.k === "str" && /^(\{\}|%[sdv])$/.test(a.v)));
      if (values.length === 1) return { k: "print", value: values[0] };
      if (values.length === 0 && args[0]?.k === "str") return { k: "print", value: args[0] };
      warnings.push("A println! with several values was kept as a raw statement.");
      return { k: "raw", text: sourceLine(tk.line) || "println!(…)", line: tk.line };
    }
    // System.out.println(x)
    if (tk.v === "System" && c.is(".", 1)) {
      c.next();
      c.next();
      if (c.next()?.v !== "out") return null;
      if (!c.is(".")) return null;
      c.next();
      const method = c.next()?.v ?? "";
      if (!/^(println|print)$/.test(method)) return null;
      return printCall(`System.out.${method}`, tk.line);
    }
    // Console.WriteLine(x)
    if (tk.v === "Console" && (c.is(".", 1) || c.is("::", 1))) {
      c.next();
      c.next();
      const name = c.next()?.v ?? "";
      if (!/^(WriteLine|Write|Println)$/.test(name)) return null;
      return printCall(`Console.${name}`, tk.line);
    }
    // fmt.Println(x)
    if (tk.v === "fmt" && c.is(".", 1)) {
      c.next();
      c.next();
      const name = c.next()?.v ?? "";
      const args = parseArgs(c);
      eatSemi();
      if (/^(Println|Print)$/.test(name) && args.length === 1) return { k: "print", value: args[0] };
      if (/^(Println|Print)$/.test(name) && args.length > 1) {
        // Println separates its values with a space, Print does not.
        return { k: "print", value: foldPrint(args, name === "Println" ? " " : "") };
      }
      warnings.push("fmt output with several values was kept as a raw statement.");
      return { k: "raw", text: sourceLine(tk.line) || `fmt.${name}(…)`, line: tk.line };
    }
    // std::cout << value << std::endl;
    if ((tk.v === "std" && c.is("::", 1) && c.is("cout", 2)) || tk.v === "cout") {
      if (tk.v === "std") {
        c.next();
        c.next();
        c.next();
      } else c.next();
      const parts: Expr[] = [];
      while (c.is("<<")) {
        c.next();
        parts.push(parseExpr(c));
      }
      eatSemi();
      const values = parts.filter(
        (p) =>
          !(p.k === "raw" && /endl|flush/.test(p.text)) &&
          !(p.k === "var" && /^(endl|flush)$/.test(p.name)) &&
          // `std::endl` reads as a property node, not a value to print.
          !(p.k === "call" && /endl|flush/.test(p.fn)) &&
          !(
            p.k === "call" &&
            p.fn === "value.property" &&
            /^(endl|flush)$/.test(String(p.fields?.name ?? ""))
          ) &&
          !(p.k === "str" && p.v === "\n"),
      );
      if (values.length === 1) return { k: "print", value: values[0] };
      if (values.length === 0) return { k: "comment", text: "(new line)" };
      // `cout << a << b` writes the values with no separator.
      return { k: "print", value: foldPrint(values, "") };
    }
    return null;
  };

  /** Token index of the name in `<Type> <name> = …`, when generics are used. */
  const typedDeclNameIndex = (): number | null => {
    if (!c.is("<", 1)) return null;
    let depth = 0;
    let j = c.i + 1;
    for (; j < c.toks.length; j++) {
      const tk = c.toks[j];
      if (tk.v === "<") depth++;
      else if (tk.v === ">") {
        depth--;
        if (depth === 0) break;
      } else if (
        !(
          tk.t === "id" ||
          [",", "::", "[", "]", ".", "?", "&"].includes(tk.v)
        )
      ) {
        return null;
      }
    }
    const name = c.toks[j + 1];
    const eq = c.toks[j + 2];
    if (name?.t === "id" && (eq?.v === "=" || eq?.v === ":=")) return j + 1;
    return null;
  };

  /** `Point{x: 1, y: 2}` after a type name: kept verbatim, type included. */
  const parseCompositeLiteral = (value: Expr): Expr => {
    if (value.k !== "var" || !c.is("{")) return value;
    const body = balancedText(c, "{", "}");
    return { k: "raw", text: `${value.name} ${body}` };
  };

  const parseSimple = (): Stmt => {
    const start = c.i;
    const first = c.peek()!;
    // A lookup table written as one literal becomes a Record node with one
    // field per key, which is the shape the targets all generate back.
    const literal = dictionaryDeclaration(sourceLine(first.line) ?? "");
    if (literal) {
      const entries = literal.entries.map((entry) => ({
        key: entry.key,
        value: parseExpressionText(entry.value),
      }));
      // A value the expression parser cannot hold keeps the whole line as source.
      if (entries.every((entry) => entry.value.k !== "raw")) {
        while (c.peek() && c.toks[c.i].line === first.line) c.next();
        return { k: "declare", name: literal.name, value: { k: "object", entries } };
      }
    }
    let nameTok: Token | undefined;
    let isDecl = false;
    const LEAD = new Set(["let", "var", "auto", "const", "constexpr", "mut", "static"]);

    if (LEAD.has(first.v)) {
      c.next();
      if (c.is("mut")) c.next();
      nameTok = c.next();
      isDecl = true;
    } else if (first.t === "id") {
      const t2 = c.peek(1);
      const t3 = c.peek(2);
      const genericName = typedDeclNameIndex();
      if (t2 && t2.t === "id" && (t3?.v === "=" || t3?.v === ":=")) {
        c.next();
        nameTok = c.next();
        isDecl = true;
      } else if (genericName !== null) {
        // Java generic type: List<Long> nums = …
        c.i = genericName;
        nameTok = c.next();
        isDecl = true;
      } else {
        nameTok = c.next();
      }
    }

    if (nameTok && nameTok.t === "id") {
      // `const KEYWORDS: Record<string, string> = …` — the annotation is kept in
      // the name field's type slot by the generators, so skip past it here.
      if (isDecl && c.is(":")) {
        const mark = c.i;
        c.next();
        while (c.peek() && !c.is("=") && !c.is(":=") && !c.is(";") && !c.is("{")) c.next();
        if (!c.is("=") && !c.is(":=")) c.i = mark;
      }
      // `items[key] = value` writes into a container; Set Item is that statement.
      if (!isDecl && c.is("[")) {
        const mark = c.i;
        c.next();
        const index = parseExpr(c);
        if (c.is("]") && c.is("=", 1)) {
          c.next();
          c.next();
          const stored = parseExpr(c);
          eatSemi();
          if (index.k !== "raw" && stored.k !== "raw") {
            return {
              k: "setitem",
              container: { k: "var", name: nameTok.v },
              index,
              value: stored,
            };
          }
        }
        c.i = mark;
      }
      const op = c.peek();
      if (op?.v === ":=" || op?.v === "=") {
        c.next();
        const value = parseCompositeLiteral(parseExpr(c));
        eatSemi();
        // A value the canvas cannot hold (a composite literal) keeps the line.
        if (value.k === "raw") {
          // A block expression (`let x = { … }`), a composite literal (`T{…}`) or
          // `&T{…}` has no value pin. The whole line is kept as written, terminator
          // and declaration keyword included, so it still compiles.
          return {
            k: "raw",
            text: sourceLine(first.line) || `${nameTok.v} ${op.v} ${value.text}`,
            line: first.line,
          };
        }
        // `x := v` is always a fresh declaration in Go.
        return { k: op.v === ":=" || isDecl ? "declare" : "assign", name: nameTok.v, value };
      }
      // `total += count` keeps its compound form: writing it back as
      // `total = total + count` is the same value and a different file.
      if (op && AUGMENT_OPS.has(op.v)) {
        c.next();
        const value = parseExpr(c);
        eatSemi();
        return { k: "augment", name: nameTok.v, op: op.v.slice(0, -1), value };
      }
    }

    // A bare expression used as a statement, such as `xs.push_back(1);` or
    // `sort.Ints(nums);`, keeps its value on the canvas instead of the text.
    c.i = start;
    const expression = parseExpr(c);
    if (
      expression.k !== "raw" &&
      (c.is(";") || c.is("}") || !c.peek() || startsNewLine())
    ) {
      eatSemi();
      return { k: "expr", value: expression };
    }

    c.i = start;
    const text = rawTo();
    warnings.push(`"${text.split("\n")[0]}" has no node; it was kept as source.`);
    return { k: "raw", text, line: first.line };
  };

  const DECLARATION_KEYWORDS =
    /^(struct|class|enum|interface|union|trait|impl|record|type|typedef|typealias)$/;
  const MODIFIER_KEYWORDS =
    /^(public|private|protected|internal|static|final|abstract|sealed|export|pub|unsafe|readonly|partial)$/;
  /** Blocks with no statement meaning of their own: kept as one source node. */
  const BLOCK_KEYWORDS = /^(try|catch|finally|lock|synchronized|defer)$/;

  const startsDeclaration = (): boolean => {
    const first = c.peek();
    if (!first || first.t !== "id") return false;
    // `trait StudioText {`, `impl StudioText for i64 {`: the keyword is enough,
    // whatever follows it names a type this model has no node for.
    if (DECLARATION_KEYWORDS.test(first.v) || BLOCK_KEYWORDS.test(first.v)) return true;
    for (let j = c.i; j < c.i + 6 && j < c.toks.length; j++) {
      const tk = c.toks[j];
      if (tk.t !== "id") return false;
      if (!MODIFIER_KEYWORDS.test(tk.v)) return false;
    }
    return false;
  };

  /** A type declaration or a try/catch block: one node carrying its source. */
  const parseDeclaration = (): Stmt | null => {
    const start = c.i;
    if (!startsDeclaration()) return null;
    let depth = 0;
    let sawBrace = false;
    let end = start;
    while (c.peek()) {
      const v = c.peek()!.v;
      c.next();
      if (v === "{") {
        depth++;
        sawBrace = true;
      } else if (v === "}") {
        depth--;
        if (depth === 0) {
          end = c.i;
          break;
        }
      }
      end = c.i;
    }
    if (!sawBrace) {
      c.i = start;
      return null;
    }
    // `struct P { … };` needs its terminator to build after the closing brace.
    const terminated = c.is(";");
    eatSemi();
    // Keep the original lines: Go needs newlines between struct fields.
    const startLine = c.toks[start].line;
    const endLine = c.toks[Math.max(start, end - 1)].line;
    // The lines are kept exactly as written — indentation included — so a struct
    // or class body re-emits byte for byte instead of collapsing to column zero.
    const text = sourceLines
      .slice(startLine - 1, endLine)
      .map((line) => line.replace(/\s+$/, ""))
      .join("\n");
    return { k: "passthrough", text: terminated ? `${text}\n;` : text };
  };

  /**
   * `switch (x) { case 1: … break; default: … }` → a chain of If nodes.
   * Every case has to end in `break` or `return`; anything else (fall-through)
   * has no equivalent and is kept as source by the caller.
   */
  const parseSwitch = (): Stmt[] | null => {
    const start = c.i;
    c.next(); // switch
    // Go writes `switch value {`; the C family writes `switch (value) {`.
    let subject: Expr;
    if (c.is("(")) {
      subject = parseCondition();
    } else {
      const header: Token[] = [];
      while (c.peek() && !c.is("{")) header.push(c.next()!);
      if (!header.length) {
        c.i = start;
        return null;
      }
      subject = parseExpr(new Cursor(header));
    }
    if (subject.k === "raw" || !c.is("{")) {
      c.i = start;
      return null;
    }
    c.next();

    let ok = true;
    const parseCaseBody = (): Stmt[] => {
      const body: Stmt[] = [];
      let terminated = false;
      while (c.peek() && !c.is("}") && !c.is("case") && !c.is("default")) {
        if (c.is("break")) {
          c.next();
          eatSemi();
          terminated = true;
          break;
        }
        const stmt = parseStatement();
        if (Array.isArray(stmt)) body.push(...stmt);
        else if (stmt) body.push(stmt);
        if (body.length && body[body.length - 1].k === "return") {
          terminated = true;
          break;
        }
      }
      if (!terminated) ok = false;
      return body;
    };

    const groups: { labels: Expr[]; body: Stmt[] }[] = [];
    let fallback: Stmt[] = [];
    while (ok && c.peek() && !c.is("}")) {
      if (c.is("default")) {
        c.next();
        if (!c.is(":")) ok = false;
        else {
          c.next();
          fallback = parseCaseBody();
        }
        continue;
      }
      if (!c.is("case")) {
        ok = false;
        break;
      }
      const labels: Expr[] = [];
      while (c.is("case")) {
        c.next();
        const label = parseExpr(c);
        if (label.k === "raw" || !c.is(":")) {
          ok = false;
          break;
        }
        c.next();
        labels.push(label);
      }
      if (!ok) break;
      groups.push({ labels, body: parseCaseBody() });
    }
    if (!ok || !c.is("}")) {
      c.i = start;
      return null;
    }
    c.next();

    let tail: Stmt[] = fallback;
    for (let i = groups.length - 1; i >= 0; i--) {
      const group = groups[i];
      const cond = group.labels
        .map((label): Expr => ({ k: "bin", op: "==", a: subject, b: label }))
        .reduce((left, right): Expr => ({ k: "bin", op: "||", a: left, b: right }));
      tail = [{ k: "if", cond, then: group.body, else: tail }];
    }
    return tail;
  };

  /**
   * `throw new Exception("boom")` carries the message; the exception class is
   * rebuilt by each target, so the constructor call itself is dropped.
   */
  const thrownValue = (expr: Expr): Expr => {
    if (expr.k !== "call") return expr;
    const name = expr.fn.split(/[.:]/).pop() ?? expr.fn;
    if (/(Exception|Error|Throwable|runtime_error|logic_error|out_of_range)$/.test(name)) {
      return expr.args[0] ?? expr;
    }
    return expr;
  };

  /**
   * `try { … } catch (Type error) { … } finally { … }` → a Try node.
   *
   * Go and Rust have no try statement; they reach the same nodes through
   * `throw`/`panic`, which become Raise.
   */
  const parseTry = (): Stmt | null => {
    const start = c.i;
    if (!c.is("try")) return null;
    c.next();
    if (!c.is("{")) {
      c.i = start;
      return null;
    }
    const body = parseBlockBraces();
    let catchName = "";
    let catchType = "";
    let catchBody: Stmt[] = [];
    let finallyBody: Stmt[] = [];

    if (c.is("catch")) {
      c.next();
      if (c.is("(")) {
        c.next();
        const clause: Token[] = [];
        let depth = 0;
        while (c.peek()) {
          const tk = c.next()!;
          if (tk.v === "(") depth++;
          else if (tk.v === ")") {
            if (depth === 0) break;
            depth--;
          }
          clause.push(tk);
        }
        const names = cParamNames(clause);
        catchName = names[0] ?? "";
        const types = clause.filter(
          (tk) => tk.t === "id" && tk.v !== catchName && !/^(const|final|ref|out)$/.test(tk.v),
        );
        catchType = types.length ? types[types.length - 1].v : "";
      }
      if (!c.is("{")) {
        c.i = start;
        return null;
      }
      catchBody = parseBlockBraces();
    }
    if (c.is("finally")) {
      c.next();
      finallyBody = parseBlockBraces();
    }
    if (!catchBody.length && !finallyBody.length) {
      c.i = start;
      return null;
    }
    return {
      k: "try",
      body,
      // Reaching here means the tokenizer saw a catch clause, even an empty one.
      hasCatch: Boolean(catchType || catchName || catchBody.length),
      catchName,
      catchType,
      catchBody,
      finallyBody,
    };
  };

  const parseStatement = (): Stmt | Stmt[] | null => {
    const tk = c.peek();
    if (!tk) return null;
    if (tk.v === ";") {
      c.next();
      return null;
    }
    if (tk.t === "id") {
      if (tk.v === "break" || tk.v === "continue") {
        c.next();
        eatSemi();
        return { k: tk.v as "break" | "continue" };
      }
      if (tk.v === "if") return parseIf();
      if (tk.v === "try") {
        const parsed = parseTry();
        if (parsed) return parsed;
      }
      if (tk.v === "throw") {
        c.next();
        const thrown = c.is(";") ? undefined : parseExpr(c);
        eatSemi();
        return { k: "raise", value: thrown ? thrownValue(thrown) : undefined };
      }
      if (tk.v === "switch") {
        const lowered = parseSwitch();
        if (lowered) return lowered;
      }
      const declaration = parseDeclaration();
      if (declaration) return declaration;
      if (tk.v === "while" || tk.v === "for" || tk.v === "do" || tk.v === "foreach") {
        return parseLoop(tk.v === "foreach" ? "for" : tk.v);
      }
      if (tk.v === "return") {
        c.next();
        const value = c.is(";") ? undefined : parseExpr(c);
        eatSemi();
        return { k: "return", value };
      }
      const printed = parsePrintable();
      if (printed) return printed;
    }
    const simple = parseSimple();
    // Go's `panic(v)` and Rust's `panic!(v)` are their `raise`.
    if (simple.k === "expr" && simple.value.k === "call" && /^panic!?$/.test(simple.value.fn)) {
      return { k: "raise", value: simple.value.args[0] };
    }
    return simple;
  };

  const parseStatements = (): Stmt[] => {
    const out: Stmt[] = [];
    while (c.peek() && !c.is("}")) {
      // A comment between statements is a statement of its own here.
      const comment = c.peek();
      if (comment?.t === "comment") {
        c.next();
        out.push({ k: "comment", text: comment.v });
        continue;
      }
      const stmt = parseStatement();
      if (Array.isArray(stmt)) out.push(...stmt);
      else if (stmt) out.push(stmt);
      else if (!c.peek()) break;
    }
    return out;
  };

  /** Find `name(…) {` at the top level and parse it as a function. */
  const tryFunction = ():
    | { name: string; body: Stmt[]; params: string[] }
    | "consumed"
    | null => {
    const toks = c.toks;
    const start = c.i;
    let depth = 0;
    let closeParen = -1;
    let j = start;
    for (; j < toks.length; j++) {
      const v = toks[j].v;
      if (v === "(") depth++;
      else if (v === ")") {
        depth--;
        if (depth === 0) closeParen = j;
      } else if (v === "{" && depth === 0) break;
      else if ((v === ";" || v === "}") && depth === 0) return null;
    }
    if (j >= toks.length || closeParen < start || j - closeParen > 8) return null;

    // A colon after the parameter list is a return type (`): boolean {`,
    // `) : Result {`), so it is allowed as long as what follows reads as a type.
    // A labelled statement (`label: x = 1`) does not, and stays out.
    for (let m = closeParen + 1; m < j; m++) {
      if (toks[m].v !== ":") continue;
      for (let n = m + 1; n < j; n++) {
        const v = toks[n].v;
        const typeLike =
          toks[n].t === "id" || /^(\[|\]|<|>|\.|,|\?|\||&|:)$/.test(v);
        if (!typeLike) return null;
      }
    }

    let k = closeParen;
    while (k >= start && toks[k].v !== "(") k--;
    // Step back over a type parameter list: `func Map[K any](…)`, `fn map<T>(…)`.
    while (k - 1 >= start && (toks[k - 1].v === "]" || toks[k - 1].v === ">")) {
      const closer = toks[k - 1].v;
      const opener = closer === "]" ? "[" : "<";
      let depthInType = 0;
      let m = k - 1;
      for (; m >= start; m--) {
        if (toks[m].v === closer) depthInType += 1;
        else if (toks[m].v === opener) {
          depthInType -= 1;
          if (depthInType === 0) break;
        }
      }
      if (m <= start) return null;
      k = m;
    }
    const nameTok = toks[k - 1];
    if (!nameTok || nameTok.t !== "id") return null;
    // `if (…) {`, `catch (Exception e) {` and friends are statements, not functions.
    if (/^(if|while|for|foreach|switch|catch|using|lock|do|else|return)$/.test(nameTok.v)) {
      return null;
    }

    const params = cParamNames(toks.slice(k + 1, closeParen));

    // Runtime helpers never belong on the canvas: skip their body wholesale
    // instead of parsing it, which also keeps the cursor aligned.
    if (/^(studio|Studio|__|_)/.test(nameTok.v)) {
      c.i = j;
      let braces = 0;
      while (c.peek()) {
        const v = c.next()!.v;
        if (v === "{") braces++;
        else if (v === "}") {
          braces--;
          if (braces === 0) break;
        }
      }
      return "consumed";
    }

    c.i = j + 1;
    const body = parseStatements();
    if (c.is("}")) c.next();

    return { name: nameTok.v, body, params };
  };

  /** Route a parsed function: skip runtime helpers, inline main, define the rest. */
  const pushFunction = (list: Stmt[], name: string, body: Stmt[], params: string[] = []) => {
    if (/^(studio|Studio|__|_)/.test(name)) return;
    if (name === "main" || name === "Main") {
      // C++/Go end main with `return 0`, which DimensionalCoder does not model.
      const trimmed = [...body];
      const last = trimmed[trimmed.length - 1];
      if (last && last.k === "return" && (!last.value || last.value.k === "num")) {
        trimmed.pop();
      }
      list.push(...trimmed);
      return;
    }
    list.push({ k: "func", name, body, params });
  };

  const statements: Stmt[] = [];

  // Preprocessor lines have no tokens, so record them before the parse walk.
  for (const line of sourceLines) {
    const text = line.trim();
    if (/^#\s*(include|define|pragma|require)\b/.test(text)) statements.push({ k: "import", text });
  }

  while (c.peek()) {
    const tk = c.peek()!;
    if (tk.t === "id" && SKIP_TOP.has(tk.v)) {
      const lineText = sourceLine(tk.line);
      c.next();
      if (c.is("(")) {
        // Go/Rust grouped imports: import ( "fmt" … )
        let depth = 0;
        while (c.peek()) {
          const v = c.next()!.v;
          if (v === "(") depth++;
          if (v === ")") {
            depth--;
            if (depth === 0) break;
          }
        }
      } else {
        while (c.peek() && c.peek()!.v !== ";" && c.peek()!.line === tk.line) c.next();
      }
      if (c.is(";")) c.next();
      if (lineText) statements.push({ k: "import", text: lineText });
      continue;
    }
    // Java/C# type modifiers before a class or method.
    if (
      tk.t === "id" &&
      /^(public|private|protected|final|abstract|default|sealed|synchronized)$/.test(tk.v)
    ) {
      c.next();
      continue;
    }
    if (tk.t === "id" && tk.v === "template") {
      c.next();
      skipGenerics(c);
      continue;
    }
    // `func (inv *Inventory) Add(…)`: a method acts on its receiver, so it cannot
    // become a free function without changing what it works on. The declaration
    // stays as source, where it still compiles and still runs.
    if (tk.t === "id" && tk.v === "func" && c.is("(", 1)) {
      const line = tk.line;
      c.next();
      while (c.peek() && !c.is("{")) c.next();
      skipBracedBlock();
      const closeLine = c.toks[Math.max(c.i - 1, 0)]?.line ?? line;
      statements.push({
        k: "raw",
        text: sourceLines.slice(line - 1, closeLine).join("\n"),
        line,
      });
      continue;
    }
    if (tk.t === "id" && /^(class|struct|impl|mod)$/.test(tk.v)) {
      const declStart = c.i;
      // The type's own name, so a constructor can be told from a method.
      let typeName = "";
      for (let scan = c.i + 1; scan < c.toks.length && c.toks[scan].line <= tk.line + 3; scan++) {
        if (c.toks[scan].t === "id") {
          typeName = c.toks[scan].v;
          break;
        }
        if (c.toks[scan].v === "{") break;
      }
      // A runtime helper type is written by the generator whenever a node needs
      // it, so the copy in the source is skipped rather than imported twice.
      if (/^(studio|Studio)/.test(typeName)) {
        while (c.peek() && !c.is("{")) c.next();
        skipBracedBlock();
        eatSemi();
        continue;
      }
      while (c.peek() && !c.is("{")) c.next();
      if (c.is("{")) {
        c.next();
        // Methods are top-level items in DimensionalCoder; data is not. A type
        // that carries a field, a property, a constructor or a nested type cannot
        // be split without losing it, so the whole declaration stays as source.
        const before = statements.length;
        let keepWhole = false;
        while (c.peek() && !c.is("}")) {
          const fn = tryFunction();
          if (fn === "consumed") continue;
          if (fn) {
            if (!typeName || fn.name === typeName) {
              keepWhole = true;
              break;
            }
            pushFunction(statements, fn.name, fn.body, fn.params);
            continue;
          }
          keepWhole = true;
          break;
        }
        if (keepWhole || statements.length === before) {
          statements.length = before;
          c.i = declStart;
          const whole = parseDeclaration();
          if (whole) statements.push(whole);
          else skipBracedBlock();
          continue;
        }
        if (c.is("}")) c.next();
        eatSemi();
        continue;
      }
      continue;
    }
    if (tk.t === "punc" && tk.v === "}") {
      c.next();
      continue;
    }

    // A comment between top-level items is a statement of its own.
    if (tk.t === "comment") {
      c.next();
      statements.push({ k: "comment", text: tk.v });
      continue;
    }

    const fn = tryFunction();
    if (fn === "consumed") continue;
    if (fn) {
      pushFunction(statements, fn.name, fn.body, fn.params);
      continue;
    }

    const stmt = parseStatement();
    if (Array.isArray(stmt)) statements.push(...stmt);
    else if (stmt) statements.push(stmt);
    else if (!c.peek()) break;
  }

  return { statements, warnings };
}

/* ------------------------------------------------------------------ */
/* Language detection                                                  */
/* ------------------------------------------------------------------ */

export function detectLanguage(fileName: string, text: string): LanguageId | null {
  const ext = fileName.toLowerCase().split(".").pop() ?? "";
  const byExt: Record<string, LanguageId> = {
    py: "python",
    cpp: "cpp",
    cc: "cpp",
    cxx: "cpp",
    hpp: "cpp",
    h: "cpp",
    cs: "csharp",
    go: "go",
    rs: "rust",
    java: "java",
    sql: "sql",
    js: "javascript",
    mjs: "javascript",
    ts: "typescript",
    php: "php",
    rb: "ruby",
    dart: "dart",
    ps1: "powershell",
    sh: "bash",
    c: "c",
    zig: "zig",
    lisp: "lisp",
    lsp: "lisp",
    swift: "swift",
    hlsl: "hlsl",
    css: "css",
    rpgle: "rpg",
    lean: "lean",
    lua: "lua",
    pl: "perl",
    pm: "perl",
    jl: "julia",
    pas: "pascal",
    pp: "pascal",
    s: "asm",
    asm: "asm",
  };
  if (byExt[ext]) return byExt[ext];
  if (/^\s*import java\.|System\.out\.println|public\s+class\s+\w+/m.test(text)) return "java";
  if (/^\s*(SELECT|INSERT INTO|DO \$\$|CREATE (TABLE|FUNCTION|OR REPLACE))/im.test(text)) return "sql";
  if (/^\s*(def |import |from |print\()/m.test(text)) return "python";
  if (/^\s*(local function|function\s+\w+\s*\()/m.test(text) && /\bend\b/.test(text)) return "lua";
  if (/\bsub\s+\w+\s*\{|^\s*use\s+strict;/m.test(text)) return "perl";
  if (/^\s*(program|unit)\s+\w+;/im.test(text) && /\bbegin\b/i.test(text)) return "pascal";
  if (/^\s*function\s+\w+\s*\(.*\)\s*$/m.test(text) && /\bend\b/.test(text)) return "julia";
  if (/package main|\bfmt\./.test(text)) return "go";
  if (/fn main|println!|let mut/.test(text)) return "rust";
  if (/Console\.WriteLine|using System/.test(text)) return "csharp";
  if (/#include|std::cout|int main/.test(text)) return "cpp";
  return null;
}

export function parseSource(text: string, language: LanguageId): SourceParse {
  if (language === "python") {
    return parsePython(text);
  }
  if (language === "asm" && !/^\s*[A-Za-z_][\w.]*:/m.test(text)) {
    return {
      statements: [{ k: "raw", text, line: 1 }],
      warnings: [
        "Assembly has no structural importer: the file arrived as one Raw Code node, so it can still be edited and regenerated, but no pins were rebuilt.",
      ],
      engine: "raw fallback",
    };
  }
  if (language === "sql") {
    return parseSql(text);
  }
  // Targets whose blocks end with a keyword (or that carry sigils) have their
  // own statement grammar; the C-like tokenizer cannot see where they close.
  if (language === "lua") return parseLua(text);
  if (language === "pascal") return parsePascal(text);
  if (language === "julia") return parseJulia(text);
  if (language === "perl") return parsePerl(text);
  return parseCLike(text);
}

/**
 * The import path the app uses.
 *
 * Python is handed to CPython's own `ast` module (through the desktop bridge to
 * `scripts/ast_parser.py`) because a real grammar beats an indentation scan;
 * every other target uses the tokenizer-based parser below. Total and never
 * throws: a missing interpreter or a syntax error falls back to the built-in
 * parser with a note explaining which engine produced the graph.
 */
export async function parseSourceAsync(
  text: string,
  language: LanguageId,
): Promise<SourceParse> {
  if (language !== "python") {
    const parsed = parseSource(text, language);
    return {
      ...parsed,
      engine: parsed.engine ?? (language === "sql" ? "PL/pgSQL parser" : "built-in parser"),
    };
  }

  const attempt = await parsePythonWithAst(text);
  if (attempt.kind === "ok") {
    return {
      statements: attempt.statements,
      warnings: attempt.warnings,
      engine: attempt.engineLabel,
    };
  }

  const fallback = parsePython(text);
  const note =
    attempt.kind === "error"
      ? `CPython's ast module rejected this file (${attempt.reason}), so the built-in parser was used instead.`
      : `CPython's ast module was unavailable (${attempt.reason}), so the built-in parser was used instead.`;
  return {
    ...fallback,
    warnings: [note, ...fallback.warnings],
    engine: "built-in parser",
  };
}
