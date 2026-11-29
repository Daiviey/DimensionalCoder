import { generateCode } from "../src/codegen";
import { librariesFor } from "../src/model/libraries";
import { PRESETS } from "../src/model/presets";
import { getDefinition } from "../src/model/registry";
import { validateGraph } from "../src/model/validate";
import type { BlueprintEdge, BlueprintNode, LanguageId } from "../src/model/types";

/**
 * Guard for the Sample menu.
 *
 * Two things can go wrong with a preset and neither shows up in the type
 * checker: a node can point at a handle that does not exist (the graph loads and
 * silently does nothing), and a language tour can stop importing a library when
 * the catalog changes. This check regenerates every sample in the targets it
 * claims, requires a clean generation with no warnings, and for a tour requires
 * an Import node for every library the catalog offers that target.
 */

const STRUCTURED: LanguageId[] = [
  "python",
  "cpp",
  "csharp",
  "go",
  "rust",
  "java",
  "javascript",
  "typescript",
  "php",
  "ruby",
  "dart",
  "powershell",
  "swift",
  "lua",
  "perl",
  "sql",
];

let checked = 0;
const failures: string[] = [];

for (const preset of PRESETS) {
  const ids = new Map<string, string>();
  const nodes: BlueprintNode[] = preset.nodes.map((entry) => {
    const id = `${preset.id}:${entry.id}`;
    ids.set(entry.id, id);
    const definition = getDefinition(entry.definitionId);
    if (!definition) failures.push(`${preset.id}: unknown node type ${entry.definitionId}`);
    return {
      id,
      type: "blueprint",
      position: { x: entry.at[0], y: entry.at[1] },
      // The store lays defaults under the authored data; mirror that here so the
      // check generates exactly what the app generates.
      data: {
        definitionId: entry.definitionId,
        label: definition?.label ?? entry.definitionId,
        ...(definition?.defaults ?? {}),
        ...entry.data,
      },
    };
  });
  const edges: BlueprintEdge[] = preset.wires.map((wire, index) => {
    const source = ids.get(wire.from);
    const target = ids.get(wire.to);
    if (!source) failures.push(`${preset.id}: wire ${index} leaves unknown node "${wire.from}"`);
    if (!target) failures.push(`${preset.id}: wire ${index} enters unknown node "${wire.to}"`);
    return {
      id: `${preset.id}:e${index}`,
      source: source ?? wire.from,
      sourceHandle: wire.fromHandle,
      target: target ?? wire.to,
      targetHandle: wire.toHandle,
    };
  });

  // A language tour imports the whole catalog on purpose; a reference example
  // is deliberately standalone, so it has no import contract to satisfy.
  if (preset.language && preset.group !== "Examples") {
    const imported = new Set(
      preset.nodes
        .filter((entry) => entry.definitionId === "flow.import")
        .map((entry) => String(entry.data?.library ?? "")),
    );
    for (const library of librariesFor(preset.language)) {
      if (!imported.has(library.id)) {
        failures.push(`${preset.id}: no Import node for ${library.id}`);
      }
    }
  }

  const languages = preset.language ? [preset.language] : STRUCTURED;
  for (const language of languages) {
    checked += 1;
    const result = generateCode(language, nodes, edges);
    const where = `${preset.id} in ${language}`;
    if (!result.code.trim()) {
      failures.push(`${where}: generated no code`);
    } else if (result.warnings.length) {
      failures.push(`${where}: ${result.warnings.length} warning(s), first: ${result.warnings[0]}`);
    }
    // The Problems panel checks rules the generators do not, such as a
    // parameter list on a target that has no calling convention for one.
    // Install reminders are the point of a library tour, so they are allowed.
    const structural = validateGraph(nodes, edges, language).filter(
      (diagnostic) =>
        diagnostic.severity !== "info" &&
        !/is an external dependency\. Install it for/.test(diagnostic.message),
    );
    if (structural.length) {
      failures.push(`${where}: ${structural.length} problem(s), first: ${structural[0].message}`);
    }
  }
}

if (failures.length) {
  console.error(`Checked ${checked} preset/language pairs and found ${failures.length} problem(s):`);
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exit(1);
}

const tours = PRESETS.filter((preset) => preset.group === "Language tours").length;
const examples = PRESETS.filter((preset) => preset.group === "Examples").length;
console.log(
  `Checked ${checked} preset/language pairs: ${PRESETS.length - examples} samples, ${examples} reference examples (${tours} language tours) generate cleanly.`,
);
