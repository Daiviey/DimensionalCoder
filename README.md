# DimensionalCoder

**DimensionalCoder** is a desktop, Blueprint-style visual programming studio. You build a program by
wiring nodes on a canvas, and DimensionalCoder writes the source code for **twenty-eight targets** from
the same graph — and can run most of them for you.

It is a two-way tool:

- **Graph → code.** One canvas, twenty-eight outputs: Python, C++17, C# (.NET), Go, Rust, Java (JDK 8+),
  JavaScript (Node ES modules), TypeScript, PHP 8, Ruby 3, Dart 3, Swift 5, PowerShell 7, Bash 5,
  Free Pascal, C11, Cilk, Zig, Lisp, Lua 5.3+, Perl 5, PostgreSQL PL/pgSQL, HLSL (pixel shader), ILE RPG
  (free-form), Lean 4, Julia 1.x, CSS and Linux x86-64 assembly.
- **Code → graph.** Open a real source file in any of the twenty-eight targets and DimensionalCoder
  rebuilds it as nodes — statements, expressions, functions, loops, try/except, dictionary writes, tuple
  unpacking and library calls included. Anything the canvas cannot model is kept in an editable
  **Raw Code** node, never silently dropped, so the file still regenerates and still runs. Fidelity
  varies: Lua, Perl, Julia and Pascal round-trip their own tour **byte for byte**, the C-like targets
  rebuild most statements and links, and targets with no statement model (Assembly, HLSL, RPG, Lean,
  CSS) keep the file as Raw Code without pins. `npm run check:import` measures that gap for every target.

---

## Contents

