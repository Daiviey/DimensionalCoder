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
 * The web targets' shapes. They live in one overlay because JavaScript,
 * TypeScript and PHP share most syntax, and CSS differs sharply enough that a
 * per-node row would repeat the same comment everywhere.
 */
const web = (js: string, php = js, css = js): Snippets => ({
  javascript: js,
  typescript: js,
  php,
  css,
});

const cssNo = (what: string) => `/* CSS has no ${what} */`;

const WEB_SNIPPETS: Record<string, Snippets> = {
  "flow.start": web("// program starts here", "<?php", "/* program starts here */"),
  "flow.if": web(
    "if (condition) {\n    ...\n} else {\n    ...\n}",
    undefined,
    cssNo("conditions, so this block always applies"),
  ),
  "flow.while": web(
    "while (condition) {\n    ...\n}",
    "while ($condition) {\n    ...\n}",
    cssNo("loops, so this block appears once"),
  ),
  "flow.foreach": web(
    "for (const item of items) {\n    ...\n}",
    "foreach ($items as $item) {\n    ...\n}",
    cssNo("loops, so this block appears once"),
  ),
  "flow.func": web(
    "function name(params) {\n    ...\n}",
    "function name($params) {\n    ...\n}",
    cssNo("functions, so this body is written in place"),
  ),
  "flow.with": web(
    "// no context manager: the body alone is emitted",
    undefined,
    cssNo("context managers"),
  ),
  "flow.return": web("return value;", undefined, cssNo("functions to return from")),
  "flow.comment": web("// text", undefined, "/* text */"),
  "flow.expr": web("value;", undefined, "/* value; */"),
  "flow.break": web("break;", undefined, cssNo("loops to break out of")),
  "flow.continue": web("continue;", undefined, cssNo("loops to continue")),
  "flow.raise": web(
    "throw new Error(value);",
    "throw new RuntimeException(value);",
    cssNo("exceptions"),
  ),
  "flow.try": web(
    "try {\n    ...\n} catch (error) {\n    ...\n} finally {\n    ...\n}",
    "try {\n    ...\n} catch (Throwable $e) {\n    ...\n} finally {\n    ...\n}",
    cssNo("exceptions"),
  ),
  "flow.import": web(
    'import module from "package";',
    "use Module;",
    '@import url("theme.css");',
  ),
  "flow.raw": web(
    "// copied exactly as written",
    undefined,
    "/* copied exactly as written */",
  ),
  "var.declare": web("let x = value;", "$x = value;", "--x: value;"),
  "var.assign": web("x = value;", "$x = value;", "--x: value;"),
  "var.augment": web("x += value;", "$x += value;", "--x: calc(var(--x) + value);"),
  "var.read": web("x", "$x", "var(--x)"),
  "lit.number": web("42"),
  "lit.string": web('"text"'),
  "lit.boolean": web("true", undefined, cssNo("boolean values")),
  "lit.null": web("null", undefined, cssNo("null; use `none`")),
  "lit.object": web('{ "key": value }', '["key" => value]', cssNo("record literals")),
  "value.set": web("obj.field = value;", "$obj->{field} = value;", cssNo("fields to assign")),
  "list.set": web("items[index] = value;", undefined, cssNo("indexed assignment")),
  "math.neg": web("-value", undefined, "calc(-1 * value)"),
  "math.add": web("a + b", undefined, "calc(a + b)"),
  "math.sub": web("a - b", undefined, "calc(a - b)"),
  "math.mul": web("a * b", undefined, "calc(a * b)"),
  "math.div": web("a / b", undefined, "calc(a / b)"),
  "math.mod": web("a % b", undefined, cssNo("a modulo operator")),
  "logic.and": web("(a && b)", undefined, cssNo("conditions")),
  "logic.or": web("(a || b)", undefined, cssNo("conditions")),
  "logic.not": web("(!value)", undefined, cssNo("conditions")),
  "logic.eq": web("a === b", undefined, cssNo("conditions")),
  "logic.neq": web("a !== b", undefined, cssNo("conditions")),
  "logic.lt": web("a < b", undefined, cssNo("conditions")),
  "logic.lte": web("a <= b", undefined, cssNo("conditions")),
  "logic.gt": web("a > b", undefined, cssNo("conditions")),
  "logic.gte": web("a >= b", undefined, cssNo("conditions")),
  "io.print": web("console.log(value);", "echo $value . PHP_EOL;", cssNo("output stream")),
  "call.fn": web("name(arg0, arg1);", "name($arg0, $arg1);", cssNo("function calls")),
  "call.len": web("value.length", "count($value)", cssNo("a length operator")),
  "list.literal": web("[1, 2, 3]", undefined, cssNo("list literals")),
  "str.concat": web("(a + b)", "(a . b)", cssNo("text concatenation")),
};

