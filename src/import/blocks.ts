/**
 * Statement parsers for the targets that close a block with a keyword.
 *
 * Lua (`if … then … end`), Pascal (`begin … end`), Julia (`function … end`) and
 * Perl (`sub … { … }` with its sigils) are not C, and routing them through the
 * C-like tokenizer lost whole files: Lua has no braces at all, so the first
 * `local function` never closed and every later statement became part of its
 * body. Each parser here reads the target's own block shape and hands the
 * expressions back to `parseExpressionText`, so the graph gets real statements
 * and whatever still has no node stays as source at the depth it was written.
 *
 * The parsers are deliberately structural: they decide where a statement starts
 * and ends, which is what the canvas needs to keep a program's shape. Anything
 * they cannot model becomes one `raw` statement carrying the original text, so
 * the generator writes it back unchanged instead of dropping it.
 */
import { parseExpressionText, type Expr, type SourceParse, type Stmt } from "./parse";

/* ------------------------------------------------------------------ */
/* Lines                                                               */
/* ------------------------------------------------------------------ */

interface Line {
  /** The line without leading or trailing whitespace. */
  text: string;
  indent: number;
  line: number;
  /** Blank lines that came before it, so the regenerated file keeps its shape. */
  gap: number;
}

function readLines(source: string): Line[] {
  const out: Line[] = [];
  const raw = source.split(/\r?\n/);
  let gap = 0;
  for (let index = 0; index < raw.length; index += 1) {
    const expanded = raw[index].replace(/\t/g, "    ");
    if (!expanded.trim()) {
      gap += 1;
      continue;
    }
    const indent = expanded.length - expanded.trimStart().length;
    out.push({ text: expanded.trim(), indent, line: index + 1, gap });
    gap = 0;
  }
  return out;
}

class Reader {
  i = 0;
  constructor(readonly lines: Line[]) {}
  peek(offset = 0): Line | undefined {
    return this.lines[this.i + offset];
  }
  next(): Line | undefined {
    return this.lines[this.i++];
  }
  get done(): boolean {
    return this.i >= this.lines.length;
  }
}

const firstWord = (text: string) => /^([A-Za-z_]\w*)/.exec(text)?.[1] ?? "";

/**
 * Cut each physical line at the words that open, branch or close a block, so a
 * one-line `for i = 1, #list do out[i] = list[i] end` is the three statements it
 * is. Keywords are only matched at bracket depth zero, outside strings, so
 * `items[end]` and `"then"` are left alone.
 */
function expandBlocks(
  lines: Line[],
  rules: { closeAfter: Set<string>; openBefore: Set<string> },
): Line[] {
  const out: Line[] = [];
  for (const line of lines) {
    const text = line.text;
    const pieces: string[] = [];
    let start = 0;
    let depth = 0;
    let quote: string | null = null;
    for (let i = 0; i < text.length; i += 1) {
      const ch = text[i];
      if (quote) {
        if (ch === "\\") i += 1;
        else if (ch === quote) quote = null;
        continue;
      }
      if (ch === '"' || ch === "'") {
        quote = ch;
        continue;
      }
      if ("([{".includes(ch)) {
        depth += 1;
        continue;
      }
      if (")]}".includes(ch)) {
        depth -= 1;
        continue;
      }
      if (depth !== 0) continue;
      if (!/[A-Za-z_]/.test(ch) || /\w/.test(text[i - 1] ?? "")) continue;
      const word = /^[A-Za-z_]\w*/.exec(text.slice(i))?.[0] ?? "";
      if (rules.closeAfter.has(word)) {
        pieces.push(text.slice(start, i + word.length));
        start = i + word.length;
        i += word.length - 1;
      } else if (rules.openBefore.has(word)) {
        pieces.push(text.slice(start, i));
        start = i;
        i += word.length - 1;
      }
    }
    pieces.push(text.slice(start));

    const kept: string[] = [];
    for (const piece of pieces) {
      const trimmed = piece.trim();
      if (!trimmed) continue;
      // A bare `)` or `;` left by a cut belongs to the line before it:
      // `end)` closes a pcall and `end;` closes a Pascal body.
      if (/^[);,.]+$/.test(trimmed) && kept.length) {
        kept[kept.length - 1] += trimmed;
        continue;
      }
      kept.push(trimmed);
    }
    if (!kept.length) continue;
    kept.forEach((piece, index) => {
      out.push({
        text: piece,
        indent: line.indent,
        line: line.line,
        gap: index === 0 ? line.gap : 0,
      });
    });
  }
  return out;
}

/** Attach the source's blank lines to the first statement they precede. */
function push(out: Stmt[], produced: Stmt[], gap: number) {
  if (!produced.length) return;
  if (gap) produced[0] = { ...produced[0], gap: Math.min(gap, 2) };
  out.push(...produced);
}

/* ------------------------------------------------------------------ */
/* Text helpers                                                        */
/* ------------------------------------------------------------------ */

/** Apply a rewrite to the code parts of a line, leaving string literals alone. */
function outsideStrings(text: string, rewrite: (chunk: string) => string): string {
  let out = "";
  let chunk = "";
  let quote: string | null = null;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quote) {
      out += ch;
      if (ch === "\\") {
        out += text[i + 1] ?? "";
        i += 1;
        continue;
      }
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      out += rewrite(chunk);
      chunk = "";
      quote = ch;
      out += ch;
      continue;
    }
    chunk += ch;
  }
  return out + rewrite(chunk);
}

/** Split on top-level commas, so `f(a, b)` and `[1, 2]` stay in one piece. */
function splitCommas(text: string): string[] {
  const parts: string[] = [];
  let current = "";
  let depth = 0;
  let quote: string | null = null;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quote) {
      current += ch;
      if (ch === "\\") {
        current += text[i + 1] ?? "";
        i += 1;
        continue;
      }
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      current += ch;
      continue;
    }
    if ("([{".includes(ch)) depth += 1;
    else if (")]}".includes(ch)) depth -= 1;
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

