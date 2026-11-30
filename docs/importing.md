# Importing source code

DimensionalCoder can rebuild a graph from real source. This document explains which parsers run, how
each construct maps, and exactly what still arrives as a Raw Code node.

## Entry points

- **Open** in the toolbar (accepts `.json` graphs and source files), or the file picker on the empty
  canvas in the browser build.
- `detectLanguage(name, text)` picks the language from the extension first, then from content
  (`def `, `fn `, `public class`, `package main`, `#include`, `using System`, …).
- Every target is importable, but not every one rebuilds pins. `check:import` reports what each target's
  own generated tour turns back into: C++, C#, Go, Rust, Java, JavaScript, TypeScript, PHP, Dart, Swift,
  C, Cilk, Zig, Lua, Bash, Pascal, Perl, Julia and SQL rebuild statements, links and print nodes; Ruby,
  Lisp, Lean, RPG and HLSL arrive mostly as source nodes because their statement shape has no pins yet;
  assembly arrives as one Raw Code node, since registers and jumps have no pins at all.
- Keyed literals are modelled, not raw: a keyword/opcode table written as `{ "if": "KW_IF" }`,
  `const T: Record<string,string> = {…}`, Go `map[string]string{…}` or Ruby `{ "a" => 1 }` becomes a
  Record node with one field per key, and `namedtuple(...)`/`re.compile(...)` stay ordinary calls.
- A regex literal is a Regex node, not source. `/^[a-z]+$/` lexes as a pattern wherever a value is
  expected (after `(`, `=`, `,`, `return` — never after a value, so division is untouched); the node
  keeps the pattern and its flags, and each target writes its own form: `/…/` for JavaScript,
  TypeScript and Ruby, `qr/…/` for Perl, `re.compile(r"…")` for Python, `regexp.MustCompile(\u0060…\u0060)` for Go, `Regex::new(r"…").unwrap()` for
  Rust, `Pattern.compile`/`new Regex`/`std::regex`/`RegExp` elsewhere. A target with no regex engine
  keeps the pattern as text and warns instead of emitting code that would not run.
- Operators a systems program leans on are modelled, not raw: `&`, `|`, `^`, `<<` and `>>` parse at
  C's precedence and become Bitwise And/Or/Xor and Shift Left/Right nodes (C had no emitter for them and
  now does), and `x += 1`, `flags |= MASK`, `shift <<= 2` stay **compound assignments** instead of being
  expanded to `x = (x + 1)`.
- Comments in the C family (`//`, `/* … */`) are statements now. They used to be whitespace that the
  tokenizer threw away, which cost every C-like target its comments on the way back out.
- Type declarations are recognised by their keyword alone (`trait StudioText {`, `impl StudioText for
  i64 {`), so a Rust trait, an `interface`, an `enum` or a `struct` block is kept whole instead of
  losing its head and body. `require`/`require_once`/`include_once` keep their line as an import.
- `npm run check:import-cases` is the regression gate for these fixes: four real tokenizers
  (`scripts/import-cases/`) — Python with a class and a loop over a call result, TypeScript with typed
  tables, a regex literal and a typed function, Go with a map literal, a struct and `regexp`, and C with
  bit flags, shifts, compound assignments and a comment — must import without warnings (Python: exactly
  the class and loop warnings), keep their blocks verbatim and regenerate the same operators.
  It runs as part of `npm run build`.
- A class or `match` block has no node, so it is kept **whole and verbatim** (one source node, one
  warning) instead of being shredded line by line; the same applies to a `for` the graph cannot index.
- `npm run check:import` measures the gap instead of guessing at it: for every target it generates the
  tour, imports that text and generates again, then prints two numbers per target — lines kept **in
  order**, and lines **present anywhere** (order aside). Lua, Perl, Julia and Pascal round-trip byte for
  byte; 70.5% of lines survive in order and 80.1% are present somewhere across the 28 targets — Java
  98.4%, C# 98.4%, TypeScript 97.7%, JavaScript 97.6%, assembly 93.4%, Python 92.8%, C 92.9%, C++
  90.1%, Go 81.5%, Swift 70.6%, PHP 64% present, SQL 98% present but fully reordered, Rust 72% present,
  CSS 4.9%. `--only <target>` measures one target, and `--detail <target>` (or `--detail` alone) prints
  the lines that did not survive, marking a difference that is only indentation. Closing the rest is the
  work this report exists to drive.
- Still not modelled, and therefore kept as source: pointers and allocation (`malloc`, `*p`, `&x` used
  as a type), templates and generics as values, threads and locks, sockets, unions, enums as nodes,
  function pointers, class members (a class body is one verbatim node), and Bash's own function syntax.
