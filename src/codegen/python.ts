import { BaseGenerator, type FunctionParam, type ObjectEntry } from "./base";
import type { LanguageId, PortType } from "../model/types";

/**
 * Only real Python keywords are off limits. Names like `int`, `print`, `list`
 * or `str` are ordinary identifiers here: shadowing them is legal Python, and
 * renaming them would change what the imported program does.
 */
const PYTHON_KEYWORDS = new Set([
  "and", "as", "assert", "async", "await", "break", "class", "continue", "def",
  "del", "elif", "else", "except", "false", "finally", "for", "from", "global",
  "if", "import", "in", "is", "lambda", "none", "nonlocal", "not", "or", "pass",
  "raise", "return", "true", "try", "while", "with", "yield",
]);

/** Python's operator precedence, loosest first; a plain value is an atom. */
const PY_PREC: Record<string, number> = {
  or: 1,
  and: 2,
  not: 3,
  "==": 4, "!=": 4, "<": 4, "<=": 4, ">": 4, ">=": 4,
  in: 4, "not in": 4, is: 4, "is not": 4,
  "|": 5,
  "^": 6,
  "&": 7,
  "<<": 8, ">>": 8,
  "+": 9, "-": 9,
  "*": 10, "/": 10, "//": 10, "%": 10, "@": 10,
  "**": 12,
};

/** Operators that may be written twice in a row without changing the result. */
const PY_ASSOCIATIVE = new Set(["+", "*", "&", "|", "^", "and", "or"]);

/** Graph operator names that are spelled differently in Python. */
const PY_ALIAS: Record<string, string> = {
  "&&": "and",
  "||": "or",
};

const TWO_CHAR_OPS = new Set(["**", "//", "<<", ">>", "==", "!=", "<=", ">="]);
const ONE_CHAR_OPS = "+-*/%@&|^<>";

/**
 * The loosest operator that sits outside every bracket and string in `text`, or
 * null when the text is a single value (`x`, `f(a)`, `[1, 2]`, `(a + b)`).
 */
function topLevelOperator(text: string): { op: string; prec: number } | null {
  let depth = 0;
  let quote = "";
  let found: { op: string; prec: number } | null = null;
  const consider = (op: string) => {
    const prec = op === "if" || op === "else" ? 0 : (PY_PREC[op] ?? 4);
    if (!found || prec < found.prec) found = { op, prec };
  };
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quote) {
      if (char === "\\") index += 1;
      else if (char === quote) quote = "";
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      continue;
    }
    if (char === "(" || char === "[" || char === "{") {
      depth += 1;
      continue;
    }
    if (char === ")" || char === "]" || char === "}") {
      depth -= 1;
      continue;
    }
    if (depth !== 0) continue;
    if (/[A-Za-z_]/.test(char)) {
      let end = index;
      while (end < text.length && /[A-Za-z0-9_]/.test(text[end])) end += 1;
      const word = text.slice(index, end);
      if (word === "if" || word === "else") consider(word);
      else if (word === "or" || word === "and" || word === "not") consider(word);
      else if (word === "in") consider("in");
      else if (word === "is") consider(text.slice(end).trimStart().startsWith("not") ? "is not" : "is");
      index = end - 1;
      continue;
    }
    const pair = text.slice(index, index + 2);
    if (TWO_CHAR_OPS.has(pair)) {
      consider(pair);
      index += 1;
      continue;
    }
    if (ONE_CHAR_OPS.includes(char)) consider(char);
  }
  return found;
}

export class PythonGenerator extends BaseGenerator {
  id: LanguageId = "python";
  label = "Python";
  protected indentUnit = "    ";

