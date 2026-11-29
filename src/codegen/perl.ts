import { BaseGenerator, type FunctionParam, type ObjectEntry } from "./base";
import type { LanguageId, PortType } from "../model/types";

/** Words Perl reserves; a user-typed name that collides gets an underscore. */
const PERL_KEYWORDS = new Set([
  "and", "cmp", "continue", "do", "else", "elsif", "eq", "for", "foreach", "ge",
  "gt", "if", "last", "le", "local", "lt", "my", "ne", "next", "not", "or", "our",
  "package", "q", "qq", "qr", "qw", "redo", "require", "return", "sub", "unless",
  "until", "use", "while",
]);

/** Text as a Perl double-quoted string; sigils would interpolate, so they escape. */
function perlString(text: string): string {
  return `"${text
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/\$/g, "\\$")
    .replace(/@/g, "\\@")}"`;
}

/**
 * Perl 5, emitted so one graph runs the same as it does in Python.
 *
 * Perl's numbers and text share a scalar, so the sigil follows what the graph
 * knows: a list is an array (`@name`), everything else a scalar (`$name`).
 * Comparisons use `eq` and friends when either side is text, because `==` would
 * compare two words as zeroes. Lists are lists — `print` formats them with the
 * same helper the other targets use, so a list prints as `[3, 1, 2]`.
 */
export class PerlGenerator extends BaseGenerator {
  id: LanguageId = "perl";
  label = "Perl";
  protected indentUnit = "    ";

  /** Whether a printed value needs the Python-style formatter. */
  private printsValue = false;

  protected resetTargetState(): void {
    this.printsValue = false;
  }

  protected reservedNames(): ReadonlySet<string> {
    return PERL_KEYWORDS;
  }

  protected litNumber(raw: string): string {
    const text = raw.trim();
    if (!text) return "0";
    if (Number.isNaN(Number(text))) {
      this.warn(`"${raw}" is not a Perl number; 0 was used instead.`);
      return "0";
    }
    return text;
  }
  protected litString(raw: string): string {
    return perlString(raw);
  }
  protected litBool(raw: string): string {
    return raw.trim().toLowerCase() === "true" ? "1" : "0";
  }
  protected litList(raw: string): string {
    const items = raw
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
    return `(${items.join(", ")})`;
  }
  protected litNull(): string {
    return "undef";
  }

  /** Perl compares text with `eq`, `ne`, `lt`… and numbers with `==`, `<`… */
  protected binOpTyped(
    op: string,
    a: string,
    b: string,
    types?: [PortType, PortType],
  ): string {
    const textual = types?.[0] === "string" || types?.[1] === "string";
    const words: Record<string, string> = {
      "==": "eq",
      "!=": "ne",
      "<": "lt",
      ">": "gt",
      "<=": "le",
      ">=": "ge",
    };
    if (textual && words[op]) return `(${a} ${words[op]} ${b})`;
    return this.binOp(op, a, b);
  }
  protected binOp(op: string, a: string, b: string): string {
    return `(${a} ${op} ${b})`;
  }
  protected unaryOp(op: string, a: string): string {
    return op === "not" ? `(!${a})` : `(-${a})`;
  }
  protected callExpr(fn: string, args: string[]): string {
    // Accept the Perl spelling (`List::Util::sum`) as well as the dotted one
    // (`List.Util.sum`), so a library call has one form on every target.
    const name = fn
      .split(/:{2}|\./)
      .map((piece) => this.identifier(piece))
      .join("::");
    return `${name}(${args.join(", ")})`;
  }
  protected lengthExpr(arg: string, type: PortType): string {
    return type === "list" ? `scalar(@{ [${arg}] })` : `length(${arg})`;
  }
  protected concatExpr(a: string, b: string): string {
    return `(${a} . ${b})`;
  }

  /** A list lives in an array, so its name carries the `@` sigil. */
  protected varRef(name: string): string {
    const id = this.identifier(name);
    return this.varTypes.get(name) === "list" ? `@${id}` : `$${id}`;
  }

  protected objectLiteral(entries: ObjectEntry[]): string {
    const fields = entries.map(
      (entry) => `${perlString(entry.key)} => ${entry.value}`,
    );
    return `{ ${fields.join(", ")} }`;
  }

