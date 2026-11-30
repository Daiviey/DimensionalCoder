# Concept coverage

Every node in the catalogue belongs to a software-engineering concept, and every concept either names the nodes that model it or records why it has no node. `npm run check:concepts` enforces both directions and fails the build when a node is added without a concept or a concept loses its last node. Regenerate this page with `npm run check:concepts -- --write`.

**104 concepts across 18 realms**: 68 modelled with nodes, 36 recorded as not modelled. 114 nodes in the catalogue.

A node is offered only in the targets that can express it, and a recorded gap means source that needs the concept stays as a Raw Code node rather than being desugared. `npm run check:coverage` prints the per-target matrix; `npm run check:import` reports what the importer does with such source.

## Program structure

| Concept | Nodes | Status |
|---|---|---|
| Entry point and statement order | `flow.start` | Modelled |
| Comments and documentation | `flow.comment` | Modelled |
| Unmodelled source kept verbatim | `flow.raw` | Modelled |
| Expression statement | `flow.expr` | Modelled |
| Canvas grouping | `flow.group` | Modelled |
| Program exit status | `flow.exit` | Modelled |
| Modules and package imports | `flow.import` | Modelled |
| Command-line arguments | — | No node reads argv: wire a Raw Code node, or read the target's own argument list, until a Command-Line Arguments node lands. |

## Variables and state

| Concept | Nodes | Status |
|---|---|---|
| Variable declaration | `var.declare` | Modelled |
| Assignment and compound assignment | `var.assign`, `var.augment` | Modelled |
| Reading a variable | `var.read` | Modelled |
| Writing a field or list item | `value.set`, `list.set` | Modelled |
| Negation | `math.neg` | Modelled |
| Constants and immutability | — | Every declaration is mutable. `const`/`final`/`let`-without-mutation is not modelled, so an imported constant becomes a declaration. |

## Values and types

| Concept | Nodes | Status |
|---|---|---|
| Numbers | `lit.number` | Modelled |
| Text | `lit.string` | Modelled |
| Booleans | `lit.boolean` | Modelled |
| Null / absence | `lit.null` | Modelled |
| List literal | `list.literal` | Modelled |
| Record / dictionary literal | `lit.object` | Modelled |
| Regular-expression literal | `lit.regex` | Modelled |
| Static types and annotations | — | The canvas is dynamically typed: a declared name carries the type of its value, and typed targets infer from the graph. Source annotations are kept in Raw Code, not modelled. |
| Enums and sum types | — | `enum`, `union` and sealed class hierarchies are imported as one Raw Code node; the canvas has no variant type. |
| Date and time values | — | There is a clock (Now) but no date value: no parsing, arithmetic or formatting. |

## Control flow

| Concept | Nodes | Status |
|---|---|---|
| If / else and switch | `flow.if`, `flow.switch` | Modelled |
| Counted and conditional loops | `flow.while`, `flow.foreach` | Modelled |
| Break and continue | `flow.break`, `flow.continue` | Modelled |
| Labels and goto | — | No label or goto node; imported goto/label statements stay as Raw Code. |

## Functions and abstraction

| Concept | Nodes | Status |
|---|---|---|
| Function definition | `flow.func` | Modelled |
| Function call | `call.fn` | Modelled |
| Return value | `flow.return` | Modelled |
| Method calls and field access | `fn.method.call`, `fn.value.property` | Modelled |
| Recursion | `flow.func`, `call.fn` | Modelled |
| Lambdas, map / filter / reduce | — | A function is a named canvas body, not a value. There is no lambda node, so map/filter/reduce stay in Raw Code or become an explicit loop. |

## Errors and assertions

| Concept | Nodes | Status |
|---|---|---|
| Try / catch / finally | `flow.try` | Modelled |
| Raising an error | `flow.raise` | Modelled |
| Assertions | `flow.assert` | Modelled |
| Resource management / context managers | `flow.with` | Modelled |
| Custom error types | — | Errors are raised with a value; a class hierarchy of exceptions is not modelled, so `class MyError(Exception)` is Raw Code. |

