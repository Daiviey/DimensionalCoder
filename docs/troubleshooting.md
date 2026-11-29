# Troubleshooting

## The Run button

Run writes the generated file into a fresh temporary folder, invokes the real toolchain and deletes
the folder afterwards. If a tool is missing you get a hint instead of a failed build:

| Language | Needs | Hint you will see |
|---|---|---|
| Python | `python` or `py` (a real install, not the Microsoft Store alias) | Install Python 3 and make sure `python` or `py` is on PATH. |
| C++ | `g++` or `clang++` | Install MinGW-w64 (g++) or LLVM (clang++). |
| C# | `dotnet` | dotnet must be on PATH; the SDK's major version decides the target framework. |
| Go | `go` | `go run` must work in a plain shell. |
| Rust | `rustc` | A rustup install is enough. |
| Java | `javac` and `java` | JDK 8+; the class is `Main`. |
| Lua | `lua`, or `%LOCALAPPDATA%\Programs\Lua\bin\lua.exe` | Install Lua 5.3+ (`winget install DEVCOM.Lua`); 5.3 is the floor because of `//` and the bitwise operators. |
| Perl | `perl` | Any Perl 5; `POSIX` is used for floor/ceil. |
| SQL | `psql` **and** `DATABASE_URL`/`STUDIO_DATABASE_URL` | Set the connection string and restart the app from that shell. |
| Assembly | Linux + `gcc` | The target is Linux x86-64; use Linux or WSL. |
| JavaScript | `node` | Node 18+; the generated file is an ES module (`main.mjs`). |
| TypeScript | `node` + `tsc` | Run compiles with `npx tsc` and runs the result; Check syntax needs a project's compiler options, so it explains that instead. |
| PHP | `php` | PHP 8.0+; the generated file uses `mixed`, `str_contains` and `array_is_list`. |
| Ruby | `ruby` | Ruby 3; no gems beyond the imports the file carries. |
| Dart | `dart` | Dart 3 SDK; `dart run main.dart`. |
| PowerShell | `pwsh` | PowerShell 7 (Windows PowerShell 5.1 is not enough). |
| Bash | `bash` | Bash 5; arithmetic is integer-only. |
| Swift | `swift` | Swift 5; `swift main.swift` runs a single file, and Check syntax is `swiftc -typecheck`. |
| Pascal | `fpc` | Free Pascal. |
| C | `cc`, `gcc` or `clang` | C11. |
| Cilk | `gcc` with Cilk Plus | GCC 5–7 with `-fcilkplus`, or Intel's compiler; without it the file is ordinary C apart from `cilk_for`. |
| Zig | `zig` | Zig 0.11+. |
| Lisp | `sbcl` | Steel Bank Common Lisp. |
| HLSL | `fxc` | Ships with the Windows SDK; Check syntax compiles `ps_5_0`, and Run has no shader to draw. |
| RPG | — | IBM i (`CRTBNDRPG`) or an RPGLE cross-compiler; Check syntax is a 28-rule review, not a compile. |
| Lean 4 | `lean` | Install with elan; Check syntax typechecks, and `lean --run` executes. |
| Julia | `julia` | Julia 1.x; Check syntax parses the file with `Meta.parseall` without running it. |
| CSS | — | Nothing to run: the browser applies the stylesheet. |

Toolchain detection runs when the app starts. If you install a compiler while the app is open, restart
it.

**The Microsoft Store Python trap.** On Windows a bare `python` is often an alias that opens the Store
instead of running anything. DimensionalCoder skips that alias, prefers a per-user install under
`%LOCALAPPDATA%\Programs\Python\Python3*`, and falls back to the `py` launcher. If Python-based import
keeps failing, check `py -3 --version` in a terminal.

## Simulation

- **Simulate does nothing.** It needs a Start node; load a sample or add one, then try again. The
  button shows the note instead of running.
