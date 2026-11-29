import { BaseGenerator, type FunctionParam } from "./base";
import type { LanguageId, PortType } from "../model/types";

/** The string routines the library emitters call, written only when used. */
const BASH_HELPERS: [string, string][] = [
  [
    "studio_trim",
    [
      "studio_trim() {",
      "  local s=$1",
      '  s="${s#"${s%%[![:space:]]*}"}"',
      '  s="${s%"${s##*[![:space:]]}"}"',
      "  printf '%s' \"$s\"",
      "}",
    ].join("\n"),
  ],
  ["studio_upper", "studio_upper() { printf '%s' \"${1^^}\"; }"],
  ["studio_lower", "studio_lower() { printf '%s' \"${1,,}\"; }"],
  ["studio_replace", "studio_replace() { printf '%s' \"${1//\"$2\"/\"$3\"}\"; }"],
  ["studio_contains", 'studio_contains() { [[ "$1" == *"$2"* ]]; }'],
  ["studio_starts", 'studio_starts() { [[ "$1" == "$2"* ]]; }'],
  ["studio_ends", 'studio_ends() { [[ "$1" == *"$2" ]]; }'],
  [
    "studio_index",
    [
      "studio_index() {",
      '  if [[ "$1" == *"$2"* ]]; then',
      '    local head="${1%%"$2"*}"',
      "    printf '%s' \"${#head}\"",
      "  else",
      "    printf '%s' -1",
      "  fi",
      "}",
    ].join("\n"),
  ],
  ["studio_char", "studio_char() { printf '%s' \"${1:$2:1}\"; }"],
  ["studio_sub", "studio_sub() { printf '%s' \"${1:$2:$3}\"; }"],
  [
    "studio_sum",
    [
      "studio_sum() {",
      "  local total=0",
      "  for value in $1; do",
      "    total=$((total + value))",
      "  done",
      "  printf '%s' \"$total\"",
      "}",
    ].join("\n"),
  ],
  ["studio_sort", "studio_sort() { printf '%s\\n' $1 | sort -n | tr '\\n' ' ' | sed 's/ *$//'; }"],
  [
    "studio_reverse",
    [
      "studio_reverse() {",
      "  local flipped=()",
      '  for value in $1; do flipped=("$value" "${flipped[@]}"); done',
      '  printf \'%s\' "${flipped[*]}"',
      "}",
    ].join("\n"),
  ],
];

/**
 * Bash 5.
 *
 * A shell is arithmetic, text, branches and loops over whole numbers. Variables
 * are untyped strings that arithmetic reads as integers, `if` runs a command and
 * tests its status, and a function returns through stdout rather than a typed
 * value.
 *
 * The target is honest about the gap: lists, records and exceptions are not
 * offered for Bash, a function call captures the called function's output with
 * `$(…)`, and division is integer division. `studio_*` helpers are not needed.
 */

const BASH_KEYWORDS = new Set([
  "if", "then", "else", "elif", "fi", "for", "while", "until", "do", "done",
  "case", "esac", "function", "in", "select", "time", "coproc", "local",
  "return", "break", "continue", "declare", "readonly", "export", "unset",
]);

/** Text as a Bash double-quoted string: `$`, backticks, `"` and `\` all expand. */
const bashString = (text: string) =>
  `"${text
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/\$/g, "\\$")
    .replace(/`/g, "\\`")}"`;

export class BashGenerator extends BaseGenerator {
  id: LanguageId = "bash";
  label = "Bash";
  protected indentUnit = "    ";

  protected reservedNames(): ReadonlySet<string> {
    return BASH_KEYWORDS;
  }

  protected litNumber(raw: string): string {
    const text = raw.trim();
    if (!text) return "0";
    const value = Number(text);
    if (Number.isNaN(value)) {
      this.warn(`"${raw}" is not a Bash number; 0 was used instead.`);
      return "0";
    }
    if (!Number.isInteger(value)) {
      this.warn(
        `Bash arithmetic is integer-only; "${raw}" was truncated to ${Math.trunc(value)}.`,
      );
      return String(Math.trunc(value));
    }
    return text;
  }
  protected litString(raw: string): string {
    return bashString(raw);
  }
  protected litBool(raw: string): string {
    return raw.trim().toLowerCase() === "true" ? "1" : "0";
  }
  /**
   * A list is a whitespace-separated string, the shell's own list type: unquoted
   * expansion splits it back into words for a loop, and `${#…}`-style counting
   * is done by `studio_*` helpers. An item that itself contains a space cannot
   * be represented this way, which is the documented limit of the model.
   */
  protected litList(raw: string): string {
    const items = raw
      .split(",")
      .map((item) => item.trim())
      .filter((item) => item.length > 0);
    if (!items.length) return '""';
    return bashString(items.join(" "));
  }
  protected litNull(): string {
    this.warn("Bash has no null; an empty string was used.");
    return '""';
  }

