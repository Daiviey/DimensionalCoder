import type { BlueprintEdge, BlueprintNode } from "../model/types";
import { CLikeGenerator, type Cfg } from "./clike";

/**
 * Common Lisp (SBCL).
 *
 * Every construct is a form. A block opens two parens — the operator and a
 * `progn` — so one shared closer `))` ends all of them:
 *
 *     (if (> x 1) (progn … ) (progn … ))
 *     (loop while c do (progn … ))
 *     (defun twice (n) (progn … ))
 *
 * Numbers are exact, text is a string, and a boolean is `t`/`nil`. `%` is
 * `mod`, which follows the divisor's sign exactly like Python's. Lists are
 * proper lists built with `list`, walked with `dolist`, and reordered through
 * `sort`/`reverse`; records and exceptions are still not offered.
 */

class LispGenerator extends CLikeGenerator {
  protected callExpr(fn: string, args: string[]): string {
    return args.length ? `(${fn} ${args.join(" ")})` : `(${fn})`;
  }
}

export const makeLisp = (nodes: BlueprintNode[], edges: BlueprintEdge[]) => {
  /** The function whose name a `return-from` names, set by funcHeader. */
  let routine = "";

  const cfg = {
    id: "lisp",
    label: "Lisp",
    indentUnit: "  ",
    litString: (raw) => JSON.stringify(raw),
    litList: (raw) => {
      const items = raw
        .split(",")
        .map((item) => item.trim())
        .filter((item) => item.length > 0);
      return items.length ? `(list ${items.join(" ")})` : "nil";
    },
    binOp: (op, a, b) => {
      const words: Record<string, string> = {
        "==": "=",
        "!=": "/=",
        and: "and",
        or: "or",
        "%": "mod",
      };
      return `(${words[op] ?? op} ${a} ${b})`;
    },
    unaryOp: (op, a) => (op === "not" ? `(not ${a})` : `(- ${a})`),
    lengthExpr: (arg) => `(length ${arg})`,
    concatExpr: (a, b) => `(concatenate 'string ${a} ${b})`,
    stmtDeclare: (name, value) => `(defparameter ${name} ${value || "nil"})`,
    stmtAssign: (name, value) => `(setq ${name} ${value})`,
    stmtAugment: (name, op, value) => `(setq ${name} (${op} ${name} ${value}))`,
    stmtPrint: (value) => `(format t "~a~%" ${value})`,
    stmtComment: (text) => text.split("\n").map((line) => `; ${line}`).join("\n"),
    stmtReturn: (value) => `(return-from ${routine} ${value})`,
    ifHeader: (cond) => `(if ${cond} (progn`,
    elseHeader: ") (progn",
    whileHeader: (cond) => `(loop while ${cond} do (progn`,
    forEachHeader: (target, iterable) =>
      target && iterable ? `(dolist (${target} ${iterable}) (progn` : null,
    countedHeader: (name, from, to, step) =>
      `(loop for ${name} from ${from} below ${to} by ${step} do (progn`,
    funcHeader: (name, _ret, params) => {
      routine = name;
      return `(defun ${name} (${params}) (progn`;
    },
    paramType: () => "",
    paramDecl: (type, name) => (type ? `${name}` : `${name}`),
    closeBlock: "))",
    semi: "",
    emptyBlock: "nil",
    litBool: (raw) => (raw === "true" ? "t" : "nil"),
    nullLiteral: "nil",
    objectLiteral: () => "nil",
    stmtRaise: (value) => `(error (format nil "~a" ${value}))`,
    tryHeader: null,
    finallyHeader: "",
    defaultReturn: (type) =>
      type === "string" ? `(return-from ${routine} "")` : `(return-from ${routine} nil)`,
    wrap: (main, funcs, info) => {
      const lines: string[] = [];
      for (const line of info.directives) lines.push(line);
      if (lines.length) lines.push("");
      if (funcs.length) lines.push(...funcs, "");
      lines.push(...main);
      return `${lines.join("\n")}\n`;
    },
  } satisfies Cfg;
  return new LispGenerator(nodes, edges, cfg);
};
