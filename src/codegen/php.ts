import { BaseGenerator, type FunctionParam, type ObjectEntry } from "./base";
import type { LanguageId, PortType } from "../model/types";

/** Words PHP reserves; a user-typed name that collides gets an underscore. */
const PHP_KEYWORDS = new Set([
  "abstract", "and", "array", "as", "break", "callable", "case", "catch", "class",
  "clone", "const", "continue", "declare", "default", "die", "do", "echo", "else",
  "elseif", "empty", "enddeclare", "endfor", "endforeach", "endif", "endswitch",
  "endwhile", "enum", "eval", "exit", "extends", "final", "finally", "fn", "for",
  "foreach", "function", "global", "goto", "if", "implements", "include",
  "include_once", "instanceof", "insteadof", "interface", "isset", "list", "match",
  "namespace", "new", "or", "print", "private", "protected", "public", "readonly",
  "require", "require_once", "return", "static", "switch", "throw", "trait", "try",
  "unset", "use", "var", "while", "xor", "yield",
]);

/**
 * Text as a PHP double-quoted string.
 *
 * PHP expands `$name` and `{$expr}` inside double quotes, so both the dollar
 * sign and the braces that would start an interpolation are escaped. Single
 * quotes would need escaping too and cannot hold a newline, so double quotes
 * stay the predictable choice.
 */
function phpString(text: string): string {
  return `"${text
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/\$/g, "\\$")
    .replace(/\{/g, "\\{")}"`;
}

/**
 * PHP 8, emitted so one graph runs the same as it does in Python.
 *
 * Every variable carries its `$` sigil. Lists are PHP arrays, so `count` and
 * `array_merge` replace Python's `len` and `+`; text concatenation is `.`, not
 * `+`. Values print through `echo`, which keeps text unquoted the way Python's
 * `print` does, while lists and records go through `dc_show` so they read as
 * `[3, 1, 2]` rather than PHP's `Array`.
 */
export class PhpGenerator extends BaseGenerator {
  id: LanguageId = "php";
  label = "PHP";
  protected indentUnit = "    ";

  /** Whether a printed value needs the Python-style formatter. */
  private printsValue = false;
  /** Whether the file needs `dc_mod`, which keeps Python's sign rule. */
  private usesMod = false;

  protected resetTargetState(): void {
    this.printsValue = false;
    this.usesMod = false;
  }

  protected reservedNames(): ReadonlySet<string> {
    return PHP_KEYWORDS;
  }

  protected litNumber(raw: string): string {
    const text = raw.trim();
    if (!text) return "0";
    if (Number.isNaN(Number(text))) {
      this.warn(`"${raw}" is not a PHP number; 0 was used instead.`);
      return "0";
    }
    return text;
  }
  protected litString(raw: string): string {
    return phpString(raw);
  }
  protected litBool(raw: string): string {
    return raw.trim().toLowerCase() === "true" ? "true" : "false";
  }
  protected litList(raw: string): string {
    const items = raw
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
    return `[${items.join(", ")}]`;
  }
  protected litNull(): string {
    return "null";
  }

  /** PHP compares numbers and text with the same operators. */
  protected binOp(op: string, a: string, b: string): string {
    // `%` in PHP keeps the sign of the dividend, while Python keeps the sign of
    // the divisor, so a Modulo node goes through the helper.
    if (op === "%") {
      this.usesMod = true;
      return `dc_mod(${a}, ${b})`;
    }
    // `and`/`or` bind looser than `=`, which makes them a trap in assignments;
    // `&&`/`||` are the spelling the rest of the file uses.
    const mapped = op === "and" ? "&&" : op === "or" ? "||" : op;
    return `(${a} ${mapped} ${b})`;
  }
  protected unaryOp(op: string, a: string): string {
    return op === "not" ? `(!${a})` : `(-${a})`;
  }
  protected callExpr(fn: string, args: string[]): string {
    // Accept the PHP spelling (`Str\pad`) as well as the dotted one
    // (`Str.pad`), so a library call has one form on every target.
    const name = fn
      .split(/\\|\./)
      .map((piece) => this.identifier(piece))
      .join("\\");
    return `${name}(${args.join(", ")})`;
  }
  protected lengthExpr(arg: string, type: PortType): string {
    return type === "list" || type === "object" ? `count(${arg})` : `strlen((string) (${arg}))`;
  }
  protected concatExpr(a: string, b: string): string {
    return `(${a} . ${b})`;
  }

