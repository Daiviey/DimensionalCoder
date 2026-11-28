import { getBuiltin } from "./builtins";
import { libraryImport } from "./libraries";
import { SCRIPT_SNIPPETS } from "./scriptSnippets";
import type { LanguageId, NodeDefinition } from "./types";

type Snippets = Partial<Record<LanguageId, string>>;

const noAsm = "# not emitted for Assembly";
const noSql = "-- not emitted for SQL";
const noExceptionsAsm = "# the Assembly target has no exceptions";

/**
 * A snippet that is the same in every target that is not listed in `overrides`.
 * Python is never in the table: it comes from the catalog's own `code`.
 */
const forTargets = (text: string, overrides: Snippets = {}): Snippets => ({
  cpp: text,
  csharp: text,
  go: text,
  rust: text,
  java: text,
  sql: text,
  asm: text,
  ...overrides,
});

/**
 * How each structural node is written in the seven targets other than Python.
 *
 * Python's shape is the catalog's `code`; this table adds the rest, so the
 * tooltip always shows the shape of the selected target rather than a stand-in.
 * A target that cannot express the node says so in its snippet, matching the
 * warning the generator reports.
 */
const SNIPPETS: Record<string, Snippets> = {
  "flow.start": forTargets("// program starts here", {
    sql: "-- program starts here",
    asm: "# program starts here",
  }),
  "flow.if": forTargets("if (condition) {\n    ...\n} else {\n    ...\n}", {
    go: "if condition {\n    ...\n} else {\n    ...\n}",
    rust: "if condition {\n    ...\n} else {\n    ...\n}",
    sql: "IF condition THEN\n    ...\nELSE\n    ...\nEND IF;",
    asm: "cmpq $0, %rax\nje .Lelse",
  }),
  "flow.while": forTargets("while (condition) {\n    ...\n}", {
    go: "for condition {\n    ...\n}",
    rust: "while condition {\n    ...\n}",
    sql: "WHILE condition LOOP\n    ...\nEND LOOP;",
    asm: ".Lbegin:\n    ...\n    jmp .Lbegin",
  }),
  "flow.foreach": forTargets("for (const auto& item : items) {\n    ...\n}", {
    csharp: "foreach (var item in items)\n{\n    ...\n}",
    go: "for _, item := range items {\n    ...\n}",
    rust: "for item in items {\n    ...\n}",
    java: "for (var item : items) {\n    ...\n}",
    sql: "FOREACH item IN ARRAY items LOOP\n    ...\nEND LOOP;",
    asm: noAsm,
  }),
  "flow.func": forTargets("auto name(params) {\n    ...\n}", {
    csharp: "static dynamic name(params) {\n    ...\n}",
    go: "func name(params) int {\n    ...\n}",
    rust: "fn name(params) -> i64 {\n    ...\n}",
    java: "static long name(params) {\n    ...\n}",
    sql: "CREATE OR REPLACE FUNCTION name(params)\nRETURNS bigint AS $$ ... $$",
    asm: "name:\n    # parameters pop into slots",
  }),
  "flow.with": forTargets("// no context manager: the body alone is emitted", {
    sql: "-- no context manager: the body alone is emitted",
    asm: noAsm,
  }),
  "flow.return": forTargets("return value;", {
    go: "return value",
    sql: "RETURN value;",
    asm: "ret",
  }),
  "flow.comment": forTargets("// text", {
    sql: "-- text",
    asm: "# text",
  }),
  "flow.expr": forTargets("value;", {
    go: "value",
    sql: "PERFORM value;",
    asm: "popq %rax",
  }),
  "flow.break": forTargets("break;", {
    go: "break",
    sql: "EXIT;",
    asm: "jmp .Lw1_end",
  }),
  "flow.continue": forTargets("continue;", {
    go: "continue",
    sql: "CONTINUE;",
    asm: "jmp .Lw1_begin",
  }),
  "flow.raise": {
    cpp: "throw std::runtime_error(value);",
    csharp: "throw new Exception(value);",
    go: "panic(value)",
    rust: 'panic!("{}", value);',
    java: "throw new RuntimeException(value);",
    sql: "RAISE EXCEPTION '%', value;",
    asm: noExceptionsAsm,
  },
  "flow.try": {
    cpp: "try {\n    ...\n} catch (const std::exception& e) {\n    ...\n}",
    csharp: "try {\n    ...\n} catch (Exception e) {\n    ...\n}",
    go: "defer func() {\n    if e := recover(); e != nil {\n        ...\n    }\n}()",
    rust: "std::panic::catch_unwind(|| {\n    ...\n})",
    java: "try {\n    ...\n} catch (Exception e) {\n    ...\n}",
    sql: "BEGIN\n    ...\nEXCEPTION WHEN OTHERS THEN\n    ...\nEND;",
    asm: noExceptionsAsm,
  },
  "flow.import": {
    cpp: "#include <module>",
    csharp: "using Module;",
    go: 'import "module"',
    rust: "use module;",
    java: "import module;",
    sql: "-- module: SQL has no import statement",
    asm: "# the Assembly target has no imports",
  },
  "flow.raw": forTargets("// copied exactly as written", {
    sql: "-- copied exactly as written",
    asm: "# copied exactly as written",
  }),
  "var.declare": {
    cpp: "auto x = value;",
    csharp: "var x = value;",
    go: "x := value",
    rust: "let mut x = value;",
    java: "long x = value;",
    sql: "x := value;",
    asm: "popq %rax\nmovq %rax, var_x(%rip)",
  },
  "var.assign": forTargets("x = value;", {
    go: "x = value",
    sql: "x := value;",
    asm: "movq %rax, var_x(%rip)",
  }),
  "var.augment": forTargets("x += value;", {
    go: "x += value",
    sql: "x := x + value;",
    asm: "addq %rcx, %rax",
  }),
  "var.read": forTargets("x", { asm: "pushq var_x(%rip)" }),
  "lit.number": forTargets("42", { asm: "pushq $42" }),
  "lit.string": {
    cpp: 'std::string("text")',
    csharp: '"text"',
    go: '"text"',
    rust: 'String::from("text")',
    java: '"text"',
    sql: "'text'",
    asm: "leaq .Lstr1+8(%rip), %rax",
  },
  "lit.boolean": forTargets("true", { sql: "TRUE", asm: "pushq $1" }),
  "lit.null": {
    cpp: "nullptr",
    csharp: "null",
    go: "nil",
    rust: "None",
    java: "null",
    sql: "NULL",
    asm: "pushq $0",
  },
  "lit.object": {
    cpp: 'std::map<std::string, std::string>{{"key", value}}',
    csharp: 'new Dictionary<string, string> { ["key"] = value }',
    go: 'map[string]string{"key": value}',
    rust: 'studio_map(&[("key", value)])',
    java: 'studioMap("key", value)',
    sql: "jsonb_build_object('key', value)",
    asm: noAsm,
  },
  "value.set": forTargets("obj.field = value;", {
    go: "obj.field = value",
    sql: noSql,
    asm: noAsm,
  }),
  "list.set": forTargets("items[index] = value;", {
    go: "items[index] = value",
    java: "items.set(index, value);",
    sql: noSql,
    asm: noAsm,
  }),
  "math.neg": forTargets("-value", { asm: "negq %rax" }),
  "math.add": forTargets("a + b", { asm: "popq %rcx\npopq %rax\naddq %rcx, %rax" }),
  "math.sub": forTargets("a - b", { asm: "popq %rcx\npopq %rax\nsubq %rcx, %rax" }),
  "math.mul": forTargets("a * b", { asm: "popq %rcx\npopq %rax\nimulq %rcx, %rax" }),
  "math.div": forTargets("a / b", { asm: "popq %rcx\npopq %rax\ncqto\nidivq %rcx" }),
  "math.mod": forTargets("a % b", {
    asm: "popq %rcx\npopq %rax\ncqto\nidivq %rcx\nmovq %rdx, %rax",
  }),
  "logic.and": forTargets("(a && b)", { sql: "(a AND b)", asm: "andq %rcx, %rax" }),
  "logic.or": forTargets("(a || b)", { sql: "(a OR b)", asm: "orq %rcx, %rax" }),
  "logic.not": forTargets("(!value)", { sql: "(NOT value)", asm: "xorq $1, %rax" }),
  "logic.eq": forTargets("a == b", {
    sql: "(a = b)",
    asm: "cmpq %rcx, %rax\nsete %al",
  }),
  "logic.neq": forTargets("a != b", {
    sql: "(a <> b)",
    asm: "cmpq %rcx, %rax\nsetne %al",
  }),
  "logic.lt": forTargets("a < b", {
    sql: "(a < b)",
    asm: "cmpq %rcx, %rax\nsetl %al",
  }),
  "logic.lte": forTargets("a <= b", {
    sql: "(a <= b)",
    asm: "cmpq %rcx, %rax\nsetle %al",
  }),
  "logic.gt": forTargets("a > b", {
    sql: "(a > b)",
    asm: "cmpq %rcx, %rax\nsetg %al",
  }),
  "logic.gte": forTargets("a >= b", {
    sql: "(a >= b)",
    asm: "cmpq %rcx, %rax\nsetge %al",
  }),
  "io.print": {
    cpp: "std::cout << value << std::endl;",
    csharp: "Console.WriteLine(value);",
    go: "fmt.Println(value)",
    rust: 'println!("{}", value);',
    java: "System.out.println(value);",
    sql: "RAISE NOTICE '%', value;",
    asm: "call __print_int",
  },
  "call.fn": forTargets("name(arg0, arg1);", {
    go: "name(arg0, arg1)",
    sql: "name(arg0, arg1)",
    asm: "call name\npushq %rax",
  }),
  "call.len": {
    cpp: "value.size()",
    csharp: "value.Length  // .Count for a list",
    go: "len(value)",
    rust: "value.len() as i64",
    java: "value.length()  // .size() for a list",
    sql: "cardinality(value)",
    asm: "pushq -8(%rax)",
  },
  "list.literal": {
    cpp: "std::vector<int>{1, 2, 3}",
    csharp: "new List<int>{1, 2, 3}",
    go: "[]int{1, 2, 3}",
    rust: "vec![1, 2, 3]",
    java: "new ArrayList<>(Arrays.asList(1L, 2L, 3L))",
    sql: "ARRAY[1, 2, 3]::bigint[]",
    asm: noAsm,
  },
  "str.concat": forTargets("(a + b)", {
    rust: 'format!("{}{}", a, b)',
    sql: "(a || b)",
    asm: "# joining text needs an allocator",
  }),
};

