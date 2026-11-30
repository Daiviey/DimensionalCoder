import { getDefinition } from "./registry";
import { H, type BlueprintEdge, type BlueprintNode } from "./types";

/**
 * One highlighted moment of the walk: the node the program is "at", and the
 * wire it travelled to get there (absent for the Start node and for jumps into
 * a function body, which have no edge).
 */
export interface SimStep {
  nodeId: string;
  edgeId?: string;
}

/** Guards so a runaway loop, recursion or value cycle cannot hang the canvas. */
const MAX_STEPS = 800;
const MAX_ITERATIONS = 80;
const MAX_CALL_DEPTH = 8;
const MAX_VALUE_DEPTH = 40;

/** A raised error, thrown by Raise, a zero divisor, or an unsupported value. */
class SimError extends Error {
  constructor(readonly value: unknown) {
    super("simulated error");
  }
}

type Signal =
  | { type: "normal" }
  | { type: "break" }
  | { type: "continue" }
  | { type: "return"; value: unknown }
  | { type: "loop"; edgeId?: string }
  | { type: "stop" };

const truthy = (value: unknown): boolean => {
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === "string") return value.length > 0;
  return Boolean(value);
};

const toNumber = (value: unknown): number => {
  if (typeof value === "number") return value;
  if (typeof value === "boolean") return value ? 1 : 0;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

/** The values a List node holds: `3, 1, 2` or `"red", "green"`. */
const parseList = (raw: string): unknown[] =>
  raw
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean)
    .map((item) => {
      const quoted = /^".*"$/.test(item) || /^'.*'$/.test(item);
      if (quoted) return item.slice(1, -1);
      return Number.isFinite(Number(item)) ? Number(item) : item;
    });

const asList = (value: unknown): unknown[] => {
  if (Array.isArray(value)) return value;
  if (typeof value === "string") return [...value];
  return [];
};

/**
 * Walk the graph the way the generated program runs and record the order the
 * flow visits its nodes: Start, then each statement, with If/While/For Each
 * deciding their branch from the values the graph's own data wires carry.
 *
 * This is a reading aid, not an interpreter for the printed values: it models
 * numbers, text, booleans and lists, variables, comparisons, arithmetic and
 * function calls, which is what decides a branch or terminates a loop.
 */
export function simulateFlow(nodes: BlueprintNode[], edges: BlueprintEdge[]): SimStep[] {
  return new Simulator(nodes, edges).run();
}

class Simulator {
  private readonly nodesById = new Map<string, BlueprintNode>();
  private readonly execEdges = new Map<string, BlueprintEdge>();
  private readonly dataEdges = new Map<string, BlueprintEdge>();
  private readonly steps: SimStep[] = [];
  private readonly scopes: Map<string, unknown>[] = [new Map()];
  private count = 0;
  private callDepth = 0;

  constructor(nodes: BlueprintNode[], edges: BlueprintEdge[]) {
    for (const node of nodes) this.nodesById.set(node.id, node);
    for (const edge of edges) {
      if (edge.sourceHandle?.startsWith("exec")) {
        this.execEdges.set(`${edge.source}:${edge.sourceHandle}`, edge);
      }
      if (edge.targetHandle) {
        this.dataEdges.set(`${edge.target}:${edge.targetHandle}`, edge);
      }
    }
  }

  run(): SimStep[] {
    const start = [...this.nodesById.values()].find(
      (node) => getDefinition(String(node.data.definitionId))?.kind === "start",
    );
    if (!start) return [];
    try {
      this.walk(start.id, undefined);
    } catch (error) {
      // An error no Try node caught ends the run where it happened.
      if (!(error instanceof SimError)) throw error;
    }
    return this.steps;
  }

  // ---- walking -----------------------------------------------------------

