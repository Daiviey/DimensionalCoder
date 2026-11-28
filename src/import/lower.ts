/**
 * Loop lowering, shared by both Python importers.
 *
 * The canvas has no For node, so a counted or list loop becomes a counter
 * declaration plus a While whose body ends with the bump — the shape a hand-made
 * graph would take, and one every generator can emit. `parsePython` (the
 * indentation parser) and `pythonAst` (CPython's tree) build that shape here, so
 * the two can never drift apart.
 */
import type { Expr, Stmt } from "./parse";

/** True when the body skips to the next iteration through a `continue` line. */
export function hasContinue(body: Stmt[]): boolean {
  return body.some((stmt) => {
    if (stmt.k === "continue") return true;
    if (stmt.k === "passthrough" || stmt.k === "raw") {
      return /^\s*continue\b/.test(stmt.text);
    }
    if (stmt.k === "if") return hasContinue(stmt.then) || hasContinue(stmt.else);
    if (stmt.k === "while") return hasContinue(stmt.body);
    return false;
  });
}

/**
 * `for i in range(start, stop, step)` → declare the counter, then While.
 * Returns null when the loop cannot be rooted in a counter, so the caller can
 * keep the original source instead.
 */
export function lowerCountedLoop(
  name: string,
  args: Expr[],
  body: Stmt[],
  warn: (message: string) => void,
  source: string,
): Stmt[] | null {
  if (args.length < 1 || args.length > 3) {
    warn(`range(…) with ${args.length} arguments cannot become a While node; "${source}" was kept as a comment.`);
    return null;
  }

  const start: Expr = args.length >= 2 ? args[0] : { k: "num", v: "0" };
  const stop: Expr = args.length >= 2 ? args[1] : args[0];
  const step: Expr = args.length === 3 ? args[2] : { k: "num", v: "1" };
  const stepValue = step.k === "num" ? Number(step.v) : NaN;
  if (!Number.isFinite(stepValue) || stepValue === 0) {
    warn(`A counted loop with a computed step cannot become a While node; "${source}" was kept as a comment.`);
    return null;
  }
  const bump: Stmt = {
    k: "assign",
    name,
    value: { k: "bin", op: "+", a: { k: "var", name }, b: step },
  };

  return [
    { k: "declare", name, value: start },
    {
      k: "while",
      cond: {
        k: "bin",
        op: stepValue < 0 ? ">" : "<",
        a: { k: "var", name },
        b: stop,
      },
      // The counter is the loop variable, so the bump lives at the end of the
      // body — and a `continue` would jump over it. Repeating the bump in front
      // of each `continue` keeps every iteration moving, as the `for` did.
      body: [...bumpOnContinue(body, bump), bump],
    },
  ];
}

/** Put the loop step in front of every `continue` so none of them is skipped. */
function bumpOnContinue(body: Stmt[], bump: Stmt): Stmt[] {
  return body.flatMap((stmt): Stmt[] => {
    if (stmt.k === "continue") return [bump, stmt];
    if (stmt.k === "if") {
      return [
        {
          ...stmt,
          then: bumpOnContinue(stmt.then, bump),
          else: bumpOnContinue(stmt.else, bump),
        },
      ];
    }
    // A nested loop owns its own continues.
    return [stmt];
  });
}

/** `for item in items` → walk the list by index until `len(items)`. */
export function lowerListLoop(name: string, listName: string, body: Stmt[]): Stmt[] {
  // A loop variable of its own keeps nested loops from resetting each other's
  // position: `for noun in nouns: for verb in verbs:` gets two counters.
  const index = name === "index" || name === "position" ? `${name}_at` : `${name}_index`;
  const list: Expr = { k: "var", name: listName };

  return [
    { k: "declare", name: index, value: { k: "num", v: "0" } },
    {
      k: "while",
      cond: {
        k: "bin",
        op: "<",
        a: { k: "var", name: index },
        b: { k: "call", fn: "len", args: [list] },
      },
      body: [
        {
          k: "declare",
          name,
          value: { k: "index", obj: list, idx: { k: "var", name: index } },
        },
        // Bump before the body: a `continue` inside it still moves on, which is
        // what the original `for` did.
        {
          k: "assign",
          name: index,
          value: { k: "bin", op: "+", a: { k: "var", name: index }, b: { k: "num", v: "1" } },
        },
        ...body,
      ],
    },
  ];
}
