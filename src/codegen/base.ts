import type {
  BlueprintEdge,
  BlueprintNode,
  LanguageId,
  NodeDefinition,
  PortType,
} from "../model/types";
import { getDefinition } from "../model/registry";
import { getBuiltin, type BuiltinSpec } from "../model/builtins";
import { libraryImport } from "../model/libraries";
import type { CodeGenerator, GenerateResult } from "./types";

/**
 * Names that would break at least one target language if used verbatim.
 * A user-typed name that collides gets a trailing underscore.
 */
const RESERVED = new Set([
  "and", "as", "auto", "bool", "break", "case", "catch", "char", "class", "const",
  "continue", "def", "default", "defer", "delete", "do", "double", "dynamic",
  "else", "enum", "export", "extern", "false", "finally", "float", "fn", "for",
  "func", "function", "go", "goto", "if", "impl", "import", "in", "int",
  "interface", "is", "let", "long", "loop", "map", "match", "mod", "mut", "new",
  "nil", "none", "not", "null", "object", "or", "package", "pass", "print", "pub",
  "range", "return", "select", "self", "short", "sizeof", "static", "string",
  "struct", "switch", "this", "throw", "true", "try", "type", "typeof", "union",
  "unsafe", "use", "using", "var", "virtual", "void", "while", "with", "yield",
]);

/**
 * Split an argument list at its top-level commas: `a, b, f(x, y)` has two
 * parts, not three. Quotes and brackets are tracked so a comma inside them is
 * part of the argument.
 */
