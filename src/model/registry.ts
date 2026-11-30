import { LANGUAGE_LABELS, type LanguageId, type NodeDefinition, type PortDef } from "./types";
import { BUILTIN_SPECS } from "./builtins";

const num = (id: string, label: string): PortDef => ({ id, label, type: "number" });
const any = (id: string, label: string): PortDef => ({ id, label, type: "any" });
const bool = (id: string, label: string): PortDef => ({ id, label, type: "boolean" });
const object = (id: string, label: string): PortDef => ({ id, label, type: "object" });

/** Targets that can raise, catch and build a keyed record. */
const STRUCTURED_LANGUAGES: LanguageId[] = [
  "python",
  "cpp",
  "csharp",
  "go",
  "rust",
  "java",
  "javascript",
  "typescript",
  "php",
  "ruby",
  "dart",
  "powershell",
  "swift",
  "lua",
  "perl",
  "sql",
  "julia",
];

const binary = (
  id: string,
  label: string,
  group: string,
  op: string,
  summary: string,
  description: string,
): NodeDefinition => ({
  id,
  kind: "binary",
  label,
  domain: "Math",
  group,
  summary,
  description,
  inputs: [num("a", "Left"), num("b", "Right")],
  outputs: [num("result", "Result")],
  defaults: { op },
  code: `a ${op} b`,
  isStatement: false,
});

const comparison = (
  id: string,
  label: string,
  op: string,
  summary: string,
): NodeDefinition => ({
  id,
  kind: "binary",
  label,
  domain: "Logic",
  group: "Comparison",
  summary,
  description:
    summary +
    " Compares the Left and Right inputs and produces a Boolean (true/false) result. Use it to build the condition of an If or While node, or to feed a Logical node.",
  inputs: [any("a", "Left"), any("b", "Right")],
  outputs: [bool("result", "Result")],
  defaults: { op },
  code: `a ${op} b`,
});

/**
 * Standard-library operations are described once in builtins.ts and reused as
 * nodes here, so the palette, the generators and the API docs stay in sync.
 */
const BUILTIN_DEFINITIONS: NodeDefinition[] = BUILTIN_SPECS.map((spec) => ({
  id: `fn.${spec.id}`,
  kind: "builtin",
  label: spec.label,
  domain: spec.domain,
  group: spec.group,
  summary: spec.summary,
  description: spec.description,
  inputs: spec.params,
  outputs: spec.output ? [spec.output] : [],
  // A side-effecting operation is a statement: exec pins, emitted in flow order.
  isStatement: !!spec.sideEffect,
  requiredParams: spec.requiredParams,
  fields: spec.fields,
  outputElement: spec.outputElement,
  defaults: {
    builtin: spec.id,
    ...Object.fromEntries((spec.fields ?? []).map((field) => [field.id, ""])),
  },
  // Only expose the operation for targets that actually have an emitter.
  // This keeps the palette honest instead of offering nodes that would
  // immediately warn about a missing code path.
  languages: Object.keys(spec.emit) as LanguageId[],
}));

/** Targets that can represent text values. */
const TEXT_LANGUAGES: LanguageId[] = [
  "python",
  "cpp",
  "csharp",
  "go",
  "rust",
  "java",
  "javascript",
  "typescript",
  "php",
  "ruby",
  "dart",
  "powershell",
  "bash",
  "swift",
  "pascal",
  "c",
  "cilk",
  "zig",
  "lisp",
  "lua",
  "perl",
  "sql",
  "rpg",
  "lean",
  "julia",
];

/**
 * Targets that can represent a list of integers. Bash, Pascal and C have no
 * list value of their own.
 */
const LIST_LANGUAGES: LanguageId[] = TEXT_LANGUAGES.filter(
  // Bash has lists as whitespace-separated words, so the literal, Length and
  // For Each are offered; the index, insert and sort-by-key nodes are not,
  // because they need a real container with positions.
  (id) =>
    id !== "rpg",
);

/** Pascal now has dynamic arrays and try..except; records stay out. */
const PASCAL_UNSUPPORTED = new Set<string>([]);

/** C now holds a counted array and loops over it; nothing is withheld by id. */
const C_UNSUPPORTED = new Set<string>([]);

/** Zig now holds a slice and loops over it; nothing is withheld by id. */
const ZIG_UNSUPPORTED = new Set<string>([]);

/** Lisp now walks a list with `dolist`; nothing is withheld by id. */
const LISP_UNSUPPORTED = new Set<string>([]);

/**
 * ILE RPG has numbers, text, branches, loops and subprocedures. It has no list
 * or record value, no exception handling the canvas can model, no iterable and
 * no module system, so those nodes are gated by definition id: the palette never
 * offers them and a graph switched from another target reports each one it
 * still carries.
 */
const RPG_UNSUPPORTED = new Set([
  "flow.foreach",
  "flow.with",
  "flow.try",
  "flow.raise",
  "flow.import",
  "call.len",
  "value.set",
  "list.set",
  "lit.null",
  "list.literal",
  "lit.object",
]);

