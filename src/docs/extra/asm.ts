import type { DocEntry } from "../types";

/**
 * x86-64 assembly teaching entries for the Linux/GAS target: registers,
 * syscalls, the stack, sections, control flow, the ABI and debugging.
 */
export const ASM_DOCS: DocEntry[] = [
  {
    category: "Tooling",
    name: "Assemble, link and run",
    signature: "gcc -nostdlib main.s -o main · as · ld · gdb",
    summary:
      "The assembler turns .s text into an object file; the linker joins objects and resolves symbols. Without a C runtime, _start is the entry point and the program exits through a syscall. Use gdb and objdump to see what the CPU actually executes.",
    example:
      "gcc -nostdlib main.s -o main\n./main\n\n# Inspect the binary:\nobjdump -d main\nreadelf -h main\n\n# Debug:\ngdb ./main\n# (gdb) break _start\n# (gdb) run\n# (gdb) info registers",
    notes: [
      "This target is Linux x86-64 GAS syntax; use WSL or a Linux machine.",
      "`gcc -nostdlib` links without libc, so only syscalls are available.",
      "`as main.s -o main.o` then `ld main.o -o main` does the same in two steps.",
      "objdump -d disassembles; readelf shows sections, symbols and relocations.",
      "On Windows, MASM/NASM syntax differs; the generated code is not portable to them as-is.",
    ],
  },
  {
    category: "Language",
    name: "Registers and their roles",
    signature: "rax · rbx · rcx · rdx · rsi · rdi · rsp · rbp · r8-r15",
    summary:
      "x86-64 has sixteen 64-bit general registers. rax often holds a return value or syscall number, rdi/rsi/rdx/rcx are the first argument registers, rsp is the stack pointer and rbp a frame pointer. The low 32 bits have their own names (eax, edi…).",
    example:
      "movq $42, %rax      # rax = 42\nmovq %rax, %rbx      # rbx = rax\nmovl $7, %eax       # writing eax zeroes the upper 32 bits\nmovq %rsp, %rbp      # frame pointer = stack pointer\n\n# Syscall arguments: rdi, rsi, rdx, r10, r8, r9\n# Syscall number: rax\n# Return value: rax",
    notes: [
      "Writing a 32-bit register zero-extends into the 64-bit register; writing 16/8-bit does not.",
      "rbx, rbp and r12-r15 are callee-saved by the System V ABI; the caller expects them preserved.",
      "rsp must stay 16-byte aligned at a call boundary.",
      "The instruction pointer rip cannot be written directly; use jmp/call/ret.",
      "The flags register holds the result of comparisons and arithmetic for conditional jumps.",
    ],
  },
  {
    category: "Language",
    name: "Syscalls: write, read and exit",
    signature: "rax = syscall number · syscall",
    summary:
      "A syscall asks the kernel to do something. Put the number in rax, arguments in rdi/rsi/rdx/r10/r8/r9, then execute syscall. The kernel returns a value in rax; a negative value is -errno. write is 1, read is 0, exit is 60 on x86-64 Linux.",
    example:
      "# write(1, buffer, length)\nmovq $1, %rax\nmovq $1, %rdi\nleaq buffer(%rip), %rsi\nmovq $6, %rdx\nsyscall\n\n# exit(0)\nmovq $60, %rax\nxorl %edi, %edi\nsyscall",
    notes: [
      "System call numbers differ per architecture and OS; these are x86-64 Linux numbers.",
      "The kernel clobbers rcx and r11 during syscall; do not rely on them afterwards.",
      "A partial write is possible; loop until all bytes are written for large buffers.",
      "The studio emits __write and __print_int helpers built on write(2).",
      "strace shows the syscalls a program makes, which is invaluable for debugging.",
    ],
  },
  {
    category: "Language",
    name: "The stack: push, pop and frames",
    signature: "pushq · popq · rsp · rbp",
    summary:
      "The stack grows downward. push decrements rsp and stores; pop loads and increments. A function prologue usually saves rbp, sets rbp = rsp and subtracts space for locals; the epilogue restores rsp and returns.",
    example:
      "pushq %rbp\nmovq %rsp, %rbp\nsubq $16, %rsp      # 16 bytes for locals\nmovq $7, -8(%rbp)\n\nmovq -8(%rbp), %rax\nmovq %rbp, %rsp\npopq %rbp\nret",
    notes: [
      "The stack must be 16-byte aligned before a call under the System V ABI.",
      "Locals are addressed as negative offsets from rbp; arguments beyond the sixth are positive offsets.",
      "push/pop are convenient but change rsp; keep track of alignment.",
      "A stack overflow is usually unbounded recursion or a huge local array.",
      "The red zone below rsp is usable by leaf functions, but not across calls.",
    ],
  },
  {
    category: "Language",
    name: "Sections and data directives",
    signature: ".text · .data · .rodata · .bss · .quad · .ascii",
    summary:
      ".text holds code, .rodata read-only data, .data initialised writable data and .bss zero-initialised space. Directives reserve and initialise bytes; labels name addresses. Use RIP-relative addressing so the program works as PIE.",
    example:
      ".section .rodata\nmsg:\n    .ascii \"hello\\n\"\nmsg_len = . - msg\n\n.section .bss\n    .lcomm counter, 8\n\n.section .data\nvalue:\n    .quad 42\n\n.section .text\n.globl _start\n_start:\n    leaq msg(%rip), %rsi",
    notes: [
      "`.ascii` does not append a NUL; `.asciz` does.",
      "`.quad` is 8 bytes, `.long` 4, `.word` 2, `.byte` 1.",
      "`.lcomm` reserves local zeroed storage; `.comm` is the global form.",
      "`. - msg` is the current address minus the label, a common way to compute a length.",
      "Writing to .rodata segfaults; put mutable variables in .data or .bss.",
    ],
  },
  {
    category: "Language",
    name: "Addressing modes and LEA",
    signature: "(%rip) · 8(%rbp) · (%rax,%rcx,4) · leaq",
    summary:
      "An operand can be a register, an immediate, or a memory address computed as base + index*scale + displacement. lea computes an address without loading memory, which makes it useful for arithmetic too.",
    example:
      "movq 8(%rbp), %rax        # load from rbp + 8\nmovq (%rax,%rcx,8), %rdx   # load from rax + rcx*8\nleaq 16(%rsp), %rsi       # address rsp + 16\nleaq (%rdi,%rsi), %rax    # rax = rdi + rsi, no load\nmovq value(%rip), %rax    # RIP-relative global",
    notes: [
      "The scale is 1, 2, 4 or 8, which matches byte, word, dword and qword element sizes.",
      "RIP-relative addressing is the default for globals in position-independent executables.",
      "`(%rax)` means memory at the address in rax; `%rax` means the register's value.",
      "AT&T syntax puts the source first: `movq src, dst`.",
      "A wrong scale or displacement silently reads the wrong bytes.",
    ],
  },
  {
    category: "Language",
    name: "Arithmetic and flags",
    signature: "addq · subq · imulq · idivq · incq · negq",
    summary:
      "Arithmetic instructions update the flags. add/sub set zero, sign, carry and overflow. imul multiplies; idiv divides rdx:rax by an operand and leaves the quotient in rax and remainder in rdx. Sign-extend rax into rdx with cqto before idiv.",
    example:
      "movq $7, %rax\naddq $3, %rax        # rax = 10\nsubq $4, %rax        # rax = 6\nimulq $2, %rax       # rax = 12\n\nmovq $17, %rax\ncqto                 # sign-extend rax into rdx:rax\nmovq $5, %rcx\nidivq %rcx           # rax = 3, rdx = 2",
    notes: [
      "`cqto` is required for signed division; without it rdx holds garbage.",
      "Division by zero raises a hardware exception (SIGFPE), not a catchable language error.",
      "`imulq` has one-, two- and three-operand forms.",
      "Signed overflow sets the overflow flag but does not trap unless you check it.",
      "Shifts: shl/shr for logical, sar for arithmetic right shift.",
    ],
  },
  {
    category: "Language",
    name: "Comparisons and conditional jumps",
    signature: "cmpq · testq · je · jne · jl · jg · jle · jge",
    summary:
      "cmp subtracts operands and sets flags without storing the result. test is an AND that sets flags. Conditional jumps read those flags. Signed comparisons use jl/jg; unsigned use jb/ja. Choosing the wrong family is a classic bug.",
    example:
      "cmpq $0, %rax\nje   is_zero      # signed or unsigned zero test\ntestq %rax, %rax\njl   is_negative  # signed less than zero\n\n# Unsigned comparison:\ncmpq %rcx, %rax   # compare rax with rcx\njb   below        # unsigned rax < rcx\nja   above        # unsigned rax > rcx",
    notes: [
      "cmp a, b in AT&T computes b - a; the jump reads the flags from that subtraction.",
      "testq %rax, %rax is the idiomatic zero/negative check without changing rax.",
      "Signed negative values look huge when compared as unsigned.",
      "`jmp` is unconditional; labels are local if they start with `.L`.",
      "Use `setcc` to materialise a condition as a byte (0/1).",
    ],
  },
  {
    category: "Language",
    name: "Functions and the calling convention",
    signature: "call · ret · rdi rsi rdx rcx r8 r9 · rax",
    summary:
      "call pushes the return address and jumps; ret pops it. The System V AMD64 ABI passes the first six integer arguments in rdi, rsi, rdx, rcx, r8 and r9, returns in rax, and requires callee-saved registers to be preserved.",
    example:
      ".globl add_two\nadd_two:\n    movq %rdi, %rax\n    addq %rsi, %rax\n    ret\n\n_start:\n    movq $2, %rdi\n    movq $3, %rsi\n    call add_two\n    # rax = 5",
    notes: [
      "The caller must keep rsp 16-byte aligned before call; call pushes 8 bytes.",
      "Arguments beyond the sixth go on the stack in reverse order.",
      "The callee may clobber rax, rcx, rdx, rsi, rdi, r8-r11; save anything else.",
      "The studio's assembly backend passes no parameters and returns in rax by design.",
      "`ret` with a value convention is a contract; document it for hand-written routines.",
    ],
  },
  {
    category: "Concepts",
    name: "Position-independent code and PIE",
    signature: "leaq symbol(%rip) · @PLT · @GOTPCREL",
    summary:
      "Modern executables are position-independent: the loader may place them anywhere. Referencing a global by absolute address breaks that. Use RIP-relative addresses for local data and the PLT/GOT for external functions.",
    example:
      "# Local data: RIP-relative\nleaq message(%rip), %rsi\n\n# External function through the PLT:\ncall write@PLT\n\n# External data through the GOT:\nmovq counter@GOTPCREL(%rip), %rax\nmovq (%rax), %rcx",
    notes: [
      "`-nostdlib` programs still work as PIE when addresses are RIP-relative.",
      "The PLT is a stub the linker builds for calls into shared libraries.",
      "The GOT holds resolved addresses for data in shared objects.",
      "Absolute immediates such as `movq $symbol, %rax` fail or need relocations in PIE.",
      "Use `-no-pie` only when you deliberately want a fixed load address.",
    ],
  },
  {
    category: "Concepts",
    name: "Calling libc versus raw syscalls",
    signature: "syscall · PLT · main · errno",
    summary:
      "A syscall-only program talks to the kernel directly and needs no libc. Linking libc gives you printf, malloc, file streams and errno, but requires a proper _start/main setup and alignment. The studio's target stays syscall-only for portability and clarity.",
    example:
      "# Syscall-only: write(2) directly\nmovq $1, %rax\nmovq $1, %rdi\nleaq msg(%rip), %rsi\nmovq $len, %rdx\nsyscall\n\n# With libc you could call printf, but you must link libc and\n# follow its ABI and stack-alignment rules.",
    notes: [
      "Syscall-only means no allocator, no floating point formatting and no stdio buffering.",
      "libc calls return -1 and set errno; raw syscalls return -errno directly.",
      "Mixing libc and raw syscalls is possible but requires care around buffers.",
      "A dynamically linked binary needs an interpreter; a static one does not.",
      "The studio hides nodes that need strings, lists, objects or exceptions in this target.",
    ],
  },
  {
    category: "Edge cases",
    name: "Signed versus unsigned and overflow",
    signature: "jl/jg vs jb/ja · seto · adc",
    summary:
      "The same bits mean different numbers depending on signedness. Signed comparisons and division use different instructions and flags from unsigned ones. Overflow wraps silently; use the overflow flag or a wider register to detect it.",
    example:
      "movq $-1, %rax       # all bits set\ncmpq $0, %rax\njl  signed_negative  # true\n# Unsigned, the same value is 2^64-1, so jb is false\n\naddq $1, %rax\nseto %cl             # cl = 1 if signed overflow occurred",
    notes: [
      "idiv treats its operands as signed; div treats them as unsigned.",
      "A negative index used as an unsigned offset becomes enormous.",
      "Overflow from add/sub sets OF; carry from unsigned arithmetic sets CF.",
      "Multiplication overflow detection is easier with a wider type or checked arithmetic in a higher-level language.",
      "The studio's numbers are 64-bit integers, so a graph cannot express fractional values here.",
    ],
  },
  {
    category: "Edge cases",
    name: "Memory errors and segmentation faults",
    signature: "SIGSEGV · invalid pointer · stack overflow",
    summary:
      "Dereferencing an invalid address, writing to read-only memory, misaligning an SSE access or overflowing the stack kills the process with SIGSEGV. The kernel does not know about your intent, so the program simply dies.",
    example:
      "# These are fatal:\n# movq (%rax), %rbx      with rax = 0\n# movq %rcx, msg(%rip)   where msg is in .rodata\n# push in an unbounded recursive function\n\n# Inspect after a crash:\ngdb ./main core\n# (gdb) bt\n# (gdb) info registers",
    notes: [
      "Check pointers for zero before dereferencing.",
      "Never write through a pointer into .rodata; use .data or .bss.",
      "The stack is finite; recursion depth is limited by the stack size.",
      "A misaligned movaps or movdqa faults; use movups/movdqu when alignment is unknown.",
      "Core dumps plus gdb are the fastest way to find the faulting instruction.",
    ],
  },
  {
    category: "Concepts",
    name: "Instructions, cycles and the pipeline",
    signature: "mov · alu · load/store · branch · cache",
    summary:
      "Modern CPUs execute several instructions at once, predict branches and cache memory. An instruction is not one cycle. Performance comes from cache-friendly data, predictable branches and avoiding long dependency chains, not from counting lines.",
    example:
      "# A tight loop: keep the counter in a register,\n# not in memory, and make the branch predictable.\nmovq $0, %rcx\n.Lloop:\n    addq $1, %rcx\n    cmpq $1000000, %rcx\n    jl .Lloop",
    notes: [
      "A cache miss can cost hundreds of cycles; sequential access is much faster than random.",
      "Branch misprediction flushes the pipeline and costs many cycles.",
      "Loads have latency; independent instructions can overlap, dependent ones cannot.",
      "Use `perf stat` and `perf record` on Linux to measure rather than guess.",
      "The assembler's output is not automatically faster than a compiler's; compilers optimise well.",
    ],
  },
  {
    category: "Tooling",
    name: "Debugging with gdb and objdump",
    signature: "gdb · break · stepi · info registers · x/",
    summary:
      "gdb runs the program, stops at breakpoints and shows registers and memory. stepi executes one instruction; x examines memory; disassemble shows the current code. Together with objdump, this is how you verify what the assembler produced.",
    example:
      "gdb ./main\n# (gdb) break _start\n# (gdb) run\n# (gdb) info registers rax rsp rip\n# (gdb) x/8xb $rsp\n# (gdb) stepi\n# (gdb) disassemble /r $rip, $rip+32\n# (gdb) continue",
    notes: [
      "`x/8xb addr` shows 8 bytes in hex; `x/4gx` shows 4 giant (8-byte) words.",
      "`info registers` shows all registers; name one to narrow the output.",
      "`disassemble /r` mixes raw bytes with instructions, which helps verify encodings.",
      "`layout asm` and `layout regs` give a live view in a terminal UI.",
      "`gdb` needs symbols for names; assemble with `-g` if you want source-level information.",
    ],
  },
];
