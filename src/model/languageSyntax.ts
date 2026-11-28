import type { LanguageId } from "./types";

/**
 * Per-target syntax shown by the canvas.
 *
 * Node fields store canonical values (for example `and`, `!=` and `true`), so a
 * graph keeps its meaning when the target changes. This table only changes how
 * those values are labelled and which example text an empty field shows; the
 * generators still decide the emitted code.
 */
export interface LanguageSyntax {
  /** Line-comment prefix, used by the preview panel's empty state. */
  comment: string;
  /** Operators as the target spells them. Keys are the canvas' canonical ops. */
  operators: Record<string, string>;
  /** Empty preview text for this target. */
  emptySource: string;
}

export const LANGUAGE_SYNTAX: Record<LanguageId, LanguageSyntax> = {
  python: {
    comment: "#",
    operators: { and: "and", or: "or", not: "not", "==": "==", "!=": "!=" },
    emptySource: "# nothing to write yet — add a Start node",
  },
  cpp: {
    comment: "//",
    operators: { and: "&&", or: "||", not: "!", "==": "==", "!=": "!=" },
    emptySource: "// nothing to write yet — add a Start node",
  },
  csharp: {
    comment: "//",
    operators: { and: "&&", or: "||", not: "!", "==": "==", "!=": "!=" },
    emptySource: "// nothing to write yet — add a Start node",
  },
  go: {
    comment: "//",
    operators: { and: "&&", or: "||", not: "!", "==": "==", "!=": "!=" },
    emptySource: "// nothing to write yet — add a Start node",
  },
  rust: {
    comment: "//",
    operators: { and: "&&", or: "||", not: "!", "==": "==", "!=": "!=" },
    emptySource: "// nothing to write yet — add a Start node",
  },
  java: {
    comment: "//",
    operators: { and: "&&", or: "||", not: "!", "==": "==", "!=": "!=" },
    emptySource: "// nothing to write yet — add a Start node",
  },
  lua: {
    comment: "--",
    operators: { and: "and", or: "or", not: "not", "==": "==", "!=": "~=" },
    emptySource: "-- nothing to write yet — add a Start node",
  },
  perl: {
    comment: "#",
    operators: { and: "&&", or: "||", not: "!", "==": "==", "!=": "!=" },
    emptySource: "# nothing to write yet — add a Start node",
  },
  sql: {
    comment: "--",
    operators: { and: "AND", or: "OR", not: "NOT", "==": "=", "!=": "<>" },
    emptySource: "-- nothing to write yet — add a Start node",
  },
  asm: {
    comment: "#",
    operators: { and: "and", or: "or", not: "not", "==": "==", "!=": "!=" },
    emptySource: "# nothing to write yet — add a Start node",
  },
};

/** Example text shown in an empty field, keyed by `definitionId.field`. */
const PLACEHOLDERS: Record<string, Partial<Record<LanguageId, string>>> = {
  "flow.func.signature": {
    python: "a, b = 1",
    cpp: "long a, long b",
    csharp: "long a, long b",
    go: "a int64, b int64",
    rust: "a: i64, b: i64",
    java: "long a, long b",
    lua: "a, b",
    perl: "a, b",
    sql: "a bigint, b bigint",
    asm: "parameters are not supported",
  },
  "flow.foreach.header": {
    python: "item in items",
    cpp: "item : items",
    csharp: "item in items",
    go: "_, item := range items",
    rust: "item in items",
    java: "item : items",
    lua: "_, item in ipairs(items)",
    perl: "my $item (items)",
    sql: "item IN ARRAY items",
    asm: "not supported",
  },
  "flow.try.errorName": {
    python: "error",
    cpp: "error",
    csharp: "error",
    go: "error",
    rust: "error",
    java: "error",
    lua: "error",
    perl: "error",
    sql: "error",
    asm: "not supported",
  },
  "flow.try.catchType": {
    python: "ValueError",
    cpp: "std::exception",
    csharp: "Exception",
    go: "any",
    rust: "Box<dyn Any>",
    java: "Exception",
    lua: "error",
    perl: "$@",
    sql: "OTHERS",
    asm: "not supported",
  },
};

/**
 * Default text for fields whose content is itself source code.
 *
 * A new Raw Code or Import node should start with a valid line for the target,
 * not a Python line that would not compile after the target changes.
 */
const TEXT_DEFAULTS: Record<string, Partial<Record<LanguageId, string>>> = {
  "flow.raw.text": {
    python: "# raw code here",
    cpp: "// raw code here",
    csharp: "// raw code here",
    go: "// raw code here",
    rust: "// raw code here",
    java: "// raw code here",
    lua: "-- raw code here",
    perl: "# raw code here",
    sql: "-- raw code here",
    asm: "# raw code here",
  },
  "flow.import.text": {
    python: "import math",
    cpp: "#include <cmath>",
    csharp: "using System;",
    go: 'import "fmt"',
    rust: "use std::f64::consts::PI;",
    java: "import java.util.*;",
    lua: 'local math = require("math")',
    perl: "use Math::Trig;",
    sql: "-- SQL has no import statement",
    asm: "# the Assembly target has no imports",
  },
};

/** How this target spells a canonical canvas operator. */
export function operatorLabel(language: LanguageId, op: string): string {
  return LANGUAGE_SYNTAX[language].operators[op] ?? op;
}

/** Example text for an empty node field, or empty when there is nothing to say. */
export function fieldPlaceholder(
  definitionId: string,
  fieldId: string,
  language: LanguageId,
): string {
  const key = `${definitionId}.${fieldId}`;
  return PLACEHOLDERS[key]?.[language] ?? TEXT_DEFAULTS[key]?.[language] ?? "";
}

/** The target-specific default text for a source-carrying field. */
export function defaultNodeText(
  definitionId: string,
  fieldId: string,
  language: LanguageId,
): string | undefined {
  return TEXT_DEFAULTS[`${definitionId}.${fieldId}`]?.[language];
}

/** Whether a value is one of the built-in defaults for this field. */
export function isKnownNodeText(
  definitionId: string,
  fieldId: string,
  value: string,
): boolean {
  const defaults = TEXT_DEFAULTS[`${definitionId}.${fieldId}`];
  return !!defaults && Object.values(defaults).includes(value);
}

/** The preview panel's empty-state line, written as a comment for the target. */
export function emptySource(language: LanguageId): string {
  return LANGUAGE_SYNTAX[language].emptySource;
}
