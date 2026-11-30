import {
  BaseGenerator,
  helperBody,
  helpersFor,
  listElementType,
  type FunctionParam,
  type HelperUnit,
  type ObjectEntry,
  type SwitchSyntax,
} from "./base";
import type { BlueprintEdge, BlueprintNode, LanguageId, PortType } from "../model/types";

export interface Cfg {
  id: LanguageId;
  label: string;
  indentUnit: string;
  litString: (raw: string) => string;
  litList: (raw: string) => string;
  binOp: (op: string, a: string, b: string) => string;
  unaryOp: (op: string, a: string) => string;
  lengthExpr: (arg: string, type: PortType) => string;
  concatExpr: (a: string, b: string) => string;
  /** Package that printing pulls in, for targets with strict imports. */
  printImport?: string;
  stmtDeclare: (name: string, v: string, t: PortType, element?: PortType) => string;
  /** How a name is read. Defaults to the bare identifier (C-like targets). */
  varRef?: (name: string) => string;
  /** Assignment, for targets whose statement shape is not `name = value;`. */
  stmtAssign?: (name: string, v: string) => string;
  /** Compound assignment, for targets with their own append or sigil rules. */
  stmtAugment?: (name: string, op: string, v: string) => string;
  stmtPrint: (v: string, t: PortType) => string;
  /** Comment syntax; defaults to `// text`. */
  stmtComment?: (text: string) => string;
  /** `return`, for targets that spell it differently or omit the semicolon. */
  stmtReturn?: (v: string) => string;
  stmtBreak?: string;
  stmtContinue?: string;
  /** Boolean literal, for targets such as PowerShell's `$true`. */
  litBool?: (raw: string) => string;
  /** What a block writes when it would otherwise be empty. */
  emptyBlock?: string;
  ifHeader: (c: string, hasElse: boolean) => string;
  elseHeader?: string;
  whileHeader: (c: string) => string;
  /** `for (const x of xs)` and its equivalents; null when there is no for-each. */
  forEachHeader?: (target: string, iterable: string, element?: PortType) => string | null;
  /**
   * A for-each whose whole loop clause is already text, as an imported one is:
   * `for (auto&& item : xs)`. Used when the node has no pins to rebuild from.
   */
  rawForEach?: (header: string) => string;
  /** `for i in range(a, b, step)` as this target's counted loop. */
  countedHeader?: (name: string, from: string, to: string, step: string) => string;
  /**
   * Whether a function needs a return on the path that falls off its end.
   * JavaScript returns undefined there, exactly like Python's None.
   */
  fallThroughReturn?: boolean;
  funcHeader: (name: string, ret: PortType | "void", params: string) => string;
  /** Map a studio type onto a concrete parameter type. */
  paramType: (t: PortType) => string;
  /** Render one parameter; defaults to `type name` (C-style). */
  paramDecl?: (type: string, name: string) => string;
  closeBlock: string;
  semi: string;
  /** Appended to whole-number literals, e.g. Java's `L`. */
  numberSuffix?: string;
  /** How the target writes "no value": nullptr, null, nil, None. */
  nullLiteral: string;
  /** A keyed record literal; `use` records a package the code needs. */
  objectLiteral: (entries: ObjectEntry[], use: (module: string) => void) => string;
  /** Throw a value; an empty value means the graph wired none. */
  stmtRaise: (value: string) => string;
  /**
   * Write into a container. `type` is the container's static type, so a target
   * whose lists and maps write differently can tell them apart.
   */
  setItem?: (container: string, index: string, value: string, type: PortType) => string;
  /** `obj.field = value`, for targets that write through an index instead. */
  setProp?: (object: string, name: string, value: string) => string;
  /** `try {`, or null for targets without exceptions. */
  tryHeader: string | null;
  /** `} catch (…) {`, including the block close. */
  catchHeader?: (type: string, name: string) => string;
  /** `} finally {`, or "" for targets with no finally block (C++). */
  finallyHeader: string;
  /** The value a typed function returns when its body falls through. */
  defaultReturn: (t: PortType) => string;
  /** Keep the fall-through return even after an explicit one (Go, Rust). */
  defaultReturnWhenReturned?: boolean;
  /** `} catch (...) {` for targets where a try must have a catch clause. */
  catchAll?: string;
  wrap: (
    main: string[],
    funcs: string[],
    info: { imports: Set<string>; directives: string[] },
  ) => string;
}

const andOr = (op: string) => (op === "and" ? "&&" : op === "or" ? "||" : op);

/** Whether these lines already declare a type, so a shell around them would nest it. */
const declaresType = (lines: string[]) =>
  lines.some((line) =>
    /^\s*(?:public\s+|private\s+|protected\s+|internal\s+|static\s+|abstract\s+|final\s+|sealed\s+|partial\s+)*(?:class|interface|enum|record|struct)\s+\w+/.test(
      line,
    ),
  );

/** Module directives each target understands, so an imported one is copied as written. */
const IMPORT_DIRECTIVES: Record<string, string[]> = {
  cpp: ["#include", "#define", "#pragma", "using", "include"],
  csharp: ["using", "extern"],
  go: ["import", "package"],
  rust: ["use", "extern"],
  java: ["import", "package"],
  javascript: ["import", "export", "const", "require", "//"],
  typescript: ["import", "export", "const", "require", "//"],
  php: ["use ", "require", "include", "//", "#"],
  css: ["@import", "/*"],
  ruby: ["require", "#"],
  dart: ["import", "export", "//"],
  powershell: ["Import-Module", "using ", "#"],
  swift: ["import", "//"],
  pascal: ["uses "],
  c: ["#include", "//"],
  cilk: ["#include", "//"],
  lisp: ["(", ";"],
  // Julia loads modules with `using` or `import`; `#` starts a comment line.
  julia: ["using ", "import ", "#"],
};

const goType = (t: PortType | "void"): string =>
  t === "string"
    ? "string"
    : t === "boolean"
      ? "bool"
      : t === "list"
        ? "[]int"
        : t === "object"
          ? "map[string]string"
          : t === "any"
            ? "interface{}"
            : "int";

const rustType = (t: PortType | "void"): string =>
  t === "string"
    ? "String"
    : t === "boolean"
      ? "bool"
      : t === "list"
        ? "Vec<i64>"
        : t === "object"
          ? "std::collections::HashMap<String, String>"
          : "i64";

/**
 * Native case statements. C-like targets fall through, so each branch closes
 * with `break;`; Go and Swift do not fall through, and PowerShell's arms are
 * `value { ... }` blocks that do fall through until told to break.
 */
const SWITCH_SYNTAX: Partial<Record<LanguageId, SwitchSyntax>> = {};
for (const id of ["c", "cpp", "csharp", "java", "javascript", "typescript", "dart"] as LanguageId[]) {
  SWITCH_SYNTAX[id] = {
    header: (value) => `switch (${value}) {`,
    caseLabel: (value) => `case ${value}:`,
    defaultLabel: "default:",
    close: "}",
    breakStatement: "break;",
    // C and C++ case labels are integer constants, so text is a chain instead.
    integerOnly: id === "c" || id === "cpp",
    // C has no `==` for text: its chain compares with strcmp (`string.h` is
    // part of every C file's fixed header).
    switchTest: id === "c" ? (value, caseValue) => `strcmp(${value}, ${caseValue}) == 0` : undefined,
  };
}
for (const id of ["go", "swift"] as LanguageId[]) {
  SWITCH_SYNTAX[id] = {
    header: (value) => `switch ${value} {`,
    caseLabel: (value) => `case ${value}:`,
    defaultLabel: "default:",
    close: "}",
    breakStatement: "",
  };
}
SWITCH_SYNTAX.powershell = {
  header: (value) => `switch (${value}) {`,
  caseLabel: (value) => `${value} {`,
  defaultLabel: "default {",
  close: "}",
  breakStatement: "break",
};

export class CLikeGenerator extends BaseGenerator {
  id: LanguageId;
  label: string;
  protected indentUnit: string;
  private cfg: Cfg;

  protected override switchSyntax() {
    return SWITCH_SYNTAX[this.id] ?? null;
  }

  constructor(nodes: BlueprintNode[], edges: BlueprintEdge[], cfg: Cfg) {
    super(nodes, edges);
    this.cfg = cfg;
    this.id = cfg.id;
    this.label = cfg.label;
    this.indentUnit = cfg.indentUnit;
  }

  protected get defaultReturnWhenReturned(): boolean {
    return this.cfg.defaultReturnWhenReturned === true;
  }

  protected fallThroughReturn(): boolean {
    return this.cfg.fallThroughReturn !== false;
  }

