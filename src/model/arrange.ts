import type { BlueprintNode } from "./types";

/** Space kept between two stacked nodes, and between two columns. */
const GAP_Y = 34;
const GAP_X = 48;
/** Nodes whose left edges sit within this distance belong to the same column. */
const COLUMN_WIDTH = 80;
/** Sizes used before a node has been measured on screen. */
const FALLBACK_WIDTH = 200;
const FALLBACK_HEIGHT = 120;

interface Placed {
  node: BlueprintNode;
  x: number;
  y: number;
  w: number;
  h: number;
}

const numberOr = (value: unknown, fallback: number) =>
  typeof value === "number" && Number.isFinite(value) ? value : fallback;

const sizeOf = (node: BlueprintNode) => ({
  w: numberOr(
    node.measured?.width,
    numberOr(node.width, numberOr(node.style?.width, FALLBACK_WIDTH)),
  ),
  h: numberOr(
    node.measured?.height,
    numberOr(node.height, numberOr(node.style?.height, FALLBACK_HEIGHT)),
  ),
});

/**
 * Tidy the canvas so nothing overlaps.
 *
 * The columns the graph already has are kept: nodes whose left edges line up
 * stay in one column, each column is stacked top to bottom with padding between
 * the nodes, and the columns are pushed apart by the widest node in the one
 * before, so a wide node cannot reach into the next column. Group nodes move as
 * one box, so the nodes inside keep their places.
 *
 * Only the top-level nodes move: a node inside a group is positioned relative to
 * that group, which is what React Flow renders.
 */
export function arrangeNodes(nodes: BlueprintNode[]): BlueprintNode[] {
  const top = nodes.filter((node) => !node.parentId);
  if (top.length < 2) return nodes;

  const placed: Placed[] = top.map((node) => ({
    node,
    x: node.position.x,
    y: node.position.y,
    ...sizeOf(node),
  }));

  // Columns, left to right; each one keeps the nodes the user lined up.
  const byX = [...placed].sort((a, b) => a.x - b.x || a.y - b.y);
  const columns: Placed[][] = [];
  let columnX = Number.NaN;
  for (const item of byX) {
    if (!columns.length || item.x - columnX > COLUMN_WIDTH) {
      columns.push([]);
      columnX = item.x;
    }
    columns[columns.length - 1].push(item);
  }

  const originX = Math.min(...placed.map((item) => item.x));
  const originY = Math.min(...placed.map((item) => item.y));
  const target = new Map<string, { x: number; y: number }>();

  let cursorX = originX;
  for (const column of columns) {
    column.sort((a, b) => a.y - b.y || a.x - b.x);
    let cursorY = originY;
    for (const item of column) {
      target.set(item.node.id, { x: cursorX, y: cursorY });
      cursorY += item.h + GAP_Y;
    }
    cursorX += Math.max(...column.map((item) => item.w)) + GAP_X;
  }

  return nodes.map((node) => {
    const at = target.get(node.id);
    if (!at) return node;
    if (at.x === node.position.x && at.y === node.position.y) return node;
    return { ...node, position: at };
  });
}
