import { BaseGenerator, type FunctionParam, type ObjectEntry } from "./base";
import type { LanguageId, PortType } from "../model/types";

/**
 * CSS as a stylesheet target.
 *
 * A stylesheet has no statements, no control flow and no output stream, so the
 * graph is read as a list of custom properties. Every declaration becomes
 * `--name: value;` inside a `:root` block, `@import` lines stay at the top and
 * arithmetic is wrapped in `calc()`. Structure the stylesheet cannot express —
 * an If, a loop, a function, a Print — is written as a comment with a warning
 * instead of invalid CSS, and the palette does not offer those nodes here.
 */
export class CssGenerator extends BaseGenerator {
  id: LanguageId = "css";
  label = "CSS (stylesheet)";
  protected indentUnit = "  ";

  protected reservedNames(): ReadonlySet<string> {
    return new Set();
  }

  protected litNumber(raw: string): string {
    const text = raw.trim();
    if (!text) return "0";
    if (Number.isNaN(Number(text))) {
      this.warn(`"${raw}" is not a CSS number; 0 was used instead.`);
      return "0";
    }
    return text;
  }
  protected litString(raw: string): string {
    return JSON.stringify(raw);
  }
  protected litBool(raw: string): string {
    // CSS has no boolean literals; the value survives only inside a comment.
    this.warn("CSS has no boolean values; the literal was written as text.");
    return raw.trim().toLowerCase() === "true" ? "true" : "false";
  }
  protected litList(raw: string): string {
    const items = raw
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
    return items.join(", ");
  }
  protected litNull(): string {
    this.warn("CSS has no null; `none` is the closest value.");
    return "none";
  }

  /** Only arithmetic exists; a comparison inside a custom property is a comment. */
  protected binOp(op: string, a: string, b: string): string {
    if (op === "+" || op === "-" || op === "*" || op === "/") {
      return `calc(${a} ${op} ${b})`;
    }
    this.warn(
      `CSS cannot compare values with \`${op}\`; the condition was written as 0 and the values are kept in a comment.`,
    );
    return `0`;
  }
  protected unaryOp(op: string, a: string): string {
    if (op === "not") {
      this.warn("CSS has no `not`; the value was kept as it is.");
      return a;
    }
    return `calc(-1 * ${a})`;
  }
  protected callExpr(fn: string, _args: string[]): string {
    this.warn(
      `CSS has no function calls; \`${fn}\` was read as the custom property \`--${this.identifier(fn)}\`.`,
    );
    return `var(--${this.identifier(fn)})`;
  }
  protected lengthExpr(_arg: string, _type: PortType): string {
    this.warn("CSS cannot measure a value's length; 0 was used instead.");
    return "0";
  }
  protected concatExpr(a: string, b: string): string {
    this.warn("CSS has no text concatenation; only the left side was kept.");
    return `${a} ${b}`.trim();
  }

  protected varRef(name: string): string {
    return `var(--${this.identifier(name)})`;
  }

  protected objectLiteral(_entries: ObjectEntry[]): string {
    this.warn("CSS has no record literal; the declaration was written as `none`.");
    return "none";
  }

  protected stmtDeclare(name: string, value: string, _type: PortType): string {
    return `--${this.identifier(name)}: ${value};`;
  }
  protected stmtAssign(name: string, value: string): string {
    return `--${this.identifier(name)}: ${value};`;
  }
  protected stmtAugment(name: string, op: string, value: string): string {
    const id = this.identifier(name);
    if (op !== "+" && op !== "-" && op !== "*" && op !== "/") {
      this.warn(`CSS has no \`${op}=\`; the property was assigned instead.`);
      return `--${id}: ${value};`;
    }
    return `--${id}: calc(var(--${id}) ${op} ${value});`;
  }
  protected stmtSetItem(container: string, index: string, value: string, _type: PortType): string {
    this.warn("CSS has no indexed assignment; it was written as a comment.");
    return `/* ${container}[${index}] = ${value}; */`;
  }
  protected stmtSetProp(object: string, name: string, value: string): string {
    this.warn("CSS has no fields to assign; the line was written as a comment.");
    return `/* ${object}.${name} = ${value}; */`;
  }
  protected stmtPrint(value: string, _type: PortType): string {
    this.warn("A stylesheet has no output stream; the Print node was written as a comment.");
    return `/* print: ${value} */`;
  }
  protected stmtComment(text: string): string {
    const body = text
      .split("\n")
      .map((line) => ` * ${line}`)
      .join("\n");
    return `/**\n${body}\n */`;
  }
  protected stmtReturn(value: string): string {
    this.warn("CSS has no functions to return from; the Return node was written as a comment.");
    return `/* return ${value} */`.replace(" */", value ? " */" : " */");
  }
  protected stmtExpr(value: string): string {
    return `/* ${value}; */`;
  }
  protected stmtRaise(value: string, _cause: string): string {
    this.warn("CSS has no exceptions; the Raise node was written as a comment.");
    return `/* raise ${value} */`;
  }
  protected stmtBreak(): string {
    this.warn("CSS has no loops to break out of.");
    return "/* break */";
  }
  protected stmtContinue(): string {
    this.warn("CSS has no loops to continue.");
    return "/* continue */";
  }

