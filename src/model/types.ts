import type { Edge, Node } from "@xyflow/react";

export type LanguageId =
  | "python"
  | "cpp"
  | "csharp"
  | "go"
  | "rust"
  | "java"
  | "lua"
  | "perl"
  | "sql"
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
  lua: "Lua",
  perl: "Perl",
  sql: "SQL (PostgreSQL)",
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
  lua: "main.lua",
  perl: "main.pl",
  sql: "main.sql",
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
  lua: "Lua 5.3+ script — lua main.lua; no build step.",
  perl: "Perl 5 script — perl main.pl; no build step.",
  sql: "PostgreSQL PL/pgSQL — run in psql; output appears as NOTICE lines.",
  asm: "Linux x86-64, GAS syntax — gcc -nostdlib main.s -o main",
};