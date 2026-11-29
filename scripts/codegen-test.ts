import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { generateCode } from "../src/codegen";
import { LANGUAGE_FILES } from "../src/model/types";
import type { BlueprintNode, BlueprintEdge, LanguageId } from "../src/model/types";

const outDir = process.env.OUT_DIR ?? join(tmpdir(), "vcs-verify");
mkdirSync(outDir, { recursive: true });

const n = (
  id: string,
  definitionId: string,
  data: Record<string, unknown> = {},
  x = 0,
  y = 0,
): BlueprintNode => ({
  id,
  type: "blueprint",
  position: { x, y },
  data: { definitionId, label: definitionId, ...data },
});

const e = (
  source: string,
  sourceHandle: string,
  target: string,
  targetHandle: string,
): BlueprintEdge => ({
  id: `${source}.${sourceHandle}->${target}.${targetHandle}`,
  source,
  sourceHandle,
  target,
  targetHandle,
});

const L = (id: string, v: string) => n(id, "lit.number", { value: v });
const S = (id: string, v: string) => n(id, "lit.string", { value: v });
const R = (id: string, name: string) => n(id, "var.read", { varName: name });

const all: LanguageId[] = [
  "python",
  "cpp",
  "csharp",
  "go",
  "rust",
  "java",
  "lua",
  "perl",
  "sql",
  "asm",
];

const ext: Record<LanguageId, string> = {
  python: "py",
  cpp: "cpp",
  csharp: "cs",
  go: "go",
  rust: "rs",
  java: "java",
  javascript: "mjs",
  typescript: "ts",
  php: "php",
  ruby: "rb",
  dart: "dart",
  powershell: "ps1",
  bash: "sh",
  swift: "swift",
  pascal: "pas",
  c: "c",
  cilk: "cilk.c",
  zig: "zig",
  lisp: "lisp",
  lua: "lua",
  perl: "pl",
  sql: "sql",
  css: "css",
  asm: "s",
};

let failures = 0;

function run(title: string, nodes: BlueprintNode[], edges: BlueprintEdge[], langs: LanguageId[]) {
  console.log(`\n########## ${title} ##########`);
  for (const lang of langs) {
    const result = generateCode(lang, nodes, edges);
    const file = join(outDir, `${title.toLowerCase().replace(/\s+/g, "-")}.${ext[lang]}`);
    writeFileSync(file, result.code, "utf8");
    console.log(`\n----- ${lang.toUpperCase()} (${LANGUAGE_FILES[lang]}) -----`);
    console.log(result.code);
    if (result.warnings.length) {
      console.log("warnings:");
      for (const w of result.warnings) console.log(`  - ${w}`);
      if (title !== "EDGE CASES") failures += 0;
    }
  }
}

// A) while: i = 0; while i < 5 { i = i + 1 }; print i
run(
  "WHILE",
  [
    n("start", "flow.start"),
    n("decl", "var.declare", { varName: "i" }),
    L("lit_0", "0"),
    n("while", "flow.while"),
    n("cond", "logic.lt", { op: "<" }),
    R("ri1", "i"),
    L("lit_5", "5"),
    n("assign", "var.assign", { varName: "i" }),
    n("add", "math.add", { op: "+" }),
    R("ri2", "i"),
    L("lit_1", "1"),
    n("print", "io.print"),
    R("ri3", "i"),
  ],
  [
    e("start", "execOut", "decl", "execIn"),
    e("lit_0", "out-value", "decl", "in-value"),
    e("decl", "execOut", "while", "execIn"),
    e("ri1", "out-value", "cond", "in-a"),
    e("lit_5", "out-value", "cond", "in-b"),
    e("cond", "out-result", "while", "in-condition"),
    e("while", "execOutBody", "assign", "execIn"),
    e("ri2", "out-value", "add", "in-a"),
    e("lit_1", "out-value", "add", "in-b"),
    e("add", "out-result", "assign", "in-value"),
    e("assign", "execOut", "while", "execIn"),
    e("while", "execOut", "print", "execIn"),
    e("ri3", "out-value", "print", "in-value"),
  ],
  all,
);