- A construct the importer cannot model is kept as a `Raw Code` statement with its original text, so it
  still round-trips and still runs; it simply has no pins. `--detail` is how you find it: the first line
  that differs is almost always the first construct with no node.
- `.sql` is imported by the PL/pgSQL parser described below.

After a successful import you get a report: the parser used, statement/node/link counts, and a
warning for every construct that was not fully modelled. The same warnings appear in the Problems
panel later, because they are attached to the nodes.

## Parsers

### Python — CPython itself

`window.studio.pythonAst(source)` runs `scripts/ast_parser.py` with a real CPython 3. The script
returns `ast.parse` output as JSON plus the comments collected with `tokenize` (which `ast` discards),
renames the handler's `type` field to `exc_type` so it cannot collide with the node's own type tag, and
drops only position-irrelevant fields.

Because the tree is CPython's, the importer sees the real grammar: `elif` chains, comprehensions,
decorators, `match`, walrus, f-strings — not a line-based approximation. `src/import/pythonAst.ts`
then converts that tree into the studio's statement/expression model.

If Python is not installed (or not reachable through the desktop bridge), the app falls back to the
built-in indentation parser in `src/import/parse.ts`. It handles the common shapes but is
line-oriented, so the report says which engine ran.

### C-family — tokenizer + statement parser

`parseCLike` in `src/import/parse.ts` tokenizes (comments, strings, numbers, two-character operators),
parse expressions with precedence, and splits statements with per-language rules:

- **C/C++/C#/Java**: `;` ends a statement; `{ … }` blocks are structured.
- **Go/Rust**: a line break ends a statement when the next token starts a new one (`startsNewLine`).

It understands declarations (`int x = 1`, `x := 1`, `let mut x`), assignments and compound
assignments, `if`/`else if`/`else`, `for` (counted, range/`in`, foreach), `do … while`, `while`,
`switch`, `try`/`catch`/`finally`, `throw`/`panic!`, `return`, `break`, `continue`, print calls
(`cout`, `printf`-style `System.out`, `Console.*`, `fmt.*`, `println!`), function definitions and
one-line index and field writes (`scores["a"] = 1`, `obj.size = 2`).

What comes back unchanged:

- A for-each keeps its whole loop clause (`for (auto&& item : xs)`, `for k, v := range m`,
  `for x in list`), so the source's declared types and its iteration survive. Nothing is rebuilt as an
  index loop.
- A type declaration is lifted into individual functions only when it is a plain holder for methods.
  If it carries a field, a property, a constructor or a nested type, the whole declaration is kept as
  one source node, because no pin can hold that data and dropping it would change the program.
- A call keeps its path and its macro marker: `String::from(…)`, `Math.Max(…)`, `format!(…)`,
  `println!(…)` are written back as they were.
- A method declared with a receiver (`func (inv *Inventory) Add(…)`) stays as source: turning it into
  a free function would change what it acts on.
- Runtime helpers the generator writes (`studio*`, `Studio*` functions and types) are recognised and
  skipped, because the generator writes them again wherever a node needs them.
- A Java or C# file that already declares its own type is written as it stands, not wrapped in
  another class; the runtime helpers that would have lived inside that wrapper get a small
  `StudioRuntime` class of their own.

### Lua, Pascal, Julia, Perl — the target's own statement grammar

`parseLua`, `parsePascal`, `parseJulia` and `parsePerl` in `src/import/blocks.ts` read these four
languages directly instead of routing them through the C-like tokenizer. They have to: Lua closes a
block with `end` and has no braces at all, so the C-like parser never finished the first `function` and
swallowed every later statement into its body — 303 generated lines came back as 74. Pascal and Julia
also close with `end`, and Perl's `sub name {` has no parameter list in parentheses.

Each of the four:

- splits one physical line into the statements it holds, so `for i = 1, #list do out[i] = list[i] end`
  is three statements and not one. The split only happens at bracket depth zero and outside strings,
  so `items[end]` and `"then"` are left alone;
- reads the block shape itself: `if / elseif / else / end`, `begin / end`, `sub { … }`, `try / catch`;
  plus the scaffolding a generator writes for `continue` (Lua's `do … end` inside a loop with a
  `::continue::` label) and for a Try (Lua's `pcall(function() … end)`, Perl's `eval { … }` with the
  `if ($@)` handler that follows it);
- turns expressions back into the nodes that wrote them: `~=`, `..`, `#x` and `table[(i) + 1]` in Lua,
  `:=` and `<>` in Pascal, `&&` and `in(value, list)` in Julia, sigils and `eq` in Perl;