/** One shape per scripting target; the default repeats the Ruby text. */
const scripting = (ruby: string, dart = ruby, powershell = ruby, bash = ruby): Snippets => ({
  ruby,
  dart,
  powershell,
  bash,
});

/**
 * Julia's structural shapes: `end` blocks, no semicolons, 1-based indexing and
 * `Dict` records. Kept apart from the scripting table because only Julia closes
 * blocks that way while still writing `if cond` without parentheses.
 */
const JULIA_SNIPPETS: Record<string, Snippets> = {
  "flow.start": { julia: "# program starts here" },
  "flow.if": { julia: "if condition\n    ...\nend" },
  "flow.while": { julia: "while condition\n    ...\nend" },
  "flow.foreach": { julia: "for item in items\n    ...\nend" },
  "flow.func": { julia: "function name(params)\n    ...\nend" },
  "flow.with": { julia: "# no context manager: the body alone is emitted" },
  "flow.return": { julia: "return value" },
  "flow.comment": { julia: "# text" },
  "flow.expr": { julia: "value" },
  "flow.break": { julia: "break" },
  "flow.continue": { julia: "continue" },
  "flow.raise": { julia: 'error(string(value))' },
  "flow.try": { julia: "try\n    ...\ncatch error\n    ...\nfinally\n    ...\nend" },
  "flow.import": { julia: "using LinearAlgebra" },
  "flow.raw": { julia: "# copied exactly as written" },
  "var.declare": { julia: "x = value" },
  "var.assign": { julia: "x = value" },
  "var.augment": { julia: "x += value" },
  "var.read": { julia: "x" },
  "lit.number": { julia: "42" },
  "lit.string": { julia: '"text"' },
  "lit.boolean": { julia: "true" },
  "lit.null": { julia: "nothing" },
  "lit.object": { julia: 'Dict{String, Any}("key" => value)' },
  "value.set": { julia: 'obj["field"] = value' },
  "list.set": { julia: "items[index + 1] = value" },
  "math.neg": { julia: "-value" },
  "math.add": { julia: "a + b" },
  "math.sub": { julia: "a - b" },
  "math.mul": { julia: "a * b" },
  "math.div": { julia: "a / b" },
  "math.mod": { julia: "mod(a, b)" },
  "logic.and": { julia: "(a && b)" },
  "logic.or": { julia: "(a || b)" },
  "logic.not": { julia: "(!value)" },
  "logic.eq": { julia: "a == b" },
  "logic.neq": { julia: "a != b" },
  "logic.lt": { julia: "a < b" },
  "logic.lte": { julia: "a <= b" },
  "logic.gt": { julia: "a > b" },
  "logic.gte": { julia: "a >= b" },
  "io.print": { julia: "println(value)" },
  "call.fn": { julia: "name(arg0)" },
  "call.len": { julia: "length(value)" },
  "list.literal": { julia: "[1, 2, 3]" },
  "str.concat": { julia: "string(a, b)" },
};

