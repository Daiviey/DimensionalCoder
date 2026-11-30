import type { FieldDef, LanguageId, PortDef, PortType } from "./types";
import { attachScriptTargets } from "./scriptBuiltins";
import { attachWebTargets } from "./webBuiltins";
import { attachScriptingTargets } from "./scriptingBuiltins";

/**
 * A standard-library style operation exposed as a node.
 *
 * Every spec carries a native API name per target (shown in the API docs) and
 * an emitter per target, so the palette, the generated code and the reference
 * documentation all come from one source of truth.
 */
export interface EmitCtx {
  /** Report something the target cannot express. */
  warn: (message: string) => void;
  /** A unique label seed for targets that need their own labels. */
  label: (prefix: string) => string;
  /** Static type of each argument, in parameter order. */
  types: PortType[];
  /** The node's own data, for nodes with text fields (method and member names). */
  data: Record<string, unknown>;
  /** Whether each parameter, in parameter order, is actually wired. */
  connected: boolean[];
  /** Declare a package/module the wrapper must import. */
  use: (module: string) => void;
  /**
   * Wrap a value so a member or an index can be taken from it. `a + b` needs
   * brackets before `.mean()` or `[0]`, a name does not.
   */
  receiver: (text: string) => string;
  /** An infix expression, grouped the way the target's grammar needs. */
  infix: (op: string, left: string, right: string) => string;
}

export type BuiltinEmitter = (args: string[], ctx: EmitCtx) => string;

export interface BuiltinSpec {
  /** e.g. "str.upper" — node id becomes "fn.str.upper" */
  id: string;
  label: string;
  domain: string;
  group: string;
  summary: string;
  description: string;
  params: PortDef[];
  output: (PortDef & { name?: string }) | null;
  /** Native API name per target, shown in the docs tab. */
  api: Partial<Record<LanguageId, string>>;
  emit: Partial<Record<LanguageId, BuiltinEmitter>>;
  /** Text fields shown on the node body, e.g. a method name. */
  fields?: FieldDef[];
  /**
   * How many leading parameters must be wired. Pins after this one are optional,
   * so leaving them empty is not a diagnostic: Method Call carries up to three
   * arguments and most code passes fewer.
   */
  requiredParams?: number;
  /**
   * Element type of the list this operation returns. Split Text produces text,
   * so a typed target declares `List<String>` rather than an integer list, and
   * a For Each over the result binds a String.
   */
  outputElement?: PortType;
  /**
   * The operation changes something outside the graph (a file, a device). Such
   * a node is a statement: it carries exec pins, is emitted where it sits in the
   * flow, and has no output pin, so its effect never depends on something
   * reading a result. A value node with no effect stays expression-only.
   */
  sideEffect?: boolean;
}

const num = (id: string, label: string): PortDef => ({ id, label, type: "number" });
const text = (id: string, label: string): PortDef => ({ id, label, type: "string" });
const list = (id: string, label: string): PortDef => ({ id, label, type: "list" });
const any = (id: string, label: string): PortDef => ({ id, label, type: "any" });

const unary = (id: string, label: string): PortDef[] => [num(id, label)];
const numberOut = (label = "Result"): PortDef => ({ id: "result", label, type: "number" });
const stringOut = (label = "Result"): PortDef => ({ id: "result", label, type: "string" });
const boolOut = (label = "Result"): PortDef => ({ id: "result", label, type: "boolean" });
const listOut = (label = "Result"): PortDef => ({ id: "result", label, type: "list" });
const anyOut = (label = "Value"): PortDef => ({ id: "result", label, type: "any" });

/* ------------------------------------------------------------------ */
/* Assembly helpers: every expression leaves one value pushed on the   */
/* machine stack, so these compose by concatenation.                   */
/* ------------------------------------------------------------------ */
const ASM_POP2 = "popq %rcx\npopq %rax";

const asmMin = (a: string, b: string) =>
  `${a}\n${b}\n${ASM_POP2}\ncmpq %rcx, %rax\ncmovgq %rcx, %rax\npushq %rax`;

const asmMax = (a: string, b: string) =>
  `${a}\n${b}\n${ASM_POP2}\ncmpq %rcx, %rax\ncmovlq %rcx, %rax\npushq %rax`;

const asmIdentity = (a: string) => a;

/* ------------------------------------------------------------------ */
/* Helpers for the object/method nodes                                 */
/* ------------------------------------------------------------------ */

/** The node's member text field, cleaned into something every target accepts. */
const memberName = (ctx: EmitCtx) =>
  String(ctx.data.name ?? "")
    .trim()
    .replace(/^\./, "")
    .replace(/[^A-Za-z0-9_$]/g, "_");

/** Wired arguments in order, followed by the node's verbatim extra-argument text. */
const argumentText = (args: string[], ctx: EmitCtx, extra: string) => {
  const wired = args.filter((_, index) => ctx.connected[index + 1]);
  const suffix = extra.trim();
  if (suffix) wired.push(suffix);
  return wired;
};

const propGet: BuiltinEmitter = ([object], ctx) =>
  `${ctx.receiver(object)}.${memberName(ctx)}`;

const methodCall: BuiltinEmitter = (args, ctx) => {
  const [object, ...rest] = args;
  const values = argumentText(rest, ctx, String(ctx.data.args ?? ""));
  return `${ctx.receiver(object)}.${memberName(ctx)}(${values.join(", ")})`;
};

/* ------------------------------------------------------------------ */
/* Catalog                                                             */
/* ------------------------------------------------------------------ */

