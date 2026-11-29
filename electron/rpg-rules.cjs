"use strict";

/**
 * A rules review for generated ILE RPG, for machines with no IBM i compiler.
 *
 * There is no open-source RPG compiler, so `Check syntax` cannot hand the file
 * to one. What it can do is read the file the way the compiler will: free-form
 * statements are opcode-led and semicolon-terminated, declarations live in a
 * section before the first statement of their scope, blocks are opened and
 * closed by opcodes, a subprocedure is `dcl-proc` → `dcl-pi` → declarations →
 * statements → `end-proc`, and a prototype has to agree with its interface.
 * That is enough to catch the mistakes a generator actually makes, and the
 * rules below are the ones this project's output is expected to obey.
 *
 * This is a review, not a compile: it cannot prove the program is legal, and
 * the panel says so. Every rule is exercised by `scripts/check-rpg-rules.ts`
 * with a failing sample, so no rule can rot into a no-op.
 */

/**
 * Rule catalogue. The message is what the panel shows, so it names the rule and
 * what to do about it rather than just the symptom.
 */
const RULES = {
  "RPG-001": "**free must be the first line and must start in column 1",
  "RPG-002": "free-form source contains a tab character",
  "RPG-003": "a reserved opcode or keyword is used as a name",
  "RPG-004": "a name is declared twice in the same scope",
  "RPG-005": "a declaration comes after the first statement of its scope",
  "RPG-006": "a structured block is not closed, or is closed by the wrong opcode",
  "RPG-007": "else or elseif is outside an if, or follows else",
  "RPG-008": "leave or iter is outside a do or for group",
  "RPG-009": "RPG spells the loop exits leave; and iter;, not break; and continue;",
  "RPG-010": "the procedure interface does not directly follow dcl-proc",
  "RPG-011": "return carries a value outside a procedure",
  "RPG-012": "a dcl-pr prototype disagrees with the dcl-pi of its procedure",
  "RPG-013": "an assignment targets a name that is not declared in scope",
  "RPG-014": "the for header is malformed or can never terminate",
  "RPG-015": "a text literal is not closed on its line",
  "RPG-016": "an unknown %built-in function is used",
  "RPG-017": "a built-in whose arguments are colon-separated is called with a comma",
  "RPG-018": "dsply has no operand",
  "RPG-019": "a program with subprocedures never sets *inlr on",
  "RPG-020": "a program with subprocedures does not ask for dftactgrp(*no)",
  "RPG-021": "a literal does not fit the declared type of its target",
  "RPG-022": "parentheses are unbalanced in a statement",
  "RPG-023": "a statement is not terminated by a semicolon",
  "RPG-024": "a call names a procedure that is neither declared nor prototyped",
  "RPG-025": "a module-level definition comes after a procedure",
  "RPG-026": "a source line is longer than 100 characters",
  "RPG-027": "ctl-opt is not the first statement of the member",
  "RPG-028": "a calculation comes after a subprocedure; procedures end the member",
};

/** Rules that describe a legal-but-risky file rather than an error. */
const WARNINGS = new Set(["RPG-016", "RPG-019", "RPG-020", "RPG-026"]);

/**
 * Opcodes, keywords and the names of the built-in functions the generator can
 * emit. A declaration using one of these is rejected by the compiler, and an
 * unknown `%name` is worth a warning even though this list cannot be complete.
 */
const RESERVED = new Set(
  (
    "begsr callp chain clear ctl-opt dcl-c dcl-ds dcl-f dcl-parm dcl-pi dcl-pr dcl-proc dcl-s dcl-subf " +
    "dou dow dsply else elseif end-do end-ds end-for end-if end-monitor end-pi end-pr end-proc end-select " +
    "enddo endfor endif endmon endsl endsr eval evalr exfmt exsr export for if in iter leave leavesr " +
    "monitor on-error other out read return select subf when write test reade readp readc setll setgt " +
    "chain delete update write unlock open close feod post"
  ).split(" "),
);

const BUILTINS = new Set(
  (
    "abs addr alloc bitand bitor bitxor char check checkr date dec decpos diff div editc editw elem eof " +
    "equal error fields float found graph int ints kds len lookup lower max min msg nullind occur open " +
    "parms parmnum realloc rem replace round scan scanrpl size sqrt shtdn split status str subarr subdt " +
    "subst time timestamp trim triml trimr ucs2 uns upper varchar xfoot xlate handler"
  ).split(" "),
);

