# Getting started

This guide takes you from an empty canvas to a running program, then shows how the pieces fit
together.

## 1. Launch

```bash
npm install
npm start            # build, then the Electron window
npm run dev          # or: renderer only, in a browser at http://localhost:5180
```

The Electron window opens with an empty canvas. The panel on the left is the **palette**: every node
the current target language can express, grouped by domain. Type in its search box to filter
("loop", "string", "sort", …).

## 2. Build a first graph

1. Click **Sample** in the toolbar and choose a preset (or *Load the sample graph* on the empty
   canvas). **Variable and arithmetic** gives you the graph this guide walks through: a Start node,
   a note, a variable declaration, an Add node with two number literals and a Print. The menu also
   offers Hello world, If / else, a counted loop, a function with parameters, a list with its sum and
   length, and Try / catch — each one replaces the canvas and is wired the way the generators expect.
   The graph is tidied and framed as soon as it loads, so no node overlaps another and the whole
   sample is in view. Loading a sample is a single undo step.
   Below those building blocks, the menu has a **full tour for every target**. A tour also switches the
   Target and starts with an Import node for every library that target can use, then walks values,
   decisions, loops, functions, text, collections and errors in order. It is the fastest way to see
   the whole language and the whole catalog on one canvas; the Problems panel lists the install
   command for each external package the tour imports.
2. Notice the two kinds of pins:
   - **White pins** (top/bottom) are *flow*. They decide what runs next.
   - **Coloured pins** (left/right) are *values*. They carry data.
3. Drag from the `result` pin of **Add** to the `Value` pin of **Declare Variable**, and from
   **Get Variable** into **Print**. The `2 + 3` result is now printed.
4. Press **Generate Code** and read the tab for the selected target (Python by default).

```python
x = (2 + 3)
print(x)
```

5. Switch the **Target** dropdown to C++ and back. The graph does not change; only the generated code
   does.

## 3. Flow rules worth knowing

- A graph needs exactly one **Start** node; everything is emitted from its `exec` pin.
- **If** has `Then`, `Else` and `After` pins. With an `Else` link the two branches merge at whatever
  continues the flow; without one, the continuation runs on both paths.
- **While** has `Body` and `After`. The body must link back into the While's flow input — that is the
  loop. Use **Break** / **Continue** nodes inside conditional branches.
- **Function** nodes sit outside the main flow. Their body starts at their own `exec` pin, and a
  **Return** node ends a path. **Call Function** invokes them by name.
- Each input pin accepts one link; dragging a new one replaces it. Value links may not form a loop.
- Hover any node for its full description. The tooltip ends with the code shape that node writes,
  labelled with the language it is written in, and both structural and standard-library nodes follow
  the selected target: switch the Target dropdown from Python to Go and every tooltip switches with
  it. A node the target cannot express says so in the snippet instead of showing code that would not
  be emitted. The same content is in the **API Docs** panel per target.

## 4. Tidy the canvas and read the preview

**Organize** in the toolbar tidies the graph from its wires without changing it:

- The main flow reads top to bottom in execution order: a loop body follows its loop header, If
  branches follow the If, and the join after them comes next.
- Value nodes move into columns left of the node that consumes them, so data wires run left-to-right.
- Each function and its body sit in their own block to the right of the main flow, with that
  function's value nodes beside them. Unreachable nodes and Group boxes are collected below.
- Only positions change: names, links and warnings are untouched, and the whole move is one undo step.
  A Group moves as one box, and the nodes inside it keep their places.

The view frames the tidied graph afterwards, so the whole script is in sight at once.

**Libraries.** An **Import** node's Library menu lists the whole catalog, not only the packages the
current target can import; unavailable entries are marked and the Problems panel explains the
mismatch. The matching import line is written for the selected target. External packages also get a
**Problems** reminder with the install command (`pip install numpy`, `cargo add serde`, …). Use
**Call Function** with a qualified name such as `numpy.mean` or `fmt::format` to call into it; the same
reminder fires even when the call has no Import node. Method calls on a known receiver such as `np` or
`pd` are detected too. The **API Docs** panel has the full per-target library list and install notes.

The catalog is not limited to application code: it also covers audio devices and files, MIDI keyboards,
keyboard input and hotkeys, Bluetooth LE, serial ports, GPIO and I2C buses, Linux kernel modules and
system calls, binary packing and bit flags, statistics, symbolic and numerical calculus, FFTs and
filters, physical units and 2D/3D physics. An entry has a line only for targets that really have such a
library — 3D physics has no Go or Java entry, and assembly has no import mechanism — and the picker
marks the missing combinations instead of guessing an include.