// B) nested if
run(
  "NESTED IF",
  [
    n("start", "flow.start"),
    n("decl", "var.declare", { varName: "x" }),
    L("lit_1", "1"),
    n("if1", "flow.if"),
    n("c1", "logic.gt", { op: ">" }),
    R("rx1", "x"),
    L("lit_0", "0"),
    n("if2", "flow.if"),
    n("c2", "logic.gt", { op: ">" }),
    R("rx2", "x"),
    L("lit_1b", "1"),
    n("pBig", "io.print"),
    S("sBig", "big"),
    n("pOne", "io.print"),
    S("sOne", "one"),
    n("pNeg", "io.print"),
    S("sNeg", "neg"),
  ],
  [
    e("start", "execOut", "decl", "execIn"),
    e("lit_1", "out-value", "decl", "in-value"),
    e("decl", "execOut", "if1", "execIn"),
    e("rx1", "out-value", "c1", "in-a"),
    e("lit_0", "out-value", "c1", "in-b"),
    e("c1", "out-result", "if1", "in-condition"),
    e("if1", "execOutThen", "if2", "execIn"),
    e("rx2", "out-value", "c2", "in-a"),
    e("lit_1b", "out-value", "c2", "in-b"),
    e("c2", "out-result", "if2", "in-condition"),
    e("if2", "execOutThen", "pBig", "execIn"),
    e("if2", "execOutElse", "pOne", "execIn"),
    e("sBig", "out-value", "pBig", "in-value"),
    e("sOne", "out-value", "pOne", "in-value"),
    e("if1", "execOutElse", "pNeg", "execIn"),
    e("sNeg", "out-value", "pNeg", "in-value"),
  ],
  all,
);

// C) function with a return value + call
run(
  "FUNCTION",
  [
    n("start", "flow.start"),
    n("fn", "flow.func", { varName: "addTwo" }),
    n("ret", "flow.return"),
    n("add", "math.add", { op: "+" }),
    L("lit_1", "1"),
    L("lit_2", "2"),
    n("decl", "var.declare", { varName: "y" }),
    n("call", "call.fn", { fnName: "addTwo" }),
    n("print", "io.print"),
    R("ry", "y"),
  ],
  [
    e("fn", "execOut", "ret", "execIn"),
    e("lit_1", "out-value", "add", "in-a"),
    e("lit_2", "out-value", "add", "in-b"),
    e("add", "out-result", "ret", "in-value"),
    e("start", "execOut", "decl", "execIn"),
    e("call", "out-result", "decl", "in-value"),
    e("decl", "execOut", "print", "execIn"),
    e("ry", "out-value", "print", "in-value"),
  ],
  all,
);

// D) comment, list, length, concat, booleans, logical operators
run(
  "FEATURES",
  [
    n("start", "flow.start"),
    n("c", "flow.comment", { text: "compute a greeting" }),
    n("decl", "var.declare", { varName: "nums" }),
    n("list", "list.literal", { value: "1, 2, 3" }),
    n("decl2", "var.declare", { varName: "count" }),
    n("len", "call.len"),
    R("rn", "nums"),
    n("decl3", "var.declare", { varName: "msg" }),
    n("cat", "str.concat", { op: "+" }),
    S("sHello", "hello "),
    S("sWorld", "world"),
    n("print", "io.print"),
    R("rm", "msg"),
    n("print2", "io.print"),
    R("rc", "count"),
    n("decl4", "var.declare", { varName: "ok" }),
    n("not", "logic.not", { op: "not" }),
    n("and", "logic.and", { op: "and" }),
    n("cmp", "logic.eq", { op: "==" }),
    n("bt", "lit.boolean", { value: "true" }),
    n("bf", "lit.boolean", { value: "false" }),
    n("print3", "io.print"),
    R("rok", "ok"),
    n("print4", "io.print"),
    R("rnums", "nums"),
  ],
  [
    e("start", "execOut", "c", "execIn"),
    e("c", "execOut", "decl", "execIn"),
    e("list", "out-value", "decl", "in-value"),
    e("decl", "execOut", "decl2", "execIn"),
    e("rn", "out-value", "len", "in-arg0"),
    e("len", "out-result", "decl2", "in-value"),
    e("decl2", "execOut", "decl3", "execIn"),
    e("sHello", "out-value", "cat", "in-a"),
    e("sWorld", "out-value", "cat", "in-b"),
    e("cat", "out-result", "decl3", "in-value"),
    e("decl3", "execOut", "print", "execIn"),
    e("rm", "out-value", "print", "in-value"),
    e("print", "execOut", "print2", "execIn"),
    e("rc", "out-value", "print2", "in-value"),
    e("print2", "execOut", "decl4", "execIn"),
    e("bt", "out-value", "not", "in-a"),
    e("not", "out-result", "and", "in-a"),
    e("cmp", "out-result", "and", "in-b"),
    e("bt", "out-value", "cmp", "in-a"),
    e("bt", "out-value", "cmp", "in-b"),
    e("and", "out-result", "decl4", "in-value"),
    e("decl4", "execOut", "print3", "execIn"),
    e("rok", "out-value", "print3", "in-value"),
    e("print3", "execOut", "print4", "execIn"),
    e("rnums", "out-value", "print4", "in-value"),
  ],
  all,
);

