import type { BlueprintEdge, BlueprintNode } from "../model/types";
import { CLikeGenerator } from "./clike";

/**
 * Ruby 3.
 *
 * Ruby is dynamic like Python, so the graph's values map almost one to one:
 * arrays are lists, hashes are records, `nil` is `None`, and `%` already keeps
 * the sign of the divisor the way Python does. Blocks end with `end`, strings
 * expand `#{}`, and every function is a `def`.
 *
 * `studio_show` formats lists and hashes the way Python prints them; it is only
 * written when a Print node needs it. A function that falls off its end returns
 * nil, so no default return is invented.
 */

const escapeRuby = (text: string) =>
  text
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/#\{/g, "\\#{");

const STUDIO_SHOW = [
  "def studio_show(value)",
  "  case value",
  '  when Array then "[" + value.map { |item| studio_show(item) }.join(", ") + "]"',
  '  when Hash then "{" + value.map { |key, item| "\'#{key}\': #{studio_show(item)}" }.join(", ") + "}"',
  '  when String then "\'#{value}\'"',
  '  when nil then "None"',
  "  else value.to_s",
  "  end",
  "end",
].join("\n");

export const makeRuby = (nodes: BlueprintNode[], edges: BlueprintEdge[]) =>
  new CLikeGenerator(nodes, edges, {
    id: "ruby",
    label: "Ruby",
    indentUnit: "  ",
    litString: (raw) => `"${escapeRuby(raw)}"`,
    litList: (raw) => {
      const items = raw
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean);
      return `[${items.join(", ")}]`;
    },
    binOp: (op, a, b) => `(${a} ${op} ${b})`,
    unaryOp: (op, a) => (op === "not" ? `(!${a})` : `(-${a})`),
    lengthExpr: (arg, type) =>
      type === "list" || type === "object" ? `${arg}.length` : `${arg}.length`,
    concatExpr: (a, b) => `(${a} + ${b})`,
    stmtDeclare: (name, v) => `${name} = ${v}`,
    stmtAssign: (name, v) => `${name} = ${v}`,
    stmtAugment: (name, op, v) => `${name} ${op}= ${v}`,
    varRef: (name) => name,
    stmtPrint: (v, t) =>
      t === "list" || t === "object" ? `puts studio_show(${v})` : `puts ${v}`,
    ifHeader: (c) => `if ${c}`,
    elseHeader: "else",
    whileHeader: (c) => `while ${c}`,
    forEachHeader: (target, iterable) => `${iterable}.each do |${target}|`,
    countedHeader: (name, from, to, step) =>
      step.trim().startsWith("-")
        ? `${from}.step((${to}) + 1, ${step}) do |${name}|`
        : `${from}.step((${to}) - 1, ${step}) do |${name}|`,
    funcHeader: (name, _ret, params) => `def ${name}(${params})`,
    paramType: () => "",
    paramDecl: (_type, name) => name,
    closeBlock: "end",
    semi: "",
    emptyBlock: "nil",
    nullLiteral: "nil",
    objectLiteral: (entries) =>
      `{ ${entries.map((entry) => `${JSON.stringify(entry.key)} => ${entry.value}`).join(", ")} }`,
    stmtRaise: (value) => `raise ${value}`,
    setItem: (container, index, value) => `${container}[${index}] = ${value}`,
    setProp: (object, name, value) => `${object}[${JSON.stringify(name)}] = ${value}`,
    stmtComment: (text) => text.split("\n").map((line) => `# ${line}`).join("\n"),
    stmtReturn: (value) => (value ? `return ${value}` : "return"),
    stmtBreak: "break",
    stmtContinue: "next",
    tryHeader: "begin",
    catchHeader: (_type, name) => `rescue => ${name || "error"}`,
    finallyHeader: "ensure",
    catchAll: "rescue StandardError => error",
    fallThroughReturn: false,
    defaultReturn: (type) =>
      type === "string" ? 'return ""' : type === "list" ? "return []" : "return 0",
    wrap: (main, funcs, info) => {
      const body = [...main, ...funcs].join("\n");
      const lines = ["#!/usr/bin/env ruby", ""];
      if (info.directives.length) lines.push(...info.directives, "");
      if (info.imports.size) {
        lines.push(...[...info.imports].sort().map((name) => `require "${name}"`), "");
      }
      if (body.includes("studio_show(")) lines.push(STUDIO_SHOW, "");
      if (funcs.length) lines.push(...funcs, "");
      lines.push(...main);
      while (lines.length && lines[lines.length - 1] === "") lines.pop();
      return `${lines.join("\n")}\n`;
    },
  });