  protected binOp(op: string, a: string, b: string): string {
    const words: Record<string, string> = {
      "==": "==",
      "!=": "!=",
      "<": "<",
      "<=": "<=",
      ">": ">",
      ">=": ">=",
      and: "&&",
      or: "||",
      "%": "%",
    };
    const spelled = words[op] ?? op;
    // Python's modulo keeps the sign of the divisor; Bash's keeps the dividend.
    if (op === "%") return `$(( (((${a}) % (${b})) + (${b})) % (${b}) ))`;
    return `$(( (${a}) ${spelled} (${b}) ))`;
  }
  protected unaryOp(op: string, a: string): string {
    return op === "not" ? `$(( !(${a}) ))` : `$(( -(${a}) ))`;
  }
  protected callExpr(fn: string, args: string[]): string {
    // A Bash function returns through stdout, so a call is a command
    // substitution and the function writes its result with `echo`.
    return `$(${this.identifier(fn)} ${args.join(" ")})`.trim();
  }
  protected lengthExpr(arg: string, type: PortType): string {
    // `printf` measures the expanded value, which works for `"$name"` too; a
    // list measures its words rather than its characters.
    if (type === "list") return `$(printf '%s' "${arg}" | wc -w | tr -d ' ')`;
    return `$(printf '%s' ${arg} | wc -c | tr -d ' ')`;
  }
  protected concatExpr(a: string, b: string): string {
    return `${a}${b}`;
  }
  protected varRef(name: string): string {
    return `\${${this.identifier(name)}}`;
  }

  protected stmtDeclare(name: string, value: string, _type: PortType): string {
    return `${this.identifier(name)}=${value}`;
  }
  protected stmtAssign(name: string, value: string): string {
    return `${this.identifier(name)}=${value}`;
  }
  protected stmtAugment(name: string, op: string, value: string): string {
    const id = this.identifier(name);
    if (this.varTypes.get(name) === "string" && op === "+") return `${id}+=${value}`;
    return `${id}=$(( ${id} ${op} ${value} ))`;
  }
  protected stmtPrint(value: string, _type: PortType): string {
    return `echo ${value}`;
  }
  protected stmtComment(text: string): string {
    return text
      .split("\n")
      .map((line) => `# ${line}`)
      .join("\n");
  }
  protected stmtReturn(value: string): string {
    // The function's result is its output; the exit status stays 0.
    return value ? `echo ${value}\nreturn 0` : "return 0";
  }
  protected stmtExpr(value: string): string {
    return value;
  }
  protected stmtRaise(value: string, _cause: string): string {
    this.warn("Bash has no exceptions; the Raise node writes the message and exits.");
    return `echo ${value} >&2\nexit 1`;
  }
  protected stmtBreak(): string {
    return "break";
  }
  protected stmtContinue(): string {
    return "continue";
  }

  protected ifHeader(cond: string): string {
    return `if [ ${cond} -ne 0 ]; then`;
  }
  protected elseHeader(): string {
    return "else";
  }
  protected whileHeader(cond: string): string {
    return `while [ ${cond} -ne 0 ]; do`;
  }
  protected funcHeader(name: string, _ret: PortType | "void", params: FunctionParam[]): string {
    const id = this.identifier(name);
    if (!params.length) return `${id}() {`;
    const locals = params
      .map((param, index) => `    local ${this.identifier(param.name)}="$${index + 1}"`)
      .join("\n");
    return `${id}() {\n${locals}`;
  }
  protected emptyBlockStatement(): string {
    return ":";
  }
  protected closeBlock(): string {
    return "}";
  }
  protected closeBlockFor(kind: "if" | "while" | "func" | "try" | "with" | "foreach"): string {
    if (kind === "if") return "fi";
    if (kind === "while" || kind === "foreach") return "done";
    return "}";
  }
  protected fallThroughReturn(): boolean {
    return false;
  }

  protected forEachSpec(
    header: string,
    target: string,
    iterable: string,
    _element?: PortType,
  ): string | null {
    if (!target || !iterable) return null;
    // An imported header is another language's loop text; the Over list is the
    // only shape this target can promise to run.
    if (header.trim()) {
      this.warn("Bash For Each cannot run an imported loop header; the Over list was used instead.");
    }
    return `for ${this.identifier(target)} in ${iterable}; do`;
  }

  protected withHeader(_header: string): string | null {
    return null;
  }
  protected tryHeader(): string | null {
    return null;
  }

  /** Bash sources files instead of importing modules. */
  protected collectImport(text: string): void {
    const body = text.trim();
    if (!body) return;
    if (/^(source|\.)\s/.test(body) || body.startsWith("#")) {
      if (!this.directives.includes(body)) this.directives.push(body);
      return;
    }
    this.warn(
      `Bash loads code with \`source\`, so the Import statement "${body}" was commented out.`,
    );
    const line = `# ${body}`;
    if (!this.directives.includes(line)) this.directives.push(line);
  }

  protected wrap(mainLines: string[], funcLines: string[]): string {
    const body = [...mainLines, ...funcLines].join("\n");
    const lines = ["#!/usr/bin/env bash", "", "set -u"];
    if (this.directives.length) lines.push("", ...this.directives);
    const helpers = BASH_HELPERS.filter(([name]) => body.includes(`${name} `) || body.includes(`${name}"`))
      .map(([, text]) => text);
    if (helpers.length) lines.push("", ...helpers);
    if (funcLines.length) lines.push("", ...funcLines);
    lines.push("", ...mainLines);
    while (lines.length && lines[lines.length - 1] === "") lines.pop();
    return lines.join("\n") + "\n";
  }
}
