/**
 * Python import through CPython's own parser.
 *
 * `parsePython` in `./parse` approximates Python with indentation and regexes,
 * which is fine for small snippets but loses real grammar: `elif` chains,
 * `for … in …`, nested expressions and comments all suffer. This module asks a
 * real CPython interpreter for `ast.parse` output and converts that tree into
 * DimensionalCoder's statement/expression model, so the graph comes from the same
 * parse the language itself uses.
 *
 * The interpreter is never spawned from here: the renderer is sandboxed, so the
 * desktop bridge (`window.studio.pythonAst`, implemented in `electron/main.cjs`)
 * runs `scripts/ast_parser.py`. Tests and other Node callers can install their
 * own runner with `setPythonAstRunner`.
 */
import { getBuiltin } from "../model/builtins";
import { resolveStudioCall } from "./ops";
import type { Expr, Stmt } from "./parse";

export interface PythonAstNode {
  type: string;
  lineno?: number;
  col_offset?: number;
  end_lineno?: number;
  end_col_offset?: number;
  [key: string]: unknown;
}

export interface PythonComment {
  line: number;
  text: string;
}

export interface PythonAstReply {
  ok: boolean;
  ast?: PythonAstNode;
  comments?: PythonComment[];
  version?: string;
  error?: string;
}

/** Runs CPython's `ast` on a snippet. */
export type PythonAstRunner = (source: string) => Promise<PythonAstReply>;

export type AstAttempt =
  | { kind: "ok"; statements: Stmt[]; warnings: string[]; engineLabel: string }
  | { kind: "unavailable"; reason: string }
  | { kind: "error"; reason: string };

let installedRunner: PythonAstRunner | null = null;

/** Install a runner (Node tests). Pass `null` to drop back to the bridge. */
export function setPythonAstRunner(runner: PythonAstRunner | null): void {
  installedRunner = runner;
}

function bridgeRunner(): PythonAstRunner | null {
  if (typeof window === "undefined") return null;
  const bridge = window.studio?.pythonAst;
  if (!bridge) return null;
  return async (source: string) => bridge(source);
}

/** Parse Python with CPython. Returns `unavailable` when no interpreter is reachable. */
export async function parsePythonWithAst(source: string): Promise<AstAttempt> {
  const runner = installedRunner ?? bridgeRunner();
  if (!runner) {
    return { kind: "unavailable", reason: "the desktop bridge is not available in this build" };
  }

  let reply: PythonAstReply;
  try {
    reply = await runner(source);
  } catch (error) {
    return {
      kind: "unavailable",
      reason: error instanceof Error ? error.message : String(error),
    };
  }

  if (!reply || typeof reply !== "object") {
    return { kind: "unavailable", reason: "the AST parser returned nothing" };
  }
  if (!reply.ok || !reply.ast) {
    return { kind: "error", reason: reply.error ?? "CPython's ast module rejected the file" };
  }

  const ctx: ConvertContext = {
    lines: source.split(/\r?\n/),
    comments: [...(reply.comments ?? [])].sort((a, b) => a.line - b.line),
    nextComment: 0,
    warnings: [],
    tempCount: 0,
    declared: new Set<string>(),
    functions: new Set(
      topLevelNodes(reply.ast)
        .filter((item) => item.type === "FunctionDef")
        .map((item) => String(item.name ?? "")),
    ),
  };

  const statements = convertBody(topLevelNodes(reply.ast), ctx);
  flushComments(ctx, Number.POSITIVE_INFINITY, statements);

  return {
    kind: "ok",
    statements,
    warnings: ctx.warnings,
    engineLabel: reply.version ? `CPython ${reply.version} ast` : "CPython ast",
  };
}

/* ------------------------------------------------------------------ */
/* Conversion                                                          */
/* ------------------------------------------------------------------ */

interface ConvertContext {
  lines: string[];
  comments: PythonComment[];
  nextComment: number;
  warnings: string[];
  /** Counter behind the `items1`, `items2` names used for hoisted lists. */
  tempCount: number;
  /** Variables already declared in the current scope, so repeats assign. */
  declared: Set<string>;
  /** Functions this module defines, which a built-in of the same name must not shadow. */
  functions: Set<string>;
}

const nodes = (value: unknown): PythonAstNode[] =>
  Array.isArray(value) ? (value as PythonAstNode[]).filter(Boolean) : [];

const node = (value: unknown): PythonAstNode | null => {
  const candidate = value as PythonAstNode | undefined | null;
  return candidate && typeof candidate === "object" && typeof candidate.type === "string"
    ? candidate
    : null;
};

function topLevelNodes(root: PythonAstNode): PythonAstNode[] {
  if (root.type !== "Module") {
    return [];
  }
  return nodes(root.body);
}

/** Emit every comment that sits above `line` as a note node. */
function flushComments(ctx: ConvertContext, line: number, out: Stmt[]): void {
  while (ctx.nextComment < ctx.comments.length && ctx.comments[ctx.nextComment].line < line) {
    out.push({ k: "comment", text: ctx.comments[ctx.nextComment].text });
    ctx.nextComment += 1;
  }
}

/** Original source text of a node, used for constructs the canvas cannot model. */
function sourceOf(ctx: ConvertContext, item: PythonAstNode): string {
  // The AST script spells `None` as a node type of its own, with no position.
  if (item.type === "None") return "None";
  // A node built by the importer has no line of its own; reading line 1 instead
  // would copy the module docstring into the middle of a function.
  if (!item.lineno) return "";
  const start = item.lineno;
  const end = item.end_lineno ?? start;
  const slice = ctx.lines.slice(start - 1, Math.max(start, end));
  const dedented = slice.map((text) =>
    text.replace(new RegExp(`^ {0,${item.col_offset ?? 0}}`), ""),
  );
  return dedented.join("\n").trim();
}

/**
 * Source text of just one node.
 *
 * `sourceOf` returns whole lines, which is right for a statement kept as source
 * but wrong for an argument in the middle of a line: `f(a, b, True)` needs
 * `True`, not the whole statement.
 */
function exactSourceOf(ctx: ConvertContext, item: PythonAstNode): string {
  if (!item.lineno) return "";
  const start = item.lineno;
  const end = item.end_lineno ?? start;
  const line = ctx.lines[start - 1] ?? "";
  if (start === end && item.col_offset !== undefined && item.end_col_offset !== undefined) {
    return line.slice(item.col_offset, item.end_col_offset);
  }
  return sourceOf(ctx, item);
}