## Logic

| Concept | Nodes | Status |
|---|---|---|
| Comparisons | `logic.eq`, `logic.neq`, `logic.lt`, `logic.lte`, `logic.gt`, `logic.gte` | Modelled |
| Boolean operators | `logic.and`, `logic.or`, `logic.not` | Modelled |
| Conditional expression | `fn.logic.ternary` | Modelled |
| Optional / null-safety operators | — | `?.`, `??`, `is None` and optional types are not nodes. Null is a value, and the equivalent check is a comparison against it. |

## Arithmetic and numbers

| Concept | Nodes | Status |
|---|---|---|
| Add, subtract, multiply, divide, remainder | `math.add`, `math.sub`, `math.mul`, `math.div`, `math.mod` | Modelled |
| Integer / floor division | `fn.math.floorDiv` | Modelled |
| Powers and roots | `fn.math.pow`, `fn.math.sqrt` | Modelled |
| Absolute value, min, max, clamp | `fn.math.abs`, `fn.math.min`, `fn.math.max`, `fn.math.clamp` | Modelled |
| Rounding | `fn.math.floor`, `fn.math.ceil`, `fn.math.round` | Modelled |
| Logarithms, exponentials and sign | `fn.math.log`, `fn.math.exp`, `fn.math.sign` | Modelled |
| Bit flags and shifts | `fn.math.bitOr`, `fn.math.bitAnd`, `fn.math.bitXor`, `fn.math.shiftLeft`, `fn.math.shiftRight` | Modelled |
| Random numbers | `fn.math.randomInt` | Modelled |
| Matrix / vector multiplication | `fn.math.matMul` | Modelled |
| Floating-point and decimal values | — | The canvas' number is a whole number in every target, so results truncate. A Float node would change the value contract of every generator and is not in yet. |
| Fixed-point, big integers and overflow control | — | Checked arithmetic, overflow handling and arbitrary precision are not modelled. |

## Text

| Concept | Nodes | Status |
|---|---|---|
| Length | `call.len` | Modelled |
| Case conversion | `fn.str.upper`, `fn.str.lower` | Modelled |
| Trimming whitespace | `fn.str.trim` | Modelled |
| Replace | `fn.str.replace` | Modelled |
| Search and prefix tests | `fn.str.contains`, `fn.str.startsWith`, `fn.str.endsWith`, `fn.str.indexOf` | Modelled |
| Character access and slicing | `fn.str.charAt`, `fn.str.substring`, `fn.str.charCode` | Modelled |
| Splitting and joining | `fn.str.split`, `fn.str.join` | Modelled |
| Concatenation and repetition | `str.concat`, `fn.str.repeat` | Modelled |
| Text to number and number to text | `fn.str.toText`, `fn.str.toNumber` | Modelled |
| Regex matching, capture and replacement | — | A regex is a value (Regex Literal) but there is no match or replace node: use a Raw Code node for the call. |
| Formatting, padding and interpolation | — | Format strings, padding and `f"{x}"` interpolation are not modelled; To Text plus concatenation covers the common case. |
| Unicode, encoding and normalisation | — | Text is handled in the target's own encoding rules; no normalization or code-point node exists. |

## Collections

| Concept | Nodes | Status |
|---|---|---|
| Lists: build, add, insert, remove | `list.literal`, `fn.list.append`, `fn.list.insert`, `fn.list.remove` | Modelled |
| Indexed access and writes | `fn.list.get`, `list.set`, `fn.list.slice`, `fn.list.sliceFrom`, `fn.list.sliceTo` | Modelled |
| Membership and position | `fn.list.contains`, `fn.list.indexOf` | Modelled |
| Sum, minimum and maximum | `fn.list.sum`, `fn.list.min`, `fn.list.max` | Modelled |
| Sorting and reversing | `fn.list.sort`, `fn.list.sortDescending`, `fn.list.reverse` | Modelled |
| Concatenating lists | `fn.list.concat` | Modelled |
| Iteration | `flow.foreach` | Modelled |
| Records and dictionaries | `lit.object`, `fn.value.property`, `fn.method.call`, `value.set` | Modelled |
| Dictionary keys, values and merge | — | A record is a value with named fields; enumerating keys, merging and deleting entries is a Method Call against the target's own dictionary API. |
| Sets, tuples and queues | — | No set, tuple or deque value; the importer keeps them as Raw Code or method calls. |
| Map, filter, fold and grouping | — | These need a function value, which the canvas does not have; write the loop or use a Raw Code call. |