  protected litNumber(raw: string): string {
    const text = raw.trim();
    if (!text) return "0";
    if (Number.isNaN(Number(text))) {
      this.warn(`"${raw}" is not a Python number; 0 was used instead.`);
      return "0";
    }
    return text;
  }
  protected litString(raw: string): string {
    return JSON.stringify(raw);
  }
  protected litBool(raw: string): string {
    return raw.trim().toLowerCase() === "true" ? "True" : "False";
  }
  protected litList(raw: string): string {
    const items = raw
      .split(",")
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
    return `[${items.join(", ")}]`;
  }
  protected binOp(op: string, a: string, b: string): string {
    const py = PY_ALIAS[op] ?? op;
    const prec = PY_PREC[py] ?? 4;
    return `${this.groupOperand(a, py, prec, "left")} ${py} ${this.groupOperand(
      b,
      py,
      prec,
      "right",
    )}`;
  }
  protected unaryOp(op: string, a: string): string {
    return op === "not"
      ? `not ${this.groupOperand(a, "not", 3, "right")}`
      : `-${this.groupOperand(a, "-", 11, "right")}`;
  }
  receiver(text: string): string {
    return topLevelOperator(text) ? `(${text})` : text;
  }

  /**
   * Parenthesise an operand only when Python's grammar needs it.
   *
   * A graph has no idea how its parts were written, so the source's own brackets
   * cannot be recovered; what can be done is to add none that are not needed.
   * Same precedence is where the care is: `a + (b - c)` must keep its brackets
   * (adding `b` and `-c` is not the same sum), while `a + b + c` needs none.
   */
  private groupOperand(
    text: string,
    op: string,
    prec: number,
    side: "left" | "right",
  ): string {
    const top = topLevelOperator(text);
    if (!top) return text;
    if (top.prec !== prec) return top.prec < prec ? `(${text})` : text;
    // Comparisons chain in Python, so `(a < b) == c` must stay bracketed.
    if (prec === 4) return `(${text})`;
    // `**` binds to the right: `(a ** b) ** c` is not `a ** b ** c`.
    if (op === "**") return side === "left" ? `(${text})` : text;
    if (side === "left") return text;
    return top.op === op && PY_ASSOCIATIVE.has(op) ? text : `(${text})`;
  }
  protected callExpr(fn: string, args: string[]): string {
    // A qualified library call keeps its receiver: `math.sqrt`, `np.mean` and
    // `json.loads` are attribute lookups, not one long identifier.
    const name = fn
      .split(".")
      .map((piece) => this.identifier(piece))
      .join(".");
    return `${name}(${args.join(", ")})`;
  }
  protected lengthExpr(arg: string, _type: PortType): string {
    return `len(${arg})`;
  }
  protected concatExpr(a: string, b: string): string {
    return `${this.groupOperand(a, "+", 9, "left")} + ${this.groupOperand(
      b,
      "+",
      9,
      "right",
    )}`;
  }
  protected varRef(name: string): string {
    return this.identifier(name);
  }
  protected litNull(): string {
    return "None";
  }
  protected objectLiteral(entries: ObjectEntry[]): string {
    const fields = entries.map((entry) => `${JSON.stringify(entry.key)}: ${entry.value}`);
    return `{${fields.join(", ")}}`;
  }
  protected stmtRaise(value: string, cause: string): string {
    if (!value) return "raise";
    // `raise X from Y` sets __cause__, so the chained error is what a traceback
    // shows. Without a cause the statement is the plain raise.
    return cause ? `raise ${value} from ${cause}` : `raise ${value}`;
  }
  protected tryHeader(): string | null {
    return "try:";
  }
  protected requiresCatch(): boolean {
    return false;
  }
  protected catchHeader(type: string, name: string): string {
    const caught = type || "Exception";
    // The name is optional in Python, and adding one the source did not have
    // would be text the round trip did not need.
    return name ? `except ${caught} as ${name}:` : `except ${caught}:`;
  }
  protected finallyHeader(): string {
    return "finally:";
  }


  protected stmtDeclare(name: string, value: string, _type: PortType): string {
    return `${this.identifier(name)} = ${value}`;
  }
  protected stmtAssign(name: string, value: string): string {
    return `${this.identifier(name)} = ${value}`;
  }
  protected stmtAugment(name: string, op: string, value: string): string {
    return `${this.identifier(name)} ${op}= ${value}`;
  }
  protected stmtSetItem(container: string, index: string, value: string): string {
    return `${container}[${index}] = ${value}`;
  }
  protected reservedNames(): ReadonlySet<string> {
    return PYTHON_KEYWORDS;
  }

