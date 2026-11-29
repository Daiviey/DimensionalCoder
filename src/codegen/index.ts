import type { BlueprintEdge, BlueprintNode, LanguageId } from "../model/types";
import type { CodeGenerator, GenerateResult } from "./types";
import { PythonGenerator } from "./python";
import { makeCpp, makeCSharp, makeGo, makeJava, makeRust } from "./clike";
import { makeJavaScript, makeTypeScript } from "./web";
import { PhpGenerator } from "./php";
import { CssGenerator } from "./css";
import { makeRuby } from "./ruby";
import { makeDart } from "./dart";
import { makePowerShell } from "./powershell";
import { BashGenerator } from "./bash";
import { makeSwift } from "./swift";
import { makePascal } from "./pascal";
import { makeC, makeCilk } from "./c";
import { makeZig } from "./zig";
import { makeLisp } from "./lisp";
import { LuaGenerator } from "./lua";
import { PerlGenerator } from "./perl";
import { SqlGenerator } from "./sql";
import { makeHlsl } from "./hlsl";
import { makeRpg } from "./rpg";
import { makeLean } from "./lean";
import { makeJulia } from "./julia";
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
  javascript: makeJavaScript,
  typescript: makeTypeScript,
  php: (n, e) => new PhpGenerator(n, e),
  ruby: makeRuby,
  dart: makeDart,
  powershell: makePowerShell,
  bash: (n, e) => new BashGenerator(n, e),
  swift: makeSwift,
  pascal: makePascal,
  c: makeC(false),
  cilk: makeCilk,
  zig: makeZig,
  lisp: makeLisp,
  lua: (n, e) => new LuaGenerator(n, e),
  perl: (n, e) => new PerlGenerator(n, e),
  sql: (n, e) => new SqlGenerator(n, e),
  hlsl: makeHlsl,
  css: (n, e) => new CssGenerator(n, e),
  rpg: makeRpg,
  lean: makeLean,
  julia: makeJulia,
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
