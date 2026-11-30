import type { Expr, SourceParse, Stmt } from "./parse";

/**
 * PostgreSQL / PL/pgSQL importer.
 *
 * The SQL target writes one `DO` block, or a set of `CREATE FUNCTION`
 * statements followed by a `DO` block. This parser reads that shape back:
 * declarations, assignments, IF/ELSIF/ELSE, WHILE, FOREACH, integer FOR loops,
 * EXIT/CONTINUE, RETURN, RAISE, PERFORM, nested blocks and EXCEPTION handlers
 * become graph statements again. SQL that has no node (SELECT, INSERT, DDL,
 * GET DIAGNOSTICS, …) is kept verbatim as a Raw Code node, and the generator
 * hoists those statements to file scope so they stay valid SQL.
 */

interface Tok {
  t: "id" | "num" | "str" | "op" | "punc" | "dollar" | "comment";
  v: string;
  line: number;
}

const OP2 = [":=", "::", "<>", "!=", "<=", ">=", "||", "<<", ">>", "->>", "->", "=>", ".."];

function tokenizeSql(text: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  let line = 1;

  while (i < text.length) {
    const ch = text[i];
    if (ch === "\n") {
      line += 1;
      i += 1;
      continue;
    }
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    if (ch === "-" && text[i + 1] === "-") {
      let value = "";
      i += 2;
      while (i < text.length && text[i] !== "\n") value += text[i++];
      out.push({ t: "comment", v: value.trim(), line });
      continue;
    }
    if (ch === "/" && text[i + 1] === "*") {
      let value = "";
      const start = line;
      i += 2;
      while (i < text.length && !(text[i] === "*" && text[i + 1] === "/")) {
        if (text[i] === "\n") line += 1;
        value += text[i++];
      }
      i += 2;
      out.push({ t: "comment", v: value.replace(/\s+/g, " ").trim(), line: start });
      continue;
    }
    // E'…' strings understand backslash escapes; plain '…' only doubles ''.
    const escapes = (ch === "E" || ch === "e") && text[i + 1] === "'";
    if (ch === "'" || escapes) {
      if (escapes) i += 1;
      let value = "";
      const start = line;
      i += 1;
      while (i < text.length) {
        if (escapes && text[i] === "\\" && i + 1 < text.length) {
          const esc = text[i + 1];
          value += esc === "n" ? "\n" : esc === "t" ? "\t" : esc;
          i += 2;
          continue;
        }
        if (text[i] === "'") {
          if (text[i + 1] === "'") {
            value += "'";
            i += 2;
            continue;
          }
          i += 1;
          break;
        }
        if (text[i] === "\n") line += 1;
        value += text[i++];
      }
      out.push({ t: "str", v: value, line: start });
      continue;
    }
    if (ch === '"') {
      let value = "";
      const start = line;
      i += 1;
      while (i < text.length && text[i] !== '"') {
        if (text[i] === "\n") line += 1;
        value += text[i++];
      }
      i += 1;
      out.push({ t: "id", v: value, line: start });
      continue;
    }
    if (ch === "$") {
      const tag = /^\$([A-Za-z_][A-Za-z0-9_]*)?\$/.exec(text.slice(i));
      if (tag) {
        const end = text.indexOf(tag[0], i + tag[0].length);
        if (end >= 0) {
          const body = text.slice(i + tag[0].length, end);
          out.push({ t: "dollar", v: body, line });
          line += (body.match(/\n/g) ?? []).length;
          i = end + tag[0].length;
          continue;
        }
      }
    }
    if (/[0-9]/.test(ch) || (ch === "." && /[0-9]/.test(text[i + 1] ?? ""))) {
      let value = "";
      while (i < text.length && /[0-9]/.test(text[i])) value += text[i++];
      if (text[i] === "." && /[0-9]/.test(text[i + 1] ?? "")) {
        value += ".";
        i += 1;
        while (i < text.length && /[0-9]/.test(text[i])) value += text[i++];
      }
      out.push({ t: "num", v: value, line });
      continue;
    }
    if (/[A-Za-z_]/.test(ch)) {
      let value = "";
      while (i < text.length && /[A-Za-z0-9_$]/.test(text[i])) value += text[i++];
      out.push({ t: "id", v: value, line });
      continue;
    }
    const two = text.slice(i, i + 2);
    if (OP2.includes(two)) {
      out.push({ t: "op", v: two, line });
      i += 2;
      continue;
    }
    if ("()[],;.".includes(ch)) {
      out.push({ t: "punc", v: ch, line });
      i += 1;
      continue;
    }
    if ("+-*/%=<>!&|#^~".includes(ch)) {
      out.push({ t: "op", v: ch, line });
      i += 1;
      continue;
    }
    // Unknown character: keep parsing rather than losing the whole file.
    i += 1;
  }
  return out;
}

const tokenText = (tk: Tok): string =>
  tk.t === "str"
    ? `'${tk.v.replace(/'/g, "''")}'`
    : tk.t === "dollar"
      ? `$$${tk.v}$$`
      : tk.v;