- [Highlights](#highlights)
- [Requirements](#requirements)
- [Quick start](#quick-start)
- [The workspace](#the-workspace)
- [Target languages](#target-languages)
- [Importing source code](#importing-source-code)
- [Raw Code and Convert](#raw-code-and-convert)
- [Saving and loading](#saving-and-loading)
- [Project layout](#project-layout)
- [Documentation](#documentation)
- [Scripts](#scripts)
- [Troubleshooting](#troubleshooting)
- [Licence](#licence)

---

## Highlights

| | |
|---|---|
| **One graph, twenty-eight targets** | Switch the Target dropdown and every node is re-emitted in that language. Node availability follows the target: a node the language cannot express is hidden from the palette and reported if it is already on the canvas. |
| **Real compilers, not templates** | Every generator is hand-written against the target's own runtime rules — `std::vector<int>` and helpers for C++, `List<long>` and `studioMap` for Java, `HashMap<String, String>` for Rust, `jsonb` for SQL, syscall-only assembly. The generated programs are compiled and run during development. |
| **Faithful importer** | Python is parsed by CPython itself (`ast` + `tokenize`); Lua, Perl, Julia and Pascal by their own statement grammars, which understand `end`-closed blocks, sigils and `sub` bodies; C-family and other brace languages by a token parser that understands declarations, loops, `try`/`catch`, `throw`/`panic` and template types. `npm run check:import` generates each target's tour, imports it and regenerates it: four targets are byte-identical, 59.8% of lines survive on average, and the report names the lines that did not. |
| **Runs your program** | The **Run** button in the code panel writes the program to a temporary folder, invokes the real toolchain, and shows exit code, stdout and stderr. |
| **Type code in** | The **Code** panel is an editor for the selected target: type or paste a program and press **Refresh graph** to rebuild the canvas from it. It uses the same importer as **Open**, keeps a separate draft for every target, and reports every construct it could only keep as a Raw Code node. |
| **Nothing lost** | A version is recorded a couple of seconds after every change: **History** restores any of the last 40, and saves named graphs on this computer. No file dialog needed. |
| **Problems panel** | Structural checks (missing Start, unreachable nodes, duplicate declarations, value loops), the generator's per-target warnings, and a **Check syntax** action that compiles or parses the generated target — no run. Graph diagnostics link back to their node. |
| **Self-documenting** | The **API Docs** panel is generated from the same tables the palette and generators use, so it always matches the code you get. Every node's tooltip ends with the code it writes, in the target you have selected. The **Import** node also has a library catalog: every entry is selectable, the target's own import line is written when it has one, and entries this target cannot import are marked in the picker. Standard libraries plus common packages such as NumPy, pandas, YAML, CSV, Pillow, SQLAlchemy, Flask, fmt, Newtonsoft.Json, Gin, Serde, Jackson, GoogleTest, Cobra, Axum, Gson, LuaSocket, DBI and pgvector, plus audio, MIDI and keyboard input, Bluetooth LE, serial and GPIO hardware, kernel and system calls, binary data and bit flags, statistics, calculus, FFTs, units and 2D/3D physics. External packages are flagged in **Problems** with the install command, including when a qualified call such as `np.mean` or `fmt::format` uses the package without an Import node. |
| **Watch the logic run** | **Simulate** pulses the nodes and wires in the order the program executes them — If/While/For Each decide their branch from the values on the data wires, loops repeat, called functions are stepped into — at a pace you can follow. Escape stops it, and the canvas is never modified. |
| **Find, tidy, read** | A search bar above the canvas rings every node whose name, value or type matches, and replaces text across node values; **Organize** lays the graph out from its wires, in execution order, with nothing overlapping; **Preview** shows the whole script beside the canvas, regenerated as you edit. `Ctrl+C`/`X`/`V` copy, cut and paste a selection with its links, `Ctrl+D` duplicates it, and `Ctrl+K` opens a command palette with every action, sample and target. |
| **Guided starting points** | **Sample** opens 22 building-block graphs — a first variable, comparisons, loops that count up, down, stop or skip, list and text handling, functions with and without a loop inside, and try/catch — plus 146 reference examples and a **full tour for every target** that imports every library that target has and then walks values, decisions, loops, functions, text, collections and errors. Each is wired the way the generators expect and prints something you can check. |
| **Same output everywhere** | A list prints the way Python prints it, `[1, 2, 3]` and `['red', 'green']`, in every target that has lists: Python, C++, C#, Go, Rust, Java, JavaScript, TypeScript, PHP, Ruby, Dart, PowerShell, Bash, Swift, Pascal, C, Cilk, Lisp, Lua, Perl and Julia. Booleans are the one deliberate difference (`True` in Python, C# and PHP's formatter; `true` in most; `T`/`NIL` in Lisp; `1` in Perl, Bash and C, which have no boolean type). CSS has no output stream: it writes a theme layer of custom properties instead. |

---

## Requirements

- **Node.js 18+** and npm (for development and packaging).
- **Electron** is installed as a dev dependency; no separate install needed.

Optional, only for the languages you want to **Run** (DimensionalCoder detects them at startup):

| Toolchain | Commands looked for | Notes |
|---|---|---|
| Python 3 | `python`, `py` | The Microsoft Store *alias* is ignored; a real install is required. |
| C++ | `g++` or `clang++` | MinGW-w64 or LLVM. On Windows the folder holding `g++.exe` (for example `C:\msys64\mingw64\bin`) must be on `PATH`. |
| C# | `dotnet` | Any modern .NET SDK. |
| Go | `go` | Any recent Go. |
| Rust | `rustc` | `rustup` install works. |
| Java | `javac` + `java` | JDK 8 or newer. |
| Lua | `lua` (or `%LOCALAPPDATA%\Programs\Lua\bin\lua.exe`) | Lua 5.3+; `winget install DEVCOM.Lua` installs 5.4. |
| Perl | `perl` | Any Perl 5; the numeric helpers use core `POSIX`. |
| PostgreSQL | `psql` | Needs `DATABASE_URL` (see [Running SQL](#running-sql)). |
| Assembly | `gcc` | Linux only; the target is Linux x86-64. |
| JavaScript | `node` | Node 18+; the generated file is an ES module (`main.mjs`). |
| TypeScript | `tsc` (via `npx`) | Check with `npx tsc --noEmit` next to `main.ts`; the panel does not bundle a compiler. |
| PHP | `php` | PHP 8.0+; the generated file uses `mixed`, `str_contains` and `array_is_list`. |
| CSS | — | Nothing to run: the browser applies the stylesheet. |
| Ruby | `ruby` | Ruby 3; the generated file has no gem dependencies beyond the ones it imports. |
| Dart | `dart` | Dart 3 SDK; `dart run main.dart`. |
| PowerShell | `pwsh` | PowerShell 7 (Windows PowerShell 5.1 is not enough). |
| Bash | `bash` | Bash 5; the generated script is integer-only. |
| RPG | — | ILE RPG is compiled by IBM i itself or by a cross-compiler, so there is no local toolchain: Run says so, and Check syntax runs a 28-rule review of the generated member and calls it a review, not a compile. |
| Lean 4 | `lean` | Install with elan (`elan install leanprover/lean4:stable`). Check syntax runs `lean main.lean`, which typechecks; Run runs `lean --run main.lean`, which executes. Both find Lean in `~/.elan/bin` when it is not on PATH. |
| Swift | `swift` | Swift 5 toolchain; `swift main.swift` runs one file, and Check syntax is `swiftc -typecheck`. |
| Pascal | `fpc` | Free Pascal; `fpc main.pas`. |
| C | `cc`, `gcc` or `clang` | C11; the same compiler also assembles the Assembly target's `main.s` on Linux. |
| Cilk | `gcc` with Cilk Plus | GCC 5–7 with `-fcilkplus`, or Intel's compiler; modern GCC dropped the flag, so the file is ordinary C apart from `cilk_for`. |
| Zig | `zig` | Zig 0.11+; `zig run main.zig`, and Check syntax is `zig ast-check`. |
| Lisp | `sbcl` | Steel Bank Common Lisp; `sbcl --script main.lisp`. |
| Julia | `julia` | Julia 1.x; `julia main.jl`, and Check syntax parses the file with `Meta.parseall`. |
| HLSL | `fxc` | Ships with the Windows SDK; Check syntax compiles `ps_5_0`. A shader has no program to run. |

The code panel's **Run** button explains exactly what is missing when a toolchain is not found.

---

## Quick start

```bash
# from this folder
npm install          # or: npm ci   (installs exactly the locked versions)
npm run dev          # renderer dev server at http://localhost:5180
npm start            # build, then open the desktop window (Electron)
```

Build a distributable/portable app:

```bash
npm run build        # all checks, typecheck, production bundle into dist/
npm run build:exe    # portable Windows executable in release/DimensionalCoder.exe
```

---

## The workspace

```
┌───────────────┬──────────────────────────────────────┬──────────────┐
│   Palette     │ Toolbar: Target · Undo · Organize ·… │  Preview     │
│  (search +    ├──────────────────────────────────────┤  (optional)  │
│   node list)  │ Search: [ by name, value or type ]   │  main.*      │
│               ├──────────────────────────────────────┤  live,       │
│               │        Canvas (node graph)           │  scrollable  │
└───────────────┴──────────────────────────────────────┴──────────────┘
```

**Palette (left).** Every node the current target can express, grouped by domain, with a search box.
Click a node to drop it in the middle of the canvas, or drag it to a spot.

**Toolbar.** Target language, node/link counts, Undo/Redo, Problems, **Organize**, **Simulate**,
Group/Ungroup, Delete, API Docs, Save, **History**, Open, **Sample** (a menu of presets), Clear,
**Code** (the editor), **Preview** (the side panel) and **Generate Code**.

**Sample presets.** The Sample menu replaces the canvas with a working graph. Every preset is wired the
way the generators expect, compiles and runs in the targets it fits, prints output you can compare with
another target, and is a single undo step. The menu scrolls; between them the presets cover:

- **Basics** — Variable and arithmetic, Hello world, Even or odd, Grade a score, In range?, Clean up text.
- **Control flow** — If / else on a value, Counted loop, Sum 1 to 5, Countdown, Stop a loop early,
  Skip an iteration, Nested loops, Try / catch.
- **Data and text** — List and its length, Average of a list, Sort and reverse a list, Text list and its
  length, Build text in a loop, Walk a list.
- **Functions** — Function with parameters, Function with a loop inside.
- **Reference examples** — 146 small, standalone graphs in the menu under *Examples*, so a reader can
  open just the piece they need instead of scrolling a whole tour: `values`, `decisions`, `loops`,
  `functions` and `text` for every statement target, `text-tools` for the targets with a string library,
  `switching` where a Switch node exists, and `values`/`decisions`/`loops` for HLSL. CSS, SQL and
  Assembly have no statement model these fit, so they ship the structural tour only. The long tours
  stay as the guided overview.
- **Language tours** — one long graph for each of the 28 targets (Python, C++, C#, Go, Rust, Java,
  JavaScript, TypeScript, PHP, Ruby, Dart, Swift, PowerShell, Bash, Pascal, C, Cilk, Zig, Lisp, Lua,
  Perl, SQL, HLSL, RPG, Lean, Julia, a stylesheet tour for CSS and an assembly tour), in the menu after
  the building blocks. Loading a tour also switches the Target. Each one starts with an Import node for
  every library in the catalog that target can use — Python 49, C++ 45, C# 47, Go 47, Rust 51, Java 48,
  JavaScript and TypeScript 30 each, PHP 15, Ruby 12, Dart 10, PowerShell 8, Bash 1, Swift 4, Pascal 4,
  C 5, Cilk 6, Zig 2, Lisp 2, Lua 28, Perl 35, SQL 4, CSS 4, Julia 12, and none for HLSL, RPG, Lean or
  Assembly (those targets have no Import node or no catalog line) — then walks arithmetic, decisions at
  three depths, `while`/`continue`/`break`, nested loops, functions with a loop inside, text, lists and
  try/catch, with a teaching note per package and per group. Problem warnings for the external packages
  name their install commands.

**Search bar.** Above the canvas: every word you type must appear in a node's name, one of the values
it holds, or its type. Matching nodes get a yellow ring and the bar counts them; nothing in the graph
changes and the query is not saved with it.

**Organize.** Lays the graph out from its wires, not from where the nodes happened to sit:

- The main flow runs top to bottom in execution order; loop bodies follow their loop, If branches
  follow the If, and the join after them comes next.
- Value nodes sit in columns to the left of the node that consumes them, so data wires always run
  left-to-right and never cross back.
- A function and its body form their own block to the right of the main flow, one function per block,
  with that function's value nodes kept beside it.
- Unreachable nodes and Group boxes are collected below the blocks. Only positions change, and it is
  one undo step.

**Simulate.** Pulses each node and the wire that reached it in the order the program runs, a little
over one step a second. If takes its Then or Else branch from the values on the data wires, While
tests its condition each time round, For Each runs once per item, and a called function's body is
stepped into. A Try whose body raises runs its catch; a Try with a Finally but no catch runs the
cleanup and then ends the run. The canvas pans to keep the active node in view. **■ Stop**, the same
button, or `Escape` ends the run — it only reads the graph, so nothing is edited and no undo step is
added.

**Preview panel.** The **Preview** button opens a panel on the right with the entire graph written out
in the selected target, regenerated on every edit and whenever Target changes. Its header names the
target and the file it would be saved as (`main.py`, `main.go`, `Main.java`, …).

**Canvas.** White pins are *flow* (statement order); coloured pins are *values*. A flow pin connects
only to a flow pin, and a value pin only to a value pin. Each input accepts one link; starting a new
one replaces it. Value links cannot form a loop. Hover any node for its description, which ends with
the code shape that node writes in the selected target.

**Code panel (Generate Code).** Tabs for all twenty-eight targets, with warnings per target, plus Copy,
Save file, Export all, and **Run**.

**Code editor (Code).** A panel beside the canvas, shaped like **Preview** but the other way round:
type the program yourself and press **Refresh graph** (or `Ctrl+Enter`). The same importer as **Open**
runs, the canvas is replaced with the graph it describes, and the panel reports the statement and node
counts plus every construct that became a Raw Code node. **Use graph's code** fills the editor with
the current graph's output; each target keeps its own draft, so switching Target does not throw away
your Python while you look at Go. Every target's text can be rebuilt; fidelity differs. Lua, Perl, Julia
and Pascal return byte for byte, Python and the brace languages rebuild most pins, and Assembly, HLSL,
RPG, Lean and CSS keep the text as Raw Code because their constructs have no nodes — the panel reports
which, instead of failing.

**History.** Autosave writes a snapshot into a local version list shortly after every change. The
panel lists the newest 40 with their time, target and node count: **Restore** replaces the canvas with
one (the graph being replaced is snapshotted first), **Delete** drops it, and **Snapshot now** records
the current graph explicitly. Its **Saved graphs** tab keeps named graphs on this computer — save the
one you are working on, reopen it later, or delete it. Nothing leaves the machine.

**Command palette (`Ctrl+K`, or `⌘K` beside the search box).** Every action in one searchable list:
save and open, the panels, Organize, Simulate, fit and frame, clipboard, every Sample and every Target.
Arrow keys move, Enter runs, Escape closes.

**Clipboard and replace.** `Ctrl+C` / `Ctrl+X` / `Ctrl+V` copy, cut and paste the selected nodes with
the links between them; `Ctrl+D` duplicates in place; `Ctrl+A` selects everything; pasting keeps
selecting what it pasted so it can be moved or organized straight away. The **⇄** button beside the
search box opens a replace row that rewrites text in node values, names and comments — the node's type,
operator and library are left alone — and reports how many matches changed.

**Problems panel.** Structural and generator diagnostics, plus **Check syntax**. The check uses the
active target's real compiler or parser — `py_compile`, `g++ -fsyntax-only`, `dotnet build`, `go build`,
`rustc --emit=metadata`, `javac`, `node --check`, `php -l`, `ruby -c`, `dart analyze`, `bash -n`, the
PowerShell parser, `swiftc -typecheck`, `fpc`, `cc -fsyntax-only`, `zig ast-check`, SBCL's reader,
`luac -p` (or `loadfile`), `perl -c`, `fxc` for HLSL, `lean main.lean`, Julia's `Meta.parseall` and,
for RPG, the 28-rule review — and reports its output without running the program. TypeScript and CSS
have no single-file checker here, SQL needs a live PostgreSQL server and assembly needs Linux, so
those explain why they were not checked. Clicking a problem centres its node.

**API Docs panel.** The reference for the selected target: language syntax, built-in node operations and
the library catalog behind the Import node — standard libraries plus specialized packages for application
code, audio and MIDI, Bluetooth and serial hardware, systems programming, mathematics and calculus,
physics and the sciences. Every entry is listed on every target; the ones that target has no line for
are marked, so assembly shows the catalog but imports nothing.

Keyboard: `Ctrl+S` save, `Ctrl+Z` undo, `Ctrl+Shift+Z` / `Ctrl+Y` redo, `Ctrl+K` command palette,
`Ctrl+C` / `Ctrl+X` / `Ctrl+V` / `Ctrl+D` / `Ctrl+A` clipboard and selection, `Ctrl+Enter` refresh the
graph from the code editor, `F` fit the graph, `Delete` remove the selection, `Escape` stop a running
**Simulate** or close the palette.

---

## Target languages

| Target | File | How it runs | Model |
|---|---|---|---|
| Python | `main.py` | `python main.py` | Untyped values, `dict` objects, `list` lists, real `try`/`except`/`finally`. |
| C++ | `main.cpp` | `g++ -std=c++17 main.cpp -o main` | `long long`, `std::string`, `std::vector<int>`, `std::map<std::string, std::string>`; `finally` becomes a scope guard. |
| C# | `Program.cs` | `dotnet run` | `long`, `string`, `List<int>`, `Dictionary<string, string>`; helper class methods. |
| Go | `main.go` | `go run main.go` | `int`, `string`, `[]int`, `map[string]string`; `try` is a closure with `defer`/`recover`. |
| Rust | `main.rs` | `rustc main.rs` | `i64`, `String`, `Vec<i64>`, `HashMap<String, String>`; `try` uses `catch_unwind`. |
| Java | `Main.java` | `javac Main.java && java Main` | `long`, `String`, `ArrayList<Long>`, `Map<String, String>`; maps write with `put`, lists with `set`. |
| JavaScript | `main.mjs` | `node main.mjs` (Node 18+) | `number`, `string`, `boolean`, arrays and plain objects; Python's `%` through `studioMod`, list and record printing through `studioShow`. |
| TypeScript | `main.ts` | `npx tsc main.ts --target es2022 --module es2022 && node main.js` | JavaScript's runtime, with function signatures annotated from the graph's port types. |
| PHP | `index.php` | `php index.php` (PHP 8.0+) | `int`/`float`/`string`/`bool`, arrays for lists and records; `catch (Throwable $e)`, printing through `dc_show`. |
| Ruby | `main.rb` | `ruby main.rb` | Integers, floats, strings, arrays, hashes; `begin`/`rescue`/`ensure`, printing through `studio_show`. |
| Dart | `main.dart` | `dart run main.dart` (Dart 3) | `dynamic` values with `List` and `Map<String, dynamic>`; `studioShow`, `studioMod`. |
| PowerShell | `main.ps1` | `pwsh main.ps1` (PowerShell 7) | Numbers, strings, `$true`/`$false`, arrays, hashtables; `-eq`-style operators, `StudioShow`, `StudioMod`. |
| Bash | `main.sh` | `bash main.sh` | Whole numbers, text and whitespace-separated lists; integer-only arithmetic; a Print inside a called function is captured by its command substitution. |
| Swift | `main.swift` | `swift main.swift` | `Int`, `Double`, `String`, `Bool`, arrays, dictionaries; `do`/`catch` with `StudioError`. |
| Pascal | `main.pas` | `fpc main.pas` (Free Pascal) | `Double` for numbers, text, `Boolean` and `TStringArray` lists; declarations hoisted into `var`, `try … except` with no exception object. |
| C | `main.c` | `cc -std=c11 main.c -o main` | `long long`, `const char *`, `int` for booleans and whole-number lists (`studio_list`); no records or exceptions. |
| Cilk | `main.cilk.c` | `cc -fcilkplus main.cilk.c -o main` | C plus `cilk_for` for a counted loop with step 1. |
| Zig | `main.zig` | `zig run main.zig` (Zig 0.11+) | `i64`, `[]const u8`, `bool`; `studioMod`, `studioConcat`; no lists, records or exceptions. |
| Lisp | `main.lisp` | `sbcl --script main.lisp` | Exact numbers, strings, `t`/`nil` and proper lists (`list`, `dolist`); no records or exceptions. |
| Lua | `main.lua` | `lua main.lua` (Lua 5.3+) | Tables for lists and objects with 1-based list indexes, `pcall` for `try`, `goto` for `continue`, helpers such as `dc_show` and `dc_div`. |
| Perl | `main.pl` | `perl main.pl` | Scalars, arrays and hashes with sigils taken from the graph's types, `eval`/`die` for `try`/`raise`, `eq`/`ne` for text comparisons, `POSIX` for floor/ceil. |
| SQL | `main.sql` | `psql -f main.sql` | PL/pgSQL `DO` block; `bigint`, `text`, arrays, `jsonb`; outputs via `RAISE NOTICE`. |
| HLSL | `main.hlsl` | `fxc -T ps_5_0 -E main main.hlsl` (found in the Windows SDK); Check syntax compiles it, Run has no shader to draw | `float` and `bool` only; one pixel-shader entry (`float4 main(float2 uv : TEXCOORD0) : SV_Target`) that accumulates into `color` and returns it — no Print, lists, records, text, errors or packages. |
| RPG | `main.rpgle` | IBM i (`CRTBNDRPG`) or an RPGLE cross-compiler; no local compiler here | Free-form `**free` member: `dcl-s` declarations at the top of their scope (program or subprocedure), `dsply` for output, `if`/`dow`/`for` with `endif`/`enddo`/`endfor` and `leave`/`iter`, `dcl-proc` subprocedures with `dcl-pr` prototypes — no lists, records, exceptions, for-each or packages. |
| Lean 4 | `main.lean` | `lean main.lean` (typecheck) or `lean --run main.lean` (execute) | One `def main : IO Unit := do` block, `let mut` locals, `if … then … else`, `while … do`, `for i in [0:3] do`, pure functions as `Id.run do`; no records, mutable fields, exceptions or context managers. |
| Julia | `main.jl` | `julia main.jl` (Julia 1.x) | `Int`, `Float64`, `String`, `Bool`, `Vector`, `Dict{String, Any}`; `try`/`catch`/`finally`, and `studio_` helpers that translate the canvas' 0-based positions to Julia's 1-based ones. |
| CSS | `styles.css` | Nothing to run — link it (`<link rel="stylesheet">`) or `@import` it | A theme layer: Declare writes `--name` in `:root`, Get Variable reads `var(--name)`, and a stylesheet has no statements. |
| Assembly | `main.s` | `gcc -nostdlib main.s -o main` (Linux) | Integer registers and syscalls only — no strings, lists, objects, exceptions or allocator. |

Details, helper functions and per-language limits: [docs/languages.md](docs/languages.md).

A list literal takes its element type from its own items, so `["red", "green"]` becomes `List<string>`,
`[]string`, `Vec<String>`, `std::vector<std::string>` or `List<String>` and prints as `['red', 'green']` in
every target that has lists — Lua and Perl print them through `dc_show`, C through `studio_print_list`,
and Pascal, Lisp and Bash hold them in their own list value. SQL prints arrays through
`RAISE NOTICE` in PL/pgSQL's own format, and Zig and Assembly have no lists at all.

### Running SQL

The SQL runner needs a connection string:

```bash
# Windows (persists for the session)
set DATABASE_URL=postgresql://postgres:secret@127.0.0.1:5432/studio
# macOS / Linux
export DATABASE_URL=postgresql://postgres:secret@127.0.0.1:5432/studio
```

`STUDIO_DATABASE_URL` is accepted as an alternative. Then start DimensionalCoder from that shell so it
inherits the variable. Without it the Run button explains what to set instead of failing silently.

### Automated app checks

`npm run app:verify -- --check` starts the app on a throwaway profile and drives the same preload bridge
the buttons use — toolchain detection, Check syntax and Run — asserting the answers and exiting non-zero
when one is wrong. It needs no exported variables; it sets the one below for its child process. A hung
app fails the command rather than waiting: the run has a three-minute watchdog (`-- --timeout=<ms>` to
change it) and an app that exits early is reported as a failure, not as success.

The Run button asks for confirmation before its first execution of generated code, and a script cannot
answer that dialog. For this check only, the script starts the app with `DIMENSIONAL_CODER_TRUST_RUN=1`,
which skips the prompt exactly as ticking **Trust code execution for this session** does. It exists for
automated app checks and nothing else: do not set it for a normal launch, because it removes the warning
that stands between an untrusted graph or imported file and your account.

---

## Importing source code

**Open** accepts a saved graph (`.json`) or a source file:

| Extension | Parser |
|---|---|
| `.py` | CPython `ast` (exact grammar, comments preserved). Falls back to the built-in indentation parser if Python is not installed. |
| `.lua` `.pl` `.pm` `.jl` `.pas` `.pp` | Dedicated statement grammars in `src/import/blocks.ts` (`parseLua`, `parsePerl`, `parseJulia`, `parsePascal`). They split one line into several statements at bracket depth zero, read `if`/`elseif`/`end`, `begin`/`end`, `sub … { … }` and `try`/`catch`, and skip the `dc_*`/`studio_*` runtime helpers. These four round-trip their own tour byte for byte. |
| `.sql` | PL/pgSQL parser: `DO` blocks, functions, declarations, control flow and exception handlers. Plain `SELECT`/DDL statements are kept as Raw Code and written before the block. |
| `.cpp` `.cc` `.cxx` `.hpp` `.h` `.cs` `.go` `.rs` `.java` | Built-in token parser with per-language handling for declarations, `try`/`catch`, `throw`/`panic!`, ranges, `do…while`, switch, templates. |
| `.js` `.mjs` `.ts` `.php` `.rb` `.dart` `.ps1` `.sh` `.c` `.zig` `.lisp` `.lsp` `.swift` `.hlsl` `.css` `.rpgle` `.lean` | The same token parser, or the language's own block structure where it differs. Fidelity varies; anything without a pin stays in a Raw Code node. |
| `.s` `.asm` | No structural importer: the file arrives as one Raw Code node, editable and regenerable, with no pins. |

After an import a report lists every statement that was mapped and every warning, in plain language.
See [docs/importing.md](docs/importing.md) for the construct-by-construct mapping and the known limits.

---

## Raw Code and Convert

A **Raw Code** node holds source that the canvas has no node for. It shows the code in an editable,
monospaced box on the node, and emits it verbatim for Python (other targets copy it too, adding the
statement terminator where the language needs one).

Select exactly one node and a **Convert node** box appears at the bottom-left of the canvas. Pick any
type the current target supports and the node becomes that type: shared text (a name, a comment, raw
source) is carried over, and links the new type cannot hold are removed. This is the manual escape
hatch — for example turning an imported Raw Code node into a Function Call once you know what it is.

---

## Saving and loading

**Save** writes JSON in the graph format:

```json
{
  "format": "dimensional-coder-graph",
  "version": 1,
  "language": "python",
  "nodes": [{ "id": "…", "type": "blueprint", "position": { "x": 0, "y": 0 },
              "data": { "definitionId": "math.add", "label": "Add", "op": "+" } }],
  "edges": [{ "id": "…", "source": "…", "sourceHandle": "out-result",
              "target": "…", "targetHandle": "in-a" }]
}
```

Graphs saved by the app's earlier name (`visual-code-studio-graph`) still open. Unknown node types
are skipped with a warning rather than corrupting the canvas. The current graph and selected target
are also remembered between launches.

---

## Project layout

```
DimensionalCoder/
├── electron/
│   ├── main.cjs            Electron main process: window, file dialogs, toolchain runs, Python AST
│   └── preload.cjs         contextBridge: window.studio API
├── scripts/
│   ├── ast_parser.py       CPython ast + tokenize → JSON (used by the importer)
│   ├── generate-node-docs.ts  Regenerates docs/nodes.md from the node catalog
│   ├── codegen-test.ts     Emits a set of graphs for every target (verification harness)
│   ├── import-test.ts      Imports source files and regenerates code (round-trip harness)
│   ├── check-libraries.ts  Catalog contract check: imports, install commands and call hints
│   ├── check-import.ts     Generate→import→generate round trip and lines-kept report per target
│   ├── check-presets.ts    Every sample generates cleanly; every tour imports its full catalog
│   ├── check-generated.ts  Entry points, helper definitions and one tour per target
│   ├── check-rpg-rules.ts  Exercises all 28 RPG review rules
│   ├── check-coverage.ts   Per-target coverage matrix and recorded floors
│   ├── check-programs.ts   Runs each reference example and compares output with Python
│   ├── check-toolchains.ts Prints which run/check tools this machine has
│   └── verify-app.cjs      Drives the real Electron preload bridge (detection, check, run)
├── src/
│   ├── model/              Types, registry, built-ins (with the Lua/Perl/web/julia emitters), library
│   │                        catalog, store, presets, tours, reference examples, arrange, search,
│   │                        tooltip snippets, simulation, save/load, validation, change fingerprint,
│   │                        local history and saved graphs
│   ├── import/             Tokenizer, CPython and Lua/Perl/Julia/Pascal importers, statement blocks,
│   │                        AST→graph builder, loop lowering
│   ├── codegen/            Base generator plus python, clike (C++/C#/Go/Rust/Java), web
│   │                        (JavaScript/TypeScript), php, ruby, dart, powershell, bash, swift,
│   │                        pascal, c (C and Cilk), zig, lisp, css, lua, perl, sql, hlsl, rpg,
│   │                        lean, julia and asm modules
│   ├── components/         Palette, Toolbar, Search bar, Preview panel, Code editor, History,
│   │                        Command palette, Code panel, Problems, API docs
│   ├── docs/api.ts         Language/API reference content shown in the Docs panel
│   ├── nodes/              React Flow node renderers
│   └── App.tsx             Canvas, import/save wiring, Convert box
├── docs/                   Architecture, node reference, languages, importing, development and
│                            troubleshooting
├── index.html              Renderer entry (title: DimensionalCoder)
├── vite.config.ts          Bundler config
└── package.json            Scripts, dependencies, electron-builder config
```

---

## Documentation

| Document | What it covers |
|---|---|
| [docs/getting-started.md](docs/getting-started.md) | First graph, pin rules, panels, simulation, keyboard, a guided example. |
| [docs/architecture.md](docs/architecture.md) | Layers, data flow, generator lifecycle, IPC bridge, persistence, where to extend. |
| [docs/nodes.md](docs/nodes.md) | Complete node reference (generated from the registry) and the built-in library with per-target API names. |
| [docs/concepts.md](docs/concepts.md) | Software-engineering concept coverage: the nodes that model each concept, and the concepts recorded as not modelled. |
| [docs/languages.md](docs/languages.md) | Per-target code model, emitted helpers, runtime requirements and limits. |
| [docs/importing.md](docs/importing.md) | How source becomes a graph, construct mapping, warnings, remaining limits. |
| [docs/development.md](docs/development.md) | Dev loop, tests, adding nodes/built-ins/targets, packaging. |
| [docs/troubleshooting.md](docs/troubleshooting.md) | Toolchain detection, Run hints, simulation, import warnings, SQL setup. |

Regenerate the node reference after changing the catalog:

```bash
npm run docs:nodes
```

---

## Scripts

| Script | Purpose |
|---|---|
| `npm run dev` | Renderer dev server (Vite, `http://localhost:5180`) in a browser. |
| `npm run build` | Every check below, then `tsc --noEmit` and `vite build` into `dist/`. |
| `npm run typecheck` | TypeScript only. |
| `npm run preview` | Serve the production bundle from `dist/`. |
| `npm run electron` | Launch Electron against the last build in `dist/`. |
| `npm run start` | Build, then launch Electron. |
| `npm run app:verify` | Launch the window against a throwaway profile in a temp folder (deleted on exit), so a check cannot change your graph, autosaves or saved graphs. Extra arguments are passed to Electron. With `-- --check` it instead drives the real IPC bridge (toolchain detection, Check syntax, Run, and a rejected program) and exits non-zero on a wrong answer. |
| `npm run build:exe` | Build and package `release/DimensionalCoder.exe` (portable, Windows). |
| `npm run docs:nodes` | Regenerate `docs/nodes.md`. |
| `npm run check:libraries` | Validate the library catalog: unique ids, import lines, install commands and call hints. |
| `npm run check:concepts` | Validate the concept index (`src/model/concepts.ts`): every node belongs to a concept, every concept names its nodes or records a gap, and no node id is stale. `-- --write` regenerates [docs/concepts.md](docs/concepts.md). |
| `npm run check:import` | Report import fidelity: for each target, generate its tour, import the text back, regenerate and print byte-identical / lines kept. `--only <target>` measures one, `--detail <target>` shows the lines that did not survive. |
| `npm run check:presets` | Every sample generates without warnings, and every tour imports every library its target has. |
| `npm run check:generated` | Every preset/target program is non-empty, has its target's entry point, defines every `studio*` helper it calls, and each target owns exactly one tour. |
| `npm run check:rpg-rules` | Run the 28-rule RPG review over every generated member and require each rule to still fire on a sample that breaks it. |
| `npm run check:coverage` | Print the per-target coverage matrix and fail below the recorded floors (`scripts/coverage-floors.json`). `-- --update` records new floors after a deliberate improvement. |
| `npm run check:programs` | Generate the reference examples, run them with whatever toolchain is installed, and require the same output Python prints. Targets with no toolchain are skipped, never counted. |
| `npm run check:toolchains` | Print, per target, which run and check tools this machine actually has. |

---

## Troubleshooting

| Symptom | Fix |
|---|---|
| **Run** says a toolchain is missing | Install it and make sure the command is on `PATH`, then restart DimensionalCoder. Detection runs at startup. |
| Python import uses the fallback parser | Install a real CPython 3 (the Store alias does not count) and reopen the file. |
| **Refresh graph** finds nothing | The Code panel parses the selected **Target**, not the text's own language: choose Python before pasting Python. Lua, Perl and Assembly cannot be rebuilt at all. |
| A restore brought back the wrong graph | **History** snapshots the graph being replaced first, so the previous state is the entry directly above the one you restored. |
| SQL Run asks for a database | Set `DATABASE_URL` (or `STUDIO_DATABASE_URL`) and start the app from that shell. |
| Assembly Run refuses | The assembly target is Linux x86-64; run it on Linux or WSL. |
| A node is missing from the palette | That node has no emitter for the selected target — switch target or check [docs/nodes.md](docs/nodes.md). |
| Search rings nothing | Every word must appear in the node's name, a value it holds or its type; try a single word or check the target's spelling. |
| Organize moved a node you had placed | Organize rebuilds the layout from the wires and execution order, so manual spacing is replaced. A grouped node moves as one box with its children, and `Ctrl+Z` restores the previous positions. |
| **Simulate** does nothing | It needs a Start node; load a sample or add Start and try again. |
| **Simulate** ends at a Try's cleanup | That Try has a Finally but no Catch, so the raised error travels on after the cleanup. Add a Catch branch to keep the flow going. |
| The Preview panel is empty | It needs a Start node; until one is on the canvas there is nothing to write. |
| A statement became a Raw Code node | The construct has no node yet; edit the text or use Convert. [docs/importing.md](docs/importing.md) lists every such case. |

More: [docs/troubleshooting.md](docs/troubleshooting.md).

---

## Licence

MIT. See [LICENSE](LICENSE).
