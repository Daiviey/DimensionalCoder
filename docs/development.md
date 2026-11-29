# Development

## Setup

```bash
npm install          # or npm ci for the locked tree
npm run dev          # renderer in a browser at http://localhost:5180
npm start            # build, then the Electron window
```

`npm run dev` starts Vite for the renderer; open the printed URL. The desktop window always loads the
built `dist/`, so use `npm start` (or `npm run build && npm run electron`) for the shell, and rebuild
after a renderer change. A browser tab has the whole canvas but no file dialogs and no Run button.

## Everyday checks

```bash
npm run typecheck    # tsc --noEmit
npm run check:libraries  # catalog imports, install commands and call hints
npm run build        # catalog check + typecheck + vite build into dist/
```

There is no unit-test framework. Verification is done with small Node scripts that use the same
modules the app imports.

### Catalog check

```bash
npm run check:libraries
```

`scripts/check-libraries.ts` is the contract for `src/model/libraries.ts`: every id is unique, every
import line matches its target's syntax and survives code generation, every install command names a
library and target that has an import, the picker offers every entry for every target, and each call or
receiver hint resolves to a real library. It runs as part of `npm run build`.

### Codegen harness

```bash
npx esbuild scripts/codegen-test.ts --bundle --platform=node --format=esm \
  --outfile=.verify/codegen-test.mjs
node .verify/codegen-test.mjs     # writes every target for a set of graphs to a temp folder
```

It prints each generated file and its warnings. Use it after touching a generator: the output pasted
into a compiler is the fastest way to catch a broken emitter. It covers eight graphs — while,
nested-if, function, function-params, features, builtins, edge-cases and lists — and the list one is
there because list printing is a promise across targets: run the programs and compare their stdout
with Python's, not only their exit codes. Both runners now include Lua and Perl, so a change to
`base.ts` should be checked there too.

### Import round-trip harness

```bash
IN_DIR=.verify/gen OUT_DIR=.verify/rt npx esbuild scripts/import-test.ts \
  --bundle --platform=node --format=esm --outfile=.verify/import-test.mjs
IN_DIR=.verify/gen OUT_DIR=.verify/rt node .verify/import-test.mjs
```

`IN_DIR` holds source files; each is imported, then regenerated into `OUT_DIR/rt-<name>`. Set
`PYTHON=/path/to/python` to force an interpreter (otherwise per-user installs, `python` and `py` are
probed). Compare the two programs' output — that is the round-trip contract.

## Regenerating the node reference

`docs/nodes.md` is generated from the catalog so it cannot drift:

```bash
npm run docs:nodes
```

Run it after adding, renaming or re-porting a node, and commit the result. Each structural node row
carries a **Writes** column: the Python shape the node emits, which is also the last line of its
tooltip.

## Node snippets in every target

A structural node's tooltip shows the code it writes in the *selected* target, so a new node needs two
pieces of documentation:

1. `code` on the definition in `registry.ts` — the Python shape (`print(value)`, `x = value`), used by
the tooltip in Python and by the **Writes** column of `docs/nodes.md`.
2. An entry in `SNIPPETS` in `src/model/nodeCode.ts` for every target, written with `forTargets(text,
   overrides)` when only some targets differ. A target that cannot express the node gets a snippet
   saying so (`noAsm`, `noSql`) rather than code that would never be emitted.
3. A `lua` and `perl` entry in `SCRIPT_SNIPPETS` (`src/model/scriptSnippets.ts`). Those two targets
   are not C-like — `end` blocks, `..` and `$` sigils — so they keep their own table instead of
   pretending a C shape is right.

`npm run docs:nodes` picks up `code` automatically. A node with no entry at all is treated as
identical in every target (`a + b`), so only add that shape when it really is the same everywhere.
Standard-library nodes need no entry: their snippet is the target's own `api` line from `builtins.ts`.

## Presets and the canvas helpers

