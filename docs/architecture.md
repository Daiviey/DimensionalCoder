# Architecture

DimensionalCoder is an Electron app whose renderer is a React + React Flow canvas. Everything that
matters is plain TypeScript with no framework coupling, so the same modules run in the app, in the
Node test harnesses and in the docs generator.

```
main.tsx → App.tsx ──┬─ components/ (Palette, Toolbar, SearchBar, PreviewPanel, SourcePanel, HistoryPanel,
                     │              CommandPalette, CodePanel, ProblemsPanel, DocsPanel)
                     ├─ nodes/      (BlueprintNode, GroupNode)
                     ├─ model/      (types, registry, builtins, languageSyntax, store, history, workspace,
                     │               io, validate, search)
                     ├─ import/     (parse, pythonAst, toGraph, lower, ops)
                     └─ codegen/    (base + python/clike/web/php/ruby/dart/powershell/bash/css/lua/
                                      perl/sql/asm, index)
```

## Layers

### 1. Model (`src/model`)

| File | Responsibility |
|---|---|
| `types.ts` | `LanguageId`, `PortType`, `NodeKind`, `NodeDefinition`, `GraphNodeData`, handle-name helper `H`, per-language labels/filenames/notes. |
| `registry.ts` | The catalog: every node definition (id, kind, domain, group, summary, description, pins, defaults, editable fields, supported languages). The palette, validator, docs and converters all read from here. |
| `builtins.ts` | Standard-library operations (`str.upper`, `list.sort`, `math.pow`, …) with one emitter per target. `registry.ts` turns each spec into a `fn.<id>` node, so palette, codegen and API docs share one source of truth. The Lua/Perl emitters live in `scriptBuiltins.ts`, the JavaScript/TypeScript/PHP ones in `webBuiltins.ts` and the Ruby/Dart/PowerShell/Bash ones in `scriptingBuiltins.ts`; all attach to the same specs, so there is still one list. |
| `libraries.ts` | The Import node's library catalog: standard libraries and specialized packages, each with the import line for every target that has one, the install command for third-party packages, and the qualified-call/receiver hints that identify a library used without an Import node. Entries are grouped by domain — standard library, collections, data and science, files and OS, web and network, serialization, testing, CLI, database, runtime, audio, input and MIDI, wireless, hardware, systems, mathematics and physics — and the group only describes where to look, since every entry is listed for every target. The picker lists the whole catalog; `validate.ts` turns any of those uses into a dependency reminder, and `scripts/check-libraries.ts` prints the catalog totals. |
| `store.ts` | Zustand store: nodes, edges, language, the canvas search text, undo/redo history (100 snapshots), the node clipboard, find-and-replace over node fields, connection rules, node conversion, the preset loader, and `persist` (localStorage key `dimensional-coder`). |
| `history.ts` | Autosaved graph versions in `localStorage` (`dimensional-coder-history-v1`): a bounded newest-first list, a fingerprint so an unchanged autosave is not stored twice, and restore/delete helpers behind the History panel. |
| `workspace.ts` | Named graphs kept on this computer (`dimensional-coder-workspace-v1`): save-or-replace by name, list and delete. Whole snapshots, not references, so reopening one cannot be affected by later edits. |
| `io.ts` | Save format (`dimensional-coder-graph`, version 1), tolerant loader, download helper. Also accepts the legacy `visual-code-studio-graph` format. |
| `validate.ts` | Structural diagnostics: one Start node, reachability from Start, duplicate declarations, language support, missing inputs, data loops, function parameter checks, and library dependency reminders from Import nodes, qualified calls or method receivers. |
| `search.ts` | Case-insensitive search over a node's name, the values it holds and its type; the palette-style filter behind the canvas search bar. |
| `nodeCode.ts` | The code line a node writes, shown at the end of its tooltip: the standard-library API for the selected target, and for structural nodes Python's `code` from the catalog plus a per-target table covering every target (a target that cannot express the node says so in the snippet). Lua and Perl shapes live in `scriptSnippets.ts`, because `end` blocks and `$` sigils have no C-like equivalent. |
| `languageSyntax.ts` | The canvas-facing syntax for each target: operator labels for the node dropdown and placeholder examples for empty syntax fields. It also holds pristine Raw Code and Import defaults, so a new node starts with a line the selected target can read. |
| `examples.ts` | The modular reference examples under the Sample menu: `values`, `decisions`, `loops`, `functions` and `text` for every statement target, plus `text-tools` where a string library exists, `switching` where a Switch node exists and three shader examples for HLSL. Each is built from the same chapter builders, so an example cannot drift from the tour it came from. |
| `graphKey.ts` | The fingerprint of everything validation and code generation read — node fields, parents and wires — with position, selection and measured size left out. History uses it so moving a node is not stored as a change to the program. |
| `presets.ts` | The 22 building-block graphs behind the Sample menu, as plain node data and wires: arithmetic, hello, evenodd, grade, rangecheck, cleantext, ifelse, loop, sumloop, countdown, breakout, skip, table, lists, average, sortlist, words, textbuild, foreach, errors, function and sumfn, followed by the language tours from `tours.ts` and the reference examples from `examples.ts`. `store.loadPreset` gives every node a fresh id; the canvas lays the graph out from its wires once the nodes are measured, so the authored positions are only a starting point. |
| `tours.ts` | The 28 language tours, built by a small `TourBuilder` instead of hand-written node data: one tour per target, each with a teaching note per chapter, a note per library group and an Import node per library `librariesFor(language)` returns. CSS, Bash, Pascal, C and Cilk, Zig, Lisp, HLSL, RPG and Lean have their own small builders, because a stylesheet has no statements, a shader has no output stream and RPG and Lean declare and return in their own way. The chapters are written once because the same nodes generate code for every target; only the library wall differs. A tour carries a `language`, and `loadPreset` switches the Target when one is loaded. |
| `simulate.ts` | The **Simulate** walk: follows the exec wires in the order the program runs, evaluates the data wires far enough to choose If/While branches and For Each items, repeats loop bodies, enters called functions, and returns the node-and-wire sequence the canvas pulses. It only reads the graph, so a run adds no undo step. |
| `arrange.ts` | The **Organize** layout: walks the exec wires to sequence the main flow, puts value nodes in columns left of their consumers, gives each function (and its value nodes) its own block, and collects unreachable nodes and Group boxes below. Pure positions, no graph edits; groups move as one box. |

