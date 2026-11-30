import { MarkerType } from "@xyflow/react";
import { getDefinition } from "../model/registry";
import {
  H,
  type BlueprintEdge,
  type BlueprintNode,
  type GraphNodeData,
  type LanguageId,
} from "../model/types";
import { lastSegment, normalizeCallName, resolveStudioCall } from "./ops";
import { parseSourceAsync, type Expr, type Stmt } from "./parse";

/* ------------------------------------------------------------------ */
/* Layout constants                                                    */
/* ------------------------------------------------------------------ */

const ROW = 190;
const BRANCH_DX = 360;
const EXPR_DX = 340;
const MAIN_X = 60;
const FUNC_X = 1400;

interface Out {
  node: string;
  handle: string;
}

export interface ImportSummary {
  statements: number;
  nodes: number;
  edges: number;
  comments: number;
}

export interface ImportResult {
  nodes: BlueprintNode[];
  edges: BlueprintEdge[];
  language: LanguageId;
  /** Parser that produced the graph, e.g. "CPython 3.13.0 ast" or "built-in parser". */
  engine: string;
  warnings: string[];
  summary: ImportSummary;
}

/* ------------------------------------------------------------------ */
/* Call-name → studio operation                                        */
/* ------------------------------------------------------------------ */

/** Nodes whose trailing pins are optional, so a shorter argument list is fine. */
const OPTIONAL_ARGUMENT_NODES = new Set(["fn.method.call"]);

/** Binary operator → node definition. */
const BIN_NODES: Record<string, string> = {
  "+": "math.add",
  "-": "math.sub",
  "*": "math.mul",
  "/": "math.div",
  "%": "math.mod",
  "&": "fn.math.bitAnd",
  "|": "fn.math.bitOr",
  "^": "fn.math.bitXor",
  "<<": "fn.math.shiftLeft",
  ">>": "fn.math.shiftRight",
  "==": "logic.eq",
  "!=": "logic.neq",
  "<": "logic.lt",
  "<=": "logic.lte",
  ">": "logic.gt",
  ">=": "logic.gte",
  and: "logic.and",
  or: "logic.or",
};

/* ------------------------------------------------------------------ */

function exprText(e: Expr): string {
  switch (e.k) {
    case "num":
      return e.v;
    case "str":
      return JSON.stringify(e.v);
    case "regex":
      return `/${e.pattern}/${e.flags ?? ""}`;
    case "bool":
      return e.v;
    case "var":
      return e.name;
    case "none":
      return "None";
    case "list":
      return `[${e.items.map(exprText).join(", ")}]`;
    case "object":
      return `{${e.entries.map((entry) => `${JSON.stringify(entry.key)}: ${exprText(entry.value)}`).join(", ")}}`;
    case "bin":
      return `(${exprText(e.a)} ${e.op} ${exprText(e.b)})`;
    case "un":
      return `${e.op === "not" ? "not " : "-"}${exprText(e.a)}`;
    case "call":
      return `${e.fn}(${e.args.map(exprText).join(", ")})`;
    case "index":
      return `${exprText(e.obj)}[${exprText(e.idx)}]`;
    default:
      return typeof e.text === "string" ? e.text : "<expression>";
  }
}

/** Every function a statement list defines, at any depth. */
function declaredFunctions(value: unknown, into: Set<string> = new Set()): Set<string> {
  if (Array.isArray(value)) {
    for (const entry of value) declaredFunctions(entry, into);
    return into;
  }
  if (!value || typeof value !== "object") return into;
  const record = value as Record<string, unknown>;
  if (record.k === "func" && typeof record.name === "string") into.add(record.name);
  for (const key of Object.keys(record)) declaredFunctions(record[key], into);
  return into;
}

class Builder {
  nodes: BlueprintNode[] = [];
  edges: BlueprintEdge[] = [];
  warnings: string[] = [];
  comments = 0;
  statements = 0;
  /**
   * Functions this file defines. A call to one of them is that function and not
   * a studio operation that happens to share its name (`parse`, `round`, `len`).
   */
  localFunctions: Set<string>;
  private seq = 0;
  private columns = new Map<number, number>();