  private walk(firstId: string, firstEdge: string | undefined, stopAt?: string): Signal {
    let current: { id: string; edge?: string } | undefined = { id: firstId, edge: firstEdge };
    while (current) {
      if (stopAt && current.id === stopAt) return { type: "loop", edgeId: current.edge };
      if (this.count++ > MAX_STEPS) return { type: "stop" };
      const node = this.nodesById.get(current.id);
      const definition = node ? getDefinition(String(node.data.definitionId)) : undefined;
      if (!node || !definition) return { type: "normal" };
      this.steps.push({ nodeId: node.id, edgeId: current.edge });

      switch (definition.kind) {
        case "if": {
          const condition = truthy(this.valueOf(node.id, H.dataIn("condition")));
          const branch = this.execEdge(node.id, condition ? H.execOutThen : H.execOutElse);
          current = branch ? { id: branch.target, edge: branch.id } : undefined;
          continue;
        }
        case "switch": {
          const value = String(this.valueOf(node.id, H.dataIn("value")));
          let chosen: { target: string; id: string } | undefined;
          for (let index = 0; index < 3 && !chosen; index += 1) {
            const caseValue = this.valueOf(node.id, H.dataIn(`case${index}`));
            if (caseValue === undefined) continue;
            if (String(caseValue) === value) {
              chosen = this.execEdge(node.id, `execOutCase${index}`);
            }
          }
          chosen = chosen ?? this.execEdge(node.id, H.execOutDefault);
          current = chosen ? { id: chosen.target, edge: chosen.id } : undefined;
          continue;
        }
        case "exit":
          return { type: "stop" };
        case "while": {
          const signal = this.runWhile(node);
          if (signal.type !== "normal") return signal;
          const after = this.execEdge(node.id, H.execOut);
          current = after ? { id: after.target, edge: after.id } : undefined;
          continue;
        }
        case "foreach": {
          const signal = this.runForEach(node);
          if (signal.type !== "normal") return signal;
          const after = this.execEdge(node.id, H.execOut);
          current = after ? { id: after.target, edge: after.id } : undefined;
          continue;
        }
        case "try": {
          const signal = this.runTry(node);
          if (signal.type !== "normal") return signal;
          const after = this.execEdge(node.id, H.execOut);
          current = after ? { id: after.target, edge: after.id } : undefined;
          continue;
        }
        case "break":
          return { type: "break" };
        case "continue":
          return { type: "continue" };
        case "return":
          return { type: "return", value: this.valueOf(node.id, H.dataIn("value")) };
        case "raise": {
          const value = this.valueOf(node.id, H.dataIn("value"));
          throw new SimError(value);
        }
        case "declare":
        case "assign":
          this.storeVariable(node);
          break;
        case "print":
          // Evaluating the value is what raises a runtime error in the source.
          this.valueOf(node.id, H.dataIn("value"));
          break;
        default:
          break;
      }

      const next = this.execEdge(node.id, H.execOut);
      current = next ? { id: next.target, edge: next.id } : undefined;
    }
    return { type: "normal" };
  }

  private runWhile(node: BlueprintNode): Signal {
    const body = this.execEdge(node.id, H.execOutBody);
    for (let iteration = 0; body && iteration < MAX_ITERATIONS; iteration += 1) {
      if (!truthy(this.valueOf(node.id, H.dataIn("condition")))) break;
      const signal = this.walk(body.target, body.id, node.id);
      if (signal.type === "loop") {
        // The wire back into the header: show the header taking it.
        this.steps.push({ nodeId: node.id, edgeId: signal.edgeId });
        continue;
      }
      if (signal.type === "break") return { type: "normal" };
      if (signal.type === "return" || signal.type === "stop") return signal;
      // `continue`, `loop` (the wire back into the header) and `normal` (the
      // body simply ended) all mean this iteration is over: test again.
    }
    return { type: "normal" };
  }

  private runForEach(node: BlueprintNode): Signal {
    const body = this.execEdge(node.id, H.execOutBody);
    const target = String(node.data.target ?? "item");
    const items = this.iterable(node);
    for (let index = 0; body && index < items.length && index < MAX_ITERATIONS; index += 1) {
      this.setVariable(target, items[index]);
      const signal = this.walk(body.target, body.id, node.id);
      if (signal.type === "loop") {
        this.steps.push({ nodeId: node.id, edgeId: signal.edgeId });
        continue;
      }
      if (signal.type === "break") return { type: "normal" };
      if (signal.type === "return" || signal.type === "stop") return signal;
      // Otherwise the body finished its turn (or continued): next item.
    }
    return { type: "normal" };
  }

  private runTry(node: BlueprintNode): Signal {
    const body = this.execEdge(node.id, H.execOutBody);
    let signal: Signal = { type: "normal" };

    try {
      if (body) {
        try {
          signal = this.walk(body.target, body.id);
        } catch (error) {
          if (!(error instanceof SimError)) throw error;
          const handler = this.execEdge(node.id, H.execOutCatch);
          // A Try with no Catch lets the error keep travelling — past the
          // cleanup, which the `finally` below runs first.
          if (!handler) throw error;
          this.scopes.push(new Map([[String(node.data.errorName ?? "e"), error.value]]));
          try {
            signal = this.walk(handler.target, handler.id);
          } finally {
            this.scopes.pop();
          }
        }
      }
    } finally {
      const cleanup = this.execEdge(node.id, H.execOutFinally);
      if (cleanup) {
        const after = this.walk(cleanup.target, cleanup.id);
        if (after.type === "return" || after.type === "stop") signal = after;
      }
    }

    if (signal.type === "return" || signal.type === "stop") return signal;
    return { type: "normal" };
  }

  // ---- statements ---------------------------------------------------------