/** Built-ins that separate their arguments with a colon, never a comma. */
const COLON_BUILTINS = new Set([
  "subst",
  "scan",
  "scanrpl",
  "replace",
  "rem",
  "diff",
  "lookup",
  "check",
  "checkr",
  "subarr",
  "subdt",
  "decpos",
  "bitand",
  "bitor",
  "bitxor",
  "editc",
  "editw",
  "xlate",
  "graph",
  "nullind",
  "parms",
  "parmnum",
  "elem",
  "kds",
]);

/** Words that may be followed by `(` without being a procedure call. */
const NOT_A_CALL = new Set([
  "if",
  "elseif",
  "dow",
  "dou",
  "for",
  "when",
  "dsply",
  "eval",
  "evalr",
  "callp",
  "select",
  "monitor",
  "on-error",
  "return",
  "dcl-s",
  "dcl-c",
  "dcl-ds",
  "dcl-f",
  "dcl-pi",
  "dcl-pr",
  "dcl-proc",
  "ctl-opt",
  "subst",
  "shtdn",
  "ink",
  "test",
]);

const typeKind = (type) => {
  const text = String(type).toLowerCase().replace(/\s+/g, "");
  if (/^(char|varchar|graph|ucs2)/.test(text)) return "text";
  if (/^(int|uns|packed|zoned|float|dec|bindec)/.test(text)) return "number";
  if (text === "ind" || text === "n") return "ind";
  return "other";
};

/** Split `name type` out of a parameter or subfield line. */
const parseDefinition = (text) => {
  const match = /^([A-Za-z_][A-Za-z0-9_]*)\s+([A-Za-z]+(?:\s*\([^)]*\))?)/.exec(text.trim());
  if (!match) return null;
  return { name: match[1], type: match[2].replace(/\s+/g, "") };
};

/** A statement's opcode, lowercased: the first word, ignoring a leading `*`. */
const opcodeOf = (text) => {
  const match = /^([A-Za-z*][A-Za-z0-9*-]*)/.exec(text);
  return (match?.[1] ?? "").toLowerCase();
};

/**
 * Review one RPG source file.
 *
 * Returns every issue with its rule id, 1-based line and message, plus whether
 * the file is error-free. Warnings do not fail the review, but they are still
 * reported because they are things a compiler would complain about too.
 */
