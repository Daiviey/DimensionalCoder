import { createRequire } from "node:module";
import { generateCode } from "../src/codegen";
import { PRESETS } from "../src/model/presets";
import { getDefinition } from "../src/model/registry";
import type { BlueprintEdge, BlueprintNode } from "../src/model/types";

/**
 * Guard for the RPG rules review.
 *
 * No RPG compiler exists off IBM i, so `electron/rpg-rules.cjs` is the only thing
 * standing between a generator change and a file nobody can compile. Two things
 * have to hold, and neither is caught by the type checker:
 *
 * - every program this project generates for the target passes the review, and
 * - every rule in the catalogue actually fires on a sample that breaks it, so no
 *   rule can quietly become a no-op.
 */

const require = createRequire(import.meta.url);
const { RULES, review } = require("../electron/rpg-rules.cjs") as {
  RULES: Record<string, string>;
  review: (source: string) => {
    ok: boolean;
    issues: { rule: string; line: number; detail: string; severity: "error" | "warning" }[];
  };
};

const failures: string[] = [];
const ruleHits = new Map<string, number>();

const graphOf = (preset: (typeof PRESETS)[number]) => {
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
    id: `e${index}`,
    source: ids.get(wire.from) ?? wire.from,
    sourceHandle: wire.fromHandle,
    target: ids.get(wire.to) ?? wire.to,
    targetHandle: wire.toHandle,
  }));
  return { nodes, edges };
};

/* ------------------------------------------------------------------ */
/* 1. Every generated RPG program passes the review                   */
/* ------------------------------------------------------------------ */

let programs = 0;
let skipped = 0;
for (const preset of PRESETS) {
  // Language-specific samples belong to their own target; the RPG ones and the
  // language-neutral samples are the programs this review is about.
  if (preset.language && preset.language !== "rpg") continue;
  const { nodes, edges } = graphOf(preset);
  const generated = generateCode("rpg", nodes, edges);
  // A sample that asks for a gated node (a list, an exception) is not a program
  // this target claims to write, so it is reported by the generator instead.
  if (generated.warnings.length || !generated.code.trim()) {
    skipped += 1;
    continue;
  }
  programs += 1;
  const result = review(generated.code);
  for (const issue of result.issues) {
    failures.push(
      `${preset.id}: ${issue.rule} line ${issue.line} — ${issue.detail} (${issue.message})`,
    );
  }
}

/* ------------------------------------------------------------------ */
/* 2. Every rule fires on a sample that breaks it                      */
/* ------------------------------------------------------------------ */

const file = (body: string) => `**free\n${body}\n`;

const CLEAN = file(`ctl-opt dftactgrp(*no);

dcl-s total int(20);
dcl-s tag varchar(256);
dcl-s flag ind;

total = (2 + 3);
dsply %char(total);
tag = 'rpg';
flag = *on;
if ((total > 4) and flag);
  dsply ('hello ' + tag);
else;
  dsply 'total is four or less';
endif;
for total = 1 by 1 to 3;
  dsply %char(total);
endfor;
*inlr = *on;

dcl-proc twice export;
  dcl-pi *n int(20);
    n int(20);
  end-pi;
  return (n * 2);
end-proc;`);

const clean = review(CLEAN);
if (!clean.ok || clean.issues.length) {
  for (const issue of clean.issues) {
    failures.push(`clean sample: ${issue.rule} line ${issue.line} — ${issue.detail}`);
  }
}

interface Fixture {
  name: string;
  source: string;
  expect: string[];
}

