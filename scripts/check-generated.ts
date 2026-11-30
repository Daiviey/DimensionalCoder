/**
 * Generated-code invariants for every target.
 *
 * `check:presets` proves a graph generates without warnings. This check guards
 * the failures that warnings cannot see: an empty file, a missing entry point,
 * a helper that is called but never written, and a target with no tour.
 */
import { generateCode, LANGUAGE_ORDER } from "../src/codegen";
import { PRESETS } from "../src/model/presets";
import { getDefinition } from "../src/model/registry";
import { LANGUAGE_TOURS } from "../src/model/tours";
import type { BlueprintEdge, BlueprintNode, LanguageId } from "../src/model/types";

/** A helper that must be defined whenever the generated code calls it. */
const HELPERS: Partial<Record<LanguageId, [call: string, definition: string][]>> = {
  bash: [
    ["studio_trim(", "studio_trim() {"],
    ["studio_upper(", "studio_upper() {"],
    ["studio_lower(", "studio_lower() {"],
    ["studio_replace(", "studio_replace() {"],
    ["studio_contains ", "studio_contains() {"],
    ["studio_starts ", "studio_starts() {"],
    ["studio_ends ", "studio_ends() {"],
    ["studio_index(", "studio_index() {"],
    ["studio_char(", "studio_char() {"],
    ["studio_sub(", "studio_sub() {"],
  ],
  c: [
    ["studioMod(", "long long studioMod("],
    ["studioConcat(", "char *studioConcat("],
  ],
  cilk: [
    ["studioMod(", "long long studioMod("],
    ["studioConcat(", "char *studioConcat("],
  ],
  zig: [
    ["studioMod(", "fn studioMod("],
    ["studioConcat(", "fn studioConcat("],
  ],
  // These targets write a helper only when the body calls it, so the pair below
  // is also the proof that the trigger and the definition agree.
  cpp: [
    ["studio_item(", "std::string studio_item("],
    ["studio_list(", "std::string studio_list("],
    ["studio_append(", "std::vector<T> studio_append("],
    ["studio_sort(", "std::vector<T> studio_sort("],
    ["studio_reverse(", "std::vector<T> studio_reverse("],
    ["studio_concat(", "std::vector<T> studio_concat("],
    ["studio_sum(", "T studio_sum("],
    ["studio_index_of(", "long long studio_index_of("],
    ["studio_upper(", "inline std::string studio_upper("],
    ["studio_lower(", "inline std::string studio_lower("],
    ["studio_trim(", "inline std::string studio_trim("],
    ["studio_replace(", "inline std::string studio_replace("],
    ["studio_ends_with(", "inline bool studio_ends_with("],
    ["studio_to_int(", "inline long long studio_to_int("],
    ["studio_map_text(", "inline std::string studio_map_text("],
    ["studio_div(", "inline long long studio_div("],
    ["studio_mod(", "inline long long studio_mod("],
    ["studio_repeat(", "inline std::string studio_repeat("],
    ["studio_read_line(", "inline std::string studio_read_line("],
    ["studio_split(", "inline std::vector<std::string> studio_split("],
    ["studio_join(", "inline std::string studio_join("],
    ["studio_char_code(", "inline long long studio_char_code("],
    ["studio_finally_guard ", "struct studio_finally_guard {"],
  ],
  java: [
    ["studioAppend(", "static List<Long> studioAppend("],
    ["studioSort(", "static List<Long> studioSort("],
    ["studioReverse(", "static List<Long> studioReverse("],
    ["studioSum(", "static long studioSum("],
    ["studioConcat(", "static List<Long> studioConcat("],
    ["studioIndexOf(", "static long studioIndexOf("],
    ["studioToInt(", "static long studioToInt("],
    ["studioMap(", "static Map<String, String> studioMap("],
    ["studioList(", "static String studioList("],
    ["studioRepeat(", "static String studioRepeat("],
    ["studioReadLine(", "static String studioReadLine("],
  ],
  csharp: [
    ["StudioAppend(", "static List<int> StudioAppend("],
    ["StudioSort(", "static List<int> StudioSort("],
    ["StudioReverse(", "static List<int> StudioReverse("],
    ["StudioSum(", "static int StudioSum("],
    ["StudioConcat(", "static List<int> StudioConcat("],
    ["StudioToLong(", "static long StudioToLong("],
    ["StudioMapText(", "static string StudioMapText("],
    ["StudioList(", "static string StudioList<T>("],
    ["StudioRepeat(", "static string StudioRepeat("],
  ],
  go: [
    ["studioList(", "func studioList[T any]("],
    ["studioContains(", "func studioContains("],
    ["studioSum(", "func studioSum("],
    ["studioIndexOf(", "func studioIndexOf("],
    ["studioReverse(", "func studioReverse("],
    ["studioChoose(", "func studioChoose[T any]("],
    ["studioToInt(", "func studioToInt("],
    ["studioSort(", "func studioSort("],
    ["studioReadLine(", "func studioReadLine("],
  ],
  rust: [
    ["studio_list(", "fn studio_list<T: StudioText>("],
    ["studio_panic_text(", "fn studio_panic_text("],
    ["studio_map(", "fn studio_map("],
  ],
  asm: [
    ["call __print_int", "__print_int:"],
    ["call __write", "__write:"],
    ["call __pow", "__pow:"],
  ],
  pascal: [
    ["StudioNum(", "function StudioNum("],
    ["StudioMod(", "function StudioMod("],
  ],
  ruby: [["studio_show(", "def studio_show("]],
  dart: [
    ["studioShow(", "studioShow("],
    ["studioMod(", "studioMod("],
    ["void main()", "void main() {"],
  ],
  powershell: [
    ["StudioShow(", "function StudioShow"],
    ["StudioMod(", "function StudioMod"],
  ],
  swift: [
    ["studioShow(", "func studioShow"],
    ["studioMod(", "func studioMod"],
    ["studioDiv(", "func studioDiv"],
    ["studioIndex(", "func studioIndex"],
    ["StudioError(", "struct StudioError"],
  ],
  julia: [
    ["studio_show(", "function studio_show(value)"],
    ["studio_text(", "function studio_text(value)"],
    ["studio_index_of(", "function studio_index_of"],
    ["studio_list_index_of(", "function studio_list_index_of"],
    ["studio_char_at(", "function studio_char_at"],
    ["studio_substring(", "function studio_substring"],
    ["studio_char_code(", "function studio_char_code"],
    ["studio_div(", "function studio_div"],
    ["studio_read_number(", "function studio_read_number"],
  ],
};

