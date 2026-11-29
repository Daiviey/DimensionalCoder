import {
  BaseGenerator,
  type BlockKind,
  type FunctionParam,
  type ObjectEntry,
} from "./base";
import type { LanguageId, PortType } from "../model/types";

/** Words Lua reserves, so a user-typed name that collides gets an underscore. */
const LUA_KEYWORDS = new Set([
  "and", "break", "do", "else", "elseif", "end", "false", "for", "function", "goto",
  "if", "in", "local", "nil", "not", "or", "repeat", "return", "then", "true",
  "until", "while",
]);

/** A text value as a Lua double-quoted string, escapes included. */
function luaString(text: string): string {
  return `"${text
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/\r/g, "\\r")
    .replace(/\n/g, "\\n")
    .replace(/\t/g, "\\t")
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f]/g, (char) => `\\${char.charCodeAt(0)}`)}"`;
}

/**
 * Lua 5.4, emitted so one graph runs the same as it does in Python.
 *
 * The differences that matter are all in the language, not the graph: tables are
 * 1-based, `#` counts them, `..` joins text and `pcall` is how an error is
 * caught. Indexes coming from the canvas are 0-based, so list access adds one
 * and `list.indexOf` takes one off again; the numbers a program prints are the
 * same as Python's.
 */
export class LuaGenerator extends BaseGenerator {
  id: LanguageId = "lua";
  label = "Lua";
  protected indentUnit = "    ";

  /** Whether a printed value needs the Python-style formatter. */
  private printsValue = false;
  /** Set while a Try body runs inside `pcall`, where `break` cannot work. */
  private inProtectedCall = false;
  /**
   * A `goto` needs its label to be visible, and a label cannot sit inside the
   * scope of a local the jump passes. When the graph has a Continue node, loop
   * bodies are wrapped in `do … end` so the label after them is outside the
   * scope of anything the body declared.
   */
  private hasContinue = false;

  protected resetTargetState(): void {
    this.printsValue = false;
    this.inProtectedCall = false;
    this.hasContinue = this.nodes.some(
      (node) => String(node.data.definitionId ?? "") === "flow.continue",
    );
  }

  protected reservedNames(): ReadonlySet<string> {
    return LUA_KEYWORDS;
  }

  protected litNumber(raw: string): string {
    const text = raw.trim();
    if (!text) return "0";
    if (Number.isNaN(Number(text))) {
      this.warn(`"${raw}" is not a Lua number; 0 was used instead.`);
      return "0";
    }
    return text;
  }
  protected litString(raw: string): string {
    return luaString(raw);
  }
  protected litBool(raw: string): string {
    return raw.trim().toLowerCase() === "true" ? "true" : "false";
  }
  protected litList(raw: string): string {
    const items = raw
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
    return `{${items.join(", ")}}`;
  }
  protected litNull(): string {
    return "nil";
  }

  protected binOp(op: string, a: string, b: string): string {
    // Lua's `/` is the same real division Python's is, but a zero divisor gives
    // inf instead of an error; the helper keeps the graph's meaning.
    if (op === "/") return `dc_div(${a}, ${b})`;
    const written = op === "!=" ? "~=" : op;
    return `(${a} ${written} ${b})`;
  }
  protected unaryOp(op: string, a: string): string {
    return op === "not" ? `(not ${a})` : `(-${a})`;
  }
  protected callExpr(fn: string, args: string[]): string {
    const name = fn
      .split(".")
      .map((piece) => this.identifier(piece))
      .join(".");
    return `${name}(${args.join(", ")})`;
  }
  protected lengthExpr(arg: string, _type: PortType): string {
    return `#(${arg})`;
  }
  protected concatExpr(a: string, b: string): string {
    return `(${a} .. ${b})`;
  }
  protected varRef(name: string): string {
    return this.identifier(name);
  }

  protected objectLiteral(entries: ObjectEntry[]): string {
    const fields = entries.map(
      (entry) => `[${luaString(entry.key)}] = ${entry.value}`,
    );
    return `{${fields.join(", ")}}`;
  }

