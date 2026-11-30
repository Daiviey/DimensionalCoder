/**
 * The software-engineering concept index.
 *
 * Every node in the catalog belongs to at least one concept here, and every
 * concept either names the nodes that model it or says why it has no node yet.
 * `npm run check:concepts` enforces both directions, so a capability cannot
 * disappear silently and a new node cannot be added without saying which
 * concept it serves. `--write` regenerates `docs/concepts.md` from this file.
 *
 * A gap is not a bug report: it is a deliberate, recorded boundary. It says
 * the canvas has no node for the concept, so source that needs it stays as a
 * Raw Code node (or uses the Import catalog) rather than being desugared into
 * something that looks modelled but is not.
 */

export interface Concept {
  /** Stable id, e.g. "control.selection". */
  id: string;
  /** The realm of software engineering the concept belongs to. */
  realm: string;
  /** Human label, as it appears in the docs. */
  label: string;
  /** Node ids that model it: structural ids, or `fn.<builtin id>`. */
  nodes: string[];
  /** Why the concept has no node, when it genuinely has none. */
  gap?: string;
}

export const CONCEPTS: Concept[] = [
  // ---------------- Program structure ----------------
  {
    id: "structure.entry",
    realm: "Program structure",
    label: "Entry point and statement order",
    nodes: ["flow.start"],
  },
  {
    id: "structure.comment",
    realm: "Program structure",
    label: "Comments and documentation",
    nodes: ["flow.comment"],
  },
  {
    id: "structure.raw",
    realm: "Program structure",
    label: "Unmodelled source kept verbatim",
    nodes: ["flow.raw"],
  },
  {
    id: "structure.expr",
    realm: "Program structure",
    label: "Expression statement",
    nodes: ["flow.expr"],
  },
  {
    id: "structure.group",
    realm: "Program structure",
    label: "Canvas grouping",
    nodes: ["flow.group"],
  },
  {
    id: "structure.exit",
    realm: "Program structure",
    label: "Program exit status",
    nodes: ["flow.exit"],
  },
  {
    id: "structure.import",
    realm: "Program structure",
    label: "Modules and package imports",
    nodes: ["flow.import"],
  },
  {
    id: "structure.args",
    realm: "Program structure",
    label: "Command-line arguments",
    nodes: [],
    gap:
      "No node reads argv: wire a Raw Code node, or read the target's own argument list, until a Command-Line Arguments node lands.",
  },

  // ---------------- Variables and state ----------------
  {
    id: "state.declare",
    realm: "Variables and state",
    label: "Variable declaration",
    nodes: ["var.declare"],
  },
  {
    id: "state.assign",
    realm: "Variables and state",
    label: "Assignment and compound assignment",
    nodes: ["var.assign", "var.augment"],
  },
  {
    id: "state.read",
    realm: "Variables and state",
    label: "Reading a variable",
    nodes: ["var.read"],
  },
  {
    id: "state.field-write",
    realm: "Variables and state",
    label: "Writing a field or list item",
    nodes: ["value.set", "list.set"],
  },
  {
    id: "state.negate",
    realm: "Variables and state",
    label: "Negation",
    nodes: ["math.neg"],
  },
  {
    id: "state.immutable",
    realm: "Variables and state",
    label: "Constants and immutability",
    nodes: [],
    gap:
      "Every declaration is mutable. `const`/`final`/`let`-without-mutation is not modelled, so an imported constant becomes a declaration.",
  },

  // ---------------- Values and types ----------------
  {
    id: "values.number",
    realm: "Values and types",
    label: "Numbers",
    nodes: ["lit.number"],
  },
  {
    id: "values.text",
    realm: "Values and types",
    label: "Text",
    nodes: ["lit.string"],
  },
  {
    id: "values.boolean",
    realm: "Values and types",
    label: "Booleans",
    nodes: ["lit.boolean"],
  },
  {
    id: "values.null",
    realm: "Values and types",
    label: "Null / absence",
    nodes: ["lit.null"],
  },
  {
    id: "values.list",
    realm: "Values and types",
    label: "List literal",
    nodes: ["list.literal"],
  },
  {
    id: "values.record",
    realm: "Values and types",
    label: "Record / dictionary literal",
    nodes: ["lit.object"],
  },
  {
    id: "values.regex",
    realm: "Values and types",
    label: "Regular-expression literal",
    nodes: ["lit.regex"],
  },
  {
    id: "values.types",
    realm: "Values and types",
    label: "Static types and annotations",
    nodes: [],
    gap:
      "The canvas is dynamically typed: a declared name carries the type of its value, and typed targets infer from the graph. Source annotations are kept in Raw Code, not modelled.",
  },
  {
    id: "values.enums",
    realm: "Values and types",
    label: "Enums and sum types",
    nodes: [],
    gap:
      "`enum`, `union` and sealed class hierarchies are imported as one Raw Code node; the canvas has no variant type.",
  },
  {
    id: "values.dates",
    realm: "Values and types",
    label: "Date and time values",
    nodes: [],
    gap: "There is a clock (Now) but no date value: no parsing, arithmetic or formatting.",
  },

  // ---------------- Control flow ----------------
  {
    id: "control.selection",
    realm: "Control flow",
    label: "If / else and switch",
    nodes: ["flow.if", "flow.switch"],
  },
  {
    id: "control.loop",
    realm: "Control flow",
    label: "Counted and conditional loops",
    nodes: ["flow.while", "flow.foreach"],
  },
  {
    id: "control.loop-control",
    realm: "Control flow",
    label: "Break and continue",
    nodes: ["flow.break", "flow.continue"],
  },
  {
    id: "control.goto",
    realm: "Control flow",
    label: "Labels and goto",
    nodes: [],
    gap: "No label or goto node; imported goto/label statements stay as Raw Code.",
  },

  // ---------------- Functions and abstraction ----------------
  {
    id: "functions.define",
    realm: "Functions and abstraction",
    label: "Function definition",
    nodes: ["flow.func"],
  },
  {
    id: "functions.call",
    realm: "Functions and abstraction",
    label: "Function call",
    nodes: ["call.fn"],
  },
  {
    id: "functions.return",
    realm: "Functions and abstraction",
    label: "Return value",
    nodes: ["flow.return"],
  },
  {
    id: "functions.method",
    realm: "Functions and abstraction",
    label: "Method calls and field access",
    nodes: ["fn.method.call", "fn.value.property"],
  },
  {
    id: "functions.recursion",
    realm: "Functions and abstraction",
    label: "Recursion",
    nodes: ["flow.func", "call.fn"],
  },
  {
    id: "functions.higher-order",
    realm: "Functions and abstraction",
    label: "Lambdas, map / filter / reduce",
    nodes: [],
    gap:
      "A function is a named canvas body, not a value. There is no lambda node, so map/filter/reduce stay in Raw Code or become an explicit loop.",
  },

  // ---------------- Errors and assertions ----------------
  {
    id: "errors.handle",
    realm: "Errors and assertions",
    label: "Try / catch / finally",
    nodes: ["flow.try"],
  },
  {
    id: "errors.raise",
    realm: "Errors and assertions",
    label: "Raising an error",
    nodes: ["flow.raise"],
  },
  {
    id: "errors.assert",
    realm: "Errors and assertions",
    label: "Assertions",
    nodes: ["flow.assert"],
  },
  {
    id: "errors.context",
    realm: "Errors and assertions",
    label: "Resource management / context managers",
    nodes: ["flow.with"],
  },
  {
    id: "errors.types",
    realm: "Errors and assertions",
    label: "Custom error types",
    nodes: [],
    gap:
      "Errors are raised with a value; a class hierarchy of exceptions is not modelled, so `class MyError(Exception)` is Raw Code.",
  },

  // ---------------- Logic ----------------
  {
    id: "logic.compare",
    realm: "Logic",
    label: "Comparisons",
    nodes: ["logic.eq", "logic.neq", "logic.lt", "logic.lte", "logic.gt", "logic.gte"],
  },
  {
    id: "logic.boolean",
    realm: "Logic",
    label: "Boolean operators",
    nodes: ["logic.and", "logic.or", "logic.not"],
  },
  {
    id: "logic.ternary",
    realm: "Logic",
    label: "Conditional expression",
    nodes: ["fn.logic.ternary"],
  },
  {
    id: "logic.null-safety",
    realm: "Logic",
    label: "Optional / null-safety operators",
    nodes: [],
    gap:
      "`?.`, `??`, `is None` and optional types are not nodes. Null is a value, and the equivalent check is a comparison against it.",
  },

  // ---------------- Arithmetic and numbers ----------------
  {
    id: "math.arithmetic",
    realm: "Arithmetic and numbers",
    label: "Add, subtract, multiply, divide, remainder",
    nodes: ["math.add", "math.sub", "math.mul", "math.div", "math.mod"],
  },
  {
    id: "math.integer-division",
    realm: "Arithmetic and numbers",
    label: "Integer / floor division",
    nodes: ["fn.math.floorDiv"],
  },
  {
    id: "math.power",
    realm: "Arithmetic and numbers",
    label: "Powers and roots",
    nodes: ["fn.math.pow", "fn.math.sqrt"],
  },
  {
    id: "math.bounds",
    realm: "Arithmetic and numbers",
    label: "Absolute value, min, max, clamp",
    nodes: ["fn.math.abs", "fn.math.min", "fn.math.max", "fn.math.clamp"],
  },
  {
    id: "math.rounding",
    realm: "Arithmetic and numbers",
    label: "Rounding",
    nodes: ["fn.math.floor", "fn.math.ceil", "fn.math.round"],
  },
  {
    id: "math.analysis",
    realm: "Arithmetic and numbers",
    label: "Logarithms, exponentials and sign",
    nodes: ["fn.math.log", "fn.math.exp", "fn.math.sign"],
  },
  {
    id: "math.bitwise",
    realm: "Arithmetic and numbers",
    label: "Bit flags and shifts",
    nodes: [
      "fn.math.bitOr",
      "fn.math.bitAnd",
      "fn.math.bitXor",
      "fn.math.shiftLeft",
      "fn.math.shiftRight",
    ],
  },
  {
    id: "math.random",
    realm: "Arithmetic and numbers",
    label: "Random numbers",
    nodes: ["fn.math.randomInt"],
  },
  {
    id: "math.matrix",
    realm: "Arithmetic and numbers",
    label: "Matrix / vector multiplication",
    nodes: ["fn.math.matMul"],
  },
  {
    id: "math.floating",
    realm: "Arithmetic and numbers",
    label: "Floating-point and decimal values",
    nodes: [],
    gap:
      "The canvas' number is a whole number in every target, so results truncate. A Float node would change the value contract of every generator and is not in yet.",
  },
  {
    id: "math.precision",
    realm: "Arithmetic and numbers",
    label: "Fixed-point, big integers and overflow control",
    nodes: [],
    gap: "Checked arithmetic, overflow handling and arbitrary precision are not modelled.",
  },

  // ---------------- Text ----------------
  {
    id: "text.length",
    realm: "Text",
    label: "Length",
    nodes: ["call.len"],
  },
  {
    id: "text.case",
    realm: "Text",
    label: "Case conversion",
    nodes: ["fn.str.upper", "fn.str.lower"],
  },
  {
    id: "text.trim",
    realm: "Text",
    label: "Trimming whitespace",
    nodes: ["fn.str.trim"],
  },
  {
    id: "text.replace",
    realm: "Text",
    label: "Replace",
    nodes: ["fn.str.replace"],
  },
  {
    id: "text.search",
    realm: "Text",
    label: "Search and prefix tests",
    nodes: ["fn.str.contains", "fn.str.startsWith", "fn.str.endsWith", "fn.str.indexOf"],
  },
  {
    id: "text.index",
    realm: "Text",
    label: "Character access and slicing",
    nodes: ["fn.str.charAt", "fn.str.substring", "fn.str.charCode"],
  },
  {
    id: "text.split-join",
    realm: "Text",
    label: "Splitting and joining",
    nodes: ["fn.str.split", "fn.str.join"],
  },
  {
    id: "text.build",
    realm: "Text",
    label: "Concatenation and repetition",
    nodes: ["str.concat", "fn.str.repeat"],
  },
  {
    id: "text.convert",
    realm: "Text",
    label: "Text to number and number to text",
    nodes: ["fn.str.toText", "fn.str.toNumber"],
  },
  {
    id: "text.regex",
    realm: "Text",
    label: "Regex matching, capture and replacement",
    nodes: [],
    gap:
      "A regex is a value (Regex Literal) but there is no match or replace node: use a Raw Code node for the call.",
  },
  {
    id: "text.format",
    realm: "Text",
    label: "Formatting, padding and interpolation",
    nodes: [],
    gap:
      "Format strings, padding and `f\"{x}\"` interpolation are not modelled; To Text plus concatenation covers the common case.",
  },
  {
    id: "text.unicode",
    realm: "Text",
    label: "Unicode, encoding and normalisation",
    nodes: [],
    gap: "Text is handled in the target's own encoding rules; no normalization or code-point node exists.",
  },

  // ---------------- Collections ----------------
  {
    id: "collections.list",
    realm: "Collections",
    label: "Lists: build, add, insert, remove",
    nodes: ["list.literal", "fn.list.append", "fn.list.insert", "fn.list.remove"],
  },
  {
    id: "collections.access",
    realm: "Collections",
    label: "Indexed access and writes",
    nodes: ["fn.list.get", "list.set", "fn.list.slice", "fn.list.sliceFrom", "fn.list.sliceTo"],
  },
  {
    id: "collections.query",
    realm: "Collections",
    label: "Membership and position",
    nodes: ["fn.list.contains", "fn.list.indexOf"],
  },
  {
    id: "collections.aggregate",
    realm: "Collections",
    label: "Sum, minimum and maximum",
    nodes: ["fn.list.sum", "fn.list.min", "fn.list.max"],
  },
  {
    id: "collections.order",
    realm: "Collections",
    label: "Sorting and reversing",
    nodes: ["fn.list.sort", "fn.list.sortDescending", "fn.list.reverse"],
  },
  {
    id: "collections.combine",
    realm: "Collections",
    label: "Concatenating lists",
    nodes: ["fn.list.concat"],
  },
  {
    id: "collections.iterate",
    realm: "Collections",
    label: "Iteration",
    nodes: ["flow.foreach"],
  },
  {
    id: "collections.records",
    realm: "Collections",
    label: "Records and dictionaries",
    nodes: ["lit.object", "fn.value.property", "fn.method.call", "value.set"],
  },
  {
    id: "collections.dictionary-ops",
    realm: "Collections",
    label: "Dictionary keys, values and merge",
    nodes: [],
    gap:
      "A record is a value with named fields; enumerating keys, merging and deleting entries is a Method Call against the target's own dictionary API.",
  },
  {
    id: "collections.sets",
    realm: "Collections",
    label: "Sets, tuples and queues",
    nodes: [],
    gap: "No set, tuple or deque value; the importer keeps them as Raw Code or method calls.",
  },
  {
    id: "collections.functional",
    realm: "Collections",
    label: "Map, filter, fold and grouping",
    nodes: [],
    gap: "These need a function value, which the canvas does not have; write the loop or use a Raw Code call.",
  },

  // ---------------- I/O, files and processes ----------------
  {
    id: "io.console",
    realm: "I/O, files and processes",
    label: "Console output",
    nodes: ["io.print"],
  },
  {
    id: "io.stdin",
    realm: "I/O, files and processes",
    label: "Standard input",
    nodes: ["fn.io.readline", "fn.io.readNumber"],
  },
  {
    id: "io.env",
    realm: "I/O, files and processes",
    label: "Environment variables",
    nodes: ["fn.env.get"],
  },
  {
    id: "io.files",
    realm: "I/O, files and processes",
    label: "Reading and writing text files",
    nodes: ["fn.file.read", "fn.file.write"],
  },
  {
    id: "io.files-advanced",
    realm: "I/O, files and processes",
    label: "Append, delete, copy, list and binary files",
    nodes: [],
    gap:
      "Read File and Write File are whole-file text operations. Append, delete, directory listing and binary streams are not nodes.",
  },
  {
    id: "io.process",
    realm: "I/O, files and processes",
    label: "Processes, signals and pipes",
    nodes: [],
    gap: "Spawning a process, sending signals or piping between programs is not modelled.",
  },

  // ---------------- Time and randomness ----------------
  {
    id: "time.clock",
    realm: "Time and randomness",
    label: "Reading the clock and measuring elapsed time",
    nodes: ["fn.time.now"],
  },
  {
    id: "time.sleep",
    realm: "Time and randomness",
    label: "Sleeping and scheduling",
    nodes: [],
    gap: "No sleep, timer or scheduled-callback node.",
  },
  {
    id: "time.calendar",
    realm: "Time and randomness",
    label: "Calendar dates, formatting and time zones",
    nodes: [],
    gap: "The clock is milliseconds since the epoch; dates, formatting and time zones are not modelled.",
  },
  {
    id: "time.random-seeded",
    realm: "Time and randomness",
    label: "Seeded and choice randomness",
    nodes: [],
    gap:
      "Random Integer uses the target's own generator. Seeding it for reproducible runs, and choosing or shuffling list items, are not nodes.",
  },

  // ---------------- Concurrency ----------------
  {
    id: "concurrency.threads",
    realm: "Concurrency",
    label: "Threads, tasks and async/await",
    nodes: [],
    gap:
      "No node starts or joins concurrent work, and no target emits async code. The Cilk target still offers `cilk_for`, but the canvas has no parallel-loop node.",
  },
  {
    id: "concurrency.locks",
    realm: "Concurrency",
    label: "Locks, atomics and shared state",
    nodes: [],
    gap: "No lock, mutex, atomic or channel node; shared-state programs stay in Raw Code.",
  },

  // ---------------- Networking and persistence ----------------
  {
    id: "net.http",
    realm: "Networking and persistence",
    label: "HTTP clients and servers",
    nodes: [],
    gap:
      "Requests and servers are library calls: an Import plus a Method Call reaches them, but no node names a request.",
  },
  {
    id: "net.sockets",
    realm: "Networking and persistence",
    label: "Sockets, DNS and websockets",
    nodes: [],
    gap: "No socket or protocol node.",
  },
  {
    id: "data.json",
    realm: "Networking and persistence",
    label: "JSON serialization and parsing",
    nodes: ["fn.json.stringify", "fn.json.parse"],
  },
  {
    id: "data.serialization",
    realm: "Networking and persistence",
    label: "CSV, XML and YAML",
    nodes: [],
    gap:
      "JSON has nodes; CSV, XML and YAML do not. Use Import plus a Method Call, or keep the code as Raw Code.",
  },
  {
    id: "data.database",
    realm: "Networking and persistence",
    label: "Databases and queries",
    nodes: [],
    gap:
      "The SQL target writes PL/pgSQL, and other targets reach a driver through Import plus Method Call; there is no query node.",
  },
  {
    id: "data.encoding",
    realm: "Networking and persistence",
    label: "Base64, hex and binary layout",
    nodes: [],
    gap: "No encode/decode node for base64, hex, byte buffers or endianness.",
  },

  // ---------------- Security ----------------
  {
    id: "security.hashing",
    realm: "Security",
    label: "Hashing and checksums",
    nodes: [],
    gap: "No hash node (MD5/SHA/CRC); Import plus a library call is the current route.",
  },
  {
    id: "security.crypto",
    realm: "Security",
    label: "Encryption, signing and secrets",
    nodes: [],
    gap: "No encryption or signature node, and secrets belong in the environment, which Environment Variable can read.",
  },

  // ---------------- Systems ----------------
  {
    id: "systems.memory",
    realm: "Systems",
    label: "Pointers, allocation and ownership",
    nodes: [],
    gap:
      "The canvas has no pointer or allocation node; a C or Rust source that allocates keeps those statements as Raw Code.",
  },
  {
    id: "systems.syscalls",
    realm: "Systems",
    label: "Syscalls and hardware access",
    nodes: [],
    gap:
      "The Assembly target models registers and syscalls as emitted text only; there is no syscall or register node.",
  },

  // ---------------- Quality and operations ----------------
  {
    id: "quality.logging",
    realm: "Quality and operations",
    label: "Structured logging and diagnostics",
    nodes: [],
    gap: "Print writes a line; log levels, structured fields and stack traces are not modelled.",
  },
  {
    id: "quality.tests",
    realm: "Quality and operations",
    label: "Test cases and suites",
    nodes: [],
    gap:
      "An Assert node checks a condition at run time, but there is no test case, fixture or runner node.",
  },
  {
    id: "quality.metaprogramming",
    realm: "Quality and operations",
    label: "Reflection, macros and eval",
    nodes: [],
    gap: "No reflection, macro or dynamic-evaluation node; such source stays as Raw Code.",
  },

  // ---------------- Libraries and extensibility ----------------
  {
    id: "lib.import",
    realm: "Libraries and extensibility",
    label: "Standard library and package catalog",
    nodes: ["flow.import"],
  },
  {
    id: "lib.call",
    realm: "Libraries and extensibility",
    label: "Calling any library function",
    nodes: ["call.fn", "fn.method.call"],
  },
];