  constructor(localFunctions: Set<string> = new Set()) {
    this.localFunctions = localFunctions;
  }

  private uid(prefix: string) {
    this.seq += 1;
    return `${prefix}_${this.seq}`;
  }

  private row(x: number): number {
    const y = this.columns.get(x) ?? 160;
    this.columns.set(x, y + ROW);
    return y;
  }

  /**
   * Blank lines in front of the next statement node. They ride on the first node
   * the statement creates, so the generated file keeps the source's layout.
   */
  private pendingGap = 0;

  add(definitionId: string, x: number, y: number, data: Partial<GraphNodeData> = {}): string {
    const def = getDefinition(definitionId);
    if (!def) throw new Error(`Unknown node definition: ${definitionId}`);
    const id = this.uid("imp");
    const gap = this.pendingGap;
    this.pendingGap = 0;
    this.nodes.push({
      id,
      type: "blueprint",
      position: { x, y },
      data: {
        definitionId,
        label: def.label,
        ...(def.defaults ?? {}),
        ...(gap ? { gap } : {}),
        ...data,
      },
    });
    return id;
  }

  private outHandle(definitionId: string): string {
    const def = getDefinition(definitionId);
    return H.dataOut(def?.outputs[0]?.id ?? "result");
  }

  private inHandle(definitionId: string, index: number): string {
    const def = getDefinition(definitionId);
    const port = def?.inputs[index] ?? def?.inputs[0];
    return H.dataIn(port?.id ?? "value");
  }

  link(from: Out[], to: string, targetHandle = H.execIn) {
    for (const tail of from) {
      this.edges.push({
        id: this.uid("impe"),
        source: tail.node,
        sourceHandle: tail.handle,
        target: to,
        targetHandle,
        markerEnd: { type: MarkerType.ArrowClosed },
      });
    }
  }

  /** Connect an expression output into a specific input port of a node. */
  private attach(from: Out | null, node: string, definitionId: string, index: number) {
    if (!from) return;
    this.edges.push({
      id: this.uid("impe"),
      source: from.node,
      sourceHandle: from.handle,
      target: node,
      targetHandle: this.inHandle(definitionId, index),
      markerEnd: { type: MarkerType.ArrowClosed },
    });
  }

  /* ---------------- expressions ---------------- */