## I/O, files and processes

| Concept | Nodes | Status |
|---|---|---|
| Console output | `io.print` | Modelled |
| Standard input | `fn.io.readline`, `fn.io.readNumber` | Modelled |
| Environment variables | `fn.env.get` | Modelled |
| Reading and writing text files | `fn.file.read`, `fn.file.write` | Modelled |
| Append, delete, copy, list and binary files | — | Read File and Write File are whole-file text operations. Append, delete, directory listing and binary streams are not nodes. |
| Processes, signals and pipes | — | Spawning a process, sending signals or piping between programs is not modelled. |

## Time and randomness

| Concept | Nodes | Status |
|---|---|---|
| Reading the clock and measuring elapsed time | `fn.time.now` | Modelled |
| Sleeping and scheduling | — | No sleep, timer or scheduled-callback node. |
| Calendar dates, formatting and time zones | — | The clock is milliseconds since the epoch; dates, formatting and time zones are not modelled. |
| Seeded and choice randomness | — | Random Integer uses the target's own generator. Seeding it for reproducible runs, and choosing or shuffling list items, are not nodes. |

## Concurrency

| Concept | Nodes | Status |
|---|---|---|
| Threads, tasks and async/await | — | No node starts or joins concurrent work, and no target emits async code. The Cilk target still offers `cilk_for`, but the canvas has no parallel-loop node. |
| Locks, atomics and shared state | — | No lock, mutex, atomic or channel node; shared-state programs stay in Raw Code. |

## Networking and persistence

| Concept | Nodes | Status |
|---|---|---|
| HTTP clients and servers | — | Requests and servers are library calls: an Import plus a Method Call reaches them, but no node names a request. |
| Sockets, DNS and websockets | — | No socket or protocol node. |
| JSON serialization and parsing | `fn.json.stringify`, `fn.json.parse` | Modelled |
| CSV, XML and YAML | — | JSON has nodes; CSV, XML and YAML do not. Use Import plus a Method Call, or keep the code as Raw Code. |
| Databases and queries | — | The SQL target writes PL/pgSQL, and other targets reach a driver through Import plus Method Call; there is no query node. |
| Base64, hex and binary layout | — | No encode/decode node for base64, hex, byte buffers or endianness. |

## Security

| Concept | Nodes | Status |
|---|---|---|
| Hashing and checksums | — | No hash node (MD5/SHA/CRC); Import plus a library call is the current route. |
| Encryption, signing and secrets | — | No encryption or signature node, and secrets belong in the environment, which Environment Variable can read. |

## Systems

| Concept | Nodes | Status |
|---|---|---|
| Pointers, allocation and ownership | — | The canvas has no pointer or allocation node; a C or Rust source that allocates keeps those statements as Raw Code. |
| Syscalls and hardware access | — | The Assembly target models registers and syscalls as emitted text only; there is no syscall or register node. |

## Quality and operations

| Concept | Nodes | Status |
|---|---|---|
| Structured logging and diagnostics | — | Print writes a line; log levels, structured fields and stack traces are not modelled. |
| Test cases and suites | — | An Assert node checks a condition at run time, but there is no test case, fixture or runner node. |
| Reflection, macros and eval | — | No reflection, macro or dynamic-evaluation node; such source stays as Raw Code. |

## Libraries and extensibility

| Concept | Nodes | Status |
|---|---|---|
| Standard library and package catalog | `flow.import` | Modelled |
| Calling any library function | `call.fn`, `fn.method.call` | Modelled |