/** Text every file of a target must contain to be runnable at all. */
const ENTRY: Partial<Record<LanguageId, string>> = {
  c: "int main(void)",
  cilk: "int main(void)",
  zig: "pub fn main",
  pascal: "program Main;",
  bash: "#!/usr/bin/env bash",
  java: "class Main",
  go: "func main()",
  rust: "fn main()",
  dart: "void main()",
  swift: "import Foundation",
  php: "<?php",
  hlsl: "float4 main(float2 uv : TEXCOORD0) : SV_Target",
  rpg: "**free",
  lean: "def main : IO Unit := do",
  julia: "# Julia 1.x — generated by DimensionalCoder",
};

function graph(preset: (typeof PRESETS)[number]) {
  const ids = new Map<string, string>();
  const nodes: BlueprintNode[] = preset.nodes.map((entry) => {
    const id = `${preset.id}:${entry.id}`;
    ids.set(entry.id, id);
    const definition = getDefinition(entry.definitionId);
    return {
      id,
      type: "blueprint",
      position: { x: entry.at[0], y: entry.at[1] },
      data: {
        definitionId: entry.definitionId,
        label: definition?.label ?? entry.definitionId,
        ...(definition?.defaults ?? {}),
        ...entry.data,
      },
    };
  });
  const edges: BlueprintEdge[] = preset.wires.map((wire, index) => ({
    id: `${preset.id}:e${index}`,
    source: ids.get(wire.from) ?? wire.from,
    sourceHandle: wire.fromHandle,
    target: ids.get(wire.to) ?? wire.to,
    targetHandle: wire.toHandle,
  }));
  return { nodes, edges };
}

/**
 * Read Lisp forms into nested arrays of atoms, ignoring strings and comments.
 * Returns null when the text is unbalanced or a string is unterminated.
 */
type LispForm = string | LispForm[];

