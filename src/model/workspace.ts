import type { BlueprintEdge, BlueprintNode, LanguageId } from "./types";
import { snapshotEdges, snapshotNodes } from "./history";

/**
 * Saved graphs: a small, local workspace of named programs.
 *
 * They are snapshots of whole graphs, not references, so opening one does not
 * depend on a file dialog and an earlier version cannot be edited by accident.
 */
export interface SavedGraph {
  id: string;
  name: string;
  at: number;
  language: LanguageId;
  nodes: BlueprintNode[];
  edges: BlueprintEdge[];
}

const WORKSPACE_KEY = "dimensional-coder-workspace-v1";
const WORKSPACE_LIMIT = 30;

const isSaved = (value: unknown): value is SavedGraph => {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.id === "string" &&
    typeof record.name === "string" &&
    typeof record.at === "number" &&
    Array.isArray(record.nodes) &&
    Array.isArray(record.edges)
  );
};

export function readWorkspace(): SavedGraph[] {
  if (typeof localStorage === "undefined") return [];
  try {
    const raw = localStorage.getItem(WORKSPACE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isSaved).slice(0, WORKSPACE_LIMIT);
  } catch {
    return [];
  }
}

function writeWorkspace(graphs: SavedGraph[]): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(WORKSPACE_KEY, JSON.stringify(graphs));
  } catch {
    // Too large for the store: keep the newest few rather than losing the name.
    try {
      localStorage.setItem(WORKSPACE_KEY, JSON.stringify(graphs.slice(0, 8)));
    } catch {
      // Nothing else to try.
    }
  }
}

/** Save the current graph under a name, replacing the same name if it exists. */
export function saveGraphAs(
  name: string,
  graph: { nodes: BlueprintNode[]; edges: BlueprintEdge[]; language: LanguageId },
): SavedGraph[] {
  const trimmed = name.trim() || "Untitled graph";
  const graphs = readWorkspace();
  const existing = graphs.find(
    (entry) => entry.name.toLowerCase() === trimmed.toLowerCase(),
  );
  const saved: SavedGraph = {
    id: existing?.id ?? `g_${Date.now().toString(36)}`,
    name: trimmed,
    at: Date.now(),
    language: graph.language,
    nodes: snapshotNodes(graph.nodes),
    edges: snapshotEdges(graph.edges),
  };
  const next = [saved, ...graphs.filter((entry) => entry.id !== saved.id)].slice(
    0,
    WORKSPACE_LIMIT,
  );
  writeWorkspace(next);
  return next;
}

export function removeSavedGraph(id: string): SavedGraph[] {
  const next = readWorkspace().filter((entry) => entry.id !== id);
  writeWorkspace(next);
  return next;
}
