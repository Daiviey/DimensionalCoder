import { BaseGenerator, helperBody, helpersFor, type FunctionParam, type HelperUnit } from "./base";
import type { LanguageId, PortType } from "../model/types";

/** Escape a string for a GAS `.ascii` directive and measure its byte length. */
function gasAscii(raw: string): { text: string; length: number } {
  let text = "";
  let length = 0;
  for (const ch of raw) {
    const code = ch.codePointAt(0) ?? 0;
    if (ch === "\\") {
      text += "\\\\";
      length += 1;
    } else if (ch === '"') {
      text += '\\"';
      length += 1;
    } else if (ch === "\n") {
      text += "\\n";
      length += 1;
    } else if (ch === "\t") {
      text += "\\t";
      length += 1;
    } else if (ch === "\r") {
      text += "\\r";
      length += 1;
    } else if (code < 32 || code > 126) {
      const bytes = new TextEncoder().encode(ch);
      for (const b of bytes) text += "\\" + b.toString(8).padStart(3, "0");
      length += bytes.length;
    } else {
      text += ch;
      length += 1;
    }
  }
  return { text, length };
}

type Frame =
  | { kind: "if"; id: number; hasElse: boolean }
  | { kind: "while"; id: number }
  | { kind: "func"; params: FunctionParam[] };

/** The assembly runtime routines, each written only when the body calls it. */
const ASM_HELPERS: HelperUnit[] = [
  [
    "call __write",
    [
      "__write:",
      "    movq $1, %rax          # syscall: write",
      "    movq $1, %rdi          # stdout",
      "    syscall",
      "    ret",
    ],
  ],
  [
    "call __pow",
    [
      "__pow:",
      "    movq $1, %rax          # rax = result",
      "    testq %rsi, %rsi       # rsi = exponent",
      "    jle .Lpow_done",
      ".Lpow_loop:",
      "    imulq %rdi, %rax",
      "    decq %rsi",
      "    jne .Lpow_loop",
      ".Lpow_done:",
      "    ret",
    ],
  ],
  [
    "call __print_int",
    [
      "__print_int:",
      "    pushq %rbx",
      "    subq $32, %rsp",
      "    leaq 31(%rsp), %rbx",
      "    movb $10, (%rbx)       # trailing newline",
      "    movq %rdi, %rax",
      "    xorl %r8d, %r8d",
      "    testq %rax, %rax",
      "    jns .Lpi_positive",
      "    movl $1, %r8d",
      "    negq %rax",
      ".Lpi_positive:",
      "    movq $10, %rcx",
      ".Lpi_digits:",
      "    xorl %edx, %edx",
      "    divq %rcx",
      "    addb $48, %dl",
      "    subq $1, %rbx",
      "    movb %dl, (%rbx)",
      "    testq %rax, %rax",
      "    jne .Lpi_digits",
      "    testl %r8d, %r8d",
      "    je .Lpi_emit",
      "    subq $1, %rbx",
      "    movb $45, (%rbx)",
      ".Lpi_emit:",
      "    leaq 32(%rsp), %rdx",
      "    subq %rbx, %rdx",
      "    movq %rbx, %rsi",
      "    call __write",
      "    addq $32, %rsp",
      "    popq %rbx",
      "    ret",
    ],
  ],
];

/**
 * x86-64 (GAS, Linux) backend.
 *
 * Every value is a 64-bit integer kept on the machine stack: an expression
 * emits instructions and leaves exactly one pushed value. Booleans are 0/1 and
 * strings are pointers to a length-prefixed byte array in .rodata, so `Print`
 * can pick the right syscall from the value's static type. Variables live in
 * .bss, and control flow becomes labels plus conditional jumps.
 */
export class AsmGenerator extends BaseGenerator {
  id: LanguageId = "asm";
  label = "Assembly (x86-64)";
  protected indentUnit = "    ";

  private rodata: string[] = [];
  private slots = new Set<string>();
  private seq = 0;
  private frames: Frame[] = [];

  private nextId() {
    return this.seq++;
  }

  private slot(name: string) {
    const label = `var_${this.identifier(name)}`;
    this.slots.add(label);
    return label;
  }