  protected varRef(name: string): string {
    return `$${this.identifier(name)}`;
  }

  protected objectLiteral(entries: ObjectEntry[]): string {
    const fields = entries.map((entry) => `${phpString(entry.key)} => ${entry.value}`);
    return `[${fields.join(", ")}]`;
  }

  protected stmtDeclare(name: string, value: string, _type: PortType): string {
    return `$${this.identifier(name)} = ${value};`;
  }
  protected stmtAssign(name: string, value: string): string {
    return `$${this.identifier(name)} = ${value};`;
  }
  protected stmtAugment(name: string, op: string, value: string): string {
    const id = this.identifier(name);
    const type = this.varTypes.get(name);
    if (type === "list" && op === "+") return `$${id} = array_merge($${id}, ${value});`;
    // `+=` on text joins in Python; PHP needs its own concatenation operator.
    if (type === "string" && op === "+") return `$${id} .= ${value};`;
    return `$${id} ${op}= ${value};`;
  }
  protected stmtSetItem(
    container: string,
    index: string,
    value: string,
    _type: PortType,
  ): string {
    return `${container}[${index}] = ${value};`;
  }
  protected stmtSetProp(object: string, name: string, value: string): string {
    return `${object}->{${this.identifier(name)}} = ${value};`;
  }
  protected stmtPrint(value: string, type: PortType): string {
    // `echo true` prints "1" and `echo false` prints nothing, so booleans go
    // through the formatter too: Python prints True and False.
    if (type === "list" || type === "object" || type === "boolean") {
      this.printsValue = true;
      return `echo dc_show(${value}) . PHP_EOL;`;
    }
    return `echo ${value} . PHP_EOL;`;
  }
  protected stmtComment(text: string): string {
    return text
      .split("\n")
      .map((line) => `// ${line}`)
      .join("\n");
  }
  protected stmtReturn(value: string): string {
    return value ? `return ${value};` : "return;";
  }
  protected stmtExpr(value: string): string {
    return `${value};`;
  }
  protected stmtRaise(value: string, cause: string): string {
    if (cause) {
      this.warn(
        "PHP has no `raise … from …`; the Cause value was dropped and the value alone is thrown.",
      );
    }
    const message = value || '"error"';
    // `Throwable` takes no message: only Exception and Error do.
    return `throw new RuntimeException(${message});`;
  }
  protected stmtBreak(): string {
    return "break;";
  }
  protected stmtContinue(): string {
    return "continue;";
  }

  protected ifHeader(cond: string): string {
    return `if (${cond}) {`;
  }
  protected elseHeader(): string {
    return "} else {";
  }
  protected whileHeader(cond: string): string {
    return `while (${cond}) {`;
  }
  protected funcHeader(
    name: string,
    _ret: PortType | "void",
    params: FunctionParam[],
  ): string {
    const args = params.map((param) => `$${this.identifier(param.name)}`).join(", ");
    return `function ${this.identifier(name)}(${args}) {`;
  }
  protected emptyBlockStatement(): string {
    return "// nothing";
  }
  protected closeBlock(): string {
    return "}";
  }
  protected fallThroughReturn(): boolean {
    // Falling off the end of a PHP function returns null.
    return false;
  }

  /** `foreach ($items as $item)`, or a counted loop for a range. */
  protected forEachSpec(
    header: string,
    target: string,
    iterable: string,
    _element?: PortType,
  ): string | null {
    const range = this.rangeLoop(header);
    if (range) {
      const negative = /^\s*-/.test(range.step);
      const comparison = negative ? ">" : "<";
      const step = range.step.trim() === "1" ? "" : ` ${range.step}`;
      return `for ($${this.identifier(range.name)} = ${range.from}; $${this.identifier(
        range.name,
      )} ${comparison} ${range.to}; $${this.identifier(range.name)} +=${step}) {`;
    }
    return `foreach (${iterable} as $${this.identifier(target)}) {`;
  }

