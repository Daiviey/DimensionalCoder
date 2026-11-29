import type { Edge, Node } from "@xyflow/react";

export type LanguageId =
  | "python"
  | "cpp"
  | "csharp"
  | "go"
  | "rust"
  | "java"
  | "javascript"
  | "typescript"
  | "php"
  | "ruby"
  | "dart"
  | "powershell"
  | "bash"
  | "swift"
  | "pascal"
  | "c"
  | "cilk"
  | "zig"
  | "lisp"
  | "lua"
  | "perl"
  | "sql"
  | "hlsl"
  | "css"
  | "rpg"
  | "lean"
  | "julia"
  | "asm";

export type PortType =
  | "any"
  | "number"
  | "string"
  | "boolean"
  | "list"
  | "object";

export interface PortDef {
  /** stable id within the definition, e.g. "a", "b", "value" */
  id: string;
  label: string;
  type: PortType;
}

/**
 * An editable text field on a node (a method name, a member name, extra
 * arguments). The value lives in the node's data under `id`.
 */
export interface FieldOption {
  value: string;
  label: string;
}

export interface FieldDef {
  id: string;
  label: string;
  width?: string;
  /** Show a multi-line text area with this many rows instead of a single line. */
  rows?: number;
  /** Fixed choices for a select field. */
  options?: FieldOption[];
  /** Fill a select field from the target's library catalog. */
  libraryOptions?: boolean;
}

/** The semantic category of a node, understood by every code generator. */
export type NodeKind =
  | "start"
  | "literal"
  | "variable"
  | "declare"
  | "assign"
  | "setitem"
  | "setprop"
  | "with"
  | "foreach"
  | "binary"
  | "unary"
  | "call"
  | "builtin"
  | "print"
  | "comment"
  | "raw"
  | "expr"
  | "break"
  | "continue"
  | "import"
  | "if"
  | "while"
  | "func"
  | "return"
  | "raise"
  | "try"
  | "switch"
  | "assert"
  | "exit"
  | "group";

export interface NodeDefinition {
  /** unique definition id, e.g. "math.add" */
  id: string;
  kind: NodeKind;
  label: string;
  /** top-level domain, e.g. "Math" */
  domain: string;
  /** functionality sub-category, e.g. "Arithmetic" */
  group: string;
  /** one-line summary shown in the palette */
  summary: string;
  /** thorough tooltip explaining when/why to use the node */
  description: string;
  /**
   * The code shape the node writes, in Python, appended to its tooltip so the
   * reader sees the structure and not only the prose. Standard-library nodes
   * take their line from the target's own API table instead.
   */
  code?: string;
  inputs: PortDef[];
  outputs: PortDef[];
  /**
   * How many leading inputs must be wired. Later pins are optional, so leaving
   * them empty is not a problem: Method Call takes up to three arguments.
   */
  requiredParams?: number;
  /** default editable field values for new instances */
  defaults?: Record<string, string>;
  /** text fields to render and edit on the node body */
  fields?: FieldDef[];
  /**
   * Element type a standard-library node's list result holds. Java needs it to
   * write `List<String>` for Split Text, where an untyped list would default to
   * numbers and fail to compile.
   */
  outputElement?: PortType;
  /** whether the node participates in exec (flow) sequencing */
  isStatement?: boolean;
  /**
   * Languages that can express this node. Omit to mean "all languages".
   * Used by the palette to hide nodes that the selected target cannot represent.
   */
  languages?: LanguageId[];
}

/** Editable per-instance data stored on each React Flow node. */
export interface GraphNodeData extends Record<string, unknown> {
  definitionId: string;
  label: string;
  /** literal value */
  value?: string;
  /** variable name for declare / assign / variable */
  varName?: string;
  /** operator for binary / unary */
  op?: string;
  /** function name for call */
  fnName?: string;
  /** first parameter name for a Function definition (empty = no parameter) */
  param0?: string;
  /** second parameter name for a Function definition (empty = no parameter) */
  param1?: string;
  /** further parameter names for a Function definition */
  param2?: string;
  param3?: string;
  param4?: string;
  param5?: string;
  /** comment text */
  text?: string;
  /** builtin spec id for standard-library nodes, e.g. "str.upper" */
  builtin?: string;
  /** SQL type kept from an imported DECLARE section, e.g. "text[]". */
  declType?: string;
  /** SQL return type kept from an imported function header, e.g. "bigint". */
  returnType?: string;
  /** Library id chosen on an Import node, e.g. "json". */
  library?: string;
}

export type BlueprintNode = Node<GraphNodeData, string>;
export type BlueprintEdge = Edge;

export interface GraphDocument {
  nodes: BlueprintNode[];
  edges: BlueprintEdge[];
  language: LanguageId;
}