const tidy = (text: string): string =>
  text
    .replace(/\s+/g, " ")
    .replace(/\s*::\s*/g, "::")
    .replace(/\s*([,;)\]])/g, "$1")
    .replace(/([([{])\s+/g, "$1")
    .replace(/([A-Za-z0-9_)\]])\s+\(/g, "$1(")
    .replace(/\b(WHEN|THEN|ELSE|AND|OR|NOT|IN|ON|BY|VALUES|SET)\s*\(/gi, "$1 (")
    .replace(/\s*\.\s*/g, ".")
    .trim();

/** A type as PostgreSQL writes it: `bigint[]`, not `bigint []`. */
const tidyType = (text: string): string =>
  tidy(text)
    .replace(/\s+\[/g, "[")
    .replace(/\[\s*\]/g, "[]");

/** A short source form of an expression, used for loop headers. */
function exprText(e: Expr): string {
  switch (e.k) {
    case "num":
      return e.v;
    case "str":
      return `'${e.v.replace(/'/g, "''")}'`;
    case "bool":
      return e.v === "true" ? "TRUE" : "FALSE";
    case "none":
      return "NULL";
    case "var":
      return e.name;
    case "list":
      return `ARRAY[${e.items.map(exprText).join(", ")}]`;
    case "object":
      return `jsonb_build_object(${e.entries
        .map((entry) => `'${entry.key.replace(/'/g, "''")}', ${exprText(entry.value)}`)
        .join(", ")})`;
    case "bin":
      return `(${exprText(e.a)} ${e.op} ${exprText(e.b)})`;
    case "un":
      return `(${e.op === "not" ? "NOT " : "-"}${exprText(e.a)})`;
    case "index":
      return `${exprText(e.obj)}[${exprText(e.idx)}]`;
    case "call":
      if (e.fn === "value.property" && e.fields?.name) {
        return `${exprText(e.args[0])}.${e.fields.name}`;
      }
      return `${e.fn}(${e.args.map(exprText).join(", ")})`;
    case "regex":
      return `'${e.pattern.replace(/'/g, "''")}'`;
    default:
      return e.text;
  }
}

/** Split on top-level commas, ignoring parentheses, brackets and strings. */
function splitTop(text: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let quote: string | null = null;
  let current = "";
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quote) {
      current += ch;
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === "'" || ch === '"') {
      quote = ch;
      current += ch;
      continue;
    }
    if (ch === "(" || ch === "[") depth += 1;
    else if (ch === ")" || ch === "]") depth -= 1;
    if (ch === "," && depth === 0) {
      parts.push(current.trim());
      current = "";
      continue;
    }
    current += ch;
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

const PREC: Record<string, number> = {
  or: 1,
  and: 2,
  "==": 3,
  "!=": 3,
  "<": 3,
  "<=": 3,
  ">": 3,
  ">=": 3,
  "||": 4,
  "|": 5,
  "#": 6,
  "&": 7,
  "<<": 8,
  ">>": 8,
  "+": 9,
  "-": 9,
  "*": 10,
  "/": 10,
  "%": 10,
  "^": 11,
};

const STOP_WORDS = new Set(["END", "ELSE", "ELSIF", "WHEN", "THEN", "LOOP"]);

class SqlParser {
  private toks: Tok[];
  private i = 0;
  warnings: string[] = [];
  private declared = new Set<string>();
  /** Nesting depth of EXCEPTION handlers, so a bare RAISE re-throws there. */
  private handlerDepth = 0;
  /** Block nesting, so raw SQL from inside a body is never hoisted. */
  private blockDepth = 0;

  constructor(tokens: Tok[]) {
    this.toks = tokens;
  }

  /* ---------------- token helpers ---------------- */

  private peek(offset = 0): Tok | undefined {
    return this.toks[this.i + offset];
  }

  private next(): Tok | undefined {
    return this.toks[this.i++];
  }

  private is(value: string, offset = 0): boolean {
    const tk = this.peek(offset);
    return !!tk && (tk.v === value || (tk.t === "id" && tk.v.toUpperCase() === value));
  }

  private isKw(value: string, offset = 0): boolean {
    const tk = this.peek(offset);
    return !!tk && tk.t === "id" && tk.v.toUpperCase() === value;
  }

  private accept(value: string): boolean {
    if (this.is(value)) {
      this.next();
      return true;
    }
    return false;
  }

  private expect(value: string) {
    if (!this.accept(value)) this.fail(`Expected ${value}`);
  }

  private expectKw(value: string) {
    if (!this.isKw(value)) this.fail(`Expected ${value}`);
    this.next();
  }

  private fail(message: string): never {
    const line = this.peek()?.line ?? 0;
    throw new Error(`${message} near line ${line}.`);
  }

  private warn(message: string) {
    this.warnings.push(message);
  }

  /* ---------------- statements ---------------- */

  private parseStatements(stop: (tk: Tok | undefined) => boolean): Stmt[] {
    const stmts: Stmt[] = [];
    while (this.peek()) {
      const tk = this.peek();
      if (!tk) break;
      if (tk.t === "punc" && tk.v === ";") {
        this.next();
        continue;
      }
      if (tk.t === "comment") {
        stmts.push({ k: "comment", text: this.next()!.v });
        continue;
      }
      if (stop(tk)) break;
      const start = this.i;
      try {
        const parsed = this.parseStatement();
        if (parsed) stmts.push(...parsed);
      } catch (error) {
        this.i = start;
        const firstToken = this.peek();
        const text = this.rawUntilSemicolon();
        stmts.push(this.rawStatement(text, firstToken?.line ?? 0));
        this.warn(
          `${error instanceof Error ? error.message : "That statement"} It was kept as SQL source.`,
        );
      }
      if (this.i === start) this.i += 1;
    }
    return stmts;
  }

