import type { BlueprintEdge, BlueprintNode, LanguageId, NodeDefinition } from "./types";
import { LANGUAGE_LABELS } from "./types";
import { getDefinition } from "./registry";
import {
  libraryById,
  libraryForCall,
  libraryForReceiver,
  libraryImport,
  libraryInstall,
} from "./libraries";

export type DiagnosticSeverity = "error" | "warning" | "info";

export interface Diagnostic {
  id: string;
  severity: DiagnosticSeverity;
  message: string;
  nodeId?: string;
}

const exec = (handle: string | null | undefined) => !!handle && handle.startsWith("exec");

const labelOf = (node: BlueprintNode) =>
  String(node.data.label ?? node.data.definitionId ?? "Node");

/**
 * Every node reachable by following exec pins from the given entry points.
 * `skip` lets the caller refuse to step into function bodies: a function runs
 * when it is called, not while Start passes over its definition.
 */
function walkExec(
  entry: string[],
  edges: BlueprintEdge[],
  skip?: (sourceId: string, handle: string) => boolean,
): Set<string> {
  const seen = new Set<string>();
  const stack = [...entry];
  while (stack.length) {
    const id = stack.pop() as string;
    if (seen.has(id)) continue;
    seen.add(id);
    for (const edge of edges) {
      if (edge.source !== id || !exec(edge.sourceHandle)) continue;
      if (skip?.(id, String(edge.sourceHandle))) continue;
      stack.push(edge.target);
    }
  }
  return seen;
}

/** Find a cycle in data edges (a graph loaded from a file can contain one). */
function dataCycle(nodes: BlueprintNode[], edges: BlueprintEdge[]): string | null {
  const dataEdges = edges.filter((e) => !exec(e.sourceHandle) && !exec(e.targetHandle));
  const bySource = new Map<string, string[]>();
  for (const edge of dataEdges) {
    const list = bySource.get(edge.source) ?? [];
    list.push(edge.target);
    bySource.set(edge.source, list);
  }
  const state = new Map<string, number>();
  const visit = (id: string): boolean => {
    const current = state.get(id) ?? 0;
    if (current === 1) return true;
    if (current === 2) return false;
    state.set(id, 1);
    for (const next of bySource.get(id) ?? []) {
      if (visit(next)) return true;
    }
    state.set(id, 2);
    return false;
  };
  for (const node of nodes) {
    if (visit(node.id)) return node.id;
  }
  return null;
}

const functionParams = (node: BlueprintNode) =>
  [0, 1, 2, 3, 4, 5]
    .map((index) => String(node.data[`param${index}`] ?? "").trim())
    .filter(Boolean);

/**
 * Structural checks that do not depend on a particular code generator.
 * The target-specific warnings are produced by the generators themselves and
 * shown alongside these in the Problems panel.
 */