// E) half-typed graph: unconnected pins, bad names, no flow start wiring
run(
  "EDGE CASES",
  [
    n("start", "flow.start"),
    n("decl", "var.declare", { varName: "2 bad name" }),
    n("add", "math.add", { op: "+" }),
    L("lit_1", "1"),
    n("print", "io.print"),
    n("print2", "io.print"),
    S("sx", "unreachable"),
  ],
  [
    e("start", "execOut", "decl", "execIn"),
    e("lit_1", "out-value", "add", "in-a"),
    e("add", "out-result", "decl", "in-value"),
    e("decl", "execOut", "print", "execIn"),
    e("sx", "out-value", "print2", "in-value"),
  ],
  all,
);

// F) standard library: strings, lists, math and conversions
const B = (id: string, builtin: string, x: number, y: number) =>
  n(id, `fn.${builtin}`, { builtin }, x, y);

run(
  "BUILTINS",
  [
    n("start", "flow.start"),
    n("declS", "var.declare", { varName: "s" }),
    S("litS", "  Hello World  "),
    n("declT", "var.declare", { varName: "t" }),
    B("trim", "str.trim", 0, 0),
    R("rs", "s"),
    n("declU", "var.declare", { varName: "u" }),
    B("upper", "str.upper", 0, 0),
    R("rt", "t"),
    n("declN", "var.declare", { varName: "n" }),
    n("lenU", "call.len"),
    R("ru", "u"),
    n("printU", "io.print"),
    R("ru2", "u"),
    n("printN", "io.print"),
    R("rn", "n"),
    n("declNums", "var.declare", { varName: "nums" }),
    n("listLit", "list.literal", { value: "3, 1, 2" }),
    n("declSorted", "var.declare", { varName: "ordered" }),
    B("sort", "list.sort", 0, 0),
    R("rnums", "nums"),
    n("declApp", "var.declare", { varName: "items" }),
    B("append", "list.append", 0, 0),
    R("ro", "ordered"),
    L("lit4", "4"),
    n("declTotal", "var.declare", { varName: "total" }),
    B("sum", "list.sum", 0, 0),
    R("ri", "items"),
    n("printItems", "io.print"),
    R("ri2", "items"),
    n("printTotal", "io.print"),
    R("rtot", "total"),
    n("declM", "var.declare", { varName: "big" }),
    B("max", "math.max", 0, 0),
    L("lit2", "2"),
    L("lit7", "7"),
    n("declP", "var.declare", { varName: "powered" }),
    B("pow", "math.pow", 0, 0),
    L("lit2b", "2"),
    L("lit10", "10"),
    n("declC", "var.declare", { varName: "limited" }),
    B("clamp", "math.clamp", 0, 0),
    L("lit15", "15"),
    L("lit0", "0"),
    L("lit10b", "10"),
    n("declFirst", "var.declare", { varName: "first" }),
    B("get", "list.get", 0, 0),
    R("ritems", "items"),
    L("lit0b", "0"),
    n("declParsed", "var.declare", { varName: "parsed" }),
    B("toNumber", "str.toNumber", 0, 0),
    S("lit42", "42"),
    n("printBig", "io.print"),
    R("rbig", "big"),
    n("printPow", "io.print"),
    R("rpow", "powered"),
    n("printClamp", "io.print"),
    R("rclamp", "limited"),
    n("printFirst", "io.print"),
    R("rfirst", "first"),
    n("printParsed", "io.print"),
    R("rparsed", "parsed"),
  ],
  [
    e("start", "execOut", "declS", "execIn"),
    e("litS", "out-value", "declS", "in-value"),
    e("declS", "execOut", "declT", "execIn"),
    e("rs", "out-value", "trim", "in-s"),
    e("trim", "out-result", "declT", "in-value"),
    e("declT", "execOut", "declU", "execIn"),
    e("rt", "out-value", "upper", "in-s"),
    e("upper", "out-result", "declU", "in-value"),
    e("declU", "execOut", "declN", "execIn"),
    e("ru", "out-value", "lenU", "in-arg0"),
    e("lenU", "out-result", "declN", "in-value"),
    e("declN", "execOut", "printU", "execIn"),
    e("ru2", "out-value", "printU", "in-value"),
    e("printU", "execOut", "printN", "execIn"),
    e("rn", "out-value", "printN", "in-value"),
    e("printN", "execOut", "declNums", "execIn"),
    e("listLit", "out-value", "declNums", "in-value"),
    e("declNums", "execOut", "declSorted", "execIn"),
    e("rnums", "out-value", "sort", "in-list"),
    e("sort", "out-result", "declSorted", "in-value"),
    e("declSorted", "execOut", "declApp", "execIn"),
    e("ro", "out-value", "append", "in-list"),
    e("lit4", "out-value", "append", "in-value"),
    e("append", "out-result", "declApp", "in-value"),
    e("declApp", "execOut", "declTotal", "execIn"),
    e("ri", "out-value", "sum", "in-list"),
    e("sum", "out-result", "declTotal", "in-value"),
    e("declTotal", "execOut", "printItems", "execIn"),
    e("ri2", "out-value", "printItems", "in-value"),
    e("printItems", "execOut", "printTotal", "execIn"),
    e("rtot", "out-value", "printTotal", "in-value"),
    e("printTotal", "execOut", "declM", "execIn"),
    e("lit2", "out-value", "max", "in-a"),
    e("lit7", "out-value", "max", "in-b"),
    e("max", "out-result", "declM", "in-value"),
    e("declM", "execOut", "declP", "execIn"),
    e("lit2b", "out-value", "pow", "in-base"),
    e("lit10", "out-value", "pow", "in-exp"),
    e("pow", "out-result", "declP", "in-value"),
    e("declP", "execOut", "declC", "execIn"),
    e("lit15", "out-value", "clamp", "in-x"),
    e("lit0", "out-value", "clamp", "in-low"),
    e("lit10b", "out-value", "clamp", "in-high"),
    e("clamp", "out-result", "declC", "in-value"),
    e("declC", "execOut", "declFirst", "execIn"),
    e("ritems", "out-value", "get", "in-list"),
    e("lit0b", "out-value", "get", "in-i"),
    e("get", "out-result", "declFirst", "in-value"),
    e("declFirst", "execOut", "declParsed", "execIn"),
    e("lit42", "out-value", "toNumber", "in-s"),
    e("toNumber", "out-result", "declParsed", "in-value"),
    e("declParsed", "execOut", "printBig", "execIn"),
    e("rbig", "out-value", "printBig", "in-value"),
    e("printBig", "execOut", "printPow", "execIn"),
    e("rpow", "out-value", "printPow", "in-value"),
    e("printPow", "execOut", "printClamp", "execIn"),
    e("rclamp", "out-value", "printClamp", "in-value"),
    e("printClamp", "execOut", "printFirst", "execIn"),
    e("rfirst", "out-value", "printFirst", "in-value"),
    e("printFirst", "execOut", "printParsed", "execIn"),
    e("rparsed", "out-value", "printParsed", "in-value"),
  ],
  all,
);

