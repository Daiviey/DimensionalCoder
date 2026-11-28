import {
  BaseGenerator,
  listElementType,
  listValues,
  type BlockKind,
  type FunctionParam,
} from "./base";
import type { BlueprintEdge, BlueprintNode, LanguageId, PortType } from "../model/types";

/**
 * SQL target: PostgreSQL PL/pgSQL.
 *
 * Plain SQL has no variables, branches or loops, so the graph is emitted as a
 * `DO $$ … $$` block: the main flow becomes the block body, `print` becomes
 * RAISE NOTICE, and function definitions become standalone
 * `CREATE OR REPLACE FUNCTION … LANGUAGE plpgsql` statements emitted first.
 *
 * PL/pgSQL needs every variable declared before the first statement, so the
 * declarations are collected in a walking pass before each block is written.
 */
const sqlType = (t: PortType | "void"): string => {
  switch (t) {
    case "string":
      return "text";
    case "boolean":
      return "boolean";
    case "list":
      return "bigint[]";
    case "object":
      return "jsonb";
    case "void":
      return "void";
    default:
      return "bigint";
  }
};

const quote = (raw: string) => `'${raw.replace(/'/g, "''")}'`;

const indent = (lines: string[], unit = "    ") =>
  lines.map((line) => (line.length ? unit + line : line));

export class SqlGenerator extends BaseGenerator {
  id: LanguageId = "sql";
  label = "SQL (PostgreSQL)";
  protected indentUnit = "    ";

  /** Variables whose list literal spelled out text, so they are a text[]. */
  private textLists = new Set<string>();

  /** Type of a value expression, resolved before the block is emitted. */
  private typeOf(nodeId: string | undefined, seen: Set<string> = new Set()): PortType {
    if (!nodeId || seen.has(nodeId)) return "any";
    const node = this.nodeMap.get(nodeId);
    if (!node) return "any";
    const def = this.def(nodeId);
    if (!def) return "any";
    seen.add(nodeId);
    if (def.kind === "declare" || def.kind === "assign") {
      return this.typeOf(this.sourceOf(nodeId, "value"), seen);
    }
    return def.outputs[0]?.type ?? "any";
  }

  /** Every variable declared in the block that starts at `startId`. */
  private collectDecls(startId: string | undefined): Map<string, PortType> {
    const found = new Map<string, PortType>();
    const queue: string[] = startId ? [startId] : [];
    const seen = new Set<string>();
    while (queue.length) {
      const id = queue.shift() as string;
      if (seen.has(id)) continue;
      seen.add(id);
      const def = this.def(id);
      const node = this.nodeMap.get(id);
      if (!def || !node) continue;
      if (def.kind === "declare") {
        const name = String(node.data.varName ?? "x");
        if (!found.has(name)) found.set(name, this.typeOf(this.sourceOf(id, "value")));
        if (this.listElementOf(this.sourceOf(id, "value")) === "string") {
          this.textLists.add(name);
        }
      }
      for (const edge of this.edges) {
        if (edge.source === id && (edge.sourceHandle ?? "").startsWith("exec")) {
          queue.push(edge.target);
        }
      }
    }
    return found;
  }

  private declSection(decls: Map<string, PortType>): string[] {
    if (!decls.size) return [];
    return [
      "DECLARE",
      ...[...decls].map(
        ([name, type]) =>
          `    ${this.identifier(name)} ${
            this.textLists.has(name) ? "text[]" : sqlType(type)
          };`,
      ),
    ];
  }

  /* ---------------- literals and expressions ---------------- */

  protected litNumber(raw: string): string {
    const text = raw.trim();
    if (!text || Number.isNaN(Number(text))) {
      if (text) this.warn(`"${raw}" is not a number for SQL; 0 was used instead.`);
      return "0";
    }
    return text;
  }

  protected litString(raw: string): string {
    return quote(raw);
  }

  protected litBool(raw: string): string {
    return raw.trim().toLowerCase() === "true" ? "TRUE" : "FALSE";
  }

  protected litList(raw: string): string {
    const items = listValues(raw);
    if (!items.length) return `ARRAY[]::bigint[]`;
    // A text list is a text[]: PL/pgSQL writes text in single quotes, while the
    // Items field holds it the way Python does.
    if (listElementType(raw) === "string") {
      return `ARRAY[${items
        .map((item) => quote(item.slice(1, -1)))
        .join(", ")}]::text[]`;
    }
    return `ARRAY[${items.join(", ")}]::bigint[]`;
  }

  protected binOp(op: string, a: string, b: string): string {
    const SQL_OPS: Record<string, string> = {
      and: "AND",
      or: "OR",
      "&&": "AND",
      "||": "OR",
      "==": "=",
      "!=": "<>",
    };
    return `(${a} ${SQL_OPS[op] ?? op} ${b})`;
  }

  protected unaryOp(op: string, a: string): string {
    return op === "not" ? `(NOT ${a})` : `(-${a})`;
  }

