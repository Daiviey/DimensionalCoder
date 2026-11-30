/**
 * The concept-coverage check.
 *
 * Answers one question in a way a claim cannot: does every node serve a named
 * software-engineering concept, and does every concept either name its nodes or
 * state why it has none? Run with `--write` to regenerate docs/concepts.md.
 *
 *   - every node id a concept names must exist
 *   - every catalogue node must belong to at least one concept
 *   - a concept with no nodes must carry a gap, and a gap must have no nodes
 *   - the summary lists each realm's covered and unmodelled concepts
 *
 * It fails the build when a node is added without a concept, when a concept
 * loses its last node, or when a gap is quietly deleted without a node taking
 * its place.
 */
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { BUILTIN_SPECS } from "../src/model/builtins";
import { CONCEPTS } from "../src/model/concepts";
import { NODE_DEFINITIONS } from "../src/model/registry";

const here = dirname(fileURLToPath(import.meta.url));
const write = process.argv.includes("--write");

const structural = new Set(NODE_DEFINITIONS.map((definition) => definition.id));
const builtins = new Set(BUILTIN_SPECS.map((spec) => `fn.${spec.id}`));
const known = new Set([...structural, ...builtins]);

const problems: string[] = [];
const claimed = new Map<string, string[]>();

for (const concept of CONCEPTS) {
  const hasGap = !!concept.gap?.trim();
  if (concept.nodes.length === 0 && !hasGap) {
    problems.push(`${concept.id}: no nodes and no gap reason`);
  }
  if (concept.nodes.length > 0 && hasGap) {
    problems.push(`${concept.id}: has nodes and a gap reason`);
  }
  for (const id of concept.nodes) {
    if (!known.has(id)) problems.push(`${concept.id}: unknown node id "${id}"`);
    claimed.set(id, [...(claimed.get(id) ?? []), concept.id]);
  }
}

const unclaimed = [...known].filter((id) => !claimed.has(id));
for (const id of unclaimed) problems.push(`node "${id}" belongs to no concept`);

const realms = new Map<string, { covered: number; gaps: number }>();
for (const concept of CONCEPTS) {
  const row = realms.get(concept.realm) ?? { covered: 0, gaps: 0 };
  if (concept.nodes.length) row.covered += 1;
  else row.gaps += 1;
  realms.set(concept.realm, row);
}

const covered = CONCEPTS.filter((concept) => concept.nodes.length > 0).length;
const gaps = CONCEPTS.length - covered;

console.log("Concept coverage across the node catalogue\n");
console.log(`realms: ${realms.size}   concepts: ${CONCEPTS.length}   modelled: ${covered}   unmodelled: ${gaps}`);
console.log(`nodes: ${known.size}   nodes with a concept: ${known.size - unclaimed.length}\n`);
console.log("realm                               modelled  unmodelled");
for (const [realm, row] of realms) {
  console.log(`${realm.padEnd(34)} ${String(row.covered).padStart(8)}  ${String(row.gaps).padStart(10)}`);
}

if (problems.length) {
  console.error("\nConcept index problems:");
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}

if (gaps) {
  console.log("\nRecorded as not modelled (the honest list, not a silent hole):");
  for (const concept of CONCEPTS) {
    if (!concept.nodes.length) console.log(`  ${concept.realm} · ${concept.label} — ${concept.gap}`);
  }
}

if (write) {
  const lines: string[] = [];
  lines.push("# Concept coverage", "");
  lines.push(
    "Every node in the catalogue belongs to a software-engineering concept, and every concept either names the nodes that model it or records why it has no node. `npm run check:concepts` enforces both directions and fails the build when a node is added without a concept or a concept loses its last node. Regenerate this page with `npm run check:concepts -- --write`.",
    "",
  );
  lines.push(
    `**${CONCEPTS.length} concepts across ${realms.size} realms**: ${covered} modelled with nodes, ${gaps} recorded as not modelled. ${known.size} nodes in the catalogue.`,
    "",
  );
  lines.push(
    "A node is offered only in the targets that can express it, and a recorded gap means source that needs the concept stays as a Raw Code node rather than being desugared. `npm run check:coverage` prints the per-target matrix; `npm run check:import` reports what the importer does with such source.",
    "",
  );
  for (const [realm] of realms) {
    lines.push(`## ${realm}`, "");
    lines.push("| Concept | Nodes | Status |");
    lines.push("|---|---|---|");
    for (const concept of CONCEPTS.filter((candidate) => candidate.realm === realm)) {
      const nodes = concept.nodes.length
        ? concept.nodes.map((id) => `\`${id}\``).join(", ")
        : "—";
      const status = concept.nodes.length ? "Modelled" : concept.gap ?? "";
      lines.push(`| ${concept.label} | ${nodes} | ${status} |`);
    }
    lines.push("");
  }
  const path = join(here, "..", "docs", "concepts.md");
  writeFileSync(path, `${lines.join("\n").trimEnd()}\n`);
  console.log(`\nWrote ${path}`);
}

console.log("\nConcept coverage is consistent.");
