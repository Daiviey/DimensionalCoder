import {
  BaseGenerator,
  listElementType,
  listValues,
  type BlockKind,
  type FunctionParam,
} from "./base";
import { getDefinition } from "../model/registry";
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

/** Split on top-level commas, keeping a function signature's types together. */
const splitSqlTop = (text: string): string[] => {
  const parts: string[] = [];
  let depth = 0;
  let current = "";
  for (const ch of text) {
    if (ch === "(" || ch === "[") depth += 1;
    else if (ch === ")" || ch === "]") depth -= 1;
    if (ch === "," && depth === 0) {
      parts.push(current.trim());
      current = "";
      continue;
    }
    current += ch;
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
};

export class SqlGenerator extends BaseGenerator {
  id: LanguageId = "sql";
  label = "SQL (PostgreSQL)";
  protected indentUnit = "    ";

  /** Variables whose list literal spelled out text, so they are a text[]. */
  private textLists = new Set<string>();

  /** SQL types kept from an imported DECLARE section, by variable name. */
  private declSqlTypes = new Map<string, string>();

  /** Nested EXCEPTION handlers, where a bare RAISE re-throws. */
  private handlerDepth = 0;

  /** SQL types the canvas' five value types do not distinguish. */
  private typeFromDecl(text: string): PortType | null {
    const type = text.trim().toLowerCase();
    if (!type) return null;
    if (type.endsWith("[]")) return "list";
    if (/^(text|varchar|char|character|uuid|name)\b/.test(type)) return "string";
    if (/^(bool|boolean)\b/.test(type)) return "boolean";
    if (/^(jsonb?|record)\b/.test(type)) return "object";
    if (/^(bigint|int|integer|numeric|decimal|real|float|double|smallint|serial)\b/.test(type)) {
      return "number";
    }
    return null;
  }

  /** A variable declared with an SQL type reports that type to callers. */
  protected staticType(nodeId: string | undefined, seen: Set<string> = new Set()): PortType {
    const node = nodeId ? this.nodeMap.get(nodeId) : undefined;
    if (node && getDefinition(String(node.data.definitionId ?? ""))?.kind === "variable") {
      const name = String(node.data.varName ?? "");
      const declared = this.nodes.find(
        (n) =>
          getDefinition(String(n.data.definitionId ?? ""))?.kind === "declare" &&
          String(n.data.varName ?? "") === name &&
          String(n.data.declType ?? "").trim(),
      );
      const type = this.typeFromDecl(String(declared?.data.declType ?? ""));
      if (type) return type;
    }
    return super.staticType(nodeId, seen);
  }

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
        // An imported DECLARE section already knows the SQL type, which the
        // graph's five value types cannot always express (text vs bigint).
        const declared = String(node.data.declType ?? "").trim();
        if (declared) this.declSqlTypes.set(name, declared);
        if (this.listElementOf(this.sourceOf(id, "value")) === "string") {
          this.textLists.add(name);
        }
      }
      for (const edge of this.edges) {
        if (edge.source !== id) continue;
        const handle = edge.sourceHandle ?? "";
        if (!handle.startsWith("exec")) continue;
        // A function body is its own block: the main flow continues on the
        // function's spine, and the body's declarations belong to the body.
        if (def.kind === "func" && handle === "execOutBody") continue;
        queue.push(edge.target);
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
            this.declSqlTypes.get(name) ??
            (this.textLists.has(name) ? "text[]" : sqlType(type))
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
    // A schema-qualified function (`extensions.sha256`) keeps its dots.
    const name = fn
      .split(".")
      .map((piece) => this.identifier(piece))
      .join(".");
    return `${name}(${args.join(", ")})`;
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
    // A PL/pgSQL variable starts as NULL, so `x := NULL;` adds nothing to a
    // DECLARE section. An imported `DECLARE x bigint;` therefore round-trips.
    if (value === "NULL") return "";
    return `${this.identifier(name)} := ${value};`;
  }

  protected stmtAssign(name: string, value: string): string {
    return `${this.identifier(name)} := ${value};`;
  }

  /** PL/pgSQL arrays count from 1; the canvas counts from 0. */
  protected stmtSetItem(
    container: string,
    index: string,
    value: string,
    type: PortType,
  ): string {
    if (type === "object") {
      this.warn(
        "Set Item has no PL/pgSQL form for a record; the statement was skipped. Use Set Property for jsonb fields.",
      );
      return "";
    }
    return `${container}[(${index}) + 1] = ${value};`;
  }

  /** A jsonb record is updated by rebuilding it with jsonb_set. */
  protected stmtSetProp(object: string, name: string, value: string): string {
    const target = object.trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(target)) {
      this.warn(
        "Set Property can only update a jsonb variable by name; a computed object was left unchanged.",
      );
      return "";
    }
    const key = name.replace(/'/g, "''");
    return `${target} := jsonb_set(${target}, '{${key}}', to_jsonb(${value}));`;
  }

  /**
   * `FOREACH … IN ARRAY` walks a list; an imported `range(…)` header becomes
   * PL/pgSQL's own integer FOR loop, which is the same count.
   */
  protected forEachSpec(header: string, target: string, iterable: string): string | null {
    const text = header.trim();
    const range = /^([A-Za-z_][A-Za-z0-9_]*)\s+in\s+range\((.*)\)$/i.exec(text);
    if (range) {
      const parts = splitSqlTop(range[2]);
      const name = this.identifier(range[1]);
      if (parts.length === 1) return `FOR ${name} IN 0..((${parts[0]}) - 1) LOOP`;
      if (parts.length === 2) {
        return `FOR ${name} IN (${parts[0]})..((${parts[1]}) - 1) LOOP`;
      }
      if (parts.length === 3 && parts[2].trim() === "1") {
        return `FOR ${name} IN (${parts[0]})..((${parts[1]}) - 1) LOOP`;
      }
      return null;
    }

    let name = target.trim();
    let source = iterable.trim();
    const match = /^([A-Za-z_][A-Za-z0-9_]*)\s+in\s+(.+)$/i.exec(text);
    if (match) {
      name = match[1];
      source = match[2];
    }
    if (!name || !source) return null;
    return `FOREACH ${this.identifier(name)} IN ARRAY ${source} LOOP`;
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
    if (!value) {
      // A bare raise re-throws the error being handled. Outside a handler there
      // is nothing to re-throw, and PL/pgSQL rejects it.
      if (this.handlerDepth > 0) return "RAISE;";
      this.warn(
        "A bare Raise outside an exception handler has nothing to re-throw; it raises a plain error instead.",
      );
      return "RAISE EXCEPTION 'error';";
    }
    return `RAISE EXCEPTION '%', (${value})::text;`;
  }

  protected tryHeader(): string | null {
    return "BEGIN";
  }

  protected catchHeader(_type: string, name: string): string {
    // PL/pgSQL exposes the message through SQLERRM; the handler is a nested
    // block so the error variable can be declared before the handler's body.
    const bound = this.identifier(name || "error");
    this.handlerDepth += 1;
    return [
      "EXCEPTION WHEN OTHERS THEN",
      `${this.indentUnit}DECLARE ${bound} text := SQLERRM;`,
      `${this.indentUnit}BEGIN`,
    ].join("\n");
  }

  protected catchFooter(): string {
    this.handlerDepth = Math.max(0, this.handlerDepth - 1);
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

  /** True when a Signature field already carries SQL parameter types. */
  private sqlSignature(text: string): boolean {
    const parts = splitSqlTop(text);
    if (!parts.length) return false;
    return parts.every((part) => {
      const match = /^[A-Za-z_]\w*\s+(.+)$/.exec(part);
      return (
        !!match &&
        /^(bigint|smallint|integer|int|text|varchar|char|boolean|jsonb|numeric|decimal|real|double precision|bigint\[\]|text\[\])$/i.test(
          match[1].trim(),
        )
      );
    });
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
    // An imported function keeps its body on execOutBody and its continuation
    // on execOut; a hand-built one may wire the body straight to execOut.
    const start = fnNode
      ? (this.execTargets(fnNode.id, "execOutBody")[0] ?? this.execTargets(fnNode.id, "execOut")[0])
      : undefined;
    const decls = this.collectDecls(start);
    // An imported function carries the SQL types it was written with: `text`
    // parameters and a `RETURNS` type the canvas' five value types cannot say.
    const signature = String(fnNode?.data.signature ?? "").trim();
    const args =
      signature && this.sqlSignature(signature)
        ? signature
        : params.map((p) => `${this.identifier(p.name)} ${sqlType(p.type)}`).join(", ");
    const declaredReturn = String(fnNode?.data.returnType ?? "").trim();
    return [
      `CREATE OR REPLACE FUNCTION ${this.identifier(name)}(${args}) RETURNS ${
        declaredReturn || sqlType(ret)
      } AS $$`,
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
    if (kind === "while" || kind === "foreach") return "END LOOP;";
    if (kind === "func") return "END;\n$$ LANGUAGE plpgsql;";
    if (kind === "try") return "END;";
    return "END IF;";
  }

  /** Raw SQL statements belong beside the DO block, not inside PL/pgSQL. */
  protected fileScopeRaw(text: string, nodeId?: string): boolean {
    const node = nodeId ? this.nodeMap.get(nodeId) : undefined;
    // A statement imported from inside a block keeps its place: it may use a
    // variable the DECLARE section declares.
    if (node?.data.inBlock === true) return false;
    return /^\s*(?:--|(?:SELECT|INSERT|UPDATE|DELETE|CREATE|ALTER|DROP|TRUNCATE|COMMENT|GRANT|REVOKE|COPY|VACUUM|ANALYZE|CALL|SET|BEGIN|COMMIT|ROLLBACK|WITH|DO)\b)/i.test(
      text,
    );
  }

  protected resetTargetState(): void {
    this.textLists.clear();
    this.declSqlTypes.clear();
    this.handlerDepth = 0;
  }

  protected wrap(main: string[], funcs: string[]): string {
    const start = this.nodes.find((n) => this.def(n.id)?.kind === "start");
    const decls = this.collectDecls(start ? this.execTargets(start.id, "execOut")[0] : undefined);
    return [
      "-- Generated by DimensionalCoder — PostgreSQL (PL/pgSQL)",
      "-- Run with psql; printed values appear as NOTICE lines.",
      "",
      // Library Import nodes carry CREATE EXTENSION statements, which have to
      // run before the DO block that uses the extension's functions.
      ...(this.directives.length ? [...this.directives, ""] : []),
      ...(funcs.length ? [...funcs, ""] : []),
      ...(main.length
        ? ["DO $$", ...this.declSection(decls), "BEGIN", ...indent(main), "END", "$$;", ""]
        : []),
    ].join("\n");
  }
}
