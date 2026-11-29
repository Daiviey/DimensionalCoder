import type { BlueprintEdge, BlueprintNode } from "./types";

/**
 * Everything validation and code generation actually read: node fields and the
 * wires between them. Position, selection and measured size are left out on
 * purpose, so moving a node around the canvas is not a change to the program.
 */
function buildKey(nodes: BlueprintNode[], edges: BlueprintEdge[]): string {
  const nodesPart = nodes.map((node) => {
    const fields = Object.entries(node.data)
      .map(([name, value]) => `${name}=${value === undefined ? "" : String(value)}`)
      .join("\u0002");
    return `${node.id}\u0001${node.type ?? ""}\u0001${node.parentId ?? ""}\u0001${fields}`;
  });
  const edgesPart = edges.map(
    (edge) =>
      `${edge.id}\u0001${edge.source}\u0001${edge.sourceHandle ?? ""}\u0001${edge.target}\u0001${edge.targetHandle ?? ""}`,
  );
  return `${nodesPart.join("\u0003")}\u0004${edgesPart.join("\u0003")}`;
}

let cached: { nodes: BlueprintNode[]; edges: BlueprintEdge[]; key: string } | null = null;

/**
 * Content key of a graph, for memoising anything derived from it.
 *
 * React Flow hands out a new `nodes` array on every drag frame, so memoising on
 * that array re-runs full validation and code generation while a node is merely
 * being moved. The key only changes when the program does. The last pass is
 * cached by array identity, so several components asking in the same frame
 * share it.
 */
export function graphContentKey(nodes: BlueprintNode[], edges: BlueprintEdge[]): string {
  if (cached && cached.nodes === nodes && cached.edges === edges) return cached.key;
  const key = buildKey(nodes, edges);
  cached = { nodes, edges, key };
  return key;
}