  protected withHeader(_header: string): string | null {
    return null;
  }

  /** PHP's try/catch wants a class name; the graph's Python type maps to Throwable. */
  protected tryHeader(): string | null {
    return "try {";
  }
  protected catchHeader(_type: string, name: string): string {
    return `} catch (Throwable $${name || "error"}) {`;
  }
  protected requiresCatch(): boolean {
    return false;
  }
  protected catchAllHeader(): string {
    return "} catch (Throwable $error) {";
  }
  protected finallyHeader(): string {
    return "} finally {";
  }
  protected closeBlockFor(_kind: "if" | "while" | "func" | "try" | "with" | "foreach"): string {
    return "}";
  }

  /**
   * An Import node is written in the target's own words, so a `use` line is
   * copied as-is. A Python import has no PHP form and is commented out.
   */
  protected collectImport(text: string): void {
    const body = text.trim();
    if (!body) return;
    if (/^(use|require|include)\b/.test(body) || body.startsWith("//") || body.startsWith("#")) {
      if (!this.directives.includes(body)) this.directives.push(body);
      return;
    }
    this.warn(
      `PHP loads code with \`use\`, \`require\` or \`include\`, so the Import statement "${body}" was commented out.`,
    );
    const line = `// ${body}`;
    if (!this.directives.includes(line)) this.directives.push(line);
  }

  /** Helpers the generated program needs, in the order they are written. */
  private helperLines(): string[] {
    const used = this.usedBuiltins;
    const parts: string[] = [];
    const add = (text: string) => parts.push(text);

    if (this.printsValue) {
      add(`function dc_show(mixed $value): string {
    if (is_array($value)) {
        if (array_is_list($value)) {
            return "[" . implode(", ", array_map("dc_show", $value)) . "]";
        }
        $fields = [];
        foreach ($value as $key => $item) {
            $fields[] = "'" . $key . "': " . dc_show($item);
        }
        return "{" . implode(", ", $fields) . "}";
    }
    if ($value === null) {
        return "None";
    }
    if (is_bool($value)) {
        return $value ? "True" : "False";
    }
    if (is_string($value)) {
        return "'" . $value . "'";
    }
    return (string) $value;
}`);
    }
    if (this.usesMod) {
      add(`function dc_mod(int|float $a, int|float $b): int|float {
    return (($a % $b) + $b) % $b;
}`);
    }
    if (used.has("list.sum")) {
      add(`function dc_sum(array $items): int|float {
    $total = 0;
    foreach ($items as $item) {
        $total += $item;
    }
    return $total;
}`);
    }
    if (used.has("list.indexOf") || used.has("list.contains")) {
      add(`function dc_index(array $items, mixed $value): int {
    foreach ($items as $index => $item) {
        if ($item == $value) {
            return $index;
        }
    }
    return -1;
}`);
    }
    if (used.has("list.sort")) {
      add(`function dc_sort(array $items): array {
    usort($items, fn($a, $b) => $a <=> $b);
    return $items;
}`);
    }
    if (used.has("list.reverse")) {
      add(`function dc_reverse(array $items): array {
    return array_reverse($items);
}`);
    }
    if (used.has("list.slice")) {
      add(`function dc_slice(array $items, int $from, int $to): array {
    return array_slice($items, $from, max(0, $to - $from));
}`);
    }
    if (used.has("list.sliceFrom")) {
      add(`function dc_slice_from(array $items, int $from): array {
    return array_slice($items, $from);
}`);
    }
    if (used.has("list.sliceTo")) {
      add(`function dc_slice_to(array $items, int $to): array {
    return array_slice($items, 0, $to);
}`);
    }
    return parts;
  }

  protected wrap(mainLines: string[], funcLines: string[]): string {
    const helpers = this.helperLines();
    const lines = ["<?php", "", "declare(strict_types=1);"];
    if (this.directives.length) lines.push("", ...this.directives);
    if (helpers.length) lines.push("", ...helpers.flatMap((text) => [text, ""]));
    if (funcLines.length) lines.push(...funcLines, "");
    lines.push(...mainLines);
    while (lines.length && lines[lines.length - 1] === "") lines.pop();
    return lines.join("\n") + "\n";
  }
}
