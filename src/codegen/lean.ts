import type { BlueprintEdge, BlueprintNode, PortType } from "../model/types";
import type { BlockKind, FunctionParam } from "./base";
import { CLikeGenerator, type Cfg } from "./clike";

/**
 * Lean 4.
 *
 * Lean is indentation-based and expression-oriented, so every construct closes
 * with nothing at all: the block ends where the indentation returns.
 *
 * A program is a `def main : IO Unit := do` block, which is where `IO.println`
 * may run. A studio Function is pure, so its body is `Id.run do` — the same
 * `do` notation, run in the identity monad, with an explicit `return` for the
 * value. That keeps one statement model for the canvas: `let mut`, `:=`, `if`,
 * `while` and `for` all work in both places.
 *
 * Numbers are `Int` (or `Float` where the graph writes a decimal), text is
 * `String`, a boolean is `Bool`, and a list is `List Int` / `List String`.
 * Records, mutable fields, exceptions and packages are not part of this target;
 * those nodes are gated in the registry (`LEAN_UNSUPPORTED`).
 */

/** Lean keywords, plus the tactic and module words a user name could collide with. */
const LEAN_RESERVED = new Set([
  "at",
  "by",
  "class",
  "continue",
  "def",
  "deriving",
  "do",
  "else",
  "exact",
  "for",
  "from",
  "fun",
  "have",
  "if",
  "import",
  "in",
  "instance",
  "let",
  "match",
  "mut",
  "namespace",
  "noncomputable",
  "opaque",
  "open",
  "partial",
  "private",
  "prop",
  "protected",
  "return",
  "section",
  "show",
  "sorry",
  "structure",
  "then",
  "theorem",
  "type",
  "variable",
  "where",
  "while",
  "with",
]);

const leanType = (type: PortType | "void", element?: PortType): string =>
  type === "string"
    ? "String"
    : type === "boolean"
      ? "Bool"
      : type === "list"
        ? `List ${element === "string" ? "String" : "Int"}`
        : type === "void"
          ? "Unit"
          : "Int";

/**
 * Sorting a list of numbers. Lean 4 core ships `List.mergeSort` with a relation
 * in either position depending on the version, so the helper is written here as
 * quicksort: unambiguous, pure, and `partial` because filter does not reduce
 * structurally.
 */
const STUDIO_SORT = [
  "partial def studioSortInts (xs : List Int) : List Int :=",
  "  match xs with",
  "  | [] => []",
  "  | head :: tail =>",
  "    studioSortInts (tail.filter (fun x => x ≤ head))",
  "    ++ [head]",
  "    ++ studioSortInts (tail.filter (fun x => !(x ≤ head)))",
].join("\n");

/** Whether an emitted number is written with a fractional part. */
const isDecimal = (value: string) => /\d\.\d/.test(value);

class LeanGenerator extends CLikeGenerator {
  protected reservedNames(): ReadonlySet<string> {
    return LEAN_RESERVED;
  }

  /** Application is juxtaposition: `twice 21`, not `twice(21)`. */
  protected callExpr(fn: string, args: string[]): string {
    const name = fn
      .split(/(\.)/)
      .map((piece) => (piece === "." ? piece : this.identifier(piece)))
      .join("");
    return args.length ? `(${name} ${args.join(" ")})` : name;
  }

  /** Every block ends at the next line with less indentation. */
  protected closeBlockFor(_kind: BlockKind): string {
    return "";
  }

  /**
   * A default return written directly under an explicit one at the same depth is
   * unreachable: the path already ends in `return`. One that follows a *branch*
   * is not, because that branch may not have been taken, and it stays.
   */
  private withoutDeadReturns(lines: string[]): string[] {
    const out: string[] = [];
    const depthOf = (line: string) => line.length - line.trimStart().length;
    for (const line of lines) {
      const text = line.trim();
      const previous = [...out].reverse().find((entry) => entry.trim().length > 0) ?? "";
      const isDefault = /^return (?:0|""|false)$/.test(text);
      const followsReturn = previous.trimStart().startsWith("return");
      if (isDefault && followsReturn && depthOf(previous) === depthOf(line)) continue;
      out.push(line);
    }
    return out;
  }

  /** Functions first, then the `main` do block, which the body is indented into. */
  protected wrap(mainLines: string[], funcLines: string[]): string {
    const lines = [
      "-- Lean 4 — DimensionalCoder",
      "-- Blocks end by indentation; a studio function is `Id.run do`.",
    ];
    if (this.directives.length) lines.push("", ...this.directives);
    const body = [...mainLines, ...funcLines].join("\n");
    if (body.includes("studioSortInts")) lines.push("", STUDIO_SORT);
    const funcs = this.withoutDeadReturns(funcLines);
    if (funcs.length) lines.push("", ...funcs);
    lines.push("", "def main : IO Unit := do");
    for (const line of mainLines) lines.push(line.length ? `  ${line}` : "");
    lines.push("");
    return lines.join("\n");
  }