  expr(e: Expr, x: number, y: number, depth = 0): Out {
    if (depth > 24) {
      this.warnings.push("An expression was too deeply nested to import; a placeholder was used.");
      return this.leaf("lit.number", x, y, { value: "0" });
    }
    switch (e.k) {
      case "num":
        return this.leaf("lit.number", x, y, { value: e.v });
      case "str":
        return this.leaf("lit.string", x, y, { value: e.v });
      case "regex":
        return this.leaf("lit.regex", x, y, { value: e.pattern, flags: e.flags ?? "" });
      case "bool":
        return this.leaf("lit.boolean", x, y, { value: e.v });
      case "var":
        return this.leaf("var.read", x, y, { varName: e.name });
      case "none":
        return this.leaf("lit.null", x, y, {});
      case "list":
        return this.leaf("list.literal", x, y, {
          value: e.items
            .map((item) => (item.k === "str" ? JSON.stringify(item.v) : exprText(item)))
            .join(", "),
        });
      case "object": {
        const defId = "lit.object";
        const slots = getDefinition(defId)?.inputs.length ?? 8;
        const shown = e.entries.slice(0, slots);
        if (e.entries.length > shown.length) {
          this.warnings.push(
            `An object literal has ${e.entries.length} fields; an Object node holds ${slots}, so the rest were left out. Add them with a Set Item node after the record is declared.`,
          );
        }
        const data: Record<string, string> = {};
        shown.forEach((entry, index) => {
          data[`key${index}`] = entry.key;
        });
        const id = this.add(defId, x, y, data);
        shown.forEach((entry, index) => {
          const value = this.expr(
            entry.value,
            x - EXPR_DX,
            y + (index - (shown.length - 1) / 2) * 120,
            depth + 1,
          );
          this.attach(value, id, defId, index);
        });
        return { node: id, handle: this.outHandle(defId) };
      }
      case "un": {
        const defId = e.op === "not" ? "logic.not" : "math.neg";
        const child = this.expr(e.a, x - EXPR_DX, y, depth + 1);
        const id = this.add(defId, x, y);
        this.attach(child, id, defId, 0);
        return { node: id, handle: this.outHandle(defId) };
      }
      case "bin": {
        // `**` is a standard-library call rather than a dedicated binary node.
        if (e.op === "**") {
          const defId = "fn.math.pow";
          const base = this.expr(e.a, x - EXPR_DX, y - 70, depth + 1);
          const exp = this.expr(e.b, x - EXPR_DX, y + 70, depth + 1);
          const id = this.add(defId, x, y);
          this.attach(base, id, defId, 0);
          this.attach(exp, id, defId, 1);
          return { node: id, handle: this.outHandle(defId) };
        }
        // A `+` with text on either side is string concatenation, not addition.
        const defId =
          e.op === "+" && (e.a.k === "str" || e.b.k === "str")
            ? "str.concat"
            : BIN_NODES[e.op];
        if (!defId) {
          this.warnings.push(`Operator "${e.op}" has no node; the comparison was skipped.`);
          return this.leaf("lit.number", x, y, { value: "0" });
        }
        const a = this.expr(e.a, x - EXPR_DX, y - 70, depth + 1);
        const b = this.expr(e.b, x - EXPR_DX, y + 70, depth + 1);
        const id = this.add(defId, x, y);
        this.attach(a, id, defId, 0);
        this.attach(b, id, defId, 1);
        return { node: id, handle: this.outHandle(defId) };
      }
      case "index": {
        const defId = "fn.list.get";
        const list = this.expr(e.obj, x - EXPR_DX, y - 70, depth + 1);
        const index = this.expr(e.idx, x - EXPR_DX, y + 70, depth + 1);
        const id = this.add(defId, x, y);
        this.attach(list, id, defId, 0);
        this.attach(index, id, defId, 1);
        return { node: id, handle: this.outHandle(defId) };
      }
      case "call":
        return this.call(e, x, y, depth);
      default:
        this.warnings.push(
          `Expression "${exprText(e).slice(0, 70)}" cannot be modelled; a placeholder was used.`,
        );
        return this.leaf("lit.number", x, y, { value: "0" });
    }
  }

  private leaf(definitionId: string, x: number, y: number, data: Partial<GraphNodeData>): Out {
    const id = this.add(definitionId, x, y, data);
    return { node: id, handle: this.outHandle(definitionId) };
  }

