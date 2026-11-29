/**
 * Generate docs/nodes.md from the node catalog.
 *
 * The palette, the generators and the reference all read the same tables, so the
 * only way the documentation can lie is if nobody regenerates it. Run
 * `npm run docs:nodes` after touching registry.ts or builtins.ts.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { BUILTIN_SPECS } from "../src/model/builtins";
import { NODE_DEFINITIONS } from "../src/model/registry";
import { LANGUAGE_LABELS, type LanguageId, type NodeDefinition, type PortDef } from "../src/model/types";
import { LANGUAGE_ORDER } from "../src/codegen/index";

/**
 * The target list and its labels come from the app itself. A local copy used to
 * live here, and it silently printed an empty target name for every generator
 * added after it was written — a node row is only as accurate as the languages
 * it is filtered by.
 */
const LANGUAGES: LanguageId[] = LANGUAGE_ORDER;

const cell = (text: string) => text.replace(/\|/g, "\\|").replace(/\s+/g, " ").trim();

const pins = (list: PortDef[]) =>
  list.length ? cell(list.map((port) => `${port.label} (${port.type})`).join(", ")) : "—";

/**
 * The Python shape a node writes, the line its tooltip ends with. Newlines
 * become line breaks and indentation becomes non-breaking spaces, so a table
 * cell can hold a block without losing its layout.
 */
const codeCell = (code?: string) =>
  code
    ? code
        .split("\n")
        .map((line) => {
          const indent = (line.match(/^\s*/) ?? [""])[0].length;
          return `${"&nbsp;".repeat(indent)}${line.trim().replace(/\|/g, "\\|")}`;
        })
        .join("<br>")
    : "—";

const languagesOf = (def: NodeDefinition) =>
  def.languages ? def.languages.map((id) => LANGUAGE_LABELS[id]).join(", ") : "all targets";

/** Nodes grouped by domain, domains in catalog order. */
function byDomain(defs: NodeDefinition[]): [string, NodeDefinition[]][] {
  const groups = new Map<string, NodeDefinition[]>();
  for (const def of defs) {
    const list = groups.get(def.domain) ?? [];
    list.push(def);
    groups.set(def.domain, list);
  }
  return [...groups.entries()];
}

const structural = NODE_DEFINITIONS.filter((def) => def.kind !== "builtin");
const library = NODE_DEFINITIONS.filter((def) => def.kind === "builtin");
const specOf = new Map(BUILTIN_SPECS.map((spec) => [`fn.${spec.id}`, spec]));

const lines: string[] = [];

lines.push("# Node reference");
lines.push("");
lines.push(
  "Generated from `src/model/registry.ts` and `src/model/builtins.ts` by `npm run docs:nodes`.",
);
lines.push("Do not edit by hand — change the catalog and regenerate.");
lines.push("");
lines.push(
  `The catalog holds **${NODE_DEFINITIONS.length} nodes**: ${structural.length} structural nodes in ${byDomain(structural).length} domains, and ${library.length} standard-library operations generated from the built-in table.`,
);
lines.push("");
lines.push("## How to read a node");
lines.push("");
lines.push(
  "- **Inputs** are the value pins, left side, in top-to-bottom order. **Outputs** are the right side.",
);
lines.push(
  "- **Statement** nodes carry execution: they are entered through the white flow pin and continue through their exec-out pins.",
);
lines.push(
  "- Nodes with a *Targets* limit are only offered for those languages; the palette hides them elsewhere and validation flags them if they are already on the canvas.",
);
lines.push("- Every definition id is stable: saved graphs store `data.definitionId`.");
lines.push(
  "- **Writes** is the code shape the node produces, in Python. The node's tooltip shows the same shape for whichever target is selected, with the target's own syntax.",
);
lines.push("");

for (const [domain, defs] of byDomain(structural)) {
  lines.push(`## ${domain}`);
  lines.push("");
  lines.push("| Node | id | Writes | Inputs | Outputs | Role | Targets |");
  lines.push("|---|---|---|---|---|---|---|");
  for (const def of defs) {
    lines.push(
      `| **${cell(def.label)}**<br>${cell(def.summary)} | \`${def.id}\` | ${codeCell(def.code)} | ${pins(def.inputs)} | ${pins(def.outputs)} | ${def.isStatement ? "Statement" : "Value"} | ${languagesOf(def)} |`,
    );
  }
  lines.push("");
}

for (const [domain, defs] of byDomain(library)) {
  lines.push(`## ${domain} (standard library)`);
  lines.push("");
  for (const def of defs) {
    const spec = specOf.get(def.id);
    lines.push(`### \`${def.id}\` — ${def.label}`);
    lines.push("");
    const params = spec ? spec.params.map((p) => `${p.label} (${p.type})`).join(", ") : "";
    const out = spec?.output ? `${spec.output.label} (${spec.output.type})` : "nothing";
    lines.push(`${def.group} · parameters: ${params || "none"} · returns: ${out}`);
    lines.push("");
    lines.push(def.description);
    lines.push("");
    for (const language of LANGUAGES) {
      const api = spec?.api[language];
      const hasEmitter = !!spec?.emit[language];
      if (!api && !hasEmitter) continue;
      lines.push(`- **${LANGUAGE_LABELS[language]}**: \`${cell(api ?? "emitter defined")}\``);
    }
    lines.push("");
  }
}

lines.push("---");
lines.push("");
lines.push(
  "Per-language limits and runtime helpers: [languages.md](languages.md). Import behaviour: [importing.md](importing.md).",
);
lines.push("");

mkdirSync("docs", { recursive: true });
writeFileSync("docs/nodes.md", `${lines.join("\n")}`, "utf8");
console.log(
  `docs/nodes.md: ${NODE_DEFINITIONS.length} nodes (${structural.length} structural, ${library.length} library)`,
);