**Node kinds** are the contract between the UI and the generators: `start`, `literal`, `variable`,
`declare`, `assign`, `setitem`, `setprop`, `with`, `foreach`, `binary`, `unary`, `call`, `builtin`,
`print`, `comment`, `raw`, `expr`, `break`, `continue`, `import`, `if`, `while`, `func`, `return`,
`raise`, `try`, `switch`, `assert`, `exit`, `group`.

**Handle naming** is shared: exec pins are `execIn`/`execOut`/`execOutThen`/`execOutElse`/
`execOutBody`/`execOutCatch`/`execOutFinally`; data pins are `in-<portId>` and `out-<portId>`.

### 2. Canvas (`src/App.tsx`, `src/nodes`, `src/components`)

`App.tsx` owns the React Flow instance, import/save wiring, the language-aware Convert box, and the
panels. `BlueprintNode` renders a node from its definition: flow pins, data pins, editable fields
(single-line, dropdown, or a multi-line code box for Raw Code) and exec-out labels. `GroupNode`
draws collapsible groups; grouped nodes are re-parented in the store. `SearchBar` sits above the canvas:
it keeps the query in the store, and `BlueprintNode` rings the nodes that match, so searching never
touches the graph or its undo history. The node tooltip is also rendered there: description first,
then the code shape from `nodeCode.ts` under a language label. The toolbar's **Sample** button opens
the preset menu that `store.loadPreset` fills the canvas from. `PreviewPanel` is a third grid column of
`.app`: it regenerates the graph in the selected target on every edit and target change, and is toggled
from the toolbar. `SourcePanel` uses the same column the other way round — it keeps a draft per target
and calls `graphFromSource` on **Refresh graph**, so typed code rebuilds the canvas. `HistoryPanel`
reads `history.ts` / `workspace.ts`, and `CommandPalette` lists every action App can perform, including
the presets and targets. The clipboard and find-and-replace live in the store so the keyboard, the
palette and the search bar all take the same path.