  private call(e: Extract<Expr, { k: "call" }>, x: number, y: number, depth: number): Out {
    const name = normalizeCallName(lastSegment(e.fn));
    const mapped = this.localFunctions.has(lastSegment(e.fn)) ? undefined : resolveStudioCall(e.fn);

    // Java list construction: new ArrayList<>(Arrays.asList(1L, 2L))
    if (name === "newarraylist" || name === "arraylist") {
      return this.expr(e.args[0] ?? { k: "list", items: [] }, x, y, depth + 1);
    }
    if (name === "aslist" || name === "listof") {
      return this.expr({ k: "list", items: e.args }, x, y, depth + 1);
    }

    // `string.Join(sep, list)` only exists to print a list; DimensionalCoder prints
    // lists natively, so the separator is dropped. A bare `join(sep, list)` is a
    // real string operation in Perl and Julia, so only the qualified name is
    // rewritten.
    if (name === "join" && e.fn !== "join" && e.args.length === 2) {
      this.warnings.push(`${e.fn}(…) was imported as a plain list print; the separator was dropped.`);
      return this.expr(e.args[1], x, y, depth + 1);
    }

    // String concatenation is a core node, not a `fn.` standard-library one.
    if (mapped === "str.concat") {
      const defId = "str.concat";
      const args = e.args.slice(0, 2);
      const outs = args.map((arg, i) =>
        this.expr(arg, x - EXPR_DX, y + (i - (args.length - 1) / 2) * 120, depth + 1),
      );
      const id = this.add(defId, x, y, { op: "+" });
      outs.forEach((out, i) => this.attach(out, id, defId, i));
      return { node: id, handle: this.outHandle(defId) };
    }

    if (mapped === "len") {
      const arg = this.expr(e.args[0] ?? { k: "str", v: "" }, x - EXPR_DX, y, depth + 1);
      const id = this.add("call.len", x, y);
      this.attach(arg, id, "call.len", 0);
      return { node: id, handle: this.outHandle("call.len") };
    }

    if (mapped) {
      const defId = `fn.${mapped}`;
      const def = getDefinition(defId);
      if (def) {
        const optional = OPTIONAL_ARGUMENT_NODES.has(def.id);
        // A node with an Extra / Extra args field can carry surplus values, so
        // only nodes with a fixed pin count fall through when the call is wider.
        const carriesExtras = (def.fields ?? []).some(
          (field) => field.id === "extra" || field.id === "args",
        );
        // Only an exact match is that operation: `max(items)` is Python's
        // iterable maximum, not the two-value Maximum node, so it stays a call.
        if (optional || carriesExtras || e.args.length === def.inputs.length) {
          const args = e.args.slice(0, def.inputs.length);
          const outs = args.map((arg, i) =>
            this.expr(arg, x - EXPR_DX, y + (i - (args.length - 1) / 2) * 120, depth + 1),
          );
          const id = this.add(defId, x, y, e.fields ?? {});
          outs.forEach((out, i) => this.attach(out, id, defId, i));
          return { node: id, handle: this.outHandle(defId) };
        }
      }
    }

    // Unknown call: keep it as a generic call node so nothing disappears.
    const receiver =
      e.fn.includes(".") || e.fn.includes(":")
        ? e.args[0] &&
          (e.args[0].k === "var" ? e.args[0].name : e.args[0].k === "call" ? e.args[0].fn : "")
        : "";
    const isMethod = !!receiver && e.fn.startsWith(`${receiver}.`);
    const args = isMethod ? e.args.slice(1) : e.args;
    if (isMethod) {
      this.warnings.push(`Method call "${e.fn}" is not a studio operation; imported as \`${lastSegment(e.fn)}(${args.length} value(s))\`.`);
    }
    const outs = args.slice(0, 2).map((arg, i) =>
      this.expr(arg, x - EXPR_DX, y + (i - (Math.min(args.length, 2) - 1) / 2) * 120, depth + 1),
    );
    // Arguments past the two pins go into the node's Extra args field, exactly
    // as written, so a wide library call is never truncated.
    const extra = args.slice(2).map(exprText).join(", ");
    const id = this.add("call.fn", x, y, {
      ...(e.fields ?? {}),
      // The call keeps its path and its macro marker: `String::from`, `Math.Max`
      // and `format!` are written back the way the source had them.
      fnName: e.fn,
      ...(extra ? { extra } : {}),
    });
    outs.forEach((out, i) => this.attach(out, id, "call.fn", i));
    return { node: id, handle: this.outHandle("call.fn") };
  }

  /* ---------------- statements ---------------- */

  private comment(text: string, x: number) {
    this.comments += 1;
    // The whole comment, not a prefix: a comment is source the graph keeps, and
    // cutting it would make the regenerated file differ from the one imported.
    return this.add("flow.comment", x, this.row(x), { text });
  }