- `src/model/presets.ts` holds the **Sample** menu as plain data: nodes with a local id, a definition
  id, an optional data patch and a position, plus wires by local id and handle. `store.loadPreset`
  gives every node a fresh id and builds the links. Add a preset by appending one object; keep the
  wires pointing at handles that exist (`execOutBody`, `in-value`, …) or the graph will not run.
  There are 22 presets. Each one is generated for all ten targets, then run in Python, Lua, Perl, C#,
  Java, Go and Rust and compared line for line with Python's output, so a new preset should be checked
  the same way — a sample that compiles in one target and not another is a bug in that target's
  emitter. SQL and Assembly are generated only (no database or Linux assembler here); the other
  eight targets, C++ included, are compiled and run.
- Loading a sample is one undo step: `loadPreset` pushes history once, and `layoutPreset` then tidies
  the measured nodes without pushing again, which is why the menu does not need the Organize button.
- `src/model/libraries.ts` is the Import node's library catalog. Add an entry with an `imports` line
  for every target that can use it, and an install command in `LIBRARY_INSTALLS` for a third-party
  package. The Import picker lists the whole catalog (marking target-missing entries), and `validate.ts`
  turns an install command into the Problems-panel reminder for either an Import node or a qualified
  library call. Add a common qualified prefix to `LIBRARY_CALL_HINTS` (and a receiver alias to
  `LIBRARY_RECEIVER_HINTS`) only when it is unambiguous; run `npm run check:libraries` after any change —
  it prints the catalog totals (libraries, import lines, install commands) and is part of `npm run build`.
  A new domain also needs a member in the `LibraryGroup` union and a group note in
  `src/docs/libraryNotes.ts`, which is where per-library teaching notes live; both are shown by the API
  Docs panel. Leave a target out of an entry rather than inventing a line for it, and never put a
  package's own API in this table.
  Never put a package's API into this table — Call Function, Method Call and Raw Code stay the way to
  use a library's functions, so an unlisted package is still usable.
- `src/model/arrange.ts` is the **Organize** layout. It reads the wires: exec order sequences the main
  flow (loop bodies after their header, If branches before the join), data columns go left of their
  consumer, and each function plus its value nodes becomes a separate block on the right. Unreachable
  nodes and Group boxes are stacked below. It only returns new positions, so it composes with undo and
  never touches links. Grouped nodes are skipped — React Flow positions them relative to their group.
- `src/model/search.ts` and `src/components/SearchBar.tsx` are the canvas search; `src/components/PreviewPanel.tsx`
  is the live view for the selected target.

## Adding a standard-library node

Built-in nodes (`math.abs`, `str.upper`, `list.sort`, …) live in `src/model/builtins.ts` and are
turned into `fn.<id>` nodes automatically.

```ts
{
  id: "str.pad",
  label: "Pad",
  domain: "Strings",
  group: "Transform",
  summary: "Pad text to a width.",
  description: "Pads the text on the right with spaces until it is Width characters long.",
  params: [text("s", "Text"), num("width", "Width")],
  output: stringOut(),
  api: {
    python: "s.ljust(width)",
    cpp: "studio_pad(s, width) · add the helper to CPP_HELPERS",
    // …
  },
  emit: {
    python: ([s, w]) => `${s}.ljust(${w})`,
    // …
  },
}
```

Rules that keep it honest:

- Provide an emitter for every target you list in `api`. The palette only offers the node where an
  emitter exists (`languages` is derived from `Object.keys(spec.emit)`).
- Emitters receive `(args, ctx)`. `ctx.use("math")` registers an import, `ctx.warn("…")` reports a
  limitation, `ctx.types` and `ctx.connected` tell you what was actually wired.