### 3. Code generation (`src/codegen`)

`generateCode(language, nodes, edges)` builds a generator from a factory table and calls
`generate()`. Every generator extends `BaseGenerator`, which owns the graph walk:

1. Find the Start node and walk `execOut` links, emitting statements in order.
2. Resolve data inputs on demand (`expr(nodeId)`), following `in-<port>` edges, with cycle
   detection and static type inference (`staticType`).
3. Recursively emit `if` / `while` / `try` / `func` bodies through their own exec pins.
4. Collect imports (`ctx.use`) and verbatim directives (`Import` node) for the file header.
5. Record a warning for every construct the target cannot express — a node that is skipped always
   leaves a message naming it.
6. `wrap(mainLines, funcLines)` assembles the final file for that language.

Language-specific behaviour lives in the subclass: `python.ts`, `web.ts` (JavaScript and TypeScript),
`ruby.ts`, `dart.ts`, `powershell.ts`, `swift.ts`, `pascal.ts`, `c.ts` (C and Cilk), `php.ts`,
`bash.ts`, `css.ts`, `lua.ts`, `perl.ts`, `sql.ts`, `hlsl.ts`, `rpg.ts`, `lean.ts`, `julia.ts`,
`asm.ts`, and `clike.ts`, which is one engine configured per target (C++, C#, Go, Rust, Java) through
a `Cfg` object. The base
class exposes hooks a target overrides when it needs its own shape: `tryHeader`, `catchHeader`,
`finallyHeader`, `finallyGuard` (C++ scope guard), `tryBlock` (Go `defer`/`recover`, Rust
`catch_unwind`), `catchAllHeader`, `objectLiteral`, `stmtRaise`, `stmtSetItem`,
`defaultReturn`/`defaultReturnWhenReturned`.

List output is one rule shared by every target: `listElementType(raw)` reads a literal's items (all
numbers is a number list, all quoted strings is a text list), `stmtDeclare(name, value, type, element)`
passes that element type on for Java's `List<String>`, and each target prints through its own helper
(`studioList`, `StudioList`, `studio_list`, `studio_item`) so a list reads exactly as Python prints it.

### 4. Import (`src/import`)

```
source text
   │  detectLanguage(name, text)
   ▼
parseSourceAsync  ── Python ──→ CPython ast via window.studio.pythonAst (scripts/ast_parser.py)
   │                           └ fallback: parsePython (indentation parser)
   └─ C-family ───────────────→ parseCLike (tokenizer + statement parser)
   ▼
Stmt[] / Expr[]      (language-neutral statement & expression model)
   │  graphFromSource → toGraph.Builder
   ▼
nodes + edges        (layout: ROW 190, BRANCH_DX 360, EXPR_DX 340, main column 60, functions 1400)
```

- `parse.ts` holds the tokenizer, the shared expression parser, the Python indentation parser and the
  C-like parser. It also exposes `detectLanguage`.
- `pythonAst.ts` converts CPython's tree: comprehensions are rewritten into loops, loops are lowered,
  calls map onto studio operations only when the argument count matches the node, and everything else
  is either modelled exactly (dict writes, tuple unpacking, `enumerate`, `with`) or kept as source.