  private parseStatement(): Stmt[] | null {
    const tk = this.peek();
    if (!tk) return null;
    if (tk.t !== "id") return [this.parseExpressionStatement()];
    switch (tk.v.toUpperCase()) {
      case "DECLARE":
      case "BEGIN":
        return this.parseBlockBody(false);
      case "IF":
        return [this.parseIf()];
      case "WHILE":
        return [this.parseWhile()];
      case "FOREACH":
        return [this.parseForeach()];
      case "FOR":
        return [this.parseFor()];
      case "LOOP":
        return [this.parsePlainLoop()];
      case "EXIT":
        return this.parseJump("break");
      case "CONTINUE":
        return this.parseJump("continue");
      case "RETURN":
        return this.parseReturn();
      case "RAISE":
        return this.parseRaise();
      case "PERFORM":
        return [this.parsePerform()];
      default:
        return [this.parseExpressionStatement()];
    }
  }

  private rawStatement(text: string, line: number): Stmt {
    return { k: "raw", text, line, ...(this.blockDepth > 0 ? { inBlock: true } : {}) };
  }

  private parseBlockBody(inFunction: boolean): Stmt[] {
    const decls = this.isKw("DECLARE") ? this.parseDeclarations() : [];
    this.expectKw("BEGIN");
    this.blockDepth += 1;
    const body = this.parseStatements(
      (tk) => !tk || (tk.t === "id" && ["END", "EXCEPTION"].includes(tk.v.toUpperCase())),
    );
    let statements = [...decls, ...body];

    if (this.isKw("EXCEPTION")) {
      this.next();
      this.handlerDepth += 1;
      const clauses: { cond: string; body: Stmt[] }[] = [];
      while (this.isKw("WHEN")) {
        this.next();
        const cond: Tok[] = [];
        while (this.peek() && !this.isKw("THEN")) cond.push(this.next()!);
        this.expectKw("THEN");
        const handlerBody = this.parseStatements(
          (tk) => !tk || (tk.t === "id" && ["WHEN", "END"].includes(tk.v.toUpperCase())),
        );
        clauses.push({ cond: tidy(cond.map(tokenText).join(" ")), body: handlerBody });
        if (clauses.length > 1) {
          this.warn("A Try node carries one handler; later WHEN clauses were dropped.");
        }
      }
      this.handlerDepth = Math.max(0, this.handlerDepth - 1);
      this.blockDepth -= 1;
      this.expectKw("END");
      this.accept(";");

      const clause = clauses[0];
      if (!clause) return statements;
      let catchName = "";
      let catchBody = clause.body;
      const first = catchBody[0];
      if (
        first?.k === "declare" &&
        first.value.k === "var" &&
        first.value.name.toUpperCase() === "SQLERRM"
      ) {
        catchName = first.name;
        catchBody = catchBody.slice(1);
      }
      const catchType = clause.cond.toUpperCase() === "OTHERS" ? "" : clause.cond;
      statements = [
        {
          k: "try",
          body: statements,
          hasCatch: true,
          catchName,
          catchType,
          catchBody,
          finallyBody: [],
        },
      ];
      return statements;
    }

    this.expectKw("END");
    this.accept(";");
    this.blockDepth -= 1;
    if (inFunction && !statements.length) {
      this.warn("That function has an empty body.");
    }
    return statements;
  }

  private parseDeclarations(): Stmt[] {
    this.expectKw("DECLARE");
    const stmts: Stmt[] = [];
    while (this.peek() && !this.isKw("BEGIN")) {
      if (this.peek()!.t === "comment") {
        this.next();
        continue;
      }
      const nameTok = this.next();
      if (!nameTok || nameTok.t !== "id") this.fail("Expected a variable name");
      const name = nameTok.v;
      const typeToks: Tok[] = [];
      let value: Expr | undefined;
      while (this.peek() && !this.is(";")) {
        if (this.is(":=") || this.is("DEFAULT")) {
          this.next();
          value = this.parseExpression();
          break;
        }
        typeToks.push(this.next()!);
      }
      this.accept(";");
      this.declared.add(name);
      const type = tidyType(typeToks.map(tokenText).join(" "));
      stmts.push({
        k: "declare",
        name,
        value: value ?? { k: "none" },
        ...(type ? { type } : {}),
      });
    }
    return stmts;
  }

  private parseIf(): Stmt {
    this.expectKw("IF");
    const cond = this.parseExpression();
    this.expectKw("THEN");
    const then = this.parseStatements(
      (tk) => !tk || (tk.t === "id" && ["ELSIF", "ELSE", "END"].includes(tk.v.toUpperCase())),
    );
    let otherwise: Stmt[] = [];
    if (this.isKw("ELSIF")) {
      otherwise = [this.parseElsif()];
    } else if (this.isKw("ELSE")) {
      this.next();
      otherwise = this.parseStatements((tk) => !tk || (tk.t === "id" && tk.v.toUpperCase() === "END"));
    }
    this.expectKw("END");
    this.expectKw("IF");
    this.accept(";");
    return { k: "if", cond, then, else: otherwise };
  }