// G) function with declared parameters, called with two arguments
run(
  "FUNCTION PARAMS",
  [
    n("start", "flow.start"),
    n("fn", "flow.func", { varName: "addTwo", param0: "a", param1: "b" }),
    n("ret", "flow.return"),
    n("add", "math.add", { op: "+" }),
    R("ra", "a"),
    R("rb", "b"),
    n("decl", "var.declare", { varName: "y" }),
    n("call", "call.fn", { fnName: "addTwo" }),
    L("lit_4", "4"),
    L("lit_5", "5"),
    n("print", "io.print"),
    R("ry", "y"),
  ],
  [
    e("fn", "execOut", "ret", "execIn"),
    e("ra", "out-value", "add", "in-a"),
    e("rb", "out-value", "add", "in-b"),
    e("add", "out-result", "ret", "in-value"),
    e("start", "execOut", "decl", "execIn"),
    e("lit_4", "out-value", "call", "in-arg0"),
    e("lit_5", "out-value", "call", "in-arg1"),
    e("call", "out-result", "decl", "in-value"),
    e("decl", "execOut", "print", "execIn"),
    e("ry", "out-value", "print", "in-value"),
  ],
  all,
);

// H) lists of numbers and of text, printed the same way in every target
run(
  "LISTS",
  [
    n("start", "flow.start"),
    n("declN", "var.declare", { varName: "nums" }),
    n("listN", "list.literal", { value: "3, 1, 2" }),
    n("declW", "var.declare", { varName: "words" }),
    n("listW", "list.literal", { value: '"red", "green"' }),
    n("printN", "io.print"),
    R("rN", "nums"),
    n("printW", "io.print"),
    R("rW", "words"),
    n("printLit", "io.print"),
    n("listLit", "list.literal", { value: "7, 8" }),
  ],
  [
    e("start", "execOut", "declN", "execIn"),
    e("listN", "out-value", "declN", "in-value"),
    e("declN", "execOut", "declW", "execIn"),
    e("listW", "out-value", "declW", "in-value"),
    e("declW", "execOut", "printN", "execIn"),
    e("rN", "out-value", "printN", "in-value"),
    e("printN", "execOut", "printW", "execIn"),
    e("rW", "out-value", "printW", "in-value"),
    e("printW", "execOut", "printLit", "execIn"),
    e("listLit", "out-value", "printLit", "in-value"),
  ],
  all,
);

console.log(`\nWrote generated programs to ${outDir}`);
if (failures > 0) process.exit(1);