  protected stmtDeclare(name: string, value: string): string {
    return `local ${this.identifier(name)} = ${value}`;
  }
  protected stmtAssign(name: string, value: string): string {
    return `${this.identifier(name)} = ${value}`;
  }
  protected stmtAugment(name: string, op: string, value: string): string {
    const id = this.identifier(name);
    // `+=` on text joins it in Python; Lua needs the concatenation operator.
    if (op === "+" && this.varTypes.get(name) === "string") {
      return `${id} = ${id} .. ${value}`;
    }
    return `${id} = ${this.binOp(op, id, value)}`;
  }
  protected stmtSetItem(
    container: string,
    index: string,
    value: string,
    type: PortType,
  ): string {
    // The canvas counts from 0 and a Lua table counts from 1.
    return type === "list"
      ? `${container}[(${index}) + 1] = ${value}`
      : `${container}[${index}] = ${value}`;
  }
  protected stmtSetProp(object: string, name: string, value: string): string {
    return `${object}.${this.identifier(name)} = ${value}`;
  }
  protected stmtPrint(value: string, type: PortType): string {
    if (type === "list" || type === "object") {
      this.printsValue = true;
      return `print(dc_show(${value}))`;
    }
    return `print(${value})`;
  }
  protected stmtComment(text: string): string {
    return text
      .split("\n")
      .map((line) => `-- ${line}`)
      .join("\n");
  }
  protected stmtReturn(value: string): string {
    return value ? `return ${value}` : "return";
  }
  protected stmtExpr(value: string): string {
    // A bare name is not a statement in Lua, so the value is discarded instead.
    return `local _ = ${value}`;
  }
  protected stmtRaise(value: string, cause: string): string {
    if (cause) {
      this.warn(
        "Lua has no `raise … from …`; the Cause value was dropped and the value alone is raised.",
      );
    }
    if (!value) return "error()";
    return `error(${value})`;
  }
  protected stmtBreak(): string {
    if (this.inProtectedCall) {
      this.warn(
        "A Break inside a Try body cannot leave a Lua `pcall`; move it outside the Try.",
      );
    }
    return "break";
  }
  protected stmtContinue(): string {
    // Lua has no continue statement; a jump to the label at the end of the loop
    // body is the same thing.
    return "goto continue";
  }

  /** Closes a loop, adding the label a `goto continue` jumps to. */
  protected closeBlockFor(kind: BlockKind): string {
    if ((kind === "while" || kind === "foreach") && this.hasContinue) {
      return `end\n${this.indentUnit}::continue::\nend`;
    }
    return this.closeBlock();
  }

  protected ifHeader(cond: string): string {
    return `if ${cond} then`;
  }
  protected elseHeader(): string {
    return "else";
  }
  protected whileHeader(cond: string): string {
    // The extra block keeps the loop body's locals out of the label's scope.
    return this.hasContinue
      ? `while ${cond} do\n${this.indentUnit}do`
      : `while ${cond} do`;
  }
  protected funcHeader(
    name: string,
    _ret: PortType | "void",
    params: FunctionParam[],
  ): string {
    const args = params.map((param) => this.identifier(param.name)).join(", ");
    return `local function ${this.identifier(name)}(${args})`;
  }
  protected emptyBlockStatement(): string {
    return "-- nothing";
  }
  protected closeBlock(): string {
    return "end";
  }
  protected fallThroughReturn(): boolean {
    // Falling off the end of a Lua function returns nothing at all.
    return false;
  }