function convertBody(list: PythonAstNode[], ctx: ConvertContext): Stmt[] {
  const out: Stmt[] = [];
  let lastEnd = 0;
  for (const original of list) {
    // Blank lines in front of a statement are kept, so the regenerated file has
    // the shape the source had.
    const gap = lastEnd && original.lineno ? Math.max(0, original.lineno - lastEnd - 1) : 0;
    // A comprehension is an expression that needs statements, so it is turned
    // into a temporary list built by a loop before the statement is converted.
    const hoisted: Stmt[] = [];
    const firstIndex = out.length;
    const stampGap = () => {
      if (gap && out.length > firstIndex) out[firstIndex].gap = gap;
    };
    const item = rewriteComprehensions(original, ctx, hoisted) as PythonAstNode;
    if (original.lineno) flushComments(ctx, original.lineno, out);
    if (hoisted.length) {
      // The canvas has no comprehension node. Lowering one into a list plus a
      // loop would turn a generator into a list and rewrite text that already
      // works, so the statement is kept exactly as written instead.
      out.push(keepSource(original, ctx));
      lastEnd = original.end_lineno ?? original.lineno ?? lastEnd;
      stampGap();
      continue;
    }
    const converted = convertStatement(item, ctx);
    lastEnd = original.end_lineno ?? original.lineno ?? lastEnd;
    if ([...hoisted, ...converted].some((statement) => statement.k === "passthrough")) {
      // Part of a comprehension has no node. Its lowered loop is not source text
      // (the synthetic lines would copy the wrong line), so the statement is
      // kept exactly as written instead. The rewritten node has no position of
      // its own, so the original statement is the one kept.
      out.push(keepSource(original, ctx));
      stampGap();
      continue;
    }
    for (const prepared of hoisted) out.push(prepared);
    for (const statement of converted) out.push(statement);
    stampGap();
    // A comment trailing this statement (`x = 1  # note`) stays beside it, in
    // whichever block the statement belongs to.
    if (original.end_lineno) flushComments(ctx, original.end_lineno + 1, out);
  }
  return out;
}

/** A statement the canvas cannot represent becomes a Raw node holding its source. */
function raw(item: PythonAstNode, ctx: ConvertContext, why?: string): Stmt {
  if (why) ctx.warnings.push(why);
  const text = sourceOf(ctx, item);
  return { k: "passthrough", text: text || `${item.type} statement` };
}

/**
 * Keep a statement exactly as written when part of it has no node.
 *
 * A graph that silently ran a placeholder value would be worse than a graph with
 * a Raw node: this way the generated program still does what the source did.
 */
/**
 * `x = value` declares the name the first time it appears in a scope and assigns
 * it afterwards. A second Declare would be a redeclaration that C++, Java and
 * C# reject, while Python simply rebinds the name.
 */
function assignment(name: string, value: Expr, ctx: ConvertContext): Stmt {
  if (ctx.declared.has(name)) return { k: "assign", name, value };
  ctx.declared.add(name);
  return { k: "declare", name, value };
}

function keepSource(item: PythonAstNode, ctx: ConvertContext): Stmt {
  return raw(
    item,
    ctx,
    `"${compact(sourceOf(ctx, item))}" was kept as source: DimensionalCoder has no node for part of it.`,
  );
}

/* ------------------------------------------------------------------ */
/* Comprehensions                                                      */
/* ------------------------------------------------------------------ */

// Every comprehension form is kept as source. Lowering one into a loop would
// rebuild an expression the canvas has no value for, and for a generator that
// also changes when the iterable is consumed. DictComp is included so a dict
// comprehension is not turned into an Object literal with a single entry.
const COMPREHENSIONS = new Set(["ListComp", "GeneratorExp", "SetComp", "DictComp"]);

/** Fields of an AST node that are positions or contexts, never expressions. */
const SKIP_FIELDS = new Set([
  "type",
  "ctx",
  "lineno",
  "col_offset",
  "end_lineno",
  "end_col_offset",
  "op",
  "ops",
  "arg",
  "name",
  "id",
  "attr",
  "kind",
]);

/** Build `Call(...)` / `Expr(...)` AST nodes without repeating position fields. */
const ast = (type: string, fields: Record<string, unknown>): PythonAstNode =>
  ({ type, ...fields }) as PythonAstNode;

/**
 * Give a built node the position of the source node it stands for, so any text
 * read back for it is the statement it came from.
 */
const at = (built: PythonAstNode, origin: PythonAstNode): PythonAstNode => ({
  ...built,
  lineno: origin.lineno,
  col_offset: origin.col_offset,
  end_lineno: origin.end_lineno,
  end_col_offset: origin.end_col_offset,
});

/**
 * Replace `[expr for x in xs if cond]` with a list built by a loop.
 *
 * The canvas has no comprehension node, so the shape a hand-made graph would
 * take is a temporary list plus the loop that fills it. Doing it on the tree
 * means the result goes through exactly the same conversion as written-out code.
 */
function rewriteComprehensions(
  value: unknown,
  ctx: ConvertContext,
  hoisted: Stmt[],
): unknown {
  if (Array.isArray(value)) {
    return value.map((entry) => rewriteComprehensions(entry, ctx, hoisted));
  }
  const entry = node(value);
  if (!entry) return value;

  const record = entry as Record<string, unknown>;
  for (const key of Object.keys(record)) {
    if (SKIP_FIELDS.has(key)) continue;
    // A function or lambda body is converted on its own, not from here.
    if (key === "body" && /FunctionDef|Lambda/.test(entry.type)) continue;
    record[key] = rewriteComprehensions(record[key], ctx, hoisted);
  }

  if (!COMPREHENSIONS.has(entry.type)) return entry;

  const generators = nodes(record.generators);
  if (!generators.length || !node(record.elt)) return entry;

  const temp = `items${++ctx.tempCount}`;
  let body: PythonAstNode[] = [
    at(
      ast("Expr", {
        value: ast("Call", {
          func: ast("Attribute", {
            value: ast("Name", { id: temp }),
            attr: "append",
          }),
          args: [record.elt],
          keywords: [],
        }),
      }),
      entry,
    ),
  ];

  for (let index = generators.length - 1; index >= 0; index -= 1) {
    const generator = generators[index];
    const guards = nodes(generator.ifs);
    let inner = body;
    for (let guard = guards.length - 1; guard >= 0; guard -= 1) {
      inner = [at(ast("If", { test: guards[guard], body: inner, orelse: [] }), entry)];
    }
    body = [
      at(ast("For", { target: generator.target, iter: generator.iter, body: inner, orelse: [] }), entry),
    ];
  }

  const declaration = at(
    ast("Assign", {
      targets: [ast("Name", { id: temp })],
      value: ast("List", { elts: [] }),
    }),
    entry,
  );
  for (const statement of [declaration, ...body]) {
    for (const converted of convertStatement(statement, ctx)) hoisted.push(converted);
  }

  return at(ast("Name", { id: temp }), entry);
}

