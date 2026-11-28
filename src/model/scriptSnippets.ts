import type { LanguageId } from "./types";

/**
 * How each structural node is written in Lua and Perl.
 *
 * The other targets share one table in nodeCode.ts because most of their shapes
 * are C-like. These two are not: Lua ends every block with `end` and joins text
 * with `..`, Perl uses `$` sigils and semicolons. Keeping them together makes
 * the two dynamic targets easy to read side by side, and `nodeCode` falls back
 * to this table before the C-like one.
 */
export const SCRIPT_SNIPPETS: Record<string, Partial<Record<LanguageId, string>>> = {
  "flow.start": {
    lua: "-- program starts here",
    perl: "# program starts here",
  },
  "flow.if": {
    lua: "if condition then\n    ...\nelse\n    ...\nend",
    perl: "if (condition) {\n    ...\n} else {\n    ...\n}",
  },
  "flow.while": {
    lua: "while condition do\n    ...\nend",
    perl: "while (condition) {\n    ...\n}",
  },
  "flow.foreach": {
    lua: "for _, item in ipairs(items) do\n    ...\nend",
    perl: "for my $item (items) {\n    ...\n}",
  },
  "flow.func": {
    lua: "local function name(params)\n    ...\nend",
    perl: "sub name {\n    my (params) = @_;\n    ...\n}",
  },
  "flow.with": {
    lua: "-- no context manager: the body alone is emitted",
    perl: "# no context manager: the body alone is emitted",
  },
  "flow.return": {
    lua: "return value",
    perl: "return value;",
  },
  "flow.comment": {
    lua: "-- text",
    perl: "# text",
  },
  "flow.expr": {
    lua: "local _ = value",
    perl: "value;",
  },
  "flow.break": {
    lua: "break",
    perl: "last;",
  },
  "flow.continue": {
    lua: "goto continue   -- the loop ends with ::continue::",
    perl: "next;",
  },
  "flow.raise": {
    lua: "error(value)",
    perl: "die value;",
  },
  "flow.try": {
    lua: "local ok, err = pcall(function()\n    ...\nend)\nif not ok then\n    ...\nend",
    perl: "eval {\n    ...\n};\nif ($@) {\n    ...\n}",
  },
  "flow.import": {
    lua: 'local math = require("math")',
    perl: "use Module;",
  },
  "flow.raw": {
    lua: "-- copied exactly as written",
    perl: "# copied exactly as written",
  },
  "var.declare": {
    lua: "local x = value",
    perl: "my $x = value;",
  },
  "var.assign": {
    lua: "x = value",
    perl: "$x = value;",
  },
  "var.augment": {
    lua: "x = x + value",
    perl: "$x += value;",
  },
  "var.read": {
    lua: "x",
    perl: "$x",
  },
  "lit.number": { lua: "42", perl: "42" },
  "lit.string": { lua: '"text"', perl: '"text"' },
  "lit.boolean": { lua: "true", perl: "1" },
  "lit.null": { lua: "nil", perl: "undef" },
  "lit.object": {
    lua: '{["key"] = value}',
    perl: '{ "key" => value }',
  },
  "value.set": {
    lua: "obj.field = value",
    perl: "$obj->{field} = value;",
  },
  "list.set": {
    lua: "items[index + 1] = value   -- tables are 1-based",
    perl: "$items[$index] = value;",
  },
  "math.neg": { lua: "-value", perl: "-value" },
  "math.add": { lua: "a + b", perl: "a + b" },
  "math.sub": { lua: "a - b", perl: "a - b" },
  "math.mul": { lua: "a * b", perl: "a * b" },
  "math.div": { lua: "dc_div(a, b)   -- errors on zero like Python", perl: "a / b" },
  "math.mod": { lua: "a % b", perl: "a % b" },
  "logic.and": { lua: "(a and b)", perl: "(a && b)" },
  "logic.or": { lua: "(a or b)", perl: "(a || b)" },
  "logic.not": { lua: "(not value)", perl: "(!value)" },
  "logic.eq": { lua: "a == b", perl: "a == b   -- eq for text" },
  "logic.neq": { lua: "a ~= b", perl: "a != b   -- ne for text" },
  "logic.lt": { lua: "a < b", perl: "a < b" },
  "logic.lte": { lua: "a <= b", perl: "a <= b" },
  "logic.gt": { lua: "a > b", perl: "a > b" },
  "logic.gte": { lua: "a >= b", perl: "a >= b" },
  "io.print": {
    lua: "print(value)",
    perl: 'print value, "\\n";',
  },
  "call.fn": {
    lua: "name(arg0, arg1)",
    perl: "name(arg0, arg1);",
  },
  "call.len": {
    lua: "#value",
    perl: "length(value)   # scalar(@list) for a list",
  },
  "list.literal": {
    lua: "{1, 2, 3}",
    perl: "(1, 2, 3)",
  },
  "str.concat": {
    lua: "(a .. b)",
    perl: "(a . b)",
  },
};