/**
 * The line of code a node writes, shown at the end of its tooltip.
 *
 * A standard-library node already names its API per target, so its snippet comes
 * from the built-in table. A structural node's shape comes from the catalog
 * `code` for Python and from the per-target table above for everything else, so
 * the tooltip follows the selected target in every language. `language` in the
 * result is the target the text is actually written in, which is what the
 * tooltip labels.
 */
export function nodeCode(
  def: NodeDefinition,
  language: LanguageId,
  data?: Record<string, unknown>,
): { text: string; language: LanguageId } | null {
  if (def.id === "flow.import" && data?.library) {
    const line = libraryImport(language, String(data.library));
    if (line) return { text: line, language };
  }
  if (def.kind === "builtin") {
    const spec = getBuiltin(String(def.defaults?.builtin ?? ""));
    const api = spec?.api[language];
    if (api) return { text: api, language };
  }
  // Lua and Perl keep their own shapes: `end` blocks and sigils have no C-like
  // equivalent, so they are looked up before the shared table.
  const script = SCRIPT_SNIPPETS[def.id]?.[language];
  if (script) return { text: script, language };
  const entry = SNIPPETS[def.id];
  if (entry?.[language]) return { text: entry[language] as string, language };
  if (def.code) {
    // Python, or a node whose shape is the same in every target (`a + b`).
    return { text: def.code, language };
  }
  return null;
}

/** The per-target table, so a check can prove every node covers every target. */
export const NODE_SNIPPETS = SNIPPETS;
