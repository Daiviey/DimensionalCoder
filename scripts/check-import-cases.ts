/**
 * Regression cases for the tokenizer imports.
 *
 * Each case is a small program of the kind a reader actually writes (a keyword
 * table, a regex, a class, a loop over a call result) imported through the real
 * parser and generator. The assertions pin the behaviour the import fixes put
 * in place, so a later change cannot quietly turn these files back into raw
 * source or lose the class body again.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { generateCode } from "../src/codegen";
import { parseSource } from "../src/import/parse";
import { graphFromSource } from "../src/import/toGraph";
import type { BlueprintNode, LanguageId } from "../src/model/types";

const cases = resolve("scripts/import-cases");
const read = (name: string) => readFileSync(resolve(cases, name), "utf8");

const failures: string[] = [];
let checks = 0;

function check(label: string, ok: boolean, detail = "") {
  checks += 1;
  if (!ok) failures.push(detail ? `${label}: ${detail}` : label);
}

function nodeText(nodes: BlueprintNode[]) {
  return nodes.map((node) => String(node.data.text ?? "")).join("\n");
}

const rawNodes = (nodes: BlueprintNode[]) =>
  nodes.filter((node) => node.data.definitionId === "flow.raw");

/* ---- TypeScript: typed dictionary, regex literal, typed function ---- */

{
  const source = read("tokenizer.ts");
  const parsed = parseSource(source, "typescript");
  check("typescript imports with no warnings", parsed.warnings.length === 0, parsed.warnings.join(" | "));
  check(
    "typescript models both lookup tables and the function",
    parsed.statements.map((stmt) => stmt.k).join(",") === "declare,declare,declare,func",
    parsed.statements.map((stmt) => stmt.k).join(","),
  );

  const imported = await graphFromSource(source, "typescript");
  const regex = imported.nodes.filter((node) => node.data.definitionId === "lit.regex");
  check("typescript regex literal is a node, not source", regex.length === 1, `${regex.length} regex nodes`);
  check(
    "typescript regex keeps its pattern",
    String(regex[0]?.data.value ?? "") === "^[A-Za-z_][A-Za-z0-9_]*$",
    String(regex[0]?.data.value ?? ""),
  );
  check("typescript leaves nothing as raw source", rawNodes(imported.nodes).length === 0, nodeText(rawNodes(imported.nodes)));

  const generated = generateCode("typescript", imported.nodes, imported.edges).code;
  check(
    "typescript regenerates the regex literal",
    generated.includes("/^[A-Za-z_][A-Za-z0-9_]*$/"),
    generated,
  );
  check(
    "typescript regenerates the keyword table",
    generated.includes('"if": "KW_IF"'),
    generated,
  );
}

/* ---- Go: map literal, struct kept verbatim, regexp call ---- */

{
  const source = read("tokenizer.go");
  const parsed = parseSource(source, "go");
  check("go imports with no warnings", parsed.warnings.length === 0, parsed.warnings.join(" | "));

  const imported = await graphFromSource(source, "go");
  check("go keeps its struct", nodeText(imported.nodes).includes("type Token struct {"), nodeText(imported.nodes));

  const generated = generateCode("go", imported.nodes, imported.edges).code;
  check(
    "go regenerates the keyword map",
    generated.includes('map[string]string{"if": "KW_IF"'),
    generated,
  );
  check(
    "go regenerates the struct with its fields indented",
    generated.includes("\tKind  string"),
    generated,
  );
}

/* ---- Python: dictionary, regex compile, class kept whole, loop kept whole ---- */