export const BUILTIN_SPECS: BuiltinSpec[] = [
  // ---------------- Math ----------------
  {
    id: "math.abs",
    label: "Absolute Value",
    domain: "Math",
    group: "Built-in",
    summary: "Distance from zero, without the sign.",
    description:
      "Returns the absolute value of the input: negative values become positive, positive values are unchanged. Maps to the standard library's absolute-value function in every target.",
    params: unary("x", "Value"),
    output: numberOut(),
    api: {
      python: "abs(x)",
      cpp: "std::abs(x) · <cmath>",
      csharp: "Math.Abs(x)",
      go: "max(x, -x) · Go 1.21+",
      rust: "i64::abs(x)",
      asm: "branchless negate/select",
    },
    emit: {
      python: ([x]) => `abs(${x})`,
      cpp: ([x]) => `std::abs(${x})`,
      csharp: ([x]) => `Math.Abs(${x})`,
      go: ([x]) => `max(${x}, -(${x}))`,
      rust: ([x]) => `(${x}).abs()`,
      asm: ([x]) =>
        `${x}\npopq %rax\nmovq %rax, %rcx\nsarq $63, %rcx\nxorq %rcx, %rax\nsubq %rcx, %rax\npushq %rax`,
    },
  },
  {
    id: "math.min",
    label: "Minimum",
    domain: "Math",
    group: "Built-in",
    summary: "The smaller of two values.",
    description:
      "Compares the two inputs and returns the smaller one. Useful for clamping and for choosing between a computed value and a limit.",
    params: [num("a", "Left"), num("b", "Right")],
    output: numberOut(),
    api: {
      python: "min(a, b)",
      cpp: "std::min(a, b) · <algorithm>",
      csharp: "Math.Min(a, b)",
      go: "min(a, b) · Go 1.21+",
      rust: "i64::min(a, b)",
      asm: "cmp + cmovg",
    },
    emit: {
      python: ([a, b]) => `min(${a}, ${b})`,
      cpp: ([a, b]) => `std::min(${a}, ${b})`,
      csharp: ([a, b]) => `Math.Min(${a}, ${b})`,
      go: ([a, b]) => `min(${a}, ${b})`,
      rust: ([a, b]) => `(${a}).min(${b})`,
      asm: ([a, b]) => asmMin(a, b),
    },
  },
  {
    id: "math.max",
    label: "Maximum",
    domain: "Math",
    group: "Built-in",
    summary: "The larger of two values.",
    description:
      "Compares the two inputs and returns the larger one. The counterpart of Minimum.",
    params: [num("a", "Left"), num("b", "Right")],
    output: numberOut(),
    api: {
      python: "max(a, b)",
      cpp: "std::max(a, b) · <algorithm>",
      csharp: "Math.Max(a, b)",
      go: "max(a, b) · Go 1.21+",
      rust: "i64::max(a, b)",
      asm: "cmp + cmovl",
    },
    emit: {
      python: ([a, b]) => `max(${a}, ${b})`,
      cpp: ([a, b]) => `std::max(${a}, ${b})`,
      csharp: ([a, b]) => `Math.Max(${a}, ${b})`,
      go: ([a, b]) => `max(${a}, ${b})`,
      rust: ([a, b]) => `(${a}).max(${b})`,
      asm: ([a, b]) => asmMax(a, b),
    },
  },
  {
    id: "math.pow",
    label: "Power",
    domain: "Math",
    group: "Built-in",
    summary: "Raises a base to an exponent.",
    description:
      "Computes base raised to exponent. Integer targets use integer exponentiation; floating point targets follow their standard library's power function.",
    params: [num("base", "Base"), num("exp", "Exponent")],
    output: numberOut(),
    api: {
      python: "base ** exp",
      cpp: "std::pow(base, exp) · <cmath>",
      csharp: "Math.Pow(base, exp)",
      go: "math.Pow(float64(base), float64(exp))",
      rust: "i64::pow(base, exp as u32)",
      asm: "__pow runtime helper",
    },
    emit: {
      python: ([b, e], ctx) => ctx.infix("**", b, e),
      cpp: ([b, e]) => `static_cast<long long>(std::pow(${b}, ${e}))`,
      csharp: ([b, e]) => `(long) Math.Pow(${b}, ${e})`,
      go: ([b, e], ctx) => {
        ctx.use("math");
        return `int64(math.Pow(float64(${b}), float64(${e})))`;
      },
      rust: ([b, e]) => `i64::pow(${b}, ${e} as u32)`,
      asm: ([b, e]) => `${b}\n${e}\npopq %rsi\npopq %rdi\ncall __pow\npushq %rax`,
    },
  },
  {
    id: "math.sqrt",
    label: "Square Root",
    domain: "Math",
    group: "Built-in",
    summary: "Square root of a value.",
    description:
      "Returns the non-negative square root. Targets with only integer types truncate the result toward zero; the Assembly target has no floating-point unit in this backend and warns.",
    params: unary("x", "Value"),
    output: numberOut(),
    api: {
      python: "math.sqrt(x) · import math",
      cpp: "std::sqrt(x) · <cmath>",
      csharp: "Math.Sqrt(x)",
      go: "math.Sqrt(float64(x))",
      rust: "(x as f64).sqrt() as i64",
      asm: "not available (no FPU path)",
    },
    emit: {
      python: ([x], ctx) => {
        ctx.use("math");
        return `math.sqrt(${x})`;
      },
      cpp: ([x]) => `static_cast<long long>(std::sqrt(${x}))`,
      csharp: ([x]) => `(long) Math.Sqrt(${x})`,
      go: ([x], ctx) => {
        ctx.use("math");
        return `int64(math.Sqrt(float64(${x})))`;
      },
      rust: ([x]) => `((${x}) as f64).sqrt() as i64`,
    },
  },
  {
    id: "math.floor",
    label: "Floor",
    domain: "Math",
    group: "Rounding",
    summary: "Round down to a whole number.",
    description:
      "Rounds the value down to the nearest integer. Integer values are returned unchanged, which keeps the node harmless in integer-only graphs.",
    params: unary("x", "Value"),
    output: numberOut(),
    api: {
      python: "math.floor(x) · import math",
      cpp: "std::floor(x) · <cmath>",
      csharp: "Math.Floor(x)",
      go: "math.Floor(float64(x))",
      rust: "(x as f64).floor() as i64",
      asm: "identity (integers only)",
    },
    emit: {
      python: ([x], ctx) => {
        ctx.use("math");
        return `math.floor(${x})`;
      },
      cpp: ([x]) => `static_cast<long long>(std::floor(${x}))`,
      csharp: ([x]) => `(long) Math.Floor(${x})`,
      go: ([x], ctx) => {
        ctx.use("math");
        return `int64(math.Floor(float64(${x})))`;
      },
      rust: ([x]) => `((${x}) as f64).floor() as i64`,
      asm: ([x]) => asmIdentity(x),
    },
  },
  {
    id: "math.ceil",
    label: "Ceiling",
    domain: "Math",
    group: "Rounding",
    summary: "Round up to a whole number.",
    description:
      "Rounds the value up to the nearest integer. Integer values are returned unchanged.",
    params: unary("x", "Value"),
    output: numberOut(),
    api: {
      python: "math.ceil(x) · import math",
      cpp: "std::ceil(x) · <cmath>",
      csharp: "Math.Ceiling(x)",
      go: "math.Ceil(float64(x))",
      rust: "(x as f64).ceil() as i64",
      asm: "identity (integers only)",
    },
    emit: {
      python: ([x], ctx) => {
        ctx.use("math");
        return `math.ceil(${x})`;
      },
      cpp: ([x]) => `static_cast<long long>(std::ceil(${x}))`,
      csharp: ([x]) => `(long) Math.Ceiling(${x})`,
      go: ([x], ctx) => {
        ctx.use("math");
        return `int64(math.Ceil(float64(${x})))`;
      },
      rust: ([x]) => `((${x}) as f64).ceil() as i64`,
      asm: ([x]) => asmIdentity(x),
    },
  },
  {
    id: "math.round",
    label: "Round",
    domain: "Math",
    group: "Rounding",
    summary: "Round to the nearest whole number.",
    description:
      "Rounds to the nearest integer using the target's default rounding rule. Integer values are returned unchanged.",
    params: unary("x", "Value"),
    output: numberOut(),
    api: {
      python: "round(x)",
      cpp: "std::round(x) · <cmath>",
      csharp: "Math.Round(x)",
      go: "math.Round(float64(x))",
      rust: "(x as f64).round() as i64",
      asm: "identity (integers only)",
    },
    emit: {
      python: ([x]) => `round(${x})`,
      cpp: ([x]) => `static_cast<long long>(std::round(${x}))`,
      csharp: ([x]) => `(long) Math.Round(${x})`,
      go: ([x], ctx) => {
        ctx.use("math");
        return `int64(math.Round(float64(${x})))`;
      },
      rust: ([x]) => `((${x}) as f64).round() as i64`,
      asm: ([x]) => asmIdentity(x),
    },
  },
  {
    id: "math.clamp",
    label: "Clamp",
    domain: "Math",
    group: "Built-in",
    summary: "Keep a value inside a range.",
    description:
      "Returns the value limited to the inclusive range between Minimum and Maximum. Use it to keep user input, counters and indices inside safe bounds.",
    params: [num("x", "Value"), num("low", "Minimum"), num("high", "Maximum")],
    output: numberOut(),
    api: {
      python: "max(low, min(x, high))",
      cpp: "std::clamp(x, low, high) · <algorithm>, C++17",
      csharp: "Math.Clamp(x, low, high)",
      go: "min(max(x, low), high)",
      rust: "x.clamp(low, high)",
      asm: "cmp + cmov (composed)",
    },
    emit: {
      python: ([x, lo, hi]) => `max(${lo}, min(${x}, ${hi}))`,
      cpp: ([x, lo, hi]) => `std::clamp(${x}, ${lo}, ${hi})`,
      csharp: ([x, lo, hi]) => `Math.Clamp(${x}, ${lo}, ${hi})`,
      go: ([x, lo, hi]) => `min(max(${x}, ${lo}), ${hi})`,
      rust: ([x, lo, hi]) => `(${x}).clamp(${lo}, ${hi})`,
      asm: ([x, lo, hi]) => asmMin(asmMax(x, lo), hi),
    },
  },

  {
    id: "math.randomInt",
    label: "Random Integer",
    domain: "Math",
    group: "Random",
    summary: "A whole number chosen at random from a range.",
    description:
      "Returns a random whole number between Minimum and Maximum, both ends included (the rule Python's `random.randint` follows). A fresh value is drawn every time the node runs, so a Random Integer inside a loop rolls once per iteration. The bounds are read at run time, so a computed range works. An empty range (Maximum below Minimum) is an error in the targets that validate it and returns Minimum in the ones that do not, which is why the seed state is left to the target's own runtime instead of being faked here.",
    params: [num("low", "Minimum"), num("high", "Maximum")],
    output: numberOut(),
    api: {
      python: "random.randint(low, high) · import random",
      cpp: "low + std::rand() % (high - low + 1) · <cstdlib>",
      csharp: "Random.Shared.NextInt64(low, high + 1)",
      go: "low + rand.Int63n(high - low + 1) · math/rand",
      rust: "studio_rand(low, high) · xorshift helper",
      java: "ThreadLocalRandom.current().nextLong(low, high + 1)",
      sql: "floor(random() * (high - low + 1)) + low",
      asm: "rdtsc % range + low",
    },
    emit: {
      python: ([lo, hi], ctx) => {
        ctx.use("random");
        return `random.randint(${lo}, ${hi})`;
      },
      cpp: ([lo, hi]) => `((${lo}) + std::rand() % ((${hi}) - (${lo}) + 1))`,
      csharp: ([lo, hi]) => `Random.Shared.NextInt64(${lo}, (${hi}) + 1)`,
      go: ([lo, hi], ctx) => {
        ctx.use("math/rand");
        return `((${lo}) + rand.Int63n((${hi}) - (${lo}) + 1))`;
      },
      rust: ([lo, hi]) => `studio_rand(${lo}, ${hi})`,
      java: ([lo, hi]) =>
        `java.util.concurrent.ThreadLocalRandom.current().nextLong(${lo}, (${hi}) + 1)`,
      sql: ([lo, hi]) =>
        `((floor(random() * ((${hi}) - (${lo}) + 1)) + (${lo}))::bigint)`,
      // rdtsc is the only entropy source a syscall-free program has: its low
      // bits change between reads, and one modulo maps them into the range.
      asm: ([lo, hi]) =>
        `${lo}\n${hi}\npopq %rcx\npopq %rsi\nsubq %rsi, %rcx\nincq %rcx\nrdtsc\nshlq $32, %rdx\norq %rdx, %rax\nxorq %rdx, %rdx\ndivq %rcx\nmovq %rdx, %rax\naddq %rsi, %rax\npushq %rax`,
    },
  },
  {
    id: "math.log",
    label: "Natural Log",
    domain: "Math",
    group: "Analysis",
    summary: "Natural logarithm of a value, as a whole number.",
    description:
      "Returns the natural logarithm of Value (the power e must be raised to), truncated toward zero so it fits the canvas' whole-number value type: the natural log of 100 is 4. Divide two logs for a logarithm in another base. A value of zero or below has no logarithm, so keep the input positive; the targets that raise report it and the floating-point ones truncate to a huge negative number.",
    params: unary("x", "Value"),
    output: numberOut(),
    api: {
      python: "int(math.log(x)) · import math",
      cpp: "std::log(x) as long long · <cmath>",
      csharp: "(long) Math.Log(x)",
      go: "int64(math.Log(float64(x))) · math",
      rust: "(x as f64).ln() as i64",
      java: "(long) Math.log(x)",
      sql: "floor(ln(x))::bigint",
    },
    emit: {
      python: ([x], ctx) => {
        ctx.use("math");
        return `int(math.log(${x}))`;
      },
      cpp: ([x]) => `static_cast<long long>(std::log(${x}))`,
      csharp: ([x]) => `(long) Math.Log(${x})`,
      go: ([x], ctx) => {
        ctx.use("math");
        return `int64(math.Log(float64(${x})))`;
      },
      rust: ([x]) => `((${x}) as f64).ln() as i64`,
      java: ([x]) => `(long) Math.log(${x})`,
      sql: ([x]) => `floor(ln((${x})::double precision))::bigint`,
    },
  },
  {
    id: "math.exp",
    label: "Exponential",
    domain: "Math",
    group: "Analysis",
    summary: "e raised to a power, as a whole number.",
    description:
      "Returns e raised to Value, truncated toward zero: the inverse of Natural Log, and the way compound growth, decay and probability weights are computed. Power with e as the base computes the same value with a general exponentiation routine.",
    params: unary("x", "Value"),
    output: numberOut(),
    api: {
      python: "int(math.exp(x)) · import math",
      cpp: "std::exp(x) as long long · <cmath>",
      csharp: "(long) Math.Exp(x)",
      go: "int64(math.Exp(float64(x))) · math",
      rust: "(x as f64).exp() as i64",
      java: "(long) Math.exp(x)",
      sql: "floor(exp(x))::bigint",
    },
    emit: {
      python: ([x], ctx) => {
        ctx.use("math");
        return `int(math.exp(${x}))`;
      },
      cpp: ([x]) => `static_cast<long long>(std::exp(${x}))`,
      csharp: ([x]) => `(long) Math.Exp(${x})`,
      go: ([x], ctx) => {
        ctx.use("math");
        return `int64(math.Exp(float64(${x})))`;
      },
      rust: ([x]) => `((${x}) as f64).exp() as i64`,
      java: ([x]) => `(long) Math.exp(${x})`,
      sql: ([x]) => `floor(exp((${x})::double precision))::bigint`,
    },
  },
  {
    id: "math.sign",
    label: "Sign",
    domain: "Math",
    group: "Analysis",
    summary: "-1, 0 or 1 depending on a value's sign.",
    description:
      "Returns -1 for a negative value, 0 for zero and 1 for a positive one. The compact way to branch on direction without writing two comparisons: multiply by it to apply a sign, compare it to detect a crossing point, or add it to a counter to step toward a target.",
    params: unary("x", "Value"),
    output: numberOut(),
    api: {
      python: "1 if x > 0 else (0 if x == 0 else -1)",
      cpp: "x > 0 ? 1 : (x < 0 ? -1 : 0)",
      csharp: "Math.Sign(x)",
      go: "inline comparison",
      rust: "x.signum()",
      java: "Long.signum(x)",
      sql: "sign(x)::bigint",
    },
    emit: {
      python: ([x]) => `(1 if (${x}) > 0 else (0 if (${x}) == 0 else -1))`,
      cpp: ([x]) => `(((${x}) > 0) ? 1 : (((${x}) < 0) ? -1 : 0))`,
      csharp: ([x]) => `Math.Sign(${x})`,
      go: ([x]) =>
        `func() int64 { if ((${x}) > 0) { return 1 }; if ((${x}) < 0) { return -1 }; return 0 }()`,
      // The literal type is not annotated, so the cast names it for `signum`.
      rust: ([x]) => `((${x}) as i64).signum()`,
      java: ([x]) => `Long.signum(${x})`,
      sql: ([x]) => `(sign(${x})::bigint)`,
    },
  },
  {
    id: "math.floorDiv",
    label: "Floor Divide",
    domain: "Math",
    group: "Arithmetic",
    summary: "Divide and round down to a whole number.",
    description:
      "Divides Left by Right and floors the result: Python's `a // b`. Targets with integer division truncate toward zero natively, so the emitters go through a floating-point floor or a floor-division routine to keep negative values matching Python.",
    params: [num("a", "Left"), num("b", "Right")],
    output: numberOut(),
    api: {
      python: "a // b",
      cpp: "std::floor(a / b) · <cmath>",
      csharp: "Math.Floor((double) a / b)",
      go: "math.Floor(float64(a) / float64(b))",
      rust: "(a as f64 / b as f64).floor() as i64",
      java: "Math.floorDiv(a, b)",
      sql: "floor(a::double precision / b::double precision)::bigint",
      asm: "idiv truncates; not offered",
    },
    emit: {
      python: ([a, b]) => `(${a} // ${b})`,
      cpp: ([a, b]) =>
        `static_cast<long long>(std::floor(static_cast<double>(${a}) / static_cast<double>(${b})))`,
      csharp: ([a, b]) => `(long) Math.Floor((double) (${a}) / (double) (${b}))`,
      go: ([a, b], ctx) => {
        ctx.use("math");
        return `int64(math.Floor(float64(${a}) / float64(${b})))`;
      },
      rust: ([a, b]) => `(((${a}) as f64) / ((${b}) as f64)).floor() as i64`,
      java: ([a, b]) => `Math.floorDiv(${a}, ${b})`,
      sql: ([a, b]) => `floor((${a})::double precision / (${b})::double precision)::bigint`,
    },
  },
  {
    id: "math.matMul",
    label: "Matrix Multiply",
    domain: "Math",
    group: "Arithmetic",
    summary: "Multiply two matrices or vectors (Python's `@`).",
    description:
      "Python's matrix-multiplication operator, `a @ b`, used by numpy, mathutils and similar libraries. Only the Python target can express it: the other targets have no matrix type, so they report the node instead of guessing.",
    params: [num("a", "Left"), num("b", "Right")],
    output: numberOut(),
    api: { python: "a @ b · numpy arrays, mathutils matrices" },
    emit: { python: ([a, b]) => `(${a} @ ${b})` },
  },
  {
    id: "math.bitOr",
    label: "Bitwise Or",
    domain: "Math",
    group: "Bitwise",
    summary: "Combine two integers bit by bit with OR.",
    description:
      "Sets every bit that is set in either value: `a | b`. On Python's dictionaries and sets `|` also merges, which the same operator preserves.",
    params: [num("a", "Left"), num("b", "Right")],
    output: numberOut(),
    api: {
      python: "a | b",
      cpp: "a | b",
      csharp: "a | b",
      go: "a | b",
      rust: "a | b",
      java: "a | b",
      sql: "a | b",
      asm: "popq · orq · pushq",
    },
    emit: {
      python: ([a, b]) => `(${a} | ${b})`,
      cpp: ([a, b]) => `(${a} | ${b})`,
      c: ([a, b]) => `(${a} | ${b})`,
      csharp: ([a, b]) => `(${a} | ${b})`,
      go: ([a, b]) => `(${a} | ${b})`,
      rust: ([a, b]) => `(${a} | ${b})`,
      java: ([a, b]) => `(${a} | ${b})`,
      sql: ([a, b]) => `((${a}) | (${b}))`,
      asm: ([a, b]) => `${a}\n${b}\n${ASM_POP2}\norq %rcx, %rax\npushq %rax`,
    },
  },
  {
    id: "math.bitAnd",
    label: "Bitwise And",
    domain: "Math",
    group: "Bitwise",
    summary: "Keep only the bits set in both values.",
    description: "Keeps every bit that is set in both values: `a & b`. The usual way to test a bit flag.",
    params: [num("a", "Left"), num("b", "Right")],
    output: numberOut(),
    api: {
      python: "a & b",
      cpp: "a & b",
      csharp: "a & b",
      go: "a & b",
      rust: "a & b",
      java: "a & b",
      sql: "a & b",
      asm: "popq · andq · pushq",
    },
    emit: {
      python: ([a, b]) => `(${a} & ${b})`,
      cpp: ([a, b]) => `(${a} & ${b})`,
      c: ([a, b]) => `(${a} & ${b})`,
      csharp: ([a, b]) => `(${a} & ${b})`,
      go: ([a, b]) => `(${a} & ${b})`,
      rust: ([a, b]) => `(${a} & ${b})`,
      java: ([a, b]) => `(${a} & ${b})`,
      sql: ([a, b]) => `((${a}) & (${b}))`,
      asm: ([a, b]) => `${a}\n${b}\n${ASM_POP2}\nandq %rcx, %rax\npushq %rax`,
    },
  },
  {
    id: "math.bitXor",
    label: "Bitwise Xor",
    domain: "Math",
    group: "Bitwise",
    summary: "Keep the bits set in exactly one value.",
    description:
      "Keeps every bit that is set in one value but not both: `a ^ b`. PostgreSQL spells it `#`.",
    params: [num("a", "Left"), num("b", "Right")],
    output: numberOut(),
    api: {
      python: "a ^ b",
      cpp: "a ^ b",
      csharp: "a ^ b",
      go: "a ^ b",
      rust: "a ^ b",
      java: "a ^ b",
      sql: "a # b",
      asm: "popq · xorq · pushq",
    },
    emit: {
      python: ([a, b]) => `(${a} ^ ${b})`,
      cpp: ([a, b]) => `(${a} ^ ${b})`,
      c: ([a, b]) => `(${a} ^ ${b})`,
      csharp: ([a, b]) => `(${a} ^ ${b})`,
      go: ([a, b]) => `(${a} ^ ${b})`,
      rust: ([a, b]) => `(${a} ^ ${b})`,
      java: ([a, b]) => `(${a} ^ ${b})`,
      sql: ([a, b]) => `((${a}) # (${b}))`,
      asm: ([a, b]) => `${a}\n${b}\n${ASM_POP2}\nxorq %rcx, %rax\npushq %rax`,
    },
  },
  {
    id: "math.shiftLeft",
    label: "Shift Left",
    domain: "Math",
    group: "Bitwise",
    summary: "Move the bits of a value left by a count.",
    description:
      "Shifts every bit left, which multiplies by two per step: `a << b`. Languages whose shift count must be an `int` or `u32` get the cast automatically.",
    params: [num("a", "Value"), num("b", "Bits")],
    output: numberOut(),
    api: {
      python: "a << b",
      cpp: "a << b",
      csharp: "a << (int) b",
      go: "a << b",
      rust: "a << b as u32",
      java: "a << (int) b",
      sql: "a << b",
      asm: "popq · shlq %cl",
    },
    emit: {
      python: ([a, b]) => `(${a} << ${b})`,
      cpp: ([a, b]) => `(${a} << ${b})`,
      c: ([a, b]) => `(${a} << ${b})`,
      csharp: ([a, b]) => `(${a} << (int) (${b}))`,
      go: ([a, b]) => `(${a} << ${b})`,
      rust: ([a, b]) => `((${a}) << ((${b}) as u32))`,
      java: ([a, b]) => `(${a} << (int) (${b}))`,
      sql: ([a, b]) => `((${a}) << (${b})::int)`,
      asm: ([a, b]) => `${a}\n${b}\n${ASM_POP2}\nshlq %cl, %rax\npushq %rax`,
    },
  },
  {
    id: "math.shiftRight",
    label: "Shift Right",
    domain: "Math",
    group: "Bitwise",
    summary: "Move the bits of a value right by a count.",
    description:
      "Shifts every bit right, keeping the sign, which halves the value per step: `a >> b`. The Assembly emitter uses `sarq`, which is Python's arithmetic shift.",
    params: [num("a", "Value"), num("b", "Bits")],
    output: numberOut(),
    api: {
      python: "a >> b",
      cpp: "a >> b",
      csharp: "a >> (int) b",
      go: "a >> b",
      rust: "a >> b as u32",
      java: "a >> (int) b",
      sql: "a >> b",
      asm: "popq · sarq %cl",
    },
    emit: {
      python: ([a, b]) => `(${a} >> ${b})`,
      cpp: ([a, b]) => `(${a} >> ${b})`,
      c: ([a, b]) => `(${a} >> ${b})`,
      csharp: ([a, b]) => `(${a} >> (int) (${b}))`,
      go: ([a, b]) => `(${a} >> ${b})`,
      rust: ([a, b]) => `((${a}) >> ((${b}) as u32))`,
      java: ([a, b]) => `(${a} >> (int) (${b}))`,
      sql: ([a, b]) => `((${a}) >> (${b})::int)`,
      asm: ([a, b]) => `${a}\n${b}\n${ASM_POP2}\nsarq %cl, %rax\npushq %rax`,
    },
  },

  // ---------------- Strings ----------------
  {
    id: "str.upper",
    label: "To Upper Case",
    domain: "Strings",
    group: "Transform",
    summary: "Convert text to upper case.",
    description:
      "Returns the text with every letter converted to upper case. Digits, punctuation and spaces are unchanged.",
    params: [text("s", "Text")],
    output: stringOut(),
    api: {
      python: "str.upper(s)",
      cpp: "studio_upper(s) · std::toupper",
      csharp: "s.ToUpper()",
      go: "strings.ToUpper(s)",
      rust: "s.to_uppercase()",
      asm: "not available (no allocator)",
    },
    emit: {
      python: ([s]) => `${s}.upper()`,
      cpp: ([s]) => `studio_upper(${s})`,
      csharp: ([s]) => `${s}.ToUpper()`,
      go: ([s], ctx) => {
        ctx.use("strings");
        return `strings.ToUpper(${s})`;
      },
      rust: ([s]) => `(${s}).to_uppercase()`,
    },
  },
  {
    id: "str.lower",
    label: "To Lower Case",
    domain: "Strings",
    group: "Transform",
    summary: "Convert text to lower case.",
    description:
      "Returns the text with every letter converted to lower case. Useful for case-insensitive comparisons.",
    params: [text("s", "Text")],
    output: stringOut(),
    api: {
      python: "str.lower(s)",
      cpp: "studio_lower(s) · std::tolower",
      csharp: "s.ToLower()",
      go: "strings.ToLower(s)",
      rust: "s.to_lowercase()",
      asm: "not available (no allocator)",
    },
    emit: {
      python: ([s]) => `${s}.lower()`,
      cpp: ([s]) => `studio_lower(${s})`,
      csharp: ([s]) => `${s}.ToLower()`,
      go: ([s], ctx) => {
        ctx.use("strings");
        return `strings.ToLower(${s})`;
      },
      rust: ([s]) => `(${s}).to_lowercase()`,
    },
  },
  {
    id: "str.trim",
    label: "Trim",
    domain: "Strings",
    group: "Transform",
    summary: "Remove leading and trailing whitespace.",
    description:
      "Strips spaces, tabs and newlines from both ends of the text. The usual first step before parsing user input.",
    params: [text("s", "Text")],
    output: stringOut(),
    api: {
      python: "str.strip(s)",
      cpp: "studio_trim(s)",
      csharp: "s.Trim()",
      go: "strings.TrimSpace(s)",
      rust: "s.trim().to_string()",
      asm: "not available (no allocator)",
    },
    emit: {
      python: ([s]) => `${s}.strip()`,
      cpp: ([s]) => `studio_trim(${s})`,
      csharp: ([s]) => `${s}.Trim()`,
      go: ([s], ctx) => {
        ctx.use("strings");
        return `strings.TrimSpace(${s})`;
      },
      rust: ([s]) => `(${s}).trim().to_string()`,
    },
  },
  {
    id: "str.replace",
    label: "Replace",
    domain: "Strings",
    group: "Transform",
    summary: "Replace every occurrence of a substring.",
    description:
      "Returns a copy of the text with every occurrence of Find replaced by Replace with. Replacing with an empty string deletes the occurrences.",
    params: [text("s", "Text"), text("from", "Find"), text("to", "Replace with")],
    output: stringOut(),
    api: {
      python: "str.replace(s, old, new)",
      cpp: "studio_replace(s, from, to)",
      csharp: "s.Replace(old, new)",
      go: "strings.ReplaceAll(s, old, new)",
      rust: "s.replace(old, new)",
      asm: "not available (no allocator)",
    },
    emit: {
      python: ([s, f, t]) => `${s}.replace(${f}, ${t})`,
      cpp: ([s, f, t]) => `studio_replace(${s}, ${f}, ${t})`,
      csharp: ([s, f, t]) => `${s}.Replace(${f}, ${t})`,
      go: ([s, f, t], ctx) => {
        ctx.use("strings");
        return `strings.ReplaceAll(${s}, ${f}, ${t})`;
      },
      rust: ([s, f, t]) => `(${s}).replace(&format!("{}", ${f}), &format!("{}", ${t}))`,
    },
  },
  {
    id: "str.contains",
    label: "Contains",
    domain: "Strings",
    group: "Search",
    summary: "Does the text contain a substring?",
    description:
      "Returns true when Needle appears anywhere inside the text. Pairs naturally with an If node for validation.",
    params: [text("s", "Text"), text("needle", "Needle")],
    output: boolOut(),
    api: {
      python: "needle in s",
      cpp: "s.find(needle) != std::string::npos",
      csharp: "s.Contains(needle)",
      go: "strings.Contains(s, needle)",
      rust: "s.contains(needle)",
      asm: "not available (no allocator)",
    },
    emit: {
      python: ([s, n]) => `(${n} in ${s})`,
      cpp: ([s, n]) => `(${s}.find(${n}) != std::string::npos)`,
      csharp: ([s, n]) => `${s}.Contains(${n})`,
      go: ([s, n], ctx) => {
        ctx.use("strings");
        return `strings.Contains(${s}, ${n})`;
      },
      rust: ([s, n]) => `(${s}).contains(&format!("{}", ${n}))`,
    },
  },
  {
    id: "str.startsWith",
    label: "Starts With",
    domain: "Strings",
    group: "Search",
    summary: "Does the text start with a prefix?",
    description:
      "Returns true when the text begins with Prefix. Common for checking command names and file extensions.",
    params: [text("s", "Text"), text("prefix", "Prefix")],
    output: boolOut(),
    api: {
      python: "str.startswith(s, prefix)",
      cpp: "s.rfind(prefix, 0) == 0",
      csharp: "s.StartsWith(prefix)",
      go: "strings.HasPrefix(s, prefix)",
      rust: "s.starts_with(prefix)",
      asm: "not available (no allocator)",
    },
    emit: {
      python: ([s, p]) => `${s}.startswith(${p})`,
      cpp: ([s, p]) => `(${s}.rfind(${p}, 0) == 0)`,
      csharp: ([s, p]) => `${s}.StartsWith(${p})`,
      go: ([s, p], ctx) => {
        ctx.use("strings");
        return `strings.HasPrefix(${s}, ${p})`;
      },
      rust: ([s, p]) => `(${s}).starts_with(&format!("{}", ${p}))`,
    },
  },
  {
    id: "str.endsWith",
    label: "Ends With",
    domain: "Strings",
    group: "Search",
    summary: "Does the text end with a suffix?",
    description:
      "Returns true when the text ends with Suffix. The counterpart of Starts With.",
    params: [text("s", "Text"), text("suffix", "Suffix")],
    output: boolOut(),
    api: {
      python: "str.endswith(s, suffix)",
      cpp: "studio_ends_with(s, suffix)",
      csharp: "s.EndsWith(suffix)",
      go: "strings.HasSuffix(s, suffix)",
      rust: "s.ends_with(suffix)",
      asm: "not available (no allocator)",
    },
    emit: {
      python: ([s, p]) => `${s}.endswith(${p})`,
      cpp: ([s, p]) => `studio_ends_with(${s}, ${p})`,
      csharp: ([s, p]) => `${s}.EndsWith(${p})`,
      go: ([s, p], ctx) => {
        ctx.use("strings");
        return `strings.HasSuffix(${s}, ${p})`;
      },
      rust: ([s, p]) => `(${s}).ends_with(&format!("{}", ${p}))`,
    },
  },
  {
    id: "str.indexOf",
    label: "Find Substring",
    domain: "Strings",
    group: "Search",
    summary: "Position of a substring, or -1.",
    description:
      "Returns the zero-based position of Needle inside the text, or -1 when it is not present. Useful for slicing and for detecting separators.",
    params: [text("s", "Text"), text("needle", "Needle")],
    output: numberOut("Position"),
    api: {
      python: "str.find(s, needle)",
      cpp: "s.find(needle) as long long",
      csharp: "s.IndexOf(needle)",
      go: "strings.Index(s, needle)",
      rust: "s.find(needle)",
      asm: "not available (no allocator)",
    },
    emit: {
      python: ([s, n]) => `${s}.find(${n})`,
      cpp: ([s, n]) => `static_cast<long long>(${s}.find(${n}))`,
      csharp: ([s, n]) => `${s}.IndexOf(${n})`,
      go: ([s, n], ctx) => {
        ctx.use("strings");
        return `strings.Index(${s}, ${n})`;
      },
      rust: ([s, n]) => `(${s}).find(&format!("{}", ${n})).map(|i| i as i64).unwrap_or(-1)`,
    },
  },
  {
    id: "str.charAt",
    label: "Character At",
    domain: "Strings",
    group: "Access",
    summary: "One character of the text.",
    description:
      "Returns the single-character text at the given zero-based index. Keep the index inside the string's length to avoid an error.",
    params: [text("s", "Text"), num("i", "Index")],
    output: stringOut("Character"),
    api: {
      python: "s[i]",
      cpp: "std::string(1, s.at(i))",
      csharp: "s[i].ToString()",
      go: "string([]rune(s)[i])",
      rust: "s.chars().nth(i)",
      asm: "not available (no allocator)",
    },
    emit: {
      python: ([s, i]) => `${s}[${i}]`,
      cpp: ([s, i]) => `std::string(1, ${s}.at(static_cast<size_t>(${i})))`,
      csharp: ([s, i]) => `${s}[${i}].ToString()`,
      go: ([s, i]) => `string([]rune(${s})[${i}])`,
      rust: ([s, i]) =>
        `(${s}).chars().nth(${i} as usize).map(|c| c.to_string()).unwrap_or_default()`,
    },
  },
  {
    id: "str.substring",
    label: "Substring",
    domain: "Strings",
    group: "Access",
    summary: "A slice of the text.",
    description:
      "Returns Length characters starting at Start (zero-based). Asking for more characters than remain returns what is available in Python and C++; other targets require the range to be valid.",
    params: [text("s", "Text"), num("start", "Start"), num("len", "Length")],
    output: stringOut("Slice"),
    api: {
      python: "s[start:start + len]",
      cpp: "s.substr(start, len)",
      csharp: "s.Substring(start, len)",
      go: "s[start : start + len]",
      rust: "s.chars().skip(start).take(len)",
      asm: "not available (no allocator)",
    },
    emit: {
      python: ([s, st, ln]) => `${s}[${st}:${st} + ${ln}]`,
      cpp: ([s, st, ln]) =>
        `${s}.substr(static_cast<size_t>(${st}), static_cast<size_t>(${ln}))`,
      csharp: ([s, st, ln]) => `${s}.Substring(${st}, ${ln})`,
      go: ([s, st, ln]) => `${s}[${st}:${st} + ${ln}]`,
      rust: ([s, st, ln]) =>
        `(${s}).chars().skip(${st} as usize).take(${ln} as usize).collect::<String>()`,
    },
  },
  {
    id: "str.toText",
    label: "To Text",
    domain: "Values",
    group: "Conversion",
    summary: "Convert any value to text.",
    description:
      "Formats a number, boolean or list as text so it can be concatenated, printed as a label, or passed to a string function.",
    params: [any("v", "Value")],
    output: stringOut("Text"),
    api: {
      python: "str(v)",
      cpp: "std::to_string(v)",
      csharp: "v.ToString()",
      go: "fmt.Sprint(v)",
      rust: "format!(\"{}\", v)",
      asm: "not available (no allocator)",
    },
    emit: {
      python: ([v]) => `str(${v})`,
      cpp: ([v], ctx) => (ctx.types[0] === "string" ? v : `std::to_string(${v})`),
      csharp: ([v]) => `(${v}).ToString()`,
      go: ([v], ctx) => {
        ctx.use("fmt");
        return `fmt.Sprint(${v})`;
      },
      rust: ([v]) => `format!("{}", ${v})`,
    },
  },
  {
    id: "str.toNumber",
    label: "To Number",
    domain: "Values",
    group: "Conversion",
    summary: "Parse text as a whole number.",
    description:
      "Reads a number from text. Invalid or empty input falls back to 0 in the targets that allow it; C++ throws on unparsable text, so trim and validate first.",
    params: [text("s", "Text")],
    output: numberOut("Number"),
    api: {
      python: "int(s)",
      cpp: "std::stoll(s)",
      csharp: "StudioToLong(s)",
      go: "strconv.Atoi(s)",
      rust: "s.trim().parse::<i64>()",
      asm: "not available (no allocator)",
    },
    emit: {
      python: ([s]) => `int(${s})`,
      cpp: ([s]) => `studio_to_int(${s})`,
      csharp: ([s]) => `StudioToLong(${s})`,
      // A named helper keeps the generated Go importable: an inline closure in
      // value position cannot be translated back onto a To Number node.
      go: ([s]) => `studioToInt(${s})`,
      rust: ([s]) => `(${s}).trim().parse::<i64>().unwrap_or(0)`,
    },
  },

  // ---------------- Lists ----------------
  {
    id: "list.append",
    label: "Append",
    domain: "Data Structures",
    group: "Modify",
    summary: "Return the list with one more item.",
    description:
      "Produces a new list with Value added at the end. The source list is left unchanged, which keeps flows predictable when a list feeds several branches.",
    params: [list("list", "List"), num("value", "Value")],
    output: listOut("List"),
    api: {
      python: "list + [value]",
      cpp: "studio_append(list, value)",
      csharp: "StudioAppend(list, value)",
      go: "append(list, value)",
      rust: "{ let mut t = list.clone(); t.push(value); t }",
      asm: "not available (no allocator)",
    },
    emit: {
      python: ([l, v]) => `(${l} + [${v}])`,
      cpp: ([l, v]) => `studio_append(${l}, ${v})`,
      csharp: ([l, v]) => `StudioAppend(${l}, ${v})`,
      go: ([l, v]) => `append(${l}, ${v})`,
      rust: ([l, v]) => `{ let mut __l = (${l}).clone(); __l.push(${v}); __l }`,
    },
  },
  {
    id: "list.sort",
    label: "Sort",
    domain: "Data Structures",
    group: "Order",
    summary: "Return the list sorted ascending.",
    description:
      "Produces a new list with the items in ascending order, leaving the original untouched. Lists are integer lists in the compiled targets.",
    params: [list("list", "List")],
    output: listOut("List"),
    api: {
      python: "sorted(list)",
      cpp: "studio_sort(list)",
      csharp: "StudioSort(list)",
      go: "studioSort(list)",
      rust: "{ let mut t = list.clone(); t.sort(); t }",
      asm: "not available (no allocator)",
    },
    emit: {
      python: ([l]) => `sorted(${l})`,
      cpp: ([l]) => `studio_sort(${l})`,
      csharp: ([l]) => `StudioSort(${l})`,
      go: ([l], ctx) => {
        ctx.use("sort");
        return `studioSort(${l})`;
      },
      rust: ([l]) => `{ let mut __l = (${l}).clone(); __l.sort(); __l }`,
    },
  },
  {
    id: "list.reverse",
    label: "Reverse",
    domain: "Data Structures",
    group: "Order",
    summary: "Return the list in reverse order.",
    description:
      "Produces a new list with the items in reverse order, leaving the original untouched.",
    params: [list("list", "List")],
    output: listOut("List"),
    api: {
      python: "list[::-1]",
      cpp: "studio_reverse(list)",
      csharp: "StudioReverse(list)",
      go: "studioReverse(list)",
      rust: "{ let mut t = list.clone(); t.reverse(); t }",
      asm: "not available (no allocator)",
    },
    emit: {
      python: ([l]) => `${l}[::-1]`,
      cpp: ([l]) => `studio_reverse(${l})`,
      csharp: ([l]) => `StudioReverse(${l})`,
      go: ([l]) => `studioReverse(${l})`,
      rust: ([l]) => `{ let mut __l = (${l}).clone(); __l.reverse(); __l }`,
    },
  },
  {
    id: "list.get",
    label: "Get Item",
    domain: "Data Structures",
    group: "Access",
    summary: "Read one item by index.",
    description:
      "Returns the item at the given zero-based position. Keep the index within the list length; out-of-range reads are an error or a panic in most targets.",
    params: [list("list", "List"), num("i", "Index")],
    output: num("result", "Item"),
    api: {
      python: "list[i]",
      cpp: "list.at(i)",
      csharp: "list[i]",
      go: "list[i]",
      rust: "list[i as usize]",
      asm: "not available (no allocator)",
    },
    emit: {
      python: ([l, i], ctx) => `${ctx.receiver(l)}[${i}]`,
      cpp: ([l, i]) => `${l}.at(static_cast<size_t>(${i}))`,
      csharp: ([l, i]) => `${l}[${i}]`,
      go: ([l, i]) => `${l}[${i}]`,
      rust: ([l, i]) => `${l}[${i} as usize]`,
    },
  },
  {
    id: "list.contains",
    label: "List Contains",
    domain: "Data Structures",
    group: "Search",
    summary: "Is a value in the list?",
    description:
      "Returns true when Value appears at least once in the list. Pairs with an If node to guard an index read.",
    params: [list("list", "List"), num("value", "Value")],
    output: boolOut(),
    api: {
      python: "value in list",
      cpp: "std::find(...) != end",
      csharp: "list.Contains(value)",
      go: "studioContains(list, value)",
      rust: "list.contains(&value)",
      asm: "not available (no allocator)",
    },
    emit: {
      python: ([l, v]) => `(${v} in ${l})`,
      cpp: ([l, v]) => `(std::find(${l}.begin(), ${l}.end(), ${v}) != ${l}.end())`,
      csharp: ([l, v]) => `${l}.Contains(${v})`,
      go: ([l, v]) => `studioContains(${l}, ${v})`,
      rust: ([l, v]) => `(${l}).contains(&${v})`,
    },
  },
  {
    id: "list.sum",
    label: "Sum",
    domain: "Data Structures",
    group: "Aggregate",
    summary: "Add up every item.",
    description:
      "Returns the total of all items in the list. An empty list sums to 0.",
    params: [list("list", "List")],
    output: numberOut("Total"),
    api: {
      python: "sum(list)",
      cpp: "studio_sum(list)",
      csharp: "StudioSum(list)",
      go: "studioSum(list)",
      rust: "list.iter().sum::<i64>()",
      asm: "not available (no allocator)",
    },
    emit: {
      python: ([l]) => `sum(${l})`,
      cpp: ([l]) => `studio_sum(${l})`,
      csharp: ([l]) => `StudioSum(${l})`,
      go: ([l]) => `studioSum(${l})`,
      rust: ([l]) => `(${l}).iter().sum::<i64>()`,
    },
  },
  {
    id: "list.min",
    label: "List Minimum",
    domain: "Data Structures",
    group: "Aggregate",
    summary: "The smallest item in a list.",
    description:
      "Returns the smallest number in the list: the lowest score, the earliest reading, the floor of a range. An empty list has no minimum, so the compiled targets return 0 and Python raises ValueError; guard with List Length when the list can be empty.",
    params: [list("list", "List")],
    output: numberOut("Smallest"),
    api: {
      python: "min(list)",
      cpp: "studio_min(list)",
      csharp: "StudioMin(list)",
      go: "slices.Min(list) · Go 1.21+",
      rust: "list.iter().min()",
      java: "Collections.min(list)",
      sql: "min(x) over unnest(list)",
    },
    emit: {
      python: ([l]) => `min(${l})`,
      cpp: ([l]) => `studio_min(${l})`,
      csharp: ([l]) => `StudioMin(${l})`,
      go: ([l], ctx) => {
        ctx.use("slices");
        return `slices.Min(${l})`;
      },
      rust: ([l]) => `*(${l}).iter().min().unwrap_or(&0)`,
      java: ([l]) => `java.util.Collections.min(${l})`,
      sql: ([l]) => `COALESCE((SELECT min(x)::bigint FROM unnest(${l}) AS x), 0)`,
    },
  },
  {
    id: "list.max",
    label: "List Maximum",
    domain: "Data Structures",
    group: "Aggregate",
    summary: "The largest item in a list.",
    description:
      "Returns the largest number in the list: the highest score, the peak reading, the ceiling of a range. An empty list has no maximum, so the compiled targets return 0 and Python raises ValueError; guard with List Length when the list can be empty.",
    params: [list("list", "List")],
    output: numberOut("Largest"),
    api: {
      python: "max(list)",
      cpp: "studio_max(list)",
      csharp: "StudioMax(list)",
      go: "slices.Max(list) · Go 1.21+",
      rust: "list.iter().max()",
      java: "Collections.max(list)",
      sql: "max(x) over unnest(list)",
    },
    emit: {
      python: ([l]) => `max(${l})`,
      cpp: ([l]) => `studio_max(${l})`,
      csharp: ([l]) => `StudioMax(${l})`,
      go: ([l], ctx) => {
        ctx.use("slices");
        return `slices.Max(${l})`;
      },
      rust: ([l]) => `*(${l}).iter().max().unwrap_or(&0)`,
      java: ([l]) => `java.util.Collections.max(${l})`,
      sql: ([l]) => `COALESCE((SELECT max(x)::bigint FROM unnest(${l}) AS x), 0)`,
    },
  },
  {
    id: "list.indexOf",
    label: "List Find",
    domain: "Data Structures",
    group: "Search",
    summary: "Position of a value, or -1.",
    description:
      "Returns the zero-based position of the first matching item, or -1 when the value is not present.",
    params: [list("list", "List"), num("value", "Value")],
    output: numberOut("Position"),
    api: {
      python: "list.index(value)",
      cpp: "studio_index_of(list, value)",
      csharp: "list.IndexOf(value)",
      go: "studioIndexOf(list, value)",
      rust: "list.iter().position(...)",
      asm: "not available (no allocator)",
    },
    emit: {
      python: ([l, v]) => `(${l}.index(${v}) if ${v} in ${l} else -1)`,
      cpp: ([l, v]) => `studio_index_of(${l}, ${v})`,
      csharp: ([l, v]) => `${l}.IndexOf(${v})`,
      go: ([l, v]) => `studioIndexOf(${l}, ${v})`,
      rust: ([l, v]) =>
        `(${l}).iter().position(|e| *e == ${v}).map(|i| i as i64).unwrap_or(-1)`,
    },
  },

  // ---------------- Object access ----------------
  // Property reads and method calls are how real programs reach into library
  // objects, so they get nodes of their own: an import never has to fall back
  // to raw text just because a script wrote `text.read_text(encoding="utf-8")`.
  {
    id: "value.property",
    label: "Property",
    domain: "Values",
    group: "Object",
    summary: "Read a named field of a value.",
    description:
      "Reads Name from the connected object: `object.name`. Python attributes, C#/Java fields and Rust struct members all share this shape. Use it for anything a script reaches into, such as `token.pos_` or `args.input`.",
    params: [any("obj", "Object")],
    output: anyOut(),
    fields: [{ id: "name", label: "Name" }],
    api: {
      python: "object.name",
      cpp: "object.field",
      csharp: "object.Property",
      go: "object.Field",
      rust: "object.field",
      java: "object.field",
      sql: "record.field",
    },
    emit: {
      python: propGet,
      cpp: propGet,
      csharp: propGet,
      go: propGet,
      rust: propGet,
      java: propGet,
      sql: propGet,
    },
  },
  {
    id: "method.call",
    label: "Method Call",
    domain: "Values",
    group: "Object",
    summary: "Call a method on a value, with any number of arguments.",
    description:
      "Calls `object.name(arguments…)`. Wire the receiver into Object and up to three values into the argument pins; arguments beyond three, keyword arguments like `encoding=\"utf-8\"` and starred arguments go in the Extra field verbatim. This is the node that keeps real library calls in the graph (`text.read_text(encoding=\"utf-8\")`, `rows.extend(other)`) instead of raw text.",
    params: [
      any("obj", "Object"),
      any("arg0", "Argument 1"),
      any("arg1", "Argument 2"),
      any("arg2", "Argument 3"),
    ],
    output: anyOut(),
    fields: [
      { id: "name", label: "Method" },
      { id: "args", label: "Extra" },
    ],
    requiredParams: 1,
    api: {
      python: "object.method(args)",
      cpp: "object.method(args)",
      csharp: "object.Method(args)",
      go: "object.Method(args)",
      rust: "object.method(args)",
      java: "object.method(args)",
      sql: "object.method(args)",
    },
    emit: {
      python: methodCall,
      cpp: methodCall,
      csharp: methodCall,
      go: methodCall,
      rust: methodCall,
      java: methodCall,
      sql: methodCall,
    },
  },
  {
    id: "logic.ternary",
    label: "Choose",
    domain: "Logic",
    group: "Branching",
    summary: "Pick one of two values based on a condition.",
    description:
      "The expression form of an If: returns If true when Condition holds and If false otherwise. Use it where a script writes `a if cond else b` (Python) or `cond ? a : b` (C-like) inside a larger expression.",
    params: [
      { id: "condition", label: "Condition", type: "boolean" },
      any("a", "If true"),
      any("b", "If false"),
    ],
    output: anyOut(),
    api: {
      python: "a if cond else b",
      cpp: "cond ? a : b",
      csharp: "cond ? a : b",
      go: "studioChoose(cond, a, b)",
      rust: "if cond { a } else { b }",
      java: "cond ? a : b",
      sql: "CASE WHEN cond THEN a ELSE b END",
    },
    emit: {
      python: ([c, a, b]) => `(${a} if ${c} else ${b})`,
      cpp: ([c, a, b]) => `(${c} ? ${a} : ${b})`,
      csharp: ([c, a, b]) => `(${c} ? ${a} : ${b})`,
      go: ([c, a, b]) => `studioChoose(${c}, ${a}, ${b})`,
      rust: ([c, a, b]) => `(if ${c} { ${a} } else { ${b} })`,
      java: ([c, a, b]) => `(${c} ? ${a} : ${b})`,
      sql: ([c, a, b]) => `(CASE WHEN ${c} THEN ${a} ELSE ${b} END)`,
    },
  },
  {
    id: "list.slice",
    label: "Slice",
    domain: "Data Structures",
    group: "Access",
    summary: "A range of a list, from Start up to End.",
    description:
      "Copies the elements from Start (inclusive) to End (exclusive): Python's `items[start:end]`. Use Sliced From or Sliced To when one of the bounds is open.",
    params: [list("list", "List"), num("start", "Start"), num("end", "End")],
    output: listOut(),
    api: {
      python: "items[start:end]",
      cpp: "std::vector<int>(begin() + start, begin() + end)",
      csharp: "items.GetRange(start, end - start)",
      go: "items[start:end]",
      rust: "items[start..end].to_vec()",
      java: "items.subList(start, end)",
      sql: "items[(start + 1):(end)]",
    },
    emit: {
      python: ([l, s, e]) => `${l}[${s}:${e}]`,
      // PL/pgSQL array slices are 1-based and inclusive on both ends.
      sql: ([l, s, e]) => `(${l})[((${s}) + 1):(${e})]`,
      cpp: ([l, s, e]) =>
        `std::vector<int>((${l}).begin() + (${s}), (${l}).begin() + (${e}))`,
      csharp: ([l, s, e]) => `(${l}).GetRange((int) (${s}), (int) ((${e}) - (${s})))`,
      go: ([l, s, e]) => `${l}[${s}:${e}]`,
      rust: ([l, s, e]) => `(${l})[(${s}) as usize..(${e}) as usize].to_vec()`,
      java: ([l, s, e]) => `(${l}).subList((int) (${s}), (int) (${e}))`,
    },
  },
  {
    id: "list.sliceFrom",
    label: "Sliced From",
    domain: "Data Structures",
    group: "Access",
    summary: "A list from Start to its end.",
    description:
      "Copies everything from Start onwards: Python's `items[start:]`, or C-like `items[start..]`.",
    params: [list("list", "List"), num("start", "Start")],
    output: listOut(),
    api: {
      python: "items[start:]",
      cpp: "std::vector<int>(begin() + start, end())",
      csharp: "items.GetRange(start, items.Count - start)",
      go: "items[start:]",
      rust: "items[start..].to_vec()",
      java: "items.subList(start, items.size())",
      sql: "items[(start + 1):cardinality(items)]",
    },
    emit: {
      python: ([l, s]) => `${l}[${s}:]`,
      sql: ([l, s]) => `(${l})[((${s}) + 1):cardinality(${l})]`,
      cpp: ([l, s]) => `std::vector<int>((${l}).begin() + (${s}), (${l}).end())`,
      csharp: ([l, s]) => `(${l}).GetRange((int) (${s}), (${l}).Count - (int) (${s}))`,
      go: ([l, s]) => `${l}[${s}:]`,
      rust: ([l, s]) => `(${l})[(${s}) as usize..].to_vec()`,
      java: ([l, s]) => `(${l}).subList((int) (${s}), (${l}).size())`,
    },
  },
  {
    id: "list.sliceTo",
    label: "Sliced To",
    domain: "Data Structures",
    group: "Access",
    summary: "A list from its start up to End.",
    description:
      "Copies everything before End: Python's `items[:end]`, or C-like `items[..end]`.",
    params: [list("list", "List"), num("end", "End")],
    output: listOut(),
    api: {
      python: "items[:end]",
      cpp: "std::vector<int>(begin(), begin() + end)",
      csharp: "items.GetRange(0, end)",
      go: "items[:end]",
      rust: "items[..end].to_vec()",
      java: "items.subList(0, end)",
      sql: "items[1:end]",
    },
    emit: {
      python: ([l, e]) => `${l}[:${e}]`,
      sql: ([l, e]) => `(${l})[1:(${e})]`,
      cpp: ([l, e]) => `std::vector<int>((${l}).begin(), (${l}).begin() + (${e}))`,
      csharp: ([l, e]) => `(${l}).GetRange(0, (int) (${e}))`,
      go: ([l, e]) => `${l}[:${e}]`,
      rust: ([l, e]) => `(${l})[..(${e}) as usize].to_vec()`,
      java: ([l, e]) => `(${l}).subList(0, (int) (${e}))`,
    },
  },
  {
    id: "list.concat",
    label: "Join Lists",
    domain: "Data Structures",
    group: "Build",
    summary: "One list followed by another.",
    description:
      "Returns a new list holding every item of the first list, then every item of the second. This is what a script writes as `a + b` or as a literal with a spread: `(head, *tail)`.",
    params: [list("a", "First"), list("b", "Second")],
    output: listOut(),
    api: {
      python: "a + b",
      cpp: "studio_concat(a, b)",
      csharp: "StudioConcat(a, b)",
      go: "append(a, b...)",
      rust: "[a, b].concat()",
      java: "studioConcat(a, b)",
      sql: "a || b",
    },
    emit: {
      python: ([a, b]) => `(${a} + ${b})`,
      cpp: ([a, b]) => `studio_concat(${a}, ${b})`,
      csharp: ([a, b]) => `StudioConcat(${a}, ${b})`,
      go: ([a, b]) => `append(append([]int{}, ${a}...), ${b}...)`,
      rust: ([a, b]) => `[&(${a})[..], &(${b})[..]].concat()`,
      java: ([a, b]) => `studioConcat(${a}, ${b})`,
      sql: ([a, b]) => `((${a}) || (${b}))`,
    },
  },

  // ---------------- Text, split apart and put back ----------------
  // These are the operations every real text task needs and the first catalog
  // lacked: a program can now read a line, cut it into fields, count them and
  // join them again. Each one is offered only where the target has a spelling
  // for it, so the palette never shows a node that would only warn.
  {
    id: "str.split",
    label: "Split Text",
    domain: "Strings",
    group: "Build",
    summary: "Cut text into a list at every separator.",
    description:
      "Cuts Text wherever Separator appears and returns the pieces as a list of text, the way a spreadsheet splits a CSV row. The separator is matched literally by this catalog's emitters and must not be empty; a text with no separator becomes a one-item list. Pair it with List Length to count fields, Get Item to pick one, or Join Text to write them back with a different separator.",
    params: [text("s", "Text"), text("sep", "Separator")],
    output: listOut("Items"),
    outputElement: "string",
    api: {
      python: "s.split(sep)",
      cpp: "studio_split(s, sep)",
      csharp: "s.Split(new[] { sep }, StringSplitOptions.None)",
      go: "strings.Split(s, sep)",
      rust: "s.split(sep).collect::<Vec<String>>()",
      java: "Arrays.asList(s.split(sep))",
    },
    emit: {
      python: ([s, sep]) => `${s}.split(${sep})`,
      cpp: ([s, sep]) => `studio_split(${s}, ${sep})`,
      csharp: ([s, sep]) =>
        `new List<string>(${s}.Split(new[] { ${sep} }, StringSplitOptions.None))`,
      go: ([s, sep], ctx) => {
        ctx.use("strings");
        return `strings.Split(${s}, ${sep})`;
      },
      rust: ([s, sep]) =>
        `(${s}).split((${sep}).as_str()).map(|part| part.to_string()).collect::<Vec<String>>()`,
      java: ([s, sep]) => `new ArrayList<>(Arrays.asList((${s}).split(${sep})))`,
    },
  },
  {
    id: "str.join",
    label: "Join Text",
    domain: "Strings",
    group: "Build",
    summary: "Write a list of text as one string.",
    description:
      "Puts a list of text back together, placing Separator between neighbours: `[\"a\", \"b\"]` joined with `-` is `a-b`. This is the inverse of Split Text and the usual last step before printing a row, a path or a comma-separated report. The list must hold text, not numbers; convert with To Text first.",
    params: [list("list", "Items"), text("sep", "Separator")],
    output: stringOut("Text"),
    api: {
      python: "sep.join(items)",
      cpp: "studio_join(items, sep)",
      csharp: "string.Join(sep, items)",
      go: "strings.Join(items, sep)",
      rust: "items.join(sep)",
      java: "String.join(sep, items)",
    },
    emit: {
      python: ([l, sep]) => `${sep}.join(${l})`,
      cpp: ([l, sep]) => `studio_join(${l}, ${sep})`,
      csharp: ([l, sep]) => `string.Join(${sep}, ${l})`,
      go: ([l, sep], ctx) => {
        ctx.use("strings");
        return `strings.Join(${l}, ${sep})`;
      },
      rust: ([l, sep]) => `(${l}).join((${sep}).as_str())`,
      java: ([l, sep]) => `String.join(${sep}, ${l})`,
    },
  },
  {
    id: "str.repeat",
    label: "Repeat Text",
    domain: "Strings",
    group: "Build",
    summary: "Write the same text several times.",
    description:
      "Returns Text written Times times in a row: `-` repeated twelve times is a divider. A count of zero or less produces an empty string, so a loop-free pattern is safe to build from a computed count.",
    params: [text("s", "Text"), num("n", "Times")],
    output: stringOut(),
    api: {
      python: "s * n",
      cpp: "studio_repeat(s, n)",
      csharp: "StudioRepeat(s, n)",
      go: "strings.Repeat(s, int(n))",
      rust: "s.repeat(n as usize)",
      java: "studioRepeat(s, n)",
    },
    emit: {
      python: ([s, n]) => `(${s} * ${n})`,
      cpp: ([s, n]) => `studio_repeat(${s}, ${n})`,
      csharp: ([s, n]) => `StudioRepeat(${s}, ${n})`,
      go: ([s, n], ctx) => {
        ctx.use("strings");
        return `strings.Repeat(${s}, int(${n}))`;
      },
      rust: ([s, n]) => `(${s}).repeat(${n} as usize)`,
      java: ([s, n]) => `studioRepeat(${s}, ${n})`,
    },
  },
  {
    id: "str.charCode",
    label: "Character Code",
    domain: "Strings",
    group: "Access",
    summary: "The numeric code of one character.",
    description:
      "Returns the code point of the character at Index as a whole number: `A` is 65 in every target here, because they all agree on ASCII. Use it to classify input, to shift letters in a cipher, or to compare characters as numbers. Out-of-range indices read as 0 instead of failing.",
    params: [text("s", "Text"), num("i", "Index")],
    output: numberOut("Code"),
    api: {
      python: "ord(s[i])",
      cpp: "studio_char_code(s, i)",
      csharp: "(long) s[(int) i]",
      go: "int64([]rune(s)[i])",
      rust: "s.chars().nth(i).map(...).unwrap_or(0)",
      java: "(long) s.charAt((int) i)",
    },
    emit: {
      python: ([s, i]) => `(ord(${s}[${i}]) if 0 <= ${i} < len(${s}) else 0)`,
      cpp: ([s, i]) =>
        `studio_char_code(${s}, ${i})`,
      csharp: ([s, i]) =>
        `((${i}) >= 0 && (${i}) < (${s}).Length ? (long) (${s})[(int) (${i})] : 0L)`,
      go: ([s, i]) =>
        `int64(func() rune { r := []rune(${s}); if ${i} < 0 || int(${i}) >= len(r) { return 0 }; return r[${i}] }())`,
      rust: ([s, i]) =>
        `(${s}).chars().nth(${i} as usize).map(|c| c as i64).unwrap_or(0)`,
      java: ([s, i]) =>
        `((int) (${i}) >= 0 && (int) (${i}) < (${s}).length() ? (long) (${s}).charAt((int) (${i})) : 0L)`,
    },
  },

  // ---------------- Standard input ----------------
  // ---------------- Lists: insert, remove and order ----------------
  {
    id: "list.insert",
    label: "Insert Item",
    domain: "Data Structures",
    group: "Modify",
    summary: "Return the list with one item inserted at an index.",
    description:
      "Produces a new list with Value placed at Index, moving everything from that position one step right. Index 0 puts the item first and an index at the list's length appends it, which is the same rule Python's `list.insert` and JavaScript's `splice` follow. The source list is left unchanged.",
    params: [list("list", "List"), num("i", "Index"), num("value", "Value")],
    output: listOut("List"),
    api: {
      python: "list[:i] + [value] + list[i:]",
      rust: "{ let mut t = list.clone(); t.insert(i as usize, value); t }",
    },
    emit: {
      python: ([l, i, v]) => `(${l}[:${i}] + [${v}] + ${l}[${i}:])`,
      rust: ([l, i, v]) =>
        `{ let mut __l = (${l}).clone(); let __at = (${i} as usize).min(__l.len()); __l.insert(__at, ${v}); __l }`,
    },
  },
  {
    id: "list.remove",
    label: "Remove Item",
    domain: "Data Structures",
    group: "Modify",
    summary: "Return the list without the item at an index.",
    description:
      "Produces a new list with the item at Index taken out and everything after it moved one step left. An index outside the list changes nothing instead of failing, which keeps a loop that removes while it counts safe.",
    params: [list("list", "List"), num("i", "Index")],
    output: listOut("List"),
    api: {
      python: "list[:i] + list[i + 1:]",
      rust: "{ let mut t = list.clone(); t.remove(i as usize); t }",
    },
    emit: {
      python: ([l, i]) => `(${l}[:${i}] + ${l}[${i} + 1:])`,
      rust: ([l, i]) =>
        `{ let mut __l = (${l}).clone(); if (${i} as usize) < __l.len() { __l.remove(${i} as usize); } __l }`,
    },
  },
  {
    id: "list.sortDescending",
    label: "Sort Descending",
    domain: "Data Structures",
    group: "Order",
    summary: "Return the list sorted from largest to smallest.",
    description:
      "The reverse of Sort: the largest item comes first. Sort plus Reverse gives the same list in two steps; this node says the intent once, which is what a leaderboard or a top-three report needs.",
    params: [list("list", "List")],
    output: listOut("List"),
    api: {
      python: "sorted(list, reverse=True)",
      rust: "{ let mut t = list.clone(); t.sort(); t.reverse(); t }",
    },
    emit: {
      python: ([l]) => `sorted(${l}, reverse=True)`,
      rust: ([l]) => `{ let mut __l = (${l}).clone(); __l.sort(); __l.reverse(); __l }`,
    },
  },

  // ---------------- Time ----------------
  {
    id: "time.now",
    label: "Now",
    domain: "Values",
    group: "Time",
    summary: "Milliseconds since 1 January 1970.",
    description:
      "Returns the current time as a whole number of milliseconds since the Unix epoch, the value every target's clock can produce without a date library. Subtract two readings to measure how long a step took: elapsed = Now - started. The value is not repeatable, so a program that prints it cannot be compared line for line.",
    params: [],
    output: numberOut("Milliseconds"),
    api: {
      python: "int(time.time() * 1000)",
      cpp: "system_clock::now().time_since_epoch() in ms",
      csharp: "DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()",
      go: "time.Now().UnixMilli()",
      rust: "SystemTime::now().duration_since(UNIX_EPOCH)",
      java: "System.currentTimeMillis()",
      javascript: "Date.now()",
      php: "(int) (microtime(true) * 1000)",
      ruby: "(Time.now.to_f * 1000).to_i",
      dart: "DateTime.now().millisecondsSinceEpoch",
      powershell: "[DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()",
      swift: "Int64(Date().timeIntervalSince1970 * 1000)",
      lua: "os.time() * 1000 · whole seconds",
    },
    emit: {
      python: (_args, ctx) => {
        ctx.use("time");
        return `int(time.time() * 1000)`;
      },
      cpp: () =>
        `std::chrono::duration_cast<std::chrono::milliseconds>(std::chrono::system_clock::now().time_since_epoch()).count()`,
      csharp: () => `DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()`,
      go: (_args, ctx) => {
        ctx.use("time");
        return `time.Now().UnixMilli()`;
      },
      rust: () =>
        `std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_millis() as i64).unwrap_or(0)`,
      java: () => `System.currentTimeMillis()`,
    },
  },
  // ---------------- Data: JSON ----------------
  {
    id: "json.stringify",
    label: "To JSON",
    domain: "Data",
    group: "JSON",
    summary: "Write a value as compact JSON text.",
    description:
      "Serialises the value to JSON: a record becomes `{\"a\":1}`, a list `[1,2]`, text is quoted, and booleans become `true`/`false`. The output is compact, with no spaces after `:` or `,`, so the same graph writes the same bytes in every target here. Use it to save state with Write File, to build a log line, or as the body of a request.",
    params: [any("value", "Value")],
    output: stringOut("JSON"),
    api: {
      python: 'json.dumps(v, separators=(",", ":")) · import json',
      csharp: "JsonSerializer.Serialize(v) · System.Text.Json",
      go: "studioJson(v) · encoding/json",
      swift: "JSONSerialization.data(withJSONObject:)",
      sql: "to_jsonb(v)::text",
      javascript: "JSON.stringify(v)",
      php: "json_encode(v)",
      ruby: "JSON.generate(v) · require \"json\"",
      dart: "jsonEncode(v) · dart:convert",
      powershell: "ConvertTo-Json -Compress",
    },
    emit: {
      python: ([value], ctx) => {
        ctx.use("json");
        return `json.dumps(${value}, separators=(",", ":"))`;
      },
      csharp: ([value]) => `System.Text.Json.JsonSerializer.Serialize(${value})`,
      go: ([value], ctx) => {
        ctx.use("encoding/json");
        return `studioJson(${value})`;
      },
      swift: ([value]) =>
        `((try? JSONSerialization.data(withJSONObject: ${value}, options: [.fragmentsAllowed])).flatMap { String(data: $0, encoding: .utf8) } ?? "")`,
      sql: ([value]) => `(to_jsonb(${value}))::text`,
    },
  },
  {
    id: "json.parse",
    label: "From JSON",
    domain: "Data",
    group: "JSON",
    summary: "Read JSON text as a value.",
    description:
      "Parses JSON text into a value: an object becomes a record, an array a list, a number a number. Only targets with a dynamic value can return one (Python, Go, JavaScript, TypeScript, PHP, Ruby, Dart, PowerShell and SQL); a typed target would have to invent a record shape, so the node is hidden there. Malformed text raises in Python and JavaScript and reads as no value in Go, PHP, Ruby, Dart and SQL.",
    params: [text("text", "JSON")],
    output: anyOut("Value"),
    api: {
      python: "json.loads(s) · import json",
      go: "studioParseJson(s) · encoding/json",
      sql: "s::jsonb",
      javascript: "JSON.parse(s)",
      php: "json_decode(s, true)",
      ruby: "JSON.parse(s) · require \"json\"",
      dart: "jsonDecode(s) · dart:convert",
      powershell: "ConvertFrom-Json s",
    },
    emit: {
      python: ([text], ctx) => {
        ctx.use("json");
        return `json.loads(${text})`;
      },
      go: ([text]) => `studioParseJson(${text})`,
      sql: ([text]) => `((${text})::jsonb)`,
    },
  },

  // ---------------- Environment and files ----------------
  {
    id: "env.get",
    label: "Environment Variable",
    domain: "Environment",
    group: "System",
    summary: "Read a variable from the process environment.",
    description:
      "Returns the value of the named environment variable, or an empty string when it is not set. This is how a program reads configuration without editing its code: the database URL, the API host, a feature flag, the machine's home directory. Names are looked up at run time, so the same graph behaves differently on each machine and in each shell.",
    params: [text("name", "Name")],
    output: stringOut("Value"),
    api: {
      python: "os.environ.get(name, \"\") · import os",
      cpp: "std::getenv(name) · <cstdlib>",
      csharp: "Environment.GetEnvironmentVariable(name)",
      go: "os.Getenv(name) · os",
      rust: "std::env::var(name).unwrap_or_default()",
      java: "System.getenv(name)",
      javascript: "process.env[name]",
      php: "getenv(name)",
      ruby: "ENV[name]",
      dart: "Platform.environment[name] · dart:io",
      powershell: "[Environment]::GetEnvironmentVariable(name)",
      bash: "$(printenv NAME)",
      swift: "ProcessInfo.processInfo.environment[name] · Foundation",
      c: "getenv(name)",
      lua: "os.getenv(name)",
      perl: "$ENV{name}",
      julia: "get(ENV, name, \"\")",
      sql: "current_setting(name, true)",
      pascal: "GetEnvironmentVariable(name)",
      lisp: "(sb-ext:posix-getenv name)",
    },
    emit: {
      python: ([name], ctx) => {
        ctx.use("os");
        return `(os.environ.get(${name}, "") or "")`;
      },
      cpp: ([name]) =>
        `(std::getenv(${name}) ? std::string(std::getenv(${name})) : std::string(""))`,
      csharp: ([name]) => `(Environment.GetEnvironmentVariable(${name}) ?? "")`,
      go: ([name], ctx) => {
        ctx.use("os");
        return `os.Getenv(${name})`;
      },
      rust: ([name]) => `std::env::var(${name}).unwrap_or_default()`,
      java: ([name]) => `(System.getenv(${name}) == null ? "" : System.getenv(${name}))`,
      sql: ([name]) => `COALESCE(current_setting(${name}, true), '')`,
    },
  },
  {
    id: "file.read",
    label: "Read File",
    domain: "Files",
    group: "Read",
    summary: "Read a whole text file into a value.",
    description:
      "Returns the file's contents as one string, with the line endings exactly as they are on disk. A path that does not exist or cannot be read gives an empty string instead of stopping the program, so check the text (or List Length after Split Text) when the file is required. The path is relative to the folder the program runs in.",
    params: [text("path", "Path")],
    output: stringOut("Text"),
    api: {
      python: "open(path).read() when os.path.isfile(path)",
      cpp: "studio_read_file(path) · ifstream",
      csharp: "File.ReadAllText(path)",
      go: "studioReadFile(path) · os.ReadFile",
      rust: "std::fs::read_to_string(path)",
      java: "Files.readAllBytes · UTF-8",
      javascript: "readFileSync(path, \"utf8\") · node:fs",
      php: "file_get_contents(path)",
      ruby: "File.read(path)",
      dart: "File(path).readAsStringSync() · dart:io",
      powershell: "Get-Content -Raw -LiteralPath path",
      bash: "$(cat -- path)",
      swift: "String(contentsOfFile:)",
      c: "studio_read_file(path) · fopen/fread",
      lua: "io.open(path, \"r\"):read(\"a\")",
      perl: "slurp a file handle",
      julia: "read(path, String)",
    },
    emit: {
      python: ([path], ctx) => {
        ctx.use("os");
        return `(open(${path}, encoding="utf-8").read() if os.path.isfile(${path}) else "")`;
      },
      cpp: ([path]) => `studio_read_file(${path})`,
      csharp: ([path]) =>
        `(System.IO.File.Exists(${path}) ? System.IO.File.ReadAllText(${path}) : "")`,
      go: ([path]) => `studioReadFile(${path})`,
      rust: ([path]) => `std::fs::read_to_string(${path}).unwrap_or_default()`,
      java: ([path]) => `StudioReadFile(${path})`,
    },
  },
  {
    id: "file.write",
    label: "Write File",
    domain: "Files",
    group: "Write",
    summary: "Write text to a file, replacing what was there.",
    description:
      "Writes Text to Path as UTF-8, creating the file if it does not exist and replacing it if it does. This is a statement, so it runs where it sits on the flow: connect it between two statements and the write happens at that point, in that order, with nothing wired to a result. The folder must already exist; no target creates parent folders here.",
    params: [text("path", "Path"), text("text", "Text")],
    output: null,
    sideEffect: true,
    api: {
      python: "open(path, \"w\").write(text)",
      cpp: "studio_write_file(path, text) · ofstream",
      csharp: "File.WriteAllText(path, text)",
      go: "studioWriteFile(path, text) · os.WriteFile",
      rust: "std::fs::write(path, text)",
      java: "Files.write · UTF-8",
      javascript: "writeFileSync(path, text) · node:fs",
      php: "file_put_contents(path, text)",
      ruby: "File.write(path, text)",
      dart: "File(path).writeAsStringSync(text) · dart:io",
      powershell: "Set-Content -LiteralPath path -NoNewline",
      swift: "String.write(toFile:)",
      c: "studio_write_file(path, text) · fopen/fputs",
      lua: "io.open(path, \"w\"):write(text)",
      julia: "write(path, text)",
    },
    emit: {
      python: ([path, value]) =>
        `(open(${path}, "w", encoding="utf-8").write(${value}) >= 0)`,
      cpp: ([path, value]) => `studio_write_file(${path}, ${value})`,
      csharp: ([path, value]) => `StudioWriteFile(${path}, ${value})`,
      go: ([path, value]) => `studioWriteFile(${path}, ${value})`,
      rust: ([path, value]) => `std::fs::write(${path}, ${value}).is_ok()`,
      java: ([path, value]) => `StudioWriteFile(${path}, ${value})`,
    },
  },
  {
    id: "io.readline",
    label: "Read Line",
    domain: "I/O",
    group: "Read",
    summary: "Read one line of text from the keyboard.",
    description:
      "Reads a line from standard input and returns it without the line ending, the value Python's `input()` produces. The program waits until the user presses Enter, so a graph that reads must have something to feed it: a terminal, a pipe, or a file redirected into the run. This is the node that makes an interactive exercise possible.",
    params: [],
    output: stringOut("Line"),
    api: {
      python: "input()",
      cpp: "std::getline(std::cin, line)",
      csharp: "Console.ReadLine()",
      go: "bufio.NewReader(os.Stdin).ReadString('\\n')",
      rust: "std::io::stdin().read_line(&mut line)",
      java: "new Scanner(System.in).nextLine()",
    },
    emit: {
      python: () => `input()`,
      cpp: () => `studio_read_line()`,
      csharp: () => `(Console.ReadLine() ?? "")`,
      go: (_args, ctx) => {
        ctx.use("bufio");
        ctx.use("os");
        ctx.use("strings");
        return `studioReadLine()`;
      },
      rust: () =>
        `{ let mut __line = String::new(); std::io::stdin().read_line(&mut __line).ok(); __line.trim_end().to_string() }`,
      java: () => `studioReadLine()`,
    },
  },
  {
    id: "io.readNumber",
    label: "Read Number",
    domain: "I/O",
    group: "Read",
    summary: "Read one whole number from the keyboard.",
    description:
      "Reads a line from standard input and parses it as a whole number, the value Python's `int(input())` produces. A line that is not a number stops a Python program with a ValueError and becomes 0 in the targets that parse leniently, so validate with To Number when the input is not under your control. Read Line plus To Number is the same thing written in two nodes.",
    params: [],
    output: numberOut("Number"),
    api: {
      python: "int(input())",
      cpp: "std::stoll(std::getline(std::cin, line))",
      csharp: "long.Parse(Console.ReadLine())",
      go: "strconv.Atoi(readLine())",
      rust: "line.trim().parse::<i64>()",
      java: "Long.parseLong(new Scanner(System.in).nextLine())",
    },
    emit: {
      python: () => `int(input())`,
      cpp: () => `studio_to_int(studio_read_line())`,
      csharp: () => `StudioToLong(Console.ReadLine() ?? "")`,
      go: (_args, ctx) => {
        ctx.use("bufio");
        ctx.use("os");
        ctx.use("strings");
        return `studioToInt(studioReadLine())`;
      },
      rust: () =>
        `{ let mut __line = String::new(); std::io::stdin().read_line(&mut __line).ok(); __line.trim().parse::<i64>().unwrap_or(0) }`,
      java: () => `studioToInt(studioReadLine())`,
    },
  },
];