  /**
   * A function is `def f (a : Int) : Int := Id.run do`. Lean writes each
   * parameter in its own parentheses, and a void function returns `Unit`.
   */
  protected funcHeader(name: string, ret: PortType | "void", params: FunctionParam[]): string {
    const written = params
      .map((param) => ` (${this.identifier(param.name)} : ${leanType(param.type)})`)
      .join("");
    return `def ${this.identifier(name)}${written} : ${leanType(ret)} := Id.run do`;
  }

  /**
   * `for i in [0:3] do` for a counted loop and `for item in xs do` for a list.
   * Lean's range takes a start and a stop, so a step other than one is reported
   * rather than silently dropped.
   */
  protected forEachSpec(
    header: string,
    target: string,
    iterable: string,
    _element?: PortType,
  ): string | null {
    const range = this.rangeLoop(header);
    if (range) {
      if (range.step !== "1") {
        this.warn(
          `Lean's range takes no step, so "${range.name}" counts by 1 instead of ${range.step}.`,
        );
      }
      return `for ${this.identifier(range.name)} in [${range.from}:${range.to}] do`;
    }
    if (!target || !iterable) return null;
    return `for ${this.identifier(target)} in ${iterable} do`;
  }
}

export const makeLean = (nodes: BlueprintNode[], edges: BlueprintEdge[]) => {
  const cfg = {
    id: "lean",
    label: "Lean 4",
    indentUnit: "  ",
    // Lean doubles a backslash and writes the usual escapes; JSON's escaping is
    // exactly that, and it keeps a quote from ending the literal early.
    litString: (raw) => JSON.stringify(raw),
    litList: (raw) => {
      const items = raw
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean);
      return `[${items.join(", ")}]`;
    },
    binOp: (op, a, b) => {
      const words: Record<string, string> = { and: "&&", or: "||" };
      return `(${a} ${words[op] ?? op} ${b})`;
    },
    unaryOp: (op, a) => (op === "not" ? `(!${a})` : `(-${a})`),
    lengthExpr: (arg) => `(${arg}).length`,
    concatExpr: (a, b) => `(${a} ++ ${b})`,
    stmtDeclare: (name, value, type, element) => {
      const annotation =
        type === "string"
          ? " : String"
          : type === "boolean"
            ? " : Bool"
            : type === "list"
              ? ` : ${leanType("list", element)}`
              : type === "number"
                ? isDecimal(value)
                  ? " : Float"
                  : " : Int"
                : "";
      return `let mut ${name}${annotation} := ${value}`;
    },
    // A later write is `:=`; `let mut` made the name mutable. Lean has `+=`
    // notation for some monads, but the plain assignment is what a graph means.
    stmtAssign: (name, value) => `${name} := ${value}`,
    stmtAugment: (name, op, value) => `${name} := (${name} ${op} ${value})`,
    stmtPrint: (value) => `IO.println ${/^\(.*\)$/.test(value) ? value : `(${value})`}`,
    stmtComment: (text) => text.split("\n").map((line) => `-- ${line}`).join("\n"),
    stmtReturn: (value) => (value ? `return ${value}` : "return"),
    ifHeader: (cond) => `if ${cond} then`,
    elseHeader: "else",
    whileHeader: (cond) => `while ${cond} do`,
    // Lean's range has a start and a stop and no step; a stepped loop is
    // reported by forEachSpec, which is the path a header takes.
    countedHeader: (name, from, to) => `for ${name} in [${from}:${to}] do`,
    funcHeader: (name, ret, params) =>
      `def ${name}${params ? ` ${params}` : ""} : ${leanType(ret)} := Id.run do`,
    paramType: (type) => leanType(type),
    paramDecl: (type, name) => `(${name} : ${type})`,
    closeBlock: "",
    semi: "",
    litBool: (raw) => (raw.trim().toLowerCase() === "true" ? "true" : "false"),
    nullLiteral: "none",
    objectLiteral: () => "()",
    stmtRaise: () => "",
    tryHeader: null,
    finallyHeader: "",
    emptyBlock: "pure ()",
    defaultReturn: (type) =>
      type === "string" ? `return ""` : type === "boolean" ? "return false" : "return 0",
    // A typed function must end with a return on every path, including after one
    // written inside a branch.
    defaultReturnWhenReturned: true,
    wrap: (main, funcs, info) => {
      const lines = ["-- Lean 4 — DimensionalCoder", "-- Blocks end by indentation; a studio function is `Id.run do`."];
      if (info.directives.length) lines.push("", ...info.directives);
      if (funcs.length) lines.push("", ...funcs);
      lines.push("", "def main : IO Unit := do");
      for (const line of main) lines.push(line.length ? `  ${line}` : "");
      lines.push("");
      return lines.join("\n");
    },
  } satisfies Cfg;
  return new LeanGenerator(nodes, edges, cfg);
};