const BIN_OPS: Record<string, string> = {
  Add: "+",
  Sub: "-",
  Mult: "*",
  Div: "/",
  Mod: "%",
  FloorDiv: "//",
  LShift: "<<",
  RShift: ">>",
  BitOr: "|",
  BitXor: "^",
  BitAnd: "&",
  Pow: "**",
};

/** Python operators that map onto a built-in call rather than an infix node. */
const OPERATOR_BUILTINS: Record<string, string> = {
  FloorDiv: "math.floorDiv",
  MatMult: "math.matMul",
  BitOr: "math.bitOr",
  BitAnd: "math.bitAnd",
  BitXor: "math.bitXor",
  LShift: "math.shiftLeft",
  RShift: "math.shiftRight",
};

const CMP_OPS: Record<string, string> = {
  Eq: "==",
  NotEq: "!=",
  Lt: "<",
  LtE: "<=",
  Gt: ">",
  GtE: ">=",
};

/** List methods DimensionalCoder rebuilds as assignments: `xs.append(v)` → `xs = append(xs, v)`. */
const LIST_MUTATIONS: Record<string, { id: string; args: number }> = {
  append: { id: "list.append", args: 1 },
  sort: { id: "list.sort", args: 0 },
  reverse: { id: "list.reverse", args: 0 },
};

/** One line of source for a warning, so long statements do not fill the report. */
function compact(text: string, max = 90): string {
  const oneLine = text.replace(/\s+/g, " ").trim();
  return oneLine.length > max ? `${oneLine.slice(0, max - 1)}…` : oneLine;
}

/** True when part of an expression could not be turned into nodes. */
function containsRaw(expr: Expr): boolean {
  switch (expr.k) {
    case "raw":
      return true;
    case "bin":
      return containsRaw(expr.a) || containsRaw(expr.b);
    case "un":
      return containsRaw(expr.a);
    case "call":
      return expr.args.some(containsRaw);
    case "index":
      return containsRaw(expr.obj) || containsRaw(expr.idx);
    case "list":
      return expr.items.some(containsRaw);
    case "object":
      return expr.entries.some((entry) => containsRaw(entry.value));
    default:
      return false;
  }
}

function operatorName(item: unknown): string {
  const op = node(item);
  return op ? op.type : "";
}

/** Dotted name for a call target: `print`, `names.append`, `os.path.join`. */
function callName(value: unknown): string {
  const target = node(value);
  if (!target) return "";
  if (target.type === "Name") return String(target.id ?? "");
  if (target.type === "Attribute") {
    return `${callName(target.value)}.${String(target.attr ?? "")}`;
  }
  // A call through a subscript (`TABLE["name"](…)`) has no name, so the caller
  // keeps it as source instead of inventing one.
  return "";
}

/**
 * One comparison as a node expression. `in`/`not in` become List Contains (plus
 * Not), and `is`/`is not` are equality on DimensionalCoder's plain values.
 */
function comparison(
  opType: string,
  leftNode: PythonAstNode | undefined,
  rightNode: PythonAstNode | undefined,
  ctx: ConvertContext,
): Expr | null {
  const left = convertExpression(leftNode, ctx);
  const right = convertExpression(rightNode, ctx);
  const contains: Expr = { k: "call", fn: "list.contains", args: [right, left] };

  switch (opType) {
    case "In":
      return contains;
    case "NotIn":
      return { k: "un", op: "not", a: contains };
    case "Is":
      return { k: "bin", op: "==", a: left, b: right };
    case "IsNot":
      return { k: "bin", op: "!=", a: left, b: right };
    default: {
      const op = CMP_OPS[opType];
      if (!op) return null;
      return { k: "bin", op, a: left, b: right };
    }
  }
}

function convertExpression(value: unknown, ctx: ConvertContext): Expr {
  const item = node(value);
  if (!item) return { k: "num", v: "0" };

  switch (item.type) {
    case "None":
      return { k: "none" };
    case "Constant": {
      const constant = item.value;
      // `None` arrives either as a missing value or as a node of type "None".
      if (
        constant === null ||
        constant === undefined ||
        (typeof constant === "object" && (constant as { type?: string }).type === "None")
      ) {
        return { k: "none" };
      }
      if (typeof constant === "boolean") return { k: "bool", v: constant ? "true" : "false" };
      if (typeof constant === "number") {
        // The JSON reply drops the `.0` of `1.0`, and `1` is an int where `1.0`
        // is a float, so the number is read from the source instead.
        return { k: "num", v: exactSourceOf(ctx, item) || String(constant) };
      }
      if (typeof constant === "string") return { k: "str", v: constant };
      return { k: "raw", text: String(constant) };
    }
    case "Name":
      return { k: "var", name: String(item.id ?? "value") };
    case "BinOp": {
      const opType = operatorName(item.op);
      // Operators without an infix node of their own are standard-library calls:
      // floor division, the bitwise family and shifts behave the same way on
      // every target that has them.
      const builtin = OPERATOR_BUILTINS[opType];
      if (builtin) {
        return {
          k: "call",
          fn: builtin,
          args: [convertExpression(item.left, ctx), convertExpression(item.right, ctx)],
        };
      }
      const op = BIN_OPS[opType];
      if (!op) return { k: "raw", text: sourceOf(ctx, item) };
      return {
        k: "bin",
        op,
        a: convertExpression(item.left, ctx),
        b: convertExpression(item.right, ctx),
      };
    }
    case "BoolOp": {
      const values = nodes(item.values).map((entry) => convertExpression(entry, ctx));
      if (!values.length) return { k: "bool", v: "true" };
      const op = operatorName(item.op) === "Or" ? "or" : "and";
      return values.reduce((left, right) => ({ k: "bin", op, a: left, b: right }));
    }
    case "UnaryOp": {
      const op = operatorName(item.op);
      if (op === "UAdd") return convertExpression(item.operand, ctx);
      if (op === "Not") return { k: "un", op: "not", a: convertExpression(item.operand, ctx) };
      if (op === "USub") return { k: "un", op: "-", a: convertExpression(item.operand, ctx) };
      return { k: "raw", text: sourceOf(ctx, item) };
    }
    case "Compare": {
      const operands = [node(item.left), ...nodes(item.comparators)].filter(
        (entry): entry is PythonAstNode => !!entry,
      );
      const ops = nodes(item.ops);
      const parts: Expr[] = [];
      for (let index = 0; index < ops.length; index += 1) {
        const part = comparison(ops[index].type, operands[index], operands[index + 1], ctx);
        if (!part) return { k: "raw", text: sourceOf(ctx, item) };
        parts.push(part);
      }
      if (!parts.length) return { k: "bool", v: "true" };
      if (parts.length > 1) {
        ctx.warnings.push(
          `Chained comparison "${sourceOf(ctx, item)}" became ${parts.length} joined tests; the middle operands are evaluated once per test.`,
        );
      }
      return parts.reduce((left, right) => ({ k: "bin", op: "and", a: left, b: right }));
    }
    case "Call":
      return convertCall(item, ctx);
    case "Subscript": {
      const slice = node(item.slice);
      if (slice && slice.type === "Slice") {
        return convertSlice(item, slice, ctx);
      }
      return {
        k: "index",
        obj: convertExpression(item.value, ctx),
        idx: convertExpression(item.slice, ctx),
      };
    }
    case "List":
    case "Set":
      return convertSequence(item, ctx);
    case "Tuple":
      // A tuple is not a list: `"%s" % (a, b)`, `return a, b` and a subscript like
      // `total[:, axis]` keep their exact text instead of turning into a list.
      return { k: "raw", text: exactSourceOf(ctx, item) };
    case "Attribute":
      // `noun.pos_`, `args.input`: a named field of a value.
      return {
        k: "call",
        fn: "value.property",
        args: [convertExpression(item.value, ctx)],
        fields: { name: String(item.attr ?? "") },
      };
    case "IfExp":
      // `a if cond else b` is the Choose node.
      return {
        k: "call",
        fn: "logic.ternary",
        args: [
          convertExpression(item.test, ctx),
          convertExpression(item.body, ctx),
          convertExpression(item.orelse, ctx),
        ],
      };
    case "JoinedStr":
      return convertFString(item, ctx);
    case "FormattedValue":
      return { k: "call", fn: "str.toText", args: [convertExpression(item.value, ctx)] };
    case "Dict":
      return convertDict(item, ctx);
    case "DictComp":
    case "Lambda":
    case "ListComp":
    case "SetComp":
    case "GeneratorExp":
    case "Await":
    case "Yield":
    case "YieldFrom":
    case "NamedExpr":
    case "Starred":
    default:
      return { k: "raw", text: sourceOf(ctx, item) };
  }
}