/** The one argument of `wrapper(value)`, when the whole text is that call. */
function unwrapCall(text: string, name: string): string | null {
  const body = text.trim();
  if (!body.startsWith(`${name}(`) || !body.endsWith(")")) return null;
  const inner = body.slice(name.length + 1, -1);
  // The parentheses have to belong to the wrapper, not to an argument.
  let depth = 0;
  let quote: string | null = null;
  for (let i = 0; i < inner.length; i += 1) {
    const ch = inner[i];
    if (quote) {
      if (ch === "\\") i += 1;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") quote = ch;
    else if ("([{".includes(ch)) depth += 1;
    else if (")]}".includes(ch)) depth -= 1;
    if (depth < 0) return null;
  }
  return depth === 0 ? inner : null;
}

/**
 * Split `lhs op rhs` at the first top-level assignment operator.
 *
 * `operators` is longest-first, and a bare `=` is only accepted when it is not
 * part of `==`, `!=`, `<=`, `>=`, `~=`, `:=` or `=>`.
 */
function splitAssign(
  text: string,
  operators: string[],
): { lhs: string; op: string; rhs: string } | null {
  let depth = 0;
  let quote: string | null = null;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quote) {
      if (ch === "\\") i += 1;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if ("([{".includes(ch)) {
      depth += 1;
      continue;
    }
    if (")]}".includes(ch)) {
      depth -= 1;
      continue;
    }
    if (depth !== 0) continue;
    for (const op of operators) {
      if (!text.startsWith(op, i)) continue;
      if (op === "=") {
        const before = text[i - 1] ?? "";
        const after = text[i + 1] ?? "";
        if ("=!<>~:".includes(before) || after === "=" || after === ">" || after === "~") continue;
      }
      const lhs = text.slice(0, i).trim();
      const rhs = text.slice(i + op.length).trim();
      if (!lhs || !rhs) return null;
      return { lhs, op, rhs };
    }
  }
  return null;
}

/** `items[key]` → its two halves, for a Set Item node. */
function asIndexed(lhs: string): { container: string; index: string } | null {
  const match = /^([A-Za-z_]\w*)\s*\[(.+)\]$/.exec(lhs.trim());
  return match ? { container: match[1], index: match[2].trim() } : null;
}