  private parseElsif(): Stmt {
    this.expectKw("ELSIF");
    const cond = this.parseExpression();
    this.expectKw("THEN");
    const then = this.parseStatements(
      (tk) => !tk || (tk.t === "id" && ["ELSIF", "ELSE", "END"].includes(tk.v.toUpperCase())),
    );
    let otherwise: Stmt[] = [];
    if (this.isKw("ELSIF")) {
      otherwise = [this.parseElsif()];
    } else if (this.isKw("ELSE")) {
      this.next();
      otherwise = this.parseStatements((tk) => !tk || (tk.t === "id" && tk.v.toUpperCase() === "END"));
    }
    return { k: "if", cond, then, else: otherwise };
  }

  private parseWhile(): Stmt {
    this.expectKw("WHILE");
    const cond = this.parseExpression();
    this.expectKw("LOOP");
    const body = this.parseStatements((tk) => !tk || (tk.t === "id" && tk.v.toUpperCase() === "END"));
    this.expectKw("END");
    this.expectKw("LOOP");
    this.accept(";");
    return { k: "while", cond, body };
  }

  private parseForeach(): Stmt {
    this.expectKw("FOREACH");
    const nameTok = this.next();
    if (!nameTok || nameTok.t !== "id") this.fail("Expected a loop variable");
    this.expectKw("IN");
    this.expectKw("ARRAY");
    const iterable = this.parseExpression();
    this.expectKw("LOOP");
    const body = this.parseStatements((tk) => !tk || (tk.t === "id" && tk.v.toUpperCase() === "END"));
    this.expectKw("END");
    this.expectKw("LOOP");
    this.accept(";");
    return {
      k: "foreach",
      header: `${nameTok.v} in ${exprText(iterable)}`,
      target: nameTok.v,
      iterable,
      body,
    };
  }

  private parseFor(): Stmt {
    this.expectKw("FOR");
    const nameTok = this.next();
    if (!nameTok || nameTok.t !== "id") this.fail("Expected a loop variable");
    this.expectKw("IN");
    if (this.isKw("REVERSE")) this.fail("REVERSE FOR loops are not modelled");
    const from = this.parseExpression();
    if (!this.is("..")) this.fail("FOR … IN SELECT is not a graph loop");
    this.next();
    const to = this.parseExpression();
    this.expectKw("LOOP");
    const body = this.parseStatements((tk) => !tk || (tk.t === "id" && tk.v.toUpperCase() === "END"));
    this.expectKw("END");
    this.expectKw("LOOP");
    this.accept(";");
    const inclusive = { k: "bin", op: "+", a: to, b: { k: "num", v: "1" } } as Expr;
    return {
      k: "foreach",
      header: `${nameTok.v} in range(${exprText(from)}, (${exprText(to)}) + 1)`,
      target: nameTok.v,
      iterable: { k: "call", fn: "range", args: [from, inclusive] },
      body,
    };
  }

  private parsePlainLoop(): Stmt {
    this.expectKw("LOOP");
    const body = this.parseStatements((tk) => !tk || (tk.t === "id" && tk.v.toUpperCase() === "END"));
    this.expectKw("END");
    this.expectKw("LOOP");
    this.accept(";");
    return { k: "while", cond: { k: "bool", v: "true" }, body };
  }

  private parseJump(kind: "break" | "continue"): Stmt[] {
    this.next();
    if (this.isKw("WHEN")) {
      this.next();
      const cond = this.parseExpression();
      this.accept(";");
      return [{ k: "if", cond, then: [{ k: kind }], else: [] }];
    }
    this.accept(";");
    return [{ k: kind }];
  }

  private parseReturn(): Stmt[] {
    this.expectKw("RETURN");
    if (this.isKw("QUERY")) {
      const text = this.rawUntilSemicolon();
      this.warn("RETURN QUERY is kept as SQL source.");
      return [this.rawStatement(text, this.peek()?.line ?? 0)];
    }
    if (this.is(";")) {
      this.next();
      return [{ k: "return" }];
    }
    const value = this.parseExpression();
    this.accept(";");
    return [{ k: "return", value }];
  }

  private parseRaise(): Stmt[] {
    this.expectKw("RAISE");
    if (this.is(";")) {
      this.next();
      if (!this.handlerDepth) {
        this.warn("A bare RAISE outside a handler has nothing to re-throw.");
      }
      return [{ k: "raise" }];
    }
    const levelTok = this.next();
    const level = levelTok?.t === "id" ? levelTok.v.toUpperCase() : "";
    const formatTok = this.peek();
    if (!formatTok || formatTok.t !== "str") {
      const text = this.rawUntilSemicolon();
      this.warn("That RAISE form is kept as SQL source.");
      return [this.rawStatement(text, formatTok?.line ?? 0)];
    }
    this.next();
    const args: Expr[] = [];
    while (this.accept(",")) args.push(this.parseExpression());
    this.accept(";");

    if (level === "EXCEPTION") {
      const value =
        formatTok.v === "%" && args.length
          ? args[0]
          : ({ k: "str", v: formatTok.v } as Expr);
      return [{ k: "raise", value }];
    }
    if (level === "NOTICE" || level === "WARNING" || level === "INFO" || level === "LOG" || level === "DEBUG") {
      const value =
        formatTok.v === "%" && args.length
          ? args[0]
          : ({ k: "str", v: formatTok.v.replace(/%/g, "%%") } as Expr);
      if (formatTok.v !== "%" && args.length) {
        this.warn("A formatted RAISE message was simplified to its format text.");
      }
      return [{ k: "print", value }];
    }
    const text = this.rawUntilSemicolon();
    this.warn("That RAISE form is kept as SQL source.");
    return [this.rawStatement(text, formatTok.line)];
  }