function readLisp(code: string): LispForm[] | null {
  const forms: LispForm[] = [];
  const stack: LispForm[][] = [forms];
  let atom = "";
  let inString = false;
  let escaped = false;
  let comment = false;
  const push = (value: LispForm) => stack[stack.length - 1].push(value);
  const flushAtom = () => {
    if (atom.trim()) push(atom.trim());
    atom = "";
  };
  for (const char of code) {
    if (comment) {
      if (char === "\n") comment = false;
      continue;
    }
    if (inString) {
      atom += char;
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') {
      inString = true;
      atom += char;
    } else if (char === ";") {
      flushAtom();
      comment = true;
    } else if (char === "(") {
      flushAtom();
      const nested: LispForm[] = [];
      push(nested);
      stack.push(nested);
    } else if (char === ")") {
      flushAtom();
      if (stack.length === 1) return null;
      stack.pop();
    } else if (/\s/.test(char)) {
      flushAtom();
    } else {
      atom += char;
    }
  }
  if (inString || stack.length !== 1) return null;
  flushAtom();
  return forms;
}

const LISP_HEADS = new Set([
  "defparameter",
  "setq",
  "format",
  "if",
  "loop",
  "defun",
  "return-from",
  "error",
  // A For Each over a proper list is `dolist`, which the list lift introduced.
  "dolist",
  "require",
]);

/** Validate the shape of every top-level form; returns the first problem. */
function lispShape(forms: LispForm[]): string | null {
  if (!forms.length) return "no top-level forms";
  for (const form of forms) {
    if (typeof form === "string") return `bare atom ${form} at top level`;
    if (!form.length) return "empty form ()";
    const [head, ...rest] = form;
    if (typeof head !== "string" || !LISP_HEADS.has(head)) {
      return `unknown top-level form ${typeof head === "string" ? head : "()"}`;
    }
    if (head === "defun") {
      if (rest.length < 2) return "defun needs a name and a parameter list";
      if (typeof rest[0] !== "string") return "defun name is not a symbol";
      if (!Array.isArray(rest[1])) return "defun parameter list is not a list";
    }
    if (head === "if" && (rest.length < 2 || rest.length > 3)) {
      return `if has ${rest.length} arguments`;
    }
    if (head === "defparameter" && (rest.length !== 2 || typeof rest[0] !== "string")) {
      return "defparameter needs a name and one value";
    }
    if (head === "format" && (rest.length < 2 || typeof rest[1] !== "string")) {
      return "format needs a stream and a literal control string";
    }
    if (head === "return-from" && rest.length !== 2) return "return-from needs a name and a value";
    if (head === "error" && rest.length !== 1) return "error takes one value here";
    if (head === "loop") {
      const text = rest.map((part) => (typeof part === "string" ? part : "form")).join(" ");
      if (!/\b(while|for)\b/.test(text)) return "loop without while/for clause";
    }
    if (head === "progn" && !rest.length) return "empty progn";
  }
  return null;
}

/**
 * Brace balance for a C-like file, ignoring strings and both comment forms. A
 * minified or truncated output shows up as a non-zero balance.
 */
function braceBalance(code: string): number {
  let depth = 0;
  let inString = false;
  let escaped = false;
  let lineComment = false;
  let blockComment = false;
  for (let index = 0; index < code.length; index += 1) {
    const char = code[index];
    const next = code[index + 1];
    if (lineComment) {
      if (char === "\n") lineComment = false;
      continue;
    }
    if (blockComment) {
      if (char === "*" && next === "/") {
        blockComment = false;
        index += 1;
      }
      continue;
    }
    if (inString) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') inString = true;
    else if (char === "/" && next === "/") {
      lineComment = true;
      index += 1;
    } else if (char === "/" && next === "*") {
      blockComment = true;
      index += 1;
    } else if (char === "{") depth += 1;
    else if (char === "}") depth -= 1;
    if (depth < 0) return depth;
  }
  return inString || blockComment ? Number.NaN : depth;
}

/** A file with its `//` and block comments removed, so prose cannot match code. */
function withoutComments(code: string): string {
  let out = "";
  let inString = false;
  let escaped = false;
  let lineComment = false;
  let blockComment = false;
  for (let index = 0; index < code.length; index += 1) {
    const char = code[index];
    const next = code[index + 1];
    if (lineComment) {
      if (char === "\n") {
        lineComment = false;
        out += char;
      }
      continue;
    }
    if (blockComment) {
      if (char === "*" && next === "/") {
        blockComment = false;
        index += 1;
      }
      continue;
    }
    if (inString) {
      out += char;
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') {
      inString = true;
      out += char;
    } else if (char === "/" && next === "/") {
      lineComment = true;
      index += 1;
    } else if (char === "/" && next === "*") {
      blockComment = true;
      index += 1;
    } else {
      out += char;
    }
  }
  return out;
}

