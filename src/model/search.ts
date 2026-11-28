import { getDefinition } from "./registry";
import type { GraphNodeData } from "./types";

/**
 * The text a node can be found by: the name it shows, the values it holds and
 * the type it is. Everything is lowercased so a search ignores case.
 */
export function searchableText(data: GraphNodeData): string {
  const parts: string[] = [];
  const def = getDefinition(String(data.definitionId));
  if (def) parts.push(def.label, def.id, def.kind, def.domain);
  for (const [key, value] of Object.entries(data)) {
    if (key === "definitionId") continue;
    if (typeof value === "string" || typeof value === "number") parts.push(String(value));
  }
  return parts.join(" ").toLowerCase();
}

/**
 * Whether a node matches a search query. Every word in the query has to appear
 * somewhere in the node's name, its values or its type, so "print text" finds a
 * Print node labelled "text" but not one labelled "value".
 */
export function matchesSearch(data: GraphNodeData, query: string): boolean {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return false;
  const text = searchableText(data);
  return words.every((word) => text.includes(word));
}