- Nodes with optional trailing pins set `requiredParams`.
- A node that carries free text (like Method Call's `args`) declares `fields` and reads them from
  `ctx.data`.
- Java and SQL emitters can be added in the `EXTRA_API` / `EXTRA_EMIT` tables instead of inline; the
  module throws at load time if they name an unknown id.

## Adding a registry node

Structural nodes live in `src/model/registry.ts`. You give it an id, a `kind`, pins, defaults, the
editable fields to render, `isStatement` and the languages it supports. Then:

1. `BaseGenerator` must handle the `kind` in `expr()` (value nodes) or `emitBlock()` (statements),
   with an overridable `stmt…` method per language family.
2. If the node needs its own shape in a target, add a hook: clike targets take it in `Cfg`, Python/SQL/
   assembly override the base method.
3. `BlueprintNode.tsx` renders pins and fields generically; only special text controls need a branch.
4. Give it `code` (the Python shape) and an entry in `SNIPPETS` in `src/model/nodeCode.ts` for every
   target, then run `npm run docs:nodes`. See "Node snippets in every target" above.
5. Add the semantics to `docs/languages.md` if the target behaviour is unusual.

## Adding a target language

1. Create `src/codegen/<lang>.ts` extending `BaseGenerator` (or configure `CLikeGenerator` with a
   `Cfg` if it is C-like).
2. Implement the abstract surface: `litNull`, `litNumber`, `litString`, `litBool`, `litList`, `binOp`,
   `unaryOp`, `callExpr`, `lengthExpr`, `concatExpr`, `varRef`, `stmtDeclare` (including the optional
   list element type), `stmtAssign`,
   `stmtPrint`, `stmtComment`, `stmtReturn`, `ifHeader`, `elseHeader`, `whileHeader`, `funcHeader`,
   `closeBlock`, `wrap`; plus the optional hooks (`stmtRaw`, `stmtRaise`, `stmtSetItem`,
   `objectLiteral`, `tryHeader`, `catchHeader`, `finallyHeader`, `tryBlock`, `emptyBlockStatement`,
   `defaultReturn`, `defaultReturnWhenReturned`) wherever the default is wrong.
3. Register it in `src/codegen/index.ts` (factory table), `src/model/types.ts` (`LanguageId`,
   `LANGUAGE_LABELS`, `LANGUAGE_FILES`, `LANGUAGE_NOTES`), and the language arrays in
   `src/model/registry.ts` that describe what is expressible.
4. Add the built-in emitters for it, and a core section in `src/docs/api.ts`.
5. Extend `electron/main.cjs` (`detectToolchains` and `execute`) so Run works, or return a hint.

## Graph format

```jsonc
{
  "format": "dimensional-coder-graph",   // legacy: visual-code-studio-graph
  "version": 1,
  "language": "python",
  "nodes": [{ "id": "…", "type": "blueprint", "position": { "x": 0, "y": 0 },
              "data": { "definitionId": "…", "label": "…" }, "parentId": "…"? }],
  "edges": [{ "id": "…", "source": "…", "sourceHandle": "out-value",
              "target": "…", "targetHandle": "in-a" }]
}
```

`parseGraphFile` is deliberately tolerant: unknown node definitions and dangling edges are dropped
instead of failing the whole file, so newer/older graphs still open. Bump `version` only for
incompatible semantics.

## Packaging

`npm run build:exe` runs `vite build` and then `electron-builder --win portable`, producing
`release/DimensionalCoder.exe`. `package.json` → `build` holds the appId, product name and the
`extraResources` entry that ships `scripts/ast_parser.py` next to the binary (the Python importer needs
it at runtime; `electron/main.cjs` resolves it through `process.resourcesPath`).

Changing the product name means touching `build.productName`, `build.appId`, `build.portable.
artifactName`, the window title in `index.html`, and `app.setName` in `electron/main.cjs`.

## House rules

- A construct is either modelled faithfully or reported — never guessed.
- Generated programs must compile with the real toolchain before a change is considered done.
- Keep the node catalog, the API docs and `docs/nodes.md` in step; they are generated from the same
  data for exactly this reason.