  private funcLabel(name: string) {
    return `fn_${this.identifier(name)}`;
  }

  protected litNumber(raw: string): string {
    const text = raw.trim();
    let value = Number(text || "0");
    if (!Number.isFinite(value)) {
      this.warn(`"${raw}" is not a number for the Assembly target; 0 was used instead.`);
      value = 0;
    } else if (!Number.isInteger(value)) {
      this.warn(`The Assembly target uses integers, so "${raw}" was truncated to ${Math.trunc(value)}.`);
      value = Math.trunc(value);
    }
    return this.pushImmediate(value);
  }

  private pushImmediate(value: number): string {
    if (value >= -2147483648 && value <= 2147483647) return `pushq $${value}`;
    return `movabsq $${BigInt(value)}, %rax\npushq %rax`;
  }

  protected litString(raw: string): string {
    const { text, length } = gasAscii(raw);
    const label = `.Lstr${this.nextId()}`;
    this.rodata.push(".balign 8", `${label}:`, `    .quad ${length}`, `    .ascii "${text}"`);
    return `leaq ${label}+8(%rip), %rax\npushq %rax`;
  }

  protected litBool(raw: string): string {
    return `pushq $${raw.trim().toLowerCase() === "true" ? 1 : 0}`;
  }

  protected litList(raw: string): string {
    this.warn("List literals have no Assembly representation; 0 was used instead.");
    return "pushq $0";
  }

  protected binOp(op: string, a: string, b: string): string {
    const body = `${a}\n${b}\npopq %rcx\npopq %rax`;
    const compare: Record<string, string> = {
      "==": "e",
      "!=": "ne",
      "<": "l",
      "<=": "le",
      ">": "g",
      ">=": "ge",
    };
    if (op === "+") return `${body}\naddq %rcx, %rax\npushq %rax`;
    if (op === "-") return `${body}\nsubq %rcx, %rax\npushq %rax`;
    if (op === "*") return `${body}\nimulq %rcx, %rax\npushq %rax`;
    if (op === "/") return `${body}\ncqto\nidivq %rcx\npushq %rax`;
    if (op === "%") return `${body}\ncqto\nidivq %rcx\nmovq %rdx, %rax\npushq %rax`;
    if (op === "and") return `${body}\nandq %rcx, %rax\npushq %rax`;
    if (op === "or") return `${body}\norq %rcx, %rax\npushq %rax`;
    if (compare[op]) {
      return `${body}\ncmpq %rcx, %rax\nset${compare[op]} %al\nmovzbq %al, %rax\npushq %rax`;
    }
    this.warn(`The Assembly target does not support the operator "${op}".`);
    return body;
  }

  protected unaryOp(op: string, a: string): string {
    if (op === "not") return `${a}\npopq %rax\nxorq $1, %rax\npushq %rax`;
    return `${a}\npopq %rax\nnegq %rax\npushq %rax`;
  }

  protected callExpr(fn: string, args: string[]): string {
    // The caller pushes the arguments left to right; the callee pops them into
    // its parameter slots, which keeps the stack balanced across the call.
    const body = args.join("\n");
    const call = `call ${this.funcLabel(fn)}\npushq %rax`;
    return body ? `${body}\n${call}` : call;
  }

  protected lengthExpr(arg: string, _type: PortType): string {
    this.warn(
      "Length in the Assembly target reads the string header; it is only meaningful for string values.",
    );
    return `${arg}\npopq %rax\nmovq -8(%rax), %rax\npushq %rax`;
  }

  protected concatExpr(a: string, b: string): string {
    this.warn(
      "Joining strings needs an allocator, which the Assembly target does not have; the left operand was kept.",
    );
    return `${a}\n${b}\npopq %rcx\npopq %rax\npushq %rax`;
  }

  protected varRef(name: string): string {
    return `pushq ${this.slot(name)}(%rip)`;
  }

  protected stmtDeclare(name: string, value: string, _type: PortType): string {
    return `${value}\npopq %rax\nmovq %rax, ${this.slot(name)}(%rip)`;
  }

