import type { BlueprintEdge, BlueprintNode, LanguageId } from "./types";

/**
 * Version history: a local, bounded list of graph snapshots.
 *
 * Editing is cheap and destructive, so every change is also saved here after a
 * short pause. It lives in `localStorage` beside the live graph rather than in
 * the graph format, so opening a saved file does not carry someone else's
 * history with it.
 */
export interface HistoryEntry {
  id: string;
  at: number;
  label: string;
  language: LanguageId;
  nodes: BlueprintNode[];
  edges: BlueprintEdge[];
  /** Cheap hash of the graph, so an unchanged autosave is not stored twice. */
  fingerprint: string;
}

const HISTORY_KEY = "dimensional-coder-history-v1";
const HISTORY_LIMIT = 40;

/** Drop interaction state and copy the data, so a snapshot cannot be mutated. */
export function snapshotNodes(nodes: BlueprintNode[]): BlueprintNode[] {
  return nodes.map((node) => ({
    ...node,
    selected: false,
    dragging: false,
    measured: undefined,
    data: { ...node.data },
  }));
}

export function snapshotEdges(edges: BlueprintEdge[]): BlueprintEdge[] {
  return edges.map((edge) => ({ ...edge, selected: false }));
}

/** Stable, short fingerprint of what the graph *means* (not how it is drawn). */
function graphFingerprint(
  nodes: BlueprintNode[],
  edges: BlueprintEdge[],
  language: LanguageId,
): string {
  const text = JSON.stringify({
    language,
    nodes: nodes.map((node) => ({
      id: node.id,
      position: node.position,
      parentId: node.parentId,
      data: node.data,
    })),
    edges: edges.map((edge) => ({
      source: edge.source,
      sourceHandle: edge.sourceHandle,
      target: edge.target,
      targetHandle: edge.targetHandle,
    })),
  });
  let hash = 0;
  for (let index = 0; index < text.length; index += 1) {
    hash = (hash * 31 + text.charCodeAt(index)) | 0;
  }
  return `${text.length}:${hash}`;
}

const isEntry = (value: unknown): value is HistoryEntry => {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.id === "string" &&
    typeof record.at === "number" &&
    Array.isArray(record.nodes) &&
    Array.isArray(record.edges)
  );
};

export function readHistory(): HistoryEntry[] {
  if (typeof localStorage === "undefined") return [];
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isEntry).slice(0, HISTORY_LIMIT);
  } catch {
    // A full or unreadable store should not stop the editor from working.
    return [];
  }
}

function writeHistory(entries: HistoryEntry[]): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(entries));
  } catch {
    // Quota exceeded: keep the newest half rather than failing the edit.
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(entries.slice(0, 10)));
    } catch {
      // Nothing else to try; the live graph is still saved by the store.
    }
  }
}

/**
 * Record a snapshot unless the graph is unchanged. Returns the new list, newest
 * first, so the caller can render it without re-reading storage.
 */
export function recordHistory(
  nodes: BlueprintNode[],
  edges: BlueprintEdge[],
  language: LanguageId,
  label = "Autosave",
): HistoryEntry[] {
  const entries = readHistory();
  const fingerprint = graphFingerprint(nodes, edges, language);
  if (entries[0]?.fingerprint === fingerprint) return entries;
  const entry: HistoryEntry = {
    id: `h_${Date.now().toString(36)}_${Math.round(Math.random() * 1e6).toString(36)}`,
    at: Date.now(),
    label,
    language,
    nodes: snapshotNodes(nodes),
    edges: snapshotEdges(edges),
    fingerprint,
  };
  const next = [entry, ...entries].slice(0, HISTORY_LIMIT);
  writeHistory(next);
  return next;
}

export function removeHistoryEntry(id: string): HistoryEntry[] {
  const next = readHistory().filter((entry) => entry.id !== id);
  writeHistory(next);
  return next;
}