  private parsePerform(): Stmt {
    this.expectKw("PERFORM");
    const value = this.parseExpression();
    this.accept(";");
    return { k: "expr", value };
  }

  /** Assignment, index/field write, or a statement kept as SQL source. */
  private parseExpressionStatement(): Stmt {
    // name := value / name = value
    if (this.peek()?.t === "id" && (this.is(":=", 1) || this.is("=", 1))) {
      const name = this.next()!.v;
      this.next();
      const value = this.parseExpression();
      this.accept(";");
      return this.binding(name, value);
    }

    // name[index] := value
    if (this.peek()?.t === "id" && this.is("[", 1)) {
      const start = this.i;
      const name = this.next()!.v;
      this.next();
      const index = this.parseExpression();
      this.expect("]");
      if (this.is(":=") || this.is("=")) {
        this.next();
        const value = this.parseExpression();
        this.accept(";");
        return {
          k: "setitem",
          container: { k: "var", name },
          index: this.zeroBased(index),
          value,
        };
      }
      this.i = start;
    }

    // name.field := value
    if (
      this.peek()?.t === "id" &&
      this.is(".", 1) &&
      this.peek(2)?.t === "id" &&
      (this.is(":=", 3) || this.is("=", 3))
    ) {
      const name = this.next()!.v;
      this.next();
      const field = this.next()!.v;
      this.next();
      const value = this.parseExpression();
      this.accept(";");
      return { k: "setprop", object: { k: "var", name }, name: field, value };
    }

    const text = this.rawUntilSemicolon();
    if (text) this.warn("That SQL statement has no node; it was kept as source.");
    return this.rawStatement(text, this.peek()?.line ?? 0);
  }

  private binding(name: string, value: Expr): Stmt {
    if (!this.declared.has(name)) {
      this.declared.add(name);
      return { k: "declare", name, value };
    }
    return { k: "assign", name, value };
  }

  /** PL/pgSQL arrays are 1-based; the canvas counts from 0. */
  private zeroBased(index: Expr): Expr {
    if (index.k === "num") {
      const value = Number(index.v);
      if (Number.isFinite(value)) return { k: "num", v: String(value - 1) };
    }
    if (index.k === "bin" && index.op === "+" && index.b.k === "num" && Number(index.b.v) === 1) {
      return index.a;
    }
    return { k: "bin", op: "-", a: index, b: { k: "num", v: "1" } };
  }

  /** Read to the end of a top-level statement, semicolon included. */
  private rawUntilSemicolon(): string {
    const parts: string[] = [];
    let depth = 0;
    while (this.peek()) {
      const tk = this.next()!;
      if (tk.t === "punc" && (tk.v === "(" || tk.v === "[")) depth += 1;
      if (tk.t === "punc" && (tk.v === ")" || tk.v === "]")) depth -= 1;
      parts.push(tokenText(tk));
      if (tk.t === "punc" && tk.v === ";" && depth <= 0) break;
    }
    return tidy(parts.join(" "));
  }

  /* ---------------- expressions ---------------- */

  private parseExpression(minPrec = 0): Expr {
    let left = this.parseUnary();
    for (;;) {
      const tk = this.peek();
      if (!tk) break;
      const op = this.binOpOf(tk);
      if (!op) break;
      const prec = PREC[op];
      if (prec === undefined || prec <= minPrec) break;
      this.next();
      const right = this.parseExpression(op === "^" ? prec - 1 : prec);
      left = this.makeBinary(op, left, right);
    }
    return left;
  }

  private binOpOf(tk: Tok): string | null {
    if (tk.t === "id") {
      const upper = tk.v.toUpperCase();
      if (upper === "AND") return "and";
      if (upper === "OR") return "or";
      return null;
    }
    if (tk.t !== "op") return null;
    switch (tk.v) {
      case "=":
        return "==";
      case "<>":
      case "!=":
        return "!=";
      case "<":
      case "<=":
      case ">":
      case ">=":
        return tk.v;
      case "+":
      case "-":
      case "*":
      case "/":
      case "%":
      case "||":
      case "|":
      case "&":
      case "#":
      case "<<":
      case ">>":
      case "^":
        return tk.v;
      default:
        return null;
    }
  }

