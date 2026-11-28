import type { BlueprintEdge, BlueprintNode, LanguageId } from "../model/types";
import type { CodeGenerator, GenerateResult } from "./types";
import { PythonGenerator } from "./python";
import { makeCpp, makeCSharp, makeGo, makeJava, makeRust } from "./clike";
import { LuaGenerator } from "./lua";
import { PerlGenerator } from "./perl";
import { SqlGenerator } from "./sql";
import { AsmGenerator } from "./asm";

const factories: Record<
  LanguageId,
  (nodes: BlueprintNode[], edges: BlueprintEdge[]) => CodeGenerator
> = {
  python: (n, e) => new PythonGenerator(n, e),
  cpp: makeCpp,
  csharp: makeCSharp,
  go: makeGo,
  rust: makeRust,
  java: makeJava,
  lua: (n, e) => new LuaGenerator(n, e),
  perl: (n, e) => new PerlGenerator(n, e),
  sql: (n, e) => new SqlGenerator(n, e),
  asm: (n, e) => new AsmGenerator(n, e),
};

export const LANGUAGE_ORDER = Object.keys(factories) as LanguageId[];

export function generateCode(
  language: LanguageId,
  nodes: BlueprintNode[],
  edges: BlueprintEdge[],
): GenerateResult {
  const factory = factories[language];
  if (!factory) {
    return { code: "", warnings: [`No generator for language "${language}".`] };
  }
  return factory(nodes, edges).generate();
}

/** Generate every supported target from the same graph. */
export function generateAll(
  nodes: BlueprintNode[],
  edges: BlueprintEdge[],
): Record<LanguageId, GenerateResult> {
  const result = {} as Record<LanguageId, GenerateResult>;
  for (const language of LANGUAGE_ORDER) {
    result[language] = factories[language](nodes, edges).generate();
  }
  return result;
}
