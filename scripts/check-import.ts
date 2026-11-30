/**
 * How close is an import to its own source?
 *
 * For every target's tour: generate the program, import that text back into a
 * graph, generate again, and compare the two texts. This is the only honest
 * measure of import fidelity — the model keeps what it can pin and passes the
 * rest through as source, so a byte-identical result means the round trip lost
 * nothing, and a low number says exactly how much structure the graph dropped.
 *
 * A report, not a gate: it prints the numbers instead of failing the build,
 * because the remaining gaps are known and being closed target by target.
 *
 * `--only <target>` measures one target; `--detail <target>` (or `--detail` for
 * all) prints the lines that did not survive, which is what tells a parser bug
 * ("the whole file collapsed into one function") from a modelling limit ("this
 * construct has no pin").
 */
import { generateCode } from "../src/codegen";
import { graphFromSource } from "../src/import/toGraph";
import { getDefinition } from "../src/model/registry";
import { LANGUAGE_TOURS } from "../src/model/tours";
import type { BlueprintEdge, BlueprintNode, GraphNodeData, LanguageId } from "../src/model/types";

function toGraphInput(tour: (typeof LANGUAGE_TOURS)[number]) {
  const ids = new Map<string, string>();
  const nodes: BlueprintNode[] = tour.nodes.map((entry) => {
    const id = `t:${entry.id}`;
    ids.set(entry.id, id);
    const definition = getDefinition(entry.definitionId);
    return {
      id,
      type: "blueprint",
      position: { x: entry.at[0], y: entry.at[1] },
      data: {
        definitionId: entry.definitionId,
        label: definition?.label ?? entry.definitionId,
        ...(definition?.defaults ?? {}),
        ...entry.data,
      } as GraphNodeData,
    };
  });
  const edges: BlueprintEdge[] = tour.wires.map((wire, index) => ({
    id: `e${index}`,
    source: ids.get(wire.from) as string,
    sourceHandle: wire.fromHandle,
    target: ids.get(wire.to) as string,
    targetHandle: wire.toHandle,
  }));
  return { nodes, edges };
}

const normalize = (text: string) =>
  text
    .split("\n")
    .map((line) => line.trimEnd())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

const lines = (text: string) => normalize(text).split("\n");

/** Share of the original lines that survive, in order, in the regenerated text. */
function lineOverlap(a: string[], b: string[]): number {
  if (!a.length) return 1;
  let matched = 0;
  let cursor = 0;
  for (const line of a) {
    const found = b.indexOf(line, cursor);
    if (found >= 0) {
      matched += 1;
      cursor = found + 1;
    }
  }
  return matched / a.length;
}

/** The original lines that do not appear, in order, in the regenerated text. */
function lostLines(a: string[], b: string[]): string[] {
  const lost: string[] = [];
  let cursor = 0;
  for (const line of a) {
    const found = b.indexOf(line, cursor);
    if (found >= 0) cursor = found + 1;
    else lost.push(line);
  }
  return lost;
}

/** First lines where the two texts disagree, by position. */
function firstDiffs(a: string[], b: string[], limit = 8): string[] {
  const out: string[] = [];
  for (let index = 0; index < Math.max(a.length, b.length) && out.length < limit; index += 1) {
    if (a[index] === b[index]) continue;
    const whitespaceOnly = (a[index] ?? "").trim() === (b[index] ?? "").trim();
    out.push(
      `  line ${index + 1}${whitespaceOnly ? " (indentation only)" : ""}\n    was: ${a[index] ?? "(end of file)"}\n    now: ${b[index] ?? "(end of file)"}`,
    );
  }
  return out;
}

/** `--detail lua`, `--detail` for every target, `--only perl`. */
function flagValue(name: string): string | null {
  const index = process.argv.indexOf(name);
  if (index < 0) return null;
  const value = process.argv[index + 1];
  return value && !value.startsWith("--") ? value : "*";
}

const only = flagValue("--only");
const detail = flagValue("--detail");
const selected = (id: string) => !only || only === "*" || only === id;

interface Row {
  id: string;
  exact: boolean;
  overlap: number;
  /** Lines present somewhere in the regenerated file, whatever their order. */
  present: number;
  before: number;
  after: number;
  lost: string[];
  diffs: string[];
}

/** Share of the original lines that are present at all, order aside. */
function presentShare(a: string[], b: string[]): number {
  if (!a.length) return 1;
  const remaining = new Map<string, number>();
  for (const line of b) remaining.set(line, (remaining.get(line) ?? 0) + 1);
  let found = 0;
  for (const line of a) {
    const count = remaining.get(line) ?? 0;
    if (count > 0) {
      found += 1;
      remaining.set(line, count - 1);
    }
  }
  return found / a.length;
}

const rows: Row[] = [];

for (const tour of LANGUAGE_TOURS) {
  const language = tour.id.replace("tour-", "") as LanguageId;
  if (!selected(language)) continue;
  const { nodes, edges } = toGraphInput(tour);
  const first = generateCode(language, nodes, edges).code;
  const imported = await graphFromSource(first, language);
  const second = generateCode(language, imported.nodes, imported.edges).code;
  const before = lines(first);
  const after = lines(second);
  rows.push({
    id: language,
    exact: normalize(first) === normalize(second),
    overlap: lineOverlap(before, after),
    present: presentShare(before, after),
    before: before.length,
    after: after.length,
    lost: lostLines(before, after),
    diffs: firstDiffs(before, after),
  });
}

rows.sort((a, b) => a.overlap - b.overlap);
for (const row of rows) {
  console.log(
    `${row.id.padEnd(11)} ${row.exact ? "exact " : "differs"}  lines ${String(row.before).padStart(
      4,
    )} -> ${String(row.after).padStart(4)}  kept ${(row.overlap * 100).toFixed(1).padStart(4)}%  present ${(
      row.present * 100
    ).toFixed(1)}%`,
  );
}

const exact = rows.filter((row) => row.exact).length;
const average = rows.reduce((sum, row) => sum + row.overlap, 0) / rows.length;
const presentAverage = rows.reduce((sum, row) => sum + row.present, 0) / rows.length;
console.log(
  `\nRound trip: ${exact}/${rows.length} targets byte-identical, ${(average * 100).toFixed(
    1,
  )}% of lines kept in order, ${(presentAverage * 100).toFixed(1)}% present anywhere (order aside).`,
);

if (detail) {
  for (const row of rows.filter((entry) => !entry.exact && (detail === "*" || detail === entry.id))) {
    console.log(`\n${row.id}: ${row.lost.length} line(s) of ${row.before} did not survive`);
    for (const line of row.diffs) console.log(line);
    if (row.lost.length && !row.diffs.length) {
      // Same length, same order, but a line changed in place.
      for (const line of row.lost.slice(0, 8)) console.log(`  lost: ${line}`);
    }
  }
}

console.log("\nA report, not a gate: the remaining gaps are known and listed in docs/importing.md.");