  protected stmtDeclare(name: string, value: string, type: PortType): string {
    const id = this.identifier(name);
    return type === "list" ? `my @${id} = ${value};` : `my $${id} = ${value};`;
  }
  protected stmtAssign(name: string, value: string): string {
    const id = this.identifier(name);
    return this.varTypes.get(name) === "list" ? `@${id} = ${value};` : `$${id} = ${value};`;
  }
  protected stmtAugment(name: string, op: string, value: string): string {
    const id = this.identifier(name);
    const type = this.varTypes.get(name);
    if (type === "list" && op === "+") return `@${id} = (@${id}, ${value});`;
    // `+=` on text joins in Python; Perl needs its own concatenation operator.
    if (type === "string" && op === "+") return `$${id} .= ${value};`;
    return `$${id} ${op}= ${value};`;
  }
  protected stmtSetItem(
    container: string,
    index: string,
    value: string,
    type: PortType,
  ): string {
    return type === "list"
      ? `(${container})[${index}] = ${value};`
      : `${container}->{${index}} = ${value};`;
  }
  protected stmtSetProp(object: string, name: string, value: string): string {
    return `${object}->{${this.identifier(name)}} = ${value};`;
  }
  protected stmtPrint(value: string, type: PortType): string {
    // All arguments sit in one parenthesis: `print (a), "\n"` is Perl's
    // list-operator trap, where only `(a)` reaches print.
    if (type === "list") {
      this.printsValue = true;
      return `print(dc_show([${value}]), "\\n");`;
    }
    if (type === "object") {
      this.printsValue = true;
      return `print(dc_show(${value}), "\\n");`;
    }
    return `print(${value}, "\\n");`;
  }
  /**
   * A raw line that declares an array still says what the name will hold, so a
   * later `$items` becomes `@items` the way the source wrote it. Without this,
   * the one declaration the importer could not model would make every use of
   * that name read as a scalar.
   */
  protected stmtRaw(text: string): string {
    for (const match of text.matchAll(/my\s+([@$%])([A-Za-z_]\w*)\s*=/g)) {
      if (match[1] === "@" && !this.varTypes.has(match[2])) {
        this.varTypes.set(match[2], "list");
      }
    }
    return text;
  }