  protected stmtAssign(name: string, value: string): string {
    return `${value}\npopq %rax\nmovq %rax, ${this.slot(name)}(%rip)`;
  }

  protected stmtPrint(value: string, type: PortType): string {
    if (type === "string") {
      return `${value}\npopq %rsi\nmovq -8(%rsi), %rdx\ncall __write`;
    }
    if (type === "list") {
      this.warn("Printing a list is not supported by the Assembly target; it was skipped.");
      return `${value}\npopq %rax`;
    }
    return `${value}\npopq %rdi\ncall __print_int`;
  }

  protected stmtComment(text: string): string {
    return `# ${text.replace(/\n/g, "\n# ")}`;
  }
  protected litNull(): string {
    // There is no null pointer value to push; zero is the closest literal.
    return this.litNumber("0");
  }
  protected stmtExpr(value: string): string {
    // Every expression leaves one value on the stack; a statement drops it.
    return `${value}\npopq %rax`;
  }
  protected stmtBreak(): string {
    return this.stmtComment("break is not translated to assembly");
  }
  protected stmtContinue(): string {
    return this.stmtComment("continue is not translated to assembly");
  }

  protected stmtReturn(value: string): string {
    return value ? `${value}\npopq %rax\nret` : "xorl %eax, %eax\nret";
  }

  protected ifHeader(cond: string, hasElse: boolean): string {
    const id = this.nextId();
    this.frames.push({ kind: "if", id, hasElse });
    const target = hasElse ? `.Lif${id}_else` : `.Lif${id}_end`;
    return `${cond}\npopq %rax\ntestq %rax, %rax\nje ${target}`;
  }

  protected elseHeader(): string {
    const frame = this.frames[this.frames.length - 1];
    if (!frame || frame.kind !== "if") return "# else without a matching if";
    frame.hasElse = true;
    return `jmp .Lif${frame.id}_end\n.Lif${frame.id}_else:`;
  }

  protected whileHeader(cond: string): string {
    const id = this.nextId();
    this.frames.push({ kind: "while", id });
    return `.Lw${id}_begin:\n${cond}\npopq %rax\ntestq %rax, %rax\nje .Lw${id}_end`;
  }

  protected funcHeader(name: string, _ret: PortType | "void", params: FunctionParam[]): string {
    this.frames.push({ kind: "func", params });
    const prologue = params
      .slice()
      .reverse()
      .map((param) => {
        const slot = this.slot(param.name);
        return `    popq %rax\n    movq %rax, ${slot}(%rip)`;
      });
    return [`${this.funcLabel(name)}:`, ...prologue].join("\n");
  }

  protected closeBlock(): string {
    const frame = this.frames.pop();
    if (!frame) return "";
    if (frame.kind === "if") return `.Lif${frame.id}_end:`;
    if (frame.kind === "while") return `jmp .Lw${frame.id}_begin\n.Lw${frame.id}_end:`;
    return "";
  }

  /** Give top-level statements the same one-step indent as nested blocks. */
  private body(lines: string[]): string[] {
    return lines.map((line) => (line.length && !line.startsWith(" ") ? `    ${line}` : line));
  }

  protected wrap(mainLines: string[], funcLines: string[]): string {
    const bss = [...this.slots].flatMap((slot) => [".balign 8", `${slot}:`, "    .quad 0"]);
    const helpers = helpersFor(helperBody(funcLines, mainLines), ASM_HELPERS);
    return [
      "# DimensionalCoder — x86-64 assembly (GAS syntax, Linux)",
      "# Values travel on the stack; booleans are 0/1; strings are length-prefixed in .rodata.",
      ".section .text",
      ".globl _start",
      "_start:",
      ...this.body(mainLines),
      "    movq $60, %rax          # syscall: exit",
      "    xorl %edi, %edi",
      "    syscall",
      "",
      ...this.body(funcLines),
      ...(helpers.length ? ["# ---- runtime helpers ----", ...helpers, ""] : []),
      ".section .rodata",
      ...this.rodata,
      "",
      ".section .bss",
      ...bss,
      "",
    ].join("\n");
  }
}