  flow(stmts: Stmt[], x: number, tails: Out[]): Out[] {
    let current = tails;
    for (const stmt of stmts) {
      this.statements += 1;
      const y = this.row(x);
      if (stmt.gap) this.pendingGap = Math.min(stmt.gap, 2);

      switch (stmt.k) {
        case "comment": {
          const id = this.comment(stmt.text, x);
          this.link(current, id);
          current = [{ node: id, handle: H.execOut }];
          break;
        }
        // Raw and passthrough both keep source the canvas cannot model, verbatim.
        case "raw":
        case "passthrough": {
          const id = this.add("flow.raw", x, y, {
            text: stmt.text,
            ...(stmt.k === "raw" && stmt.inBlock ? { inBlock: true } : {}),
          });
          this.link(current, id);
          current = [{ node: id, handle: H.execOut }];
          break;
        }
        case "expr": {
          const id = this.add("flow.expr", x, y);
          this.link(current, id);
          const value = this.expr(stmt.value, x - EXPR_DX, y);
          this.attach(value, id, "flow.expr", 0);
          current = [{ node: id, handle: H.execOut }];
          break;
        }
        case "break":
        case "continue": {
          const defId = stmt.k === "break" ? "flow.break" : "flow.continue";
          const id = this.add(defId, x, y);
          this.link(current, id);
          current = [{ node: id, handle: H.execOut }];
          break;
        }
        case "import": {
          const id = this.add("flow.import", x, y, { text: stmt.text });
          this.link(current, id);
          current = [{ node: id, handle: H.execOut }];
          break;
        }
        case "print": {
          const id = this.add("io.print", x, y);
          this.link(current, id);
          const value = this.expr(stmt.value, x - EXPR_DX, y);
          this.attach(value, id, "io.print", 0);
          current = [{ node: id, handle: H.execOut }];
          break;
        }
        case "setprop": {
          const defId = "value.set";
          const id = this.add(defId, x, y, { name: stmt.name });
          this.link(current, id);
          const owner = this.expr(stmt.object, x - EXPR_DX, y - 70);
          const value = this.expr(stmt.value, x - EXPR_DX, y + 70);
          this.attach(owner, id, defId, 0);
          this.attach(value, id, defId, 1);
          current = [{ node: id, handle: H.execOut }];
          break;
        }
        case "setitem": {
          const defId = "list.set";
          const id = this.add(defId, x, y);
          this.link(current, id);
          const container = this.expr(stmt.container, x - EXPR_DX, y - 70);
          const index = this.expr(stmt.index, x - EXPR_DX, y + 20);
          const value = this.expr(stmt.value, x - EXPR_DX, y + 110);
          this.attach(container, id, defId, 0);
          this.attach(index, id, defId, 1);
          this.attach(value, id, defId, 2);
          current = [{ node: id, handle: H.execOut }];
          break;
        }
        case "augment": {
          const id = this.add("var.augment", x, y, { varName: stmt.name, op: stmt.op });
          this.link(current, id);
          const value = this.expr(stmt.value, x - EXPR_DX, y);
          this.attach(value, id, "var.augment", 0);
          current = [{ node: id, handle: H.execOut }];
          break;
        }
        case "declare":
        case "assign": {
          const defId = stmt.k === "declare" ? "var.declare" : "var.assign";
          const id = this.add(defId, x, y, {
            varName: stmt.name,
            ...(stmt.k === "declare" && stmt.type ? { declType: stmt.type } : {}),
          });
          this.link(current, id);
          const value = this.expr(stmt.value, x - EXPR_DX, y);
          this.attach(value, id, defId, 0);
          current = [{ node: id, handle: H.execOut }];
          break;
        }
        case "return": {
          const id = this.add("flow.return", x, y);
          this.link(current, id);
          if (stmt.value) {
            const value = this.expr(stmt.value, x - EXPR_DX, y);
            this.attach(value, id, "flow.return", 0);
          }
          current = [{ node: id, handle: H.execOut }];
          break;
        }
        case "raise": {
          const id = this.add("flow.raise", x, y);
          this.link(current, id);
          if (stmt.value) {
            const value = this.expr(stmt.value, x - EXPR_DX, y);
            this.attach(value, id, "flow.raise", 0);
          }
          // `raise X from Y`: the cause rides its own optional pin.
          if (stmt.cause) {
            const cause = this.expr(stmt.cause, x - EXPR_DX, y + ROW);
            this.attach(cause, id, "flow.raise", 1);
          }
          current = [{ node: id, handle: H.execOut }];
          break;
        }
        case "try": {
          // `except Exception: pass` has a handler but nothing to run in it, so
          // the node records that the handler exists and the generator writes
          // the empty block back instead of inventing a binding for it.
          const id = this.add("flow.try", x, y, {
            errorName: stmt.catchName,
            catchType: stmt.catchType,
            ...(stmt.hasCatch && !stmt.catchBody.length ? { catchEmpty: true } : {}),
          });
          this.link(current, id);

          const columns = [1, 2, 3].map((step) => x + BRANCH_DX * step);
          const bodyTails = this.flow(stmt.body, columns[0], [
            { node: id, handle: H.execOutBody },
          ]);
          const catchTails = stmt.catchBody.length
            ? this.flow(stmt.catchBody, columns[1], [
                { node: id, handle: H.execOutCatch },
              ])
            : [];
          const finallyTails = stmt.finallyBody.length
            ? this.flow(stmt.finallyBody, columns[2], [
                { node: id, handle: H.execOutFinally },
              ])
            : [];
          // Every path — body, handler, cleanup — continues on the After pin.
          current = [
            ...bodyTails,
            ...catchTails,
            ...finallyTails,
            { node: id, handle: H.execOut },
          ];

          const after = Math.max(
            this.columns.get(x) ?? 160,
            ...columns.map((column) => (this.columns.get(column) ?? y) + ROW),
          );
          this.columns.set(x, after);
          break;
        }
        case "with": {
          const id = this.add("flow.with", x, y, { header: stmt.header });
          this.link(current, id);
          const tails = this.flow(stmt.body, x + BRANCH_DX, [
            { node: id, handle: H.execOutBody },
          ]);
          // The body continues on the statement after the block, and so does the
          // With itself, which is how the generator knows where the block ends.
          current = [...tails, { node: id, handle: H.execOut }];
          break;
        }
        case "func": {
          const fx = Math.max(FUNC_X, x + BRANCH_DX * 2);
          const fy = this.row(fx);
          const params = stmt.params ?? [];
          // Only the param fields hold parameter names; Signature is text.
          const slots = (getDefinition("flow.func")?.fields ?? []).filter((field) =>
            /^param\d$/.test(field.id),
          ).length || 6;
          if (params.length > slots) {
            this.warnings.push(
              `"${stmt.name}" declares ${params.length} parameters; a Function node carries ${slots}.`,
            );
          }
          this.localFunctions.add(stmt.name);
          const id = this.add("flow.func", fx, fy, {
            varName: stmt.name,
            ...Object.fromEntries(params.slice(0, slots).map((name, i) => [`param${i}`, name])),
            ...(stmt.signature ? { signature: stmt.signature } : {}),
            ...(stmt.returnType ? { returnType: stmt.returnType } : {}),
          });
          this.link(current, id);
          this.flow(stmt.body, fx, [{ node: id, handle: H.execOutBody }]);
          // The definition stays in the flow where it was written: a target that
          // keeps source order writes it there, and the others collect the
          // definitions at the top of the file.
          current = [{ node: id, handle: H.execOut }];
          break;
        }
        case "if": {
          const id = this.add("flow.if", x, y);
          this.link(current, id);
          const cond = this.expr(stmt.cond, x - EXPR_DX, y);
          this.attach(cond, id, "flow.if", 0);

          const thenTails = this.flow(stmt.then, x + BRANCH_DX, [
            { node: id, handle: H.execOutThen },
          ]);
          // Without an else, the code after the if runs on both paths: it follows
          // the then-branch and the no-branch exit alike. Keeping the continuation
          // on the spine (rather than on the else port) is what stops the generator
          // from writing it as an `else` block.
          // The branches continue on the statement after the if, and so does the
          // if itself: that spine edge is what tells the generator where the
          // construct ends, so the next statement is emitted once, after it.
          current = [
            ...thenTails,
            ...(stmt.else.length
              ? this.flow(stmt.else, x + BRANCH_DX * 2, [{ node: id, handle: H.execOutElse }])
              : []),
            { node: id, handle: H.execOut },
          ];

          // Continue the spine below both branches.
          const after = Math.max(
            this.columns.get(x) ?? 160,
            (this.columns.get(x + BRANCH_DX) ?? y) + ROW,
            (this.columns.get(x + BRANCH_DX * 2) ?? y) + ROW,
          );
          this.columns.set(x, after);
          break;
        }
        case "foreach": {
          const id = this.add("flow.foreach", x, y, {
            header: stmt.header,
            target: stmt.target,
          });
          this.link(current, id);
          // The Over pin holds the same value the header iterates, so the node
          // is editable and other targets can use it; the header wins for
          // Python, where it is the exact source text.
          if (stmt.iterable) {
            const iterable = this.expr(stmt.iterable, x - EXPR_DX, y);
            this.attach(iterable, id, "flow.foreach", 0);
          }
          const tails = stmt.body.length
            ? this.flow(stmt.body, x + BRANCH_DX, [{ node: id, handle: H.execOutBody }])
            : [];
          // The body loops back into the next item, not into the statement after.
          this.link(tails, id, H.execIn);
          current = [{ node: id, handle: H.execOut }];

          const afterItem = Math.max(
            this.columns.get(x) ?? 160,
            (this.columns.get(x + BRANCH_DX) ?? y) + ROW,
          );
          this.columns.set(x, afterItem);
          break;
        }
        case "while": {
          const id = this.add("flow.while", x, y);
          this.link(current, id);
          const cond = this.expr(stmt.cond, x - EXPR_DX, y);
          this.attach(cond, id, "flow.while", 0);

          const bodyTails = stmt.body.length
            ? this.flow(stmt.body, x + BRANCH_DX, [{ node: id, handle: H.execOutBody }])
            : [];
          // The body loops back into the test.
          this.link(bodyTails, id, H.execIn);
          current = [{ node: id, handle: H.execOut }];

          const after = Math.max(
            this.columns.get(x) ?? 160,
            (this.columns.get(x + BRANCH_DX) ?? y) + ROW,
          );
          this.columns.set(x, after);
          break;
        }
      }
    }
    return current;
  }
}