  protected stmtComment(text: string): string {
    return text
      .split("\n")
      .map((line) => `# ${line}`)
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
        "Perl has no `raise … from …`; the Cause value was dropped and the value alone is raised.",
      );
    }
    return value ? `die ${value};` : "die;";
  }
  protected stmtBreak(): string {
    return "last;";
  }
  protected stmtContinue(): string {
    return "next;";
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
    const header = `sub ${this.identifier(name)} {`;
    // Perl hands parameters over in @_, so they are copied into named scalars.
    return args ? `${header}\n    my (${args}) = @_;` : header;
  }
  protected emptyBlockStatement(): string {
    return "# nothing";
  }
  protected closeBlock(): string {
    return "}";
  }
  protected fallThroughReturn(): boolean {
    // Falling off the end of a Perl sub returns undef.
    return false;
  }

  /** `for my $item (@items)`, or a range for a counted loop. */
  protected forEachSpec(
    header: string,
    target: string,
    iterable: string,
    _element?: PortType,
  ): string | null {
    const range = this.rangeLoop(header);
    if (range) {
      const negative = /^\s*-/.test(range.step);
      const bound = negative ? `(${range.to}) + 1` : `(${range.to}) - 1`;
      const step = range.step.trim() === "1" ? "" : ` * ${range.step}`;
      // Perl's `..` takes whole numbers only, so a step becomes an explicit list.
      return step
        ? `for my $${this.identifier(range.name)} (map { ${
            range.from
          } + $_ * (${range.step}) } 0 .. int(((${bound}) - (${range.from})) / (${range.step}))) {`
        : `for my $${this.identifier(range.name)} (${range.from} .. ${bound}) {`;
    }
    if (!target || !iterable) return null;
    return `for my $${this.identifier(target)} (${iterable}) {`;
  }

  protected withHeader(_header: string): string | null {
    return null;
  }

  /**
   * Perl's `eval` block is its protected call: `$@` holds what died. The error
   * name the graph declares becomes a scalar holding that text.
   */
  protected tryHeader(): string | null {
    return "eval {";
  }
  protected catchHeader(_type: string, name: string): string {
    const bound = name ? this.identifier(name) : "error";
    return `};\nif ($@) {\n    my $${bound} = $@;`;
  }
  protected catchFooter(): string {
    return "}";
  }
  protected requiresCatch(): boolean {
    return true;
  }
  protected catchAllHeader(): string {
    // Nothing handles it: the error is discarded exactly as the graph says.
    return "};";
  }
  protected finallyHeader(): string {
    return "";
  }
  protected closeBlockFor(kind: "if" | "while" | "func" | "try" | "with" | "foreach"): string {
    // The handler closes itself, so a Try has no trailing brace of its own.
    return kind === "try" ? "" : this.closeBlock();
  }

  /**
   * An Import node is Python text (`import math`), while Perl loads a module
   * with `use`. A line that is already Perl is copied as written.
   */
  protected collectImport(text: string): void {
    const body = text.trim();
    if (!body) return;
    if (/^(use|require|no)\s+[\w:]+/.test(body) || body.startsWith("#")) {
      if (!this.directives.includes(body)) this.directives.push(body);
      return;
    }
    this.warn(
      `Perl loads a module with \`use Module;\`, so the Import statement "${body}" was commented out.`,
    );
    const line = `# ${body}`;
    if (!this.directives.includes(line)) this.directives.push(line);
  }

  /** Helpers the generated program needs, in the order they are written. */
  private helperLines(body = ""): string[] {
    const used = this.usedBuiltins;
    const parts: string[] = [];
    const add = (text: string) => parts.push(text);
    // A helper is written when a node asked for it, and when the finished body
    // calls it — so an imported `dc_sum($x)` still gets its definition.
    const wants = (name: string, builtin?: string) =>
      body.includes(`${name}(`) || (builtin ? used.has(builtin) : false);

    if (this.printsValue || wants("dc_show")) {
      add(`sub dc_show {
    my ($value) = @_;
    if (ref $value eq "ARRAY") {
        return "[" . join(", ", map { dc_show($_) } @$value) . "]";
    }
    if (ref $value eq "HASH") {
        return "{" . join(", ", map { "'" . $_ . "': " . dc_show($value->{$_}) } sort keys %$value) . "}";
    }
    return "None" unless defined $value;
    return $value if !ref $value && $value =~ /^-?\\d+(\\.\\d+)?$/;
    return "'" . $value . "'";
}`);
    }
    if (wants("dc_trim", "str.trim")) {
      add(`sub dc_trim {
    my ($text) = @_;
    $text =~ s/^\\s+//;
    $text =~ s/\\s+$//;
    return $text;
}`);
    }
    if (wants("dc_replace", "str.replace")) {
      add(`sub dc_replace {
    my ($text, $from, $to) = @_;
    return $text if $from eq "";
    $text =~ s/\\Q$from\\E/$to/g;
    return $text;
}`);
    }
    if (wants("dc_split", "str.split")) {
      // A Perl list is a list, not an array reference, so the helper returns one
      // in list context; the quoted separator is interpolated before \\Q runs.
      add(`sub dc_split {
    my ($text, $sep) = @_;
    return ($text) if $sep eq "";
    return split(/\\Q$sep\\E/, $text);
}`);
    }
    if (wants("dc_read_line", "io.readline") || used.has("io.readNumber")) {
      add(`sub dc_read_line {
    my ($line) = <STDIN>;
    return "" unless defined $line;
    chomp $line;
    return $line;
}`);
    }
    if (wants("dc_sum", "list.sum")) {
      add(`sub dc_sum {
    my ($items) = @_;
    my $total = 0;
    $total += $_ for @$items;
    return $total;
}`);
    }
    if (wants("dc_index", "list.indexOf") || used.has("list.contains")) {
      add(`sub dc_same {
    my ($a, $b) = @_;
    return 0 unless defined $a && defined $b;
    if (!ref $a && !ref $b && $a =~ /^-?\\d+(\\.\\d+)?$/ && $b =~ /^-?\\d+(\\.\\d+)?$/) {
        return $a == $b;
    }
    return $a eq $b;
}

sub dc_index {
    my ($items, $value) = @_;
    for my $i (0 .. $#$items) {
        return $i if dc_same($items->[$i], $value);
    }
    return -1;
}`);
    }
    if (wants("dc_slice_from", "list.sliceFrom")) {
      add(`sub dc_slice_from {
    my ($items, $from) = @_;
    return [ @$items[$from .. $#$items] ];
}`);
    }
    if (wants("dc_slice_to", "list.sliceTo")) {
      add(`sub dc_slice_to {
    my ($items, $to) = @_;
    return [] if $to < 1;
    return [ @$items[0 .. $to - 1] ];
}`);
    }
    return parts;
  }

  protected wrap(mainLines: string[], funcLines: string[]): string {
    const helpers = this.helperLines([...funcLines, ...mainLines].join("\n"));
    const lines = ["#!/usr/bin/perl", "use strict;", "use warnings;"];
    if (this.directives.length) lines.push("", ...this.directives);
    if (this.imports.size) {
      for (const module of [...this.imports].sort()) lines.push(`use ${module};`);
    }
    if (helpers.length) lines.push("", ...helpers.flatMap((text) => [text, ""]));
    if (funcLines.length) lines.push(...funcLines, "");
    lines.push(...mainLines);
    while (lines.length && lines[lines.length - 1] === "") lines.pop();
    return lines.join("\n") + "\n";
  }
}