/** How many positional arguments the two call nodes carry as pins. */
const MAX_CALL_ARGS = 3;
const MAX_FUNCTION_ARGS = 2;

/**
 * A call of any shape.
 *
 * A method DimensionalCoder has a node for (`strip`, `contains`, `len`) becomes that
 * node. Anything else becomes a Method Call node: the receiver is wired in and
 * surplus positional, keyword and starred arguments are copied into its Extra
 * field, so the generated call is exactly the one that was written.
 */
function convertCall(item: PythonAstNode, ctx: ConvertContext): Expr {
  const target = node(item.func);
  const positional: Expr[] = [];
  const extra: string[] = [];
  // A method call has three argument pins; a plain function call has two, and
  // the rest of its arguments ride along in the Extra args field.
  const limit = target && target.type === "Attribute" ? MAX_CALL_ARGS : MAX_FUNCTION_ARGS;

  for (const arg of nodes(item.args)) {
    const entry = node(arg);
    if (entry && entry.type === "Starred") {
      extra.push(`*${exactSourceOf(ctx, node(entry.value) ?? entry)}`);
    } else if (!extra.length && positional.length < limit) {
      positional.push(convertExpression(arg, ctx));
    } else {
      extra.push(exactSourceOf(ctx, entry ?? arg));
    }
  }
  for (const keyword of nodes(item.keywords)) {
    // `**options` arrives with no name, only a value; `arg` is a plain string
    // when the keyword is named.
    const label = typeof keyword.arg === "string" ? keyword.arg.trim() : "";
    const value = exactSourceOf(ctx, node(keyword.value) ?? keyword);
    extra.push(label ? `${label}=${value}` : `**${value}`);
  }
  const fields = extra.length ? { args: extra.join(", ") } : undefined;

  if (target && target.type === "Attribute") {
    const attr = String(target.attr ?? "");
    const owner = node(target.value);
    const receiver = convertExpression(target.value, ctx);
    const mapped = resolveStudioCall(attr);
    // A studio node has a fixed number of pins, so the mapping only applies when
    // the call passes exactly the values that node takes. `os.environ.get(key,
    // default)` is a two-value call, but it is not List Get; keeping it as a
    // Method Call writes the call the source did.
    // `math.floor(x)` is a namespaced function: `math` is a module, not a value
    // the operation acts on, so it must not be passed as the first argument.
    const namespaced =
      !!mapped &&
      !!owner &&
      owner.type === "Name" &&
      String(owner.id ?? "") === mapped.split(".")[0];
    const spec = mapped ? getBuiltin(mapped) : undefined;
    const argCount = namespaced ? positional.length : positional.length + 1;
    const fitsNode = !!spec && argCount === spec.params.length;
    // A studio operation keeps its own node while the call has no keyword or
    // starred arguments to carry. `.format(…)` is Python's template call, which
    // the one-value To Text node cannot express, so it stays a method call.
    if (mapped && fitsNode && !fields && attr !== "format") {
      // `<receiver>.<method>(…)` carries its receiver as the first argument,
      // matching the tokenizer parser, so `text.strip()` maps onto Trim.
      return {
        k: "call",
        fn: `${callName(target.value)}.${attr}`,
        args: namespaced ? positional : [receiver, ...positional],
      };
    }
    return {
      k: "call",
      fn: "method.call",
      args: [receiver, ...positional],
      fields: { name: attr, ...(fields ?? {}) },
    };
  }

  const name = callName(item.func);
  if (!name) return { k: "raw", text: sourceOf(ctx, item) };
  const surplus = extra.length ? { extra: extra.join(", ") } : undefined;
  return { k: "call", fn: name, args: positional, fields: surplus };
}

/** `xs[a:b]`, `xs[a:]`, `xs[:b]` → the Slice nodes. */
/** True when an optional AST field holds a real node: `None` arrives as one too. */
const present = (value: unknown): boolean => {
  const entry = node(value);
  return !!entry && entry.type !== "None";
};

/** A bound of a slice: `None` means the bound was left open. */
const sliceBound = (value: unknown): PythonAstNode | null => {
  const entry = node(value);
  return entry && entry.type !== "None" ? entry : null;
};

