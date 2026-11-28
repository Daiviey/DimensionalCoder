import { create } from "zustand";
import { persist } from "zustand/middleware";
import {
  addEdge,
  applyEdgeChanges,
  applyNodeChanges,
  MarkerType,
  type Connection,
  type EdgeChange,
  type NodeChange,
} from "@xyflow/react";
import { H } from "./types";
import type {
  BlueprintEdge,
  BlueprintNode,
  GraphNodeData,
  LanguageId,
} from "./types";
import { getDefinition } from "./registry";
import { PRESETS } from "./presets";
import { arrangeNodes } from "./arrange";
import { defaultNodeText, isKnownNodeText } from "./languageSyntax";

let idCounter = 0;
const uid = (prefix: string) => `${prefix}_${Date.now().toString(36)}_${idCounter++}`;

const isExecHandle = (handle: string | null | undefined) =>
  !!handle && handle.startsWith("exec");

const hasParent = (node: BlueprintNode) => !!node.parentId;

/** Would adding source -> target close a data loop? */
function wouldCycle(edges: BlueprintEdge[], source: string, target: string): boolean {
  const seen = new Set<string>();
  const stack = [target];
  while (stack.length) {
    const current = stack.pop() as string;
    if (current === source) return true;
    if (seen.has(current)) continue;
    seen.add(current);
    for (const edge of edges) {
      if (edge.source === current) stack.push(edge.target);
    }
  }
  return false;
}

/**
 * Reason a proposed connection is not allowed, or null when it is valid.
 * Exec pins pair with exec pins, data pins with data pins, a data edge may not
 * loop back on itself, and each input accepts a single edge.
 */
export function connectionError(
  connection: Connection,
  edges: BlueprintEdge[],
): string | null {
  const { source, target, sourceHandle, targetHandle } = connection;
  if (!source || !target) return "Drag from an output pin onto an input pin.";
  if (source === target) return "A node cannot be wired to itself.";
  if (!sourceHandle || !targetHandle) return "Grab a pin to start a connection.";
  if (isExecHandle(sourceHandle) !== isExecHandle(targetHandle)) {
    return "White flow pins only connect to flow pins; colored data pins only connect to data pins.";
  }
  if (!isExecHandle(sourceHandle)) {
    if (!sourceHandle.startsWith("out-") || !targetHandle.startsWith("in-")) {
      return "Data must flow from an output pin into an input pin.";
    }
    if (wouldCycle(edges, source, target)) {
      return "That connection would create a value loop.";
    }
  }
  const existing = edges.find(
    (edge) => edge.target === target && edge.targetHandle === targetHandle,
  );
  if (existing && existing.source === source) return "Those pins are already connected.";
  return null;
}

function makeNode(
  definitionId: string,
  position: { x: number; y: number },
  overrides: Partial<GraphNodeData> = {},
  language: LanguageId = "python",
): BlueprintNode {
  const def = getDefinition(definitionId);
  if (!def) throw new Error(`Unknown definition: ${definitionId}`);
  // A new Raw Code or Import node starts with a line the target can actually
  // read, because those fields are source text rather than neutral data.
  const sourceDefault = defaultNodeText(definitionId, "text", language);
  const data: GraphNodeData = {
    definitionId,
    label: def.label,
    ...(def.defaults ?? {}),
    ...(sourceDefault === undefined ? {} : { text: sourceDefault }),
    ...overrides,
  };
  return {
    id: uid(def.kind),
    type: "blueprint",
    position,
    data,
  };
}

function makeGroupNode(position: { x: number; y: number }): BlueprintNode {
  return {
    id: uid("group"),
    type: "group",
    position,
    style: { width: 380, height: 260 },
    data: { definitionId: "flow.group", label: "Group" },
  };
}

/** Move children of removed groups back onto the canvas. */
function releaseChildren(
  nodes: BlueprintNode[],
  removed: Set<string>,
): BlueprintNode[] {
  if (!removed.size) return nodes;
  const byId = new Map(nodes.map((n) => [n.id, n]));
  return nodes.map((node) => {
    if (!node.parentId || !removed.has(node.parentId)) return node;
    const parent = byId.get(node.parentId);
    const dx = parent?.position.x ?? 0;
    const dy = parent?.position.y ?? 0;
    return {
      ...node,
      parentId: undefined,
      extent: undefined,
      position: { x: node.position.x + dx, y: node.position.y + dy },
    };
  });
}

interface Snapshot {
  nodes: BlueprintNode[];
  edges: BlueprintEdge[];
  language: LanguageId;
}