const FIXTURES: Fixture[] = [
  {
    name: "no **free",
    source: "dcl-s x int(20);\n*inlr = *on;\n",
    expect: ["RPG-001"],
  },
  {
    name: "tab character",
    source: file("dcl-s x\tint(20);\n*inlr = *on;"),
    expect: ["RPG-002"],
  },
  {
    name: "reserved word as a name",
    source: file("dcl-s dsply int(20);\n*inlr = *on;"),
    expect: ["RPG-003"],
  },
  {
    name: "duplicate declaration",
    source: file("dcl-s x int(20);\ndcl-s x int(20);\n*inlr = *on;"),
    expect: ["RPG-004"],
  },
  {
    name: "declaration below a statement",
    source: file("dcl-s x int(20);\nx = 1;\ndcl-s y int(20);\n*inlr = *on;"),
    expect: ["RPG-005"],
  },
  {
    name: "unclosed loop",
    source: file("dcl-s x int(20);\ndow ((x < 3));\n  x = (x + 1);\n*inlr = *on;"),
    expect: ["RPG-006"],
  },
  {
    name: "else without if",
    source: file("dcl-s x int(20);\nelse;\n*inlr = *on;"),
    expect: ["RPG-007"],
  },
  {
    name: "leave outside a loop",
    source: file("dcl-s x int(20);\nleave;\n*inlr = *on;"),
    expect: ["RPG-008"],
  },
  {
    name: "C-style break",
    source: file("dcl-s x int(20);\ndow ((x < 3));\n  break;\nenddo;\n*inlr = *on;"),
    expect: ["RPG-009"],
  },
  {
    name: "procedure without an interface",
    source: file("dcl-s x int(20);\n*inlr = *on;\ndcl-proc foo export;\n  return 1;\nend-proc;"),
    expect: ["RPG-010"],
  },
  {
    name: "return with a value in the calculations",
    source: file("dcl-s x int(20);\nreturn x;\n*inlr = *on;"),
    expect: ["RPG-011"],
  },
  {
    name: "prototype disagrees with the interface",
    source: file(`ctl-opt dftactgrp(*no);
*inlr = *on;
dcl-pr twice int(20);
  n int(10);
end-pr;
dcl-proc twice export;
  dcl-pi *n int(20);
    n int(20);
  end-pi;
  return n;
end-proc;`),
    expect: ["RPG-012"],
  },
  {
    name: "assignment to an undeclared name",
    source: file("dcl-s x int(20);\nmissing = 1;\n*inlr = *on;"),
    expect: ["RPG-013"],
  },
  {
    name: "for index is not numeric",
    source: file("dcl-s n varchar(4);\nfor n = 0 by 1 to 3;\n  dsply n;\nendfor;\n*inlr = *on;"),
    expect: ["RPG-014"],
  },
  {
    name: "for with a zero step",
    source: file("dcl-s i int(20);\nfor i = 0 by 0 to 3;\n  dsply %char(i);\nendfor;\n*inlr = *on;"),
    expect: ["RPG-014"],
  },
  {
    name: "negative BY with TO",
    source: file("dcl-s i int(20);\nfor i = 3 by -1 to 0;\n  dsply %char(i);\nendfor;\n*inlr = *on;"),
    expect: ["RPG-014"],
  },
  {
    name: "unterminated literal",
    source: file("dsply 'unterminated;\n*inlr = *on;"),
    expect: ["RPG-015"],
  },
  {
    name: "unknown built-in",
    source: file("dsply %nope(1);\n*inlr = *on;"),
    expect: ["RPG-016"],
  },
  {
    name: "comma in a colon built-in",
    source: file("dcl-s x varchar(10);\ndsply %subst(x, 1, 2);\n*inlr = *on;"),
    expect: ["RPG-017"],
  },
  {
    name: "empty dsply",
    source: file("dsply;\n*inlr = *on;"),
    expect: ["RPG-018"],
  },
  {
    name: "subprocedures without *inlr",
    source: file(`ctl-opt dftactgrp(*no);
dcl-proc foo export;
  dcl-pi *n int(20);
  end-pi;
  return 1;
end-proc;`),
    expect: ["RPG-019"],
  },
  {
    name: "subprocedures without dftactgrp",
    source: file(`dcl-s x int(20);
x = 1;
*inlr = *on;
dcl-proc foo export;
  dcl-pi *n;
  end-pi;
  dsply 'x';
end-proc;`),
    expect: ["RPG-020"],
  },
  {
    name: "number assigned to text",
    source: file("dcl-s tag varchar(10);\ntag = 5;\n*inlr = *on;"),
    expect: ["RPG-021"],
  },
  {
    name: "unbalanced parentheses",
    source: file("dsply ('a' + 'b';\n*inlr = *on;"),
    expect: ["RPG-022"],
  },
  {
    name: "missing semicolon",
    source: file("dcl-s x int(20);\n*inlr = *on;\ndsply x"),
    expect: ["RPG-023"],
  },
  {
    name: "call to an unknown procedure",
    source: file("dcl-s x int(20);\nmissing(1);\n*inlr = *on;"),
    expect: ["RPG-024"],
  },
  {
    name: "module definition after a procedure",
    source: file(`*inlr = *on;
dcl-proc foo export;
  dcl-pi *n;
  end-pi;
  dsply 'x';
end-proc;
dcl-s late int(20);`),
    expect: ["RPG-025"],
  },
  {
    name: "line longer than 100 columns",
    source: file(`dcl-s x int(20);\ndsply '${"a".repeat(120)}';\n*inlr = *on;`),
    expect: ["RPG-026"],
  },
  {
    name: "ctl-opt after a statement",
    source: file("dcl-s x int(20);\nx = 1;\nctl-opt dftactgrp(*no);\n*inlr = *on;"),
    expect: ["RPG-027"],
  },
  {
    name: "calculation after a procedure",
    source: file(`*inlr = *on;
dcl-proc foo export;
  dcl-pi *n;
  end-pi;
  dsply 'x';
end-proc;
dsply 'after';`),
    expect: ["RPG-028"],
  },
];

for (const fixture of FIXTURES) {
  const result = review(fixture.source);
  const fired = new Set(result.issues.map((issue) => issue.rule));
  for (const rule of fixture.expect) {
    ruleHits.set(rule, (ruleHits.get(rule) ?? 0) + 1);
    if (!fired.has(rule)) {
      failures.push(`fixture "${fixture.name}": expected ${rule}, saw ${[...fired].join(", ") || "nothing"}`);
    }
  }
}

// A rule with no failing sample is untested, and an untested rule is how a rules
// review turns into a rubber stamp.
for (const rule of Object.keys(RULES)) {
  if (!ruleHits.has(rule)) failures.push(`rule ${rule} has no failing sample in this check`);
}

if (failures.length) {
  console.error(`RPG rules review failed with ${failures.length} problem(s):`);
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exit(1);
}

console.log(
  `Reviewed ${programs} generated RPG programs and ${FIXTURES.length} broken samples against ${Object.keys(RULES).length} rules${
    skipped ? ` (${skipped} sample(s) skipped: their nodes are gated for this target)` : ""
  }.`,
);