/** A shader must be exactly one entry point with a balanced body and a return. */
function hlslShape(source: string): string | null {
  const code = withoutComments(source);
  const entries = code.match(/float4\s+main\s*\(\s*float2\s+uv\s*:\s*TEXCOORD0\s*\)\s*:\s*SV_Target/g);
  if (!entries) return "no SV_Target entry point";
  if (entries.length !== 1) return `${entries.length} entry points`;
  const balance = braceBalance(code);
  if (Number.isNaN(balance)) return "open string or unterminated comment";
  if (balance !== 0) return `braces are off by ${balance}`;
  // The entry point must hand a colour back: either the accumulator directly or
  // a scalar declaration splatted into RGBA.
  if (!/\breturn\b[^;]*\bcolor\b/.test(code)) return "the entry point does not return the output colour";
  if (!/\bfloat4\b/.test(code)) return "no float4 colour is declared or returned";
  return null;
}

/**
 * An RPG source starts with **free, declares in a section and closes every block
 * with its own opcode: `endif;`, `enddo;`, `endfor;`, `end-proc;`.
 */
function rpgShape(source: string): string | null {
  const lines = withoutComments(source)
    .split("\n")
    .map((line) => line.trim());
  if (!lines[0]?.startsWith("**free")) return "does not open with **free";
  let procs = 0;
  let endProcs = 0;
  let ifs = 0;
  let endIfs = 0;
  let dows = 0;
  let endDos = 0;
  let fors = 0;
  let endFors = 0;
  // RPG declares at the top of a scope: the program's declarations precede the
  // calculations, and a procedure's precede its own body. A `dcl-s` below a
  // statement of the same scope is the mistake this catches. A parameter line
  // inside `dcl-pi` or `dcl-pr` is not a statement, so it must not make the
  // declarations that follow look late.
  let inProcedure = false;
  let inInterface = false;
  let inPrototype = false;
  let mainStatement = false;
  let procedureStatement = false;
  for (const line of lines.slice(1)) {
    if (!line) continue;
    if (/^dcl-proc\b/.test(line)) {
      procs += 1;
      inProcedure = true;
      procedureStatement = false;
    } else if (/^end-proc;/.test(line)) {
      endProcs += 1;
      inProcedure = false;
    } else if (/^if\s*\(/.test(line)) ifs += 1;
    else if (/^endif;/.test(line)) endIfs += 1;
    else if (/^dow\s*\(/.test(line)) dows += 1;
    else if (/^enddo;/.test(line)) endDos += 1;
    else if (/^for\s+[A-Za-z_]\w*\s*=/.test(line)) fors += 1;
    else if (/^endfor;/.test(line)) endFors += 1;
    if (/^dcl-s\b/.test(line) && (inProcedure ? procedureStatement : mainStatement)) {
      return "a dcl-s appears below a statement of its scope";
    }
    const declaration = /^(dcl-|end-|ctl-opt|\*inlr|\/copy|\*\*|\/\/)/.test(line);
    // Parameters belong to an interface or a prototype, not to the body, so they
    // do not make the following declarations late.
    if (/^dcl-pi\b/.test(line)) inInterface = true;
    else if (/^end-pi;/.test(line)) inInterface = false;
    else if (/^dcl-pr\b/.test(line)) inPrototype = true;
    else if (/^end-pr;/.test(line)) inPrototype = false;
    if (declaration || inInterface || inPrototype) continue;
    if (inProcedure) procedureStatement = true;
    else mainStatement = true;
  }
  if (procs !== endProcs) return `${procs} dcl-proc but ${endProcs} end-proc`;
  if (ifs !== endIfs) return `${ifs} if but ${endIfs} endif`;
  if (dows !== endDos) return `${dows} dow but ${endDos} enddo`;
  if (fors !== endFors) return `${fors} for but ${endFors} endfor`;
  if (!/\breturn\b/.test(source) && !/\bdsply\b/.test(source)) return "neither a return nor a dsply";
  return null;
}

/** Remove Lean line and block comments, keeping strings intact. */
function stripLeanComments(code: string): string {
  let out = "";
  let index = 0;
  let inString = false;
  while (index < code.length) {
    const char = code[index];
    const next = code[index + 1];
    if (inString) {
      if (char === "\\") {
        out += char + (next ?? "");
        index += 2;
        continue;
      }
      out += char;
      if (char === '"') inString = false;
      index += 1;
      continue;
    }
    if (char === '"') {
      inString = true;
      out += char;
      index += 1;
      continue;
    }
    if (char === "-" && next === "-") {
      while (index < code.length && code[index] !== "\n") index += 1;
      continue;
    }
    if (char === "/" && next === "-") {
      let depth = 1;
      index += 2;
      while (index < code.length && depth > 0) {
        if (code[index] === "/" && code[index + 1] === "-") {
          depth += 1;
          index += 2;
          continue;
        }
        if (code[index] === "-" && code[index + 1] === "/") {
          depth -= 1;
          index += 2;
          continue;
        }
        index += 1;
      }
      continue;
    }
    out += char;
    index += 1;
  }
  return inString ? "\u0000" : out;
}

/** Balance of (), [] and {} in text whose strings and comments are already gone. */
function bracketBalance(code: string): number {
  const open: Record<string, string> = { ")": "(", "]": "[", "}": "{" };
  const stack: string[] = [];
  for (const char of code) {
    if (char === "(" || char === "[" || char === "{") stack.push(char);
    else if (char === ")" || char === "]" || char === "}") {
      if (stack.pop() !== open[char]) return Number.NaN;
    }
  }
  return stack.length;
}

/**
 * A Lean module needs its `def main`, balanced brackets and even indentation:
 * the blocks end by indentation, so an odd indent is a block that cannot close.
 */
function leanShape(source: string): string | null {
  if (!/^def main : IO Unit := do$/m.test(source)) return "no `def main : IO Unit := do`";
  const code = stripLeanComments(source);
  if (code.includes("\u0000")) return "an unterminated string";
  const balance = bracketBalance(code);
  if (Number.isNaN(balance)) return "a bracket closes the wrong block";
  if (balance !== 0) return `brackets are off by ${balance}`;
  for (const line of source.split("\n")) {
    if (!line.trim()) continue;
    if (line.includes("\t")) return "a tab is used for indentation";
    const width = line.length - line.trimStart().length;
    if (width % 2 !== 0) return `odd indentation on "${line.trim().slice(0, 40)}"`;
  }
  return null;
}

/**
 * Julia opens a block with a keyword and closes every one of them with a bare
 * `end`, so a file balances its openers against its `end` lines.
 */
function juliaShape(source: string): string | null {
  let depth = 0;
  for (const raw of source.split("\n")) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    if (raw.includes("\t")) return "a tab is used for indentation";
    if (/^(?:function|if|for|while|try|begin|let|quote|struct|module)\b/.test(line)) depth += 1;
    if (line === "end") depth -= 1;
    if (depth < 0) return "an `end` closes nothing";
  }
  return depth === 0 ? null : `blocks are off by ${depth} \`end\` line(s)`;
}

/**
 * A `case` label holding text. C and C++ case labels must be integer constant
 * expressions, so a quoted value is a file that cannot compile: the generator
 * writes a text switch as an if / else-if chain instead.
 */
function stringCaseLabel(code: string): string | null {
  for (const line of withoutComments(code).split("\n")) {
    if (/^\s*case\b/.test(line) && line.includes('"')) return line.trim();
  }
  return null;
}

/** Net `{` minus `}` on a line, ignoring braces inside quoted text. */
function braceDelta(line: string): number {
  let delta = 0;
  let quote = "";
  let escaped = false;
  for (const char of line) {
    if (quote) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === quote) quote = "";
      continue;
    }
    if (char === '"' || char === "'") quote = char;
    else if (char === "{") delta += 1;
    else if (char === "}") delta -= 1;
  }
  return delta;
}