function convertSlice(item: PythonAstNode, slice: PythonAstNode, ctx: ConvertContext): Expr {
  const start = sliceBound(slice.lower);
  const end = sliceBound(slice.upper);
  if (sliceBound(slice.step)) {
    // A stepped slice has no node; keeping the expression as source is exact,
    // while dropping the step would silently change the program.
    ctx.warnings.push(
      `A slice step in "${compact(sourceOf(ctx, item))}" has no node; the expression was kept as source.`,
    );
    return { k: "raw", text: sourceOf(ctx, item) };
  }
  const object = convertExpression(item.value, ctx);
  if (start && end) {
    return {
      k: "call",
      fn: "list.slice",
      args: [object, convertExpression(start, ctx), convertExpression(end, ctx)],
    };
  }
  if (end) {
    return { k: "call", fn: "list.sliceTo", args: [object, convertExpression(end, ctx)] };
  }
  return {
    k: "call",
    fn: "list.sliceFrom",
    args: [object, start ? convertExpression(start, ctx) : { k: "num", v: "0" }],
  };
}

/** `{"noun": word, …}` — one Object node entry per string key. */
function convertDict(item: PythonAstNode, ctx: ConvertContext): Expr {
  const keys = nodes(item.keys);
  const values = nodes(item.values);
  const fallback: Expr = { k: "raw", text: sourceOf(ctx, item) };
  if (keys.length !== values.length) return fallback;

  const entries: { key: string; value: Expr }[] = [];
  for (let index = 0; index < keys.length; index += 1) {
    const key = node(keys[index]);
    // `**other` merges a mapping and has no key of its own.
    if (!key || key.type === "None") return fallback;
    if (key.type !== "Constant") return fallback;
    if (typeof key.value !== "string" && typeof key.value !== "number") return fallback;
    const value = convertExpression(values[index], ctx);
    if (containsRaw(value)) return fallback;
    entries.push({ key: String(key.value), value });
  }
  return { k: "object", entries };
}

/** A list, tuple or set literal, including `*rest` spreads. */
function convertSequence(item: PythonAstNode, ctx: ConvertContext): Expr {
  const parts: Expr[] = [];
  let pending: Expr[] = [];
  const flush = () => {
    if (pending.length) parts.push({ k: "list", items: pending });
    pending = [];
  };

  for (const entry of nodes(item.elts)) {
    const value = node(entry);
    if (value && value.type === "Starred") {
      flush();
      parts.push(convertExpression(value.value, ctx));
    } else {
      pending.push(convertExpression(entry, ctx));
    }
  }
  flush();

  if (!parts.length) return { k: "list", items: [] };
  return parts.reduce((left, right): Expr => ({
    k: "call",
    fn: "list.concat",
    args: [left, right],
  }));
}

/** `f"rows: {count}"` → a concatenation of its literal and interpolated parts. */
function convertFString(item: PythonAstNode, ctx: ConvertContext): Expr {
  const parts = nodes(item.values).map((part): Expr => {
    const value = node(part);
    if (value && value.type === "Constant" && typeof value.value === "string") {
      return { k: "str", v: value.value };
    }
    if (value && value.type === "FormattedValue") {
      if (present(value.format_spec)) {
        ctx.warnings.push(
          `A format specifier in "${compact(sourceOf(ctx, item))}" is not modelled; the value was written without it.`,
        );
      }
      return { k: "call", fn: "str.toText", args: [convertExpression(value.value, ctx)] };
    }
    return { k: "call", fn: "str.toText", args: [convertExpression(part, ctx)] };
  });

  if (!parts.length) return { k: "str", v: "" };
  return parts.reduce((left, right): Expr => ({ k: "bin", op: "+", a: left, b: right }));
}

/** Statements that expand to several nodes (loops) return more than one entry. */
function convertStatement(item: PythonAstNode, ctx: ConvertContext): Stmt[] {
  switch (item.type) {
    case "Import":
    case "ImportFrom":
      return [{ k: "import", text: sourceOf(ctx, item).split("\n")[0].trim() }];

    case "With":
    case "AsyncWith":
      return convertWith(item, ctx);

    case "Try":
    case "TryStar":
      return convertTry(item, ctx);

    case "Raise":
      return convertRaise(item, ctx);

    case "ClassDef":
    case "Assert":
    case "Delete":
    case "Match":
    case "AsyncFunctionDef":
      return [
        raw(item, ctx, `A ${item.type} block has no node yet; it was kept as source.`),
      ];

    case "Pass":
      return [];

    // Scope directives decide which variable an assignment writes. Dropping them
    // would turn a global write into a local one, so the line stays source.
    case "Global":
    case "Nonlocal":
      return [raw(item, ctx)];

    case "Break":
      return [{ k: "break" }];

    case "Continue":
      return [{ k: "continue" }];

    case "FunctionDef":
      return [convertFunction(item, ctx)];

    case "Return": {
      // A bare `return` arrives as a None node, which is absence, not a value.
      const value = expressionOrAbsent(node(item.value));
      if (!value) return [{ k: "return" }];
      const converted = convertExpression(value, ctx);
      if (containsRaw(converted)) return [keepSource(item, ctx)];
      return [{ k: "return", value: converted }];
    }

    case "Expr": {
      const value = node(item.value);
      if (!value) return [];
      const mutation = convertListMutation(value, ctx);
      if (mutation) return mutation;
      if (value.type === "Call" && callName(value.func) === "print") {
        const printed = convertPrint(value, ctx);
        if (printed.k === "print" && containsRaw(printed.value)) return [keepSource(item, ctx)];
        return [printed];
      }
      if (value.type === "Constant" && typeof value.value === "string") {
        // A bare string expression is a docstring. Keeping the literal keeps
        // `__doc__` intact; turning it into a comment would drop it.
        return [{ k: "passthrough", text: JSON.stringify(String(value.value)) }];
      }
      // Any other bare expression is a call for its effect, such as
      // `rows.extend(other)` or `parser.add_argument(…)`.
      const converted = convertExpression(value, ctx);
      if (containsRaw(converted)) return [keepSource(item, ctx)];
      return [{ k: "expr", value: converted }];
    }

    case "Assign":
      return convertAssign(item, ctx);

    case "AnnAssign":
      return convertAnnotatedAssign(item, ctx);

    case "AugAssign":
      return convertAugmentedAssign(item, ctx);

    case "If":
      return convertIf(item, ctx);

    case "While": {
      const cond = convertExpression(item.test, ctx);
      if (containsRaw(cond)) return [keepSource(item, ctx)];
      const body = convertBody(nodes(item.body), ctx);
      if (nodes(item.orelse).length) {
        ctx.warnings.push(
          "A `while … else` block lost its else branch; DimensionalCoder's While node has only a body.",
        );
      }
      return [{ k: "while", cond, body }];
    }

    case "For":
    case "AsyncFor":
      return convertFor(item, ctx);

    default:
      return [raw(item, ctx, `"${item.type}" cannot be modelled yet; it was kept as a raw node.`)];
  }
}