- `sql.ts` parses PL/pgSQL: the `DO` block, `DECLARE` sections, `CREATE FUNCTION`, control flow,
  exception handlers and the statements it can model; plain `SELECT`/DDL stays as source and is
  written before the block.
- `lower.ts` is the shared loop lowering: counted loops (`for i in range`) and list loops become a
  counter plus a `While`, with the bump placed so `continue` cannot skip it.
- `ops.ts` maps call names (`strip`, `append`, `sorted`, …) onto built-in ids. Both importers and the
  graph builder use it, so "does the canvas support this call?" has one answer.
- `toGraph.ts` walks the statements and emits nodes: it wires exec pins, places expressions to the
  left, nests branches in columns, keeps functions in their own column, and collects warnings.

### 5. Desktop bridge (`electron`)

The renderer is sandboxed (`contextIsolation: true`, `nodeIntegration: false`). `preload.cjs` exposes
exactly six functions on `window.studio`, plus an `isDesktop` flag the renderer uses to hide desktop-only
actions:

| Renderer call | IPC channel | Main-process work |
|---|---|---|
| `pythonAst(source)` | `studio:parse-python` | Finds a real CPython, runs `scripts/ast_parser.py -` with the source on stdin, returns the JSON tree. |
| `saveFile(options)` | `studio:save-file` | Native save dialog, writes UTF-8 text. |
| `openFile(options)` | `studio:open-file` | Native open dialog, returns `{ name, path, content }`. |
| `run(request)` | `studio:run` | Writes the program to a temp folder, compiles/runs it with the real toolchain, returns exit code, stdout, stderr, duration and a hint when a tool is missing. |
| `checkSyntax(request)` | `studio:check-syntax` | Writes the generated file to a temp folder and compiles/parses it without running it; returns `checked`, compiler output, duration and a hint. SQL and non-Linux assembly return `checked: false`. |
| `toolchains()` | `studio:toolchains` | Probes `python`/`py`, `g++`/`clang++`, `dotnet`, `go`, `rustc`, `javac`+`java`, `psql`, `gcc`. |

`app.setName("DimensionalCoder")` keeps the window and user-data folder named consistently.

### 6. API docs (`src/docs/api.ts`)

Per-language reference entries (core syntax plus one entry per built-in, with native signatures and
snippets) rendered by `DocsPanel`. It shares the built-in catalog with the generators, so a new
built-in shows up in the Documentation panel automatically. The per-target chapters live in
`src/docs/extra/` (one module per language family), and `src/docs/libraryNotes.ts` holds the teaching
note for each library group and package.

## Data flow at a glance

```
        ┌───────────── import ─────────────┐
source ─┤                                   ├─→ Stmt/Expr ─→ nodes + edges
        └────────── CPython / tokens ───────┘

nodes + edges ─┬─ validateGraph → diagnostics (Problems panel)
               ├─ generateCode(target) → code + warnings (Code panel, Run)
               ├─ Check syntax → compiler/parser output (Problems panel, no run)
               ├─ recordHistory → local versions (History panel, autosave)
               ├─ saveGraphAs → named graphs (History panel, Saved graphs)
               └─ serializeGraph → .json (Save, then Open)

code typed in SourcePanel ─→ graphFromSource → nodes + edges
```

## Design rules

1. **Never silently drop source.** If a construct has no node, the importer keeps it as a Raw Code
   node; if a target cannot emit a node, the generator warns instead of writing something wrong.
2. **One catalog.** Nodes, built-ins, palette entries, docs and API names all come from
   `registry.ts` / `builtins.ts`. Adding a node there adds it everywhere.
3. **Type honesty.** Pin types (`any`, `number`, `string`, `boolean`, `list`, `object`) drive static
   type inference, which in turn drives Java generics, Go slices, Rust `Vec<i64>`, C++ print helpers
   and SQL casts.
4. **Targets are explicit.** A node declares the languages it supports; the palette hides the rest and
   validation reports a mismatch instead of generating broken code.
