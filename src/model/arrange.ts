import { getDefinition } from "./registry";
import { H, type BlueprintEdge, type BlueprintNode } from "./types";

/** Space kept between two stacked nodes, between columns, and between blocks. */
const GAP_Y = 34;
const GAP_X = 48;
const GAP_BLOCK = 96;
/** Sizes used before a node has been measured on screen. */
const FALLBACK_WIDTH = 200;
const FALLBACK_HEIGHT = 120;

interface Placed {
  node: BlueprintNode;
  w: number;
  h: number;
}

interface Block {
  positions: Map<string, { x: number; y: number }>;
  width: number;
  height: number;
}

interface Cluster {
  kind: "main" | "func" | "loose";
  /** Exec nodes in the order the program reaches them. */
  exec: string[];
  /** Exec nodes plus the data nodes that feed them. */
  members: Set<string>;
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

const handleOf = (edge: BlueprintEdge) => edge.sourceHandle ?? "";
const isExec = (edge: BlueprintEdge) => handleOf(edge).startsWith("exec");

/**
 * Tidy the canvas from the graph itself rather than from the old positions.
 *
 * - The main flow is one column, top to bottom, in execution order. A loop's
 *   body follows its header, an If's branches follow the If, and the Join after
 *   them follows once — so sequencing stays legible.
 * - Data nodes go in columns to the left of the node that consumes them, so a
 *   value wire always runs left-to-right and never doubles back.
 * - A function and its body form their own block to the right of the main flow.
 *   Each function block is stacked separately, and its own data columns stay
 *   with it instead of being mixed into the main script.
 * - Nodes that are not in any flow (and React Flow Group boxes) are collected
 *   below the blocks, in their previous top-to-bottom order.
 *
 * Only the top-level nodes move: a node inside a React Flow Group is positioned
 * relative to that group, which is what React Flow renders.
 */
export function arrangeNodes(nodes: BlueprintNode[], edges: BlueprintEdge[] = []): BlueprintNode[] {
  const top = nodes.filter((node) => !node.parentId);
  if (top.length < 2) return nodes;

  const byId = new Map(top.map((node) => [node.id, node]));
  const defOf = (id: string) => {
    const node = byId.get(id);
    return node ? getDefinition(String(node.data.definitionId)) : undefined;
  };
  const execIncoming = new Map<string, number>();
  const execOut = new Map<string, Map<string, string>>();
  const dataIn = new Map<string, string[]>();
  const dataOut = new Map<string, string[]>();

  for (const edge of edges) {
    if (!byId.has(edge.source) || !byId.has(edge.target)) continue;
    if (isExec(edge)) {
      execIncoming.set(edge.target, (execIncoming.get(edge.target) ?? 0) + 1);
      const outgoing = execOut.get(edge.source) ?? new Map<string, string>();
      outgoing.set(handleOf(edge), edge.target);
      execOut.set(edge.source, outgoing);
      continue;
    }
    if ((edge.targetHandle ?? "").startsWith("in-")) {
      dataIn.set(edge.target, [...(dataIn.get(edge.target) ?? []), edge.source]);
      dataOut.set(edge.source, [...(dataOut.get(edge.source) ?? []), edge.target]);
    }
  }

  const execTarget = (id: string, handle: string) => execOut.get(id)?.get(handle);
  const incoming = (id: string) => execIncoming.get(id) ?? 0;

  /**
   * Walk a flow from one node. Branch and body walks stop where they rejoin the
   * parent (a node with more than one incoming exec wire); the caller then walks
   * that join once, after both branches/body have been listed.
   */
  const collectOrder = (root: string): string[] => {
    const order: string[] = [];
    const seen = new Set<string>();

    const walk = (start: string | undefined, stopAtMerge: boolean): string | undefined => {
      let current = start;
      let stopped: string | undefined;
      while (current) {
        if (!byId.has(current) || seen.has(current)) break;
        const def = defOf(current);
        if (!def) break;
        if (stopAtMerge && current !== start && incoming(current) > 1) {
          // A nested loop's header has two incoming wires (entry and its own
          // loop-back), but it still belongs inside this body. The outer
          // loop's header is already seen and stops the walk above.
          const loopHeader =
            def.kind === "while" || def.kind === "foreach" || def.kind === "with";
          if (!loopHeader) {
            stopped = current;
            break;
          }
        }
        // A function reached from the main flow is still a definition, not an
        // inline statement: leave it for the function-block pass below. The
        // function's own root is the one case that belongs in this order.
        if (def.kind === "func" && current !== root) return stopped;
        seen.add(current);
        order.push(current);

        if (def.kind === "func") {
          // A function is its own block; its body never runs inline in the
          // caller's flow.
          walk(execTarget(current, H.execOutBody) ?? execTarget(current, H.execOut), false);
          return stopped;
        }

        if (def.kind === "if") {
          const thenStop = walk(execTarget(current, H.execOutThen), true);
          const elseStop = walk(execTarget(current, H.execOutElse), true);
          const join = execTarget(current, H.execOut) ?? thenStop ?? elseStop;
          if (join) return walk(join, stopAtMerge);
          return stopped;
        }

        if (def.kind === "while" || def.kind === "foreach" || def.kind === "with") {
          // The body's loop-back edge points at this header, so the body walk
          // stops there; after is the header's plain execOut.
          walk(execTarget(current, H.execOutBody), true);
          current = execTarget(current, H.execOut);
          continue;
        }

        if (def.kind === "try") {
          walk(execTarget(current, H.execOutBody), true);
          walk(execTarget(current, H.execOutCatch), true);
          walk(execTarget(current, H.execOutFinally), true);
          const join =
            execTarget(current, H.execOut) ??
            execTarget(current, H.execOutBody) ??
            execTarget(current, H.execOutCatch) ??
            execTarget(current, H.execOutFinally);
          if (join) return walk(join, stopAtMerge);
          return stopped;
        }

        current = execTarget(current, H.execOut);
      }
      return stopped;
    };

    walk(root, false);
    return order;
  };

  const assigned = new Set<string>();
  const clusters: Cluster[] = [];

  // The main flow starts at Start. If a graph has no Start yet, the first
  // statement with no incoming exec wire is the best root available.
  const start = top.find((node) => defOf(node.id)?.kind === "start");
  const fallbackRoot = top.find(
    (node) =>
      defOf(node.id)?.isStatement &&
      defOf(node.id)?.kind !== "func" &&
      incoming(node.id) === 0,
  );
  const mainRoot = start?.id ?? fallbackRoot?.id;
  if (mainRoot) {
    const order = collectOrder(mainRoot);
    order.forEach((id) => assigned.add(id));
    clusters.push({ kind: "main", exec: order, members: new Set(order) });
  }

  // Every function is a separate block, including functions the main flow does
  // not reach. A function used anywhere still has a definition to read.
  for (const node of top) {
    if (assigned.has(node.id) || defOf(node.id)?.kind !== "func") continue;
    const order = collectOrder(node.id).filter((id) => !assigned.has(id));
    order.forEach((id) => assigned.add(id));
    clusters.push({ kind: "func", exec: order, members: new Set(order) });
  }

  // Pull the data ancestors of each cluster into it. Shared values stay in the
  // first cluster that reached them; the other wire simply crosses blocks.
  for (const cluster of clusters) {
    const queue = [...cluster.members];
    while (queue.length) {
      const target = queue.shift() as string;
      for (const source of dataIn.get(target) ?? []) {
        if (cluster.members.has(source) || assigned.has(source)) continue;
        const def = defOf(source);
        // An exec statement already belongs to the flow; moving it here would
        // break the sequence. Data-only nodes are safe to pull in.
        if (!def || def.isStatement) continue;
        cluster.members.add(source);
        assigned.add(source);
        queue.push(source);
      }
    }
  }

  const loose = top.filter((node) => !assigned.has(node.id));
  if (loose.length) clusters.push({ kind: "loose", exec: [], members: new Set() });

  const layoutCluster = (cluster: Cluster): Block => {
    const execSet = new Set(cluster.exec);
    const rank = new Map<string, number>();
    for (const id of cluster.exec) rank.set(id, 0);

    // Relax data edges until every source sits in a column left of its target.
    // Exec nodes are fixed at the flow column; only expression/value nodes move.
    for (let pass = 0; pass < cluster.members.size + 1; pass += 1) {
      let changed = false;
      for (const [source, targets] of dataOut) {
        if (!cluster.members.has(source) || execSet.has(source)) continue;
        for (const target of targets) {
          const targetRank = rank.get(target);
          if (targetRank === undefined) continue;
          const next = targetRank - 1;
          if (rank.get(source) === undefined || next < (rank.get(source) as number)) {
            rank.set(source, next);
            changed = true;
          }
        }
      }
      if (!changed) break;
    }

    for (const id of cluster.members) if (!rank.has(id)) rank.set(id, 0);
    const minRank = Math.min(...[...rank.values()]);
    for (const [id, value] of rank) rank.set(id, value - minRank);
    const execRank = Math.max(...cluster.exec.map((id) => rank.get(id) ?? 0), 0);

    const columns = new Map<number, Placed[]>();
    for (const id of cluster.members) {
      const node = byId.get(id);
      if (!node) continue;
      const r = rank.get(id) ?? 0;
      const list = columns.get(r) ?? [];
      list.push({ node, ...sizeOf(node) });
      columns.set(r, list);
    }

    const widthAt = new Map<number, number>();
    for (const [r, items] of columns) {
      widthAt.set(r, Math.max(...items.map((item) => item.w)));
    }

    const xAt = new Map<number, number>();
    let cursorX = 0;
    for (let r = 0; r <= execRank; r += 1) {
      xAt.set(r, cursorX);
      cursorX += (widthAt.get(r) ?? 0) + GAP_X;
    }

    const positions = new Map<string, { x: number; y: number }>();
    const execX = xAt.get(execRank) ?? 0;
    let execY = 0;
    for (const id of cluster.exec) {
      const node = byId.get(id);
      if (!node) continue;
      positions.set(id, { x: execX, y: execY });
      execY += sizeOf(node).h + GAP_Y;
    }

    // Place value columns closest-to-the-flow first. A value starts near the
    // node that consumes it, then the column's cursor prevents overlap when
    // several values feed the same node.
    for (let r = execRank - 1; r >= 0; r -= 1) {
      const items = columns.get(r) ?? [];
      const withY = items.map((item) => {
        const consumers = (dataOut.get(item.node.id) ?? [])
          .map((id) => positions.get(id)?.y)
          .filter((value): value is number => value !== undefined);
        return { item, desired: consumers.length ? Math.min(...consumers) : 0 };
      });
      withY.sort((a, b) => a.desired - b.desired || a.item.node.position.y - b.item.node.position.y);
      let cursorY = 0;
      for (const { item, desired } of withY) {
        const y = Math.max(desired, cursorY);
        positions.set(item.node.id, { x: xAt.get(r) ?? 0, y });
        cursorY = y + item.h + GAP_Y;
      }
    }

    let width = 0;
    let height = 0;
    for (const [id, at] of positions) {
      const node = byId.get(id);
      if (!node) continue;
      const size = sizeOf(node);
      width = Math.max(width, at.x + size.w);
      height = Math.max(height, at.y + size.h);
    }
    return { positions, width, height };
  };

  const originX = Math.min(...top.map((node) => node.position.x));
  const originY = Math.min(...top.map((node) => node.position.y));
  const placed = new Map<string, { x: number; y: number }>();
  const place = (block: Block, x: number, y: number) => {
    for (const [id, at] of block.positions) {
      placed.set(id, { x: at.x + x, y: at.y + y });
    }
  };

  const main = clusters.find((cluster) => cluster.kind === "main");
  const mainBlock = main ? layoutCluster(main) : null;
  if (mainBlock) place(mainBlock, originX, originY);

  const functions = clusters.filter((cluster) => cluster.kind === "func");
  const functionX = originX + (mainBlock?.width ?? 0) + (mainBlock ? GAP_BLOCK : 0);
  let functionY = originY;
  let bottom = originY + (mainBlock?.height ?? 0);

  for (const cluster of functions) {
    const block = layoutCluster(cluster);
    place(block, functionX, functionY);
    functionY += block.height + GAP_BLOCK;
    bottom = Math.max(bottom, functionY - GAP_BLOCK);
  }

  // Unreachable nodes and Group boxes keep their relative order in a final
  // row below the flow and function blocks.
  if (loose.length) {
    const ordered = [...loose].sort(
      (a, b) => a.position.y - b.position.y || a.position.x - b.position.x,
    );
    let looseY = bottom + (bottom ? GAP_BLOCK : 0);
    for (const node of ordered) {
      const size = sizeOf(node);
      placed.set(node.id, { x: originX, y: looseY });
      looseY += size.h + GAP_Y;
    }
    bottom = looseY - GAP_Y;
  }

  // Keep an existing Group's children exactly where they are: React Flow
  // positions them relative to the group box.
  return nodes.map((node) => {
    const at = placed.get(node.id);
    if (!at) return node;
    if (at.x === node.position.x && at.y === node.position.y) return node;
    return { ...node, position: at };
  });
}
