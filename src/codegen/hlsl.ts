import type { BlueprintEdge, BlueprintNode } from "../model/types";
import { CLikeGenerator, type Cfg } from "./clike";

/**
 * HLSL (Shader Model 5 pixel shader).
 *
 * A shader is not a console program: there is no output stream, so nothing can
 * be printed. The generator writes one pixel-shader entry,
 *
 *     float4 main(float2 uv : TEXCOORD0) : SV_Target
 *
 * and the graph accumulates its result into the `color` variable the entry
 * declares and returns. That variable is the tour's observable output; Print,
 * lists, records, errors and text are not offered for this target at all (see
 * `HLSL_UNSUPPORTED` in the registry), so a graph cannot reach for them.
 *
 * Loops are bounded by construction: a While gets an iteration guard and a
 * counted For is the C-style `for (int i = 0; i < n; i++)` that a compiler can
 * unroll.
 */

/** Words HLSL reserves, plus the entry point's own names. */
const HLSL_RESERVED = new Set([
  "asm",
  "bool",
  "break",
  "case",
  "cbuffer",
  "centroid",
  "class",
  "column_major",
  "compile",
  "compile_fragment",
  "const",
  "continue",
  "default",
  "discard",
  "do",
  "double",
  "else",
  "export",
  "extern",
  "false",
  "float",
  "float1",
  "float2",
  "float3",
  "float4",
  "float2x2",
  "float3x3",
  "float4x4",
  "for",
  "half",
  "if",
  "in",
  "inline",
  "inout",
  "int",
  "int1",
  "int2",
  "int3",
  "int4",
  "line",
  "linear",
  "main",
  "matrix",
  "min16float",
  "namespace",
  "nointerpolation",
  "noperspective",
  "out",
  "packoffset",
  "pass",
  "precise",
  "return",
  "register",
  "sampler",
  "sampler2D",
  "shared",
  "static",
  "struct",
  "switch",
  "tbuffer",
  "technique",
  "texture",
  "texture2D",
  "true",
  "typedef",
  // The entry point's parameter; a local of the same name would not compile.
  "uv",
  "uint",
  "uint1",
  "uint2",
  "uint3",
  "uint4",
  "uniform",
  "vector",
  "void",
  "volatile",
  "while",
]);

/** The colour the entry point declares, accumulates and returns. */
const OUTPUT = "color";

/** Iterations a While may take before the guard stops it. */
const LOOP_LIMIT = 1024;

const indent = (lines: string[], unit: string) =>
  lines.map((line) => (line.length ? unit + line : line));

class HlslGenerator extends CLikeGenerator {
  protected reservedNames(): ReadonlySet<string> {
    return HLSL_RESERVED;
  }

  /**
   * HLSL has no unbounded loop guarantee a compiler can rely on, so every While
   * carries a counter that stops it after `LOOP_LIMIT` passes. The counter has a
   * unique name per loop so nested loops cannot shadow each other's progress.
   */
  protected whileHeader(cond: string): string {
    const guard = `studio_loop_${this.blockId()}`;
    return `int ${guard} = 0;\nwhile (${cond} && ${guard}++ < ${LOOP_LIMIT}) {`;
  }
}

/**
 * The type with which the graph already declares the accumulator itself: a
 * Declare node named `color`, or Raw Code such as `float4 color = tex2D(...);`.
 * Declaring it twice would not compile, so the entry point only adds the default
 * when it is absent, and splats a scalar declaration into RGBA on the way out.
 */
const colorDeclaration = (lines: string[]): string | null => {
  for (const line of lines) {
    const match =
      /^\s*(float[1-4]?|half[1-4]?|min16float[1-4]?|int[1-4]?|uint[1-4]?|bool[1-4]?|double[1-4]?)\s+color\b/.exec(
        line,
      );
    if (match) return match[1];
  }
  return null;
};

export const makeHlsl = (nodes: BlueprintNode[], edges: BlueprintEdge[]) => {
  const cfg = {
    id: "hlsl",
    label: "HLSL",
    indentUnit: "    ",
    // Text is not part of this target. A graph that still carries a string gets
    // a numeric zero and a warning rather than an identifier HLSL cannot parse.
    litString: () => "0.0",
    litList: () => "0",
    binOp: (op, a, b) => {
      // `%` is integer-only in HLSL; the canvas's numbers are floats, so the
      // modulo goes through fmod, which keeps the expression a value.
      if (op === "%") return `fmod(${a}, ${b})`;
      return `(${a} ${op} ${b})`;
    },
    unaryOp: (op, a) => `(${op}${a})`,
    lengthExpr: () => "0",
    concatExpr: (a) => a,
    stmtDeclare: (name, value, type) =>
      `${type === "boolean" ? "bool" : "float"} ${name} = ${value};`,
    stmtPrint: (value) =>
      `// Print is not available in a shader; \`${OUTPUT}\` carries the result (${value}).`,
    ifHeader: (cond) => `if (${cond}) {`,
    whileHeader: (cond) => `while (${cond}) {`,
    // No for-each: the target has no list value. A counted `range` header still
    // becomes the bounded loop a shader wants.
    forEachHeader: () => null,
    countedHeader: (name, from, to, step) =>
      `for (int ${name} = ${from}; ${name} < ${to}; ${name} += ${step}) {`,
    funcHeader: (name, ret, params) => {
      const type = ret === "void" ? "void" : ret === "boolean" ? "bool" : "float";
      return `${type} ${name}(${params}) {`;
    },
    paramType: (type) => (type === "boolean" ? "bool" : "float"),
    closeBlock: "}",
    semi: ";",
    nullLiteral: "0.0",
    objectLiteral: () => "0.0",
    stmtRaise: () => "// Raise is not available in a shader.",
    defaultReturn: (type) => (type === "boolean" ? "return false;" : "return 0.0;"),
    // Every path of an HLSL function has to return a value, so the terminal
    // return is written even after an explicit one.
    defaultReturnWhenReturned: true,
    tryHeader: null,
    finallyHeader: "",
    wrap: (main, funcs, info) => {
      const header = [
        "// HLSL pixel shader — the Start node's statements fill this entry point.",
        "// Every loop is bounded, and the result is accumulated in `color` and returned.",
      ];
      if (info.directives.length) header.push("", ...info.directives);
      // A graph may declare the accumulator itself; then the entry only uses it.
      const declared = colorDeclaration([...main, ...funcs]);
      const vector = declared !== null && /[234]$/.test(declared);
      return [
        ...header,
        "",
        ...(funcs.length ? [...funcs, ""] : []),
        "float4 main(float2 uv : TEXCOORD0) : SV_Target",
        "{",
        ...(declared ? [] : [`    float4 ${OUTPUT} = float4(0.0, 0.0, 0.0, 1.0);`]),
        ...indent(main, "    "),
        declared && !vector
          ? `    return float4(${OUTPUT}, ${OUTPUT}, ${OUTPUT}, 1.0);`
          : `    return ${OUTPUT};`,
        "}",
        "",
      ].join("\n");
    },
  } satisfies Cfg;
  return new HlslGenerator(nodes, edges, cfg);
};