/**
 * Lean 4 in this target is numbers, text, booleans, lists, branches, loops and
 * `def`s. A record, a mutable field, an exception and a context manager are not
 * part of it, so those nodes are gated.
 */
/**
 * Julia has lists, records and exceptions, but no context manager a body could
 * be nested in, so With is the one node it cannot express.
 */
const JULIA_UNSUPPORTED = new Set(["flow.with"]);

const LEAN_UNSUPPORTED = new Set([
  "flow.with",
  "flow.try",
  "flow.raise",
  "value.set",
  "list.set",
  "lit.null",
  "lit.object",
]);

/**
 * HLSL is a shader: it has no output stream, no packages, no list or record
 * value, no exceptions and no text. The nodes it cannot express are gated here
 * by definition id, so the palette never offers them for this target and a
 * graph switched from another language reports each one it still carries.
 */
const HLSL_UNSUPPORTED = new Set([
  "io.print",
  "flow.import",
  "flow.foreach",
  "flow.with",
  "flow.try",
  "flow.raise",
  "call.len",
  "value.set",
  "list.set",
  "lit.string",
  "lit.null",
  "str.concat",
  "list.literal",
  "lit.object",
]);

export const NODE_DEFINITIONS: NodeDefinition[] = [
  // ---- Flow / statements ----
  {
    id: "flow.start",
    code: "# program starts here",
    kind: "start",
    label: "Start",
    domain: "Flow",
    group: "Entry",
    summary: "Entry point where execution begins.",
    description:
      "The Start node is the single entry point of the program. Execution flows out of its exec pin into the first statement. Every graph should have exactly one Start node; without it the generator has no place to begin emitting code.",
    inputs: [],
    outputs: [],
    isStatement: true,
    defaults: {},
  },
  {
    id: "flow.if",
    code: "if condition:\n    ...\nelse:\n    ...",
    kind: "if",
    label: "If",
    domain: "Flow",
    group: "Control",
    summary: "Run a branch only when a condition is true.",
    description:
      "Evaluates the Condition input. If it is true, execution follows the 'Then' exec pin; otherwise it follows the 'Else' exec pin. Connect the end of each branch to the same continuation node to rejoin the flow. Wire a Comparison or Logical node into Condition to decide the branch.",
    inputs: [bool("condition", "Condition")],
    outputs: [],
    isStatement: true,
    defaults: {},
  },
  {
    id: "flow.while",
    code: "while condition:\n    ...",
    kind: "while",
    label: "While",
    domain: "Flow",
    group: "Control",
    summary: "Repeat a body while a condition stays true.",
    description:
      "Tests the Condition before each iteration. While true, execution follows the 'Body' exec pin; the body must eventually loop back into this node's exec input. When the condition becomes false, execution continues from the 'After' exec pin. Use a Comparison against a variable you update inside the body to avoid infinite loops.",
    inputs: [bool("condition", "Condition")],
    outputs: [],
    isStatement: true,
    defaults: {},
  },
  {
    id: "flow.foreach",
    code: "for item in items:\n    ...",
    kind: "foreach",
    label: "For Each",
    domain: "Flow",
    group: "Control",
    summary: "Run a body once for every item of a value.",
    description:
      "Walks the value on the Over pin and runs Body once per item, then continues on After. Imported loops keep their header verbatim in the Header field (`obj in meshes`, `k, v in counts.items()`, `i in range(10)`), so the generated loop is the loop the source wrote and dicts, sets, generators, `enumerate`, `zip` and unpacking all behave as they did. A hand-built node leaves Header empty and uses Item plus the Over value instead. Counted `range(…)` headers become the target's own counted loop where it has one.",
    inputs: [any("iterable", "Over")],
    outputs: [],
    isStatement: true,
    // The Over pin is a convenience: an imported node carries its header instead.
    requiredParams: 0,
    defaults: { header: "", target: "item" },
    fields: [
      { id: "target", label: "Item" },
      { id: "header", label: "Header" },
    ],
  },
  {
    id: "flow.func",
    code: "def name(params):\n    ...",
    kind: "func",
    label: "Function",
    domain: "Flow",
    group: "Definition",
    summary: "Define a reusable, named block of statements.",
    description:
      "Declares a function with the given name. Statements connected to its body exec pin become the function body; a Return node sets the value the function hands back. The Signature field is the text inside the parentheses and is emitted verbatim for Python, so defaults (`rate=1.0`), `*args`, `**kwargs` and parameter annotations survive the round trip; when it is empty the Param fields are used.",
    inputs: [],
    outputs: [],
    isStatement: true,
    defaults: { varName: "myFunction" },
    fields: [
      { id: "param0", label: "Param 1" },
      { id: "param1", label: "Param 2" },
      { id: "param2", label: "Param 3" },
      { id: "param3", label: "Param 4" },
      { id: "param4", label: "Param 5" },
      { id: "param5", label: "Param 6" },
      { id: "signature", label: "Signature" },
    ],
  },
  {
    id: "flow.with",
    code: "with header:\n    ...",
    kind: "with",
    label: "With",
    domain: "Flow",
    group: "Control",
    summary: "Run a block inside a context manager.",
    description:
      "Emits `with <With>:` and runs Body inside the block, so the context manager is exited at the end of the block exactly as in the source: files close, locks release, transactions commit. The With field keeps the header verbatim, so `open(path, encoding=\"utf-8\") as handle` and `with a as x, b as y` both round-trip unchanged. Only Python has context managers; other targets say so and emit the body.",
    inputs: [],
    outputs: [],
    isStatement: true,
    defaults: { header: "" },
    fields: [{ id: "header", label: "With" }],
    languages: ["python"],
  },
  {
    id: "flow.return",
    code: "return value",
    kind: "return",
    label: "Return",
    domain: "Flow",
    group: "Definition",
    summary: "End a function and hand a value back.",
    description:
      "Stops execution of the current function and returns the connected Value to the caller. A Return with nothing connected returns an empty/None value. Use at most one reachable Return per path through a function.",
    inputs: [any("value", "Value")],
    outputs: [],
    isStatement: true,
    defaults: {},
  },
  {
    id: "flow.comment",
    code: "# text",
    kind: "comment",
    label: "Comment",
    domain: "Flow",
    group: "Documentation",
    summary: "Add an explanatory note to the generated code.",
    description:
      "Emits a comment line in the generated source so the exported script documents itself. Comments do not affect execution and are ignored by the runtime; use them to explain non-obvious sections of the graph.",
    inputs: [],
    outputs: [],
    isStatement: true,
    defaults: { text: "TODO: explain this step" },
  },
  {
    id: "flow.expr",
    code: "value",
    kind: "expr",
    label: "Expression",
    domain: "Flow",
    group: "Control",
    summary: "Run an expression for its effect, such as a method call.",
    description:
      "Evaluates the connected Value and discards the result: Python's bare `parser.add_argument(…)` line. Use it for calls that change something instead of returning a value, like `rows.extend(other)` or `os.remove(path)`.",
    inputs: [any("value", "Value")],
    outputs: [],
    isStatement: true,
    defaults: {},
  },
  {
    id: "flow.break",
    code: "break",
    kind: "break",
    label: "Break",
    domain: "Flow",
    group: "Control",
    summary: "Leave the enclosing loop immediately.",
    description:
      "Jumps to the statement after the innermost While node. Put it inside an If branch when the loop should stop early; outside a loop no target accepts it.",
    inputs: [],
    outputs: [],
    isStatement: true,
    defaults: {},
  },
  {
    id: "flow.continue",
    code: "continue",
    kind: "continue",
    label: "Continue",
    domain: "Flow",
    group: "Control",
    summary: "Skip to the next iteration of the enclosing loop.",
    description:
      "Ends the current pass through the innermost While body and tests the condition again. Put it inside an If branch to filter items out of a loop.",
    inputs: [],
    outputs: [],
    isStatement: true,
    defaults: {},
  },
  {
    id: "flow.raise",
    code: "raise value",
    kind: "raise",
    label: "Raise",
    domain: "Flow",
    group: "Control",
    summary: "Report an error and stop the current path.",
    description:
      "Throws the connected Value: Python's `raise ValueError(…)`, C#'s `throw new Exception(…)`, Go's `panic(…)`. Wire an error value or a constructor call into Value. Execution leaves the current block and unwinds to the nearest Try node, exactly like the statement it was imported from. Cause is optional: it is Python's `raise … from …` chaining, which C#, Go, Rust, Java and C++ have no equivalent for, so those targets throw the value alone.",
    inputs: [any("value", "Value"), any("cause", "Cause")],
    // The cause is optional: a bare raise re-throws, and most sources have no cause.
    requiredParams: 1,
    outputs: [],
    isStatement: true,
    defaults: {},
    languages: STRUCTURED_LANGUAGES,
  },
  {
    id: "flow.try",
    code: "try:\n    ...\nexcept error as e:\n    ...",
    kind: "try",
    label: "Try",
    domain: "Flow",
    group: "Control",
    summary: "Run a block and handle an error it raises.",
    description:
      "Runs the statements on its Body pin. If one of them raises, execution jumps to the Catch pin with the error bound to the Error variable, so the handler can print or inspect it. A Finally pin runs whether or not an error happened, and After is where both paths continue. Targets without exceptions (Go, Rust) run the body without a handler and say so.",
    inputs: [],
    outputs: [],
    isStatement: true,
    defaults: { errorName: "error", catchType: "" },
    fields: [
      { id: "errorName", label: "Error var" },
      { id: "catchType", label: "Catches" },
    ],
    languages: STRUCTURED_LANGUAGES,
  },
  {
    id: "flow.switch",
    code: "switch value:\n    case a:\n        ...\n    default:\n        ...",
    kind: "switch",
    label: "Switch",
    domain: "Flow",
    group: "Control",
    summary: "Run the branch whose Case matches a value.",
    description:
      "Compares Value with up to three Case values and runs only the first branch that matches, then continues at After; Default runs when nothing matches. Each target writes its own case statement: C, C++, C#, Java, JavaScript, TypeScript and Dart fall through, so every branch is closed with `break;`; Go and Swift do not fall through and get no break; PowerShell uses `value { }` arms. C and C++ can only switch on integers, so a text switch there becomes an if / else-if chain of the same equality tests (strcmp in C). Targets with no case statement are not offered this node.",
    inputs: [
      { id: "value", label: "Value", type: "string" },
      { id: "case0", label: "Case 1", type: "string" },
      { id: "case1", label: "Case 2", type: "string" },
      { id: "case2", label: "Case 3", type: "string" },
    ],
    outputs: [],
    isStatement: true,
    languages: [
      "c",
      "cpp",
      "csharp",
      "java",
      "javascript",
      "typescript",
      "dart",
      "go",
      "swift",
      "powershell",
    ],
  },
  {
    id: "flow.assert",
    code: "assert condition",
    kind: "assert",
    label: "Assert",
    domain: "Flow",
    group: "Control",
    summary: "Stop with an error when a condition is false.",
    description:
      "Checks a condition the program believes is true. When it holds, execution continues on the After pin and nothing is printed; when it fails, the target raises its own error carrying the Message and the program stops. An assertion documents an assumption that the code depends on, which is why it is not a substitute for handling input you do not control.",
    inputs: [
      { id: "condition", label: "Condition", type: "boolean" },
      { id: "message", label: "Message", type: "string" },
    ],
    outputs: [],
    isStatement: true,
    languages: [
      "python",
      "cpp",
      "csharp",
      "rust",
      "java",
      "javascript",
      "typescript",
      "php",
      "ruby",
      "dart",
      "powershell",
      "swift",
      "lua",
      "perl",
      "bash",
    ],
  },
  {
    id: "flow.exit",
    code: "sys.exit(0)",
    kind: "exit",
    label: "Exit",
    domain: "Flow",
    group: "Control",
    summary: "Stop the whole program with an exit code.",
    description:
      "Ends the program immediately with Code, which a shell reads as success for 0 and failure for anything else. Unlike Return, it does not hand control back to the caller: everything after it, including the rest of main, does not run. Defaults to 0 when Code is left unconnected.",
    inputs: [{ id: "code", label: "Exit code", type: "number" }],
    outputs: [],
    isStatement: true,
    languages: [
      "python",
      "cpp",
      "csharp",
      "rust",
      "java",
      "javascript",
      "typescript",
      "php",
      "ruby",
      "powershell",
      "lua",
      "perl",
      "bash",
    ],
  },
  {
    id: "flow.import",
    code: "import module",
    kind: "import",
    label: "Import",
    domain: "Flow",
    group: "Entry",
    summary: "Bring a library into the generated program.",
    description:
      "Pick a common standard library or a specialized package from the Library menu, and the node writes that target's own import line: `import numpy as np`, `#include <fmt/format.h>`, `using System.Text.Json;`, `import \"encoding/json\"` or `use serde_json;`. Switch the Target and the line follows the language. Select Custom statement to write any import yourself, including one DimensionalCoder does not list. Call Function and Method Call then use the imported API.",
    inputs: [],
    outputs: [],
    isStatement: true,
    defaults: { text: "import math", library: "" },
    fields: [
      { id: "library", label: "Library", libraryOptions: true },
      { id: "text", label: "Statement" },
    ],
  },
  {
    id: "flow.raw",
    code: "# written exactly as it appears",
    kind: "raw",
    label: "Raw Code",
    domain: "Flow",
    group: "Documentation",
    summary: "Insert verbatim source code that passes through unchanged.",
    description:
      "Shows the code it carries in an editable box and emits it exactly as written, without any translation. Imported source keeps anything the canvas has no node for here, so nothing is lost. Edit the text on the node, or use Convert to replace the node with one that models the statement instead.",
    inputs: [],
    outputs: [],
    isStatement: true,
    defaults: { text: "# raw code here" },
    fields: [{ id: "text", label: "Code", rows: 6 }],
  },
  {
    id: "flow.group",
    kind: "group",
    label: "Group",
    domain: "Flow",
    group: "Composition",
    summary: "Compose several nodes into one collapsible block.",
    description:
      "A Group is a container that visually and logically composes other nodes. Drag nodes onto it to make them children, then collapse it to keep large graphs tidy. Groups can be nested, letting you build hierarchical, Blueprint-style sub-flows that read as a single unit.",
    inputs: [],
    outputs: [],
    isStatement: false,
    defaults: { label: "Group" },
  },

  // ---- Variables ----
  {
    id: "var.declare",
    code: "x = value",
    kind: "declare",
    label: "Declare Variable",
    domain: "Variables",
    group: "Declaration",
    summary: "Create a named variable from a value.",
    description:
      "Creates a new variable with the given name and initializes it from the connected Value. The variable becomes available to every node below it in the flow. Choose a descriptive, unique name; re-declaring the same name in the same scope may shadow or overwrite the earlier value depending on the target language.",
    inputs: [any("value", "Value")],
    outputs: [any("ref", "Reference")],
    isStatement: true,
    defaults: { varName: "x" },
  },
  {
    id: "var.assign",
    code: "x = value",
    kind: "assign",
    label: "Assign Variable",
    domain: "Variables",
    group: "Assignment",
    summary: "Update an existing variable with a new value.",
    description:
      "Sets an already-declared variable to the connected Value. Unlike Declare, Assign does not create the variable; it must already exist earlier in the flow. Use it to mutate state, for example a counter updated inside a While body.",
    inputs: [any("value", "Value")],
    outputs: [any("ref", "Reference")],
    isStatement: true,
    defaults: { varName: "x" },
  },
  {
    id: "var.augment",
    code: "x += value",
    kind: "assign",
    label: "Add To Variable",
    domain: "Variables",
    group: "Assignment",
    summary: "Combine a variable with a value using an operator, in place.",
    description:
      "Runs `name <Op>= Value`. For numbers this is the same as `name = name <Op> Value`, but for a list `+=` extends the list in place, so every other name for that list sees the change — which is what imported `x += y` did. Op is written without the `=` (`+`, `-`, `*`, `/`, `//`, `%`, `**`, `&`, `|`, `^`, `<<`, `>>`). Python writes the compound form; other targets may expand it when their type needs that.",
    inputs: [any("value", "Value")],
    outputs: [],
    isStatement: true,
    defaults: { varName: "x", op: "+" },
    fields: [{ id: "op", label: "Op" }],
  },
  {
    id: "var.read",
    code: "x",
    kind: "variable",
    label: "Get Variable",
    domain: "Variables",
    group: "Read",
    summary: "Read the current value of a variable.",
    description:
      "Outputs the current value of the named variable. Connect it into any expression input (Math, Comparison, Print, etc.) to use the variable's value. The variable must be declared before this node runs.",
    inputs: [],
    outputs: [any("value", "Value")],
    defaults: { varName: "x" },
  },

  // ---- Literals ----
  {
    id: "lit.number",
    code: "42",
    kind: "literal",
    label: "Number",
    domain: "Values",
    group: "Literals",
    summary: "A numeric constant such as 42 or 3.14.",
    description:
      "A literal number constant. Edit the Value field to change it. Numbers feed arithmetic, comparisons, and print. Both integers and decimals are supported; the generator formats them appropriately for the chosen language.",
    inputs: [],
    outputs: [num("value", "Value")],
    defaults: { value: "0" },
  },
  {
    id: "lit.string",
    code: '"text"',
    kind: "literal",
    label: "String",
    domain: "Values",
    group: "Literals",
    summary: "A text constant such as \"hello\".",
    description:
      "A literal text (string) constant. The generator quotes and escapes it correctly for the target language. Use strings for messages, labels, and any textual data; connect them to Print to display them or to a concatenation to build longer text.",
    inputs: [],
    outputs: [{ id: "value", label: "Value", type: "string" }],
    defaults: { value: "hello" },
    languages: TEXT_LANGUAGES,
  },
  {
    id: "lit.regex",
    code: "/^[a-z]+$/",
    kind: "literal",
    label: "Regex",
    domain: "Values",
    group: "Literals",
    summary: "A regular-expression pattern.",
    description:
      "A pattern for the target's regex engine. JavaScript, TypeScript and Ruby write it as a `/…/` literal exactly as the source had it, Perl as `qr/…/`; the other targets build their engine's compiled pattern (Python `re.compile(r\"…\")`, Go `regexp.MustCompile(\u0060…\u0060)`, Rust `Regex::new(r\"…\").unwrap()`, Java `Pattern.compile(\"…\")`, C# `new Regex(\"…\")`). A target with no regex engine keeps the pattern as text and says so in its warnings. The Value field holds the pattern without its slashes; Flags holds `gi`, `m` and the like.",
    inputs: [],
    outputs: [{ id: "value", label: "Pattern", type: "string" }],
    defaults: { value: "^[a-z]+$", flags: "" },
  },
  {
    id: "lit.boolean",
    code: "True",
    kind: "literal",
    label: "Boolean",
    domain: "Values",
    group: "Literals",
    summary: "A true/false constant.",
    description:
      "A literal Boolean value (true or false). Booleans are the natural output of comparisons and the natural input to If/While conditions and Logical nodes. Edit the Value field to toggle between true and false.",
    inputs: [],
    outputs: [bool("value", "Value")],
    defaults: { value: "true" },
  },
  {
    id: "lit.null",
    code: "None",
    kind: "literal",
    label: "Nothing",
    domain: "Values",
    group: "Literals",
    summary: "The absence of a value (None/null/nil).",
    description:
      "Python's None, C++ nullptr, C#/Java null, Go and Rust nil/None. Use it to compare against a missing value or to return 'no result' from a function.",
    inputs: [],
    outputs: [any("value", "Value")],
    defaults: {},
  },
  {
    id: "lit.object",
    code: '{"key": value}',
    kind: "literal",
    label: "Object",
    domain: "Values",
    group: "Literals",
    summary: "A keyed record built from values.",
    description:
      "Builds a record of named fields: Python's `{\"noun\": word, …}`, a dictionary in Go and Java, a map in C++, Rust and C#. Each Key field names a field and the Value pin beside it supplies its value. Use it for rows, options and any lookup table a script writes as a literal.",
    inputs: [
      any("v0", "Value 1"),
      any("v1", "Value 2"),
      any("v2", "Value 3"),
      any("v3", "Value 4"),
      any("v4", "Value 5"),
      any("v5", "Value 6"),
      any("v6", "Value 7"),
      any("v7", "Value 8"),
    ],
    outputs: [object("value", "Object")],
    defaults: {
      key0: "",
      key1: "",
      key2: "",
      key3: "",
      key4: "",
      key5: "",
      key6: "",
      key7: "",
    },
    fields: [
      { id: "key0", label: "Key 1" },
      { id: "key1", label: "Key 2" },
      { id: "key2", label: "Key 3" },
      { id: "key3", label: "Key 4" },
      { id: "key4", label: "Key 5" },
      { id: "key5", label: "Key 6" },
      { id: "key6", label: "Key 7" },
      { id: "key7", label: "Key 8" },
    ],
    languages: STRUCTURED_LANGUAGES,
  },
  {
    id: "value.set",
    code: "obj.field = value",
    kind: "setprop",
    label: "Set Property",
    domain: "Values",
    group: "Object",
    summary: "Write a named field of a value.",
    description:
      "Stores Value in the field named Field of the connected object: Python's `object.field = value`, and the same assignment in C++, C#, Java, Go and Rust. Use it for scripted property writes such as `bpy.context.view_layer.objects.active = obj` or `settings.name = \"x\"`. It is a statement and changes the object in place; nest Property nodes to reach deeper fields.",
    inputs: [any("obj", "Object"), any("value", "Value")],
    outputs: [],
    isStatement: true,
    defaults: { name: "" },
    fields: [{ id: "name", label: "Field" }],
    languages: STRUCTURED_LANGUAGES,
  },
  {
    id: "list.set",
    code: "items[index] = value",
    kind: "setitem",
    label: "Set Item",
    domain: "Data Structures",
    group: "Modify",
    summary: "Write a value into a list or record by index or key.",
    description:
      "Stores Value at Index / Key inside the connected list or record: Python's `items[key] = value`, C-like `items[key] = value`, Java's `put`, Rust's `insert`. This is a statement, not a value, and it changes the container in place.",
    inputs: [any("container", "List / Object"), any("index", "Index / Key"), any("value", "Value")],
    outputs: [],
    isStatement: true,
    defaults: {},
    languages: STRUCTURED_LANGUAGES,
  },

  // ---- Math ----
  binary("math.add", "Add", "Arithmetic", "+", "Adds two numbers (a + b).", "Adds Left and Right and outputs the sum. The most basic arithmetic node; chain several to build larger expressions."),
  binary("math.sub", "Subtract", "Arithmetic", "-", "Subtracts Right from Left (a - b).", "Outputs Left minus Right. Order matters: the Left input is the minuend and the Right input is the subtrahend."),
  binary("math.mul", "Multiply", "Arithmetic", "*", "Multiplies two numbers (a * b).", "Outputs the product of Left and Right. Use for scaling, area, and repeated addition."),
  binary("math.div", "Divide", "Arithmetic", "/", "Divides Left by Right (a / b).", "Outputs Left divided by Right. In most target languages dividing by zero raises an error, so guard the Right input."),
  binary("math.mod", "Modulo", "Arithmetic", "%", "Remainder of Left / Right (a % b).", "Outputs the remainder after dividing Left by Right. Commonly used to test even/odd or to wrap indices."),
  {
    id: "math.neg",
    code: "-value",
    kind: "unary",
    label: "Negate",
    domain: "Math",
    group: "Arithmetic",
    summary: "Flips the sign of a number (-a).",
    description: "Outputs the arithmetic negation of the input, i.e. multiplies it by -1. Useful for representing negative values built from positive literals.",
    inputs: [num("a", "Value")],
    outputs: [num("result", "Result")],
    defaults: { op: "-" },
  },

  // ---- Logic ----
  comparison("logic.eq", "Equal", "==", "True when Left equals Right (a == b)."),
  comparison("logic.neq", "Not Equal", "!=", "True when Left differs from Right (a != b)."),
  comparison("logic.lt", "Less Than", "<", "True when Left is less than Right (a < b)."),
  comparison("logic.lte", "Less or Equal", "<=", "True when Left is at most Right (a <= b)."),
  comparison("logic.gt", "Greater Than", ">", "True when Left is greater than Right (a > b)."),
  comparison("logic.gte", "Greater or Equal", ">=", "True when Left is at least Right (a >= b)."),
  {
    id: "logic.and",
    code: "a and b",
    kind: "binary",
    label: "And",
    domain: "Logic",
    group: "Logical",
    summary: "True when both inputs are true (a and b).",
    description: "Outputs true only when both Left and Right are true. Use to combine multiple conditions into one If/While condition.",
    inputs: [bool("a", "Left"), bool("b", "Right")],
    outputs: [bool("result", "Result")],
    defaults: { op: "and" },
  },
  {
    id: "logic.or",
    code: "a or b",
    kind: "binary",
    label: "Or",
    domain: "Logic",
    group: "Logical",
    summary: "True when either input is true (a or b).",
    description: "Outputs true when at least one of Left or Right is true. Use to express alternative conditions.",
    inputs: [bool("a", "Left"), bool("b", "Right")],
    outputs: [bool("result", "Result")],
    defaults: { op: "or" },
  },
  {
    id: "logic.not",
    code: "not value",
    kind: "unary",
    label: "Not",
    domain: "Logic",
    group: "Logical",
    summary: "Inverts a Boolean (not a).",
    description: "Outputs the logical negation of the input: true becomes false and vice versa. Handy for inverting a comparison result.",
    inputs: [bool("a", "Value")],
    outputs: [bool("result", "Result")],
    defaults: { op: "not" },
  },

  // ---- I/O ----
  {
    id: "io.print",
    code: "print(value)",
    kind: "print",
    label: "Print",
    domain: "I/O",
    group: "Console",
    summary: "Write a value to standard output.",
    description:
      "Prints the connected Value to the console/standard output followed by a newline. Connect strings, numbers, booleans, or any expression. This is the primary way to observe what a generated program is doing.",
    inputs: [any("value", "Value")],
    outputs: [],
    isStatement: true,
    defaults: {},
  },

  // ---- Functions / calls ----
  {
    id: "call.fn",
    code: "name(arg0, arg1)",
    kind: "call",
    label: "Call Function",
    domain: "Functions",
    group: "Invocation",
    summary: "Invoke a named function with arguments.",
    description:
      "Calls a function by name with the connected arguments and (optionally) outputs its return value. Use it to invoke functions defined with a Function node, or built-in library functions. The generator maps the call to the target language's syntax.",
    inputs: [any("arg0", "Arg 0"), any("arg1", "Arg 1")],
    outputs: [any("result", "Result")],
    isStatement: false,
    defaults: { fnName: "myFunction", extra: "" },
    fields: [{ id: "extra", label: "Extra args" }],
  },
  {
    id: "call.len",
    code: "len(value)",
    kind: "call",
    label: "Length",
    domain: "Functions",
    group: "Built-in",
    summary: "Length/size of a list or string.",
    description: "Outputs the number of elements in a list or characters in a string, mapping to the target language's length operation (len, size, Length, etc.).",
    inputs: [any("arg0", "Value")],
    outputs: [num("result", "Length")],
    defaults: { fnName: "length" },
  },

  // ---- Data structures ----
  {
    id: "list.literal",
    code: "[1, 2, 3]",
    kind: "literal",
    label: "List",
    domain: "Data Structures",
    group: "Literals",
    summary: "A list literal of values.",
    description:
      "A literal list (array/slice/vector) of values. Edit the Value field as a comma-separated list. The generator emits the correct literal syntax per language (e.g. [..] in Rust, [] in Go, new[]{..} in C#).",
    inputs: [],
    outputs: [{ id: "value", label: "List", type: "list" }],
    defaults: { value: "1, 2, 3" },
    languages: LIST_LANGUAGES,
  },

  // ---- Strings ----
  {
    id: "str.concat",
    code: "a + b",
    kind: "binary",
    label: "Concatenate",
    domain: "Strings",
    group: "Join",
    summary: "Join two strings end to end.",
    description: "Outputs Left followed by Right as a single string. The generator uses the idiomatic concatenation for the target language.",
    inputs: [
      { id: "a", label: "Left", type: "string" },
      { id: "b", label: "Right", type: "string" },
    ],
    outputs: [{ id: "result", label: "Result", type: "string" }],
    defaults: { op: "+" },
    languages: TEXT_LANGUAGES,
  },

  // ---- Standard library (math, strings, lists, conversions) ----
  ...BUILTIN_DEFINITIONS,
];

