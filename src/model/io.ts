import { getDefinition } from "./registry";
import {
  LANGUAGE_LABELS,
  type BlueprintEdge,
  type BlueprintNode,
  type GraphDocument,
  type GraphNodeData,
  type LanguageId,
} from "./types";

export const GRAPH_FORMAT = "dimensional-coder-graph";
export const GRAPH_VERSION = 1;

/** Files written before the app was renamed still open here. */
const LEGACY_FORMATS = new Set(["visual-code-studio-graph"]);

export interface GraphFile extends GraphDocument {
  format: string;
  version: number;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const isLanguage = (value: unknown): value is LanguageId =>
  typeof value === "string" && Object.prototype.hasOwnProperty.call(LANGUAGE_LABELS, value);

/** Strip transient interaction state so saved graphs stay stable. */
export function serializeGraph(
  nodes: BlueprintNode[],
  edges: BlueprintEdge[],
  language: LanguageId,
): GraphFile {
  return {
    format: GRAPH_FORMAT,
    version: GRAPH_VERSION,
    language,
    nodes: nodes.map((node) => ({
      ...node,
      selected: false,
      dragging: false,
      measured: undefined,
    })),
    edges: edges.map((edge) => ({ ...edge, selected: false })),
  };
}

function parseNode(raw: unknown): BlueprintNode | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.id !== "string") return null;
  if (!isRecord(raw.data)) return null;
  if (!isRecord(raw.position)) return null;

  const definitionId = raw.data.definitionId;
  if (typeof definitionId !== "string") return null;
  const definition = getDefinition(definitionId);
  if (!definition) return null;

  const data: GraphNodeData = {
    ...(raw.data as GraphNodeData),
    definitionId,
    label:
      typeof raw.data.label === "string" ? raw.data.label : definition.label,
  };

  const node: BlueprintNode = {
    id: raw.id,
    type: typeof raw.type === "string" ? raw.type : "blueprint",
    position: {
      x: typeof raw.position.x === "number" ? raw.position.x : 0,
      y: typeof raw.position.y === "number" ? raw.position.y : 0,
    },
    data,
  };
  if (typeof raw.parentId === "string") node.parentId = raw.parentId;
  if (isRecord(raw.style)) node.style = raw.style as BlueprintNode["style"];
  return node;
}

function parseEdge(
  raw: unknown,
  nodeIds: Set<string>,
): BlueprintEdge | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.source !== "string" || typeof raw.target !== "string") return null;
  if (!nodeIds.has(raw.source) || !nodeIds.has(raw.target)) return null;
  const sourceHandle = typeof raw.sourceHandle === "string" ? raw.sourceHandle : undefined;
  const targetHandle = typeof raw.targetHandle === "string" ? raw.targetHandle : undefined;
  if (!sourceHandle || !targetHandle) return null;
  return {
    id:
      typeof raw.id === "string"
        ? raw.id
        : `${raw.source}:${sourceHandle}->${raw.target}:${targetHandle}`,
    source: raw.source,
    sourceHandle,
    target: raw.target,
    targetHandle,
  };
}

/**
 * Read a saved graph, dropping anything the current build cannot load instead
 * of restoring a half-broken canvas.
 */
export function parseGraphFile(text: string): GraphDocument {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("That file is not valid JSON.");
  }
  if (
    !isRecord(parsed) ||
    (parsed.format !== GRAPH_FORMAT && !LEGACY_FORMATS.has(String(parsed.format)))
  ) {
    throw new Error("That file was not saved by DimensionalCoder.");
  }
  const nodeList = Array.isArray(parsed.nodes) ? parsed.nodes : [];
  const nodes = nodeList
    .map(parseNode)
    .filter((n): n is BlueprintNode => n !== null);
  const ids = new Set(nodes.map((n) => n.id));
  const edgeList = Array.isArray(parsed.edges) ? parsed.edges : [];
  const edges = edgeList
    .map((e) => parseEdge(e, ids))
    .filter((e): e is BlueprintEdge => e !== null);
  return {
    nodes,
    edges,
    language: isLanguage(parsed.language) ? parsed.language : "python",
  };
}

export function downloadText(filename: string, text: string) {
  const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}
