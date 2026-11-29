import type { LanguageId } from "../../model/types";
import type { DocEntry } from "../types";
import { CPP_DOCS } from "./cpp";
import { CSHARP_DOCS } from "./csharp";
import { GO_DOCS } from "./go";
import { JAVA_DOCS } from "./java";
import { LUA_DOCS } from "./lua";
import { PERL_DOCS } from "./perl";
import { PYTHON_DOCS } from "./python";
import { RUST_DOCS } from "./rust";
import { CSS_DOCS, JAVASCRIPT_DOCS, PHP_DOCS, TYPESCRIPT_DOCS } from "./web";
import { BASH_DOCS, DART_DOCS, POWERSHELL_DOCS, RUBY_DOCS } from "./scripting";

/**
 * Expanded teaching entries per target, merged after the compact core
 * reference in api.ts. Kept in separate files so each language can grow
 * without touching the others.
 */
export const EXTRA: Record<LanguageId, DocEntry[]> = {
  python: PYTHON_DOCS,
  cpp: CPP_DOCS,
  csharp: CSHARP_DOCS,
  go: GO_DOCS,
  rust: RUST_DOCS,
  java: JAVA_DOCS,
  javascript: JAVASCRIPT_DOCS,
  typescript: TYPESCRIPT_DOCS,
  php: PHP_DOCS,
  ruby: RUBY_DOCS,
  dart: DART_DOCS,
  powershell: POWERSHELL_DOCS,
  bash: BASH_DOCS,
  swift: [],
  pascal: [],
  c: [],
  cilk: [],
  zig: [],
  lisp: [],
  lua: LUA_DOCS,
  perl: PERL_DOCS,
  sql: [],
  hlsl: [],
  css: CSS_DOCS,
  rpg: [],
  lean: [],
  julia: [],
  asm: [],
};