/**
 * A stylesheet has no statements, conditions, loops, functions or output, so
 * those nodes are not offered for CSS. They are hidden rather than emitted as
 * broken CSS; a graph switched to CSS from another target gets a validation
 * warning for each one it still carries.
 */
const CSS_UNSUPPORTED = new Set([
  "flow.if",
  "flow.while",
  "flow.foreach",
  "flow.func",
  "flow.return",
  "flow.expr",
  "flow.break",
  "flow.continue",
  "io.print",
  "call.fn",
  "call.len",
  "lit.boolean",
  "lit.null",
  "logic.and",
  "logic.or",
  "logic.not",
  "logic.eq",
  "logic.neq",
  "logic.lt",
  "logic.lte",
  "logic.gt",
  "logic.gte",
  "math.mod",
]);

const CODE_LANGUAGES = ([
  "python",
  "cpp",
  "csharp",
  "go",
  "rust",
  "java",
  "javascript",
  "typescript",
  "php",
  "ruby",
  "dart",
  "powershell",
  "bash",
  "swift",
  "pascal",
  "c",
  "cilk",
  "zig",
  "lisp",
  "lua",
  "perl",
  "sql",
  "hlsl",
  "rpg",
  "lean",
  "julia",
  "asm",
] as LanguageId[]).filter((id) => id !== "css");

