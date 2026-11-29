import { generateCode } from "../src/codegen";
import { validateGraph } from "../src/model/validate";
import {
  LIBRARIES,
  LIBRARY_CALL_HINTS,
  LIBRARY_INSTALLS,
  LIBRARY_RECEIVER_HINTS,
  librariesFor,
  libraryById,
  libraryForCall,
  libraryForReceiver,
  libraryImport,
  libraryInstall,
  libraryOptions,
} from "../src/model/libraries";
import {
  LANGUAGE_LABELS,
  type BlueprintEdge,
  type BlueprintNode,
  type LanguageId,
} from "../src/model/types";

/**
 * A catalog import is a promise: the picker offers it, the Import node writes
 * it, and Problems can warn about its package. This check keeps that promise
 * honest. It is small on purpose and runs as part of `npm run build`.
 */

const LANGUAGES = Object.keys(LANGUAGE_LABELS) as LanguageId[];

const IMPORT_PATTERNS: Record<LanguageId, RegExp> = {
  python: /^(import |from )/,
  cpp: /^#include /,
  csharp: /^using /,
  go: /^import "/,
  rust: /^use /,
  java: /^import /,
  javascript: /^(import |const .*require\(|\/\/)/,
  typescript: /^(import |const .*require\(|\/\/)/,
  php: /^(use |require|include|\/\/|#)/,
  ruby: /^(require |require_relative |#)/,
  dart: /^(import |\/\/)/,
  powershell: /^(Import-Module|using |#)/,
  bash: /^(source |\. |#)/,
  swift: /^(import |\/\/)/,
  pascal: /^(uses |\{\$|program |\/\/)/,
  c: /^(#include |\/\/)/,
  cilk: /^(#include |\/\/)/,
  zig: /^(const |\/\/)/,
  lisp: /^(;|\(require |\(defparameter )/,
  lua: /^(local .*require\(|-- )/,
  perl: /^(use |#)/,
  sql: /^CREATE EXTENSION /,
  // HLSL has #include, but a shader imports no package from this catalog.
  hlsl: /^(#include |\/\/)/,
  // RPG's only include is `/copy member,record`.
  rpg: /^(\/copy |\/\/)/,
  lean: /^(import |-- )/,
  // Julia loads a module with `using` or `import`; `#` is a comment line.
  julia: /^(using |import |#)/,
  css: /^(@import |\/\*)/,
  asm: /^;/,
};

const node = (
  id: string,
  definitionId: string,
  data: Record<string, unknown> = {},
): BlueprintNode => ({
  id,
  type: "blueprint",
  position: { x: 0, y: 0 },
  data: { definitionId, label: definitionId, ...data },
});

const edges: BlueprintEdge[] = [
  {
    id: "e",
    source: "start",
    sourceHandle: "execOut",
    target: "import",
    targetHandle: "execIn",
  },
];

const importGraph = (library: string) => [
  node("start", "flow.start"),
  node("import", "flow.import", { library, text: "" }),
];

let failures = 0;
let importCount = 0;
let installCount = 0;
const fail = (message: string) => {
  failures += 1;
  console.error(`✕ ${message}`);
};

const ids = new Set<string>();
for (const entry of LIBRARIES) {
  if (!/^[a-z0-9-]+$/.test(entry.id)) fail(`invalid library id "${entry.id}"`);
  if (ids.has(entry.id)) fail(`duplicate library id "${entry.id}"`);
  ids.add(entry.id);
  if (!entry.label.trim()) fail(`${entry.id}: empty label`);
  if (!entry.summary.trim()) fail(`${entry.id}: empty summary`);
  if (!Object.keys(entry.imports).length) fail(`${entry.id}: no imports`);

  for (const [language, line] of Object.entries(entry.imports) as [
    LanguageId,
    string,
  ][]) {
    importCount += 1;
    if (!LANGUAGES.includes(language)) fail(`${entry.id}: unknown target "${language}"`);
    if (!line.trim()) fail(`${entry.id}/${language}: empty import`);
    if (!IMPORT_PATTERNS[language]?.test(line.trim())) {
      fail(`${entry.id}/${language}: import does not look like ${language}: ${line}`);
    }
    if (libraryImport(language, entry.id) !== line) {
      fail(`${entry.id}/${language}: libraryImport does not return the catalog line`);
    }

    const result = generateCode(language, importGraph(entry.id), edges);
    // Go groups imports in a parenthesised block, so the catalog's `import
    // "math"` appears there as just `"math"`.
    const expected = language === "go" ? line.replace(/^import\s+/, "") : line;
    if (!result.code.includes(expected)) {
      fail(`${entry.id}/${language}: generated code does not contain ${JSON.stringify(expected)}`);
    }
  }
}

for (const [id, byLanguage] of Object.entries(LIBRARY_INSTALLS)) {
  if (!libraryById(id)) fail(`install command for unknown library "${id}"`);
  for (const [language, command] of Object.entries(byLanguage ?? {}) as [
    LanguageId,
    string,
  ][]) {
    installCount += 1;
    if (!LANGUAGES.includes(language)) fail(`${id}: install for unknown target "${language}"`);
    if (!command.trim()) fail(`${id}/${language}: empty install command`);
    if (!libraryById(id)?.imports[language]) {
      fail(`${id}/${language}: install command has no matching import`);
    }
    if (libraryInstall(language, id) !== command) {
      fail(`${id}/${language}: libraryInstall does not return the catalog command`);
    }
  }
}

// A mapped package must actually produce its install reminder through an
// Import node, not merely carry a command in the table.
for (const entry of LIBRARIES) {
  for (const language of LANGUAGES) {
    if (!entry.imports[language]) continue;
    const command = libraryInstall(language, entry.id);
    if (!command) continue;
    const diagnostics = validateGraph(importGraph(entry.id), edges, language);
    if (!diagnostics.some((diagnostic) => diagnostic.message.includes(command))) {
      fail(`${entry.id}/${language}: import does not produce its install reminder`);
    }
  }
}

for (const language of LANGUAGES) {
  const options = libraryOptions(language);
  if (options.length !== LIBRARIES.length + 1) {
    fail(`${language}: picker has ${options.length} options, expected ${LIBRARIES.length + 1}`);
  }
  // Assembly has no import mechanism, a shader imports no package from this
  // catalog, and RPG/Lean are gated on Import for this target, so all four are
  // exempt from the "at least one library" rule.
  if (
    language !== "asm" &&
    language !== "hlsl" &&
    language !== "rpg" &&
    language !== "lean" &&
    !librariesFor(language).length
  ) {
    fail(`${language}: no importable libraries`);
  }
}

for (const [language, hints] of Object.entries(LIBRARY_CALL_HINTS) as [
  LanguageId,
  readonly (readonly [string, string])[],
][]) {
  if (!LANGUAGES.includes(language)) fail(`call hints: unknown target "${language}"`);
  for (const [prefix, libraryId] of hints) {
    if (!libraryById(libraryId)) fail(`call hint ${prefix} -> unknown library "${libraryId}"`);
    if (libraryForCall(language, `${prefix}probe`) !== libraryId) {
      fail(`call hint ${language}/${prefix} does not resolve to ${libraryId}`);
    }
  }
}

for (const [language, aliases] of Object.entries(LIBRARY_RECEIVER_HINTS) as [
  LanguageId,
  Record<string, string>,
][]) {
  if (!LANGUAGES.includes(language)) fail(`receiver hints: unknown target "${language}"`);
  for (const [alias, libraryId] of Object.entries(aliases)) {
    if (!libraryById(libraryId)) fail(`receiver hint ${alias} -> unknown library "${libraryId}"`);
    if (libraryForReceiver(language, alias) !== libraryId) {
      fail(`receiver hint ${language}/${alias} does not resolve to ${libraryId}`);
    }
  }
}

// The dependency reminder must also fire for a qualified call with no Import
// node. This is the feature the catalog check exists to protect.
const callDiagnostics = validateGraph(
  [node("start", "flow.start"), node("call", "call.fn", { fnName: "np.mean" })],
  [],
  "python",
);
if (!callDiagnostics.some((diagnostic) => diagnostic.message.includes("pip install numpy"))) {
  fail("a qualified np.mean call did not produce the NumPy install reminder");
}

console.log(
  `Checked ${LIBRARIES.length} libraries, ${importCount} imports and ${installCount} install commands.`,
);
if (failures) {
  console.error(`${failures} catalog problem(s) found.`);
  process.exitCode = 1;
}