export function validateGraph(
  nodes: BlueprintNode[],
  edges: BlueprintEdge[],
  language: LanguageId,
): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const push = (
    severity: DiagnosticSeverity,
    message: string,
    nodeId?: string,
    key = message,
  ) => {
    diagnostics.push({ id: `${nodeId ?? "graph"}:${key}`, severity, message, nodeId });
  };

  if (!nodes.length) {
    push("info", "The canvas is empty. Add a Start node, or load the sample graph.");
    return diagnostics;
  }

  const ids = new Set(nodes.map((n) => n.id));
  const nodeById = new Map(nodes.map((node) => [node.id, node]));
  for (const edge of edges) {
    if (!ids.has(edge.source) || !ids.has(edge.target)) {
      push("warning", "A link points at a node that no longer exists; save and reopen the graph.");
    }
  }
  for (const node of nodes) {
    if (node.parentId && !ids.has(node.parentId)) {
      push("warning", `"${labelOf(node)}" belongs to a group that no longer exists.`, node.id);
    }
  }

  const starts = nodes.filter((n) => getDefinition(n.data.definitionId)?.kind === "start");
  if (!starts.length) {
    push("error", "No Start node. Add one and connect it to the first statement.");
  } else if (starts.length > 1) {
    push("warning", `${starts.length} Start nodes found; only the first is used.`, starts[1].id);
  }

  const functions = nodes.filter(
    (node) => getDefinition(node.data.definitionId)?.kind === "func",
  );
  /**
   * A function body hangs off its own node (the importer uses the function's
   * exec-out, the editor the body pin), so walking the top level must not step
   * into it: the body runs when the function is called.
   */
  const isBodyPin = (sourceId: string, handle: string) =>
    (handle === "execOut" || handle === "execOutBody") &&
    functions.some((fn) => fn.id === sourceId);

  const reachable = starts.length ? walkExec([starts[0].id], edges, isBodyPin) : new Set<string>();

  // Names only collide inside one scope: two functions may each declare `co`,
  // which every target accepts, so the body of each function is its own scope.
  const scopeOf = new Map<string, string>();
  for (const fn of functions) {
    const bodyEntry = edges
      .filter(
        (edge) =>
          edge.source === fn.id &&
          (edge.sourceHandle === "execOut" || edge.sourceHandle === "execOutBody"),
      )
      .map((edge) => edge.target);
    for (const id of walkExec(bodyEntry, edges, isBodyPin)) {
      if (!scopeOf.has(id)) scopeOf.set(id, fn.id);
    }
  }
  for (const id of scopeOf.keys()) reachable.add(id);

  const declarations = new Map<string, { name: string; count: number }>();
  const functionNames = new Map<string, BlueprintNode>();
  // One reminder per library is enough even when an Import node and a call
  // both name it, or several calls use the same package.
  const librariesSeen = new Set<string>();

  /**
   * Record a library use from any node. An Import node names the dependency;
   * a qualified Call Function or a method receiver can use it without one. The
   * first node that mentions the library owns the warning so clicking it takes
   * the user somewhere useful.
   */
  const remindLibrary = (rawId: string, nodeId: string) => {
    const libraryId = rawId.trim();
    if (!libraryId || librariesSeen.has(libraryId)) return;
    librariesSeen.add(libraryId);
    const entry = libraryById(libraryId);
    if (!entry) {
      push(
        "warning",
        `The graph names an unknown library ("${libraryId}"). Choose a library from the list or use a Custom statement.`,
        nodeId,
        `library:${libraryId}`,
      );
    } else if (!libraryImport(language, libraryId)) {
      push(
        "warning",
        `The ${entry.label} library has no ${LANGUAGE_LABELS[language]} import line. Choose another library or use a Custom statement.`,
        nodeId,
        `library:${libraryId}`,
      );
    } else {
      const install = libraryInstall(language, libraryId);
      if (install) {
        push(
          "warning",
          `The ${entry.label} library is an external dependency. Install it for ${LANGUAGE_LABELS[language]} before running: ${install}`,
          nodeId,
          `install:${libraryId}`,
        );
      }
    }
  };

  for (const node of nodes) {
    const def = getDefinition(node.data.definitionId);
    if (!def) {
      push("error", `Unknown node type "${String(node.data.definitionId)}".`, node.id);
      continue;
    }

    if (def.languages && !def.languages.includes(language)) {
      push(
        "warning",
        `"${def.label}" is not supported by the selected target; switch language or remove it.`,
        node.id,
      );
    }

    // A library use is a dependency, not just a line of text. Import nodes
    // name it directly; qualified calls and method receivers can use it even
    // when the graph has no Import node at all.
    if (def.id === "flow.import") {
      remindLibrary(String(node.data.library ?? ""), node.id);
    } else if (def.id === "call.fn") {
      const called = String(node.data.fnName ?? "");
      const libraryId = libraryForCall(language, called);
      if (libraryId) remindLibrary(libraryId, node.id);
    } else if (def.id === "fn.method.call") {
      const receiverEdge = edges.find(
        (edge) => edge.target === node.id && edge.targetHandle === "in-obj",
      );
      const receiverNode = receiverEdge ? nodeById.get(receiverEdge.source) : undefined;
      const receiverDef = receiverNode ? getDefinition(receiverNode.data.definitionId) : undefined;
      const receiver =
        receiverDef &&
        (receiverDef.kind === "variable" ||
          receiverDef.kind === "declare" ||
          receiverDef.kind === "assign")
          ? String(receiverNode?.data.varName ?? "")
          : "";
      const libraryId = receiver ? libraryForReceiver(language, receiver) : undefined;
      if (libraryId) remindLibrary(libraryId, node.id);
    }

    if (def.isStatement && def.kind !== "start" && def.kind !== "func" && !reachable.has(node.id)) {
      push("warning", `"${def.label}" is not connected to the flow and will not be emitted.`, node.id);
    }

    if (def.kind === "declare" || def.kind === "assign") {
      const name = String(node.data.varName ?? "").trim();
      if (!name) {
        push("error", `"${def.label}" needs a variable name.`, node.id);
      } else if (def.kind === "declare") {
        const key = `${scopeOf.get(node.id) ?? "top-level"}:${name}`;
        const entry = declarations.get(key) ?? { name, count: 0 };
        entry.count += 1;
        declarations.set(key, entry);
      }
    }

    if (def.kind === "func") {
      const name = String(node.data.varName ?? "").trim();
      if (!name) {
        push("error", "Function needs a name.", node.id);
      } else if (functionNames.has(name)) {
        push("warning", `More than one function is named "${name}".`, node.id);
      } else {
        functionNames.set(name, node);
      }
      const params = functionParams(node);
      if (new Set(params).size !== params.length) {
        push("warning", `Function "${name}" has two parameters with the same name.`, node.id);
      }
      if (params.length && language === "asm") {
        push("warning", "The Assembly target does not support function parameters.", node.id);
      }
    }

    if (def.kind === "variable" || def.kind === "declare" || def.kind === "assign") {
      const name = String(node.data.varName ?? "").trim();
      if (name && !/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) {
        push(
          "info",
          `"${name}" is not a conventional identifier; the generator will normalise it.`,
          node.id,
        );
      }
    }

    // A call to a studio function must not pass more values than it declares.
    if (def.kind === "call" && def.id === "call.fn") {
      const fnName = String(node.data.fnName ?? "").trim();
      const target = functionNames.get(fnName);
      if (target) {
        const params = functionParams(target);
        const supplied = def.inputs.filter((p) =>
          edges.some((e) => e.target === node.id && e.targetHandle === `in-${p.id}`),
        ).length;
        if (supplied > params.length) {
          push(
            "warning",
            `"${fnName}" is called with ${supplied} value(s) but declares ${params.length} parameter(s).`,
            node.id,
          );
        }
      }
    }

    // Missing data inputs would make the generator invent a default value.
    // Return may legitimately have no value, and Call arguments are optional.
    // An Object's pins pair with the Key fields beside them: an unused Value pin is
    // spare capacity, not a missing input, so only a key without a value is reported.
    if (def.id === "lit.object") {
      def.inputs.forEach((input, index) => {
        const key = String(node.data?.[`key${index}`] ?? "").trim();
        if (!key) return;
        const connected = edges.some(
          (e) => e.target === node.id && e.targetHandle === `in-${input.id}`,
        );
        if (!connected) {
          push(
            "warning",
            `"${def.label}" entry "${key}" has nothing connected to "${input.label}".`,
            node.id,
            `missing:${input.id}`,
          );
        }
      });
    }

    if (
      def.kind !== "call" &&
      def.kind !== "func" &&
      def.kind !== "group" &&
      def.kind !== "return" &&
      // A bare `raise` re-throws the error being handled, so an empty Value pin is
      // a statement in its own right, not a missing connection.
      def.id !== "flow.raise" &&
      def.id !== "lit.object"
    ) {
      const required = def.requiredParams ?? def.inputs.length;
      def.inputs.forEach((input, index) => {
        // Pins after the required ones are optional by design.
        if (index >= required) return;
        const connected = edges.some(
          (e) => e.target === node.id && e.targetHandle === `in-${input.id}`,
        );
        if (!connected) {
          push(
            "warning",
            `"${def.label}" has nothing connected to "${input.label}".`,
            node.id,
            `missing:${input.id}`,
          );
        }
      });
    }
  }

  // Python, SQL and Assembly simply rebind a name; only the C-like targets reject
  // a second declaration in one scope, so only they get a warning.
  // `let` throws a SyntaxError when the same name is declared twice in a
  // scope, so JavaScript and TypeScript join the typed targets here.
  const rejectsRedeclaration = language === "cpp" || language === "csharp" || language === "java" ||
    language === "go" || language === "rust" || language === "javascript" ||
    language === "typescript";
  for (const [key, { name, count }] of declarations) {
    if (count > 1) {
      push(
        rejectsRedeclaration ? "warning" : "info",
        rejectsRedeclaration
          ? `Variable "${name}" is declared ${count} times in one scope; ${language === "go" ? "Go" : "this target"} rejects redeclaration. Convert the repeats to Assign Variable.`
          : `Variable "${name}" is declared ${count} times in one scope, which ${language === "python" ? "Python" : "this target"} accepts.`,
        undefined,
        `dup-decl:${key}`,
      );
    }
  }

  const cycle = dataCycle(nodes, edges);
  if (cycle) {
    push("error", "The graph contains a value loop; break the cycle before generating code.", cycle);
  }

  const rank: Record<DiagnosticSeverity, number> = { error: 0, warning: 1, info: 2 };
  return diagnostics.sort((a, b) => rank[a.severity] - rank[b.severity]);
}

export function countProblems(diagnostics: Diagnostic[]): {
  errors: number;
  warnings: number;
  infos: number;
} {
  return {
    errors: diagnostics.filter((d) => d.severity === "error").length,
    warnings: diagnostics.filter((d) => d.severity === "warning").length,
    infos: diagnostics.filter((d) => d.severity === "info").length,
  };
}