/* ------------------------------------------------------------------ */
/* Java and SQL                                                        */
/*                                                                     */
/* Added after the first catalog, so their per-language surface lives   */
/* in one table keyed by builtin id instead of being sprinkled through  */
/* every spec block above. The ids are validated against the catalog.   */
/* ------------------------------------------------------------------ */

const EXTRA_API: Record<string, { java: string; sql: string }> = {
  "math.abs": { java: "Math.abs(x)", sql: "abs(x)" },
  "math.min": { java: "Math.min(a, b)", sql: "least(a, b)" },
  "math.max": { java: "Math.max(a, b)", sql: "greatest(a, b)" },
  "math.pow": {
    java: "(long) Math.pow(base, exp)",
    sql: "power(base::double precision, exp::double precision)::bigint",
  },
  "math.sqrt": {
    java: "(long) Math.sqrt(x)",
    sql: "floor(sqrt(x::double precision))::bigint",
  },
  "math.floor": { java: "(long) Math.floor(x)", sql: "floor(x)::bigint" },
  "math.ceil": { java: "(long) Math.ceil(x)", sql: "ceil(x)::bigint" },
  "math.round": { java: "Math.round(x)", sql: "round(x)::bigint" },
  "math.clamp": {
    java: "Math.max(low, Math.min(high, x))",
    sql: "least(greatest(x, low), high)",
  },
  "str.upper": { java: "s.toUpperCase()", sql: "upper(s)" },
  "str.lower": { java: "s.toLowerCase()", sql: "lower(s)" },
  "str.trim": { java: "s.trim()", sql: "btrim(s)" },
  "str.replace": { java: "s.replace(from, to)", sql: "replace(s, from, to)" },
  "str.contains": { java: "s.contains(needle)", sql: "position(needle in s) > 0" },
  "str.startsWith": {
    java: "s.startsWith(prefix)",
    sql: "left(s, length(prefix)) = prefix",
  },
  "str.endsWith": {
    java: "s.endsWith(suffix)",
    sql: "right(s, length(suffix)) = suffix",
  },
  "str.indexOf": { java: "(long) s.indexOf(needle)", sql: "position(needle in s) - 1" },
  "str.charAt": { java: "String.valueOf(s.charAt((int) i))", sql: "substr(s, i + 1, 1)" },
  "str.substring": {
    java: "s.substring((int) start, (int) (start + len))",
    sql: "substr(s, start + 1, len)",
  },
  "str.toText": { java: "String.valueOf(v)", sql: "v::text" },
  "str.toNumber": {
    java: "studioToInt(s)",
    sql: "CASE WHEN s ~ '^[[:space:]]*-?[0-9]+[[:space:]]*$' THEN btrim(s)::bigint ELSE 0 END",
  },
  "list.append": { java: "studioAppend(list, value)", sql: "list || value" },
  "list.sort": {
    java: "studioSort(list)",
    sql: "ARRAY(SELECT x FROM unnest(list) AS x ORDER BY x)",
  },
  "list.reverse": {
    java: "studioReverse(list)",
    sql: "ARRAY(SELECT x FROM unnest(list) WITH ORDINALITY AS t(x, n) ORDER BY n DESC)",
  },
  "list.get": { java: "list.get((int) i)", sql: "list[i + 1]" },
  "list.contains": { java: "list.contains(value)", sql: "value = ANY(list)" },
  "list.sum": {
    java: "studioSum(list)",
    sql: "COALESCE((SELECT sum(x)::bigint FROM unnest(list) AS x), 0)",
  },
  "list.indexOf": {
    java: "studioIndexOf(list, value)",
    sql: "COALESCE((SELECT (t.n - 1)::bigint FROM unnest(list) WITH ORDINALITY AS t(x, n) WHERE t.x = value LIMIT 1), -1)",
  },
};