- skips the runtime helpers (`dc_*`, `studio_*`, `Studio*`) together with their bodies, because a
  helper is written again whenever the finished program calls it — the parser does not need to keep the
  definition for the program to work;
- keeps whatever it cannot model as one `raw` statement with its original text at its original depth.

Reading a comment in the header as an import keeps the comment above the code it introduces instead of
carrying it into the middle of the program, and a comment inside the import block stays in the header.

### SQL — PostgreSQL PL/pgSQL

`parseSql` in `src/import/sql.ts` reads both the shape the SQL target writes and
PL/pgSQL written by hand:

- `DO $$ DECLARE … BEGIN … END $$;` becomes the main flow. Its `DECLARE` section
  becomes Declare nodes, and the SQL type written there (`bigint`, `text`,
  `text[]`, `jsonb`) is kept on the node so the declaration is regenerated
  unchanged.
- `CREATE OR REPLACE FUNCTION name(params) RETURNS type AS $$ … $$` becomes a
  Function node. The parameter list and the `RETURNS` type are kept in Signature
  and on the node, so the regenerated header keeps `a text, b bigint` and its
  real return type.
- `IF`/`ELSIF`/`ELSE`, `WHILE`, `FOREACH … IN ARRAY`, integer `FOR i IN a..b`,
  `EXIT`, `CONTINUE`, `RETURN`, `RAISE NOTICE` (Print), `RAISE EXCEPTION`
  (Raise), `PERFORM` (Expression), `BEGIN … EXCEPTION WHEN OTHERS` (Try) and
  `x := …`, `arr[i] = …`, `rec.field := …` become their graph nodes. Array
  indices are shifted back to zero-based; the generator adds the one again.
- `SELECT`, `INSERT`, `UPDATE`, `DELETE`, DDL and every other statement with no
  node stay Raw Code nodes with a warning. At the top level they are written at
  file scope, before the `DO` block, so a plain SQL script still round-trips;
  inside a block they keep their place and can use the block's variables.

SQL values are still the canvas' five types. A type is preserved where SQL can
say it (`DECLARE`, parameters, `RETURNS`); elsewhere it is inferred from the
value, exactly as it is for the other targets.

## Construct → node mapping (Python)

| Source | Graph |
|---|---|
| `x = 1` | Declare Variable |
| `x = 1` (existing name) | Assign Variable — a name is declared the first time and assigned afterwards |
| `x += 1` (any target, or `-=` `*=` `//=` …) | Augment Assign: the operator is kept, because `xs += [v]` extends a list in place while `xs = xs + [v]` does not. Other languages write it as `x = x + 1` |
| `a, b = f()` | Declare a temporary from `f()`, then one Get Item per name |
| `items[key] = value` | Set Item |
| `obj.field = value`, `a.b.c = value` | Set Property (Property nodes nest for the deeper fields) |
| `d[k] += 1`, `obj.field += 1` | Get Item / Property read, combine, then Set Item / Set Property |
| `x.append(v)`, `xs.sort()`, `xs.reverse()` | `xs = list.…(xs, …)` |
| `if / elif / else` | If, with `elif` nested in the else pin |
| `while cond:` | While |
| `for x in items` | For Each, header kept verbatim (`x in items`) |
| `for k, v in d.items()` | For Each, header verbatim — no temp value and no indexing |
| `for i, v in enumerate(items)` | For Each, header verbatim |
| `for i in range(…)` | For Each, header verbatim; Python writes it back as the same `range(…)` loop |
| `[1, 2]`, `["red", "green"]` | List node; the items are kept exactly as written, so quoted text stays text and the typed targets declare a text list |
| comprehensions | Raw Code node: lowering `[f(x) for x in xs]` would turn a generator into a list and rewrite text that already works |
| `with open(p) as f:` | With, keeping the header verbatim; the body runs inside it, so the close happens where the source closed |
| `with a as x, b as y:` | With, header verbatim (Python only: other targets have no context managers) |
| `for … else:` | Raw Code node: a For Each node has no else branch |
| `def f(a, b=1, *rest, **opts)` | Function; the parameter list between the parentheses is kept verbatim in Signature, so defaults, `*args`, `**kwargs` and annotations round-trip |
| `global x`, `nonlocal x` | Raw Code node: the statement binds a name for the whole function, which no pin can express |
| `return v` | Return |
| `print(v)` | Print |
| `print(a, b, …)` | Call node named `print`, so numbers and objects print exactly as Python prints them; `sep=`/`end=`/`file=` stay source |
| `a // b`, `a \| b`, `a & b`, `a ^ b`, `a << b`, `a >> b` | Floor Divide, Bitwise Or/And/Xor, Shift Left/Right |
| `m @ v` | Matrix Multiply — Python only, since the other targets have no matrix type |
| `max(items)` (one value) | Call node: Python's iterable `max`, not the two-value Maximum |
| `raise E(v)` | Raise (bare `raise` keeps no value) |
| `raise E(v) from cause` | Raise with its optional Cause pin wired; Python writes `raise … from …` back, other targets throw the value and warn |
| `try / except / finally` | Try with Body, Catch and Finally pins |
| `except (A, B) as e` | Try with `catchType = (A, B)` |
| bare call (`parser.parse_args()`) | Expression statement |
| `f(x)` where `f` is a studio operation | That operation's node, when the argument count matches |
| any other `obj.method(args)` | Method Call (receiver + up to three arguments + Extra) |
| any other `f(args)` | Call Function (two pins + Extra args) |
| `obj.field` | Property |
| `a if c else b` | Choose |
| `f"…{x}…"` | String concatenation with To Text |
| `import x`, `from x import y` | Import node (header) |
| `"docstring"` | Note |
| `pass` | Nothing (no runtime effect) |