  /**
   * `for` in Lua: `ipairs` for a table, or a numeric for when the header is a
   * counted `range(…)`. Python's range excludes its upper bound and Lua's for
   * includes it, so the bound is adjusted by one.
   */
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
      const step = range.step.trim() === "1" ? "" : `, ${range.step}`;
      return `for ${this.identifier(range.name)} = ${range.from}, ${bound}${step} do`;
    }
    if (!target || !iterable) return null;
    const loop = `for _, ${this.identifier(target)} in ipairs(${iterable}) do`;
    return this.hasContinue ? `${loop}\n${this.indentUnit}do` : loop;
  }

  protected withHeader(_header: string): string | null {
    return null;
  }

  /**
   * Try/Catch through `pcall`, which is how Lua runs code that may fail. The
   * body sits in a function so the call can catch its error, so a `return` in
   * the body is turned into a captured value that the code after the Try hands
   * back — the surrounding function still returns what the graph said.
   */
  protected tryBlock(
    nodeId: string,
    depth: number,
    lines: string[],
    visited: Set<string>,
  ): { next: string | undefined } | null {
    const node = this.nodeMap.get(nodeId);
    if (!node) return null;
    const id = this.blockId();
    const bodyStart = this.execTargets(nodeId, "execOutBody")[0];
    const catchStart = this.execTargets(nodeId, "execOutCatch")[0];
    const finallyStart = this.execTargets(nodeId, "execOutFinally")[0];
    const raw = String(node.data.errorName ?? "").trim();
    const name = this.identifier(raw || "error");
    const ok = `__ok${id}`;
    const err = `__err${id}`;
    const out = `__out${id}`;
    const done = `__done${id}`;
    const typed = this.functionReturn !== "void";

    if (typed) this.emitLines(lines, depth, `local ${out}, ${done}`);
    this.emitLines(lines, depth, `local ${ok}, ${err} = pcall(function()`);
    const outer = this.returnOverride;
    const wasProtected = this.inProtectedCall;
    this.inProtectedCall = true;
    this.returnOverride = (value) => {
      if (!typed) return "return";
      return value ? `${out} = ${value}\n${done} = true\nreturn` : `${done} = true\nreturn`;
    };
    // Every branch stops at the Try's After pin: the statement that follows the
    // Try is also reachable from the last node of each branch, so without this
    // stop it would be written inside the handler as well as after it.
    const after = this.execTargets(nodeId, "execOut")[0];
    const stop = after ? new Set([after]) : undefined;
    this.emitBlock(bodyStart, depth + 1, lines, visited, false, stop);
    this.returnOverride = outer;
    this.inProtectedCall = wasProtected;
    this.emitLines(lines, depth, "end)");
    if (typed) this.emitLines(lines, depth, `if ${done} then return ${out} end`);

    if (catchStart) {
      this.emitLines(lines, depth, `if not ${ok} then`);
      this.emitLines(lines, depth + 1, `local ${name} = ${err}`);
      this.emitBlock(catchStart, depth + 1, lines, visited, false, stop);
      this.emitLines(lines, depth, "end");
    }
    if (finallyStart) {
      this.emitBlock(finallyStart, depth, lines, visited, false, stop);
    }
    if (!catchStart) {
      // Nothing caught it, so the error keeps travelling as Python's would.
      this.emitLines(lines, depth, `if not ${ok} then error(${err}) end`);
    }
    return { next: this.execTargets(nodeId, "execOut")[0] };
  }

  /**
   * An Import node is Python text (`import math`), while Lua loads a module with
   * `require`. A line that is already Lua is copied as written.
   */
  protected collectImport(text: string): void {
    const body = text.trim();
    if (!body) return;
    if (/^(local\s+\w+\s*=\s*)?require\s*\(/.test(body) || body.startsWith("--")) {
      if (!this.directives.includes(body)) this.directives.push(body);
      return;
    }
    const match = /^import\s+([A-Za-z_][\w.]*)(?:\s+as\s+([A-Za-z_]\w*))?$/.exec(body);
    if (!match) {
      this.warn(`Lua has no equivalent for "${body}"; the Import node was left out of the file.`);
      return;
    }
    const module = match[1];
    const local = match[2] ?? module.split(".").pop();
    const line = `local ${this.identifier(String(local))} = require(${luaString(module)})`;
    if (!this.directives.includes(line)) this.directives.push(line);
  }

  /**
   * Helpers the generated program needs, in the order they are written.
   *
   * A helper is written when a node asked for it — and also when the finished
   * body calls it by name, which is how an imported `dc_sum(x)` or a `Raw Code`
   * node using a helper still gets its definition instead of a dangling call.
   */
  private helperLines(body = ""): string[] {
    const used = this.usedBuiltins;
    const parts: string[] = [];
    const add = (text: string) => parts.push(text);
    const wants = (name: string, builtin?: string) =>
      body.includes(`${name}(`) || (builtin ? used.has(builtin) : false);

    if (this.printsValue || wants("dc_show")) {
      add(`local function dc_show(value)
    if type(value) == "table" then
        local items = {}
        for i = 1, #value do items[i] = dc_show(value[i]) end
        return "[" .. table.concat(items, ", ") .. "]"
    end
    if type(value) == "string" then return "'" .. value .. "'" end
    if value == nil then return "None" end
    return tostring(value)
end`);
    }
    if (wants("dc_choose", "logic.ternary")) {
      add(`local function dc_choose(condition, yes, no)
    if condition then return yes end
    return no
end`);
    }
    if (wants("dc_trim", "str.trim")) {
      add(`local function dc_trim(text)
    local trimmed = string.gsub(text, "^%s+", "")
    trimmed = string.gsub(trimmed, "%s+$", "")
    return trimmed
end`);
    }
    if (wants("dc_replace", "str.replace")) {
      add(`local function dc_replace(text, from, to)
    if from == "" then return text end
    local out, at = "", 1
    while true do
        local start, stop = string.find(text, from, at, true)
        if not start then break end
        out = out .. string.sub(text, at, start - 1) .. to
        at = stop + 1
    end
    return out .. string.sub(text, at)
end`);
    }
    if (wants("dc_split", "str.split")) {
      add(`local function dc_split(text, separator)
    local items = {}
    if separator == "" then
        items[1] = text
        return items
    end
    local at = 1
    while true do
        local start, stop = string.find(text, separator, at, true)
        if not start then
            items[#items + 1] = string.sub(text, at)
            break
        end
        items[#items + 1] = string.sub(text, at, start - 1)
        at = stop + 1
    end
    return items
end`);
    }
    if (wants("dc_join", "str.join")) {
      add(`local function dc_join(items, separator)
    return table.concat(items, separator)
end`);
    }
    if (wants("dc_repeat", "str.repeat")) {
      add(`local function dc_repeat(text, count)
    local out = ""
    for _ = 1, count do out = out .. text end
    return out
end`);
    }
    if (wants("dc_sum", "list.sum")) {
      add(`local function dc_sum(list)
    local total = 0
    for _, value in ipairs(list) do total = total + value end
    return total
end`);
    }
    if (wants("dc_index", "list.indexOf") || used.has("list.contains")) {
      add(`local function dc_index(list, value)
    for i = 1, #list do
        if list[i] == value then return i - 1 end
    end
    return -1
end`);
    }
    if (wants("dc_append", "list.append")) {
      add(`local function dc_append(list, value)
    local out = {}
    for i = 1, #list do out[i] = list[i] end
    out[#out + 1] = value
    return out
end`);
    }
    if (wants("dc_sort", "list.sort")) {
      add(`local function dc_sort(list)
    local out = {}
    for i = 1, #list do out[i] = list[i] end
    table.sort(out)
    return out
end`);
    }
    if (wants("dc_reverse", "list.reverse")) {
      add(`local function dc_reverse(list)
    local out = {}
    for i = #list, 1, -1 do out[#out + 1] = list[i] end
    return out
end`);
    }
    if (wants("dc_slice", "list.slice")) {
      add(`local function dc_slice(list, from, to)
    local out = {}
    for i = from, to - 1 do out[#out + 1] = list[i + 1] end
    return out
end`);
    }
    if (wants("dc_slice_from", "list.sliceFrom")) {
      add(`local function dc_slice_from(list, from)
    local out = {}
    for i = from + 1, #list do out[#out + 1] = list[i] end
    return out
end`);
    }
    if (wants("dc_slice_to", "list.sliceTo")) {
      add(`local function dc_slice_to(list, to)
    local out = {}
    for i = 1, to do out[#out + 1] = list[i] end
    return out
end`);
    }
    if (wants("dc_concat", "list.concat")) {
      add(`local function dc_concat(first, second)
    local out = {}
    for i = 1, #first do out[#out + 1] = first[i] end
    for i = 1, #second do out[#out + 1] = second[i] end
    return out
end`);
    }
    if (this.usesDivision() || wants("dc_div")) {
      add(`local function dc_div(a, b)
    if b == 0 then error("division by zero") end
    return a / b
end`);
    }
    return parts;
  }

  /** Whether any expression divides, so the guarded helper is written. */
  private usesDivision(): boolean {
    return this.nodes.some((node) => {
      const op = String(node.data.op ?? "");
      const def = String(node.data.definitionId ?? "");
      return op === "/" && (def === "math.div" || def === "var.augment");
    });
  }

  protected wrap(mainLines: string[], funcLines: string[]): string {
    const helpers = this.helperLines([...funcLines, ...mainLines].join("\n"));
    const lines = ["-- Generated by DimensionalCoder."];
    if (this.directives.length) lines.push("", ...this.directives);
    if (helpers.length) lines.push("", ...helpers.flatMap((text) => [text, ""]));
    if (funcLines.length) lines.push(...funcLines, "");
    lines.push(...mainLines);
    while (lines.length && lines[lines.length - 1] === "") lines.pop();
    return lines.join("\n") + "\n";
  }
}