interface StudioState {
  nodes: BlueprintNode[];
  edges: BlueprintEdge[];
  language: LanguageId;
  /** Search text that highlights matching nodes; not part of the graph. */
  search: string;
  past: Snapshot[];
  future: Snapshot[];
  onNodesChange: (changes: NodeChange<BlueprintNode>[]) => void;
  onEdgesChange: (changes: EdgeChange<BlueprintEdge>[]) => void;
  onConnect: (connection: Connection) => string | null;
  addNode: (definitionId: string, position: { x: number; y: number }) => void;
  updateNodeData: (id: string, patch: Partial<GraphNodeData>) => void;
  /** Swap a node's type, keeping every field the new type also has. */
  convertNode: (id: string, definitionId: string) => void;
  removeNode: (id: string) => void;
  deleteSelected: () => void;
  setLanguage: (language: LanguageId) => void;
  setSearch: (search: string) => void;
  clear: () => void;
  /** Replace the canvas with one of the ready-made graphs in presets.ts. */
  loadPreset: (presetId: string) => void;
  /** A sample was just loaded: tidy it once its nodes have been measured. */
  pendingLayout: boolean;
  /** Tidy a freshly loaded sample without adding a second undo step. */
  layoutPreset: () => void;
  /** Tidy the canvas from the wires: flow order, value columns, function blocks. */
  arrange: () => void;
  loadGraph: (doc: {
    nodes: BlueprintNode[];
    edges: BlueprintEdge[];
    language: LanguageId;
  }) => void;
  groupSelection: (ids: string[]) => void;
  ungroup: (groupId: string) => void;
  undo: () => void;
  redo: () => void;
}

const HISTORY_LIMIT = 100;

const snapshotOf = (state: {
  nodes: BlueprintNode[];
  edges: BlueprintEdge[];
  language: LanguageId;
}): Snapshot => ({
  nodes: state.nodes,
  edges: state.edges,
  language: state.language,
});

const historyPatch = (state: StudioState): Pick<StudioState, "past" | "future"> => ({
  past: [...state.past.slice(-(HISTORY_LIMIT - 1)), snapshotOf(state)],
  future: [],
});