/** Bash has no list value, so a For Each over one has nothing to walk. */
for (const def of NODE_DEFINITIONS) {
  if (CSS_UNSUPPORTED.has(def.id) && !def.languages) def.languages = CODE_LANGUAGES;
  if (PASCAL_UNSUPPORTED.has(def.id)) {
    def.languages = (def.languages ?? CODE_LANGUAGES).filter((id) => id !== "pascal");
  }
  // FPC has try..except, and the generator now writes it.
  if (def.id === "flow.try" && def.languages && !def.languages.includes("pascal")) {
    def.languages = [...def.languages, "pascal"];
  }
  if (C_UNSUPPORTED.has(def.id)) {
    def.languages = (def.languages ?? CODE_LANGUAGES).filter((id) => id !== "c" && id !== "cilk");
  }
  if (ZIG_UNSUPPORTED.has(def.id)) {
    def.languages = (def.languages ?? CODE_LANGUAGES).filter((id) => id !== "zig");
  }
  if (LISP_UNSUPPORTED.has(def.id)) {
    def.languages = (def.languages ?? CODE_LANGUAGES).filter((id) => id !== "lisp");
  }
  if (HLSL_UNSUPPORTED.has(def.id)) {
    // A node with no list of its own is available everywhere, CSS included; the
    // HLSL gate must keep that list intact and only remove this one target.
    const allowed = def.languages ?? (Object.keys(LANGUAGE_LABELS) as LanguageId[]);
    def.languages = allowed.filter((id) => id !== "hlsl");
  }
  for (const [language, unsupported] of [
    ["rpg", RPG_UNSUPPORTED],
    ["lean", LEAN_UNSUPPORTED],
    ["julia", JULIA_UNSUPPORTED],
  ] as const) {
    if (!unsupported.has(def.id)) continue;
    const allowed = def.languages ?? (Object.keys(LANGUAGE_LABELS) as LanguageId[]);
    def.languages = allowed.filter((id) => id !== language);
  }
}