  protected ifHeader(cond: string, _hasElse: boolean): string {
    this.warn(
      "CSS has no conditions, so this If was written as a comment and its block always applies.",
    );
    return `/* if (${cond}) — CSS has no conditions, so this block always applies */`;
  }
  protected elseHeader(): string {
    return "/* else — this block also always applies */";
  }
  protected whileHeader(cond: string): string {
    this.warn(
      "CSS has no loops, so this While was written as a comment and its block appears once.",
    );
    return `/* while (${cond}) — CSS has no loops, so this block appears once */`;
  }
  protected funcHeader(name: string, _ret: PortType | "void", _params: FunctionParam[]): string {
    this.warn(
      `CSS has no functions, so \`${name}\` was written as a comment and its body in place.`,
    );
    return `/* function ${name} — CSS has no functions, so this body is written in place */`;
  }
  protected tryHeader(): string | null {
    this.warn("CSS has no exceptions; the Try body was written in place.");
    return "/* try — CSS has no exceptions, so this body is written in place */";
  }
  protected catchHeader(_type: string, name: string): string {
    return `/* catch (${name || "error"}) — nothing handles errors in CSS */`;
  }
  protected finallyHeader(): string {
    return "/* finally — CSS has nothing to clean up */";
  }
  protected requiresCatch(): boolean {
    return false;
  }
  protected finallyGuard(_nodeId: string): { open: string; close: string } | null {
    return null;
  }
  protected emptyBlockStatement(): string {
    return "/* nothing */";
  }
  protected closeBlock(): string {
    return "";
  }
  protected fallThroughReturn(): boolean {
    return false;
  }

  protected forEachSpec(
    header: string,
    _target: string,
    _iterable: string,
    _element?: PortType,
  ): string | null {
    this.warn(
      "CSS has no loops, so this For Each was written as a comment and its block appears once.",
    );
    return `/* for each (${header}) — CSS has no loops, so this block appears once */`;
  }

  protected withHeader(_header: string): string | null {
    return null;
  }
  protected closeBlockFor(_kind: "if" | "while" | "func" | "try" | "with" | "foreach"): string {
    return "";
  }

  /** Only `@import` and comments are valid at the top of a stylesheet. */
  protected collectImport(text: string): void {
    const body = text.trim();
    if (!body) return;
    if (body.startsWith("@import") || body.startsWith("/*")) {
      if (!this.directives.includes(body)) this.directives.push(body);
      return;
    }
    this.warn(
      `A stylesheet imports with \`@import\`, so the Import statement "${body}" was commented out.`,
    );
    const line = `/* ${body} */`;
    if (!this.directives.includes(line)) this.directives.push(line);
  }

  protected wrap(mainLines: string[], funcLines: string[]): string {
    const lines = [...this.directives];
    const body = [...mainLines, ...funcLines].filter((line) => line.trim() !== "");
    if (body.length) {
      if (lines.length) lines.push("");
      lines.push(":root {");
      for (const line of body) lines.push(`  ${line}`);
      lines.push("}");
    } else {
      if (lines.length) lines.push("");
      lines.push("/* nothing to write yet — add a Start node */");
    }
    return lines.join("\n") + "\n";
  }
}
