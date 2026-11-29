import type { BlueprintEdge, BlueprintNode, PortType } from "../model/types";
import type { BlockKind, FunctionParam } from "./base";
import { CLikeGenerator, type Cfg } from "./clike";

/**
 * ILE RPG, free-form (`**free`).
 *
 * RPG is a statement language with opcodes rather than punctuation: `dcl-s`
 * declares, `if … endif`, `dow … enddo`, `for … endfor`, and a subprocedure is
 * `dcl-proc … end-proc` with its return type and parameters in `dcl-pi`.
 *
 * Four rules shape the output, and all four come from the language:
 *
 * - Declarations are a section, not a statement: a `dcl-s` may not sit inside an
 *   If or a loop. Each scope therefore collects its own declarations at the top
 *   — the program's in the member's declaration section, a procedure's directly
 *   after its `end-pi;`, which is what makes its variables local to it. A `for`
 *   index must be a declared numeric scalar, so a counted loop declares it in the
 *   scope that counts.
 * - A program with subprocedures is compiled with `DFTACTGRP(*NO)`, which the
 *   file asks for in a `ctl-opt`, and it ends its calculations with
 *   `*inlr = *on;` so it returns instead of cycling.
 * - A procedure has to be known before it is called, so every `dcl-proc` block
 *   also contributes a `dcl-pr` prototype above the calculations.
 * - The loop exits are `leave;` and `iter;` — RPG has no `break`/`continue` — and
 *   a `for` with a negative increment counts `downto`, not `to`.
 *
 * Text and numbers are different types: `varchar(256)` and `int(20)`, with `ind`
 * for a boolean. `Print` is `dsply`, which takes an expression; numbers go
 * through `%char` so the output reads as digits rather than an edited number.
 *
 * Because no RPG compiler exists on Windows or Linux, `electron/rpg-rules.cjs`
 * reviews the emitted file against the documented rules and `Check syntax`
 * reports that review instead of claiming a compile.
 *
 * Lists, records, exceptions and packages have no spelling in this target, so
 * those nodes are gated in the registry (`RPG_UNSUPPORTED`).
 */

/** Words RPG reserves, plus the opcodes the generator writes. */
const RPG_RESERVED = new Set([
  "begsr",
  "callp",
  "chain",
  "clear",
  "ctl-opt",
  "dcl",
  "dcl-c",
  "dcl-ds",
  "dcl-f",
  "dcl-parm",
  "dcl-pi",
  "dcl-pr",
  "dcl-proc",
  "dcl-s",
  "dcl-subf",
  "dou",
  "dow",
  "dsply",
  "else",
  "elseif",
  "end-pi",
  "end-pr",
  "end-proc",
  "enddo",
  "endfor",
  "endif",
  "eval",
  "exfmt",
  "exsr",
  "for",
  "if",
  "iter",
  "leave",
  "monitor",
  "on-error",
  "other",
  "read",
  "return",
  "select",
  "subr",
  "when",
  "write",
]);

/** The declaration for a studio type. */
const rpgType = (type: PortType | "void"): string =>
  type === "string" ? "varchar(256)" : type === "boolean" ? "ind" : "int(20)";

const RPG_OPERATORS: Record<string, string> = {
  "==": "=",
  "!=": "<>",
  and: "and",
  or: "or",
};

/** A `for` index is numeric, so a counted loop declares it in its own scope. */
const LOOP_INDEX_DECLARATION = (name: string, indent: string) => `${indent}dcl-s ${name} int(20);`;

/**
 * A source member is normally read at 100 columns, and a comment cannot span
 * lines the way a statement can, so a long comment is written as several.
 */
const commentLines = (text: string): string[] => {
  const out: string[] = [];
  let rest = text.trim();
  if (!rest) return ["//"];
  do {
    out.push(`// ${rest.slice(0, 90)}`.trimEnd());
    rest = rest.slice(90).trimStart();
  } while (rest.length);
  return out;
};

class RpgGenerator extends CLikeGenerator {
  protected reservedNames(): ReadonlySet<string> {
    return RPG_RESERVED;
  }

  /**
   * A procedure needs its parameter block (`dcl-pi`) before the body, and the
   * parameters are typed there, so the header is several lines rather than one.
   */
  protected funcHeader(name: string, ret: PortType | "void", params: FunctionParam[]): string {
    const lines = [`dcl-proc ${this.identifier(name)} export;`];
    lines.push(ret === "void" ? "  dcl-pi *n;" : `  dcl-pi *n ${rpgType(ret)};`);
    for (const param of params) {
      lines.push(`    ${this.identifier(param.name)} ${rpgType(param.type)};`);
    }
    lines.push("  end-pi;");
    return lines.join("\n");
  }