/** `xs.append(v)`, `xs.sort()`, `xs.reverse()` → `xs = list.…(xs, …)`. */
function convertListMutation(call: PythonAstNode, ctx: ConvertContext): Stmt[] | null {
  const target = node(call.func);
  if (!target || target.type !== "Attribute") return null;
  const mutation = LIST_MUTATIONS[String(target.attr ?? "")];
  const receiver = node(target.value);
  if (!mutation || !receiver || receiver.type !== "Name") return null;
  if (nodes(call.args).length !== mutation.args || nodes(call.keywords).length) return null;

  const name = String(receiver.id ?? "items");
  const args = nodes(call.args).map((arg) => convertExpression(arg, ctx));
  if (args.some(containsRaw)) return null;

  return [
    {
      k: "assign",
      name,
      value: { k: "call", fn: mutation.id, args: [{ k: "var", name }, ...args] },
    },
  ];
}

function convertPrint(call: PythonAstNode, ctx: ConvertContext): Stmt {
  const args = nodes(call.args);
  const keywords = nodes(call.keywords);
  const text = compact(sourceOf(ctx, call));

  // `sep=`, `end=` and `file=` change what is written, so a Print node would
  // print something else. The line stays source instead of being approximated.
  if (keywords.length) {
    const names = keywords.map((entry) => String(entry.arg ?? "**")).join(", ");
    return raw(call, ctx, `print(…) with ${names} was kept as source.`);
  }

  if (!args.length) return { k: "print", value: { k: "str", v: "" } };

  if (args.length === 1) {
    const converted = convertExpression(args[0], ctx);
    if (converted.k === "raw") {
      return raw(call, ctx, `"${text}" was kept as source: DimensionalCoder has no node for part of it.`);
    }
    return { k: "print", value: converted };
  }

  // Several values print on one line separated by spaces. Joining them with
  // string concatenation would only work for text, so the call itself is kept:
  // a Call node passes every argument through and prints what Python prints.
  return { k: "expr", value: convertCall(call, ctx) };
}

/** The plain names a `Tuple` target binds, or null when it is not all names. */
function tupleTargetNames(target: PythonAstNode | null | undefined): string[] | null {
  if (!target || target.type !== "Tuple") return null;
  const names: string[] = [];
  for (const entry of nodes(target.elts)) {
    const name = node(entry);
    if (!name || name.type !== "Name") return null;
    names.push(String(name.id ?? ""));
  }
  return names.length ? names : null;
}

/**
 * `a, b = value` → keep value in a temporary, then read each position from it.
 *
 * That is exactly what the tuple assignment does, and it only uses nodes the
 * canvas already has (Declare plus Get Item), so the generated program still
 * unpacks the same way.
 */
function unpackTargets(names: string[], value: Expr, ctx: ConvertContext): Stmt[] | null {
  if (containsRaw(value)) {
    ctx.warnings.push(
      "A tuple assignment that contains source text cannot be taken apart; the line was kept as source.",
    );
    return null;
  }
  const temp = `items${++ctx.tempCount}`;
  const source: Expr = { k: "var", name: temp };
  return [
    { k: "declare", name: temp, value },
    ...names.map(
      (name, index): Stmt =>
        assignment(name, { k: "index", obj: source, idx: { k: "num", v: String(index) } }, ctx),
    ),
  ];
}

function convertAssign(item: PythonAstNode, ctx: ConvertContext): Stmt[] {
  const targets = nodes(item.targets);
  const value = convertExpression(item.value, ctx);
  if (containsRaw(value)) return [keepSource(item, ctx)];

  if (targets.length === 1) {
    const target = targets[0];
    if (target.type === "Name") {
      return [assignment(String(target.id ?? "value"), value, ctx)];
    }
    // `items[key] = value` writes into a container; the Set Item node is that
    // statement, so a dictionary or list update no longer has to stay source.
    const indexNode = node(target.slice);
    if (
      target.type === "Subscript" &&
      indexNode &&
      indexNode.type !== "Slice" &&
      // `total[:, axis]` and other tuple subscripts address a block, not a slot.
      indexNode.type !== "Tuple"
    ) {
      const container = convertExpression(target.value, ctx);
      const index = convertExpression(target.slice, ctx);
      if (!containsRaw(container) && !containsRaw(index)) {
        return [{ k: "setitem", container, index, value }];
      }
    }
    // `obj.field = value` is a property write, and `a.b.c = value` nests
    // Property reads until the last name is written.
    if (target.type === "Attribute") {
      const owner = convertExpression(target.value, ctx);
      if (!containsRaw(owner)) {
        return [
          { k: "setprop", object: owner, name: String(target.attr ?? ""), value },
        ];
      }
    }
    const names = tupleTargetNames(target);
    if (names) {
      const unpacked = unpackTargets(names, value, ctx);
      if (unpacked) return unpacked;
    }
  }
  return [keepSource(item, ctx)];
}

/** `x: int = 1` — the annotation is dropped; the value is what the graph needs. */
function convertAnnotatedAssign(item: PythonAstNode, ctx: ConvertContext): Stmt[] {
  const target = node(item.target);
  if (target && target.type === "Attribute") {
    // `obj.field: int = 1` writes the field; the annotation is not part of the graph.
    const owner = convertExpression(target.value, ctx);
    const stored = node(item.value);
    const converted: Expr = stored ? convertExpression(stored, ctx) : { k: "num", v: "0" };
    if (!containsRaw(owner) && !containsRaw(converted)) {
      return [
        { k: "setprop", object: owner, name: String(target.attr ?? ""), value: converted },
      ];
    }
  }
  if (!target || target.type !== "Name") {
    ctx.warnings.push("An annotated assignment into a structure was kept as a raw statement.");
    return [raw(item, ctx)];
  }
  const value = node(item.value);
  if (!value) {
    return [assignment(String(target.id ?? "value"), { k: "num", v: "0" }, ctx)];
  }
  const converted = convertExpression(value, ctx);
  if (containsRaw(converted)) return [keepSource(item, ctx)];
  return [assignment(String(target.id ?? "value"), converted, ctx)];
}