/** `obj.field` → its two halves, for a Set Property node. */
function asField(lhs: string): { object: string; name: string } | null {
  const match = /^([A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*)\.([A-Za-z_]\w*)$/.exec(lhs.trim());
  if (!match) return null;
  return { object: match[1], name: match[2] };
}

const PARAM_MODIFIERS = /^(const|var|out|in|ref|readonly|final|params)\s+/;

/** Names from `a, const b: Double, c = 1` — the last identifier of each group. */
function paramNames(list: string): string[] {
  const names: string[] = [];
  for (const group of splitCommas(list)) {
    const head = group.split("=")[0].trim();
    const colon = head.indexOf(":");
    const declared = colon >= 0 ? head.slice(0, colon) : head;
    const cleaned = declared.replace(PARAM_MODIFIERS, "").replace(/^\*{1,2}/, "").trim();
    const name = /^[A-Za-z_]\w*$/.test(cleaned)
      ? cleaned
      : ([...cleaned.matchAll(/[A-Za-z_]\w*/g)].pop()?.[0] ?? "");
    if (name) names.push(name);
  }
  return names;
}

/* ------------------------------------------------------------------ */
/* Lua                                                                 */
/* ------------------------------------------------------------------ */

const LUA_END: ReadonlySet<string> = new Set(["end"]);
const LUA_IF_STOP: ReadonlySet<string> = new Set(["elseif", "else", "end"]);
const LUA_BLOCKS = {
  closeAfter: new Set(["then", "do"]),
  openBefore: new Set(["else", "elseif", "repeat", "until", "end"]),
};

const luaExprText = (text: string) =>
  outsideStrings(text, (chunk) =>
    chunk
      .replace(/~=/g, "!=")
      // `table[(i) + 1]` is a zero-based index the target shifted; the canvas
      // holds the zero-based value and the generator adds the one back.
      .replace(/\[\(\s*(.*?)\s*\)\s*\+\s*1\]/g, "[$1]")
      // `..` joins text; the canvas says that with a concatenation.
      .replace(/\.\.(?!\.)/g, "+")
      .replace(/#\s*\(/g, "len(")
      .replace(/#\s*([A-Za-z_]\w*)/g, "len($1)"),
  );

const luaExpr = (text: string): Expr => parseExpressionText(luaExprText(text));

/** Helpers the Lua generator writes itself; they are rebuilt on demand. */
const isLuaHelper = (name: string) => /^(dc_|__|_)/.test(name);

export function parseLua(source: string): SourceParse {
  const reader = new Reader(expandBlocks(readLines(source), LUA_BLOCKS));
  const warnings: string[] = [];
  const declared = new Set<string>();

  /**
   * `header` is true only for the file's top level before its first real
   * statement: a comment there sits inside the import block, so it stays in the
   * header instead of being carried into the middle of the program.
   */
  function block(stop: ReadonlySet<string>, header = false): Stmt[] {
    const out: Stmt[] = [];
    let inHeader = header;
    while (!reader.done) {
      const line = reader.peek()!;
      if (stop.has(firstWord(line.text))) break;
      // A `goto` label is scaffolding, not a statement.
      if (/^::[A-Za-z_]\w*::$/.test(line.text)) {
        reader.next();
        continue;
      }
      const produced = statement(inHeader);
      if (!produced.length) continue;
      if (produced.some((stmt) => stmt.k !== "import" && stmt.k !== "comment")) {
        inHeader = false;
      }
      push(out, produced, line.gap);
    }
    return out;
  }

  function statement(header = false): Stmt[] {
    const line = reader.peek()!;
    const text = line.text;

    if (text.startsWith("--")) {
      reader.next();
      // The generator writes its own banner, so importing it would duplicate it.
      if (/^--\s*Generated by DimensionalCoder\.?$/.test(text)) return [];
      if (header) return [{ k: "import", text }];
      return [{ k: "comment", text: text.replace(/^--\s?/, "") }];
    }
    if (/^local\s+\w+\s*=\s*require\b/.test(text)) {
      reader.next();
      return [{ k: "import", text }];
    }
    // The Try node's own shape: a `pcall` whose handler binds the error.
    if (/^local\s+__ok\d+\s*,\s*__err\d+\s*=\s*pcall\(function\(\)$/.test(text)) {
      return [parseTry()];
    }
    if (/^(local\s+)?function\s/.test(text)) return parseFunction();
    if (/^if\s/.test(text)) return [parseCondChain("if")];
    if (/^while\s/.test(text)) return [parseWhile()];
    if (/^repeat\b/.test(text)) return [parseRepeat()];
    if (/^for\s/.test(text)) return parseFor();
    // A bare `do … end` only exists to scope a loop body around a `goto`.
    if (text === "do") {
      reader.next();
      const body = block(LUA_END);
      if (!reader.done) reader.next();
      return body;
    }
    if (stopLike(text)) {
      reader.next();
      return [];
    }
    return [simple(line)];
  }

  const stopLike = (text: string) =>
    text === "end" || text === "else" || text === "elseif" || /^until\b/.test(text);

  function parseFunction(): Stmt[] {
    const open = reader.next()!;
    const match = /^(?:local\s+)?function\s+([A-Za-z_][\w.]*)\s*\(([^)]*)\)/.exec(open.text);
    const body = block(LUA_END);
    if (!reader.done) reader.next();
    if (!match) return [{ k: "raw", text: open.text, line: open.line }];
    const name = match[1];
    // A generated helper comes back with the nodes that need it.
    if (isLuaHelper(name)) return [];
    return [{ k: "func", name, params: paramNames(match[2]), body }];
  }

  function parseCondChain(word: "if" | "elseif"): Stmt {
    const open = reader.next()!;
    const condText = open.text
      .replace(/^(if|elseif)\b/, "")
      .replace(/\s+then\s*$/, "")
      .trim();
    const then = block(LUA_IF_STOP);
    let otherwise: Stmt[] = [];
    const next = reader.peek();
    if (next && firstWord(next.text) === "elseif") {
      // `elseif` shares the chain's single `end`.
      otherwise = [parseCondChain("elseif")];
    } else if (next && firstWord(next.text) === "else") {
      reader.next();
      otherwise = block(LUA_END);
    }
    if (word === "if" && !reader.done) reader.next();
    return { k: "if", cond: luaExpr(condText), then, else: otherwise };
  }

  function parseWhile(): Stmt {
    const open = reader.next()!;
    const condText = open.text.replace(/^while\b/, "").replace(/\s+do\s*$/, "").trim();
    const body = block(LUA_END);
    if (!reader.done) reader.next();
    return { k: "while", cond: luaExpr(condText), body };
  }

  function parseRepeat(): Stmt {
    reader.next();
    const body = block(new Set(["until"]));
    const close = reader.next();
    const condText = (close?.text ?? "").replace(/^until\b/, "").trim();
    return {
      k: "while",
      cond: { k: "bool", v: "true" },
      body: [
        ...body,
        { k: "if", cond: luaExpr(condText), then: [{ k: "break" }], else: [] },
      ],
    };
  }

  function parseFor(): Stmt[] {
    const open = reader.next()!;
    const headerText = open.text.replace(/^for\b/, "").replace(/\s+do\s*$/, "").trim();
    const body = block(LUA_END);
    if (!reader.done) reader.next();

    // `for i = 1, n, step do` is Lua's counted loop; the canvas writes it from a
    // `range(…)` header, which is what the generator reads back.
    const counted = /^([A-Za-z_]\w*)\s*=\s*(.+)$/.exec(headerText);
    if (counted && splitCommas(counted[2]).length >= 2) {
      const [from, rawTo, step] = splitCommas(counted[2]);
      const to = /^(-?\(?\s*.*?\s*\)?)\s*-\s*1$/.exec(rawTo)?.[1] ?? rawTo;
      const range = step ? `${from}, ${to}, ${step}` : `${from}, ${to}`;
      return [
        {
          k: "foreach",
          header: `${counted[1]} in range(${range})`,
          target: counted[1],
          body,
        },
      ];
    }

    const each = /^(.+?)\s+in\s+(.+)$/.exec(headerText);
    if (!each) {
      warnings.push(`Lua loop "${open.text}" has no shape the canvas models; it was kept as source.`);
      return [{ k: "raw", text: open.text, line: open.line }];
    }
    const names = splitCommas(each[1]);
    const target = names[names.length - 1] ?? "";
    const iterable = unwrapCall(each[2], "ipairs") ?? unwrapCall(each[2], "pairs") ?? each[2];
    return [
      {
        k: "foreach",
        header: headerText,
        target,
        iterable: luaExpr(iterable.trim()),
        body,
      },
    ];
  }

  /** `local ok, err = pcall(function() … end)` and the handler after it. */
  function parseTry(): Stmt {
    const open = reader.next()!;
    const [, ok, err] = /^local\s+(__ok\d+)\s*,\s*(__err\d+)\s*=\s*pcall\(function\(\)$/.exec(
      open.text,
    )!;
    const body = block(LUA_END);
    if (!reader.done) reader.next(); // end)

    // A typed function captures its return value before the handler runs.
    const captured = reader.peek();
    if (captured && /^if\s+__done\d+\s+then$/.test(captured.text)) {
      reader.next();
      if (/^return\s+__out\d+$/.test(reader.peek()?.text ?? "")) reader.next();
      if (reader.peek()?.text === "end") reader.next();
    } else if (captured && /^if\s+__done\d+\s+then\s+return\s+__out\d+\s+end$/.test(captured.text)) {
      reader.next();
    }

    let hasCatch = false;
    let catchName = "";
    let catchBody: Stmt[] = [];
    const guard = reader.peek();
    if (guard?.text === `if not ${ok} then`) {
      reader.next();
      hasCatch = true;
      const bind = new RegExp(`^local\\s+([A-Za-z_]\\w*)\\s*=\\s*${err}$`).exec(
        reader.peek()?.text ?? "",
      );
      if (bind) {
        catchName = bind[1];
        reader.next();
        catchBody = block(LUA_END);
        if (!reader.done) reader.next();
      } else if (new RegExp(`^error\\(${err}\\)$`).test(reader.peek()?.text ?? "")) {
        // Nothing handles it: the error is raised again, so the Try has no body
        // in its handler and the generator writes the same guard back.
        reader.next();
        if (reader.peek()?.text === "end") reader.next();
      } else {
        catchBody = block(LUA_END);
        if (!reader.done) reader.next();
      }
    } else if (guard && new RegExp(`^if not ${ok} then error\\(${err}\\) end$`).test(guard.text)) {
      reader.next();
      hasCatch = true;
    }

    return { k: "try", body, hasCatch, catchName, catchType: "", catchBody, finallyBody: [] };
  }

  function simple(line: Line): Stmt {
    reader.next();
    const text = line.text;

    if (text === "break") return { k: "break" };
    if (text === "continue" || /^goto\s+continue$/.test(text)) return { k: "continue" };
    if (/^return\b/.test(text)) {
      const rest = text.replace(/^return\b/, "").trim();
      return { k: "return", value: rest ? luaExpr(rest) : undefined };
    }
    if (/^error\s*\(/.test(text)) {
      const inner = unwrapCall(text, "error");
      return { k: "raise", value: inner ? luaExpr(inner) : undefined };
    }
    if (/^print\s*\(/.test(text)) {
      const inner = unwrapCall(text, "print");
      const args = inner === null ? [] : splitCommas(inner);
      if (args.length === 1) return { k: "print", value: luaExpr(args[0]) };
      return { k: "raw", text, line: line.line };
    }

    const assign = splitAssign(text, ["="]);
    if (assign) {
      const field = asField(assign.lhs);
      if (field) {
        return {
          k: "setprop",
          object: luaExpr(field.object),
          name: field.name,
          value: luaExpr(assign.rhs),
        };
      }
      const indexed = asIndexed(assign.lhs);
      if (indexed) {
        return {
          k: "setitem",
          container: luaExpr(indexed.container),
          // The canvas counts from 0 and Lua writes `[(i) + 1]`; take the one off.
          index: luaExpr(stripPlusOne(indexed.index)),
          value: luaExpr(assign.rhs),
        };
      }
      const local = /^local\s+([A-Za-z_]\w*)$/.exec(assign.lhs);
      if (local) {
        declared.add(local[1]);
        return { k: "declare", name: local[1], value: luaExpr(assign.rhs) };
      }
      if (/^[A-Za-z_]\w*$/.test(assign.lhs)) {
        const known = declared.has(assign.lhs);
        declared.add(assign.lhs);
        return {
          k: known ? "assign" : "declare",
          name: assign.lhs,
          value: luaExpr(assign.rhs),
        };
      }
    }

    return { k: "raw", text, line: line.line };
  }

  return { statements: block(new Set(), true), warnings, engine: "Lua statement parser" };
}

/** `(i) + 1` → `i`, the canvas index behind Lua's one-based table access. */
function stripPlusOne(text: string): string {
  const match = /^\(?\s*(.+?)\s*\)?\s*\+\s*1$/.exec(text.trim());
  return match ? match[1] : text;
}

/* ------------------------------------------------------------------ */
/* Pascal                                                              */
/* ------------------------------------------------------------------ */

const pascalExprText = (text: string) =>
  outsideStrings(text, (chunk) =>
    chunk.replace(/<>/g, "!=").replace(/(?<![<>=:])=(?!=)/g, "=="),
  );

const pascalExpr = (text: string): Expr => parseExpressionText(pascalExprText(text));
const PASCAL_BLOCKS = {
  closeAfter: new Set(["then", "do", "begin"]),
  openBefore: new Set(["else", "end"]),
};

const isPascalHelper = (name: string) => /^(Studio)/.test(name);

export function parsePascal(source: string): SourceParse {
  const reader = new Reader(expandBlocks(readLines(source), PASCAL_BLOCKS));
  const warnings: string[] = [];
  const declared = new Set<string>();
  const statements: Stmt[] = [];
  let routine = "";

  const atBegin = (text: string) => /^begin\b/i.test(text);
  const atEnd = (text: string) => /^end\b/i.test(text);

  function block(stop: ReadonlySet<string>): Stmt[] {
    const out: Stmt[] = [];
    while (!reader.done) {
      const line = reader.peek()!;
      if (stop.has(firstWord(line.text).toLowerCase()) || atEnd(line.text)) break;
      push(out, statement(), line.gap);
    }
    return out;
  }

  /** A `begin … end` body, or the single statement after `then` / `do`. */
  function bodyOf(): Stmt[] {
    const first = reader.peek();
    if (first && atBegin(first.text)) {
      reader.next();
      const body = block(PASCAL_END);
      const close = reader.peek();
      if (close && atEnd(close.text)) {
        reader.next();
        // `end;` and `end` both close a body; the semicolon belongs to it.
      }
      return body;
    }
    return statement();
  }

  function statement(): Stmt[] {
    const line = reader.peek()!;
    const text = line.text;

    if (/^\/\//.test(text)) {
      reader.next();
      return [{ k: "comment", text: text.replace(/^\/\/\s?/, "") }];
    }
    if (/^\{/.test(text)) {
      // Compiler directives and brace comments: the generator writes its own.
      reader.next();
      return [];
    }
    if (/^function\b/i.test(text) || /^procedure\b/i.test(text)) return routine_();
    if (atBegin(text)) {
      // A nested `begin … end` group holds statements and nothing else.
      reader.next();
      const body = block(PASCAL_END);
      const close = reader.peek();
      if (close && atEnd(close.text)) reader.next();
      return body;
    }
    if (/^if\b/i.test(text)) return [ifStatement()];
    if (/^while\b/i.test(text)) return [whileStatement()];
    if (/^for\b/i.test(text)) return forStatement();
    if (/^repeat\b/i.test(text)) {
      reader.next();
      const body = block(new Set(["until"]));
      const close = reader.next();
      const cond = (close?.text ?? "").replace(/^until\b/i, "").trim();
      return [
        {
          k: "while",
          cond: { k: "bool", v: "true" },
          body: [...body, { k: "if", cond: pascalExpr(cond), then: [{ k: "break" }], else: [] }],
        },
      ];
    }
    if (/^(var|const|type)\b/i.test(text)) {
      // Declarations are rebuilt from Declare nodes, so the old list is skipped.
      reader.next();
      while (!reader.done && !/^(function|procedure|begin|implementation)\b/i.test(reader.peek()!.text)) {
        reader.next();
      }
      return [];
    }
    return [simple(line)];
  }

  function routine_(): Stmt[] {
    const open = reader.next()!;
    const match = /^(function|procedure)\s+([A-Za-z_]\w*)\s*(?:\((.*?)\))?\s*(?::\s*[A-Za-z_]\w*)?\s*;?$/i.exec(
      open.text,
    );
    if (!reader.done && atBegin(reader.peek()!.text)) reader.next();
    const inner = routine;
    routine = match?.[2] ?? routine;
    const body = block(PASCAL_END);
    const close = reader.peek();
    if (close && atEnd(close.text)) reader.next();
    routine = inner;
    if (!match) return [{ k: "raw", text: open.text, line: open.line }];
    if (isPascalHelper(match[2])) return [];
    return [{ k: "func", name: match[2], params: paramNames(match[3] ?? ""), body }];
  }

  function ifStatement(): Stmt {
    const open = reader.next()!;
    const condText = open.text.replace(/^if\b/i, "").replace(/\s+then\s*$/i, "").trim();
    const then = bodyOf();
    let otherwise: Stmt[] = [];
    const next = reader.peek();
    if (next && /^else\b/i.test(next.text)) {
      reader.next();
      const rest = next.text.replace(/^else\b/i, "").trim();
      otherwise = rest ? statement() : bodyOf();
    }
    return { k: "if", cond: pascalExpr(condText), then, else: otherwise };
  }

  function whileStatement(): Stmt {
    const open = reader.next()!;
    const condText = open.text.replace(/^while\b/i, "").replace(/\s+do\s*$/i, "").trim();
    return { k: "while", cond: pascalExpr(condText), body: bodyOf() };
  }

  function forStatement(): Stmt[] {
    const open = reader.next()!;
    const header = open.text.replace(/^for\b/i, "").replace(/\s+do\s*$/i, "").trim();
    const body = bodyOf();

    const counted = /^([A-Za-z_]\w*)\s*:=\s*(.+?)\s+(to|downto)\s+(.+?)$/i.exec(header);
    if (counted) {
      const [, name, from, direction, bound] = counted;
      if (direction.toLowerCase() === "downto") {
        return [
          { k: "foreach", header: `${name} in range(${bound}, ${from}, -1)`, target: name, body },
        ];
      }
      const to = /^\(?\s*(.+?)\s*\)?\s*-\s*1$/.exec(bound)?.[1] ?? bound;
      return [{ k: "foreach", header: `${name} in range(${from}, ${to})`, target: name, body }];
    }

    const each = /^([A-Za-z_]\w*)\s+in\s+(.+)$/i.exec(header);
    if (each) {
      return [
        {
          k: "foreach",
          header: `${each[1]} in ${each[2]}`,
          target: each[1],
          iterable: pascalExpr(each[2]),
          body,
        },
      ];
    }
    warnings.push(`Pascal loop "${open.text}" has no shape the canvas models; it was kept as source.`);
    return [{ k: "raw", text: open.text, line: open.line }];
  }

  function simple(line: Line): Stmt {
    reader.next();
    const text = line.text;

    if (/^writeln\b|^write\b/i.test(text)) {
      const label = /^writeln/i.test(text) ? "writeln" : "write";
      const inner = unwrapCall(text.replace(/;$/, ""), label);
      if (inner !== null) {
        const value = unwrapCall(inner.trim(), "StudioNum") ?? inner.trim();
        return { k: "print", value: pascalExpr(value) };
      }
    }
    if (/^raise\b/i.test(text)) {
      const inner = /^raise\s+Exception\.Create\((.*)\);?$/i.exec(text)?.[1];
      return { k: "raise", value: inner ? pascalExpr(inner) : undefined };
    }
    if (/^break;?$/i.test(text)) return { k: "break" };
    if (/^continue;?$/i.test(text)) return { k: "continue" };
    if (/^exit;?$/i.test(text)) {
      return { k: "return", value: routine ? pascalExpr(routine) : undefined };
    }

    const assign = splitAssign(text.replace(/;$/, ""), [":="]);
    if (assign) {
      const field = asField(assign.lhs);
      if (field) {
        return {
          k: "setprop",
          object: pascalExpr(field.object),
          name: field.name,
          value: pascalExpr(assign.rhs),
        };
      }
      const indexed = asIndexed(assign.lhs);
      if (indexed) {
        return {
          k: "setitem",
          container: pascalExpr(indexed.container),
          index: pascalExpr(indexed.index),
          value: pascalExpr(assign.rhs),
        };
      }
      if (/^[A-Za-z_]\w*$/.test(assign.lhs)) {
        // A Pascal routine hands a value back by assigning to its own name.
        if (routine && assign.lhs === routine) {
          return { k: "return", value: pascalExpr(assign.rhs) };
        }
        // `i := i + 1` is the compound update the target writes in place.
        const self = new RegExp(`^${assign.lhs}\\s*([-+*/])\\s*(.+)$`).exec(assign.rhs);
        if (self && declared.has(assign.lhs)) {
          return { k: "augment", name: assign.lhs, op: self[1], value: pascalExpr(self[2]) };
        }
        const known = declared.has(assign.lhs);
        declared.add(assign.lhs);
        return {
          k: known ? "assign" : "declare",
          name: assign.lhs,
          value: pascalExpr(assign.rhs),
        };
      }
    }

    return { k: "raw", text, line: line.line };
  }

  // Top level: the program header, its units, then routines and the main block.
  while (!reader.done) {
    const line = reader.peek()!;
    const text = line.text;
    if (/^program\b/i.test(text) || /^unit\b/i.test(text)) {
      reader.next();
      continue;
    }
    if (/^uses\b/i.test(text)) {
      reader.next();
      statements.push({ k: "import", text, gap: line.gap || undefined });
      continue;
    }
    if (atBegin(text)) {
      reader.next();
      const body = block(PASCAL_END);
      statements.push(...body);
      // `end.` closes the program.
      if (!reader.done && atEnd(reader.peek()!.text)) reader.next();
      continue;
    }
    const produced = statement();
    if (!produced.length) continue;
    if (line.gap) produced[0] = { ...produced[0], gap: Math.min(line.gap, 2) };
    statements.push(...produced);
  }

  return { statements, warnings, engine: "Pascal statement parser" };
}

const PASCAL_END: ReadonlySet<string> = new Set(["end"]);

/* ------------------------------------------------------------------ */
/* Julia                                                               */
/* ------------------------------------------------------------------ */

const JULIA_END: ReadonlySet<string> = new Set(["end"]);
const JULIA_IF_STOP: ReadonlySet<string> = new Set(["elseif", "else", "end"]);
const JULIA_TRY_STOP: ReadonlySet<string> = new Set(["catch", "finally", "end"]);

const juliaExprText = (text: string) =>
  outsideStrings(text, (chunk) =>
    chunk
      .replace(/===/g, "==")
      // `items[(i) + 1]` is a zero-based index the target shifted.
      .replace(/\[\(\s*(.*?)\s*\)\s*\+\s*1\]/g, "[$1]"),
  );

const juliaExpr = (text: string): Expr => {
  // `in(value, list)` is Julia's List Contains. The node's pins run the other
  // way round (list, value), so the arguments are swapped back; `studioContains`
  // is the table's name for that node.
  const contains = unwrapCall(text, "in");
  if (contains !== null) {
    const parts = splitCommas(contains);
    if (parts.length === 2) {
      return { k: "call", fn: "studioContains", args: [juliaExpr(parts[1]), juliaExpr(parts[0])] };
    }
  }
  // `studio_div(a, b)` is the guarded division the target writes; reading it as
  // a division keeps the value's type and the call's text the same.
  const division = unwrapCall(text, "studio_div");
  if (division !== null) {
    const parts = splitCommas(division);
    if (parts.length === 2) {
      return { k: "bin", op: "/", a: juliaExpr(parts[0]), b: juliaExpr(parts[1]) };
    }
  }
  return parseExpressionText(juliaExprText(text));
};

/**
 * The Julia call shapes that stand for a node rather than a library call:
 * `string(a, b)` is a concatenation and `parse(Int, strip(x))` is To Number.
 * Reading them as nodes keeps the generated header identical.
 */
function juliaValue(text: string): Expr | null {
  const modulo = unwrapCall(text, "mod");
  if (modulo !== null) {
    const parts = splitCommas(modulo);
    if (parts.length === 2) {
      return { k: "bin", op: "%", a: juliaExpr(parts[0]), b: juliaExpr(parts[1]) };
    }
  }
  // `join(list, sep)` is Julia's Join Text, in the same order the node takes.
  const join = unwrapCall(text, "join");
  if (join !== null) {
    const parts = splitCommas(join);
    if (parts.length === 2) {
      return { k: "call", fn: "studioJoin", args: [juliaExpr(parts[0]), juliaExpr(parts[1])] };
    }
  }
  const joined = unwrapCall(text, "string");
  if (joined !== null) {
    const parts = splitCommas(joined);
    if (parts.length === 2) {
      return { k: "bin", op: "+", a: juliaExpr(parts[0]), b: juliaExpr(parts[1]) };
    }
  }
  const parsed = unwrapCall(text, "parse");
  if (parsed !== null) {
    const parts = splitCommas(parsed);
    const inner = unwrapCall(parts[1]?.trim() ?? "", "strip");
    if (parts.length === 2 && parts[0].trim() === "Int" && inner !== null) {
      return { k: "call", fn: "int", args: [juliaExpr(inner)] };
    }
  }
  return null;
}

/** Syntax Julia has that the canvas has no value for: keep the line whole. */
const JULIA_UNMODELLED = /(=>|\.\(|->|\bisa\b|\bwhere\b|\S!\()/;

const JULIA_BLOCKS = {
  closeAfter: new Set<string>(),
  openBefore: new Set(["else", "elseif", "catch", "finally", "begin", "quote", "let", "end"]),
};

const isJuliaHelper = (name: string) => /^(studio_|__)/.test(name);

export function parseJulia(source: string): SourceParse {
  const reader = new Reader(expandBlocks(readLines(source), JULIA_BLOCKS));
  const warnings: string[] = [];
  const declared = new Set<string>();

  function block(stop: ReadonlySet<string>, header = false): Stmt[] {
    const out: Stmt[] = [];
    let inHeader = header;
    while (!reader.done) {
      const line = reader.peek()!;
      if (stop.has(firstWord(line.text))) break;
      const produced = statement(inHeader);
      if (!produced.length) continue;
      if (produced.some((stmt) => stmt.k !== "import" && stmt.k !== "comment")) {
        inHeader = false;
      }
      push(out, produced, line.gap);
    }
    return out;
  }

  function statement(header = false): Stmt[] {
    const line = reader.peek()!;
    const text = line.text;

    if (text.startsWith("#")) {
      reader.next();
      if (/^#\s*Julia .*generated by DimensionalCoder/i.test(text)) return [];
      if (header) return [{ k: "import", text }];
      return [{ k: "comment", text: text.replace(/^#\s?/, "") }];
    }
    if (/^(using|import)\s/.test(text)) {
      reader.next();
      return [{ k: "import", text }];
    }
    if (/^function\s/.test(text)) return parseFunction();
    if (/^if\s/.test(text)) return [parseCondChain("if")];
    if (/^while\s/.test(text)) return [parseWhile()];
    if (/^for\s/.test(text)) return parseFor();
    if (text === "try") return [parseTry()];
    if (text === "end" || text === "else" || text === "elseif" || text === "finally" || /^catch\b/.test(text)) {
      reader.next();
      return [];
    }
    // The generated file ends by calling the main function it just defined.
    if (/^main\s*\(\s*\)$/.test(text)) {
      reader.next();
      return [];
    }
    return [simple(line)];
  }

  function parseFunction(): Stmt[] {
    const open = reader.next()!;
    const match = /^function\s+([A-Za-z_][\w.]*)\s*\((.*)\)\s*$/.exec(open.text);
    const body = block(JULIA_END);
    if (!reader.done) reader.next();
    if (!match) return [{ k: "raw", text: open.text, line: open.line }];
    const name = match[1];
    // The generated file wraps the main flow in `function main()`, so its body
    // is the top-level flow rather than a definition.
    if (name === "main" || name === "Main") return body;
    if (isJuliaHelper(name)) return [];
    return [{ k: "func", name, params: paramNames(match[2]), body }];
  }

  function parseCondChain(word: "if" | "elseif"): Stmt {
    const open = reader.next()!;
    const condText = open.text.replace(/^(if|elseif)\b/, "").trim();
    const then = block(JULIA_IF_STOP);
    let otherwise: Stmt[] = [];
    const next = reader.peek();
    if (next && firstWord(next.text) === "elseif") {
      otherwise = [parseCondChain("elseif")];
    } else if (next && firstWord(next.text) === "else") {
      reader.next();
      otherwise = block(JULIA_END);
    }
    if (word === "if" && !reader.done) reader.next();
    return { k: "if", cond: juliaExpr(condText), then, else: otherwise };
  }

  function parseWhile(): Stmt {
    const open = reader.next()!;
    const condText = open.text.replace(/^while\b/, "").trim();
    const body = block(JULIA_END);
    if (!reader.done) reader.next();
    return { k: "while", cond: juliaExpr(condText), body };
  }

  function parseFor(): Stmt[] {
    const open = reader.next()!;
    const header = open.text.replace(/^for\b/, "").trim();
    const body = block(JULIA_END);
    if (!reader.done) reader.next();

    // `for i in (from):(step):(to)` is the counted loop the canvas writes.
    const counted = /^([A-Za-z_]\w*)\s+in\s+\((.+?)\):\((.+?)\):\((.+?)\)$/.exec(header);
    if (counted) {
      const [, name, from, step, to] = counted;
      return [
        { k: "foreach", header: `${name} in range(${from}, ${to}, ${step})`, target: name, body },
      ];
    }
    const each = /^(.+?)\s+in\s+(.+)$/.exec(header);
    if (!each) {
      warnings.push(`Julia loop "${open.text}" has no shape the canvas models; it was kept as source.`);
      return [{ k: "raw", text: open.text, line: open.line }];
    }
    const target = splitCommas(each[1]).pop() ?? "";
    return [
      { k: "foreach", header, target, iterable: juliaExpr(each[2]), body },
    ];
  }

  function parseTry(): Stmt {
    reader.next();
    const body = block(JULIA_TRY_STOP);
    let hasCatch = false;
    let catchName = "";
    let catchBody: Stmt[] = [];
    let finallyBody: Stmt[] = [];
    const close = reader.peek();
    if (close && /^catch\b/.test(close.text)) {
      reader.next();
      hasCatch = true;
      catchName = close.text.replace(/^catch\b/, "").trim().split(/[,\s]/)[0] ?? "";
      catchBody = block(JULIA_TRY_STOP);
    }
    const cleanup = reader.peek();
    if (cleanup && /^finally\b/.test(cleanup.text)) {
      reader.next();
      finallyBody = block(JULIA_END);
    }
    if (!reader.done) reader.next();
    return { k: "try", body, hasCatch, catchName, catchType: "", catchBody, finallyBody };
  }

  function simple(line: Line): Stmt {
    reader.next();
    const text = line.text;

    if (/^return\b/.test(text)) {
      const rest = text.replace(/^return\b/, "").trim();
      return { k: "return", value: rest ? juliaExpr(rest) : undefined };
    }
    if (text === "break") return { k: "break" };
    if (text === "continue") return { k: "continue" };
    if (/^Base\.error\s*\(/.test(text)) {
      const inner = unwrapCall(text, "Base.error");
      const value = inner === null ? null : unwrapCall(inner.trim(), "string") ?? inner.trim();
      return { k: "raise", value: value ? juliaExpr(value) : undefined };
    }
    if (/^println\s*\(/.test(text)) {
      const inner = unwrapCall(text, "println");
      if (inner !== null) {
        const unwrapped =
          unwrapCall(inner.trim(), "studio_show") ??
          unwrapCall(inner.trim(), "studio_text") ??
          inner.trim();
        return { k: "print", value: juliaExpr(unwrapped) };
      }
    }

    const augment = splitAssign(text, ["+=", "-=", "*=", "/=", "%="]);
    if (augment && /^[A-Za-z_]\w*$/.test(augment.lhs)) {
      return {
        k: "augment",
        name: augment.lhs,
        op: augment.op[0],
        value: juliaExpr(augment.rhs),
      };
    }
    const assign = splitAssign(text, ["="]);
    if (assign) {
      // A construct with no value on the canvas keeps its line, so the header it
      // came with is written back exactly instead of half-translated.
      if (JULIA_UNMODELLED.test(assign.rhs)) return { k: "raw", text, line: line.line };
      const value = juliaValue(assign.rhs) ?? juliaExpr(assign.rhs);
      const name = /^[A-Za-z_]\w*$/.test(assign.lhs) ? assign.lhs : null;
      const field = asField(assign.lhs);
      if (field) {
        return {
          k: "setprop",
          object: juliaExpr(field.object),
          name: field.name,
          value,
        };
      }
      const indexed = asIndexed(assign.lhs);
      if (indexed) {
        return {
          k: "setitem",
          container: juliaExpr(indexed.container),
          index: juliaExpr(stripPlusOne(indexed.index)),
          value,
        };
      }
      if (name) {
        const known = declared.has(name);
        declared.add(name);
        return { k: known ? "assign" : "declare", name, value };
      }
    }

    return { k: "raw", text, line: line.line };
  }

  return { statements: block(new Set(), true), warnings, engine: "Julia statement parser" };
}

/* ------------------------------------------------------------------ */
/* Perl                                                                */
/* ------------------------------------------------------------------ */

const perlExprText = (text: string) =>
  outsideStrings(text, (chunk) =>
    chunk
      // `@{ [@items] }` and `[@items]` are array->list conversions: the list is
      // what the canvas holds, so both collapse to the name.
      .replace(/@\{\s*\[\s*[$@]?([A-Za-z_]\w*)\s*\]\s*\}/g, "$1")
      .replace(/\[\s*[$@]\s*([A-Za-z_]\w*)\s*\]/g, "$1")
      .replace(/[$@%]([A-Za-z_]\w*)/g, "$1")
      // `.` between values joins text, which is the canvas' concatenation.
      .replace(/\s+\.\s+/g, " + ")
      .replace(/\beq\b/g, "==")
      .replace(/\bne\b/g, "!="),
  );

/**
 * Perl syntax the canvas has no value for: references, sorting blocks, the
 * repetition operator, regex binding. The line is kept whole so the file still
 * runs exactly as it did.
 */
const PERL_UNMODELLED = /(=>|<=>|->|=\~|@\{|@\$|\.\.|\sx\s|\+\s*0\b|\bsort\b|\bmap\b|\bgrep\b)/;

/** `(1, 2, 3)` in Perl is a list; the canvas writes a list with brackets. */
function perlValueText(text: string): string {
  const body = text.trim();
  if (!body.startsWith("(") || !body.endsWith(")")) return text;
  const inner = body.slice(1, -1);
  const parts = splitCommas(inner);
  return parts.length > 1 ? `[${inner}]` : text;
}

const perlExpr = (text: string): Expr => parseExpressionText(perlExprText(text));

const isPerlHelper = (name: string) => /^(dc_|__)/.test(name);

export function parsePerl(source: string): SourceParse {
  const reader = new Reader(readLines(source));
  const warnings: string[] = [];
  const declared = new Set<string>();
  const statements: Stmt[] = [];

  const isClose = (text: string) => text === "}" || /^\}\s*else\b/.test(text) || /^\}\s*elsif\b/.test(text) || /^\}\s*finally\b/.test(text);

  function block(stop: (text: string) => boolean, header = false): Stmt[] {
    const out: Stmt[] = [];
    let inHeader = header;
    while (!reader.done) {
      const line = reader.peek()!;
      if (stop(line.text)) break;
      if (isClose(line.text)) break;
      const produced = statement(inHeader);
      if (!produced.length) continue;
      if (produced.some((stmt) => stmt.k !== "import" && stmt.k !== "comment")) {
        inHeader = false;
      }
      push(out, produced, line.gap);
    }
    return out;
  }

  function statement(header = false): Stmt[] {
    const line = reader.peek()!;
    const text = line.text;

    if (text.startsWith("#")) {
      reader.next();
      // A comment inside the `use` block belongs to the header, not the flow.
      if (header) return [{ k: "import", text }];
      return [{ k: "comment", text: text.replace(/^#\s?/, "") }];
    }
    if (/^use\s+(strict|warnings)\s*;/.test(text)) {
      // The generator writes these two itself.
      reader.next();
      return [];
    }
    if (/^(use|require|no)\s/.test(text)) {
      reader.next();
      return [{ k: "import", text }];
    }
    if (/^sub\s/.test(text)) return parseSub();
    if (/^if\b|^unless\b/.test(text)) return [parseIf()];
    if (/^while\b|^until\b/.test(text)) return [parseWhile()];
    if (/^for(each)?\b/.test(text)) return parseFor();
    if (/^eval\s*\{/.test(text)) return [parseTry()];
    // A line that closes a block belongs to its opener.
    if (isClose(text)) {
      reader.next();
      return [];
    }
    return [simple(line)];
  }

  function parseSub(): Stmt[] {
    const open = reader.next()!;
    const match = /^sub\s+([A-Za-z_]\w*)\s*\{?/.exec(open.text);
    const body = block((text) => text === "}");
    if (!reader.done) reader.next();
    if (!match) return [{ k: "raw", text: open.text, line: open.line }];
    // The parameters a sub unpacks from @_ are the ones the generator wrote.
    let params: string[] = [];
    if (body.length && body[0].k === "raw") {
      const unpack = /^my\s*\((.*)\)\s*=\s*@_;/.exec(body[0].text);
      if (unpack) {
        params = splitCommas(unpack[1]).map((name) => name.replace(/[$@%]/, ""));
        body.shift();
      }
    }
    if (isPerlHelper(match[1])) return [];
    return [{ k: "func", name: match[1], params, body }];
  }

  function parseIf(): Stmt {
    const open = reader.next()!;
    const condText = open.text
      .replace(/^if\b|^unless\b/, "")
      .replace(/\{\s*$/, "")
      .trim();
    const then = block((text) => text === "}" || /^\}\s*else/.test(text) || /^\}\s*elsif/.test(text));
    const close = reader.peek();
    let otherwise: Stmt[] = [];
    if (close && /^\}\s*elsif\b/.test(close.text)) {
      reader.next();
      const nested = close.text.replace(/^\}\s*elsif\b/, "").replace(/\{\s*$/, "").trim();
      const tail = parseIfTail(nested);
      otherwise = [tail];
    } else if (close && /^\}\s*else\b/.test(close.text)) {
      reader.next();
      const rest = close.text.replace(/^\}\s*else\b/, "").replace(/\{\s*$/, "").trim();
      otherwise = rest ? statement() : block((text) => text === "}");
      if (!rest && !reader.done && reader.peek()!.text === "}") reader.next();
    } else if (close && close.text === "}") {
      reader.next();
    }
    return { k: "if", cond: perlExpr(condText), then, else: otherwise };
  }

  /** The body after an `elsif (cond) {`, closed by the same final `}`. */
  function parseIfTail(condText: string): Stmt {
    const then = block((text) => text === "}" || /^\}\s*else/.test(text) || /^\}\s*elsif/.test(text));
    const close = reader.peek();
    let otherwise: Stmt[] = [];
    if (close && /^\}\s*else\b/.test(close.text)) {
      reader.next();
      otherwise = block((text) => text === "}");
      if (!reader.done && reader.peek()!.text === "}") reader.next();
    }
    return { k: "if", cond: perlExpr(condText), then, else: otherwise };
  }

  function parseWhile(): Stmt {
    const open = reader.next()!;
    const condText = open.text.replace(/^while\b|^until\b/, "").replace(/\{\s*$/, "").trim();
    const body = block((text) => text === "}");
    if (!reader.done) reader.next();
    const notUnless = /^until\b/.test(open.text);
    return {
      k: "while",
      cond: notUnless ? { k: "un", op: "not", a: perlExpr(condText) } : perlExpr(condText),
      body,
    };
  }

  function parseFor(): Stmt[] {
    const open = reader.next()!;
    const header = open.text.replace(/^for(each)?\b/, "").replace(/\{\s*$/, "").trim();
    const body = block((text) => text === "}");
    if (!reader.done) reader.next();

    const each = /^(?:my\s+)?\$?([A-Za-z_]\w*)\s*\((.*)\)$/.exec(header);
    if (each) {
      const iterable = each[2].trim();
      const range = /^(.+?)\s*\.\.\s*(.+)$/.exec(iterable);
      if (range) {
        const to = /^\(?\s*(.+?)\s*\)?\s*-\s*1$/.exec(range[2])?.[1] ?? range[2];
        return [
          {
            k: "foreach",
            header: `${each[1]} in range(${range[1]}, ${to})`,
            target: each[1],
            body,
          },
        ];
      }
      return [
        { k: "foreach", header: `${each[1]} in ${iterable}`, target: each[1], iterable: perlExpr(iterable), body },
      ];
    }
    warnings.push(`Perl loop "${open.text}" has no shape the canvas models; it was kept as source.`);
    return [{ k: "raw", text: open.text, line: open.line }];
  }

  /** `eval { … };` plus the `if ($@) { … }` handler that follows it. */
  function parseTry(): Stmt {
    reader.next();
    const body = block((text) => text === "};" || text === "}");
    if (!reader.done) reader.next();
    let hasCatch = false;
    let catchName = "";
    let catchBody: Stmt[] = [];
    const guard = reader.peek();
    if (guard && /^if\s*\(\s*\$@\s*\)\s*\{?$/.test(guard.text)) {
      reader.next();
      hasCatch = true;
      const bind = /^my\s+\$([A-Za-z_]\w*)\s*=\s*\$@;/.exec(reader.peek()?.text ?? "");
      if (bind) {
        catchName = bind[1];
        reader.next();
      }
      catchBody = block((text) => text === "}");
      if (!reader.done) reader.next();
    }
    return { k: "try", body, hasCatch, catchName, catchType: "", catchBody, finallyBody: [] };
  }

  function simple(line: Line): Stmt {
    reader.next();
    const text = line.text;
    const bare = text.replace(/;$/, "");

    if (/^(next|redo)\b/.test(bare)) return { k: "continue" };
    if (/^last\b/.test(bare)) return { k: "break" };
    if (/^return\b/.test(bare)) {
      const rest = bare.replace(/^return\b/, "").trim();
      return { k: "return", value: rest ? perlExpr(rest) : undefined };
    }
    if (/^die\b/.test(bare)) {
      const rest = bare.replace(/^die\b/, "").trim();
      return { k: "raise", value: rest ? perlExpr(rest) : undefined };
    }
    if (/^print\b/.test(bare)) {
      const inner = unwrapCall(bare, "print");
      if (inner !== null) {
        const args = splitCommas(inner).filter(
          (arg) => !/^"\s*\\n\s*"$/.test(arg.trim()),
        );
        if (args.length === 1) {
          // `dc_show([@list])` is how the target formats a list for printing;
          // the Print node adds that wrapper itself when the value is a list.
          const shown = unwrapCall(args[0], "dc_show");
          return { k: "print", value: perlExpr(shown ?? args[0]) };
        }
      }
      return { k: "raw", text, line: line.line };
    }

    // The sub unpacks @_ on its first line; that line is not a statement.
    if (/^my\s*\(.*\)\s*=\s*@_;?$/.test(bare.replace(/\s+/g, " "))) {
      return { k: "raw", text, line: line.line };
    }

    if (PERL_UNMODELLED.test(bare) || (PERL_UNMODELLED.test(text) && !/^use\b/.test(text))) {
      return { k: "raw", text, line: line.line };
    }

    const augment = splitAssign(bare, ["+=", "-=", "*=", "/=", ".="]);
    if (augment) {
      const name = stripSigil(augment.lhs);
      if (name) {
        return {
          k: "augment",
          name,
          op: augment.op === ".=" ? "+" : augment.op[0],
          value: perlExpr(augment.rhs),
        };
      }
    }
    const assign = splitAssign(bare, ["="]);
    if (assign) {
      const my = /^my\s+([$@%])?([A-Za-z_]\w*)$/.exec(assign.lhs.trim());
      const plain = my ? my[2] : stripSigil(assign.lhs);
      if (plain) {
        const known = declared.has(plain);
        declared.add(plain);
        return {
          k: known && !my ? "assign" : "declare",
          name: plain,
          value: perlExpr(perlValueText(assign.rhs)),
        };
      }
    }

    return { k: "raw", text, line: line.line };
  }

  let inHeader = true;
  while (!reader.done) {
    const line = reader.peek()!;
    if (line.text.startsWith("#!")) {
      reader.next();
      continue;
    }
    const produced = statement(inHeader);
    if (!produced.length) continue;
    if (produced.some((stmt) => stmt.k !== "import" && stmt.k !== "comment")) inHeader = false;
    if (line.gap) produced[0] = { ...produced[0], gap: Math.min(line.gap, 2) };
    statements.push(...produced);
  }

  return { statements, warnings, engine: "Perl statement parser" };
}

/** `$name`, `@name` or `%name` → `name`, when the LHS is only a variable. */
function stripSigil(lhs: string): string | null {
  const match = /^[$@%]([A-Za-z_]\w*)$/.exec(lhs.trim());
  return match ? match[1] : null;
}