- **Simulate ends at a Try's cleanup.** That Try has a Finally but no Catch, so the raised error keeps
  travelling after the cleanup, as it would in the source. Add a Catch branch to keep the flow going.
- **A run stops sooner than the program would.** Runs are capped at 80 loop iterations, 800 steps and
  8 nested calls so a runaway loop cannot hang the canvas; a node the simulator cannot evaluate
  (an unrecognised library call) counts as empty, which makes a condition false.

## Lua and Perl specifics

- **Lua `1 / 0` is `inf` in the language but an error in DimensionalCoder.** A Divide node goes through
  `dc_div`, so it raises like Python does and a Try catches it. Write a Raw Code node if you want the
  language's own infinity.
- **A Lua `continue` writes `goto continue`.** Graphs with a Continue node get each loop body wrapped in
  `do … end`, which keeps the label outside the scope of the body's locals — Lua rejects a jump into a
  local's scope.
- **Finally runs after the try in both targets.** Lua's `pcall` and Perl's `eval` have no block that runs
  on both paths, so the cleanup is emitted after the construct and the generator says so.
- **Perl prints text comparisons with `eq`.** The comparison node passes the operands' static types, so a
  text comparison is `eq`/`ne`; if a value's type is only known at run time, Perl's `==` compares it as a
  number.
- **Perl needs `use strict`.** The generated file declares every variable with `my`; a name typed with a
  `$` or `@` in the canvas is normalised, because the sigil comes from the graph's type.

## SQL specifics

- The generated script is a PL/pgSQL `DO` block; printed values appear as `NOTICE` lines, so use
  `psql -f main.sql` (the app already does) to see them.
- `finally` cleanup is emitted after the block, because PL/pgSQL has no `FINALLY` keyword.
- **Set Item** is not supported for SQL and reports a warning. Use a SQL-specific statement via a Raw
  Code node if you need `UPDATE`/`INSERT`-style behaviour in a script.
- `ON_ERROR_STOP=1` is passed, so the first error stops the script and comes back as stderr.

## Import problems

| Warning | Meaning | What to do |
|---|---|---|
| `"…" was kept as source: DimensionalCoder has no node for part of it.` | A construct has no node (see the list in [importing.md](importing.md)). | Read the Raw Code node, edit it, or Convert it to a node type you prefer. |
| `A Try node carries one handler` | Two or more `except` blocks (or `try … else`). | Split the try, or keep it raw. |
| `Only simple loop targets are modelled` | A loop target that is neither a name nor a tuple of names. | Rewrite as a plain loop before importing. |
| `takes N parameters; a Function node carries six` | Function has more parameters than the node has fields. | Split the function or use Raw Code. |
| `An object literal has N fields; an Object node holds 8` | Very wide dictionary literal. | Add the extra keys with Set Item after declaring the record. |
| `A with block became the value it opens plus its body` | The automatic close has no node. | Expected; keep the note in mind for file writes. |
| `A raise … from … has no equivalent here` | Only Python chains an exception to a cause. | Expected; the value alone is thrown, and Python keeps the cause on the Raise node's Cause pin. |

## Problems panel

| Message | Cause |
|---|---|
| `No Start node` | Nothing will be emitted; add a Start node. |
| `"X" is not reachable from Start` | Its exec input is not connected to the flow. |
| `Variable "x" is declared N times` | Declare the first one and assign the rest. |
| `The graph contains a value loop` | A value link feeds back on itself; delete one link. |
| `"X" is not supported by the selected target` | The node has no emitter for this language; switch target or replace it. |
| `The X library has no Y import line` | The Import node keeps a library id that this target cannot import; choose another library or use a Custom statement. |
| `The X library is an external dependency` | The graph uses a package outside the target's standard library, from an Import node, a qualified call such as `np.mean`, or a method receiver such as `pd`; run the install command in the warning before running the generated program. |
| Generated serial, GPIO, I2C, Bluetooth or audio code finds no device | Those catalog entries talk to the machine, not only to a library: the board, COM/tty port, adapter or sound device has to exist, be permitted for your user (Linux usually needs the `dialout` or `gpio` group) and be free. The install command in the reminder only adds the package. |
| A kernel module import does not compile | `<linux/module.h>` and Rust's `kernel` crate only build inside a kernel tree, against the running kernel's headers. Build with the kernel's own Makefile (or `rust/make`), not with plain `g++` or `rustc`. |
| `has nothing connected to "…"` | An input pin that the node needs is empty. |
| `Syntax check unavailable` | The active target's compiler/parser is not installed, or SQL needs a live PostgreSQL server / assembly needs Linux. Install the toolchain, or use Run for SQL in its real environment. |
| `Syntax check failed` | The generated code does not compile or parse. Read the compiler output in the panel; the graph or a Raw Code / library line is the usual cause. |