const SCRIPTING_SNIPPETS: Record<string, Snippets> = {
  "flow.start": scripting("# program starts here", "// program starts here"),
  "flow.if": scripting("if condition\n    ...\nelse\n    ...\nend"),
  "flow.while": scripting("while condition\n    ...\nend", "while (condition) {\n    ...\n}", "while (condition) {\n    ...\n}"),
  "flow.foreach": scripting(
    "items.each do |item|\n    ...\nend",
    "for (final item in items) {\n    ...\n}",
    "foreach ($item in $items) {\n    ...\n}",
    "# Bash has no list values",
  ),
  "flow.func": scripting("def name(params)\n    ...\nend", "dynamic name(params) {\n    ...\n}", "function name {\n    param($params)\n    ...\n}", "name() {\n    ...\n}"),
  "flow.with": scripting("# no context manager: the body alone is emitted"),
  "flow.return": scripting("return value", "return value;", "return value", "echo value\nreturn 0"),
  "flow.comment": scripting("# text", "// text"),
  "flow.expr": scripting("value", "value;", "value", "value"),
  "flow.break": scripting("break", "break;"),
  "flow.continue": scripting("next", "continue;"),
  "flow.raise": scripting("raise value", "throw Exception(value);", "throw value", "echo value >&2\nexit 1"),
  "flow.try": scripting(
    "begin\n    ...\nrescue => error\n    ...\nensure\n    ...\nend",
    "try {\n    ...\n} catch (error) {\n    ...\n} finally {\n    ...\n}",
    "try {\n    ...\n} catch {\n    ...\n} finally {\n    ...\n}",
    "# Bash has no exceptions",
  ),
  "flow.import": scripting('require "json"', "import 'dart:convert';", "Import-Module Pester", "source ./helpers.sh"),
  "flow.raw": scripting("# copied exactly as written", "// copied exactly as written"),
  "var.declare": scripting("x = value", "dynamic x = value;", "$x = value", "x=value"),
  "var.assign": scripting("x = value", "x = value;", "$x = value", "x=value"),
  "var.augment": scripting("x += value", "x += value;", "$x += value", "x=$(( x + value ))"),
  "var.read": scripting("x", "x", "$x", "${x}"),
  "lit.number": scripting("42"),
  "lit.string": scripting('"text"'),
  "lit.boolean": scripting("true", "true;", "$true", "1"),
  "lit.null": scripting("nil", "null;", "$null", "\"\""),
  "lit.object": scripting(
    '{ "key" => value }',
    '{ "key": value }',
    '@{ "key" = value }',
    "# Bash has no records",
  ),
  "value.set": scripting("obj[\"field\"] = value", "obj[\"field\"] = value;", "$obj[\"field\"] = value", "# Bash has no records"),
  "list.set": scripting("items[index] = value", "items[index] = value;", "$items[index] = value", "# Bash has no lists"),
  "math.neg": scripting("-value", "-value;", "-value", "$(( -value ))"),
  "math.add": scripting("a + b", "a + b;", "(a + b)", "$(( a + b ))"),
  "math.sub": scripting("a - b", "a - b;", "(a - b)", "$(( a - b ))"),
  "math.mul": scripting("a * b", "a * b;", "(a * b)", "$(( a * b ))"),
  "math.div": scripting("a / b", "a / b;", "(a / b)", "$(( a / b ))"),
  "math.mod": scripting("a % b", "studioMod(a, b);", "(a % b)", "$(( ((a % b) + b) % b ))"),
  "logic.and": scripting("(a && b)", "(a && b);", "(a -and b)", "$(( a && b ))"),
  "logic.or": scripting("(a || b)", "(a || b);", "(a -or b)", "$(( a || b ))"),
  "logic.not": scripting("(!value)", "(!value);", "(-not value)", "$(( !value ))"),
  "logic.eq": scripting("a == b", "a == b;", "(a -eq b)", "$(( a == b ))"),
  "logic.neq": scripting("a != b", "a != b;", "(a -ne b)", "$(( a != b ))"),
  "logic.lt": scripting("a < b", "a < b;", "(a -lt b)", "$(( a < b ))"),
  "logic.lte": scripting("a <= b", "a <= b;", "(a -le b)", "$(( a <= b ))"),
  "logic.gt": scripting("a > b", "a > b;", "(a -gt b)", "$(( a > b ))"),
  "logic.gte": scripting("a >= b", "a >= b;", "(a -ge b)", "$(( a >= b ))"),
  "io.print": scripting("puts value", "print(value);", "Write-Output value", "echo value"),
  "call.fn": scripting("name(arg0)", "name(arg0);", "name $arg0", "$(name arg0)"),
  "call.len": scripting("value.length", "value.length;", "$value.Count", "$(printf '%s' $value | wc -c)"),
  "list.literal": scripting("[1, 2, 3]", "[1, 2, 3];", "@(1, 2, 3)", "# Bash has no lists"),
  "str.concat": scripting("a + b", "a + b;", "(a + b)", "ab"),
};

for (const [id, snippets] of [...Object.entries(WEB_SNIPPETS), ...Object.entries(SCRIPTING_SNIPPETS)]) {
  SNIPPETS[id] = { ...SNIPPETS[id], ...snippets };
}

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
  const julia = JULIA_SNIPPETS[def.id]?.[language];
  if (julia) return { text: julia, language };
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