  /** RPG closes each construct with its own opcode, not a brace. */
  protected closeBlockFor(kind: BlockKind): string {
    if (kind === "if") return "endif;";
    if (kind === "while") return "enddo;";
    if (kind === "foreach") return "endfor;";
    if (kind === "func") return "end-proc;";
    return "";
  }

  /**
   * A subprocedure has to be known before it is called, so every `dcl-proc`
   * block contributes a `dcl-pr` prototype above the calculations, with the same
   * return type and parameter list as its interface (`electron/rpg-rules.cjs`
   * checks that they agree).
   */
  private prototypes(funcLines: string[]): string[] {
    const out: string[] = [];
    for (let index = 0; index < funcLines.length; index += 1) {
      const proc = /^dcl-proc\s+([A-Za-z_]\w*)\s+export;$/.exec(funcLines[index].trim());
      if (!proc) continue;
      const params: string[] = [];
      let ret = "";
      let cursor = index + 1;
      for (; cursor < funcLines.length; cursor += 1) {
        const line = funcLines[cursor].trim();
        const pi = /^dcl-pi\s+\*n\s*(.*);$/.exec(line);
        if (pi) {
          ret = pi[1].trim();
          continue;
        }
        if (line === "end-pi;") break;
        if (line) params.push(`  ${line}`);
      }
      index = cursor;
      out.push(`dcl-pr ${proc[1]}${ret ? ` ${ret}` : ""};`, ...params, "end-pr;");
    }
    return out;
  }

  /**
   * Move every `dcl-s` line of a section into its scope's declaration list,
   * keeping one declaration per name. The initialising assignment stays where
   * the node was, because that is a statement and statements keep their order.
   */
  private takeDeclarations(lines: string[], into: string[], seen: Set<string>, indent: string): string[] {
    const kept: string[] = [];
    for (const line of lines) {
      const name = /^\s*dcl-s\s+([A-Za-z_]\w*)\b/.exec(line)?.[1];
      if (!name) {
        kept.push(line);
        continue;
      }
      // The same name can be declared on two branches; RPG rejects the second.
      if (seen.has(name)) continue;
      seen.add(name);
      into.push(`${indent}${line.trim()}`);
    }
    return kept;
  }

  /** A counted loop needs its index declared in the scope that runs it. */
  private declareLoopIndexes(lines: string[], into: string[], seen: Set<string>, indent: string) {
    for (const line of lines) {
      const name = /^\s*for\s+([A-Za-z_]\w*)\s*=/.exec(line)?.[1];
      if (!name || seen.has(name)) continue;
      seen.add(name);
      into.push(LOOP_INDEX_DECLARATION(name, indent));
    }
  }

  /**
   * Give every procedure its own declaration section: RPG makes a `dcl-s` inside
   * `dcl-proc … end-proc` a local, so two procedures can both declare `total`
   * without sharing one field, and a loop index inside a procedure does not leak
   * into the module.
   */
  private scopeProcedureDeclarations(funcLines: string[]): string[] {
    const out: string[] = [];
    let block: string[] = [];

    const flush = () => {
      if (!block.length) return;
      const declarations: string[] = [];
      const seen = new Set<string>();
      const body = this.takeDeclarations(block, declarations, seen, "  ");
      this.declareLoopIndexes(body, declarations, seen, "  ");
      // The interface comes first, then the local definitions, then the code.
      const afterInterface = body.findIndex((line) => /^\s*end-pi;\s*$/.test(line));
      if (afterInterface >= 0) body.splice(afterInterface + 1, 0, ...declarations);
      else body.unshift(...declarations);
      out.push(...body);
      block = [];
    };

    for (const line of funcLines) {
      if (/^dcl-proc\b/.test(line.trim())) {
        flush();
      }
      block.push(line);
      if (/^end-proc;\s*$/.test(line.trim())) flush();
    }
    flush();
    return out;
  }