  private storeVariable(node: BlueprintNode): void {
    const name = String(node.data.varName ?? "x");
    const value = this.valueOf(node.id, H.dataIn("value"));
    if (node.data.definitionId !== "var.augment") {
      this.setVariable(name, value);
      return;
    }
    const current = this.lookup(name);
    const op = String(node.data.op ?? "+");
    if (op === "+" && (Array.isArray(current) || Array.isArray(value))) {
      this.setVariable(name, [...asList(current), ...asList(value)]);
      return;
    }
    this.setVariable(name, this.binary(op, current, value));
  }

  // ---- values -------------------------------------------------------------

  private valueOf(nodeId: string, handle: string, depth = 0): unknown {
    const edge = this.dataEdges.get(`${nodeId}:${handle}`);
    if (!edge) return undefined;
    return this.evaluate(edge.source, depth + 1);
  }

  private evaluate(nodeId: string, depth: number): unknown {
    if (depth > MAX_VALUE_DEPTH) return undefined;
    const node = this.nodesById.get(nodeId);
    if (!node) return undefined;
    const definition = getDefinition(String(node.data.definitionId));
    if (!definition) return undefined;

    switch (definition.kind) {
      case "literal":
        return this.literal(node);
      case "variable":
        return this.lookup(String(node.data.varName ?? "x"));
      case "binary": {
        const a = this.valueOf(node.id, H.dataIn("a"), depth);
        const b = this.valueOf(node.id, H.dataIn("b"), depth);
        return this.binary(String(node.data.op ?? "+"), a, b);
      }
      case "unary": {
        const a = this.valueOf(node.id, H.dataIn("a"), depth);
        const op = String(node.data.op ?? "-");
        return op === "not" ? !truthy(a) : -toNumber(a);
      }
      case "call":
        if (String(node.data.definitionId) === "call.len") {
          return asList(this.valueOf(node.id, H.dataIn("arg0"), depth)).length;
        }
        return this.callFunction(node);
      case "builtin":
        return this.builtin(node);
      default:
        return undefined;
    }
  }

  private literal(node: BlueprintNode): unknown {
    const value = String(node.data.value ?? "");
    switch (String(node.data.definitionId)) {
      case "lit.number":
        return Number(value);
      case "lit.boolean":
        return value.trim().toLowerCase() === "true";
      case "lit.null":
        return undefined;
      case "list.literal":
        return parseList(value);
      default:
        return value;
    }
  }

  private binary(op: string, a: unknown, b: unknown): unknown {
    switch (op) {
      case "and":
        return truthy(a) ? b : a;
      case "or":
        return truthy(a) ? a : b;
      case "==":
        return a === b;
      case "!=":
        return a !== b;
      case "<":
        return typeof a === "string" || typeof b === "string"
          ? String(a) < String(b)
          : toNumber(a) < toNumber(b);
      case ">":
        return typeof a === "string" || typeof b === "string"
          ? String(a) > String(b)
          : toNumber(a) > toNumber(b);
      case "<=":
        return typeof a === "string" || typeof b === "string"
          ? String(a) <= String(b)
          : toNumber(a) <= toNumber(b);
      case ">=":
        return typeof a === "string" || typeof b === "string"
          ? String(a) >= String(b)
          : toNumber(a) >= toNumber(b);
      case "+":
        if (typeof a === "string" || typeof b === "string") return `${a}${b}`;
        if (Array.isArray(a)) return [...asList(a), ...asList(b)];
        return toNumber(a) + toNumber(b);
      case "-":
        return toNumber(a) - toNumber(b);
      case "*":
        return toNumber(a) * toNumber(b);
      case "/":
        if (toNumber(b) === 0) throw new SimError("division by zero");
        return toNumber(a) / toNumber(b);
      case "//":
        if (toNumber(b) === 0) throw new SimError("division by zero");
        return Math.floor(toNumber(a) / toNumber(b));
      case "%":
        if (toNumber(b) === 0) throw new SimError("division by zero");
        return ((toNumber(a) % toNumber(b)) + toNumber(b)) % toNumber(b);
      case "**":
        return toNumber(a) ** toNumber(b);
      default:
        return undefined;
    }
  }