export const useStudio = create<StudioState>()(
  persist(
    (set, get) => ({
      nodes: [],
      edges: [],
      language: "python",
      search: "",
      pendingLayout: false,
      past: [],
      future: [],

      onNodesChange: (changes) =>
        set((s) => {
          const removed = new Set(
            changes.filter((c) => c.type === "remove").map((c) => c.id),
          );
          const nodes = releaseChildren(
            applyNodeChanges(changes, s.nodes),
            removed,
          );
          if (!removed.size) return { nodes };
          return {
            ...historyPatch(s),
            nodes,
            edges: s.edges.filter(
              (e) => !removed.has(e.source) && !removed.has(e.target),
            ),
          };
        }),

      onEdgesChange: (changes) =>
        set((s) => {
          const structural = changes.some((change) => change.type !== "select");
          return {
            ...(structural ? historyPatch(s) : {}),
            edges: applyEdgeChanges(changes, s.edges),
          };
        }),

      onConnect: (connection) => {
        const s = get();
        const error = connectionError(connection, s.edges);
        if (error) return error;
        // One edge per input pin: replace whatever was wired there before.
        const kept = s.edges.filter(
          (e) =>
            !(e.target === connection.target && e.targetHandle === connection.targetHandle),
        );
        set({
          ...historyPatch(s),
          edges: addEdge(
            { ...connection, markerEnd: { type: MarkerType.ArrowClosed } },
            kept,
          ),
        });
        return null;
      },

      addNode: (definitionId, position) => {
        const def = getDefinition(definitionId);
        if (!def) return;
        if (def.kind === "group") {
          set((s) => ({
            ...historyPatch(s),
            nodes: [makeGroupNode(position), ...s.nodes],
          }));
          return;
        }
        set((s) => ({
          ...historyPatch(s),
          nodes: [...s.nodes, makeNode(definitionId, position, {}, s.language)],
        }));
      },

      updateNodeData: (id, patch) =>
        set((s) => ({
          ...historyPatch(s),
          nodes: s.nodes.map((n) =>
            n.id === id ? { ...n, data: { ...n.data, ...patch } } : n,
          ),
        })),

      convertNode: (id, definitionId) =>
        set((s) => {
          const def = getDefinition(definitionId);
          const node = s.nodes.find((n) => n.id === id);
          if (!def || !node || node.data.definitionId === definitionId) return {};

          const data: GraphNodeData = { definitionId, label: def.label, ...(def.defaults ?? {}) };
          // Text the two types share (a name, a note, raw source) survives.
          const shared = new Set([
            ...Object.keys(def.defaults ?? {}),
            ...(def.fields ?? []).map((field) => field.id),
          ]);
          for (const [key, value] of Object.entries(node.data)) {
            if (key !== "definitionId" && key !== "label" && shared.has(key) && typeof value === "string") {
              (data as Record<string, unknown>)[key] = value;
            }
          }

          // A pin the new type does not have cannot stay connected.
          const inputs = new Set([
            ...(def.isStatement && def.kind !== "start" ? [H.execIn] : []),
            ...def.inputs.map((port) => H.dataIn(port.id)),
          ]);
          const outputs = new Set([
            ...def.outputs.map((port) => H.dataOut(port.id)),
            ...(def.isStatement
              ? [H.execOut, H.execOutThen, H.execOutElse]
              : []),
            ...(def.kind === "while" ||
            def.kind === "with" ||
            def.kind === "foreach" ||
            def.kind === "func"
              ? [H.execOutBody]
              : []),
            ...(def.kind === "try"
              ? [H.execOutBody, H.execOutCatch, H.execOutFinally]
              : []),
          ]);
          const fits = (edge: BlueprintEdge) =>
            (edge.source !== id || outputs.has(edge.sourceHandle ?? "")) &&
            (edge.target !== id || inputs.has(edge.targetHandle ?? ""));

          return {
            ...historyPatch(s),
            nodes: s.nodes.map((n) => (n.id === id ? { ...n, data } : n)),
            edges: s.edges.filter(fits),
          };
        }),

      removeNode: (id) =>
        set((s) => ({
          ...historyPatch(s),
          nodes: releaseChildren(
            s.nodes.filter((n) => n.id !== id),
            new Set([id]),
          ),
          edges: s.edges.filter((e) => e.source !== id && e.target !== id),
        })),

      deleteSelected: () =>
        set((s) => {
          const removed = new Set(s.nodes.filter((n) => n.selected).map((n) => n.id));
          if (!removed.size) return {};
          return {
            ...historyPatch(s),
            nodes: releaseChildren(
              s.nodes.filter((n) => !removed.has(n.id)),
              removed,
            ),
            edges: s.edges.filter(
              (e) => !removed.has(e.source) && !removed.has(e.target),
            ),
          };
        }),

      setLanguage: (language) =>
        set((s) => {
          let migrated = false;
          // Only pristine source defaults move: imported or hand-edited Raw Code
          // and Import text is the user's code and must not be rewritten. A
          // library-backed Import keeps its id and resolves again in codegen.
          const nodes = s.nodes.map((node) => {
            const definitionId = node.data.definitionId;
            if (definitionId === "flow.import" && String(node.data.library ?? "")) return node;
            const value = String(node.data.text ?? "");
            if (!isKnownNodeText(definitionId, "text", value)) return node;
            const next = defaultNodeText(definitionId, "text", language);
            if (next === undefined || next === value) return node;
            migrated = true;
            return { ...node, data: { ...node.data, text: next } };
          });
          if (!migrated) return { language };
          return { ...historyPatch(s), language, nodes };
        }),

      setSearch: (search) => set({ search }),

      clear: () =>
        set((s) => (s.nodes.length ? { ...historyPatch(s), nodes: [], edges: [] } : {})),

      loadGraph: (doc) =>
        set((s) => ({
          ...historyPatch(s),
          nodes: doc.nodes.map((n) => ({ ...n, selected: false, dragging: false })),
          edges: doc.edges.map((e) => ({ ...e, selected: false })),
          language: doc.language,
          // A query naming nodes of the old graph would ring unrelated ones.
          search: "",
        })),

      groupSelection: (ids) => {
        const s = get();
        const selected = s.nodes.filter(
          (n) =>
            ids.includes(n.id) &&
            !hasParent(n) &&
            getDefinition(n.data.definitionId)?.kind !== "group",
        );
        if (selected.length < 1) return;

        const width = (n: BlueprintNode) => n.measured?.width ?? n.width ?? 180;
        const height = (n: BlueprintNode) => n.measured?.height ?? n.height ?? 120;
        const pad = 32;
        const head = 34;
        const minX = Math.min(...selected.map((n) => n.position.x)) - pad;
        const minY = Math.min(...selected.map((n) => n.position.y)) - pad - head;
        const maxX = Math.max(...selected.map((n) => n.position.x + width(n))) + pad;
        const maxY = Math.max(...selected.map((n) => n.position.y + height(n))) + pad;

        const group: BlueprintNode = {
          ...makeGroupNode({ x: minX, y: minY }),
          style: { width: maxX - minX, height: maxY - minY },
        };
        const reparented = s.nodes.map((n) =>
          selected.some((sel) => sel.id === n.id)
            ? {
                ...n,
                parentId: group.id,
                extent: "parent" as const,
                position: { x: n.position.x - minX, y: n.position.y - minY },
              }
            : n,
        );
        set({ ...historyPatch(s), nodes: [group, ...reparented] });
      },

      ungroup: (groupId) =>
        set((s) => {
          const group = s.nodes.find((n) => n.id === groupId);
          if (!group) return {};
          const gx = group.position.x;
          const gy = group.position.y;
          return {
            ...historyPatch(s),
            nodes: s.nodes
              .filter((n) => n.id !== groupId)
              .map((n) =>
                n.parentId === groupId
                  ? {
                      ...n,
                      parentId: undefined,
                      extent: undefined,
                      position: { x: n.position.x + gx, y: n.position.y + gy },
                    }
                  : n,
              ),
          };
        }),

      loadPreset: (presetId) => {
        const preset = PRESETS.find((entry) => entry.id === presetId);
        if (!preset) return;
        const language = get().language;
        // Preset ids are local, so every load gets fresh node ids and the wires
        // follow their nodes to the new ones.
        const ids = new Map<string, string>();
        const nodes = preset.nodes.map((entry) => {
          const node = makeNode(
            entry.definitionId,
            { x: entry.at[0], y: entry.at[1] },
            entry.data,
            language,
          );
          ids.set(entry.id, node.id);
          return node;
        });
        const edges: BlueprintEdge[] = preset.wires.map((wire) => ({
          id: uid("e"),
          source: ids.get(wire.from) as string,
          sourceHandle: wire.fromHandle,
          target: ids.get(wire.to) as string,
          targetHandle: wire.toHandle,
          markerEnd: { type: MarkerType.ArrowClosed },
        }));
        set((s) => ({
          ...historyPatch(s),
          nodes,
          edges,
          search: "",
          // The canvas lays the graph out from its wires once the nodes know
          // their own size; the authored positions are only a starting point.
          pendingLayout: true,
        }));
      },

      layoutPreset: () =>
        set((s) => {
          if (!s.nodes.length) return {};
          // No history entry: loading the sample is the step to undo. Called
          // twice — once when the nodes are first measured, once when their
          // content has settled — so it must stay idempotent.
          return { nodes: arrangeNodes(s.nodes, s.edges), pendingLayout: false };
        }),

      arrange: () =>
        set((s) => {
          const nodes = arrangeNodes(s.nodes, s.edges);
          // Nothing moved, so there is nothing to undo either.
          if (nodes.every((node, index) => node === s.nodes[index])) return {};
          return { ...historyPatch(s), nodes };
        }),

      undo: () =>
        set((s) => {
          const previous = s.past[s.past.length - 1];
          if (!previous) return {};
          return {
            nodes: previous.nodes,
            edges: previous.edges,
            language: previous.language,
            past: s.past.slice(0, -1),
            future: [snapshotOf(s), ...s.future].slice(0, HISTORY_LIMIT),
          };
        }),

      redo: () =>
        set((s) => {
          const next = s.future[0];
          if (!next) return {};
          return {
            nodes: next.nodes,
            edges: next.edges,
            language: next.language,
            past: [...s.past.slice(-(HISTORY_LIMIT - 1)), snapshotOf(s)],
            future: s.future.slice(1),
          };
        }),
    }),
    {
      name: "dimensional-coder",
      version: 1,
      partialize: (state) =>
        ({
          nodes: state.nodes,
          edges: state.edges,
          language: state.language,
        }) as unknown as StudioState,
      merge: (persisted, current) => {
        const saved = persisted as Partial<StudioState> | undefined;
        if (!saved || !Array.isArray(saved.nodes)) return current;
        return {
          ...current,
          nodes: saved.nodes.map((n) => ({
            ...n,
            selected: false,
            dragging: false,
            measured: undefined,
          })),
          edges: Array.isArray(saved.edges) ? saved.edges : [],
          language: saved.language ?? current.language,
          pendingLayout: false,
        };
      },
    },
  ),
);