Click a diagnostic to centre its node.

**Check syntax** is a manual action in the Problems panel. It writes the generated target to a temporary
folder and runs the real syntax check without executing it: `py_compile`, `g++ -fsyntax-only`,
`dotnet build`, `go build`, `rustc --emit=metadata`, `javac`, `node --check`, `php -l`, `ruby -c`,
`dart analyze`, `bash -n`, the PowerShell parser, `swiftc -typecheck`, `fpc`, `cc -fsyntax-only`,
`zig ast-check`, SBCL's reader, `luac -p` (or `loadfile`), `perl -c`, `fxc -T ps_5_0` for HLSL,
`lean main.lean` and Julia's `Meta.parseall`. RPG has no local compiler, so it is reviewed against 28
documented rules and the result is labelled a review. TypeScript needs the project's compiler options
and CSS has no checker, so both say so; SQL is not parsed by a database just for a check, and the
Assembly target is Linux-only.

## Canvas and app

- **Samples overlap and open off-screen?** They should not: loading one tidies the graph once React
  Flow has measured the nodes and then frames the whole graph. If a canvas still looks cramped, press
  **Organize** or `F` (fit view).
- **Search rings nothing.** Every word you type has to appear in the node's name, in one of the values
  it holds, or in its type. One word at a time is easier; `×` clears the query, and loading another
  graph or preset clears it too.
- **Organize moved something you had placed.** Organize rebuilds the layout from the wires and
  execution order, so hand spacing is replaced. A group moves as one box and keeps its children;
  `Ctrl+Z` restores the previous positions.
- **The Preview panel is empty.** It shows generated code for the selected target, so it needs a Start
  node; the header's line count is 0 until there is something to write. The `×` (or the toolbar's
  **Preview** button) hides the panel.
- **Sample replaced my graph.** Every preset replaces the canvas, and the move is a single undo step:
  `Ctrl+Z` brings the previous graph back.
- **A tooltip ends with a line about the target.** That is the node's code shape: a target that cannot
  express the node says so instead of showing code that would not be emitted.
- **Convert node removed some links.** Convert keeps only the pins the new type has. Undo (`Ctrl+Z`)
  restores the previous graph if you change your mind.
- **The graph came back empty.** The last graph and target are restored from browser storage under the
  key `dimensional-coder`. If storage was cleared, use **Sample** to start again.
- **A very large graph is slow.** Each node renders as a React component; groups help, and switching to
  a target with fewer supported nodes reduces the palette work.
- **The window has no menu bar** by design (`autoHideMenuBar`, no application menu); every action is in
  the toolbar.

## Where things live

| Thing | Location |
|---|---|
| Saved graphs | Wherever you chose in the Save dialog (`*.json`). |
| Temporary run folders | The OS temp directory, named `dimensional-coder-XXXX`, removed after every run. Syntax checks use `dimensional-coder-syntax-XXXX` and are removed after checking. |
| App data (window state, storage) | Electron's per-user data folder for `DimensionalCoder`. |
| AST helper | `scripts/ast_parser.py` in development, next to the executable when packaged. |