  protected litNumber(raw: string) {
    const text = raw.trim();
    if (!text) return "0";
    if (Number.isNaN(Number(text))) {
      this.warn(`"${raw}" is not a number for ${this.label}; 0 was used instead.`);
      return "0";
    }
    // Java boxes `long` into `Long`, so an integer literal needs its `L`.
    if (this.cfg.numberSuffix && /^-?\d+$/.test(text)) return `${text}${this.cfg.numberSuffix}`;
    return text;
  }
  protected litString(raw: string) {
    return this.cfg.litString(raw);
  }
  protected litBool(raw: string) {
    if (this.cfg.litBool) return this.cfg.litBool(raw);
    return raw.trim().toLowerCase() === "true" ? "true" : "false";
  }
  protected litList(raw: string) {
    return this.cfg.litList(raw);
  }
  protected binOp(op: string, a: string, b: string) {
    return this.cfg.binOp(andOr(op), a, b);
  }
  protected unaryOp(op: string, a: string) {
    return this.cfg.unaryOp(op === "not" ? "!" : op, a);
  }
  protected callExpr(fn: string, args: string[]) {
    // A qualified call keeps its path (`String::from`, `Math.Max`) and a macro
    // keeps its `!`; only the bare names are checked against reserved words.
    const macro = /^[A-Za-z_]\w*!$/.test(fn);
    const qualified = macro ? fn.slice(0, -1) : fn;
    // Rust resolves modules with `::`; a dotted library path is the canvas's
    // neutral spelling (`serde_json.to_string`), so translate it here.
    const written =
      this.cfg.id === "rust"
        ? qualified
            .split(/:{2}|\./)
            .map((piece) => this.identifier(piece))
            .join("::")
        : qualified
            .split(/(::|\.)/)
            .map((piece) => (piece === "::" || piece === "." ? piece : this.identifier(piece)))
            .join("");
    return `${written}${macro ? "!" : ""}(${args.join(", ")})`;
  }
  protected stmtRaw(text: string) {
    // The importer keeps the tokens of a statement it cannot translate, without
    // the `;`; C-like targets need the terminator or the program will not build.
    // A target that writes no terminators (Julia) gets the line as it came in.
    const body = text.trim();
    if (!body || !this.cfg.semi) return text;
    if (/[;{}]$/.test(body) || /^(#|\/\/|\/\*)/.test(body)) return text;
    return `${text};`;
  }
  protected litNull() {
    return this.cfg.nullLiteral;
  }
  protected objectLiteral(entries: ObjectEntry[]) {
    return this.cfg.objectLiteral(entries, (module) => this.imports.add(module));
  }
  protected stmtRaise(value: string, cause: string) {
    if (!value) {
      this.warn(`"Raise" has nothing connected to "Value"; the ${this.label} statement was skipped.`);
      return "";
    }
    if (cause) {
      // Python's `raise … from …` has no equivalent here; the cause is reported
      // rather than silently rewritten into a different exception.
      this.warn(
        `${this.label} has no \`raise … from …\`; the Cause value was dropped and the value alone is thrown.`,
      );
    }
    return this.cfg.stmtRaise(value);
  }
  protected stmtSetItem(container: string, index: string, value: string, type: PortType) {
    if (this.cfg.setItem) return this.cfg.setItem(container, index, value, type);
    return `${container}[${index}] = ${value}${this.cfg.semi}`;
  }
  protected stmtSetProp(object: string, name: string, value: string) {
    if (this.cfg.setProp) return this.cfg.setProp(object, this.identifier(name), value);
    return `${object}.${this.identifier(name)} = ${value}${this.cfg.semi}`;
  }
  protected tryHeader() {
    return this.cfg.tryHeader;
  }
  protected catchHeader(type: string, name: string) {
    // These languages need a binding to name the error, so an unnamed handler
    // gets one.
    const bound = name || "error";
    return this.cfg.catchHeader
      ? this.cfg.catchHeader(type, bound)
      : `} catch (Exception ${bound}) {`;
  }
  protected finallyHeader() {
    return this.cfg.finallyHeader;
  }
  protected catchAllHeader() {
    return this.cfg.catchAll ?? "";
  }

  /** C++ has no finally, so its cleanup is a scope guard opened before `try`. */
  protected finallyGuard(_nodeId: string) {
    if (this.cfg.id !== "cpp") return null;
    const id = this.blockId();
    return {
      open: `studio_finally_guard __finally${id}([&]() {`,
      close: "});",
    };
  }

  /**
   * Go has no exceptions, so a Try becomes a closure whose deferred function
   * recovers the panic and runs the handler. A `return` inside the body sets the
   * closure's named result, and the graph's next statement runs only when the
   * try finished normally, so the surrounding function really does return.
   */
  protected tryBlock(nodeId: string, depth: number, lines: string[], visited: Set<string>) {
    if (this.cfg.id === "rust") return this.emitRustTry(nodeId, depth, lines, visited);
    if (this.cfg.id !== "go") return null;
    const node = this.nodeMap.get(nodeId);
    if (!node) return null;

    const id = this.blockId();
    const bodyStart = this.execTargets(nodeId, "execOutBody")[0];
    const catchStart = this.execTargets(nodeId, "execOutCatch")[0];
    const finallyStart = this.execTargets(nodeId, "execOutFinally")[0];
    const name = this.identifier(String(node.data.errorName ?? "").trim() || "problem");
    const value = `__value${id}`;
    const done = `__done${id}`;
    const result = `__out${id}`;
    const failure = `__error${id}`;
    const ok = `__ok${id}`;

    const typed = this.functionReturn !== "void";
    const resultType = typed ? goType(this.functionReturn as PortType) : "";
    const signature = typed ? `func() (${result} ${resultType}, ${done} bool)` : `func() (${done} bool)`;
    const finish = typed ? `${done} = true\nreturn` : `${done} = true\nreturn`;
    const assign = typed ? `${result} = ` : "";

    this.emitLines(
      lines,
      depth,
      typed ? `${value}, ${ok} := ${signature} {` : `${ok} := ${signature} {`,
    );
    this.emitLines(lines, depth + 1, "defer func() {");
    this.emitLines(lines, depth + 2, `if ${failure} := recover(); ${failure} != nil {`);
    this.emitLines(lines, depth + 3, `${name} := ${failure}`);
    this.emitLines(lines, depth + 3, `_ = ${name}`);

    const outer = this.returnOverride;
    this.returnOverride = (returned) => `${
      returned ? `${assign}${returned}` : ""
    }\n${finish}`.trim();
    if (catchStart) {
      this.emitBlock(catchStart, depth + 3, lines, visited, true);
    } else {
      this.emitLines(lines, depth + 3, `panic(${failure})`);
    }
    this.returnOverride = outer;

    this.emitLines(lines, depth + 2, "}");
    if (finallyStart) this.emitBlock(finallyStart, depth + 2, lines, visited, true);
    this.emitLines(lines, depth + 1, "}()");

    const bodyReturn = this.returnOverride;
    this.returnOverride = (returned) => `${returned ? `${assign}${returned}` : ""}\n${finish}`.trim();
    this.emitBlock(bodyStart, depth + 1, lines, visited, false);
    this.returnOverride = bodyReturn;
    this.emitLines(lines, depth + 1, typed ? `return ${result}, ${done}` : `return false`);
    this.emitLines(lines, depth, "}()");
    this.emitLines(lines, depth, `if ${ok} {`);
    this.emitLines(lines, depth + 1, typed ? `return ${value}` : "return");
    this.emitLines(lines, depth, "}");

    return { next: this.execTargets(nodeId, "execOut")[0] };
  }

  /**
   * Rust recovers a panic with `catch_unwind`. A typed function carries its
   * result out through `Option<T>`, so a `return` inside the try reaches the
   * caller; the handler is a labelled block so its own `return` stops there.
   */
  private emitRustTry(
    nodeId: string,
    depth: number,
    lines: string[],
    visited: Set<string>,
  ): { next: string | undefined } {
    const node = this.nodeMap.get(nodeId);
    if (!node) return { next: undefined };

    const id = this.blockId();
    const bodyStart = this.execTargets(nodeId, "execOutBody")[0];
    const catchStart = this.execTargets(nodeId, "execOutCatch")[0];
    const finallyStart = this.execTargets(nodeId, "execOutFinally")[0];
    const name = this.identifier(String(node.data.errorName ?? "").trim() || "problem");
    const caught = `__caught${id}`;
    const value = `__value${id}`;
    const out = `__out${id}`;
    const payload = `__payload${id}`;
    const handler = `__handler${id}`;

    const typed = this.functionReturn !== "void";
    const resultType = typed ? rustType(this.functionReturn as PortType) : "";
    if (typed) this.emitLines(lines, depth, `let mut ${out}: Option<${resultType}> = None;`);
    this.emitLines(
      lines,
      depth,
      `let ${caught} = std::panic::catch_unwind(std::panic::AssertUnwindSafe(||${
        typed ? ` -> Option<${resultType}> ` : " "
      }{`,
    );

    const outer = this.returnOverride;
    if (typed) {
      this.returnOverride = (returned) =>
        returned ? `return Some(${returned});` : "return None;";
      this.emitBlock(bodyStart, depth + 1, lines, visited, false);
      this.returnOverride = outer;
      this.emitLines(lines, depth + 1, "None");
    } else {
      // A `return` in a void function exits the closure, which is the same
      // thing it does in the function: no rewriting needed.
      this.emitBlock(bodyStart, depth + 1, lines, visited, false);
    }
    this.emitLines(lines, depth, "}));");

    this.emitLines(lines, depth, `match ${caught} {`);
    this.emitLines(
      lines,
      depth + 1,
      typed ? `Ok(${value}) => ${out} = ${value},` : "Ok(_) => {}",
    );
    if (catchStart) {
      this.emitLines(lines, depth + 1, `Err(${payload}) => '${handler}: {`);
      this.emitLines(lines, depth + 2, `let ${name} = studio_panic_text(&${payload});`);
      this.returnOverride = (returned) =>
        returned ? `${out} = Some(${returned});\nbreak '${handler};` : `break '${handler};`;
      this.emitBlock(catchStart, depth + 2, lines, visited, true);
      this.returnOverride = outer;
      this.emitLines(lines, depth + 1, "}");
    } else {
      this.emitLines(
        lines,
        depth + 1,
        `Err(${payload}) => panic!("{}", studio_panic_text(&${payload})),`,
      );
    }
    this.emitLines(lines, depth, "}");

    if (finallyStart) this.emitBlock(finallyStart, depth, lines, visited, false);
    if (typed) {
      this.emitLines(lines, depth, `if let Some(${value}) = ${out} {`);
      this.emitLines(lines, depth + 1, `return ${value};`);
      this.emitLines(lines, depth, "}");
    }

    return { next: this.execTargets(nodeId, "execOut")[0] };
  }

  protected collectImport(text: string, gap = 0) {
    const body = text.trim();
    if (!body) return;
    const prefixes = IMPORT_DIRECTIVES[this.cfg.id] ?? [];
    if (!prefixes.some((prefix) => body.startsWith(prefix))) return;

    if (this.cfg.id === "go") {
      // Go imports name a package per line, and `package main` is emitted anyway.
      for (const match of body.matchAll(/["']([^"']+)["']/g)) this.imports.add(match[1]);
      return;
    }

    // A preprocessor line ends at the newline; everything else needs a `;`.
    const line =
      body.startsWith("#") || body.endsWith(";") || !this.cfg.semi ? body : `${body}${this.cfg.semi}`;
    // Keep the source's spacing in the header: a blank line between include groups
    // stays where it was.
    if (gap && this.directives.length && this.directives[this.directives.length - 1] !== "") {
      this.directives.push("");
    }
    if (!this.directives.includes(line)) this.directives.push(line);
  }
  protected stmtExpr(value: string) {
    return `${value}${this.cfg.semi}`;
  }
  protected stmtBreak() {
    return this.cfg.stmtBreak ?? `break${this.cfg.semi}`;
  }
  protected stmtContinue() {
    return this.cfg.stmtContinue ?? `continue${this.cfg.semi}`;
  }
  protected lengthExpr(arg: string, type: PortType) {
    return this.cfg.lengthExpr(arg, type);
  }
  protected concatExpr(a: string, b: string) {
    return this.cfg.concatExpr(a, b);
  }
  protected varRef(name: string) {
    return this.cfg.varRef ? this.cfg.varRef(this.identifier(name)) : this.identifier(name);
  }

  protected stmtDeclare(name: string, v: string, t: PortType, element?: PortType) {
    return this.cfg.stmtDeclare(this.identifier(name), v, t, element);
  }
  protected stmtAssign(name: string, v: string) {
    if (this.cfg.stmtAssign) return this.cfg.stmtAssign(this.identifier(name), v);
    return `${this.identifier(name)} = ${v}${this.cfg.semi}`;
  }
  protected stmtAugment(name: string, op: string, v: string) {
    if (this.cfg.stmtAugment) return this.cfg.stmtAugment(this.identifier(name), op, v);
    return `${this.identifier(name)} ${op}= ${v}${this.cfg.semi}`;
  }
  protected stmtPrint(v: string, t: PortType) {
    if (this.cfg.printImport) this.imports.add(this.cfg.printImport);
    return this.cfg.stmtPrint(v, t);
  }
  protected stmtComment(text: string) {
    if (this.cfg.stmtComment) return this.cfg.stmtComment(text);
    return `// ${text.replace(/\n/g, "\n// ")}`;
  }
  protected stmtReturn(v: string) {
    if (this.cfg.stmtReturn) return this.cfg.stmtReturn(v);
    return v ? `return ${v}${this.cfg.semi}` : `return${this.cfg.semi}`;
  }
  protected stmtDefaultReturn(type: PortType) {
    return this.cfg.defaultReturn(type);
  }

  protected ifHeader(c: string, hasElse: boolean) {
    return this.cfg.ifHeader(c, hasElse);
  }
  protected whileHeader(c: string) {
    return this.cfg.whileHeader(c);
  }
  protected forEachSpec(
    header: string,
    target: string,
    iterable: string,
    element?: PortType,
  ): string | null {
    // Nothing is wired to the Over pin, so the header is the loop: an imported
    // `for (auto&& item : xs)` is written back exactly as it came in, which keeps
    // the source's declared types and its iteration order.
    if (!target || !iterable) {
      if (!header) return null;
      return this.cfg.rawForEach ? this.cfg.rawForEach(header) : null;
    }
    // A counted `range(…)` header has a native counted loop in every one of
    // these targets, which is what the source meant and what its types expect.
    const range = this.rangeLoop(header);
    if (range && this.cfg.countedHeader) {
      return this.cfg.countedHeader(range.name, range.from, range.to, range.step);
    }
    if (!target || !iterable) return null;
    return this.cfg.forEachHeader?.(target, iterable, element) ?? null;
  }
  protected funcHeader(name: string, ret: PortType | "void", params: FunctionParam[]) {
    const args = params
      .map((p) => {
        const type = this.cfg.paramType(p.type);
        const paramName = this.identifier(p.name);
        return this.cfg.paramDecl
          ? this.cfg.paramDecl(type, paramName)
          : `${type} ${paramName}`;
      })
      .join(", ");
    return this.cfg.funcHeader(this.identifier(name), ret, args);
  }
  protected elseHeader() {
    return this.cfg.elseHeader ?? "} else {";
  }
  protected closeBlock() {
    return this.cfg.closeBlock;
  }
  protected emptyBlockStatement() {
    return this.cfg.emptyBlock ?? "";
  }
  protected wrap(main: string[], funcs: string[]) {
    return this.cfg.wrap(main, funcs, {
      imports: this.imports,
      directives: this.directives,
    });
  }
}

const indent = (lines: string[], unit: string, times = 1) =>
  lines.map((l) => (l.length ? unit.repeat(times) + l : l));

/** Each item of a List node's Items field, exactly as it was written. */
const listParts = (raw: string) =>
  raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

const listItems = (raw: string) => listParts(raw).join(", ");

/**
 * An imported handler names a type from the source language. C# and Java keep
 * the name only when it is one of their own exception classes; everything else
 * falls back to the base class so the generated program still compiles.
 */
const nativeCatch = (type: string, fallback: string) =>
  /^[A-Z]\w*Exception$/.test(type) ? type : fallback;

/** Value of an object entry as text; `any` values are text already. */
const asText = (entry: ObjectEntry, convert: (value: string) => string) =>
  entry.type === "string" || entry.type === "any" ? entry.value : convert(entry.value);

/**
 * C++ text helpers: split, join, repeat, a character code and one line of
 * input. The target has no library call that returns a container of text, and a
 * header-only helper keeps the file movable.
 */
const CPP_TEXT_HELPERS: HelperUnit[] = [
  [
    "studio_read_file(",
    [
      "inline std::string studio_read_file(const std::string& path) {",
      "    std::ifstream in(path, std::ios::binary);",
      "    if (!in) return \"\";",
      "    std::ostringstream text;",
      "    text << in.rdbuf();",
      "    return text.str();",
      "}",
    ],
  ],
  [
    "studio_write_file(",
    [
      "inline bool studio_write_file(const std::string& path, const std::string& text) {",
      "    std::ofstream out(path, std::ios::binary);",
      "    if (!out) return false;",
      "    out << text;",
      "    return true;",
      "}",
    ],
  ],
  [
    "studio_repeat(",
    [
      "inline std::string studio_repeat(const std::string& text, long long times) {",
      "    std::string out;",
      "    for (long long i = 0; i < times; i += 1) out += text;",
      "    return out;",
      "}",
    ],
  ],
  [
    "studio_read_line(",
    [
      "inline std::string studio_read_line() {",
      "    std::string line;",
      "    std::getline(std::cin, line);",
      "    return line;",
      "}",
    ],
  ],
  [
    "studio_split(",
    [
      "inline std::vector<std::string> studio_split(const std::string& text, const std::string& sep) {",
      "    std::vector<std::string> out;",
      "    if (sep.empty()) { out.push_back(text); return out; }",
      "    size_t at = 0;",
      "    while (true) {",
      "        const size_t found = text.find(sep, at);",
      "        if (found == std::string::npos) { out.push_back(text.substr(at)); break; }",
      "        out.push_back(text.substr(at, found - at));",
      "        at = found + sep.size();",
      "    }",
      "    return out;",
      "}",
    ],
  ],
  [
    "studio_join(",
    [
      "inline std::string studio_join(const std::vector<std::string>& items, const std::string& sep) {",
      "    std::string out;",
      "    for (size_t i = 0; i < items.size(); i += 1) {",
      "        if (i) out += sep;",
      "        out += items[i];",
      "    }",
      "    return out;",
      "}",
    ],
  ],
  [
    "studio_char_code(",
    [
      "inline long long studio_char_code(const std::string& text, long long index) {",
      "    if (index < 0 || index >= static_cast<long long>(text.size())) return 0;",
      "    return static_cast<unsigned char>(text[static_cast<size_t>(index)]);",
      "}",
    ],
  ],
];
/**
 * C++ list and string helpers. studio_list formats its items through
 * studio_item, so the two are one unit: neither is useful without the other.
 */
const CPP_HELPERS: HelperUnit[] = [
  [
    "studio_list(",
    [
      "inline std::string studio_item(const std::string& value) {",
      '    return "\'" + value + "\'";',
      "}",
      "template <class T>",
      "std::string studio_item(const T& value) {",
      "    std::ostringstream out;",
      "    out << value;",
      "    return out.str();",
      "}",
      "// Python prints a list as [1, 2, 3] and quotes its text; this matches it.",
      "template <class T>",
      "std::string studio_list(const std::vector<T>& values) {",
      '    std::string out = "[";',
      "    for (size_t i = 0; i < values.size(); ++i) {",
      '        if (i > 0) out += ", ";',
      "        out += studio_item(values[i]);",
      "    }",
      '    return out + "]";',
      "}",
    ],
  ],
  [
    "studio_append(",
    [
      "template <class T>",
      "std::vector<T> studio_append(std::vector<T> v, T value) {",
      "    v.push_back(value);",
      "    return v;",
      "}",
    ],
  ],
  [
    "studio_sort(",
    [
      "template <class T>",
      "std::vector<T> studio_sort(std::vector<T> v) {",
      "    std::sort(v.begin(), v.end());",
      "    return v;",
      "}",
    ],
  ],
  [
    "studio_reverse(",
    [
      "template <class T>",
      "std::vector<T> studio_reverse(std::vector<T> v) {",
      "    std::reverse(v.begin(), v.end());",
      "    return v;",
      "}",
    ],
  ],
  [
    "studio_concat(",
    [
      "template <class T>",
      "std::vector<T> studio_concat(std::vector<T> a, const std::vector<T>& b) {",
      "    a.insert(a.end(), b.begin(), b.end());",
      "    return a;",
      "}",
    ],
  ],
  [
    "studio_sum(",
    [
      "template <class T>",
      "T studio_sum(const std::vector<T>& v) {",
      "    T total{};",
      "    for (const auto& item : v) total += item;",
      "    return total;",
      "}",
    ],
  ],
  [
    "studio_index_of(",
    [
      "template <class T>",
      "long long studio_index_of(const std::vector<T>& v, T value) {",
      "    for (size_t i = 0; i < v.size(); ++i) if (v[i] == value) return static_cast<long long>(i);",
      "    return -1;",
      "}",
    ],
  ],
  [
    "studio_upper(",
    [
      "inline std::string studio_upper(std::string s) {",
      "    for (auto& c : s) c = static_cast<char>(std::toupper(static_cast<unsigned char>(c)));",
      "    return s;",
      "}",
    ],
  ],
  [
    "studio_lower(",
    [
      "inline std::string studio_lower(std::string s) {",
      "    for (auto& c : s) c = static_cast<char>(std::tolower(static_cast<unsigned char>(c)));",
      "    return s;",
      "}",
    ],
  ],
  [
    "studio_trim(",
    [
      "inline std::string studio_trim(std::string s) {",
      '    const auto first = s.find_first_not_of(" \\t\\n\\r");',
      '    if (first == std::string::npos) return "";',
      '    const auto last = s.find_last_not_of(" \\t\\n\\r");',
      "    return s.substr(first, last - first + 1);",
      "}",
    ],
  ],
  [
    "studio_replace(",
    [
      "inline std::string studio_replace(std::string s, const std::string& from, const std::string& to) {",
      "    if (from.empty()) return s;",
      "    size_t at = 0;",
      "    while ((at = s.find(from, at)) != std::string::npos) {",
      "        s.replace(at, from.size(), to);",
      "        at += to.size();",
      "    }",
      "    return s;",
      "}",
    ],
  ],
  [
    "studio_ends_with(",
    [
      "inline bool studio_ends_with(const std::string& s, const std::string& suffix) {",
      "    return s.size() >= suffix.size() && s.compare(s.size() - suffix.size(), suffix.size(), suffix) == 0;",
      "}",
    ],
  ],
  [
    "studio_to_int(",
    [
      "inline long long studio_to_int(const std::string& s) {",
      "    try { return std::stoll(s); } catch (...) { return 0; }",
      "}",
    ],
  ],
  [
    "studio_map_text(",
    [
      "inline std::string studio_map_text(const std::map<std::string, std::string>& m) {",
      '    std::string out = "{";',
      "    bool first = true;",
      "    for (const auto& entry : m) {",
      '        if (!first) out += ", ";',
      '        out += entry.first + "=" + entry.second;',
      "        first = false;",
      "    }",
      '    return out + "}";',
      "}",
    ],
  ],
  [
    "studio_div(",
    [
      "// Integer division by zero is undefined behavior in C++ (the process dies),",
      "// while Python raises and a Try node is expected to catch it.",
      "inline long long studio_div(long long a, long long b) {",
      '    if (b == 0) throw std::runtime_error("division by zero");',
      "    return a / b;",
      "}",
    ],
  ],
  [
    "studio_mod(",
    [
      "inline long long studio_mod(long long a, long long b) {",
      '    if (b == 0) throw std::runtime_error("division by zero");',
      "    return a % b;",
      "}",
    ],
  ],
  [
    "studio_finally_guard",
    [
      "// ---- studio finally guard: C++ has no finally keyword ----",
      "struct studio_finally_guard {",
      "    std::function<void()> action;",
      "    explicit studio_finally_guard(std::function<void()> run) : action(std::move(run)) {}",
      "    ~studio_finally_guard() { action(); }",
      "    studio_finally_guard(const studio_finally_guard&) = delete;",
      "    studio_finally_guard& operator=(const studio_finally_guard&) = delete;",
      "};",
    ],
  ],
];

/**
 * The standard headers a file needs, decided by the `std::` names it writes.
 * An Import node's own directives are written above these, so a package the
 * graph named keeps its header even when the body never spells it out.
 */
const CPP_INCLUDES: [line: string, needs: string[]][] = [
  [
    "#include <algorithm>",
    [
      "std::sort(",
      "std::reverse(",
      "std::find",
      "std::min(",
      "std::max(",
      "std::clamp(",
      "std::min_element(",
      "std::max_element(",
    ],
  ],
  ["#include <cctype>", ["std::toupper(", "std::tolower("]],
  [
    "#include <cmath>",
    [
      "std::ceil(",
      "std::floor(",
      "std::round(",
      "std::sqrt(",
      "std::pow(",
      "std::fabs(",
      "std::log(",
      "std::exp(",
    ],
  ],
  ["#include <cstdlib>", ["std::abs(", "std::exit", "std::rand(", "std::getenv("]],
  ["#include <fstream>", ["std::ifstream", "std::ofstream"]],
  ["#include <exception>", ["std::exception"]],
  ["#include <functional>", ["std::function<"]],
  ["#include <iostream>", ["std::cout", "std::cerr", "std::cin", "std::endl"]],
  ["#include <map>", ["std::map<"]],
  ["#include <sstream>", ["std::ostringstream"]],
  ["#include <stdexcept>", ["std::runtime_error"]],
  ["#include <string>", ["std::string", "std::getline", "std::stoll", "std::to_string"]],
  ["#include <utility>", ["std::move("]],
  ["#include <vector>", ["std::vector"]],
];

const CS_HELPERS: HelperUnit[] = [
  [
    "StudioJson(",
    [
      "// The default encoder escapes quotes and non-ASCII as \\uXXXX, which would",
      "// not match the compact JSON the other targets write; these options keep the",
      "// text the same in every language.",
      "static readonly System.Text.Json.JsonSerializerOptions StudioJsonOptions = new System.Text.Json.JsonSerializerOptions { Encoder = System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping };",
      "static string StudioJson(object value) { return System.Text.Json.JsonSerializer.Serialize(value, StudioJsonOptions); }",
    ],
  ],
  [
    "StudioMin(",
    [
      "static int StudioMin(List<int> v) { if (v.Count == 0) return 0; var best = v[0]; foreach (var item in v) if (item < best) best = item; return best; }",
    ],
  ],
  [
    "StudioMax(",
    [
      "static int StudioMax(List<int> v) { if (v.Count == 0) return 0; var best = v[0]; foreach (var item in v) if (item > best) best = item; return best; }",
    ],
  ],
  [
    "StudioReadFile(",
    ['static string StudioReadFile(string path) { try { return System.IO.File.ReadAllText(path); } catch { return ""; } }'],
  ],
  [
    "StudioWriteFile(",
    [
      "static bool StudioWriteFile(string path, string text) { try { System.IO.File.WriteAllText(path, text); return true; } catch { return false; } }",
    ],
  ],
  [
    "StudioAppend(",
    [
      "static List<int> StudioAppend(List<int> v, int value) { var copy = new List<int>(v); copy.Add(value); return copy; }",
    ],
  ],
  [
    "StudioSort(",
    ["static List<int> StudioSort(List<int> v) { var copy = new List<int>(v); copy.Sort(); return copy; }"],
  ],
  [
    "StudioReverse(",
    [
      "static List<int> StudioReverse(List<int> v) { var copy = new List<int>(v); copy.Reverse(); return copy; }",
    ],
  ],
  [
    "StudioSum(",
    ["static int StudioSum(List<int> v) { var total = 0; foreach (var item in v) total += item; return total; }"],
  ],
  [
    "StudioConcat(",
    [
      "static List<int> StudioConcat(List<int> a, List<int> b) { var copy = new List<int>(a); copy.AddRange(b); return copy; }",
    ],
  ],
  [
    "StudioToLong(",
    ["static long StudioToLong(string s) { long n; return long.TryParse(s.Trim(), out n) ? n : 0; }"],
  ],
  [
    "StudioMapText(",
    [
      'static string StudioMapText(Dictionary<string, string> m) { var parts = new List<string>(); foreach (var entry in m) parts.Add(entry.Key + "=" + entry.Value); return "{" + string.Join(", ", parts) + "}"; }',
    ],
  ],
  [
    "StudioList(",
    [
      'static string StudioList<T>(List<T> v) { var parts = new List<string>(); foreach (var item in v) parts.Add(item is string s ? "\'" + s + "\'" : (item is null ? "null" : item.ToString())); return "[" + string.Join(", ", parts) + "]"; }',
    ],
  ],
  // C# has no repeat call that keeps a text argument, so the loop is written once.
  [
    "StudioRepeat(",
    [
      "static string StudioRepeat(string text, long times) {",
      '    var out_ = "";',
      "    for (long i = 0; i < times; i += 1) out_ += text;",
      "    return out_;",
      "}",
    ],
  ],
];
/** The packages a Go program's body or helpers name, so imports follow the code. */
const GO_PACKAGES: [needle: string, pkg: string][] = [
  ["fmt.", "fmt"],
  ["strconv.", "strconv"],
  ["sort.", "sort"],
  ["bufio.", "bufio"],
  ["strings.", "strings"],
  ["os.", "os"],
];

const GO_HELPERS: HelperUnit[] = [
  [
    "studioJson(",
    [
      "// JSON text for any canvas value: numbers, text, booleans, lists, records.",
      "func studioJson(value any) string {",
      "    data, err := json.Marshal(value)",
      "    if err != nil {",
      '	return ""',
      "    }",
      "    return string(data)",
      "}",
    ],
  ],
  [
    "studioParseJson(",
    [
      "// A parsed JSON value keeps Go's own dynamic shape: map, slice, string,",
      "// float64 or bool, and nil when the text is not JSON.",
      "func studioParseJson(text string) any {",
      "    var value any",
      "    if json.Unmarshal([]byte(text), &value) != nil {",
      "        return nil",
      "    }",
      "    return value",
      "}",
    ],
  ],
  [
    "studioReadFile(",
    [
      "func studioReadFile(path string) string {",
      "    data, err := os.ReadFile(path)",
      "    if err != nil {",
      '        return ""',
      "    }",
      "    return string(data)",
      "}",
    ],
  ],
  [
    "studioWriteFile(",
    [
      "func studioWriteFile(path string, text string) bool {",
      "    return os.WriteFile(path, []byte(text), 0644) == nil",
      "}",
    ],
  ],
  [
    "studioList(",
    [
      "func studioList[T any](v []T) string {",
      '    out := "["',
      "    for i, item := range v {",
      "        if i > 0 {",
      '            out += ", "',
      "        }",
      "        if text, ok := any(item).(string); ok {",
      '            out += "\'" + text + "\'"',
      "        } else {",
      "            out += fmt.Sprint(item)",
      "        }",
      "    }",
      '    return out + "]"',
      "}",
    ],
  ],
  [
    "studioContains(",
    [
      "func studioContains(v []int, value int) bool {",
      "    for _, item := range v {",
      "        if item == value {",
      "            return true",
      "        }",
      "    }",
      "    return false",
      "}",
    ],
  ],
  [
    "studioSum(",
    [
      "func studioSum(v []int) int {",
      "    total := 0",
      "    for _, item := range v {",
      "        total += item",
      "    }",
      "    return total",
      "}",
    ],
  ],
  [
    "studioIndexOf(",
    [
      "func studioIndexOf(v []int, value int) int {",
      "    for i, item := range v {",
      "        if item == value {",
      "            return i",
      "        }",
      "    }",
      "    return -1",
      "}",
    ],
  ],
  [
    "studioReverse(",
    [
      "func studioReverse(v []int) []int {",
      "    out := append([]int{}, v...)",
      "    for i, j := 0, len(out)-1; i < j; i, j = i+1, j-1 {",
      "        out[i], out[j] = out[j], out[i]",
      "    }",
      "    return out",
      "}",
    ],
  ],
  [
    "studioChoose(",
    [
      "// Go has no ternary operator, so Choose is a generic two-arm helper.",
      "func studioChoose[T any](condition bool, a T, b T) T {",
      "    if condition {",
      "        return a",
      "    }",
      "    return b",
      "}",
    ],
  ],
  [
    "studioToInt(",
    [
      "func studioToInt(s string) int {",
      "    n, err := strconv.Atoi(s)",
      "    if err != nil {",
      "        return 0",
      "    }",
      "    return n",
      "}",
    ],
  ],
  [
    "studioSort(",
    [
      "func studioSort(v []int) []int {",
      "    out := append([]int{}, v...)",
      "    sort.Ints(out)",
      "    return out",
      "}",
    ],
  ],
  [
    "studioReadLine(",
    [
      "func studioReadLine() string {",
      "    reader := bufio.NewReader(os.Stdin)",
      "    line, _ := reader.ReadString('\\n')",
      "    return strings.TrimSpace(line)",
      "}",
    ],
  ],
];
/** Java has no type inference on older JDKs, so declarations need a real type. */
const javaType = (t: PortType | "void"): string => {
  switch (t) {
    case "string":
      return "String";
    case "boolean":
      return "boolean";
    case "list":
      return "List<Long>";
    case "object":
      return "Map<String, String>";
    case "void":
      return "void";
    default:
      return "long";
  }
};

const javaListItems = (raw: string) =>
  raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => (/^-?\d+$/.test(s) ? `${s}L` : s))
    .join(", ");

/**
 * Java 8 has no `String.repeat`, and a fresh Scanner per read would swallow
 * buffered input, so both live in the runtime class as one shared helper.
 */
const JAVA_HELPERS: HelperUnit[] = [
  [
    "StudioReadFile(",
    [
      "static String StudioReadFile(String path) {",
      "    try {",
      "        return new String(java.nio.file.Files.readAllBytes(java.nio.file.Paths.get(path)), java.nio.charset.StandardCharsets.UTF_8);",
      "    } catch (Exception error) {",
      '        return "";',
      "    }",
      "}",
    ],
  ],
  [
    "StudioWriteFile(",
    [
      "static boolean StudioWriteFile(String path, String text) {",
      "    try {",
      "        java.nio.file.Files.write(java.nio.file.Paths.get(path), text.getBytes(java.nio.charset.StandardCharsets.UTF_8));",
      "        return true;",
      "    } catch (Exception error) {",
      "        return false;",
      "    }",
      "}",
    ],
  ],
  [
    "studioAppend(",
    [
      "static List<Long> studioAppend(List<Long> v, long value) { List<Long> copy = new ArrayList<>(v); copy.add(value); return copy; }",
    ],
  ],
  [
    "studioSort(",
    [
      "static List<Long> studioSort(List<Long> v) { List<Long> copy = new ArrayList<>(v); Collections.sort(copy); return copy; }",
    ],
  ],
  [
    "studioReverse(",
    [
      "static List<Long> studioReverse(List<Long> v) { List<Long> copy = new ArrayList<>(v); Collections.reverse(copy); return copy; }",
    ],
  ],
  [
    "studioSum(",
    ["static long studioSum(List<Long> v) { long total = 0; for (long item : v) total += item; return total; }"],
  ],
  [
    "studioConcat(",
    [
      "static List<Long> studioConcat(List<Long> a, List<Long> b) { List<Long> copy = new ArrayList<>(a); copy.addAll(b); return copy; }",
    ],
  ],
  [
    "studioIndexOf(",
    ["static long studioIndexOf(List<Long> v, long value) { return v.indexOf(value); }"],
  ],
  [
    "studioToInt(",
    ["static long studioToInt(String s) { try { return Long.parseLong(s.trim()); } catch (Exception e) { return 0; } }"],
  ],
  [
    "studioMap(",
    [
      'static Map<String, String> studioMap(Object... pairs) { Map<String, String> map = new LinkedHashMap<>(); for (int i = 0; i + 1 < pairs.length; i += 2) { map.put(String.valueOf(pairs[i]), String.valueOf(pairs[i + 1])); } return map; }',
    ],
  ],
  [
    "studioList(",
    [
      'static String studioList(List<?> v) { StringBuilder out = new StringBuilder("["); for (int i = 0; i < v.size(); i++) { if (i > 0) out.append(", "); Object item = v.get(i); out.append(item instanceof String ? "\'" + item + "\'" : String.valueOf(item)); } return out.append("]").toString(); }',
    ],
  ],
  [
    "studioRepeat(",
    [
      "static String studioRepeat(String text, long times) {",
      "    StringBuilder out = new StringBuilder();",
      "    for (long i = 0; i < times; i += 1) out.append(text);",
      "    return out.toString();",
      "}",
    ],
  ],
  [
    "studioReadLine(",
    [
      "static Scanner STUDIO_INPUT = null;",
      "static String studioReadLine() {",
      "    if (STUDIO_INPUT == null) STUDIO_INPUT = new Scanner(System.in);",
      '    return STUDIO_INPUT.hasNextLine() ? STUDIO_INPUT.nextLine() : "";',
      "}",
    ],
  ],
];

/** Rust has no map literal, so an Object node becomes one call. */
const RUST_HELPERS: HelperUnit[] = [
  [
    "studio_list(",
    [
      "/// Text as Python prints it: a string keeps its quotes inside a list.",
      "trait StudioText {",
      "    fn studio_text(&self) -> String;",
      "}",
      "impl StudioText for i64 {",
      "    fn studio_text(&self) -> String { self.to_string() }",
      "}",
      "impl StudioText for bool {",
      "    fn studio_text(&self) -> String { self.to_string() }",
      "}",
      "impl StudioText for String {",
      '    fn studio_text(&self) -> String { format!("\'{}\'", self) }',
      "}",
      "fn studio_list<T: StudioText>(v: &[T]) -> String {",
      '    let mut out = String::from("[");',
      "    for (index, item) in v.iter().enumerate() {",
      '        if index > 0 { out.push_str(", "); }',
      "        out.push_str(&item.studio_text());",
      "    }",
      "    out.push(']');",
      "    out",
      "}",
    ],
  ],
  [
    "studio_panic_text(",
    [
      "fn studio_panic_text(payload: &Box<dyn std::any::Any + Send>) -> String {",
      "    if let Some(text) = payload.downcast_ref::<&str>() {",
      "        return text.to_string();",
      "    }",
      "    if let Some(text) = payload.downcast_ref::<String>() {",
      "        return text.clone();",
      "    }",
      '    String::from("error")',
      "}",
    ],
  ],
  [
    "studio_rand(",
    [
      "/// A tiny xorshift generator, seeded from the clock on first use, because",
      "/// Rust's standard library ships no random number generator.",
      "fn studio_rand(low: i64, high: i64) -> i64 {",
      "    use std::cell::Cell;",
      "    use std::time::{SystemTime, UNIX_EPOCH};",
      "    thread_local!(static STUDIO_SEED: Cell<u64> = Cell::new(0));",
      "    let span = (high - low + 1).max(1) as u64;",
      "    let drawn = STUDIO_SEED.with(|cell| {",
      "        let mut x = cell.get();",
      "        if x == 0 {",
      "            x = SystemTime::now()",
      "                .duration_since(UNIX_EPOCH)",
      "                .map(|d| d.as_nanos() as u64)",
      "                .unwrap_or(0x9E3779B97F4A7C15)",
      "                | 1;",
      "        }",
      "        x ^= x << 13;",
      "        x ^= x >> 7;",
      "        x ^= x << 17;",
      "        cell.set(x);",
      "        x",
      "    });",
      "    low + (drawn % span) as i64",
      "}",
    ],
  ],
  [
    "studio_map(",
    [
      "fn studio_map(pairs: &[(&str, String)]) -> std::collections::HashMap<String, String> {",
      "    let mut map = std::collections::HashMap::new();",
      "    for (key, value) in pairs {",
      "        map.insert(key.to_string(), value.clone());",
      "    }",
      "    map",
      "}",
    ],
  ],
];

export const makeJava = (n: BlueprintNode[], e: BlueprintEdge[]) =>
  new CLikeGenerator(n, e, {
    id: "java",
    label: "Java",
    indentUnit: "    ",
    litString: (raw) => JSON.stringify(raw),
    litList: (raw) => {
      if (listElementType(raw) === "string") {
        const items = listParts(raw);
        return items.length
          ? `new ArrayList<>(Arrays.asList(${items.join(", ")}))`
          : `new ArrayList<String>()`;
      }
      const items = javaListItems(raw);
      return items ? `new ArrayList<>(Arrays.asList(${items}))` : `new ArrayList<Long>()`;
    },
    binOp: (op, a, b) => `(${a} ${op} ${b})`,
    unaryOp: (op, a) => `(${op}${a})`,
    lengthExpr: (arg, t) =>
      t === "list" ? `(long) (${arg}).size()` : `(long) (${arg}).length()`,
    concatExpr: (a, b) => `(${a} + ${b})`,
    // Java needs a real element type on a declaration, so a text list says so.
    stmtDeclare: (name, v, t, element) =>
      `${t === "list" && element === "string" ? "List<String>" : javaType(t)} ${name} = ${v};`,
    stmtPrint: (v, t) =>
      t === "list" ? `System.out.println(studioList(${v}));` : `System.out.println(${v});`,
    ifHeader: (c, _hasElse) => `if (${c}) {`,
    whileHeader: (c) => `while (${c}) {`,
    // JDK 8 has no `var`, so both loops declare their variable's type; the
    // element type comes from the iterable's own list literal.
    forEachHeader: (t, i, element) => `for (${element === "string" ? "String" : "long"} ${t} : ${i}) {`,
    rawForEach: (h) => `for (${h}) {`,
    countedHeader: (n, f, to, s) => `for (long ${n} = ${f}; ${n} < ${to}; ${n} += ${s}) {`,
    funcHeader: (name, ret, params) => `static ${javaType(ret)} ${name}(${params}) {`,
    paramType: (t) => javaType(t),
    closeBlock: "}",
    semi: ";",
    nullLiteral: "null",
    numberSuffix: "L",
    defaultReturn: (t) =>
      t === "string"
        ? 'return "";'
        : t === "boolean"
          ? "return false;"
          : t === "list"
            ? "return new ArrayList<>();"
            : t === "object"
              ? "return studioMap();"
              : "return 0;",
    objectLiteral: (entries) =>
      entries.length
        ? `studioMap(${entries.map((e) => `${JSON.stringify(e.key)}, ${e.value}`).join(", ")})`
        : "studioMap()",
    // Java's maps and lists write with put / set rather than brackets.
    setItem: (container, index, value, type) =>
      type === "list"
        ? `${container}.set((int) (${index}), ${value});`
        : `${container}.put(String.valueOf(${index}), ${value});`,
    stmtRaise: (value) => `throw new RuntimeException(String.valueOf(${value}));`,
    tryHeader: "try {",
    catchHeader: (type, name) => `} catch (${nativeCatch(type, "Exception")} ${name}) {`,
    finallyHeader: "} finally {",
    wrap: (main, funcs, info) => {
      const runtime = helpersFor(helperBody(funcs, main), JAVA_HELPERS);
      const header = [
        ...info.directives.filter((line) => line !== "import java.util.*;"),
        "import java.util.*;",
        "",
      ];
      // A file that already declares its own type is written as it stands:
      // wrapping it again would put one class inside another. The runtime helpers
      // still need a home, so they go in a small class of their own beside it.
      if (declaresType([...main, ...funcs])) {
        return [
          ...header,
          ...main,
          ...funcs,
          ...(runtime.length
            ? ["", "class StudioRuntime {", ...indent(runtime, "    "), "}"]
            : []),
          "",
        ].join("\n");
      }
      return [
        ...header,
        "public class Main {",
        ...indent(runtime, "    "),
        ...(runtime.length ? [""] : []),
        ...(funcs.length ? [...indent(funcs, "    "), ""] : []),
        "    public static void main(String[] args) {",
        ...indent(main, "        "),
        "    }",
        "}",
        "",
      ].join("\n");
    },
  });

export const makeCpp = (n: BlueprintNode[], e: BlueprintEdge[]) =>
  new CLikeGenerator(n, e, {
    id: "cpp",
    label: "C++",
    indentUnit: "    ",
    // std::string keeps +, ==, .find and << valid for text, unlike raw char pointers.
    litString: (raw) => `std::string(${JSON.stringify(raw)})`,
    litList: (raw) =>
      listElementType(raw) === "string"
        ? `std::vector<std::string>{${listParts(raw)
            .map((item) => `std::string(${item})`)
            .join(", ")}}`
        : `std::vector<int>{${listItems(raw)}}`,
    binOp: (op, a, b) =>
      op === "/"
        ? `studio_div(${a}, ${b})`
        : op === "%"
          ? `studio_mod(${a}, ${b})`
          : `(${a} ${op} ${b})`,
    unaryOp: (op, a) => `(${op}${a})`,
    lengthExpr: (arg, _t) => `${arg}.size()`,
    concatExpr: (a, b) => `(${a} + ${b})`,
    stmtDeclare: (name, v) => `auto ${name} = ${v};`,
    stmtPrint: (v, t) =>
      t === "list"
        ? // studio_list prints what Python's print does: brackets and quoted text.
          `std::cout << studio_list(${v}) << std::endl;`
        : t === "object"
          ? `std::cout << studio_map_text(${v}) << std::endl;`
          : `std::cout << ${v} << std::endl;`,
    ifHeader: (c, _hasElse) => `if (${c}) {`,
    whileHeader: (c) => `while (${c}) {`,
    forEachHeader: (t, i) => `for (const auto& ${t} : ${i}) {`,
    rawForEach: (h) => `for (${h}) {`,
    countedHeader: (n, f, to, s) =>
      `for (long long ${n} = ${f}; ${n} < ${to}; ${n} += ${s}) {`,
    funcHeader: (name, ret, params) =>
      ret === "void" ? `void ${name}(${params}) {` : `auto ${name}(${params}) {`,
    paramType: (t) =>
      t === "string"
        ? "std::string"
        : t === "boolean"
          ? "bool"
          : t === "list"
            ? "std::vector<int>"
            : t === "object"
              ? "std::map<std::string, std::string>"
              : "long long",
    closeBlock: "}",
    semi: ";",
    nullLiteral: "nullptr",
    objectLiteral: (entries) => {
      const body = entries
        .map(
          (e) =>
            `{${JSON.stringify(e.key)}, ${asText(e, (v) => `std::to_string(${v})`)}}`,
        )
        .join(", ");
      return `std::map<std::string, std::string>{${body}}`;
    },
    stmtRaise: (value) => `throw std::runtime_error(${value});`,
    tryHeader: "try {",
    catchHeader: (_type, name) => `} catch (const std::exception& ${name}) {`,
    // C++ has no finally block; emitTry reports where the cleanup was placed.
    finallyHeader: "",
    catchAll: "} catch (...) {",
    defaultReturn: (t) =>
      t === "string"
        ? "return std::string();"
        : t === "boolean"
          ? "return false;"
          : t === "list" || t === "object"
            ? "return {};"
            : "return 0;",
    wrap: (main, funcs, info) => {
      const body = helperBody(funcs, main);
      const section = (heading: string, lines: string[]) =>
        lines.length ? [heading, ...lines] : [];
      const sections = [
        section(
          "// ---- studio runtime helpers (list and string operations) ----",
          helpersFor(body, CPP_HELPERS),
        ),
        section(
          "// ---- text helpers: split, join, repeat and character codes ----",
          helpersFor(body, CPP_TEXT_HELPERS),
        ),
      ].filter((lines) => lines.length);
      const helpers = sections.flatMap((lines, index) => (index ? ["", ...lines] : lines));
      // A helper can need a header of its own, so the includes are decided from
      // the body and the helpers together.
      const written = [body, ...helpers].join("\n");
      const includes = CPP_INCLUDES.filter(([, needs]) =>
        needs.some((need) => written.includes(need)),
      ).map(([line]) => line);
      const header = [
        ...includes,
        // Includes the graph asked for, minus the ones already written above.
        ...info.directives.filter(
          (line) => line !== "using namespace std;" && !includes.includes(line),
        ),
      ];
      return [
        ...header,
        // Print writes `std::cout`, so the namespace only has to be visible when
        // something was included for an imported statement to rely on.
        ...(header.length ? ["", "using namespace std;", ""] : []),
        ...helpers,
        ...(helpers.length ? [""] : []),
        ...(funcs.length ? [...funcs, ""] : []),
        "int main() {",
        ...indent(main, "    "),
        "    return 0;",
        "}",
        "",
      ].join("\n");
    },
  });

export const makeCSharp = (n: BlueprintNode[], e: BlueprintEdge[]) =>
  new CLikeGenerator(n, e, {
    id: "csharp",
    label: "C#",
    indentUnit: "    ",
    litString: (raw) => JSON.stringify(raw),
    litList: (raw) =>
      `new List<${listElementType(raw) === "string" ? "string" : "int"}>{${listItems(raw)}}`,
    binOp: (op, a, b) => `(${a} ${op} ${b})`,
    unaryOp: (op, a) => `(${op}${a})`,
    lengthExpr: (arg, t) => (t === "list" ? `${arg}.Count` : `${arg}.Length`),
    concatExpr: (a, b) => `(${a} + ${b})`,
    stmtDeclare: (name, v) => `var ${name} = ${v};`,
    stmtPrint: (v, t) =>
      t === "list"
        ? // StudioList writes the same text Python's print does, text quoted.
          `Console.WriteLine(StudioList(${v}));`
        : t === "object"
          ? `Console.WriteLine(StudioMapText(${v}));`
          : `Console.WriteLine(${v});`,
    ifHeader: (c, _hasElse) => `if (${c}) {`,
    whileHeader: (c) => `while (${c}) {`,
    forEachHeader: (t, i) => `foreach (var ${t} in ${i}) {`,
    rawForEach: (h) => `foreach (${h}) {`,
    countedHeader: (n, f, to, s) => `for (var ${n} = ${f}; ${n} < ${to}; ${n} += ${s})`,
    funcHeader: (name, ret, params) =>
      ret === "void" ? `static void ${name}(${params}) {` : `static dynamic ${name}(${params}) {`,
    paramType: (t) =>
      t === "string"
        ? "string"
        : t === "boolean"
          ? "bool"
          : t === "list"
            ? "List<int>"
            : t === "object"
              ? "Dictionary<string, string>"
              : "long",
    closeBlock: "}",
    semi: ";",
    nullLiteral: "null",
    objectLiteral: (entries) => {
      const body = entries
        .map(
          (e) =>
            `[${JSON.stringify(e.key)}] = ${asText(e, (v) => `(${v}).ToString()`)}`,
        )
        .join(", ");
      return `new Dictionary<string, string> { ${body} }`;
    },
    stmtRaise: (value) => `throw new Exception(${value});`,
    defaultReturn: (t) =>
      t === "string"
        ? 'return "";'
        : t === "boolean"
          ? "return false;"
          : t === "list"
            ? "return new List<int>();"
            : t === "object"
              ? "return new Dictionary<string, string>();"
              : "return 0;",
    tryHeader: "try {",
    catchHeader: (type, name) => `} catch (${nativeCatch(type, "Exception")} ${name}) {`,
    finallyHeader: "} finally {",
    wrap: (main, funcs, info) => {
      const runtime = helpersFor(helperBody(funcs, main), CS_HELPERS);
      const header = [
        "using System;",
        "using System.Collections.Generic;",
        ...info.directives.filter(
          (line) => line !== "using System;" && line !== "using System.Collections.Generic;",
        ),
        "",
      ];
      // Same rule as Java: a type the source declared is kept as it is, and the
      // helpers that would have lived inside the shell get a class of their own.
      if (declaresType([...main, ...funcs])) {
        return [
          ...header,
          ...main,
          ...funcs,
          ...(runtime.length
            ? ["", "static class StudioRuntime {", ...indent(runtime, "    "), "}"]
            : []),
          "",
        ].join("\n");
      }
      return [
        ...header,
        "class Program {",
        ...indent(runtime, "    "),
        ...(runtime.length ? [""] : []),
        ...(funcs.length ? [...indent(funcs, "    "), ""] : []),
        "    static void Main() {",
        ...indent(main, "        "),
        "    }",
        "}",
        "",
      ].join("\n");
    },
  });

export const makeGo = (n: BlueprintNode[], e: BlueprintEdge[]) =>
  new CLikeGenerator(n, e, {
    id: "go",
    label: "Go",
    indentUnit: "    ",
    litString: (raw) => JSON.stringify(raw),
    litList: (raw) =>
      `${listElementType(raw) === "string" ? "[]string" : "[]int"}{${listItems(raw)}}`,
    binOp: (op, a, b) => `(${a} ${op} ${b})`,
    unaryOp: (op, a) => `(${op}${a})`,
    lengthExpr: (arg, _t) => `len(${arg})`,
    concatExpr: (a, b) => `(${a} + ${b})`,
    // `_ = name` marks the variable as used: Go refuses to compile a local
    // that is declared but never read, which a visual graph can easily create.
    stmtDeclare: (name, v) => `${name} := ${v}\n_ = ${name}`,
    printImport: "fmt",
    stmtPrint: (v, t) =>
      t === "list" ? `fmt.Println(studioList(${v}))` : `fmt.Println(${v})`,
    ifHeader: (c, _hasElse) => `if ${c} {`,
    whileHeader: (c) => `for ${c} {`,
    forEachHeader: (t, i) => `for _, ${t} := range ${i} {`,
    rawForEach: (h) => `for ${h} {`,
    countedHeader: (n, f, to, s) => `for ${n} := ${f}; ${n} < ${to}; ${n} += ${s} {`,
    funcHeader: (name, ret, params) =>
      ret === "void" ? `func ${name}(${params}) {` : `func ${name}(${params}) ${goType(ret)} {`,
    paramType: (t) => goType(t),
    // Go puts the name before the type: `a int`.
    paramDecl: (type, name) => `${name} ${type}`,
    closeBlock: "}",
    semi: "",
    nullLiteral: "nil",
    objectLiteral: (entries, use) => {
      const body = entries
        .map((e) => {
          if (e.type === "string" || e.type === "any") {
            return `${JSON.stringify(e.key)}: ${e.value}`;
          }
          use("fmt");
          return `${JSON.stringify(e.key)}: fmt.Sprint(${e.value})`;
        })
        .join(", ");
      return `map[string]string{${body}}`;
    },
    stmtRaise: (value) => `panic(${value})`,
    defaultReturnWhenReturned: true,
    defaultReturn: (t) =>
      t === "string"
        ? 'return ""'
        : t === "boolean"
          ? "return false"
          : t === "list"
            ? "return []int{}"
            : t === "object"
              ? "return map[string]string{}"
              : "return 0",
    // Go's try/catch is emitted by the generator itself (defer + recover).
    tryHeader: null,
    finallyHeader: "",
    wrap: (main, funcs, info) => {
      const body = helperBody(funcs, main);
      const helpers = helpersFor(body, GO_HELPERS);
      // A helper pulls in the package it uses, and Go refuses to compile an
      // import nothing refers to, so the list is read from the finished text.
      const written = [body, ...helpers].join("\n");
      const pkgs = new Set(info.imports);
      for (const [needle, pkg] of GO_PACKAGES) if (written.includes(needle)) pkgs.add(pkg);
      const sorted = [...pkgs].sort();
      const imports =
        sorted.length === 0
          ? []
          : sorted.length === 1
            ? [`import "${sorted[0]}"`]
            : ["import (", ...sorted.map((p) => `\t"${p}"`), ")"];
      return [
        "package main",
        "",
        ...imports,
        ...(imports.length ? [""] : []),
        ...helpers,
        ...(helpers.length ? [""] : []),
        ...funcs,
        "func main() {",
        ...indent(main, "    "),
        "}",
        "",
      ].join("\n");
    },
  });

export const makeRust = (n: BlueprintNode[], e: BlueprintEdge[]) =>
  new CLikeGenerator(n, e, {
    id: "rust",
    label: "Rust",
    indentUnit: "    ",
    // Owned strings keep literals, function parameters and return values the
    // same type everywhere in the generated program.
    litString: (raw) => `String::from(${JSON.stringify(raw)})`,
    litList: (raw) =>
      listElementType(raw) === "string"
        ? `vec![${listParts(raw)
            .map((item) => `String::from(${item})`)
            .join(", ")}]`
        : `vec![${listItems(raw)}]`,
    binOp: (op, a, b) => `(${a} ${op} ${b})`,
    unaryOp: (op, a) => `(${op}${a})`,
    lengthExpr: (arg, _t) => `${arg}.len() as i64`,
    concatExpr: (a, b) => `format!("{}{}", ${a}, ${b})`,
    stmtDeclare: (name, v) => `let mut ${name} = ${v};`,
    // studio_list writes what Python's print(list) does; a map keeps {:?}.
    stmtPrint: (v, t) =>
      t === "list"
        ? `println!("{}", studio_list(&${v}));`
        : t === "object"
          ? `println!("{:?}", ${v});`
          : `println!("{}", ${v});`,
    ifHeader: (c, _hasElse) => `if ${c} {`,
    whileHeader: (c) => `while ${c} {`,
    forEachHeader: (t, i) => `for ${t} in ${i} {`,
    rawForEach: (h) => `for ${h} {`,
    countedHeader: (n, f, to, s) =>
      s === "1"
        ? `for ${n} in ${f}..${to} {`
        : `for ${n} in (${f}..${to}).step_by(${s} as usize) {`,
    funcHeader: (name, ret, params) =>
      ret === "void" ? `fn ${name}(${params}) {` : `fn ${name}(${params}) -> ${rustType(ret)} {`,
    paramType: (t) =>
      t === "string"
        ? "String"
        : t === "boolean"
          ? "bool"
          : t === "list"
            ? "Vec<i64>"
            : t === "object"
              ? "std::collections::HashMap<String, String>"
              : "i64",
    // Rust uses `name: Type`.
    paramDecl: (type, name) => `${name}: ${type}`,
    closeBlock: "}",
    semi: ";",
    nullLiteral: "None",
    objectLiteral: (entries) =>
      `studio_map(&[${entries
        .map((e) => `(${JSON.stringify(e.key)}, format!("{}", ${e.value}))`)
        .join(", ")}])`,
    // A Rust HashMap has no bracket write; a Vec does.
    setItem: (container, index, value, type) =>
      type === "list"
        ? `${container}[(${index}) as usize] = ${value};`
        : `${container}.insert(format!("{}", ${index}), ${value});`,
    stmtRaise: (value) => `panic!("{}", ${value});`,
    defaultReturnWhenReturned: true,
    defaultReturn: (t) =>
      t === "string"
        ? "return String::new();"
        : t === "boolean"
          ? "return false;"
          : t === "list"
            ? "return Vec::new();"
            : t === "object"
              ? "return std::collections::HashMap::new();"
              : "return 0;",
    // Rust errors are values (Result), not thrown: emitTry reports the body-only form.
    tryHeader: null,
    finallyHeader: "",
    wrap: (main, funcs, info) => {
      const body = helperBody(funcs, main);
      const helpers = helpersFor(body, RUST_HELPERS);
      return [
        ...info.directives,
        ...(info.directives.length ? [""] : []),
        ...helpers,
        ...(helpers.length ? [""] : []),
        ...funcs,
        "fn main() {",
        ...indent(main, "    "),
        "}",
        "",
      ].join("\n");
    },
  });