## What stays as a Raw Code node

A Raw Code node keeps the original text and is emitted verbatim, so the regenerated program still
behaves like the file. These are the cases that still land there:

| Construct | Why |
|---|---|
| `class`, `assert`, `del`, `match`, `async def` | No node models them. |
| `try` with **two or more** `except` blocks, or `try … else` | A Try node carries one handler, and has no "runs only if nothing raised" branch. |
| `yield`, `await`, lambdas, walrus `:=` | Expression forms the canvas has no value for. |
| A call through a subscript: `TABLE["name"](x)` | Method Call has a named receiver; there is no "call this value" node. |
| A slice with a step: `xs[0::2]` | Slice nodes carry a start and an end, not a step. Dropping the step would silently change the values, so the line stays source. |
| Chained calls on unmodelled values | If any part of an expression is raw, the statement is kept whole rather than half-wired. |

Warnings that do **not** produce a raw node, but are worth reading:

- `raise … from …` keeps its cause on the Raise node's optional Cause pin, so Python writes the chaining back and the `__cause__` a traceback shows survives. C#, C++, Go, Rust, Java and SQL have no equivalent, so they throw the value alone and say so in the report.
- `with` in a target other than Python, and `for` loops that are lowered to an index loop: the
  regenerated code says so instead of pretending the shape is the same.
- `while … else` — the else branch is dropped (no such pin).
- A `%`-format or f-string format specifier — the value is written without it.
- `range(…)` with four arguments, or a computed step.
- More than six function parameters, or more than eight object fields.
- `print(a, b, …)` — values joined with a space.

## Working with the result

1. Read the import report: every warning names the exact line and reason.
2. Find the Raw Code node, press its text box and fix or annotate it.
3. If you now know what it should be, select the node and use **Convert node** to change its type
   (for example Raw Code → Expression, or Raw Code → Method Call).
4. Regenerate and compare output with the original program. The importer's contract is "the program
   still does what it did", not "every line has a node".

## Known limits worth knowing before you import

- Statement splitting for Go/Rust relies on line starts, so a statement broken across lines with a
  trailing operator can be misread. Keep such files formatted (gofmt/rustfmt) before importing.
- Go and Rust idiom coverage is the thinnest of the importable targets. Measured on hand-written inventory
  programs: Java and C# round-trip exactly, C# loses the odd space, C++ and Go keep ~86–95% of the
  token stream, Rust ~60%. Constructs that still fall back to source are Go's `if x := f(); cond`,
  composite literals `T{…}`, address-of `&T{…}`, and Rust's struct literals `T { field: value }`,
  `&`/`*` expressions and `where` clauses. Those stay as source lines — check the report, then compile
  the regenerated file before trusting it.
- C++ templates in declarations (`std::map<std::string, int> m;`) are not modelled and are kept as
  source; the writes into `m` still become Set Item nodes.
- SQL statements with no node stay as source and are written at file scope. A
  statement that depends on a variable declared inside the `DO` block is kept
  where it was written instead, and the report says so.
- Importing is a snapshot, not a sync: editing the graph never edits your file, and editing the file
  requires opening it again.
- Redundant brackets are dropped: `not (a > b)` comes back as `not a > b`, which Python reads the same
  way. Brackets that change the meaning are always kept, so `(a ** b) ** c` and `2 ** 3 ** 2` stay
  different programs.
- Adjacent string literals (`"one" "two"`) are one string after parsing, so they come back as one
  literal. The value is the same; only the line break is gone.
- Blank lines and comments in front of a statement are kept, so an imported file keeps its shape.
- A tab-indented file comes back with four spaces per level, which is what the canvas shows.
