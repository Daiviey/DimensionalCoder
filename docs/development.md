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

### Checking the window without touching the real workspace

Anything that drives the window — loading a sample to see a panel, pressing **Check syntax** — changes
the canvas, and the app autosaves that into its `userData` folder: the live graph, the autosave history
and the saved graphs. Run those checks through the isolated profile, which puts the whole profile in a
temp folder that is deleted when the window closes:

```bash
npm run app:verify                                   # isolated window, normal use
npm run app:verify -- --check                         # drive the real IPC bridge and assert
npm run app:verify -- --remote-debugging-port=9411    # ... and expose it to CDP for scripted checks
```

`scripts/verify-app.cjs` creates the folder with `mkdtemp`, passes `--user-data-dir` to Electron (so
localStorage is the temp one), forwards any extra arguments, and removes the folder on exit. `npm run
electron` and `npm start` stay pointed at the real profile, because they are how the app is actually used.

`--check` is the repeatable half: it starts the app on a random debugging port, calls `window.studio`
over CDP, and asserts that toolchain detection finds Lean, that valid Lean passes Check syntax, that Run
returns the program's own stdout, and that broken Lean is rejected — then exits non-zero if any answer is
wrong. It is the only check that goes from the renderer through IPC to a real toolchain, so a wrong
resolver or channel name fails here instead of in someone's first click. When no Lean toolchain is
found it prints a skip line, the same policy `check:programs` follows.

A hung app must not hang the check: every CDP call has its own deadline, and the whole run has a
watchdog that defaults to three minutes. `-- --timeout=<ms>` lowers or raises it, and an app that exits
before the checks answer fails with a message instead of reporting the app's own exit code as success.

The Run button gates its first execution of generated code behind a confirmation dialog, which a script
cannot answer. `--check` therefore starts the app with `DIMENSIONAL_CODER_TRUST_RUN=1` **for that child
process only**. The variable skips the prompt exactly as the dialog's *Trust code execution for this
session* checkbox does, and it exists for automated app checks and nothing else: never export it in a
shell you launch the app from, since it removes the warning that protects you from running an untrusted
graph or imported file.

## Everyday checks

```bash
npm run typecheck    # tsc --noEmit
npm run check:libraries  # catalog imports, install commands and call hints
npm run check:presets    # every sample generates cleanly; tours import every library
npm run check:generated  # entry points, studio* helpers and one tour per target
npm run check:rpg-rules  # the RPG review still fires on every rule it documents
npm run check:coverage   # per-target matrix; fails below the recorded floors
npm run check:programs   # run the reference examples, compare with Python
npm run check:toolchains # what this machine can compile or run, per target
npm run build        # every check above, then typecheck and vite build into dist/
```

### Coverage, toolchains and execution

Three measurements sit behind "full support", and each answers a different question.

**Coverage** (`scripts/check-coverage.ts`) generates the 22 language-neutral building blocks in every
target and prints one row per target: catalog entries, standard-library operations with an emitter,
palette entries, clean samples, tour length and reference examples. The numbers are recorded in
`scripts/coverage-floors.json`; a target below its floor fails the build, so a generator change cannot
quietly take a capability away. Floors may only move up — after a deliberate improvement run
`npm run check:coverage -- --update` and review the raised numbers as part of the change.

**Toolchains** (`scripts/check-toolchains.ts`) probes this machine and prints, per target, the run tool
and the syntax tool it found, and where it found them. A per-user CPython under
`%LOCALAPPDATA%\Programs\Python` and a winget Lua under `%LOCALAPPDATA%\Programs\Lua` count even when
PATH does not name them, which is exactly the case for a GUI process. The report only probes: a found
toolchain is **not** a verified target.