function splitTopLevel(text: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let quote = "";
  let current = "";
  for (const char of text) {
    if (quote) {
      current += char;
      if (char === quote) quote = "";
      continue;
    }
    if (char === '"' || char === "'" || char === "`") {
      quote = char;
      current += char;
      continue;
    }
    if (char === "(" || char === "[" || char === "{") depth += 1;
    if (char === ")" || char === "]" || char === "}") depth -= 1;
    if (char === "," && depth === 0) {
      parts.push(current.trim());
      current = "";
      continue;
    }
    current += char;
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

/** The values a List node's Items field holds, in order, without the commas. */
export function listValues(raw: string): string[] {
  return raw
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

const NUMBER_LITERAL = /^-?\d+(?:\.\d+)?$/;
const TEXT_LITERAL = /^(["']).*\1$/;

/**
 * The element type a list literal spells out, or undefined when it does not say.
 *
 * A typed target has to write `List<string>` rather than `List<int>`, and the
 * Items field is the only place a graph shows what a list holds: every item a
 * number literal is a number list, every item a quoted string is a text list.
 * Items that are names or calls leave the element type to the target's default.
 */
export function listElementType(raw: string): PortType | undefined {
  const items = listValues(raw);
  if (!items.length) return undefined;
  if (items.every((item) => NUMBER_LITERAL.test(item))) return "number";
  if (items.every((item) => TEXT_LITERAL.test(item))) return "string";
  return undefined;
}

/**
 * One runtime helper: the call that means the generated program uses it, and the
 * lines that write it.
 *
 * Every target used to ship its whole helper library with every file, which put
 * a hundred lines of list, text and exception scaffolding above a ten-line
 * graph. A wrapper now asks for the helpers its own body mentions; a helper that
 * another one calls is pulled in automatically, which is why `studio_list`
 * brings `studio_item` with it.
 */
export type HelperUnit = [call: string, lines: string[]];

/**
 * The units a body needs, in declaration order, separated by a blank line.
 *
 * The call string is a unit's identity and its trigger, so two units never share
 * one. Scanning repeats until nothing new is found, so a dependency of a
 * dependency is reached without being listed anywhere.
 */
export function helpersFor(body: string, units: HelperUnit[]): string[] {
  const chosen = new Set<string>();
  let text = body;
  for (;;) {
    const next = units.find(([call]) => !chosen.has(call) && text.includes(call));
    if (!next) break;
    chosen.add(next[0]);
    text += `\n${next[1].join("\n")}`;
  }
  return units
    .filter(([call]) => chosen.has(call))
    .flatMap(([, lines], index) => (index ? ["", ...lines] : lines));
}

/** The body text a wrapper decides its helpers from: every statement, in order. */
export const helperBody = (...parts: string[][]) => parts.flat().join("\n");

const DEFAULT_DESCRIPTIONS: Record<PortType, string> = {
  any: "a default value",
  number: "0",
  string: "an empty string",
  boolean: "false",
  list: "an empty list",
  object: "a default value",
};

/**
 * Shared graph traversal + expression resolution.
 *
 * The graph has two kinds of pins:
 *  - exec pins (Blueprint-style flow control): execIn / execOut / execOutThen /
 *    execOutElse / execOutBody. Statements are sequenced by following these.
 *  - data pins (in-<port> / out-<port>): values flow between expressions.
 *
 * Subclasses only implement language-specific formatting.
 */
/** The constructs whose closing token can differ between targets. */
export type BlockKind = "if" | "while" | "func" | "try" | "with" | "foreach";

/**
 * A target's own case statement. A target missing from the table is not offered
 * the Switch node at all, so the generator never writes a stand-in for a
 * construct the language does not have.
 */
export interface SwitchSyntax {
  header: (value: string) => string;
  caseLabel: (value: string) => string;
  defaultLabel: string;
  close: string;
  breakStatement: string;
  /**
   * Set by a target whose case statement takes integers only (C, C++): a text
   * switch is written as an if / else-if chain of `switchTest` comparisons.
   */
  integerOnly?: boolean;
  /** How a chain tests text equality; defaults to `value == case`. */
  switchTest?: (value: string, caseValue: string) => string;
}

/** One field of an object literal: its key, its value source and that value's type. */
export interface ObjectEntry {
  key: string;
  value: string;
  type: PortType;
}

/** A parameter of a studio Function node. */
export interface FunctionParam {
  name: string;
  type: PortType;
}

/**
 * Assertions in the target's own spelling. A language missing from this table
 * is not offered the Assert node, so the generator never invents one.
 */
const ASSERT_STATEMENTS: Partial<Record<LanguageId, (cond: string, message: string) => string>> = {
  python: (c, m) => (m ? `assert ${c}, ${m}` : `assert ${c}`),
  cpp: (c, m) =>
    m
      ? `if (!(${c})) { std::cerr << ${m} << std::endl; std::exit(1); }`
      : `if (!(${c})) { std::exit(1); }`,
  csharp: (c, m) => `if (!(${c})) throw new InvalidOperationException(${m || '""'});`,
  rust: (c, m) => (m ? `assert!(${c}, "{}", ${m});` : `assert!(${c});`),
  java: (c, m) => `if (!(${c})) throw new IllegalStateException(${m || '""'});`,
  javascript: (c, m) => `if (!(${c})) throw new Error(${m || '""'});`,
  typescript: (c, m) => `if (!(${c})) throw new Error(${m || '""'});`,
  php: (c, m) => `if (!(${c})) { throw new \\RuntimeException(${m || '""'}); }`,
  ruby: (c, m) => `raise ${m || '"assertion failed"'} unless ${c}`,
  dart: (c, m) => `if (!(${c})) throw StateError(${m || '""'});`,
  powershell: (c, m) => `if (-not (${c})) { throw ${m || '"assertion failed"'} }`,
  swift: (c, m) => `assert(${c}, ${m || '"assertion failed"'})`,
  lua: (c, m) => `assert(${c}, ${m || '"assertion failed"'})`,
  perl: (c, m) => `die ${m || '"assertion failed"'} unless ${c};`,
  bash: (c, m) => `if ! ${c}; then echo ${m || '"assertion failed"'} >&2; exit 1; fi`,
};

/** Stopping the program, in the target's own spelling. */
const EXIT_STATEMENTS: Partial<Record<LanguageId, (code: string) => string>> = {
  python: (c) => `raise SystemExit(${c})`,
  cpp: (c) => `std::exit((int) (${c}));`,
  csharp: (c) => `Environment.Exit((int) (${c}));`,
  rust: (c) => `std::process::exit(${c} as i32);`,
  java: (c) => `System.exit((int) (${c}));`,
  javascript: (c) => `process.exit(${c});`,
  typescript: (c) => `process.exit(${c});`,
  php: (c) => `exit(${c});`,
  ruby: (c) => `exit(${c})`,
  powershell: (c) => `exit ${c}`,
  lua: (c) => `os.exit(${c})`,
  perl: (c) => `exit(${c});`,
  bash: (c) => `exit ${c}`,
};

export abstract class BaseGenerator implements CodeGenerator {
  abstract id: LanguageId;
  abstract label: string;
  protected abstract indentUnit: string;

  protected nodes: BlueprintNode[];
  protected edges: BlueprintEdge[];
  protected nodeMap: Map<string, BlueprintNode>;
  protected warnings: string[] = [];
  protected varTypes = new Map<string, PortType>();
  /** Element type of a list variable, when its literal spelled one out. */
  private listElements = new Map<string, PortType>();
  /** Modules/packages the generated program must import. */
  protected imports = new Set<string>();
  /** Header lines contributed by Import nodes, in the order they were written. */
  protected readonly directives: string[] = [];
  /** Built-in specs actually used, so wrappers can emit only needed helpers. */
  protected usedBuiltins = new Set<string>();

  private labelSeq = 0;
  /** Unique numbers for the temporaries a target needs inside a block. */
  private blockSeq = 0;
  /** Return type of the function being emitted, for targets that capture it. */
  protected functionReturn: PortType | "void" = "void";
  /**
   * Replaces a plain `return` while a target emits a try body it wraps in a
   * closure (Go, Rust), so a return still reaches the enclosing function.
   */
  protected returnOverride: ((value: string) => string) | null = null;
  private warningKeys = new Set<string>();
  private used = new Set<string>();
  private identifiers = new Map<string, string>();
  /** Function definitions already written, so one is never emitted twice. */
  private emittedFunctions = new Set<string>();
  /** Verbatim statements that only compile at file scope, held for the wrapper. */
  private fileScope: string[] = [];
  /** Blank lines the source had between its header and the first statement. */
  private leadingGap = 0;

  private funcReturned = false;

  /**
   * Go and Rust still need a terminal return after an explicit one (Java and
   * C++ reject the unreachable statement, and C++ cannot deduce `auto`).
   */
  protected get defaultReturnWhenReturned(): boolean {
    return false;
  }
  private inFunction = false;

  constructor(nodes: BlueprintNode[], edges: BlueprintEdge[]) {
    this.nodes = nodes;
    this.edges = edges;
    this.nodeMap = new Map(nodes.map((n) => [n.id, n]));
  }

  // ---- graph helpers ----
  protected def(nodeId: string): NodeDefinition | undefined {
    const n = this.nodeMap.get(nodeId);
    return n ? getDefinition(n.data.definitionId) : undefined;
  }

  /** Record a diagnostic once, even if the same expression is emitted twice. */
  protected warn(message: string) {
    if (this.warningKeys.has(message)) return;
    this.warningKeys.add(message);
    this.warnings.push(message);
  }

  /**
   * Turn an arbitrary user-typed name into a valid identifier for the target
   * language and tell the user when it had to be changed.
   */
  /**
   * Names this target cannot use verbatim. Targets differ, so the set is a
   * hook: Python happily shadows `int` or `print`, while C++ and Java cannot
   * declare them at all, and renaming in Python would change a real name.
   */
  protected reservedNames(): ReadonlySet<string> {
    return RESERVED;
  }

  protected identifier(raw: string): string {
    const cached = this.identifiers.get(raw);
    if (cached) return cached;
    let name = raw.trim().replace(/[^A-Za-z0-9_]/g, "_");
    if (!name || /^[0-9]/.test(name)) name = `_${name || "value"}`;
    if (this.reservedNames().has(name.toLowerCase())) name = `${name}_`;
    if (name !== raw.trim()) {
      this.warn(`The name "${raw}" is not valid in ${this.label}; it was written as "${name}".`);
    }
    this.identifiers.set(raw, name);
    return name;
  }

  /** source node id feeding a data input port, if any */
  protected sourceOf(nodeId: string, port: string): string | undefined {
    const handle = `in-${port}`;
    const e = this.edges.find((x) => x.target === nodeId && x.targetHandle === handle);
    return e?.source;
  }

  /** target node ids reached from an exec output handle */
  protected execTargets(nodeId: string, handle: string): string[] {
    return this.edges
      .filter((e) => e.source === nodeId && e.sourceHandle === handle)
      .map((e) => e.target);
  }

  /** Parameter names declared on a Function node, in order. */
  protected functionParamNames(node: BlueprintNode | undefined): string[] {
    if (!node) return [];
    const names: string[] = [];
    for (let index = 0; index < 6; index += 1) {
      const name = String(node.data[`param${index}`] ?? "").trim();
      if (name) names.push(name);
    }
    return names;
  }

  /** Find a studio Function definition by the name used in a Call node. */
  private findFunction(name: string): BlueprintNode | undefined {
    return this.nodes.find(
      (n) =>
        getDefinition(n.data.definitionId)?.kind === "func" &&
        String(n.data.varName ?? "myFunction").trim() === name.trim(),
    );
  }

  /**
   * Infer a function parameter's type from the calls that pass it a value.
   * Targets that need static types can then emit `long`, `String`, `[]int`
   * etc. instead of guessing from the body alone. Falls back to `any`.
   */
  private inferParamType(fnName: string, index: number): PortType {
    for (const node of this.nodes) {
      const def = getDefinition(node.data.definitionId);
      if (def?.kind !== "call" || def.id !== "call.fn") continue;
      if (String(node.data.fnName ?? "").trim() !== fnName.trim()) continue;
      const src = this.sourceOf(node.id, `arg${index}`);
      if (!src) continue;
      const type = this.staticType(src);
      if (type !== "any") return type;
    }
    return "any";
  }

  private functionParams(node: BlueprintNode | undefined): FunctionParam[] {
    if (!node) return [];
    const name = String(node.data.varName ?? "myFunction");
    return this.functionParamNames(node).map((paramName, index) => ({
      name: paramName,
      type: this.inferParamType(name, index),
    }));
  }

  /** number of exec edges entering a node (used to detect if/else merge points) */
  protected incomingExec(nodeId: string): number {
    return this.edges.filter(
      (e) => e.target === nodeId && (e.targetHandle ?? "").startsWith("exec"),
    ).length;
  }

  /**
   * Static type of the value a node produces, following variable declarations
   * where possible. Generators use it to pick the right print/format form.
   */
  protected staticType(nodeId: string | undefined, seen: Set<string> = new Set()): PortType {
    if (!nodeId || seen.has(nodeId)) return "any";
    const node = this.nodeMap.get(nodeId);
    if (!node) return "any";
    const def = getDefinition(node.data.definitionId);
    if (!def) return "any";
    seen.add(nodeId);

    switch (def.kind) {
      case "literal":
        return def.outputs[0]?.type ?? "any";
      case "variable":
        return this.varTypes.get(String(node.data.varName ?? "")) ?? def.outputs[0]?.type ?? "any";
      case "declare":
      case "assign":
        return (
          this.varTypes.get(String(node.data.varName ?? "")) ??
          this.staticType(this.sourceOf(nodeId, "value"), seen)
        );
      case "call":
      case "unary":
      case "binary":
        return def.outputs[0]?.type ?? "any";
      default:
        return def.outputs[0]?.type ?? "any";
    }
  }

  /**
   * Element type of a list value, when the graph spells one out: a literal's
   * items, or the literal a variable was declared from.
   */
  protected listElementOf(
    nodeId: string | undefined,
    seen: Set<string> = new Set(),
  ): PortType | undefined {
    if (!nodeId || seen.has(nodeId)) return undefined;
    const node = this.nodeMap.get(nodeId);
    if (!node) return undefined;
    const def = getDefinition(node.data.definitionId);
    if (!def) return undefined;
    seen.add(nodeId);
    switch (def.kind) {
      case "literal":
        return def.id === "list.literal"
          ? listElementType(String(node.data.value ?? ""))
          : undefined;
      case "variable":
        return this.listElements.get(String(node.data.varName ?? ""));
      case "declare":
      case "assign":
        return this.listElementOf(this.sourceOf(nodeId, "value"), seen);
      case "builtin":
        // Split Text returns a list whose items are text; the spec says so, so a
        // typed target can declare `List<String>` instead of guessing numbers.
        return def.outputElement;
      default:
        return undefined;
    }
  }

  // ---- expression resolution ----
  protected expr(nodeId: string, seen: Set<string> = new Set()): string {
    if (seen.has(nodeId)) {
      this.warn("A value cycle was detected; a default was used to break it.");
      return this.defaultFor("any");
    }
    const node = this.nodeMap.get(nodeId);
    if (!node) return this.defaultFor("any");
    const def = getDefinition(node.data.definitionId);
    if (!def) return this.defaultFor("any");
    seen.add(nodeId);
    this.used.add(nodeId);

    switch (def.kind) {
      case "literal": {
        if (def.id === "lit.number") return this.litNumber(String(node.data.value ?? "0"));
        if (def.id === "lit.string") return this.litString(String(node.data.value ?? ""));
        if (def.id === "lit.regex") {
          return this.litRegex(String(node.data.value ?? ""), String(node.data.flags ?? ""));
        }
        if (def.id === "lit.boolean") return this.litBool(String(node.data.value ?? "true"));
        if (def.id === "list.literal") return this.litList(String(node.data.value ?? ""));
        if (def.id === "lit.object") return this.objectExpr(nodeId);
        if (def.id === "lit.null") return this.litNull();
        return this.defaultFor(def.outputs[0]?.type ?? "any");
      }
      case "variable":
        return this.varRef(String(node.data.varName ?? "x"));
      case "declare":
      case "assign":
        return this.varRef(String(node.data.varName ?? "x"));
      case "binary": {
        const a = this.exprFor(nodeId, "a", def, seen);
        const b = this.exprFor(nodeId, "b", def, seen);
        if (def.id === "str.concat") return this.concatExpr(a, b);
        // Targets whose comparison depends on the operand type (Perl compares
        // text with `eq`) get the static types alongside the operands.
        const types: [PortType, PortType] = [
          this.staticType(this.sourceOf(nodeId, "a")),
          this.staticType(this.sourceOf(nodeId, "b")),
        ];
        return this.binOpTyped(String(node.data.op ?? "+"), a, b, types);
      }
      case "unary": {
        const a = this.exprFor(nodeId, "a", def, seen);
        return this.unaryOp(String(node.data.op ?? "-"), a);
      }
      case "builtin": {
        const spec = getBuiltin(String(node.data.builtin ?? ""));
        if (!spec) {
          this.warn(`Built-in "${String(node.data.builtin ?? "")}" is not known to this build and was skipped.`);
          return this.defaultFor("any");
        }
        const required = spec.requiredParams ?? spec.params.length;
        const args = spec.params.map((p, index) => {
          const src = this.sourceOf(nodeId, p.id);
          if (src) {
            this.used.add(src);
            return this.expr(src, new Set(seen));
          }
          // An optional trailing pin that is simply unused is not a problem.
          if (index >= required) return "";
          this.warn(
            `"${def.label}" has nothing connected to "${p.label}"; ${DEFAULT_DESCRIPTIONS[p.type]} was used instead.`,
          );
          return this.defaultFor(p.type);
        });
        const connected = spec.params.map((p) => !!this.sourceOf(nodeId, p.id));
        const types = spec.params.map((p) => {
          const src = this.sourceOf(nodeId, p.id);
          return src ? this.staticType(src) : p.type;
        });
        return this.emitBuiltin(spec, args, types, node.data, connected);
      }
      case "call": {
        if (def.id === "call.len") {
          return this.lengthExpr(
            this.exprFor(nodeId, "arg0", def, seen),
            this.staticType(this.sourceOf(nodeId, "arg0")),
          );
        }
        const fnName = String(node.data.fnName ?? "fn");
        // A call to a studio Function may only pass as many values as that
        // function declares parameters. Dropping extras keeps every target
        // compilable instead of emitting `foo(1, 2)` for `def foo():`.
        const target = this.findFunction(fnName);
        // A function whose source signature was kept (`def f(a, *rest, **opts)`)
        // accepts whatever the source passed, so its call is never truncated.
        const signature = target ? String(target.data.signature ?? "").trim() : "";
        const limit =
          target && !signature ? this.functionParamNames(target).length : def.inputs.length;
        const supplied = def.inputs.filter((p) => this.sourceOf(nodeId, p.id));
        if (target && !signature && supplied.length > limit) {
          this.warn(
            `"${fnName}" is called with ${supplied.length} value(s) but defines ${limit} parameter(s); the extras were dropped.`,
          );
        }
        // Copy the visited set per argument: one node may legitimately feed
        // several inputs of the same call.
        const args = supplied
          .slice(0, limit)
          .map((p) => this.expr(this.sourceOf(nodeId, p.id) as string, new Set(seen)));
        // An imported call may carry keyword or starred arguments that have no
        // pin of their own; they are appended exactly as written.
        const extra = String(node.data.extra ?? "").trim();
        if (extra) args.push(extra);
        return this.callExpr(fnName, args);
      }
      default:
        return this.defaultFor(def.outputs[0]?.type ?? "any");
    }
  }

  /** Resolve one input of an expression node, defaulting when unconnected. */
  private exprFor(
    nodeId: string,
    portId: string,
    def: NodeDefinition,
    seen: Set<string>,
  ): string {
    const port = def.inputs.find((p) => p.id === portId);
    const src = this.sourceOf(nodeId, portId);
    if (!src) {
      const type = port?.type ?? "any";
      this.warn(
        `"${def.label}" has nothing connected to "${port?.label ?? portId}"; ${DEFAULT_DESCRIPTIONS[type]} was used instead.`,
      );
      return this.defaultFor(type);
    }
    this.used.add(src);
    // Each branch gets its own visited set so a shared upstream node is not
    // mistaken for a cycle.
    return this.expr(src, new Set(seen));
  }

  /** Resolve a statement input, remembering the value's static type. */
  private inputValue(
    node: BlueprintNode,
    def: NodeDefinition,
    portId: string,
  ): { value: string; type: PortType } {
    const port = def.inputs.find((p) => p.id === portId);
    const src = this.sourceOf(node.id, portId);
    if (!src) {
      const type = port?.type ?? "any";
      this.warn(
        `"${def.label}" has nothing connected to "${port?.label ?? portId}"; ${DEFAULT_DESCRIPTIONS[type]} was used instead.`,
      );
      return { value: this.defaultFor(type), type };
    }
    this.used.add(src);
    return { value: this.expr(src), type: this.staticType(src) };
  }

  // ---- statement emission ----
  generate(): GenerateResult {
    this.warnings = [];
    this.warningKeys.clear();
    this.varTypes.clear();
    this.used.clear();
    this.identifiers.clear();
    this.emittedFunctions.clear();
    this.fileScope.length = 0;
    this.leadingGap = 0;
    this.resetTargetState();
    this.imports.clear();
    this.usedBuiltins.clear();
    this.labelSeq = 0;

    const starts = this.nodes.filter((n) => this.def(n.id)?.kind === "start");
    if (starts.length === 0) {
      return {
        code: this.wrap([this.stmtComment("Add a Start node to begin.")], []),
        warnings: ["No Start node found. Add a Start node and connect your flow."],
      };
    }
    if (starts.length > 1) {
      this.warn(`${starts.length} Start nodes were found; only the first one is used.`);
    }

    // Pre-scan declarations so a call made from a function can see the type of
    // a variable that is declared later in the main flow.
    for (const node of this.nodes) {
      if (getDefinition(node.data.definitionId)?.kind !== "declare") continue;
      const name = String(node.data.varName ?? "x");
      this.varTypes.set(name, this.staticType(this.sourceOf(node.id, "value")));
    }

    // A graph can outlive the target it was built for. Tell the user which
    // nodes the selected language cannot represent instead of dropping them
    // silently.
    for (const node of this.nodes) {
      const def = getDefinition(node.data.definitionId);
      if (!def?.languages) continue;
      if (!def.languages.includes(this.id)) {
        this.warn(
          `"${def.label}" is not supported by ${this.label}; remove it or switch target.`,
        );
      }
    }

    // Functions are emitted first so they can be referenced by calls, unless the
    // target can call a function defined further down (Python), where the
    // source's own order is what the program was written to run in.
    const funcLines: string[] = [];
    const fnVisited = new Set<string>();
    if (!this.inlineFunctions()) {
      for (const n of this.nodes) {
        if (this.def(n.id)?.kind === "func") this.emitFunc(n.id, 0, funcLines, fnVisited);
      }
    }

    const mainLines: string[] = [];
    const visited = new Set<string>();
    this.emitBlock(starts[0].id, 0, mainLines, visited, false);
    // A function the flow never runs into still has to exist: a call can reach it
    // from anywhere, and a definition the canvas holds on its own is not dead
    // code. Whatever the flow did not write in place is collected with the rest.
    if (this.inlineFunctions()) {
      for (const n of this.nodes) {
        if (this.def(n.id)?.kind === "func") this.emitFunc(n.id, 0, funcLines, fnVisited);
      }
    }
    // The wrapper writes one blank line under the header; the source may have had
    // more, and those belong before the first statement, not inside it.
    const headerGap = this.directives.length || this.imports.size ? 1 : 0;
    if (this.leadingGap > headerGap) {
      mainLines.unshift(...Array(this.leadingGap - headerGap).fill(""));
    }

    for (const n of this.nodes) {
      const d = this.def(n.id);
      if (!d?.isStatement) continue;
      if (d.kind === "start" || d.kind === "func") continue;
      if (!this.used.has(n.id)) {
        this.warn(`"${d.label}" is not reachable from Start, so it was not emitted.`);
      }
    }

    return { code: this.wrap(mainLines, [...funcLines, ...this.fileScope]), warnings: this.warnings };
  }

  private indent(depth: number) {
    return this.indentUnit.repeat(depth);
  }

  /** Push one logical statement, which may be several physical lines. */
  protected blockId(): number {
    this.blockSeq += 1;
    return this.blockSeq;
  }

  protected emitLines(lines: string[], depth: number, text: string) {
    if (!text) return;
    for (const line of text.split("\n")) {
      lines.push(line.trim().length ? this.indent(depth) + line : "");
    }
  }

  /**
   * Emit a sequence of statements starting at `startId`, following exec pins,
   * until it reaches a boundary (a merge point, a loop-back, or the end).
   * Returns the continuation node id (a merge point) if one was found.
   *
   * `mergeAware` is true only inside if/else branches, where a node with more
   * than one incoming exec edge marks where the branches rejoin. It is false in
   * the top-level flow and inside loop/function bodies, where a loop header
   * legitimately has a loop-back edge and must still be emitted.
   */
  protected emitBlock(
    startId: string | undefined,
    depth: number,
    lines: string[],
    visited: Set<string>,
    mergeAware: boolean,
    stop?: Set<string>,
  ): string | undefined {
    let cur = startId;
    while (cur) {
      if (visited.has(cur)) return undefined;
      if (stop?.has(cur)) return cur;
      const node = this.nodeMap.get(cur);
      const def = this.def(cur);
      if (!node || !def) return undefined;
      if (mergeAware && cur !== startId && this.incomingExec(cur) > 1 && def.kind !== "while") {
        return cur; // merge point — belongs to the parent block
      }
      visited.add(cur);
      this.used.add(cur);
      // Blank lines before a statement keep the regenerated file's layout.
      const gap = Math.min(Number(node.data.gap ?? 0) || 0, 2);
      // An import writes its own spacing into the header, so its gap is not also
      // written into the body (the first one is handled below).
      if (gap && def.kind !== "import") {
        if (lines.length) {
          for (let blank = 0; blank < gap; blank += 1) lines.push("");
        } else if (depth === 0) {
          // The first statement after the file header. The wrapper already writes
          // one blank line there, so only the extra ones are remembered.
          this.leadingGap = gap;
        }
      }

      switch (def.kind) {
        case "start":
          cur = this.execTargets(cur, "execOut")[0];
          continue;
        case "declare": {
          const name = String(node.data.varName ?? "x");
          const { value } = this.inputValue(node, def, "value");
          const source = this.sourceOf(cur, "value");
          const type = this.staticType(source);
          // A typed target needs the element type spelled out (`List<string>`)…
          const element = this.listElementOf(source);
          this.varTypes.set(name, type);
          if (element) this.listElements.set(name, element);
          this.emitLines(lines, depth, this.stmtDeclare(name, value, type, element));
          cur = this.execTargets(cur, "execOut")[0];
          continue;
        }
        case "assign": {
          const name = String(node.data.varName ?? "x");
          const { value } = this.inputValue(node, def, "value");
          if (def.id === "var.augment") {
            const op = String(node.data.op ?? "+").replace(/=$/, "");
            this.emitLines(lines, depth, this.stmtAugment(name, op, value));
          } else {
            this.emitLines(lines, depth, this.stmtAssign(name, value));
          }
          cur = this.execTargets(cur, "execOut")[0];
          continue;
        }
        case "setprop": {
          const object = this.inputValue(node, def, "obj").value;
          const { value } = this.inputValue(node, def, "value");
          this.emitLines(lines, depth, this.stmtSetProp(object, String(node.data.name ?? ""), value));
          cur = this.execTargets(cur, "execOut")[0];
          continue;
        }
        case "setitem": {
          const container = this.inputValue(node, def, "container").value;
          const index = this.inputValue(node, def, "index").value;
          const { value } = this.inputValue(node, def, "value");
          const type = this.staticType(this.sourceOf(cur, "container"));
          this.emitLines(lines, depth, this.stmtSetItem(container, index, value, type));
          cur = this.execTargets(cur, "execOut")[0];
          continue;
        }
        case "builtin": {
          // A side-effecting operation is a statement, not a value: it runs where
          // it sits in the flow, in the order the wires say, and nothing has to
          // read a result to make it happen.
          const spec = getBuiltin(String(node.data.builtin ?? ""));
          if (!spec?.sideEffect) {
            this.warn(
              `"${def.label}" is a value node, so it has no effect of its own; its result has to be used.`,
            );
            cur = this.execTargets(cur, "execOut")[0];
            continue;
          }
          if (!spec.emit[this.id]) {
            this.warn(
              `${spec.label} has no ${this.label} code path; the statement was skipped.`,
            );
            cur = this.execTargets(cur, "execOut")[0];
            continue;
          }
          this.used.add(cur);
          this.emitLines(lines, depth, this.stmtExpr(this.expr(cur)));
          cur = this.execTargets(cur, "execOut")[0];
          continue;
        }
        case "print": {
          const { value, type } = this.inputValue(node, def, "value");
          this.emitLines(lines, depth, this.stmtPrint(value, type));
          cur = this.execTargets(cur, "execOut")[0];
          continue;
        }
        case "comment":
          this.emitLines(lines, depth, this.stmtComment(String(node.data.text ?? "")));
          cur = this.execTargets(cur, "execOut")[0];
          continue;
        case "expr": {
          const { value } = this.inputValue(node, def, "value");
          this.emitLines(lines, depth, this.stmtExpr(value));
          cur = this.execTargets(cur, "execOut")[0];
          continue;
        }
        case "raise": {
          // A bare `raise` re-throws the error being handled, so an empty value
          // is meaningful rather than a missing connection.
          const src = this.sourceOf(cur, "value");
          const causeSrc = this.sourceOf(cur, "cause");
          this.emitLines(
            lines,
            depth,
            this.stmtRaise(src ? this.expr(src) : "", causeSrc ? this.expr(causeSrc) : ""),
          );
          cur = this.execTargets(cur, "execOut")[0];
          continue;
        }
        case "break":
          this.emitLines(lines, depth, this.stmtBreak());
          cur = this.execTargets(cur, "execOut")[0];
          continue;
        case "continue":
          this.emitLines(lines, depth, this.stmtContinue());
          cur = this.execTargets(cur, "execOut")[0];
          continue;
        case "import": {
          // Imports belong in the file header, not in the middle of the flow. A
          // target that keeps the source's order can place what came first.
          const selected = String(node.data.library ?? "").trim();
          const imported = selected ? libraryImport(this.id, selected) : undefined;
          this.beforeHeader(lines, depth, gap);
          this.collectImport(
            imported ?? String(node.data.text ?? ""),
            Math.min(Number(node.data.gap ?? 0) || 0, 2),
          );
          cur = this.execTargets(cur, "execOut")[0];
          continue;
        }
        case "raw": {
          const text = String(node.data.text ?? "");
          if (depth === 0 && this.fileScopeRaw(text, node.id)) {
            // Go and Rust declare types and methods at file scope; a function
            // body cannot hold them, so the line is written beside the others.
            this.fileScope.push(this.stmtRaw(text));
          } else {
            this.emitLines(lines, depth, this.stmtRaw(text));
          }
          cur = this.execTargets(cur, "execOut")[0];
          continue;
        }
        case "return": {
          if (!this.inFunction) {
            this.warn(
              "A Return node only makes sense inside a Function; this one sits in the main flow and was skipped.",
            );
            return undefined;
          }
          const src = this.sourceOf(cur, "value");
          const value = src ? this.expr(src) : "";
          this.emitLines(
            lines,
            depth,
            this.returnOverride ? this.returnOverride(value) : this.stmtReturn(value),
          );
          this.funcReturned = true;
          return undefined;
        }
        case "if":
          cur = this.emitIf(cur, depth, lines, visited);
          continue;
        case "switch":
          cur = this.emitSwitch(cur, depth, lines, visited);
          continue;
        case "assert": {
          const condition = this.inputValue(node, def, "condition").value;
          const messageSrc = this.sourceOf(cur, "message");
          const message = messageSrc ? this.expr(messageSrc) : "";
          const text = this.stmtAssert(condition, message);
          if (!text) {
            this.warn("This target has no assertion of its own; the Assert node was skipped.");
          } else {
            this.emitLines(lines, depth, text);
          }
          cur = this.execTargets(cur, "execOut")[0];
          continue;
        }
        case "exit": {
          const codeSrc = this.sourceOf(cur, "code");
          const code = codeSrc ? this.expr(codeSrc) : "0";
          const text = this.stmtExit(code);
          if (!text) {
            this.warn("This target cannot stop the program from here; the Exit node was skipped.");
            return undefined;
          }
          this.emitLines(lines, depth, text);
          return undefined;
        }
        case "while":
          cur = this.emitWhile(cur, depth, lines, visited);
          continue;
        case "try":
          cur = this.emitTry(cur, depth, lines, visited);
          continue;
        case "with":
          cur = this.emitWith(cur, depth, lines, visited);
          continue;
        case "foreach":
          cur = this.emitForEach(cur, depth, lines, visited);
          continue;
        case "func":
          if (this.inlineFunctions()) {
            // The definition is a statement of this flow: write it here, then
            // carry on with whatever runs after it in the source.
            this.emitFunc(cur, depth, lines, visited);
            cur = this.execTargets(cur, "execOut")[0];
            continue;
          }
          // This target hoists every definition to the top of the file, so the
          // definition is already written and the flow carries on past it.
          cur = this.execTargets(cur, "execOut")[0];
          continue;
        case "group":
          cur = this.execTargets(cur, "execOut")[0];
          continue;
        default:
          this.warn(`"${def.label}" cannot run as a statement, so the flow stops here.`);
          return undefined;
      }
    }
    return undefined;
  }

  /**
   * Emit a whole branch at its own depth.
   *
   * A branch is a chain of statements ending on the node that follows the
   * construct, so the walk stops when it reaches one of the caller's
   * continuations. Emitting only the first statement and handing the rest back
   * would place them after the construct, at the wrong depth.
   */
  private emitBranch(
    start: string | undefined,
    depth: number,
    lines: string[],
    visited: Set<string>,
    stop: (string | undefined)[],
  ): void {
    const ends = new Set(stop.filter(Boolean) as string[]);
    let cur = start;
    while (cur) {
      if (ends.has(cur) || visited.has(cur)) return;
      cur = this.emitBlock(cur, depth, lines, visited, true);
    }
  }

  /**
   * The target's own case statement, or null when it has none. A target that
   * returns null is not offered the Switch node at all, so this generator never
   * writes a plausible-looking stand-in for a construct the language lacks.
   */
  protected switchSyntax(): SwitchSyntax | null {
    return null;
  }

  /** `assert <condition>` in the target's own spelling. */
  protected stmtAssert(condition: string, message: string): string | null {
    const write = ASSERT_STATEMENTS[this.id as LanguageId];
    return write ? write(condition, message) : null;
  }

  /** Stop the whole program from inside the flow. */
  protected stmtExit(code: string): string | null {
    const write = EXIT_STATEMENTS[this.id as LanguageId];
    return write ? write(code) : null;
  }

  private emitSwitch(
    nodeId: string,
    depth: number,
    lines: string[],
    visited: Set<string>,
  ): string | undefined {
    const node = this.nodeMap.get(nodeId);
    const def = this.def(nodeId);
    if (!node || !def) return undefined;
    const { value, type } = this.inputValue(node, def, "value");
    const after = this.execTargets(nodeId, "execOut")[0];
    const syntax = this.switchSyntax();
    if (!syntax) {
      this.warn(
        "This target has no case statement, so the Switch node was skipped; use If nodes instead.",
      );
      return after;
    }
    const branches = [0, 1, 2]
      .map((index) => ({
        value: this.sourceOf(nodeId, `case${index}`),
        start: this.execTargets(nodeId, `execOutCase${index}`)[0],
      }))
      .filter((entry) => !!entry.start);
    const defaultStart = this.execTargets(nodeId, "execOutDefault")[0];
    const stops = [...branches.map((entry) => entry.start), defaultStart, after];

    // A target whose case statement takes integers only cannot switch on text;
    // the same equality tests are written as an if / else-if chain instead. The
    // type of the value or of any case is enough to know a chain is needed.
    const textCases =
      type === "string" ||
      branches.some((branch) => !!branch.value && this.staticType(branch.value) === "string");
    if (syntax.integerOnly && textCases) {
      this.emitSwitchChain(depth, lines, visited, value, branches, defaultStart, stops, syntax);
      return after;
    }

    this.emitLines(lines, depth, syntax.header(value));
    for (const branch of branches) {
      if (!branch.value) {
        this.warn(
          "A Switch branch is connected to an exec pin but has no Case value to compare against; that branch was dropped.",
        );
        continue;
      }
      this.emitLines(lines, depth, syntax.caseLabel(this.expr(branch.value)));
      const before = lines.length;
      // A branch must not stop at its own entry pin, or its body never runs.
      const branchStops = stops.filter((id) => id !== branch.start);
      this.emitBranch(branch.start, depth + 1, lines, visited, branchStops);
      if (lines.length === before) this.emitLines(lines, depth + 1, this.emptyBlockStatement());
      if (syntax.breakStatement) this.emitLines(lines, depth + 1, syntax.breakStatement);
    }
    this.emitLines(lines, depth, syntax.defaultLabel);
    const beforeDefault = lines.length;
    if (defaultStart) {
      this.emitBranch(
        defaultStart,
        depth + 1,
        lines,
        visited,
        stops.filter((id) => id !== defaultStart),
      );
    }
    if (lines.length === beforeDefault) {
      this.emitLines(lines, depth + 1, this.emptyBlockStatement());
    }
    // The last label falls out of the switch, which C# rejects and which leaves
    // a C++ label without a statement. A branch that already jumped needs none,
    // and a second `break` after a `return` is unreachable code in Java.
    if (syntax.breakStatement && !/^(?:break|continue|return|throw|goto)\b/.test(this.lastWritten(lines))) {
      this.emitLines(lines, depth + 1, syntax.breakStatement);
    }
    this.emitLines(lines, depth, syntax.close);
    return after;
  }

  /**
   * A text switch on a target whose switch takes integers: one `if` per case in
   * the same order, and the default as the final `else`.
   */
  private emitSwitchChain(
    depth: number,
    lines: string[],
    visited: Set<string>,
    value: string,
    branches: { value: string | undefined; start: string | undefined }[],
    defaultStart: string | undefined,
    stops: (string | undefined)[],
    syntax: SwitchSyntax,
  ): void {
    const equal = syntax.switchTest ?? ((a: string, b: string) => `${a} == ${b}`);
    let opened = false;
    for (const branch of branches) {
      if (!branch.value) {
        this.warn(
          "A Switch branch is connected to an exec pin but has no Case value to compare against; that branch was dropped.",
        );
        continue;
      }
      const test = equal(value, this.expr(branch.value));
      this.emitLines(lines, depth, opened ? `} else if (${test}) {` : `if (${test}) {`);
      opened = true;
      const before = lines.length;
      // A branch must not stop at its own entry pin, or its body never runs.
      this.emitBranch(
        branch.start,
        depth + 1,
        lines,
        visited,
        stops.filter((id) => id !== branch.start),
      );
      if (lines.length === before) this.emitLines(lines, depth + 1, this.emptyBlockStatement());
    }
    if (!defaultStart) {
      if (opened) this.emitLines(lines, depth, "}");
      return;
    }
    if (opened) this.emitLines(lines, depth, "} else {");
    const inner = opened ? depth + 1 : depth;
    const before = lines.length;
    this.emitBranch(defaultStart, inner, lines, visited, stops.filter((id) => id !== defaultStart));
    if (lines.length === before) this.emitLines(lines, inner, this.emptyBlockStatement());
    if (opened) this.emitLines(lines, depth, "}");
  }

  /** The last line that was actually written, trimmed; "" when nothing was. */
  private lastWritten(lines: string[]): string {
    for (let index = lines.length - 1; index >= 0; index -= 1) {
      const text = lines[index].trim();
      if (text) return text;
    }
    return "";
  }

  private emitIf(
    nodeId: string,
    depth: number,
    lines: string[],
    visited: Set<string>,
  ): string | undefined {
    const node = this.nodeMap.get(nodeId);
    const def = this.def(nodeId);
    if (!node || !def) return undefined;
    const cond = this.inputValue(node, def, "condition").value;
    const thenStart = this.execTargets(nodeId, "execOutThen")[0];
    const elseStart = this.execTargets(nodeId, "execOutElse")[0];
    // An if with no else branch keeps the following code on its spine.
    const spine = this.execTargets(nodeId, "execOut")[0];
    this.emitLines(lines, depth, this.ifHeader(cond, !!elseStart));
    const beforeThen = lines.length;
    this.emitBranch(thenStart, depth + 1, lines, visited, [elseStart, spine]);
    if (lines.length === beforeThen) {
      this.emitLines(lines, depth + 1, this.emptyBlockStatement());
    }
    if (elseStart) {
      this.emitLines(lines, depth, this.elseHeader());
      const beforeElse = lines.length;
      this.emitBranch(elseStart, depth + 1, lines, visited, [spine]);
      if (lines.length === beforeElse) {
        this.emitLines(lines, depth + 1, this.emptyBlockStatement());
      }
    }
    this.close(lines, depth, "if");
    // Whatever the branches did, the enclosing block continues on the spine.
    return spine;
  }

  private emitWhile(
    nodeId: string,
    depth: number,
    lines: string[],
    visited: Set<string>,
  ): string | undefined {
    const node = this.nodeMap.get(nodeId);
    const def = this.def(nodeId);
    if (!node || !def) return undefined;
    const cond = this.inputValue(node, def, "condition").value;
    this.emitLines(lines, depth, this.whileHeader(cond));
    const bodyStart = this.execTargets(nodeId, "execOutBody")[0];
    const beforeBody = lines.length;
    // The body loops back into the while header; stop before re-emitting it.
    this.emitBlock(bodyStart, depth + 1, lines, visited, false, new Set([nodeId]));
    if (lines.length === beforeBody) {
      this.emitLines(lines, depth + 1, this.emptyBlockStatement());
    }
    this.close(lines, depth, "while");
    return this.execTargets(nodeId, "execOut")[0];
  }

  /**
   * How this target writes a For Each, or null when it has no for-each loop.
   *
   * `header` is the source text of `for <header>:` and is empty for a node built
   * on the canvas; `target` and `iterable` then come from the fields and pins.
   */
  protected forEachSpec(
    _header: string,
    _target: string,
    _iterable: string,
    _element?: PortType,
  ): string | null {
    return null;
  }

  /**
   * `i in range(a, b, step)` taken apart, when a For Each header is a counted
   * loop. `range(n)` becomes `0` to `n`, and `step` defaults to 1.
   */
  protected rangeLoop(
    header: string,
  ): { name: string; from: string; to: string; step: string } | null {
    const match = /^([A-Za-z_][A-Za-z0-9_]*)\s+in\s+range\((.*)\)$/.exec(header.trim());
    if (!match) return null;
    const parts = splitTopLevel(match[2]);
    if (parts.length < 1 || parts.length > 3) return null;
    if (parts.some((part) => !part.trim())) return null;
    const [first, second = "", step = "1"] = parts;
    // `range(n)` starts at zero and stops before n.
    if (!second) return { name: match[1], from: "0", to: first, step: "1" };
    return { name: match[1], from: first, to: second, step };
  }

  /**
   * `for <header>:` and its body. The loop runs itself, so the body is written
   * inside it and the header is the source text whenever there is one.
   */
  private emitForEach(
    nodeId: string,
    depth: number,
    lines: string[],
    visited: Set<string>,
  ): string | undefined {
    const node = this.nodeMap.get(nodeId);
    const def = this.def(nodeId);
    if (!node || !def) return undefined;
    const spine = this.execTargets(nodeId, "execOut")[0];
    const bodyStart = this.execTargets(nodeId, "execOutBody")[0];
    const header = String(node.data.header ?? "").trim();
    const target = String(node.data.target ?? "").trim();
    // An imported node keeps its loop in the header, so an empty Over pin is not
    // a missing value and must not be reported as one.
    const wired = def.inputs.some((input) => this.sourceOf(nodeId, input.id));
    const iterable = wired ? this.inputValue(node, def, "iterable").value : "";
    // The element type matters where a loop variable must be declared with
    // one: Java has no type inference on JDK 8.
    const element = wired ? this.listElementOf(this.sourceOf(node.id, "iterable")) : undefined;
    const spec = this.forEachSpec(header, target, iterable, element);
    if (!spec) {
      this.warn(
        `${this.label} cannot write this For Each (${
          header || target || "no header"
        }); the body was written once, without the loop.`,
      );
      this.emitBranch(bodyStart, depth, lines, visited, [spine]);
      return spine;
    }
    this.emitLines(lines, depth, spec);
    const before = lines.length;
    this.emitBranch(bodyStart, depth + 1, lines, visited, [spine]);
    if (lines.length === before) {
      this.emitLines(lines, depth + 1, this.emptyBlockStatement());
    }
    this.close(lines, depth, "foreach");
    return spine;
  }

  /**
   * The header line for a With node, header text included, or null when the
   * target has no context-manager statement.
   */
  protected withHeader(_header: string): string | null {
    return null;
  }

  /**
   * `with <header>:` and its body. The context manager is entered and exited by
   * the target itself, so the cleanup the source relied on still runs.
   */
  private emitWith(
    nodeId: string,
    depth: number,
    lines: string[],
    visited: Set<string>,
  ): string | undefined {
    const node = this.nodeMap.get(nodeId);
    if (!node) return undefined;
    const spine = this.execTargets(nodeId, "execOut")[0];
    const bodyStart = this.execTargets(nodeId, "execOutBody")[0];
    const header = this.withHeader(String(node.data.header ?? "").trim());
    if (!header) {
      this.warn(
        `${this.label} has no context-manager statement; the With body was emitted without it.`,
      );
      this.emitBranch(bodyStart, depth, lines, visited, [spine]);
      return spine;
    }
    this.emitLines(lines, depth, header);
    const before = lines.length;
    this.emitBranch(bodyStart, depth + 1, lines, visited, [spine]);
    if (lines.length === before) {
      this.emitLines(lines, depth + 1, this.emptyBlockStatement());
    }
    this.close(lines, depth, "with");
    return spine;
  }

  /**
   * `try / catch / finally`. The body, handler and cleanup are separate exec
   * pins, so each one is emitted as its own block and both paths continue on
   * the Try node's After pin.
   */
  protected emitTry(
    nodeId: string,
    depth: number,
    lines: string[],
    visited: Set<string>,
  ): string | undefined {
    const node = this.nodeMap.get(nodeId);
    if (!node) return undefined;
    const custom = this.tryBlock(nodeId, depth, lines, visited);
    if (custom) return custom.next;

    const header = this.tryHeader();
    if (header === null) {
      this.warn(`"Try" has no ${this.label} equivalent; its body was emitted without a handler.`);
      this.emitBlock(this.execTargets(nodeId, "execOutBody")[0], depth, lines, visited, false);
      const cleanup = this.execTargets(nodeId, "execOutFinally")[0];
      if (cleanup) {
        this.emitBlock(cleanup, depth, lines, visited, false);
        this.warn(`The cleanup connected to "Try" was emitted after its body.`);
      }
      return this.execTargets(nodeId, "execOut")[0];
    }

    const bodyStart = this.execTargets(nodeId, "execOutBody")[0];
    const catchStart = this.execTargets(nodeId, "execOutCatch")[0];
    const finallyStart = this.execTargets(nodeId, "execOutFinally")[0];
    const after = this.execTargets(nodeId, "execOut")[0];

    // A target without a finally block can still run the cleanup at the end of
    // the try's scope: the guard is opened before `try` and fires on every way
    // out, including a catch that rethrows.
    const guard = finallyStart ? this.finallyGuard(nodeId) : null;
    let level = depth;
    if (guard) {
      const cleanup: string[] = [];
      this.emitBlock(finallyStart, depth + 2, cleanup, visited, false);
      this.emitLines(lines, depth, "{");
      this.emitLines(lines, depth + 1, guard.open);
      lines.push(...cleanup);
      this.emitLines(lines, depth + 1, guard.close);
      level = depth + 1;
    }

    this.emitLines(lines, level, header);

    const beforeBody = lines.length;
    this.emitBranch(bodyStart, level + 1, lines, visited, [catchStart, finallyStart, after]);
    if (lines.length === beforeBody) this.emitLines(lines, level + 1, this.emptyBlockStatement());

    if (catchStart) {
      const rawName = String(node.data.errorName ?? "").trim();
      // An unnamed handler stays unnamed where the language allows it: Python's
      // `except ValueError:` is not the same text as `except ValueError as e:`.
      const name = rawName ? this.identifier(rawName) : "";
      this.emitLines(
        lines,
        level,
        this.catchHeader(String(node.data.catchType ?? "").trim(), name),
      );
      const beforeCatch = lines.length;
      this.emitBranch(catchStart, level + 1, lines, visited, [finallyStart, after]);
      if (lines.length === beforeCatch) {
        this.emitLines(lines, level + 1, this.emptyBlockStatement());
      }
      const footer = this.catchFooter();
      if (footer) this.emitLines(lines, level, footer);
    }

    // Targets that require a catch clause (C++) still need one when the graph
    // wired only a body and cleanup. Python does not: `try … finally:` with no
    // handler is valid, and adding one would swallow the error the source let
    // through.
    const knownName = String(node.data.errorName ?? "").trim();
    if (!catchStart && node.data.catchEmpty) {
      // The source had a handler and nothing to run in it (`except E: pass`), so
      // the empty block is written back rather than reported as a missing pin.
      const header = this.catchHeader(
        String(node.data.catchType ?? "").trim(),
        knownName ? this.identifier(knownName) : "",
      );
      if (header) {
        this.emitLines(lines, level, header);
        this.emitLines(lines, level + 1, this.emptyBlockStatement());
      }
    } else if (!catchStart && (this.requiresCatch() || !finallyStart)) {
      const fallback = this.catchAllHeader();
      if (fallback) {
        this.emitLines(lines, level, fallback);
      } else {
        // Nothing is wired to Catch, yet the target needs a handler: a bare
        // `try:` is a syntax error in Python. Swallow the error explicitly.
        const header = this.catchHeader(String(node.data.catchType ?? "").trim(), "error");
        if (header) {
          this.emitLines(lines, level, header);
          this.emitLines(lines, level + 1, this.emptyBlockStatement());
          this.warn("\"Try\" has nothing connected to \"Catch\"; the generated handler ignores the error.");
        }
      }
    }

    let closed = false;
    if (finallyStart && !guard) {
      const tail = this.finallyHeader();
      if (tail) {
        this.emitLines(lines, level, tail);
        const beforeFinally = lines.length;
        this.emitBranch(finallyStart, level + 1, lines, visited, [after]);
        if (lines.length === beforeFinally) {
          this.emitLines(lines, level + 1, this.emptyBlockStatement());
        }
      } else {
        this.close(lines, level, "try");
        closed = true;
        this.warn(
          `${this.label} has no finally block; the statements connected to "Finally" were emitted after the try instead.`,
        );
        this.emitBlock(finallyStart, level, lines, visited, false);
      }
    }

    if (!closed) this.close(lines, level, "try");
    if (guard) this.emitLines(lines, depth, "}");
    return after;
  }

  private emitFunc(
    nodeId: string,
    depth: number,
    lines: string[],
    visited: Set<string>,
  ) {
    // The flow already marked this node visited on its way in, so a separate
    // record says whether the definition has been written.
    if (this.emittedFunctions.has(nodeId)) return;
    this.emittedFunctions.add(nodeId);
    visited.add(nodeId);
    this.used.add(nodeId);
    const node = this.nodeMap.get(nodeId);
    if (!node) return;
    const name = String(node.data.varName ?? "myFunction");
    // The body hangs off Body; older graphs used the node's single exec output.
    const bodyStart =
      this.execTargets(nodeId, "execOutBody")[0] ?? this.execTargets(nodeId, "execOut")[0];
    const ret = this.inferReturnType(bodyStart);
    const params = this.functionParams(node);
    const signature = String(node.data.signature ?? "").trim();
    for (const param of params) this.varTypes.set(param.name, param.type);
    this.emitLines(lines, depth, this.funcHeader(name, ret, params, signature));

    const before = lines.length;
    // A function defined inside another one must not leave its own state behind
    // for the body it sits in.
    const outerState = {
      returned: this.funcReturned,
      inFunction: this.inFunction,
      returnType: this.functionReturn,
    };
    this.funcReturned = false;
    this.inFunction = true;
    this.functionReturn = ret;
    this.emitBlock(bodyStart, depth + 1, lines, visited, false);
    const returned = this.funcReturned;
    this.functionReturn = outerState.returnType;
    this.inFunction = outerState.inFunction;
    this.funcReturned = outerState.returned;
    if (!returned && lines.length === before) {
      this.emitLines(lines, depth + 1, this.emptyBlockStatement());
    }
    if (this.fallThroughReturn()) {
      if (ret !== "void" && (!returned || this.defaultReturnWhenReturned)) {
        // A return inside a branch leaves the fall-through path open, and Java,
        // Go and C++ refuse a typed function that can reach its end.
        this.emitLines(lines, depth + 1, this.stmtDefaultReturn(ret));
      } else if (!returned) {
        this.emitLines(lines, depth + 1, this.stmtReturn(""));
      }
    }
    this.close(lines, depth, "func");
  }

  /** Find the first Return node reachable in a function body, branches included. */
  private findReturn(bodyStart: string | undefined): BlueprintNode | undefined {
    const seen = new Set<string>();
    const queue = bodyStart ? [bodyStart] : [];
    while (queue.length) {
      const id = queue.shift()!;
      if (seen.has(id)) continue;
      seen.add(id);
      const kind = this.def(id)?.kind;
      if (kind === "return") return this.nodeMap.get(id);
      // A function node is a separate body; the flow never runs into it.
      if (kind === "func" || kind === "start") continue;
      for (const handle of [
        "execOut",
        "execOutThen",
        "execOutElse",
        "execOutBody",
        "execOutCatch",
        "execOutFinally",
      ]) {
        for (const next of this.execTargets(id, handle)) queue.push(next);
      }
    }
    return undefined;
  }

  /** Infer a function's return type from its Return node's value. */
  private inferReturnType(bodyStart: string | undefined): PortType | "void" {
    const ret = this.findReturn(bodyStart);
    if (!ret) return "void";
    const src = this.sourceOf(ret.id, "value");
    if (!src) return "void";
    return this.staticType(src);
  }

  protected close(lines: string[], depth: number, kind: BlockKind) {
    const text = this.closeBlockFor(kind);
    if (text) this.emitLines(lines, depth, text);
  }

  /**
   * Which construct is being closed. Most targets end every block the same way;
   * SQL needs `END IF;`, `END LOOP;` and a dollar-quoted function trailer.
   */
  protected closeBlockFor(_kind: BlockKind): string {
    return this.closeBlock();
  }

  /**
   * Emit a standard-library operation. Subclasses share one catalog: the spec's
   * per-language emitter is looked up by this generator's target id.
   */
  protected emitBuiltin(
    spec: BuiltinSpec,
    args: string[],
    types: PortType[],
    data: Record<string, unknown> = {},
    connected: boolean[] = [],
  ): string {
    const emitter = spec.emit[this.id];
    if (!emitter) {
      this.warn(`${spec.label} has no ${this.label} code path; a default value was used instead.`);
      return this.defaultFor(spec.output?.type ?? "any");
    }
    this.usedBuiltins.add(spec.id);
    return emitter(args, {
      warn: (message) => this.warn(message),
      label: (prefix) => `${prefix}_${this.labelSeq++}`,
      types,
      data,
      connected,
      use: (module) => this.imports.add(module),
      receiver: (text) => this.receiver(text),
      infix: (op, left, right) => this.binOp(op, left, right),
    });
  }

  /**
   * A value being reached into (`x.field`, `x.method()`, `x[i]`). A target whose
   * expressions are not always bracketed has to add them here.
   */
  receiver(text: string): string {
    return text;
  }

  /** Literal used when an input pin is left unconnected. */
  protected defaultFor(type: PortType): string {
    switch (type) {
      case "string":
        return this.litString("");
      case "boolean":
        return this.litBool("false");
      case "list":
        return this.litList("");
      default:
        return this.litNumber("0");
    }
  }

  // ---- language-specific formatting (implemented by subclasses) ----
  /**
   * A Raw node carries source the canvas could not model. Most targets copy it
   * through untouched; ones that need a statement terminator add it themselves.
   */
  /**
   * Whether a kept-as-source statement belongs beside the definitions rather than
   * inside the main flow: type declarations, impl blocks and Go receiver methods.
   */
  protected fileScopeRaw(text: string, _nodeId?: string): boolean {
    return /^\s*(?:type\s+\w+\s+struct|struct\s+\w+|class\s+\w+|interface\s+\w+|enum\s+\w+|record\s+\w+|impl\b|trait\b|func\s*\()/.test(
      text,
    );
  }

  protected stmtRaw(text: string): string {
    return text;
  }

  /**
   * Called when an import joins the file header, before its text is added.
   *
   * The base emitter hoists every import to the top, so this does nothing. A
   * target that writes the source's own order uses it to note how much of the
   * body came before the header, and to keep those lines above it.
   */
  protected beforeHeader(_lines: string[], _depth: number, _gap: number): void {}

  /** Hook for target-specific state that has to be cleared before each run. */
  protected resetTargetState(): void {}

  /**
   * Build an object literal from the node's Key fields and Value pins. Keys
   * with no value, or values with no key, are reported instead of guessed.
   */
  private objectExpr(nodeId: string): string {
    const node = this.nodeMap.get(nodeId);
    const entries: ObjectEntry[] = [];
    const slots =
      getDefinition(String(node?.data.definitionId ?? ""))?.inputs.length ?? 8;
    for (let i = 0; i < slots; i += 1) {
      const key = String(node?.data[`key${i}`] ?? "").trim();
      const src = this.sourceOf(nodeId, `v${i}`);
      if (!key && !src) continue;
      if (!key || !src) {
        this.warn(
          `An Object entry has ${key ? "no value" : "no key"}; it was left out of the record.`,
        );
        continue;
      }
      entries.push({ key, value: this.expr(src), type: this.staticType(src) });
    }
    return this.objectLiteral(entries);
  }

  /** The target's spelling of a keyed record. */
  protected objectLiteral(entries: ObjectEntry[]): string {
    this.warn(`${this.label} cannot represent an Object literal; a default value was used.`);
    return this.defaultFor("any");
  }

  /** Write a value into a named field: `object.field = value`. */
  protected stmtSetProp(_object: string, _name: string, _value: string): string {
    this.warn(`${this.label} cannot write into a value's field; the Set Property node was skipped.`);
    return "";
  }

  /**
   * Write a value into a list or record: `container[index] = value`. Targets
   * whose containers are not writable this way warn and skip the statement.
   */
  protected stmtSetItem(
    _container: string,
    _index: string,
    _value: string,
    _type: PortType,
  ): string {
    this.warn(`${this.label} cannot write into a list or record; the Set Item node was skipped.`);
    return "";
  }

  /** Throw a value. Targets without exceptions warn and skip the statement. */
  protected stmtRaise(_value: string, _cause: string): string {
    this.warn(`${this.label} has no way to raise an error; the Raise node was skipped.`);
    return "";
  }

  /** Opening line of a try block, or null when the target has no exceptions. */
  protected tryHeader(): string | null {
    return null;
  }

  /** Line that starts the handler, including the leading block close. */
  protected catchHeader(_type: string, _name: string): string {
    return "";
  }

  /**
   * Whether a `try` must always carry a handler. C++ and C# need one; Python's
   * `try … finally:` is complete without it, and adding one would swallow the
   * error the source let through.
   */
  protected requiresCatch(): boolean {
    return true;
  }

  /** Line that starts the finally block, including the leading block close. */
  protected finallyHeader(): string {
    return "";
  }

  /**
   * A scope guard that runs the cleanup itself, for targets without a finally
   * block (C++). The guard is opened before the try so it also fires while the
   * catch rethrows.
   */
  protected finallyGuard(_nodeId: string): { open: string; close: string } | null {
    return null;
  }

  /**
   * Targets whose try/catch needs a shape of its own (Go's recover, Rust's
   * catch_unwind) take over here; returning null means the shared shape is fine.
   */
  protected tryBlock(
    _nodeId: string,
    _depth: number,
    _lines: string[],
    _visited: Set<string>,
  ): { next: string | undefined } | null {
    return null;
  }

  /** Catch clause for a Try with no handler of its own, if the target needs one. */
  protected catchAllHeader(): string {
    return "";
  }

  /** Line after the handler block, for targets that open a block inside it. */
  protected catchFooter(): string {
    return "";
  }

  /** A bare expression used as a statement: Python's `call(...)` line. */
  protected stmtExpr(value: string): string {
    return value;
  }

  /** A return for a path that runs off the end of a function with a result. */
  protected stmtDefaultReturn(type: PortType): string {
    return this.stmtReturn(this.defaultFor(type));
  }
  protected stmtBreak(): string {
    return "break";
  }
  protected stmtContinue(): string {
    return "continue";
  }
  /**
   * Record an import for the file header. Targets that have no module system, or
   * no equivalent directive, simply drop it — the graph keeps the node either way.
   */
  protected collectImport(text: string, gap = 0): void {
    const body = text.trim();
    if (!body) return;
    // A blank line the source had in front of this import is part of the header's
    // spacing, so it is written back with it.
    if (gap && this.directives.length && this.directives[this.directives.length - 1] !== "") {
      this.directives.push("");
    }
    if (!this.directives.includes(body)) this.directives.push(body);
  }

  /** The target's spelling of "no value": None, null, nil, nullptr. */
  protected abstract litNull(): string;

  /**
   * A regular-expression pattern as a value. Targets with a `/…/` literal write
   * the pattern exactly as it was imported; the rest build their engine's
   * compiled pattern, and a language with no engine keeps the pattern as text
   * and says so instead of emitting something that would not run.
   */
  protected litRegex(pattern: string, flags: string): string {
    const text = this.litString(pattern);
    switch (this.id) {
      case "javascript":
      case "typescript":
      case "ruby":
        return `/${pattern}/${flags}`;
      case "perl":
        return `qr/${pattern}/${flags}`;
      case "php":
        return this.litString(`/${pattern}/${flags}`);
      case "python":
        return `re.compile(${text})`;
      case "go":
        return `regexp.MustCompile(\`${pattern}\`)`;
      case "rust":
        return `Regex::new(r"${pattern}").unwrap()`;
      case "java":
        return `Pattern.compile(${text})`;
      case "csharp":
        return `new Regex(${text})`;
      case "cpp":
        return `std::regex(${text})`;
      case "dart":
        return `RegExp(${text})`;
      case "julia":
        return `r"${pattern}"`;
      case "powershell":
        return `[regex]::new(${text})`;
      case "swift":
        return `try! NSRegularExpression(pattern: ${text})`;
      default:
        this.warn(`${this.id} has no regular-expression literal; the pattern was kept as text.`);
        return text;
    }
  }

  protected abstract litNumber(raw: string): string;
  protected abstract litString(raw: string): string;
  protected abstract litBool(raw: string): string;
  protected abstract litList(raw: string): string;
  protected abstract binOp(op: string, a: string, b: string): string;
  /**
   * A binary operator with the static types of its operands, for targets whose
   * spelling depends on them: Perl writes `eq` for text and `==` for numbers.
   */
  protected binOpTyped(
    op: string,
    a: string,
    b: string,
    _types: [PortType, PortType],
  ): string {
    return this.binOp(op, a, b);
  }
  protected abstract unaryOp(op: string, a: string): string;
  protected abstract callExpr(fn: string, args: string[]): string;
  protected abstract lengthExpr(arg: string, type: PortType): string;
  /** Join two string values with the target's idiomatic concatenation. */
  protected abstract concatExpr(a: string, b: string): string;
  protected abstract varRef(name: string): string;

  /**
   * Declare a variable. `element` is the list's element type when the graph
   * shows one, which Java needs to write `List<String>` instead of `List<Long>`.
   */
  protected abstract stmtDeclare(
    name: string,
    value: string,
    type: PortType,
    element?: PortType,
  ): string;
  protected abstract stmtAssign(name: string, value: string): string;
  /**
   * `name op= value`. Targets that cannot write it compound get the expanded
   * assignment; Python keeps the operator, because `list += …` differs from
   * `list = list + …`.
   */
  protected stmtAugment(name: string, op: string, value: string): string {
    return this.stmtAssign(name, this.binOp(op, this.varRef(name), value));
  }
  protected abstract stmtPrint(value: string, type: PortType): string;
  protected abstract stmtComment(text: string): string;
  protected abstract stmtReturn(value: string): string;

  protected abstract ifHeader(cond: string, hasElse: boolean): string;
  protected abstract elseHeader(): string;
  protected abstract whileHeader(cond: string): string;
  /**
   * Whether the target needs a return on the path that falls off the end of a
   * function. Python returns None implicitly, so it adds nothing.
   */
  protected fallThroughReturn(): boolean {
    return true;
  }

  /**
   * Whether a function definition is written where it appears in the flow
   * instead of being collected at the top of the file.
   */
  protected inlineFunctions(): boolean {
    return false;
  }

  protected abstract funcHeader(
    name: string,
    ret: PortType | "void",
    params: FunctionParam[],
    /** Source signature text, when the graph carries one. */
    signature?: string,
  ): string;
  /** Statement used when an indentation/structured target needs a non-empty block. */
  protected emptyBlockStatement(): string {
    return "";
  }
  /** closing token for a block, e.g. "}" (empty string for indentation languages) */
  protected abstract closeBlock(): string;

  /** wrap the emitted body lines into a full program (imports, main, etc.) */
  protected abstract wrap(mainLines: string[], funcLines: string[]): string;
}