  protected stmtSetProp(object: string, name: string, value: string): string {
    return `${object}.${this.identifier(name)} = ${value}`;
  }
  protected stmtPrint(value: string, _type: PortType): string {
    return `print(${value})`;
  }
  protected stmtComment(text: string): string {
    return `# ${text.replace(/\n/g, "\n# ")}`;
  }
  protected stmtReturn(value: string): string {
    return value ? `return ${value}` : "return";
  }

  protected ifHeader(cond: string, _hasElse: boolean): string {
    return `if ${cond}:`;
  }
  protected elseHeader(): string {
    return "else:";
  }
  protected whileHeader(cond: string): string {
    return `while ${cond}:`;
  }
  protected funcHeader(
    name: string,
    _ret: PortType | "void",
    params: FunctionParam[],
    signature?: string,
  ): string {
    // A signature from the source wins: it carries defaults, *args, **kwargs and
    // annotations that the Param fields cannot express.
    const args = signature?.trim()
      ? signature.trim()
      : params.map((p) => this.identifier(p.name)).join(", ");
    return `def ${this.identifier(name)}(${args}):`;
  }
  protected inlineFunctions(): boolean {
    // Python resolves a name when the line runs, so a function keeps the place
    // the source gave it: module-level values it uses stay above it, and a
    // module-level call still runs in source order.
    return true;
  }
  /** Body lines written before the first import; they stay above the header. */
  private headerSplit = 0;
  /** Whether the first import has been seen, so the split is recorded once. */
  private headerStarted = false;
  protected resetTargetState(): void {
    this.headerSplit = 0;
    this.headerStarted = false;
  }
  protected beforeHeader(lines: string[], depth: number, gap: number): void {
    if (depth !== 0 || this.headerStarted) return;
    this.headerStarted = true;
    // The blank line between the module's opening statements and its imports is
    // spacing those statements had, so it stays with them rather than the header.
    if (lines.length) {
      for (let blank = 0; blank < gap; blank += 1) lines.push("");
    }
    this.headerSplit = lines.length;
  }
  protected fileScopeRaw(): boolean {
    // Python has no separate file scope to defer a class to: written in the flow,
    // it lands in the module in the order the source had it.
    return false;
  }
  protected fallThroughReturn(): boolean {
    // Falling off the end of a Python function already returns None.
    return false;
  }
  protected withHeader(header: string): string | null {
    return header ? `with ${header}:` : null;
  }
  protected forEachSpec(header: string, target: string, iterable: string): string | null {
    // The header is the source text, so `k, v in counts.items()` and
    // `i in range(10)` come back exactly as they were written.
    if (header) return `for ${header}:`;
    if (!target || !iterable) return null;
    return `for ${target} in ${iterable}:`;
  }
  protected emptyBlockStatement(): string {
    return "pass";
  }
  protected closeBlock(): string {
    return "";
  }
  protected wrap(mainLines: string[], funcLines: string[]): string {
    // An Import node may already name the same module, so keep one of each.
    const directives = [...this.directives];
    const imports = [...this.imports]
      .sort()
      .map((name) => `import ${name}`)
      .filter((line) => !directives.includes(line));
    // Anything the source wrote before its first import — a module docstring,
    // usually — is still the first thing in the file, so it stays the module's
    // `__doc__` instead of moving below the header.
    const split = Math.min(this.headerSplit, mainLines.length);
    const header = [
      ...directives,
      ...(directives.length ? [""] : []),
      ...imports,
      ...(imports.length ? [""] : []),
    ];
    const body = mainLines.slice(split);
    // The body's own leading blank lines are the spacing the source had after its
    // imports, so the header must not add another on top of them.
    if (body.length && body[0] === "" && header[header.length - 1] === "") header.pop();
    return [
      ...mainLines.slice(0, split),
      ...header,
      ...funcLines,
      ...body,
    ].join("\n") + "\n";
  }
}