/** `x += 1` → `x = x + 1`. */
function convertAugmentedAssign(item: PythonAstNode, ctx: ConvertContext): Stmt[] {
  const target = node(item.target);
  const readonly = target ? convertExpression(target, ctx) : null;
  if (target && (target.type === "Attribute" || target.type === "Subscript")) {
    // `obj.field += 1` / `items[k] += 1` read the slot, combine and write it back.
    const op = BIN_OPS[operatorName(item.op)];
    const stored = convertExpression(item.value, ctx);
    if (op && readonly && !containsRaw(readonly) && !containsRaw(stored)) {
      const combined: Expr = { k: "bin", op, a: readonly, b: stored };
      if (target.type === "Attribute") {
        return [
          { k: "setprop", object: convertExpression(target.value, ctx), name: String(target.attr ?? ""), value: combined },
        ];
      }
      if (node(target.slice)?.type !== "Slice") {
        return [
          {
            k: "setitem",
            container: convertExpression(target.value, ctx),
            index: convertExpression(target.slice, ctx),
            value: combined,
          },
        ];
      }
    }
    ctx.warnings.push("An augmented assignment into a structure was kept as a raw statement.");
    return [raw(item, ctx)];
  }
  if (!target || target.type !== "Name") {
    ctx.warnings.push("An augmented assignment into a structure was kept as a raw statement.");
    return [raw(item, ctx)];
  }
  const name = String(target.id ?? "value");
  const op = BIN_OPS[operatorName(item.op)];
  const value = op ? convertExpression(item.value, ctx) : null;
  if (!op || !value || containsRaw(value)) return [keepSource(item, ctx)];
  // `x += y` is not `x = x + y` for a list (`+=` extends in place, so other
  // names for the same list see the change), so the operator is kept.
  return [
    {
      k: "augment",
      name,
      op,
      value,
    },
  ];
}

function convertIf(item: PythonAstNode, ctx: ConvertContext): Stmt[] {
  const cond = convertExpression(item.test, ctx);
  if (containsRaw(cond)) return [keepSource(item, ctx)];

  const then = convertBody(nodes(item.body), ctx);
  const orelse = nodes(item.orelse);

  // `elif` arrives as a nested `If` in orelse, which is exactly DimensionalCoder's
  // else-branch shape; `else` blocks convert as-is.
  const nestedElif = orelse.length === 1 && orelse[0].type === "If";
  const otherwise = nestedElif ? convertIf(orelse[0], ctx) : convertBody(orelse, ctx);

  // An elif whose condition has no node cannot become a branch: a raw `elif`
  // line inside the else would not parse, so the whole chain stays source.
  if (nestedElif && otherwise.some((statement) => statement.k === "passthrough")) {
    return [keepSource(item, ctx)];
  }

  return [{ k: "if", cond, then, else: otherwise }];
}

/**
 * Loops. The canvas only offers While, so counted and list loops are lowered by
 * the shared helpers in `./lower` — the same ones the indentation parser calls.
 */