**Execution** (`scripts/check-programs.ts`) is the check that runs things. It generates the reference
examples for every configured target, compiles or interprets them, and requires the printed output to
match what Python printed for the same graph, ignoring line endings. A missing toolchain prints an
explicit skip line and is never counted as verified. `check:toolchains` currently finds 10 of the 28
targets runnable here (Python, C#, Go, Rust, Java, JavaScript, TypeScript, Bash, Lua and Perl), while
`check:programs` drives the ones it can take end to end and compares their output — today Python,
JavaScript, Go, Rust, Java, Perl, Lua, Bash and Lean 4 (via elan). A target whose toolchain is missing, or that needs a
project around the file, prints a skip line instead. Treat those as generated-and-inspected, not
executed.

When a new node is added, the order that keeps all three honest is: emitter for every target it is
offered to, then a palette gate for the rest (`languages` comes from the emitter table automatically),
then a tour or example that uses it, then `check:coverage -- --update` to record the new floor.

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

`npm run check:generated` closes the gap the other two checks leave: it generates
every preset/target program, then asserts that every file is non-empty, has
its target's entry point, defines every `studio*`/`Studio*` helper it calls, and
that each target owns exactly one language tour. It also guards the two switch
mistakes that compile nowhere: a C or C++ `case` label holding text (only an
integer constant is allowed there, so a text switch must be an if / else-if
chain), and a `default:` arm of a fall-through switch that ends without a jump. A
missing `void main()`, an unemitted `studio_trim`, a `case std::string(…)` or a
branch without its `break` fails the build instead of reaching a user.

## Targets not implemented yet

BASIC (QuickBASIC/FreeBASIC style) is the next target that could be built: `DIM … AS LONG`, `PRINT`,
`WHILE … WEND`, `FUNCTION … END FUNCTION` returning by assigning the name, with lists, records and
exceptions gated because classic BASIC has neither. PLEX, PPL and XPL are not planned until there is a
specification or a set of sample programs to check generated code against; a generator written from
memory produces plausible-looking but unverifiable output, which the rules below forbid. COBOL was
dropped because its paragraph routines return through a shared result field and do not fit this
project's expression-based call model.

Every implemented target's decisions, helpers and limits live in its `docs/languages.md` section —
including why ILE RPG gates the list nodes — so that is the place to read before adding another.

## Verified toolchains

There is deliberately no hand-written table of results here: it goes stale the moment a toolchain is
installed or removed, and a stale table is worse than none. Ask the scripts instead.

- `npm run check:toolchains` reports what is installed on this machine, and says plainly that finding a
  binary is not verification.
- `npm run check:programs` runs the reference examples and each target's tour for every target whose
  toolchain it can use, prints an explicit skip line for the rest, and compares the output with Python's.
- `npm run check:coverage` holds the generation floors in `scripts/coverage-floors.json`.
- `npm run app:verify -- --check` drives Run and Check syntax through the app's own IPC bridge, so the
  resolver and the channel names are exercised, not just the generators.

A target outside the `check:programs` line is generated-and-inspected, never "verified". The exceptions
that no install will change are HLSL (compiled, never drawn — below), ILE RPG (needs IBM i or a
cross-compiler), Cilk (modern GCC dropped `-fcilkplus`) and Assembly (emitted for Linux syscalls).

HLSL is the one target that is compiled but never run: the tour and its three
examples compile with both fxc (a real `ps_5_0`, confirmed from the binary's
`SHEX` version token) and dxc (`ps_6_0`, DXIL) from Windows SDK 10.0.26100 — four
of four, no warnings, strict mode (`-Ges`) included. `dxc -T ps_5_0` accepts the
profile but promotes it to 6.0, so fxc is the true SM 5.0 check, and nothing on
this machine draws the result. The Problems panel's Check syntax runs exactly that
fxc compile (`electron/hlsl.cjs` finds the SDK's newest fxc, PATH first); Run
still explains that a shader has no program to execute.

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
3. A `lua`/`perl` entry in `SCRIPT_SNIPPETS` (`src/model/scriptSnippets.ts`), or an entry in the
   `WEB_SNIPPETS`/`SCRIPTING_SNIPPETS` overlays in `nodeCode.ts` for the web and scripting targets.
   Those targets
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
  There are 22 building-block presets. `npm run check:presets` generates each one for every target that
  offers statements and fails on a single warning; `npm run check:programs` then runs the reference
  examples in every target it can reach on this machine and compares the output with Python's, so a new
  preset should be checked the same way — a sample that compiles in one target and not another is a bug
  in that target's emitter. A target with no toolchain here is generated and inspected only, never
  counted as run.
- `src/model/examples.ts` builds the modular reference examples: five standalone graphs
  (`values`, `decisions`, `loops`, `functions`, `text`) for every statement target, plus `text-tools`
  where a string library exists, `switching` where a Switch node exists and `values`/`decisions`/`loops`
  for HLSL — 146 presets in all. They are generated from shared chapter builders so they stay in step
  with the tours, and they are intentionally import-free, so `check:presets` exempts them from the
  "import the whole catalog" tour contract.
- `src/model/tours.ts` holds the 28 language tours. CSS, Bash, Pascal, C and Cilk, Zig, Lisp, HLSL, RPG
  and Lean are written by their own small builders: a stylesheet has no statements, a shader has no
  output stream, and RPG and Lean declare and return in their own way. They are not hand-written node
  data: a small
  `TourBuilder` places statements, wires branches, loops, functions and try/catch, and records each
  node's output handle, so a chapter reads like the program it writes. `librariesChapter` appends an
  Import node for every entry `librariesFor(language)` returns, with a note per group and per package,
  which is what keeps the tours honest when the catalog grows. A tour carries `language`, so loading
  it switches the Target; it is generated only for that target. Chapter 0 (the header) comes first in
  the flow because Python keeps source order, which is where its imports and `def`s have to be.
  `npm run check:presets` regenerates every sample in `npm run build` and fails on a single warning or
  a tour that no longer imports a library its target supports.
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
    cpp: "studio_pad(s, width) · add a CPP_HELPERS unit keyed by \"studio_pad(\"",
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
4. Add the built-in emitters for it, a chapter in `src/docs/extra/` and the core entries in
   `src/docs/api.ts`.
5. Extend `electron/main.cjs` (`detectToolchains` and `execute`) so Run works, or return a hint. A
   toolchain installed per user (`%LOCALAPPDATA%\Programs`, `~/.elan/bin`) gets a resolver there, the
   way `resolvePython`, `resolveLua` and `resolveLean` do, instead of asking the user to edit `PATH`.
6. Give it a tour and the five reference examples (`values`, `decisions`, `loops`, `functions`, `text`)
   where it supports them, then wire `check:programs` — or an explicit skip line — and
   `check:coverage`.
7. **Gate what it cannot express, with the reason written down.** Not a plausible-looking substitute,
   and never a silent desugaring: a target without a case statement does not get a Switch that quietly
   becomes an if-chain. The gate lives in `src/model/registry.ts`, the reason in the node description.
8. **Wired is not verified.** `check:programs` either runs the target on this machine or prints an
   explicit skip line; nothing is described as verified on the strength of generation alone.
9. **Record a coverage floor** in `scripts/coverage-floors.json`. Floors only move up: a deliberate
   improvement is recorded with `-- --update`, and a target that regresses below its floor fails the
   build rather than quietly slipping.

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