  private makeBinary(op: string, a: Expr, b: Expr): Expr {
    if (op === "and" || op === "or") return { k: "bin", op, a, b };
    if (op === "==" || op === "!=" || op === "<" || op === "<=" || op === ">" || op === ">=") {
      // `position(…) - 1` is how SQL spells a zero-based indexOf.
      if (op === "==" && a.k === "call" && a.fn === "value.property") {
        return { k: "bin", op, a, b };
      }
      return { k: "bin", op, a, b };
    }
    if (op === "-" && a.k === "call" && a.fn === "str.indexOf" && b.k === "num" && b.v === "1") {
      return a;
    }
    // The SQL emitters write membership and search as comparisons/subqueries.
    if (op === "==" && b.k === "call" && b.fn.toUpperCase() === "ANY" && b.args.length === 1) {
      return { k: "call", fn: "list.contains", args: [b.args[0], a] };
    }
    if (
      op === ">" &&
      b.k === "num" &&
      b.v === "0" &&
      a.k === "call" &&
      a.fn === "str.indexOf" &&
      a.args.length === 2
    ) {
      return { k: "call", fn: "str.contains", args: [a.args[0], a.args[1]] };
    }
    if (op === "||") return { k: "call", fn: "str.concat", args: [a, b] };
    if (op === "#") return { k: "call", fn: "math.bitXor", args: [a, b] };
    if (op === "&") return { k: "call", fn: "math.bitAnd", args: [a, b] };
    if (op === "|") return { k: "call", fn: "math.bitOr", args: [a, b] };
    if (op === "<<") return { k: "call", fn: "math.shiftLeft", args: [a, b] };
    if (op === ">>") return { k: "call", fn: "math.shiftRight", args: [a, b] };
    if (op === "^") return { k: "call", fn: "math.pow", args: [a, b] };
    return { k: "bin", op, a, b };
  }

  private parseUnary(): Expr {
    const tk = this.peek();
    if (tk?.t === "op" && (tk.v === "-" || tk.v === "+")) {
      this.next();
      const operand = this.parseUnary();
      return tk.v === "-" ? { k: "un", op: "-", a: operand } : operand;
    }
    if (this.isKw("NOT")) {
      this.next();
      return { k: "un", op: "not", a: this.parseUnary() };
    }
    return this.parsePostfix(this.parsePrimary());
  }

  private parsePostfix(start: Expr): Expr {
    let left = start;
    for (;;) {
      if (this.is("[")) {
        this.next();
        const idx = this.parseExpression();
        this.expect("]");
        // SQL arrays count from 1; the canvas counts from 0.
        left = { k: "index", obj: left, idx: this.zeroBased(idx) };
        continue;
      }
      if (this.is("::")) {
        this.next();
        const typeToks: Tok[] = [];
        while (this.peek() && (this.peek()!.t === "id" || this.is("[") || this.is("]"))) {
          typeToks.push(this.next()!);
        }
        const type = typeToks.map(tokenText).join("").toLowerCase();
        // A cast is normally what the target adds for its own types, so it is
        // transparent. `::text` is how To Text is written, so keep that node.
        if (type === "text" && !(left.k === "call" && left.fn === "str.toText")) {
          left = { k: "call", fn: "str.toText", args: [left] };
        }
        continue;
      }
      break;
    }
    return left;
  }

  private parsePrimary(): Expr {
    const tk = this.peek();
    if (!tk) return { k: "raw", text: "" };
    if (tk.t === "num") {
      this.next();
      return { k: "num", v: tk.v };
    }
    if (tk.t === "str") {
      this.next();
      return { k: "str", v: tk.v };
    }
    if (tk.t === "punc" && tk.v === "(") {
      const inner = this.peek(1);
      if (inner?.t === "id" && ["SELECT", "WITH", "VALUES"].includes(inner.v.toUpperCase())) {
        this.fail("Subqueries are not modelled");
      }
      this.next();
      const value = this.parseExpression();
      this.expect(")");
      return value;
    }
    if (tk.t !== "id") {
      this.next();
      return { k: "raw", text: tokenText(tk) };
    }

    const upper = tk.v.toUpperCase();
    if (upper === "NULL") {
      this.next();
      return { k: "none" };
    }
    if (upper === "TRUE" || upper === "FALSE") {
      this.next();
      return { k: "bool", v: upper === "TRUE" ? "true" : "false" };
    }
    if (upper === "ARRAY" && this.is("[", 1)) {
      this.next();
      this.next();
      const items: Expr[] = [];
      while (this.peek() && !this.is("]")) {
        items.push(this.parseExpression());
        if (!this.accept(",")) break;
      }
      this.expect("]");
      return { k: "list", items };
    }
    if (upper === "CASE") {
      return this.parseCase();
    }

    const parts: string[] = [this.next()!.v];
    while (this.is(".") && this.peek(1)?.t === "id") {
      this.next();
      parts.push(this.next()!.v);
    }
    const path = parts.join(".");

    if (this.is("(")) {
      const name = path.toLowerCase();
      if (name === "cast") {
        this.next();
        const value = this.parseExpression();
        this.expectKw("AS");
        const typeToks: Tok[] = [];
        while (this.peek() && !this.is(")")) typeToks.push(this.next()!);
        this.expect(")");
        const type = tidy(typeToks.map(tokenText).join(" ")).toLowerCase();
        return type === "text" ? { k: "call", fn: "str.toText", args: [value] } : value;
      }
      if (name === "position") {
        this.next();
        const needle = this.parseExpression();
        this.expectKw("IN");
        const haystack = this.parseExpression();
        this.expect(")");
        return { k: "call", fn: "str.indexOf", args: [haystack, needle] };
      }
      if (name === "array" && this.peek(1)?.t === "id" && this.isKw("SELECT", 1)) {
        this.next();
        const body = this.collectBalanced();
        this.expect(")");
        const sort = /^SELECT x FROM unnest\((.+)\) AS x ORDER BY x$/i.exec(body);
        if (sort) return { k: "call", fn: "list.sort", args: [this.textExpr(sort[1])] };
        const reverse = /^SELECT x FROM unnest\((.+)\) WITH ORDINALITY AS t\(x, n\) ORDER BY n DESC$/i.exec(body);
        if (reverse) return { k: "call", fn: "list.reverse", args: [this.textExpr(reverse[1])] };
        this.fail("ARRAY subqueries are not modelled");
      }
      if (name === "coalesce" && this.peek(1)?.t === "punc" && this.peek(1)?.v === "(") {
        const save = this.i;
        this.next();
        this.next();
        if (this.isKw("SELECT")) {
          const body = this.collectBalanced();
          this.expect(")");
          this.expect(",");
          this.parseExpression();
          this.expect(")");
          const sum = /^SELECT sum\(x\)::bigint FROM unnest\((.+)\) AS x$/i.exec(body);
          if (sum) return { k: "call", fn: "list.sum", args: [this.textExpr(sum[1])] };
          const index = /^SELECT \(t\.n - 1\)::bigint FROM unnest\((.+)\) WITH ORDINALITY AS t\(x, n\) WHERE t\.x = (.+) LIMIT 1$/i.exec(
            body,
          );
          if (index) {
            return {
              k: "call",
              fn: "list.indexOf",
              args: [this.textExpr(index[1]), this.textExpr(index[2])],
            };
          }
          this.fail("That COALESCE subquery is not modelled");
        }
        this.i = save;
      }
      const args = this.parseArgs();
      return this.makeCall(path, args);
    }

    if (parts.length > 1) {
      let owner: Expr = { k: "var", name: parts[0] };
      for (const name of parts.slice(1)) {
        owner = { k: "call", fn: "value.property", args: [owner], fields: { name } };
      }
      return owner;
    }
    return { k: "var", name: path };
  }