/** The text between `for ` and the header's `:`, or null when unreadable. */
function forHeaderText(item: PythonAstNode, ctx: ConvertContext): string | null {
  const start = item.lineno ?? 0;
  if (!start) return null;
  const firstBody = node(nodes(item.body)[0])?.lineno ?? 0;
  const end = firstBody > start ? firstBody - 1 : start;
  const header = ctx.lines.slice(start - 1, end).join(" ").trim();
  // A trailing comment is not part of the header.
  const withoutComment = header.replace(/\s+#.*$/, "");
  if (!withoutComment.startsWith("for ")) return null;
  const body = withoutComment.slice(4).trim();
  if (!body.endsWith(":")) return null;
  const text = body.slice(0, -1).trim();
  return text || null;
}

/**
 * `for <header>:` → For Each, with the header kept exactly as written.
 *
 * Rebuilding a loop as an index loop turns a generator into a list, breaks
 * iteration over dicts, sets and `enumerate`, cannot unpack `k, v` without
 * indexing, and rewrites text that already works. The For Each node keeps the
 * header and runs its body inside it, so the round trip is the same loop over
 * the same value.
 */
function convertFor(item: PythonAstNode, ctx: ConvertContext): Stmt[] {
  if (nodes(item.orelse).length) {
    // `for … else:` runs its else when the loop was not broken; a For Each node
    // has no such pin, so the whole loop stays source.
    return [
      raw(
        item,
        ctx,
        "A for/else was kept as source: a For Each node has no else branch.",
      ),
    ];
  }
  const header = forHeaderText(item, ctx);
  if (!header) return [keepSource(item, ctx)];
  const target = node(item.target);
  const iterator = node(item.iter);
  const bound = tupleTargetNames(target) ??
    (target?.type === "Name" ? [String(target.id ?? "")] : []);
  // The loop binds its names before the body runs, so a body that assigns one
  // of them assigns instead of declaring a second time.
  for (const name of bound) ctx.declared.add(name);
  const body = convertBody(nodes(item.body), ctx);
  let iterable: Expr | null = iterator ? convertExpression(iterator, ctx) : null;
  // `for x in (0, 1):` walks a literal collection. A tuple stays source in other
  // positions, but here it is the value being iterated, and a list literal is
  // what every target can loop over; the header text still says `(0, 1)`.
  if (iterator && iterator.type === "Tuple") {
    const parts = nodes(iterator.elts).map((entry) => convertExpression(entry, ctx));
    if (parts.every((part) => !containsRaw(part))) iterable = { k: "list", items: parts };
  }
  if (iterable && containsRaw(iterable)) iterable = null;
  return [
    {
      k: "foreach",
      header,
      target: target ? exactSourceOf(ctx, target) : "",
      body,
      ...(iterable ? { iterable } : {}),
    },
  ];
}


/**
 * `raise ValueError(…)` — the exception value goes on the Raise node's pin.
 *
 * A bare `raise` re-throws whatever is being handled, which the generated
 * statement keeps as a raise with no value.
 */
/**
 * CPython serialises an absent field as `{"type": "None"}` rather than null, so
 * `raise` with no exception and `raise X` with no cause both arrive here as a
 * None node. Treat it as absence: it is not an expression that can be emitted.
 */
function expressionOrAbsent(
  value: PythonAstNode | null | undefined,
): PythonAstNode | undefined {
  if (!value) return undefined;
  return String(value.type) === "None" ? undefined : value;
}

function convertRaise(item: PythonAstNode, ctx: ConvertContext): Stmt[] {
  const thrown = expressionOrAbsent(node(item.exc));
  if (!thrown) return [{ k: "raise" }];
  const value = convertExpression(thrown, ctx);
  if (containsRaw(value)) return [keepSource(item, ctx)];
  // `raise X from Y` records Y as __cause__, which is what the traceback shows.
  // The Raise node carries it on its optional Cause pin.
  const causeNode = expressionOrAbsent(node(item.cause));
  if (causeNode) {
    const cause = convertExpression(causeNode, ctx);
    if (containsRaw(cause)) return [keepSource(item, ctx)];
    return [{ k: "raise", value, cause }];
  }
  return [{ k: "raise", value }];
}

/**
 * `try / except / finally` → a Try node with Body, Catch and Finally pins.
 *
 * A Try node carries one handler, so a multi-handler try (and Python's
 * `try … else`, which runs only when nothing was raised) stays source: there is
 * no shape to model them faithfully.
 */
function convertTry(item: PythonAstNode, ctx: ConvertContext): Stmt[] {
  const handlers = nodes(item.handlers);
  if (handlers.length > 1) {
    return [
      raw(
        item,
        ctx,
        `A try with ${handlers.length} except blocks was kept as source: a Try node carries one handler.`,
      ),
    ];
  }
  if (nodes(item.orelse).length) {
    return [
      raw(
        item,
        ctx,
        "A try/else was kept as source: a Try node has no else branch, and its statements must run only when nothing was raised.",
      ),
    ];
  }

  let catchName = "";
  let catchType = "";
  let catchBody: Stmt[] = [];
  const handler = handlers.length ? node(handlers[0]) : undefined;
  if (handler) {
    catchName = typeof handler.name === "string" ? handler.name : "";
    const caught = node(handler.exc_type) ?? node(handler.type);
    catchType = exceptionTypeName(caught);
    if (caught && !catchType) {
      ctx.warnings.push(
        `A handler that catches "${compact(sourceOf(ctx, caught))}" kept the generic Exception clause: one type name fits a Try node.`,
      );
    }
    catchBody = convertBody(nodes(handler.body), ctx);
  }

  return [
    {
      k: "try",
      body: convertBody(nodes(item.body), ctx),
      hasCatch: Boolean(handler),
      catchName,
      catchType,
      catchBody,
      finallyBody: convertBody(nodes(item.finalbody), ctx),
    },
  ];
}

/**
 * The name of the exception class a handler names, e.g. `OSError` or
 * `sqlite3.Error`. Anything else (a tuple of types, a call) has no single name.
 */
function exceptionTypeName(item: PythonAstNode | null | undefined): string {
  if (!item) return "";
  if (item.type === "Name") return String(item.id ?? "");
  if (item.type === "Attribute") {
    const owner = exceptionTypeName(node(item.value));
    const attr = String(item.attr ?? "");
    return owner && attr ? `${owner}.${attr}` : "";
  }
  // `except (OSError, ValueError)` catches any of several types. Python writes it
  // back as the same tuple; the other targets name their own base class.
  if (item.type === "Tuple") {
    const parts = nodes(item.elts).map((entry) => exceptionTypeName(node(entry)));
    return parts.length && parts.every(Boolean) ? `(${parts.join(", ")})` : "";
  }
  return "";
}

/**
 * `with open(path) as handle: …`
 *
 * DimensionalCoder has no With node, so the context manager becomes the value it
 * produces, followed by the block it guards. The implicit close at the end of
 * the block is the one part that cannot be expressed and is reported.
 */
/**
 * The text between `with` and the colon, verbatim.
 *
 * The context expressions stay text because they are what the block closes,
 * and `a as x, b as y` has to keep its order and its aliases.
 */
function withHeaderText(item: PythonAstNode, ctx: ConvertContext): string | null {
  const start = item.lineno ?? 0;
  if (!start) return null;
  const firstBody = node(nodes(item.body)[0])?.lineno ?? 0;
  const end = firstBody > start ? firstBody - 1 : start;
  const header = ctx.lines.slice(start - 1, end).join(" ").trim();
  // A trailing comment is not part of the header.
  const withoutComment = header.replace(/\s+#.*$/, "");
  const body = withoutComment.replace(/^with\s+/, "");
  if (!body.endsWith(":")) return null;
  const text = body.slice(0, -1).trim();
  return text || null;
}

function convertWith(item: PythonAstNode, ctx: ConvertContext): Stmt[] {
  const header = withHeaderText(item, ctx);
  if (!header) return [keepSource(item, ctx)];
  // The With node keeps the header and owns the body, so the block is exited
  // exactly where the source exited it.
  return [{ k: "with", header, body: convertBody(nodes(item.body), ctx) }];
}

/** The source text between the parameter parentheses, or null when unreadable. */
function functionSignature(item: PythonAstNode, ctx: ConvertContext): string | null {
  const start = item.lineno ?? 0;
  if (!start) return null;
  const firstBody = node(nodes(item.body)[0])?.lineno ?? 0;
  const end = firstBody > start ? firstBody - 1 : start;
  const header = ctx.lines.slice(start - 1, end).join(" ");
  const open = header.indexOf("(");
  if (open < 0) return null;
  let depth = 0;
  for (let index = open; index < header.length; index += 1) {
    const char = header[index];
    if (char === "(") depth += 1;
    else if (char === ")") {
      depth -= 1;
      if (depth === 0) return header.slice(open + 1, index).replace(/\s+/g, " ").trim();
    }
  }
  return null;
}

function convertFunction(item: PythonAstNode, ctx: ConvertContext): Stmt {
  const name = String(item.name ?? "myFunction");
  const args = node(item.args);
  const params = args
    ? [...nodes(args.posonlyargs), ...nodes(args.args)].map((entry) => String(entry.arg ?? "arg"))
    : [];
  // `*args` and `**kwargs` bind names inside the body too.
  const vararg = args ? node(args.vararg) : null;
  const kwarg = args ? node(args.kwarg) : null;
  // Parameters are already variables inside the body, so a body that assigns to
  // one assigns it; the function's names are a scope of their own.
  const outerDeclared = ctx.declared;
  ctx.declared = new Set([
    ...params,
    ...(vararg ? [String(vararg.arg ?? "args")] : []),
    ...(kwarg ? [String(kwarg.arg ?? "kwargs")] : []),
  ]);
  const body = convertBody(nodes(item.body), ctx);
  ctx.declared = outerDeclared;

  if (body.length === 1 && body[0].k === "comment") {
    // A lone docstring is documentation, not the body: DimensionalCoder emits its own
    // placeholder for an empty function.
    body.length = 0;
  }
  if (params.length > 6) {
    ctx.warnings.push(
      `"${name}" takes ${params.length} parameters; a studio Function node carries six.`,
    );
  }
  // Defaults, `*args`, `**kwargs` and annotations live in the signature text, so
  // the generated Python accepts exactly the calls the source accepted.
  const signature = functionSignature(item, ctx);
  return { k: "func", name, body, params, ...(signature ? { signature } : {}) };
}