export const DEFINITION_MAP: Record<string, NodeDefinition> = Object.fromEntries(
  NODE_DEFINITIONS.map((d) => [d.id, d]),
);

/** Domain accent colors used by the palette and node headers. */
export const DOMAIN_COLORS: Record<string, string> = {
  Flow: "#f59e0b",
  Variables: "#22c55e",
  Values: "#06b6d4",
  Math: "#3b82f6",
  Logic: "#a855f7",
  "Data Structures": "#ec4899",
  Strings: "#14b8a6",
  "I/O": "#ef4444",
  Functions: "#eab308",
};

/** Ordered list of domains for stable palette rendering. */
export const DOMAIN_ORDER = [
  "Flow",
  "Variables",
  "Values",
  "Math",
  "Logic",
  "Strings",
  "Data Structures",
  "I/O",
  "Functions",
];

export function getDefinition(id: string): NodeDefinition | undefined {
  return DEFINITION_MAP[id];
}

/**
 * Node definitions available for a target language. Nodes that declare a
 * `languages` list are only shown for those languages; nodes without one are
 * available everywhere. This keeps the palette scoped to what the selected
 * language can actually express.
 */
export function definitionsForLanguage(language: string): NodeDefinition[] {
  return NODE_DEFINITIONS.filter(
    (d) => !d.languages || (d.languages as readonly string[]).includes(language),
  );
}

/** Domains (in display order) that contain at least one node for a language. */
export function domainsForLanguage(language: string): string[] {
  const present = new Set(definitionsForLanguage(language).map((d) => d.domain));
  return DOMAIN_ORDER.filter((d) => present.has(d));
}