/* ------------------------------------------------------------------ */

/**
 * Turn source text into canvas nodes.
 *
 * Asynchronous because Python is parsed by CPython itself (`parseSourceAsync`),
 * which runs in a separate process; the other targets resolve immediately.
 */
export async function graphFromSource(
  text: string,
  language: LanguageId,
): Promise<ImportResult> {
  const parsed = await parseSourceAsync(text, language);
  const builder = new Builder(declaredFunctions(parsed.statements));
  const warnings = [...parsed.warnings];
  const engine = parsed.engine ?? "built-in parser";

  if (!parsed.statements.length) {
    return {
      nodes: [],
      edges: [],
      language,
      engine,
      warnings: warnings.length
        ? warnings
        : ["No statements were recognised in that file."],
      summary: { statements: 0, nodes: 0, edges: 0, comments: 0 },
    };
  }

  const start = builder.add("flow.start", MAIN_X, 40);
  builder.flow(parsed.statements, MAIN_X, [{ node: start, handle: H.execOut }]);

  warnings.push(...builder.warnings);
  return {
    nodes: builder.nodes,
    edges: builder.edges,
    language,
    engine,
    // One line per distinct message: a statement that is reported once as a
    // statement and once as a part is still one thing to fix.
    warnings: [...new Set(warnings)],
    summary: {
      statements: builder.statements,
      nodes: builder.nodes.length,
      edges: builder.edges.length,
      comments: builder.comments,
    },
  };
}