const EXTRA_EMIT: Record<string, { java: BuiltinEmitter; sql: BuiltinEmitter }> = {
  "math.abs": { java: ([x]) => `Math.abs(${x})`, sql: ([x]) => `abs(${x})` },
  "math.min": {
    java: ([a, b]) => `Math.min(${a}, ${b})`,
    sql: ([a, b]) => `least(${a}, ${b})`,
  },
  "math.max": {
    java: ([a, b]) => `Math.max(${a}, ${b})`,
    sql: ([a, b]) => `greatest(${a}, ${b})`,
  },
  "math.pow": {
    java: ([b, e]) => `(long) Math.pow(${b}, ${e})`,
    sql: ([b, e]) =>
      `power((${b})::double precision, (${e})::double precision)::bigint`,
  },
  "math.sqrt": {
    java: ([x]) => `(long) Math.sqrt(${x})`,
    sql: ([x]) => `floor(sqrt((${x})::double precision))::bigint`,
  },
  "math.floor": { java: ([x]) => `(long) Math.floor(${x})`, sql: ([x]) => `floor(${x})::bigint` },
  "math.ceil": { java: ([x]) => `(long) Math.ceil(${x})`, sql: ([x]) => `ceil(${x})::bigint` },
  "math.round": { java: ([x]) => `Math.round(${x})`, sql: ([x]) => `round(${x})::bigint` },
  "math.clamp": {
    java: ([x, lo, hi]) => `Math.max(${lo}, Math.min(${hi}, ${x}))`,
    sql: ([x, lo, hi]) => `least(greatest(${x}, ${lo}), ${hi})`,
  },
  "str.upper": { java: ([s]) => `(${s}).toUpperCase()`, sql: ([s]) => `upper(${s})` },
  "str.lower": { java: ([s]) => `(${s}).toLowerCase()`, sql: ([s]) => `lower(${s})` },
  "str.trim": { java: ([s]) => `(${s}).trim()`, sql: ([s]) => `btrim(${s})` },
  "str.replace": {
    java: ([s, f, t]) => `(${s}).replace(${f}, ${t})`,
    sql: ([s, f, t]) => `replace(${s}, ${f}, ${t})`,
  },
  "str.contains": {
    java: ([s, n]) => `(${s}).contains(${n})`,
    sql: ([s, n]) => `(position(${n} in ${s}) > 0)`,
  },
  "str.startsWith": {
    java: ([s, p]) => `(${s}).startsWith(${p})`,
    sql: ([s, p]) => `(left(${s}, length(${p})) = ${p})`,
  },
  "str.endsWith": {
    java: ([s, p]) => `(${s}).endsWith(${p})`,
    sql: ([s, p]) => `(right(${s}, length(${p})) = ${p})`,
  },
  "str.indexOf": {
    java: ([s, n]) => `(long) (${s}).indexOf(${n})`,
    sql: ([s, n]) => `(position(${n} in ${s}) - 1)`,
  },
  "str.charAt": {
    java: ([s, i]) => `String.valueOf((${s}).charAt((int) (${i})))`,
    sql: ([s, i]) => `substr(${s}, (${i}) + 1, 1)`,
  },
  "str.substring": {
    java: ([s, st, ln]) => `(${s}).substring((int) (${st}), (int) (${st} + ${ln}))`,
    sql: ([s, st, ln]) => `substr(${s}, (${st}) + 1, ${ln})`,
  },
  "str.toText": { java: ([v]) => `String.valueOf(${v})`, sql: ([v]) => `(${v})::text` },
  "str.toNumber": {
    java: ([s]) => `studioToInt(${s})`,
    sql: ([s]) =>
      `(CASE WHEN (${s}) ~ '^[[:space:]]*-?[0-9]+[[:space:]]*$' THEN btrim(${s})::bigint ELSE 0 END)`,
  },
  "list.append": {
    java: ([l, v]) => `studioAppend(${l}, ${v})`,
    sql: ([l, v]) => `((${l}) || ${v})`,
  },
  "list.sort": {
    java: ([l]) => `studioSort(${l})`,
    sql: ([l]) => `ARRAY(SELECT x FROM unnest(${l}) AS x ORDER BY x)`,
  },
  "list.reverse": {
    java: ([l]) => `studioReverse(${l})`,
    sql: ([l]) =>
      `ARRAY(SELECT x FROM unnest(${l}) WITH ORDINALITY AS t(x, n) ORDER BY n DESC)`,
  },
  "list.get": {
    java: ([l, i]) => `(${l}).get((int) (${i}))`,
    sql: ([l, i]) => `(${l})[(${i}) + 1]`,
  },
  "list.contains": {
    java: ([l, v]) => `(${l}).contains(${v})`,
    sql: ([l, v]) => `((${v}) = ANY(${l}))`,
  },
  "list.sum": {
    java: ([l]) => `studioSum(${l})`,
    sql: ([l]) => `COALESCE((SELECT sum(x)::bigint FROM unnest(${l}) AS x), 0)`,
  },
  "list.indexOf": {
    java: ([l, v]) => `studioIndexOf(${l}, ${v})`,
    sql: ([l, v]) =>
      `COALESCE((SELECT (t.n - 1)::bigint FROM unnest(${l}) WITH ORDINALITY AS t(x, n) WHERE t.x = ${v} LIMIT 1), -1)`,
  },
};

for (const spec of BUILTIN_SPECS) {
  const api = EXTRA_API[spec.id];
  const emit = EXTRA_EMIT[spec.id];
  if (api) Object.assign(spec.api, api);
  if (emit) Object.assign(spec.emit, emit);
}

// Lua and Perl keep their emitters in one table of their own; attach them here
// so every consumer still reads the catalog as one list. The web targets do the
// same, and TypeScript reuses JavaScript's emitters.
attachScriptTargets(BUILTIN_SPECS);
attachWebTargets(BUILTIN_SPECS);
attachScriptingTargets(BUILTIN_SPECS);

const unknownExtra = [...Object.keys(EXTRA_API), ...Object.keys(EXTRA_EMIT)].filter(
  (id) => !BUILTIN_SPECS.some((spec) => spec.id === id),
);
if (unknownExtra.length) {
  throw new Error(`Built-in emitters reference unknown ids: ${unknownExtra.join(", ")}`);
}

export const BUILTIN_MAP: Record<string, BuiltinSpec> = Object.fromEntries(
  BUILTIN_SPECS.map((spec) => [spec.id, spec]),
);

export function getBuiltin(id: string): BuiltinSpec | undefined {
  return BUILTIN_MAP[id];
}