/**
 * The label and last statement of every `default:` arm, so a target whose arms
 * fall through can be checked for the break that ends one.
 *
 * Brace depth decides where an arm stops, so a block nested inside it does not
 * end the scan early, and braces inside printed text are not counted.
 */
function defaultArms(code: string): { label: string; last: string }[] {
  const lines = withoutComments(code).split("\n");
  const arms: { label: string; last: string }[] = [];
  for (let index = 0; index < lines.length; index += 1) {
    if (!/^\s*default\s*[:{]/.test(lines[index])) continue;
    let depth = 0;
    let last = lines[index].trim();
    for (let next = index + 1; next < lines.length; next += 1) {
      depth += braceDelta(lines[next]);
      if (depth < 0) break;
      if (lines[next].trim()) last = lines[next].trim();
    }
    arms.push({ label: lines[index].trim(), last });
  }
  return arms;
}

/**
 * Targets whose case arms fall through, so each arm needs a jump of its own. Go
 * and Swift do not fall through and are absent on purpose.
 */
const FALLS_THROUGH = new Set<LanguageId>([
  "c",
  "cpp",
  "csharp",
  "java",
  "javascript",
  "typescript",
  "dart",
  "powershell",
]);

/** Targets whose case label must be an integer constant expression. */
const INTEGER_CASES = new Set<LanguageId>(["c", "cpp", "cilk"]);

/** Paren balance for Lisp forms, ignoring strings and `;` comments. */
function lispBalanced(code: string): boolean {
  let depth = 0;
  let inString = false;
  let escaped = false;
  let comment = false;
  for (const char of code) {
    if (comment) {
      if (char === "\n") comment = false;
      continue;
    }
    if (inString) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') inString = true;
    else if (char === ";") comment = true;
    else if (char === "(") depth += 1;
    else if (char === ")") {
      depth -= 1;
      if (depth < 0) return false;
    }
  }
  return depth === 0 && !inString;
}

const failures: string[] = [];
let generated = 0;

// Every target has a tour, and no target has two.
const toursByLanguage = new Map<string, number>();
for (const tour of LANGUAGE_TOURS) {
  toursByLanguage.set(tour.language as string, (toursByLanguage.get(tour.language as string) ?? 0) + 1);
}
for (const language of LANGUAGE_ORDER) {
  if ((toursByLanguage.get(language) ?? 0) !== 1) {
    failures.push(`${language}: expected exactly one language tour, found ${toursByLanguage.get(language) ?? 0}`);
  }
}

for (const language of LANGUAGE_ORDER) {
  const tour = LANGUAGE_TOURS.find((entry) => entry.language === language);
  // A language-specific preset is generated only for its own target; the
  // building blocks run through every target.
  const cases = [
    ...PRESETS.filter((preset) => !preset.language || preset.language === language),
    ...(tour ? [tour] : []),
  ];
  for (const preset of cases) {
    const { nodes, edges } = graph(preset);
    let result;
    try {
      result = generateCode(language, nodes, edges);
    } catch (error) {
      failures.push(`${language}/${preset.id}: threw ${(error as Error).message}`);
      continue;
    }
    generated += 1;
    if (result.warnings.length) continue;
    const code = result.code;
    if (!code.trim()) {
      failures.push(`${language}/${preset.id}: empty output`);
      continue;
    }
    const entry = ENTRY[language];
    if (entry && !code.includes(entry)) {
      failures.push(`${language}/${preset.id}: missing entry marker "${entry}"`);
    }
    if (language === "lisp") {
      if (!lispBalanced(code)) {
        failures.push(`${language}/${preset.id}: unbalanced parentheses or open string`);
      } else {
        const forms = readLisp(code);
        const shape = forms === null ? "unreadable forms" : lispShape(forms);
        if (shape) failures.push(`${language}/${preset.id}: ${shape}`);
      }
    }
    if (language === "hlsl") {
      const shape = hlslShape(code);
      if (shape) failures.push(`${language}/${preset.id}: ${shape}`);
    }
    if (language === "rpg") {
      const shape = rpgShape(code);
      if (shape) failures.push(`${language}/${preset.id}: ${shape}`);
    }
    if (language === "lean") {
      const shape = leanShape(code);
      if (shape) failures.push(`${language}/${preset.id}: ${shape}`);
    }
    if (language === "julia") {
      const shape = juliaShape(code);
      if (shape) failures.push(`${language}/${preset.id}: ${shape}`);
    }
    for (const [call, definition] of HELPERS[language] ?? []) {
      if (code.includes(call) && !code.includes(definition)) {
        failures.push(`${language}/${preset.id}: calls ${call} without defining ${definition}`);
        break;
      }
    }
    if (INTEGER_CASES.has(language)) {
      const label = stringCaseLabel(code);
      if (label) {
        failures.push(
          `${language}/${preset.id}: the label ${label} holds text, but a case here is an integer constant`,
        );
      }
    }
    if (FALLS_THROUGH.has(language)) {
      for (const arm of defaultArms(code)) {
        if (!/^(?:break|continue|return|throw|goto)\b/.test(arm.last)) {
          failures.push(
            `${language}/${preset.id}: the ${arm.label} arm ends with ${arm.last}, so it falls out of the switch`,
          );
          break;
        }
      }
    }
  }
}

if (failures.length) {
  console.error(`Checked ${generated} generated programs and found ${failures.length} problem(s):`);
  for (const failure of failures.slice(0, 25)) console.error(`  - ${failure}`);
  process.exit(1);
}
console.log(`Checked ${generated} generated programs: entry points, helpers and tours are complete.`);