  private builtin(node: BlueprintNode): unknown {
    const id = String(node.data.builtin ?? node.data.definitionId ?? "").replace(/^fn\./, "");
    const arg = (index: number) => this.valueOf(node.id, H.dataIn(`arg${index}`));
    switch (id) {
      case "list.sum":
        return asList(arg(0)).reduce<number>((sum, item) => sum + toNumber(item), 0);
      case "str.toNumber":
        return Number(arg(0)) || 0;
      case "math.abs":
        return Math.abs(toNumber(arg(0)));
      case "math.floor":
        return Math.floor(toNumber(arg(0)));
      case "math.ceil":
        return Math.ceil(toNumber(arg(0)));
      case "math.round":
        return Math.round(toNumber(arg(0)));
      case "math.min":
        return Math.min(toNumber(arg(0)), toNumber(arg(1)));
      case "math.max":
        return Math.max(toNumber(arg(0)), toNumber(arg(1)));
      case "math.pow":
        return toNumber(arg(0)) ** toNumber(arg(1));
      case "math.log":
        return Math.floor(Math.log(toNumber(arg(0))));
      case "math.exp":
        return Math.floor(Math.exp(toNumber(arg(0))));
      case "math.sign":
        return Math.sign(toNumber(arg(0)));
      case "list.min": {
        const items = asList(arg(0)).map(toNumber);
        return items.length ? Math.min(...items) : 0;
      }
      case "list.max": {
        const items = asList(arg(0)).map(toNumber);
        return items.length ? Math.max(...items) : 0;
      }
      // The canvas cannot look at the machine's environment or disk, so these
      // read as unset and unwritten during Simulate instead of guessing.
      case "env.get":
      case "file.read":
        return "";
      case "file.write":
        return false;
      // JSON is text: the simulation writes it the way the generated targets do,
      // compact and with the same escaping, and parses it back when it can.
      case "json.stringify": {
        const value = arg(0);
        try {
          return JSON.stringify(value) ?? "";
        } catch {
          return "";
        }
      }
      case "json.parse": {
        try {
          return JSON.parse(String(arg(0)));
        } catch {
          return undefined;
        }
      }
      case "math.randomInt": {
        const low = toNumber(arg(0));
        const high = toNumber(arg(1));
        const span = Math.floor(high) - Math.floor(low) + 1;
        return span > 0 ? Math.floor(low) + Math.floor(Math.random() * span) : Math.floor(low);
      }
      default:
        return undefined;
    }
  }

  private callFunction(node: BlueprintNode): unknown {
    const name = String(node.data.fnName ?? "");
    const fn = [...this.nodesById.values()].find(
      (candidate) =>
        getDefinition(String(candidate.data.definitionId))?.kind === "func" &&
        String(candidate.data.varName ?? "") === name,
    );
    // A Function node's body hangs off its body pin, or its plain exec pin
    // when the node was built by hand (as the samples are).
    const body = fn
      ? (this.execEdge(fn.id, H.execOutBody) ?? this.execEdge(fn.id, H.execOut))
      : undefined;
    if (!fn || !body || this.callDepth >= MAX_CALL_DEPTH) return undefined;

    const scope = new Map<string, unknown>();
    for (let index = 0; index < 6; index += 1) {
      const parameter = String(fn.data[`param${index}`] ?? "").trim();
      if (parameter) {
        scope.set(parameter, this.valueOf(node.id, H.dataIn(`arg${index}`)));
      }
    }

    this.scopes.push(scope);
    this.callDepth += 1;
    try {
      const signal = this.walk(body.target, body.id);
      return signal.type === "return" ? signal.value : undefined;
    } finally {
      this.scopes.pop();
      this.callDepth -= 1;
    }
  }

  private iterable(node: BlueprintNode): unknown[] {
    const header = String(node.data.header ?? "").trim();
    if (header) {
      const counted = /^([A-Za-z_]\w*)(?:\s*,\s*[A-Za-z_]\w*)?\s+in\s+range\(([^)]*)\)$/.exec(header);
      if (counted) {
        const args = counted[2].split(",").map((part) => this.resolve(part.trim()));
        const [first = 0, second, third] = args.map(toNumber);
        const from = second === undefined ? 0 : first;
        const to = second === undefined ? first : second;
        const step = third === undefined ? 1 : third;
        const items: number[] = [];
        if (step > 0) for (let i = from; i < to && items.length < MAX_ITERATIONS; i += step) items.push(i);
        else for (let i = from; i > to && items.length < MAX_ITERATIONS; i += step) items.push(i);
        return items;
      }
      const overName = /^([A-Za-z_]\w*)\s+in\s+([A-Za-z_]\w*)$/.exec(header);
      if (overName) return asList(this.lookup(overName[2]));
      return [];
    }
    return asList(this.valueOf(node.id, H.dataIn("iterable")));
  }

  /** A range argument: a number written out, or a variable's current value. */
  private resolve(text: string): unknown {
    if (!text) return undefined;
    const numeric = Number(text);
    if (Number.isFinite(numeric)) return numeric;
    return this.lookup(text);
  }

  // ---- helpers ------------------------------------------------------------

  private execEdge(nodeId: string, handle: string): BlueprintEdge | undefined {
    return this.execEdges.get(`${nodeId}:${handle}`);
  }

  private lookup(name: string): unknown {
    for (let index = this.scopes.length - 1; index >= 0; index -= 1) {
      if (this.scopes[index].has(name)) return this.scopes[index].get(name);
    }
    return undefined;
  }

  private setVariable(name: string, value: unknown): void {
    this.scopes[this.scopes.length - 1].set(name, value);
  }
}