  /** Read tokens up to (not including) the closing bracket at this level. */
  private collectBalanced(): string {
    const parts: string[] = [];
    let depth = 0;
    while (this.peek()) {
      const tk = this.peek()!;
      if (tk.t === "punc" && tk.v === ")" && depth === 0) break;
      this.next();
      if (tk.t === "punc" && (tk.v === "(" || tk.v === "[")) depth += 1;
      if (tk.t === "punc" && (tk.v === ")" || tk.v === "]")) depth -= 1;
      parts.push(tokenText(tk));
    }
    return tidy(parts.join(" "));
  }

  /** Parse a captured SQL fragment with the same expression grammar. */
  private textExpr(text: string): Expr {
    const inner = new SqlParser(tokenizeSql(text));
    inner.declared = new Set(this.declared);
    return inner.parseExpression();
  }

  private parseArgs(): Expr[] {
    const args: Expr[] = [];
    this.expect("(");
    if (this.accept(")")) return args;
    while (this.peek()) {
      args.push(this.parseExpression());
      if (this.accept(",")) continue;
      this.expect(")");
      break;
    }
    return args;
  }

  private makeCall(path: string, args: Expr[]): Expr {
    const name = path.toLowerCase();

    // `floor(a / b)` is the SQL target's Floor Divide, including the
    // `::double precision` casts the emitter adds.
    if (name === "floor" && args.length === 1 && args[0].k === "bin" && args[0].op === "/") {
      return { k: "call", fn: "math.floorDiv", args: [args[0].a, args[0].b] };
    }

    if (name === "jsonb_build_object") {
      const entries: { key: string; value: Expr }[] = [];
      for (let i = 0; i + 1 < args.length; i += 2) {
        const key = args[i];
        if (key.k !== "str") this.fail("jsonb_build_object keys must be text");
        entries.push({ key: key.v, value: args[i + 1] });
      }
      return { k: "object", entries };
    }

    const simple: Record<string, string> = {
      upper: "str.upper",
      lower: "str.lower",
      btrim: "str.trim",
      trim: "str.trim",
      replace: "str.replace",
      cardinality: "len",
      length: "len",
      least: "math.min",
      greatest: "math.max",
      power: "math.pow",
      abs: "math.abs",
      sqrt: "math.sqrt",
      floor: "math.floor",
      ceil: "math.ceil",
      round: "math.round",
    };
    const mapped = simple[name];
    if (mapped) {
      const arity: Record<string, number> = {
        "str.replace": 3,
        "math.min": 2,
        "math.max": 2,
        "math.pow": 2,
        len: 1,
        "str.upper": 1,
        "str.lower": 1,
        "str.trim": 1,
        "math.abs": 1,
        "math.sqrt": 1,
        "math.floor": 1,
        "math.ceil": 1,
        "math.round": 1,
      };
      if (args.length === arity[mapped]) return { k: "call", fn: mapped, args };
    }

    // substr(s, start + 1, len) reverses to Char At / Substring.
    if (name === "substr" && args.length === 3) {
      const [s, start, len] = args;
      if (start.k === "bin" && start.op === "+" && start.b.k === "num" && start.b.v === "1") {
        if (len.k === "num" && len.v === "1") {
          return { k: "call", fn: "str.charAt", args: [s, start.a] };
        }
        return { k: "call", fn: "str.substring", args: [s, start.a, len] };
      }
    }

    return { k: "call", fn: path, args };
  }