function review(source) {
  const issues = [];
  const seen = new Set();
  const add = (rule, line, detail) => {
    // One issue per rule per line: the same line can look wrong twice.
    const key = `${rule}:${line}:${detail}`;
    if (seen.has(key)) return;
    seen.add(key);
    issues.push({
      rule,
      line,
      detail,
      message: RULES[rule] ?? rule,
      severity: WARNINGS.has(rule) ? "warning" : "error",
    });
  };

  const lines = String(source ?? "")
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/);

  // RPG-001: `**free` is a directive, not a statement, and it must be the very
  // first thing in the member.
  if (!/^\*\*free\b/.test(lines[0] ?? "")) {
    add("RPG-001", 1, "the file does not open with **free in column 1");
  } else if ((lines[0] ?? "").trim() !== "**free") {
    // `**free` may be followed by a comment, so only the leading token matters.
    if (!/^\*\*free(\s+\/\/.*)?$/.test(lines[0].trimEnd())) {
      add("RPG-001", 1, "unexpected text after **free");
    }
  }

  // RPG-002: tabs are legal in literals but not in source, and every editor that
  // shares this file treats a tab as a fixed-form column shift.
  for (let index = 0; index < lines.length; index += 1) {
    if (lines[index].includes("\t")) {
      add("RPG-002", index + 1, "a tab character is in the source");
    }
  }

  /* ---------------------------------------------------------------- */
  /* Lexing: strip comments, keep literals, split on top-level `;`.    */
  /* ---------------------------------------------------------------- */

  const statements = [];
  let buffer = "";
  let bufferLine = 0;
  let inString = false;

  for (let index = 1; index < lines.length; index += 1) {
    const raw = lines[index];
    if (raw.length > 100) {
      add("RPG-026", index + 1, `the line is ${raw.length} characters long`);
    }
    let text = "";
    let cursor = 0;
    while (cursor < raw.length) {
      const char = raw[cursor];
      if (inString) {
        if (char === "'") {
          if (raw[cursor + 1] === "'") {
            text += "''";
            cursor += 2;
            continue;
          }
          inString = false;
        }
        text += char;
        cursor += 1;
        continue;
      }
      if (char === "'") {
        inString = true;
        text += char;
        cursor += 1;
        continue;
      }
      if (char === "/" && raw[cursor + 1] === "/") break;
      text += char;
      cursor += 1;
    }
    if (inString) {
      add("RPG-015", index + 1, "the literal continues past the end of the line");
      inString = false;
    }
    for (const char of text) {
      if (char === ";") {
        const statement = buffer.replace(/\s+/g, " ").trim();
        if (statement) statements.push({ text: statement, line: bufferLine });
        buffer = "";
        continue;
      }
      if (!buffer.trim()) bufferLine = index + 1;
      buffer += char;
    }
  }
  if (buffer.trim()) {
    add("RPG-023", bufferLine, `"${buffer.trim().slice(0, 40)}" never ends with a semicolon`);
  }

  /* ---------------------------------------------------------------- */
  /* Walking: scopes, blocks, declarations, and the rules on them.     */
  /* ---------------------------------------------------------------- */

  const scopes = [{ name: "(program)", kind: "module", decls: new Map(), started: false, ret: "" }];
  const blocks = [];
  const procedures = new Map();
  const prototypes = new Map();
  /** The prototype whose parameters are being read, or null. */
  let readingPrototype = null;
  /** The procedure whose interface is being read, or null. */
  let readingInterface = null;
  let expectingInterface = false;
  let sawAnyStatement = false;
  let sawProcedure = false;
  let inlrLine = 0;
  let controlLine = 0;

  const scope = () => scopes[scopes.length - 1];
  const lookup = (name) => {
    for (let index = scopes.length - 1; index >= 0; index -= 1) {
      const hit = scopes[index].decls.get(name);
      if (hit) return hit;
    }
    return null;
  };
  const inLoop = () => blocks.some((block) => block.type === "dow" || block.type === "dou" || block.type === "for");
  const top = () => blocks[blocks.length - 1];

  for (const { text, line } of statements) {
    const opcode = opcodeOf(text);
    const isDeclaration = opcode.startsWith("dcl-") || opcode === "ctl-opt";

    // Parameters of a prototype or an interface are read verbatim.
    if (readingPrototype) {
      if (opcode === "end-pr") {
        blocks.pop();
        readingPrototype = null;
        continue;
      }
      const definition = parseDefinition(text);
      if (definition) readingPrototype.params.push(definition.type);
      else add("RPG-012", line, `"${text}" is not a parameter declaration`);
      continue;
    }
    if (readingInterface) {
      if (opcode === "end-pi") {
        blocks.pop();
        readingInterface = null;
        continue;
      }
      if (isDeclaration) {
        add("RPG-010", line, `"${opcode}" may not appear between dcl-pi and end-pi`);
        continue;
      }
      const definition = parseDefinition(text);
      if (!definition) {
        add("RPG-010", line, `"${text}" is not a parameter declaration`);
        continue;
      }
      if (scope().decls.has(definition.name)) {
        add("RPG-004", line, `parameter ${definition.name} is declared twice`);
      }
      scope().decls.set(definition.name, { type: definition.type, kind: "param", line });
      readingInterface.params.push(definition.type);
      continue;
    }

    // A procedure interface has to be the statement straight after dcl-proc.
    if (opcode !== "dcl-pi" && expectingInterface) {
      add("RPG-010", line, "dcl-proc is not followed by dcl-pi");
      expectingInterface = false;
    }

    switch (opcode) {
      case "ctl-opt": {
        if (sawAnyStatement) {
          add("RPG-027", line, "ctl-opt belongs before every other statement");
        }
        if (scope().kind !== "module") {
          add("RPG-027", line, "ctl-opt is only valid in the program's control section");
        }
        controlLine = line;
        sawAnyStatement = true;
        continue;
      }
      case "dcl-proc": {
        const match = /^dcl-proc\s+([A-Za-z_][A-Za-z0-9_]*)\s*(export)?\b/.exec(text);
        if (!match) {
          add("RPG-010", line, `"${text}" is not a dcl-proc statement`);
          break;
        }
        const name = match[1];
        if (RESERVED.has(name.toLowerCase())) {
          add("RPG-003", line, `the procedure name ${name} is a reserved word`);
        }
        if (procedures.has(name.toLowerCase())) {
          add("RPG-004", line, `procedure ${name} is defined twice`);
        }
        sawProcedure = true;
        const procedure = { name, ret: "", params: [], line };
        procedures.set(name.toLowerCase(), procedure);
        scopes.push({ name, kind: "proc", decls: new Map(), started: false, ret: "" });
        blocks.push({ type: "proc", line, name });
        expectingInterface = true;
        sawAnyStatement = true;
        continue;
      }
      case "dcl-pi": {
        if (scope().kind !== "proc") {
          add("RPG-010", line, "dcl-pi appears outside a procedure");
          continue;
        }
        const match = /^dcl-pi\s+\*n\s*(.*)$/i.exec(text);
        if (!match) {
          add("RPG-010", line, `"${text}" should be dcl-pi *n [type]`);
          continue;
        }
        expectingInterface = false;
        readingInterface = procedures.get(scope().name.toLowerCase());
        if (!readingInterface) {
          add("RPG-010", line, "dcl-pi is not inside a known procedure");
          continue;
        }
        readingInterface.ret = match[1].trim();
        scope().ret = readingInterface.ret;
        blocks.push({ type: "pi", line });
        continue;
      }
      case "dcl-pr": {
        if (scope().kind !== "module") {
          add("RPG-010", line, "a prototype belongs to the program, not to a procedure");
          continue;
        }
        const match = /^dcl-pr\s+([A-Za-z_][A-Za-z0-9_]*)\s*(.*)$/i.exec(text);
        if (!match) {
          add("RPG-012", line, `"${text}" is not a dcl-pr statement`);
          continue;
        }
        const prototype = { name: match[1], ret: match[2].trim(), params: [], line };
        if (prototypes.has(match[1].toLowerCase())) {
          add("RPG-004", line, `prototype ${match[1]} is declared twice`);
        }
        prototypes.set(match[1].toLowerCase(), prototype);
        blocks.push({ type: "pr", line });
        readingPrototype = prototype;
        continue;
      }
      case "dcl-s":
      case "dcl-c":
      case "dcl-ds": {
        const match = /^(dcl-[a-z]+)\s+([A-Za-z_][A-Za-z0-9_]*)\s*(.*)$/i.exec(text);
        if (!match) {
          add("RPG-004", line, `"${text}" does not declare a name`);
          continue;
        }
        const [, keyword, name, rest] = match;
        const current = scope();
        if (current.started) {
          add(
            "RPG-005",
            line,
            `${keyword} ${name} comes after a statement in the ${current.kind === "module" ? "program" : `procedure ${current.name}`}`,
          );
        }
        if (current.kind === "module" && sawProcedure) {
          add("RPG-025", line, `${keyword} ${name} is defined after a procedure`);
        }
        if (RESERVED.has(name.toLowerCase())) {
          add("RPG-003", line, `the name ${name} is a reserved word`);
        }
        if (current.decls.has(name)) {
          add("RPG-004", line, `${name} is declared twice in this scope`);
        }
        current.decls.set(name, { type: rest, kind: typeKind(rest), line });
        continue;
      }
      case "if":
      case "dow":
      case "dou":
      case "for":
      case "select":
      case "monitor": {
        const opened = opcode === "if" ? "if" : opcode;
        blocks.push({ type: opened, line, sawElse: false });
        scope().started = true;
        break;
      }
      case "elseif": {
        const currentBlock = top();
        if (!currentBlock || currentBlock.type !== "if") add("RPG-007", line, "elseif without a matching if");
        else if (currentBlock.sawElse) add("RPG-007", line, "elseif follows else");
        break;
      }
      case "else": {
        const currentBlock = top();
        if (!currentBlock || currentBlock.type !== "if") add("RPG-007", line, "else without a matching if");
        else if (currentBlock.sawElse) add("RPG-007", line, "a second else for the same if");
        else currentBlock.sawElse = true;
        break;
      }
      case "endif":
      case "enddo":
      case "endfor":
      case "end-select":
      case "end-monitor": {
        const expected = {
          endif: ["if"],
          enddo: ["dow", "dou"],
          endfor: ["for"],
          "end-select": ["select"],
          "end-monitor": ["monitor"],
        }[opcode];
        const currentBlock = top();
        if (!currentBlock || !expected.includes(currentBlock.type)) {
          add(
            "RPG-006",
            line,
            `${opcode} closes ${currentBlock ? `a ${currentBlock.type} opened on line ${currentBlock.line}` : "nothing"}`,
          );
        } else {
          blocks.pop();
        }
        break;
      }
      case "end-pi":
      case "end-pr": {
        // Reaching here means no interface or prototype was being read, so the
        // opcode closes nothing.
        if (top()?.type === (opcode === "end-pi" ? "pi" : "pr")) blocks.pop();
        else add("RPG-006", line, `${opcode} closes nothing`);
        break;
      }
      case "end-proc": {
        const currentBlock = top();
        if (!currentBlock || currentBlock.type !== "proc") {
          add("RPG-006", line, "end-proc closes a block that is not a procedure");
        } else {
          blocks.pop();
        }
        if (scopes.length > 1) scopes.pop();
        break;
      }
      case "leave":
      case "iter": {
        if (!inLoop()) add("RPG-008", line, `${opcode} is outside a loop`);
        break;
      }
      case "break":
      case "continue": {
        add("RPG-009", line, `"${opcode};" should be "${opcode === "break" ? "leave" : "iter"};"`);
        break;
      }
      default:
        break;
    }

    if (opcode === "end-proc" || opcode === "enddo" || opcode === "endfor" || opcode === "endif") {
      // Closing statements are not the first statement of anything.
    } else if (!isDeclaration) {
      scope().started = true;
    }
    if (!isDeclaration) sawAnyStatement = true;

    // RPG keeps the calculations above the subprocedures: a dcl-proc is where the
    // program's executable statements stop and the procedures begin.
    if (!isDeclaration && scope().kind === "module" && sawProcedure && !/^end/.test(opcode)) {
      add("RPG-028", line, "the calculations belong above the first dcl-proc");
    }

    // Remaining rules only make sense on a statement inside a scope body.
    if (isDeclaration) continue;

    if (/^\*inlr\s*=\s*\*on$/i.test(text)) {
      inlrLine = line;
      continue;
    }

    const returnMatch = /^return\b\s*(.*)$/i.exec(text);
    if (returnMatch) {
      const value = returnMatch[1].trim();
      if (value && scope().kind !== "proc") {
        add("RPG-011", line, "return in the program's calculations cannot carry a value");
      }
      continue;
    }

    const display = /^dsply\b\s*(.*)$/i.exec(text);
    if (display) {
      const operand = display[1].trim();
      if (!operand || operand === "()") add("RPG-018", line, "dsply has nothing to display");
    }

    const assignment = /^([A-Za-z_][A-Za-z0-9_]*)\s*(=|\+=|-=|\*=|\/=|%=)\s*(.+)$/.exec(text);
    if (assignment) {
      const [, name, operator, value] = assignment;
      const declared = lookup(name);
      if (!declared) {
        add("RPG-013", line, `${name} is not declared in this scope`);
      } else if (operator === "=") {
        const trimmed = value.trim();
        const literal = /^'(?:[^']|'')*'$/.test(trimmed)
          ? "text"
          : /^-?\d+(?:\.\d+)?$/.test(trimmed)
            ? "number"
            : /^\*(on|off)$/i.test(trimmed)
              ? "ind"
              : null;
        if (literal && declared.kind !== "other" && declared.kind !== literal) {
          add("RPG-021", line, `a ${literal} literal is assigned to ${name}, declared ${declared.type}`);
        }
      }
      continue;
    }

    const forMatch = /^for\s+([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.+)$/i.exec(text);
    if (forMatch) {
      const [, name, rest] = forMatch;
      const declared = lookup(name);
      if (!declared) add("RPG-014", line, `the for index ${name} is not declared`);
      else if (declared.kind !== "number") {
        add("RPG-014", line, `the for index ${name} is declared ${declared.type}, which is not numeric`);
      }
      const bySplit = rest.split(/\s+by\s+/i);
      const afterBy = bySplit[bySplit.length - 1];
      const limit = /\s+(to|downto)\s+(.+)$/i.exec(afterBy);
      if (!limit) add("RPG-014", line, "the for header has no to or downto limit");
      const step = bySplit.length > 1 ? afterBy.split(/\s+/)[0] : null;
      if (step !== null && /^-?\d+$/.test(step.replace(/^\+/, "")) && Number(step) === 0) {
        add("RPG-014", line, "the for step is zero, so the loop never ends");
      }
      if (limit && step !== null && /^-\d+$/.test(step.replace(/^\+/, "")) && limit[1].toLowerCase() === "to") {
        add("RPG-014", line, `a negative BY needs DOWNTO, not TO (${step})`);
      }
    }

    // Built-ins: unknown names warn, and the colon-separated ones must not be
    // written with commas.
    for (const match of text.matchAll(/%([A-Za-z][A-Za-z0-9]*)/g)) {
      if (!BUILTINS.has(match[1].toLowerCase())) {
        add("RPG-016", line, `%${match[1]} is not a built-in this review knows`);
      }
    }
    for (const name of COLON_BUILTINS) {
      const call = new RegExp(`%${name}\\s*\\(([^()]*)\\)`, "i").exec(text);
      if (call && call[1].includes(",") && !call[1].includes(":")) {
        add("RPG-017", line, `%${name} separates its arguments with a colon`);
      }
    }

    // A procedure call has to name a procedure this file declares or prototypes.
    for (const match of text.matchAll(/(^|[^%\w.])([A-Za-z_][A-Za-z0-9_]*)\s*\(/g)) {
      const name = match[2].toLowerCase();
      if (NOT_A_CALL.has(name) || BUILTINS.has(name)) continue;
      if (procedures.has(name) || prototypes.has(name)) continue;
      add("RPG-024", line, `${match[2]}() is not declared or prototyped in this member`);
    }

    const depth = ["(", ")"].reduce((balanced, parenthesis) => {
      const count = [...text].filter((char) => char === parenthesis).length;
      return parenthesis === "(" ? balanced + count : balanced - count;
    }, 0);
    if (depth !== 0) add("RPG-022", line, "the parentheses in this statement do not match");
  }

  // RPG-006: anything still open at the end of the file was never closed.
  for (const block of blocks) {
    add("RPG-006", block.line, `this ${block.type} is never closed`);
  }

  // RPG-012: a prototype and its interface must describe the same procedure.
  for (const prototype of prototypes.values()) {
    const procedure = procedures.get(prototype.name.toLowerCase());
    if (!procedure) continue;
    const normalise = (type) => String(type).toLowerCase().replace(/\s+/g, "");
    if (normalise(prototype.ret) !== normalise(procedure.ret)) {
      add(
        "RPG-012",
        prototype.line,
        `prototype ${prototype.name} returns "${prototype.ret || "nothing"}" but its interface returns "${procedure.ret || "nothing"}"`,
      );
    }
    if (prototype.params.length !== procedure.params.length) {
      add(
        "RPG-012",
        prototype.line,
        `prototype ${prototype.name} has ${prototype.params.length} parameter(s) but its interface has ${procedure.params.length}`,
      );
    } else {
      procedure.params.forEach((type, index) => {
        if (normalise(type) !== normalise(prototype.params[index])) {
          add(
            "RPG-012",
            prototype.line,
            `parameter ${index + 1} of ${prototype.name} is ${prototype.params[index]} in the prototype but ${type} in the interface`,
          );
        }
      });
    }
  }

  // RPG-019 and RPG-020: this generator writes programs, not modules, so the
  // activation group and the LR indicator are part of the contract.
  if (procedures.size > 0) {
    if (!controlLine) {
      add("RPG-020", 1, "the program has subprocedures but no ctl-opt dftactgrp(*no)");
    }
    if (!inlrLine) {
      add("RPG-019", 1, "the program has subprocedures but never sets *inlr on");
    }
  }

  const errors = issues.filter((issue) => issue.severity === "error").length;
  return {
    ok: errors === 0,
    issues,
    errors,
    warnings: issues.length - errors,
    rulesChecked: Object.keys(RULES).length,
  };
}

/** Render issues the way a compiler would, for the panel's output area. */
function formatIssues(issues) {
  return issues
    .map((issue) => `main.rpgle:${issue.line}: ${issue.severity} ${issue.rule}: ${issue.message}`)
    .join("\n");
}

module.exports = { RULES, review, formatIssues };