/** Handle id helpers so the UI and generators agree on naming. */
export const H = {
  execIn: "execIn",
  execOut: "execOut",
  execOutThen: "execOutThen",
  execOutElse: "execOutElse",
  execOutBody: "execOutBody",
  execOutCatch: "execOutCatch",
  execOutFinally: "execOutFinally",
  execOutCase0: "execOutCase0",
  execOutCase1: "execOutCase1",
  execOutCase2: "execOutCase2",
  execOutDefault: "execOutDefault",
  dataIn: (port: string) => `in-${port}`,
  dataOut: (port: string) => `out-${port}`,
} as const;

export const LANGUAGE_LABELS: Record<LanguageId, string> = {
  python: "Python",
  cpp: "C++",
  csharp: "C#",
  go: "Go",
  rust: "Rust",
  java: "Java",
  javascript: "JavaScript",
  typescript: "TypeScript",
  php: "PHP",
  ruby: "Ruby",
  dart: "Dart",
  powershell: "PowerShell",
  bash: "Bash",
  swift: "Swift",
  pascal: "Pascal",
  c: "C",
  cilk: "Cilk",
  zig: "Zig",
  lisp: "Lisp",
  lua: "Lua",
  perl: "Perl",
  sql: "SQL (PostgreSQL)",
  hlsl: "HLSL (pixel shader)",
  css: "CSS (stylesheet)",
  rpg: "RPG (ILE free-form)",
  lean: "Lean 4",
  julia: "Julia",
  asm: "Assembly (x86-64)",
};

/** Source file name used when exporting each target. */
export const LANGUAGE_FILES: Record<LanguageId, string> = {
  python: "main.py",
  cpp: "main.cpp",
  csharp: "Program.cs",
  go: "main.go",
  rust: "main.rs",
  java: "Main.java",
  javascript: "main.mjs",
  typescript: "main.ts",
  php: "index.php",
  ruby: "main.rb",
  dart: "main.dart",
  powershell: "main.ps1",
  bash: "main.sh",
  swift: "main.swift",
  pascal: "main.pas",
  c: "main.c",
  cilk: "main.cilk.c",
  zig: "main.zig",
  lisp: "main.lisp",
  lua: "main.lua",
  perl: "main.pl",
  sql: "main.sql",
  hlsl: "main.hlsl",
  css: "styles.css",
  rpg: "main.rpgle",
  lean: "main.lean",
  julia: "main.jl",
  asm: "main.s",
};

/** One-line runtime note shown next to each target in the code panel. */
export const LANGUAGE_NOTES: Record<LanguageId, string> = {
  python: "Runs with Python 3 — no build step.",
  cpp: "C++17 console program — g++ main.cpp -std=c++17 -o main",
  csharp: ".NET console app — dotnet run after adding it to a console project.",
  go: "Go program — go run main.go",
  rust: "Single-file Rust program — rustc main.rs",
  java: "Single-file Java program — javac Main.java && java Main",
  javascript: "ES module for Node — node main.mjs (browser: use a <script type=\"module\">)",
  typescript: "TypeScript module — npx tsc main.ts --target es2022 && node main.js",
  php: "PHP 8 CLI script — php index.php (prints outside <?php are browser output)",
  ruby: "Ruby 3 script — ruby main.rb; no build step.",
  dart: "Dart 3 program — dart run main.dart",
  powershell: "PowerShell 7 script — pwsh main.ps1",
  bash: "Bash 5 script — bash main.sh; arithmetic is integer-only.",
  swift: "Swift 5 program — swift main.swift (or swiftc main.swift -o main).",
  pascal: "Free Pascal program — fpc main.pas (whole numbers only).",
  c: "C11 program — cc -std=c11 main.c -o main (whole numbers and text).",
  cilk: "Cilk Plus program — cc -fcilkplus main.cilk.c -o main (needs a Cilk-enabled compiler).",
  zig: "Zig 0.11+ program — zig run main.zig (integers only).",
  lisp: "Common Lisp — sbcl --script main.lisp (numbers, text and procedures).",
  lua: "Lua 5.3+ script — lua main.lua; no build step.",
  perl: "Perl 5 script — perl main.pl; no build step.",
  sql: "PostgreSQL PL/pgSQL — run in psql; output appears as NOTICE lines.",
  hlsl: "HLSL pixel shader — Check syntax compiles ps_5_0 with fxc from the Windows SDK; a shader has no program to run.",
  css: "Stylesheet — link it with <link rel=\"stylesheet\"> or @import it; no program runs.",
  rpg: "ILE RPG free-form — runs on IBM i; there is no local compiler, so Run and Check syntax say so instead of pretending.",
  lean: "Lean 4 — lean main.lean (elan/lake); Check syntax uses the local lean when it is installed.",
  julia: "Julia 1.x program — julia main.jl; no build step.",
  asm: "Linux x86-64, GAS syntax — gcc -nostdlib main.s -o main",
};