**Checking syntax.** Open **Problems** and press **Check syntax** to compile or parse the generated code
for the current target without running it. Python, C++, C#, Go, Rust, Java, JavaScript, PHP, Ruby, Dart,
Bash, PowerShell, Swift, Pascal, C, Cilk, Zig, Lisp, Lua, Perl and Lean use their real toolchain when it
is installed; HLSL runs a real `fxc` compile, Julia parses the file with `Meta.parseall`, and RPG gets a
28-rule review that is labelled a review, not a compile. SQL needs a live PostgreSQL server, assembly
needs Linux, and TypeScript and CSS have no single-file checker here, so the panel says when those
cannot be checked rather than pretending they passed.

**Simulate** walks the program the way it actually runs. It follows the exec wires from Start and
pulses each node and the wire that reached it, a little over one step a second: If takes its Then or
Else branch from the values on the data wires, While tests its condition each time round, For Each
runs once per item, and a called function's body is entered. A Try whose body raises runs its catch;
a Try with a Finally but no catch runs the cleanup and then ends the run, since nothing handles the
error. The
active node is framed if it is about to leave the view. **■ Stop**, the same button again, or Escape
ends the run; it only reads the graph, so nothing on the canvas changes and no undo step is added.

**Preview** opens a panel beside the canvas with the entire graph written out in the selected target,
regenerated as you edit and when you change Target. The header names the language and its usual file
(`main.py`, `main.go`, `Main.java`, …); `×` closes the panel and the button toggles it again. The code
panel's own tabs still show every target at once.

## 5. Find a node

The bar above the canvas searches every node's name, the values it holds and its type. Every word
you type has to appear somewhere in the node, so `print text` finds a Print node whose text holds
"text". Matching nodes get a yellow ring and the bar counts them; `×` clears the search.

Searching only highlights — nothing in the graph changes and the query is not saved with it. Press
the **⇄** button beside the box to open a replace row: it rewrites text in node values, names and
comments and reports how many matches changed, leaving each node's type, operator and library alone.

## 6. Run it

Open **Generate Code**, pick a tab, press **Run**. DimensionalCoder writes the file into a temporary
folder, compiles and executes it with the real toolchain, and shows:

- the exact command it ran,
- exit code and duration,
- stdout and stderr (or a hint naming the missing tool).

If **Run** is missing, you are in the browser build — that button needs the desktop app.

## 7. Import an existing file

**Open** → choose a `.py`, `.cpp`, `.cc`, `.cxx`, `.hpp`, `.h`, `.cs`, `.go`, `.rs`, `.java` or `.sql`
file. DimensionalCoder parses it and builds a graph, then shows a report:

- how many statements and nodes it produced,
- which parser ran (`CPython 3.13.1 ast`, or the built-in one),
- every warning, in the same words the canvas would use.

Anything the canvas cannot model arrives as a **Raw Code** node holding the original line, so the
regenerated program still behaves like the file you opened. Select one node to show the **Convert
node** box and retype it as something else.

Round-tripping is the quickest way to learn the node set: import a script you know, look at what
mapped, and read the warnings for what did not.

## 8. Save your work

`Ctrl+S` (or **Save**) writes a `.json` graph. **Open** loads it back. The last graph and target are
restored automatically the next time you launch.

**History** is the safety net behind that: a version is recorded a couple of seconds after every
change, and the panel restores any of the last 40 (snapshotting the graph it replaces first). Its
**Saved graphs** tab keeps named graphs on this computer, so you can park one idea and start another
without a file dialog.

## 9. Or type the code instead

**Code** in the toolbar opens an editor beside the canvas for the selected target. Type or paste a
program, then press **Refresh graph** (or `Ctrl+Enter`): DimensionalCoder parses it with the same
importer **Open** uses and replaces the canvas with the graph it describes. The panel reports how many
statements mapped and lists anything that had to become a Raw Code node.

- **Use graph's code** fills the editor with the current graph's generated code, so you can edit the
  output and rebuild from it.
- Each target keeps its own draft. Switching Target keeps your Python while you look at Go.
- Python, C++, C#, Go, Rust, Java and SQL can be rebuilt as graphs. Every other target — JavaScript,
  TypeScript, PHP, Ruby, Dart, Swift, PowerShell, Bash, Pascal, C, Cilk, Zig, Lisp, Lua, Perl, HLSL,
  RPG, Lean, Julia, CSS and Assembly — is output-only, and the panel says so rather than pretending.
- The graph being replaced is snapshotted first, so **History** can bring it back.

`Ctrl+K` opens a command palette with every action, sample and target, and `Ctrl+C` / `Ctrl+X` /
`Ctrl+V` / `Ctrl+D` copy, cut, paste and duplicate the selected nodes with their links.

## 10. Next steps

- [docs/nodes.md](nodes.md) — every node, its pins, and the API each target emits.
- [docs/languages.md](languages.md) — how each target models values, and its limits.
- [docs/importing.md](importing.md) — what maps to a node and what stays raw.
- [docs/architecture.md](architecture.md) — how the codebase is organised.
- [docs/development.md](development.md) — add your own node, built-in or target.