  /**
   * `**free`, the control and declaration sections, the calculations, then the
   * subprocedures: RPG reads the member in that order, and a module-level
   * declaration may not follow a procedure. The program ends with
   * `*inlr = *on;` so it returns.
   */
  protected wrap(mainLines: string[], funcLines: string[]): string {
    const moduleDeclarations: string[] = [];
    const moduleNames = new Set<string>();
    const main = this.takeDeclarations(mainLines, moduleDeclarations, moduleNames, "");
    this.declareLoopIndexes(main, moduleDeclarations, moduleNames, "");

    const funcs = this.scopeProcedureDeclarations(funcLines);
    const prototypes = this.prototypes(funcs);

    const lines = [
      "**free",
      "ctl-opt dftactgrp(*no);",
      "// ILE RPG (free-form) — DimensionalCoder",
      "// Declarations sit at the top of their scope, because RPG declares in a",
      "// section: the program's above the calculations, a procedure's after end-pi,",
      "// which is what makes its variables local to it.",
    ];
    if (this.directives.length) lines.push("", ...this.directives);
    if (moduleDeclarations.length || prototypes.length) {
      lines.push("", ...moduleDeclarations, ...prototypes);
    }
    if (main.length) lines.push("", ...main);
    lines.push("", "*inlr = *on;");
    if (funcs.length) lines.push("", ...funcs);
    lines.push("");
    return lines.join("\n");
  }
}

export const makeRpg = (nodes: BlueprintNode[], edges: BlueprintEdge[]) => {
  const cfg = {
    id: "rpg",
    label: "RPG",
    indentUnit: "  ",
    // RPG doubles a quote inside a character literal.
    litString: (raw) => `'${raw.replace(/'/g, "''")}'`,
    // No list value: gated in the registry, so this is never reached from the UI.
    litList: () => "0",
    binOp: (op, a, b) => {
      // RPG's `%` is not an operator; the remainder is the %rem built-in, whose
      // operands are separated by a colon.
      if (op === "%") return `%rem(${a}: ${b})`;
      return `(${a} ${RPG_OPERATORS[op] ?? op} ${b})`;
    },
    unaryOp: (op, a) => (op === "not" ? `(not ${a})` : `(-${a})`),
    lengthExpr: (arg) => `%len(${arg})`,
    concatExpr: (a, b) => `(${a} + ${b})`,
    stmtDeclare: (name, value, type) => `dcl-s ${name} ${rpgType(type)};\n${name} = ${value};`,
    // RPG has no compound assignment operator this target uses.
    stmtAugment: (name, op, value) => `${name} = (${name} ${RPG_OPERATORS[op] ?? op} ${value});`,
    // DSPLY takes an expression, so only numbers need converting: an indicator is
    // already a one-character field and prints as 1 or 0.
    stmtPrint: (value, type) => (type === "number" ? `dsply %char(${value});` : `dsply ${value};`),
    stmtComment: (text) => text.split("\n").flatMap(commentLines).join("\n"),
    // LEAVE/ITER are RPG's loop exits; `break;` and `continue;` do not exist.
    stmtBreak: "leave;",
    stmtContinue: "iter;",
    ifHeader: (cond) => `if (${cond});`,
    elseHeader: "else;",
    // `dow` tests before every pass, like a C `while`.
    whileHeader: (cond) => `dow (${cond});`,
    // RPG has no for-each over a value it cannot hold.
    forEachHeader: () => null,
    // `FOR index {= start} {BY increment} {TO|DOWNTO limit}`: a negative step
    // counts DOWNTO, which is the documented form.
    countedHeader: (name, from, to, step) =>
      /^\s*-/.test(step)
        ? `for ${name} = ${from} by ${step} downto ${to};`
        : `for ${name} = ${from} by ${step} to ${to};`,
    funcHeader: (name, _ret, params) => `dcl-proc ${name}(${params}) export;`,
    paramType: (type) => rpgType(type),
    paramDecl: (type, name) => `${name} ${type}`,
    closeBlock: "",
    semi: ";",
    litBool: (raw) => (raw.trim().toLowerCase() === "true" ? "*on" : "*off"),
    nullLiteral: "0",
    objectLiteral: () => "0",
    stmtRaise: () => "",
    tryHeader: null,
    finallyHeader: "",
    emptyBlock: "// nothing to do",
    defaultReturn: (type) =>
      type === "string" ? `return '';` : type === "boolean" ? "return *off;" : "return 0;",
    wrap: (main, funcs) => [...main, ...funcs].join("\n"),
  } satisfies Cfg;
  return new RpgGenerator(nodes, edges, cfg);
};
