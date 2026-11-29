/**
 * The coverage matrix: every target against the language-neutral samples.
 *
 * `check:presets` proves that each preset generates cleanly in its own target.
 * This check answers the other question — how much of the shared vocabulary a
 * target can actually express — and keeps the answer from shrinking.
 *
 * The score is deliberately narrow and repeatable:
 *
 *   blocks    building-block samples that generate with no warning and no
 *             Problems-panel diagnostic
 *   builtins  standard-library operations with an emitter for the target
 *   nodes     palette entries the target offers
 *   libs      catalog entries that have an import line for the target
 *   tour      nodes in the target's language tour
 *   examples  reference examples written for the target
 *
 * The numbers are recorded in `coverage-floors.json`. A target that drops below
 * its floor fails the build, so a generator change cannot quietly take a
 * capability away. Floors may only move up: run `npm run check:coverage --
 * --update` after a deliberate improvement, and review the raised numbers as
 * part of the change.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { generateCode, LANGUAGE_ORDER } from "../src/codegen";
import { BUILTIN_SPECS } from "../src/model/builtins";
import { LANGUAGE_EXAMPLES } from "../src/model/examples";
import { librariesFor } from "../src/model/libraries";
import { PRESETS } from "../src/model/presets";
import { definitionsForLanguage, getDefinition } from "../src/model/registry";
import { LANGUAGE_TOURS } from "../src/model/tours";
import { validateGraph } from "../src/model/validate";
import type { BlueprintEdge, BlueprintNode, LanguageId } from "../src/model/types";

/** The building blocks: presets that belong to no single target. */
const SAMPLES = PRESETS.filter((preset) => !preset.language);

interface Row {
  blocks: number;
  builtins: number;
  nodes: number;
  libs: number;
  tour: number;
  examples: number;
}

interface Floors {
  note: string;
  samples: number;
  targets: Partial<Record<LanguageId, Row>>;
}

const here = dirname(fileURLToPath(import.meta.url));
const floorsPath = join(here, "coverage-floors.json");

/** Build the graph a preset describes, the way the store loads it. */
function graph(preset: (typeof PRESETS)[number]) {
  const ids = new Map<string, string>();
  const nodes: BlueprintNode[] = preset.nodes.map((entry) => {
    const id = `${preset.id}:${entry.id}`;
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
      },
    };
  });
  const edges: BlueprintEdge[] = preset.wires.map((wire, index) => ({
    id: `${preset.id}:e${index}`,
    source: ids.get(wire.from) ?? wire.from,
    sourceHandle: wire.fromHandle,
    target: ids.get(wire.to) ?? wire.to,
    targetHandle: wire.toHandle,
  }));
  return { nodes, edges };
}

/** One target's row of the matrix. */
function rowFor(language: LanguageId): Row {
  let blocks = 0;
  for (const sample of SAMPLES) {
    const { nodes, edges } = graph(sample);
    let clean = false;
    try {
      const result = generateCode(language, nodes, edges);
      clean = !!result.code.trim() && result.warnings.length === 0;
    } catch {
      clean = false;
    }
    if (!clean) continue;
    // The Problems panel checks rules the generators do not, such as a list on a
    // target with no list value. Install reminders are information, not a gap.
    const diagnostics = validateGraph(nodes, edges, language).filter(
      (diagnostic) => diagnostic.severity !== "info",
    );
    if (diagnostics.length === 0) blocks += 1;
  }

  return {
    blocks,
    builtins: BUILTIN_SPECS.filter((spec) => !!spec.emit[language]).length,
    nodes: definitionsForLanguage(language).length,
    libs: librariesFor(language).length,
    tour: LANGUAGE_TOURS.find((tour) => tour.language === language)?.nodes.length ?? 0,
    examples: LANGUAGE_EXAMPLES.filter((example) => example.language === language).length,
  };
}

const rows = Object.fromEntries(
  LANGUAGE_ORDER.map((language) => [language, rowFor(language)]),
) as Record<LanguageId, Row>;

/* -------------------------------- printing -------------------------------- */

const HEADERS = ["target", "libs", "builtins", "nodes", "blocks", "tour", "ex"];
const widths = [14, 5, 9, 6, 9, 6, 4];
const line = (cells: (string | number)[]) =>
  cells.map((cell, index) => String(cell).padEnd(widths[index])).join(" ").trimEnd();

console.log(
  `Coverage: ${SAMPLES.length} building blocks, ${LANGUAGE_ORDER.length} targets.`,
);
console.log(
  "blocks = clean samples, builtins = operations with an emitter, nodes = palette entries, libs = catalog entries.\n",
);
console.log(line(HEADERS));
for (const language of LANGUAGE_ORDER) {
  const row = rows[language];
  console.log(
    line([language, row.libs, row.builtins, row.nodes, `${row.blocks}/${SAMPLES.length}`, row.tour, row.examples]),
  );
}

/* --------------------------------- floors --------------------------------- */

let floors: Floors | null = null;
try {
  floors = JSON.parse(readFileSync(floorsPath, "utf8")) as Floors;
} catch {
  floors = null;
}

const update = process.argv.includes("--update");

if (update || !floors) {
  const next: Floors = {
    note:
      "Recorded coverage floors. A target below its floor fails check:coverage. Floors may only move up: run `npm run check:coverage -- --update` after a deliberate improvement.",
    samples: SAMPLES.length,
    targets: Object.fromEntries(LANGUAGE_ORDER.map((language) => [language, rows[language]])),
  };
  writeFileSync(floorsPath, `${JSON.stringify(next, null, 2)}\n`, "utf8");
  console.log(
    `\nRecorded ${floors ? "updated" : "new"} floors for ${LANGUAGE_ORDER.length} targets in scripts/coverage-floors.json.`,
  );
  process.exit(0);
}

const failures: string[] = [];
if (SAMPLES.length < floors.samples) {
  failures.push(
    `The sample set shrank from ${floors.samples} to ${SAMPLES.length}; restore the missing building blocks.`,
  );
}

const METRICS: (keyof Row)[] = ["blocks", "builtins", "nodes", "libs", "tour", "examples"];
for (const language of LANGUAGE_ORDER) {
  const floor = floors.targets[language];
  const actual = rows[language];
  if (!floor) {
    failures.push(`${language}: no recorded floor; run check:coverage with --update.`);
    continue;
  }
  for (const metric of METRICS) {
    if (actual[metric] < floor[metric]) {
      failures.push(
        `${language}: ${metric} fell from ${floor[metric]} to ${actual[metric]} (floor recorded in coverage-floors.json)`,
      );
    }
  }
}

if (failures.length) {
  console.error(`\nCoverage regressed in ${failures.length} place(s):`);
  for (const failure of failures) console.error(`  - ${failure}`);
  console.error(
    "\nFix the target, or record a deliberate lower floor with `npm run check:coverage -- --update` and explain why in the change.",
  );
  process.exit(1);
}

const improved = LANGUAGE_ORDER.filter((language) =>
  METRICS.some((metric) => rows[language][metric] > (floors as Floors).targets[language]![metric]),
);
if (improved.length) {
  console.log(
    `\n${improved.length} target(s) are above their floor (${improved.join(", ")}). Raise the floor with \`npm run check:coverage -- --update\`.`,
  );
}
console.log(`\nAll ${LANGUAGE_ORDER.length} targets meet their recorded coverage floors.`);