  private parseCase(): Expr {
    this.expectKw("CASE");
    if (this.peek()?.t !== "id" || !this.isKw("WHEN")) {
      this.fail("CASE with a subject is not modelled");
    }
    const branches: { cond: Expr; value: Expr }[] = [];
    while (this.isKw("WHEN")) {
      this.next();
      const cond = this.parseExpression();
      this.expectKw("THEN");
      const value = this.parseExpression();
      branches.push({ cond, value });
    }
    let fallback: Expr = { k: "none" };
    if (this.isKw("ELSE")) {
      this.next();
      fallback = this.parseExpression();
    }
    this.expectKw("END");
    if (branches.length === 1) {
      return { k: "call", fn: "logic.ternary", args: [branches[0].cond, branches[0].value, fallback] };
    }
    this.warn("A CASE with several WHEN branches was reduced to its first branch.");
    return { k: "call", fn: "logic.ternary", args: [branches[0].cond, branches[0].value, fallback] };
  }

  /* ---------------- entry points ---------------- */

  parseRoot(): SourceParse {
    const statements: Stmt[] = [];
    while (this.peek()) {
      const tk = this.peek()!;
      if (tk.t === "comment") {
        this.next();
        // The generator's own banner is not part of the program.
        if (/^Generated by DimensionalCoder\b/.test(tk.v) || /^Run with psql\b/.test(tk.v)) continue;
        statements.push({ k: "raw", text: `-- ${tk.v}`, line: tk.line });
        continue;
      }
      if (tk.t === "id" && tk.v.toUpperCase() === "DO") {
        this.next();
        const body = this.next();
        if (!body || body.t !== "dollar") {
          const text = this.rawUntilSemicolon();
          statements.push({ k: "raw", text, line: tk.line });
          this.warn("A DO block without a $$ body is kept as SQL source.");
          continue;
        }
        this.accept(";");
        statements.push(...this.parseDollarBody(body.v, []));
        continue;
      }
      if (tk.t === "id" && tk.v.toUpperCase() === "CREATE") {
        const start = this.i;
        const fn = this.parseFunction();
        if (fn) {
          statements.push(fn);
          continue;
        }
        this.i = start;
      }
      const text = this.rawUntilSemicolon();
      if (text) statements.push({ k: "raw", text, line: tk.line });
      this.warn("That SQL statement has no node; it was kept as source.");
    }
    return { statements, warnings: this.warnings, engine: "PL/pgSQL parser" };
  }

  private parseDollarBody(body: string, params: string[]): Stmt[] {
    const inner = new SqlParser(tokenizeSql(body));
    inner.declared = new Set(params);
    inner.handlerDepth = this.handlerDepth;
    const statements = inner.parseBlockBody(true);
    this.warnings.push(...inner.warnings);
    return statements;
  }

  /** `CREATE [OR REPLACE] FUNCTION … AS $$ … $$ LANGUAGE plpgsql;` */
  private parseFunction(): Stmt | null {
    this.expectKw("CREATE");
    if (this.isKw("OR")) {
      this.next();
      this.expectKw("REPLACE");
    }
    if (!this.isKw("FUNCTION")) return null;
    this.next();

    const nameParts: string[] = [];
    if (this.peek()?.t !== "id") return null;
    nameParts.push(this.next()!.v);
    while (this.is(".") && this.peek(1)?.t === "id") {
      this.next();
      nameParts.push(this.next()!.v);
    }
    const name = nameParts.join(".");

    const params: string[] = [];
    let signature = "";
    if (this.is("(")) {
      this.next();
      const groupToks: Tok[][] = [[]];
      let depth = 0;
      while (this.peek()) {
        const tk = this.next()!;
        if (tk.t === "punc" && tk.v === "(") depth += 1;
        if (tk.t === "punc" && tk.v === ")") {
          if (depth === 0) break;
          depth -= 1;
        }
        if (tk.t === "punc" && tk.v === "," && depth === 0) {
          groupToks.push([]);
          continue;
        }
        groupToks[groupToks.length - 1].push(tk);
      }
      const groups = groupToks.filter((group) => group.length);
      for (const group of groups) {
        const ids = group.filter(
          (tk) => tk.t === "id" && !/^(IN|OUT|INOUT|VARIADIC)$/i.test(tk.v),
        );
        if (ids.length) params.push(ids[0].v);
      }
      signature = tidyType(groups.map((group) => group.map(tokenText).join(" ")).join(", "));
    }

    let returnType = "";
    if (this.isKw("RETURNS")) {
      this.next();
      const typeToks: Tok[] = [];
      while (this.peek() && !this.isKw("AS") && !this.isKw("IS") && this.peek()!.t !== "dollar") {
        typeToks.push(this.next()!);
      }
      returnType = tidyType(typeToks.map(tokenText).join(" "));
    }

    if (!this.accept("AS") && !this.accept("IS")) return null;
    const bodyTok = this.next();
    if (!bodyTok || bodyTok.t !== "dollar") return null;
    const body = this.parseDollarBody(bodyTok.v, params);
    while (this.peek() && !this.is(";")) this.next();
    this.accept(";");

    return {
      k: "func",
      name,
      params,
      body,
      signature,
      ...(returnType ? { returnType } : {}),
    };
  }
}

export function parseSql(source: string): SourceParse {
  return new SqlParser(tokenizeSql(source)).parseRoot();
}