  protected callExpr(fn: string, args: string[]): string {
    return `${this.identifier(fn)}(${args.join(", ")})`;
  }

  protected lengthExpr(arg: string, type: PortType): string {
    return type === "list" ? `cardinality(${arg})` : `length(${arg})`;
  }

  protected concatExpr(a: string, b: string): string {
    return `(${a} || ${b})`;
  }

  protected varRef(name: string): string {
    return this.identifier(name);
  }

  /* ---------------- statements ---------------- */

  protected stmtDeclare(name: string, value: string, _type: PortType): string {
    return `${this.identifier(name)} := ${value};`;
  }

  protected stmtAssign(name: string, value: string): string {
    return `${this.identifier(name)} := ${value};`;
  }

  protected stmtPrint(value: string, _type: PortType): string {
    return `RAISE NOTICE '%', ${value};`;
  }

  protected stmtComment(text: string): string {
    return `-- ${text.replace(/\n/g, "\n-- ")}`;
  }
  protected litNull(): string {
    return "NULL";
  }
  protected stmtExpr(value: string): string {
    // A bare expression with no result still has to be evaluated.
    return `PERFORM ${value};`;
  }
  protected stmtBreak(): string {
    return "EXIT;";
  }
  protected stmtContinue(): string {
    return "CONTINUE;";
  }

  protected stmtReturn(value: string): string {
    return value ? `RETURN ${value};` : "RETURN;";
  }

  protected stmtDefaultReturn(_type: PortType): string {
    // NULL is assignable to every PL/pgSQL return type DimensionalCoder emits.
    return "RETURN NULL;";
  }

  protected objectLiteral(entries: { key: string; value: string }[]): string {
    if (!entries.length) return "'{}'::jsonb";
    const pairs = entries.map((entry) => `${quote(entry.key)}, ${entry.value}`);
    return `jsonb_build_object(${pairs.join(", ")})`;
  }

  protected stmtRaise(value: string, cause: string): string {
    if (cause) {
      this.warn("PL/pgSQL has no `raise … from …`; the Cause value was dropped.");
    }
    // A bare raise re-throws the error being handled.
    return value ? `RAISE EXCEPTION '%', (${value})::text;` : "RAISE;";
  }

  protected tryHeader(): string | null {
    return "BEGIN";
  }

  protected catchHeader(_type: string, name: string): string {
    // PL/pgSQL exposes the message through SQLERRM; the handler is a nested
    // block so the error variable can be declared before the handler's body.
    const bound = this.identifier(name || "error");
    return [
      "EXCEPTION WHEN OTHERS THEN",
      `${this.indentUnit}DECLARE ${bound} text := SQLERRM;`,
      `${this.indentUnit}BEGIN`,
    ].join("\n");
  }

  protected catchFooter(): string {
    return "END;";
  }

  protected ifHeader(cond: string, _hasElse: boolean): string {
    return `IF ${cond} THEN`;
  }

  protected elseHeader(): string {
    return "ELSE";
  }

  protected whileHeader(cond: string): string {
    return `WHILE ${cond} LOOP`;
  }

  protected funcHeader(
    name: string,
    ret: PortType | "void",
    params: FunctionParam[],
  ): string {
    const fnNode = this.nodes.find(
      (n) =>
        this.def(n.id)?.kind === "func" &&
        String(n.data.varName ?? "myFunction") === name,
    );
    const start = fnNode ? this.execTargets(fnNode.id, "execOut")[0] : undefined;
    const decls = this.collectDecls(start);
    const args = params
      .map((p) => `${this.identifier(p.name)} ${sqlType(p.type)}`)
      .join(", ");
    return [
      `CREATE OR REPLACE FUNCTION ${this.identifier(name)}(${args}) RETURNS ${sqlType(ret)} AS $$`,
      ...this.declSection(decls),
      "BEGIN",
    ].join("\n");
  }

  protected emptyBlockStatement(): string {
    return "NULL;";
  }

  protected closeBlock(): string {
    return "END IF;";
  }

  protected closeBlockFor(kind: BlockKind): string {
    if (kind === "while") return "END LOOP;";
    if (kind === "func") return "END;\n$$ LANGUAGE plpgsql;";
    if (kind === "try") return "END;";
    return "END IF;";
  }

  protected wrap(main: string[], funcs: string[]): string {
    const start = this.nodes.find((n) => this.def(n.id)?.kind === "start");
    const decls = this.collectDecls(start ? this.execTargets(start.id, "execOut")[0] : undefined);
    return [
      "-- Generated by DimensionalCoder — PostgreSQL (PL/pgSQL)",
      "-- Run with psql; printed values appear as NOTICE lines.",
      "",
      ...(funcs.length ? [...funcs, ""] : []),
      "DO $$",
      ...this.declSection(decls),
      "BEGIN",
      ...indent(main),
      "END",
      "$$;",
      "",
    ].join("\n");
  }
}