{
  const source = read("tokenizer.py");
  const parsed = parseSource(source, "python");
  check(
    "python reports the class and the loop once each",
    parsed.warnings.length === 2 &&
      /class kept as source/.test(parsed.warnings[0]) &&
      /loop over a value/.test(parsed.warnings[1]),
    parsed.warnings.join(" | "),
  );

  const imported = await graphFromSource(source, "python");
  const raw = rawNodes(imported.nodes).filter((node) => node.data.inBlock !== true);
  check("python keeps the class as one source node", raw.filter((node) => String(node.data.text).startsWith("class Tokenizer:")).length === 1);
  const classNode = raw.find((node) => String(node.data.text).startsWith("class Tokenizer:"));
  check("python keeps the class header and body together", !!classNode);
  check(
    "python keeps the class body verbatim",
    String(classNode?.data.text ?? "").includes("    def read_ident(self):") &&
      String(classNode?.data.text ?? "").includes("        self.pos = 0"),
    String(classNode?.data.text ?? ""),
  );
  check(
    "python keeps the loop over a call result whole",
    raw.some(
      (node) =>
        String(node.data.text).includes("for t in tok.tokens:") &&
        String(node.data.text).includes("\n    print(t)"),
    ),
    nodeText(raw),
  );

  const generated = generateCode("python", imported.nodes, imported.edges).code;
  check("python regenerates the class", generated.includes("class Tokenizer:"), generated);
  check(
    "python regenerates the keyword table",
    generated.includes('"if": "KW_IF"'),
    generated,
  );
}

/* ---- C: bit flags, shifts, compound assignment, comments ---- */

{
  const source = read("tokenizer.c");
  const parsed = parseSource(source, "c");
  check("c imports with no warnings", parsed.warnings.length === 0, parsed.warnings.join(" | "));

  const imported = await graphFromSource(source, "c");
  const ids = imported.nodes.map((node) => node.data.definitionId);
  check("c models the bit test", ids.includes("fn.math.bitAnd"), ids.join(","));
  check("c models the shift", ids.includes("fn.math.shiftLeft"), ids.join(","));

  const augments = imported.nodes
    .filter((node) => node.data.definitionId === "var.augment")
    .map((node) => String(node.data.op ?? ""));
  check(
    "c keeps compound assignment instead of expanding it",
    ["|", "^", ">>", "+"].every((op) => augments.includes(op)),
    augments.join(","),
  );
  check(
    "c keeps the comment",
    imported.nodes.some(
      (node) =>
        node.data.definitionId === "flow.comment" &&
        String(node.data.text).includes("Classifies one character"),
    ),
  );

  const generated = generateCode("c", imported.nodes, imported.edges).code;
  check("c regenerates the compound assignments", generated.includes("flags |= FLAG_DIGIT;"), generated);
  check(
    "c regenerates the comment",
    generated.includes("// Classifies one character by the bit flags it carries."),
    generated,
  );
}

/* ---- The regex node generates for every target that has an engine ---- */

{
  const regexGraph = await graphFromSource(read("tokenizer.ts"), "typescript");
  const expectations: [LanguageId, string][] = [
    ["typescript", "/^[A-Za-z_][A-Za-z0-9_]*$/"],
    ["javascript", "/^[A-Za-z_][A-Za-z0-9_]*$/"],
    ["ruby", "/^[A-Za-z_][A-Za-z0-9_]*$/"],
    ["python", 're.compile("^[A-Za-z_][A-Za-z0-9_]*$")'],
    ["go", "regexp.MustCompile(`^[A-Za-z_][A-Za-z0-9_]*$`)"],
    ["rust", 'Regex::new(r"^[A-Za-z_][A-Za-z0-9_]*$")'],
    ["java", 'Pattern.compile("^[A-Za-z_][A-Za-z0-9_]*$")'],
    ["csharp", 'new Regex("^[A-Za-z_][A-Za-z0-9_]*$")'],
  ];
  for (const [language, expected] of expectations) {
    const generated = generateCode(language, regexGraph.nodes, regexGraph.edges).code;
    check(`${language} writes the regex`, generated.includes(expected), generated);
  }
}

if (failures.length) {
  for (const failure of failures) console.error(`FAILED: ${failure}`);
  console.error(`\n${failures.length} of ${checks} import regression checks failed.`);
  process.exit(1);
}

console.log(`Import regressions: ${checks}/${checks} checks passed (python, typescript, go, c).`);
