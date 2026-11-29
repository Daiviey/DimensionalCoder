import { BUILTIN_SPECS, type EmitCtx } from "../model/builtins";
import { librariesFor, libraryInstall } from "../model/libraries";
import { LANGUAGE_FILES, LANGUAGE_LABELS, type LanguageId } from "../model/types";
import { EXTRA } from "./extra";
import { ECOSYSTEM } from "./extra/ecosystem";
import { libraryTeachingNotes } from "./libraryNotes";
import type { DocEntry } from "./types";

export type { DocEntry } from "./types";

const CATEGORY_ORDER = [
  "Language",
  "Concepts",
  "Edge cases",
  "Libraries",
  "Math",
  "Strings",
  "Values",
  "Data Structures",
  "Logic",
  "I/O",
  "Functions",
  "Errors",
  "Concurrency",
  "Database",
  "Networking",
  "Testing",
  "Tooling",
];

/** Used only to render an example call; nothing is recorded. */
const docsCtx: EmitCtx = {
  warn: () => undefined,
  label: (prefix) => `${prefix}_0`,
  types: [],
  data: {},
  connected: [],
  use: () => undefined,
  receiver: (text) => text,
  infix: (op, left, right) => `${left} ${op} ${right}`,
};

const CORE: Record<LanguageId, DocEntry[]> = {
  python: [
    {
      category: "Language",
      name: "Program entry",
      signature: "main.py",
      summary:
        "A Python program runs top to bottom. The generated file has no main() wrapper; the Start node becomes the first statement of the module.",
      example: 'print("hello")',
    },
    {
      category: "I/O",
      name: "Write to stdout",
      signature: "print(value)",
      summary:
        "Built-in print writes any value followed by a newline. DimensionalCoder's Print node compiles to this.",
      example: "print(42)",
    },
    {
      category: "Language",
      name: "Variables and types",
      signature: "name = value",
      summary:
        "Names are untyped: assign a number, text, boolean or list and the variable takes that type. No declaration keyword is needed.",
      example: "count = 0\nname = \"studio\"",
    },
    {
      category: "Language",
      name: "Conditionals",
      signature: "if / elif / else",
      summary:
        "Blocks are defined by indentation, four spaces per level. DimensionalCoder's If node emits if/else.",
      example: "if count > 0:\n    print(count)\nelse:\n    print(0)",
    },
    {
      category: "Language",
      name: "Loops",
      signature: "while condition:",
      summary:
        "While loops repeat as long as the condition is truthy. Use for loops to walk a list.",
      example: "while count < 3:\n    count = count + 1",
    },
    {
      category: "Functions",
      name: "Functions",
      signature: "def name():",
      summary:
        "Define with def and hand a value back with return. DimensionalCoder's Function node emits this and Call nodes invoke it.",
      example: "def total():\n    return 1 + 2\n\nprint(total())",
    },
    {
      category: "Data Structures",
      name: "Lists",
      signature: "[items] · len() · sorted() · [i]",
      summary:
        "Lists are ordered and mutable. len() counts items, sorted() returns a new sorted copy, and square brackets index from 0.",
      example: "items = sorted([3, 1, 2])\nprint(items[0], len(items))",
    },
    {
      category: "Strings",
      name: "Strings",
      signature: '"text" · len() · .upper() · .strip()',
      summary:
        "Text is immutable. Methods return new strings, so concatenate with + when building output.",
      example: 'print("  hi  ".strip().upper())',
    },
    {
      category: "Language",
      name: "Comments",
      signature: "# comment",
      summary: "Everything after # on a line is ignored. The Comment node emits these.",
      example: "# explain the next step\nprint(1)",
    },
    {
      category: "Language",
      name: "Build and run",
      signature: "python main.py",
      summary: `File: ${LANGUAGE_FILES.python}. No compilation step; any Python 3 interpreter runs it.`,
      example: "python main.py",
    },
  ],
  cpp: [
    {
      category: "Language",
      name: "Program entry",
      signature: "int main() { … }",
      summary:
        "Execution starts in main, which returns 0 to the shell. DimensionalCoder places the Start node's statements inside main.",
      example: "int main() {\n    return 0;\n}",
    },
    {
      category: "I/O",
      name: "Write to stdout",
      signature: "std::cout << value << std::endl;",
      summary:
        "Stream insertion from <iostream>. endl flushes and adds a newline, matching the Print node.",
      example: '#include <iostream>\n\nint main() {\n    std::cout << 42 << std::endl;\n}',
    },
    {
      category: "Language",
      name: "Variables and types",
      signature: "auto name = value;",
      summary:
        "auto deduces the type, so a declaration node needs no annotations. Numbers, std::string and std::vector<int> all work.",
      example: "auto count = 0;\nauto title = std::string(\"studio\");",
    },
    {
      category: "Language",
      name: "Conditionals",
      signature: "if (cond) { } else { }",
      summary: "Conditions are parenthesised and blocks use braces. Any non-zero value is true.",
      example: "if (count > 0) {\n    std::cout << count << std::endl;\n} else {\n    std::cout << 0 << std::endl;\n}",
    },
    {
      category: "Language",
      name: "Loops",
      signature: "while (cond) { }",
      summary: "Repeats while the condition holds. for loops and range-for are also available.",
      example: "while (count < 3) {\n    count = count + 1;\n}",
    },
    {
      category: "Functions",
      name: "Functions",
      signature: "auto name() { return …; }",
      summary:
        "auto deduces the return type from the returned expression; void functions simply omit the value.",
      example: "auto total() {\n    return 1 + 2;\n}",
    },
    {
      category: "Data Structures",
      name: "Lists (vectors)",
      signature: "std::vector<int>{…} · .size() · .at(i)",
      summary:
        "DimensionalCoder models lists as std::vector<int> so they can grow and be sorted. Include <vector> and <algorithm>.",
      example: "#include <vector>\nstd::vector<int> items{3, 1, 2};\nstd::sort(items.begin(), items.end());",
    },
    {
      category: "Strings",
      name: "Strings",
      signature: "std::string(\"text\") · .size() · +",
      summary:
        "std::string supports +, ==, .find and stream output. Raw char* literals do not, which is why DimensionalCoder wraps text in std::string.",
      example: "auto name = std::string(\"studio\");\nstd::cout << name + \"!\" << std::endl;",
    },
    {
      category: "Language",
      name: "Comments",
      signature: "// comment",
      summary: "Single-line comments start with //; /* … */ spans lines.",
      example: "// explain the next step",
    },
    {
      category: "Language",
      name: "Build and run",
      signature: "g++ -std=c++17 main.cpp -o main",
      summary: `File: ${LANGUAGE_FILES.cpp}. C++17 is required (std::clamp, if-init).`,
      example: "g++ -std=c++17 main.cpp -o main && ./main",
    },
  ],
  csharp: [
    {
      category: "Language",
      name: "Program entry",
      signature: "class Program { static void Main() { … } }",
      summary:
        "The runtime looks for a static Main. DimensionalCoder emits one class holding the helper methods, your functions and Main.",
      example: "class Program {\n    static void Main() {\n    }\n}",
    },
    {
      category: "I/O",
      name: "Write to stdout",
      signature: "Console.WriteLine(value);",
      summary: "From System. WriteLine adds a newline; Write does not.",
      example: "using System;\n\nConsole.WriteLine(42);",
    },
    {
      category: "Language",
      name: "Variables and types",
      signature: "var name = value;",
      summary:
        "var infers the static type at compile time. int, double, bool, string and List<int> are the common results.",
      example: "var count = 0;\nvar title = \"studio\";",
    },
    {
      category: "Language",
      name: "Conditionals",
      signature: "if (cond) { } else { }",
      summary: "Conditions must be bool, not numbers, which is stricter than C++.",
      example: "if (count > 0) {\n    Console.WriteLine(count);\n} else {\n    Console.WriteLine(0);\n}",
    },
    {
      category: "Language",
      name: "Loops",
      signature: "while (cond) { }",
      summary: "Repeats while the condition is true; foreach walks a collection.",
      example: "while (count < 3) {\n    count = count + 1;\n}",
    },
    {
      category: "Functions",
      name: "Functions",
      signature: "static dynamic name() { return …; }",
      summary:
        "Functions are static members of Program. dynamic lets a function return any value without annotations.",
      example: "static dynamic total() {\n    return 1 + 2;\n}",
    },
    {
      category: "Data Structures",
      name: "Lists",
      signature: "new List<int>{…} · .Count · .Add() · .Sort()",
      summary:
        "List<int> is the growable collection; Count is its length. Include System.Collections.Generic.",
      example: "using System.Collections.Generic;\nvar items = new List<int>{3, 1, 2};\nitems.Sort();\nConsole.WriteLine(items.Count);",
    },
    {
      category: "Strings",
      name: "Strings",
      signature: '"text" · .Length · .ToUpper() · .Contains()',
      summary:
        "string is immutable and supports +, indexing, and the usual methods; comparisons are case-sensitive.",
      example: 'Console.WriteLine("  hi  ".Trim().ToUpper());',
    },
    {
      category: "Language",
      name: "Comments",
      signature: "// comment",
      summary: "Single-line comments use //; /* … */ spans lines. /// documents members.",
      example: "// explain the next step",
    },
    {
      category: "Language",
      name: "Build and run",
      signature: "dotnet run",
      summary: `File: ${LANGUAGE_FILES.csharp}. Needs a console project: dotnet new console, then replace Program.cs.`,
      example: "dotnet new console\ndotnet run",
    },
  ],
  go: [
    {
      category: "Language",
      name: "Program entry",
      signature: "package main + func main()",
      summary:
        "A Go program is a main package with a main function. Every file starts with the package clause.",
      example: "package main\n\nfunc main() {\n}",
    },
    {
      category: "I/O",
      name: "Write to stdout",
      signature: "fmt.Println(value)",
      summary: 'Needs import "fmt". Println separates arguments with spaces and adds a newline.',
      example: 'package main\n\nimport "fmt"\n\nfunc main() {\n    fmt.Println(42)\n}',
    },
    {
      category: "Language",
      name: "Variables and types",
      signature: "name := value",
      summary:
        "Short declaration infers the type. Every declared variable must be used or the program will not compile.",
      example: "count := 0\ntitle := \"studio\"",
    },
    {
      category: "Language",
      name: "Conditionals",
      signature: "if cond { } else { }",
      summary: "Conditions are unparenthesised and must be bool. Braces are always required.",
      example: "if count > 0 {\n    fmt.Println(count)\n} else {\n    fmt.Println(0)\n}",
    },
    {
      category: "Language",
      name: "Loops",
      signature: "for cond { }",
      summary: "Go has one loop keyword: for. With a single condition it behaves like while.",
      example: "for count < 3 {\n    count = count + 1\n}",
    },
    {
      category: "Functions",
      name: "Functions",
      signature: "func name() int { return … }",
      summary: "Return types follow the parameter list. A function without a return type returns nothing.",
      example: "func total() int {\n    return 1 + 2\n}",
    },
    {
      category: "Data Structures",
      name: "Slices",
      signature: "[]int{…} · append() · len() · sort.Ints()",
      summary:
        "Slices are the growable list. append returns a new slice, len is a builtin, and sort.Ints sorts in place.",
      example: 'import "sort"\nitems := []int{3, 1, 2}\nsort.Ints(items)\nitems = append(items, 4)',
    },
    {
      category: "Strings",
      name: "Strings",
      signature: '"text" · len(s) · strings.ToUpper(s)',
      summary:
        "Strings are immutable UTF-8 bytes; len returns bytes. The strings package holds ToUpper, TrimSpace, Contains and friends.",
      example: 'import "strings"\nfmt.Println(strings.ToUpper("  hi  "))',
    },
    {
      category: "Language",
      name: "Comments",
      signature: "// comment",
      summary: "Line comments use //; /* … */ spans lines. Package and exported names are documented above them.",
      example: "// explain the next step",
    },
    {
      category: "Language",
      name: "Build and run",
      signature: "go run main.go",
      summary: `File: ${LANGUAGE_FILES.go}. Unused imports and variables are compile errors, so imports are emitted only when used.`,
      example: "go run main.go",
    },
  ],
  rust: [
    {
      category: "Language",
      name: "Program entry",
      signature: "fn main() { }",
      summary: "Execution starts in main. A single file with no dependencies compiles with rustc.",
      example: "fn main() {\n}",
    },
    {
      category: "I/O",
      name: "Write to stdout",
      signature: 'println!("{}", value);',
      summary:
        "The println! macro formats with {}. Use {:?} for values without Display, such as vectors.",
      example: "let items = vec![1, 2, 3];\nprintln!(\"{:?}\", items);",
    },
    {
      category: "Language",
      name: "Variables and types",
      signature: "let mut name = value;",
      summary:
        "Bindings are immutable unless marked mut, which DimensionalCoder adds so assignment nodes work.",
      example: "let mut count = 0;\nlet title = \"studio\";",
    },
    {
      category: "Language",
      name: "Conditionals",
      signature: "if cond { } else { }",
      summary: "Conditions are unparenthesised and must be bool. if is an expression, so it can yield a value.",
      example: "if count > 0 {\n    println!(\"{}\", count);\n} else {\n    println!(\"0\");\n}",
    },
    {
      category: "Language",
      name: "Loops",
      signature: "while cond { }",
      summary: "while, loop and for … in … cover repetition. loop repeats forever unless broken.",
      example: "while count < 3 {\n    count += 1;\n}",
    },
    {
      category: "Functions",
      name: "Functions",
      signature: "fn name() -> i64 { return …; }",
      summary: "Return types follow ->. DimensionalCoder uses i64 for numeric values.",
      example: "fn total() -> i64 {\n    return 1 + 2;\n}",
    },
    {
      category: "Data Structures",
      name: "Vectors",
      signature: "vec![…] · .len() · .push() · .sort()",
      summary:
        "Vec<i64> is the growable list. Indexing with [] panics when out of range; .get() returns an Option.",
      example: "let mut items = vec![3, 1, 2];\nitems.sort();\nitems.push(4);\nprintln!(\"{:?}\", items);",
    },
    {
      category: "Strings",
      name: "Strings",
      signature: '"text" · String · .len() · .to_uppercase()',
      summary:
        "&str is a borrowed view, String owns its bytes. Most methods exist on both through deref; + needs a String on the left.",
      example: 'let name = String::from("studio");\nprintln!("{}", name.to_uppercase());',
    },
    {
      category: "Language",
      name: "Comments",
      signature: "// comment",
      summary: "Line comments use //; /// documents the following item; /* … */ spans lines.",
      example: "// explain the next step",
    },
    {
      category: "Language",
      name: "Build and run",
      signature: "rustc main.rs",
      summary: `File: ${LANGUAGE_FILES.rust}. No external crates are used, so a plain rustc invocation is enough.`,
      example: "rustc main.rs && ./main",
    },
  ],
  asm: [
    {
      category: "Language",
      name: "Program entry",
      signature: "_start: in .section .text",
      summary:
        "Without a C runtime the kernel jumps straight to _start. DimensionalCoder ends the program with the exit syscall (rax = 60).",
      example: ".section .text\n.globl _start\n_start:\n    movq $60, %rax\n    xorl %edi, %edi\n    syscall",
    },
    {
      category: "I/O",
      name: "Write to stdout",
      signature: "write syscall, rax = 1",
      summary:
        "Set rax=1, rdi=1 (stdout), rsi=buffer, rdx=length, then syscall. DimensionalCoder also emits __print_int to format integers.",
      example: "movq $1, %rax\nmovq $1, %rdi\nmovq $buffer, %rsi\nmovq $5, %rdx\nsyscall",
    },
    {
      category: "Language",
      name: "Values and registers",
      signature: "rax · rcx · rdx · rdi · rsi",
      summary:
        "DimensionalCoder numbers are 64-bit integers. Booleans are 0/1; strings are pointers to a length-prefixed byte block in .rodata.",
      example: "movq $42, %rax\npushq %rax",
    },
    {
      category: "Language",
      name: "Arithmetic",
      signature: "addq · subq · imulq · idivq",
      summary:
        "Operate on registers. Division needs cqto to sign-extend rax into rdx before idivq; the remainder lands in rdx.",
      example: "popq %rcx\npopq %rax\naddq %rcx, %rax\npushq %rax",
    },
    {
      category: "Language",
      name: "Conditionals",
      signature: "cmpq · je · jne · jl · jg",
      summary:
        "Compare, then branch. DimensionalCoder's If node pops the condition and jumps when it is zero.",
      example: "popq %rax\ntestq %rax, %rax\nje .Lif0_end",
    },
    {
      category: "Language",
      name: "Loops",
      signature: "labels + conditional jumps",
      summary:
        "A while loop is a label, a test that jumps past the body, the body, and a jump back to the label.",
      example: ".Lw0_begin:\n    # condition\n    je .Lw0_end\n    # body\n    jmp .Lw0_begin\n.Lw0_end:",
    },
    {
      category: "Language",
      name: "Functions",
      signature: "call · ret · return value in rax",
      summary:
        "call pushes the return address. DimensionalCoder passes no parameters and returns values in rax.",
      example: "call fn_total\npushq %rax",
    },
    {
      category: "Language",
      name: "Variables",
      signature: ".section .bss · movq",
      summary:
        "Variables are 8-byte slots in .bss. Load with movq slot(%rip), store with movq %rax, slot(%rip).",
      example: "movq %rax, var_count(%rip)\npushq var_count(%rip)",
    },
    {
      category: "Language",
      name: "Comments",
      signature: "# comment",
      summary: "Assembly comments start with #. DimensionalCoder annotates every emitted block.",
      example: "# explain the next step",
    },
    {
      category: "Language",
      name: "Build and run",
      signature: "gcc -nostdlib main.s -o main",
      summary: `File: ${LANGUAGE_FILES.asm}. Linux x86-64 only: the program talks to the kernel through syscalls and needs no libc.`,
      example: "gcc -nostdlib main.s -o main && ./main",
    },
  ],
  java: [
    {
      category: "Language",
      name: "Program entry",
      signature: "public static void main(String[] args)",
      summary: `File: ${LANGUAGE_FILES.java}. Everything the graph does sits in main(); functions become static methods on the same class. The file name must match the public class name.`,
      example: 'public class Main {\n    public static void main(String[] args) {\n        System.out.println("hello");\n    }\n}',
    },
    {
      category: "Language",
      name: "Variables and types",
      signature: "long · double · boolean · String · List<Long>",
      summary:
        "Java needs an explicit type per variable. DimensionalCoder uses long for every number, String for text, boolean for flags and List<Long> for lists, declared as `long count = 0;`.",
      example: "long count = 0;\nString name = \"studio\";\nboolean ok = true;",
    },
    {
      category: "I/O",
      name: "Write to stdout",
      signature: "System.out.println(value)",
      summary:
        "Prints a value and a newline. A list prints its elements in brackets, because List.toString covers the whole collection.",
      example: 'System.out.println("hello");\nSystem.out.println(new ArrayList<>(Arrays.asList(1L, 2L)));',
    },
    {
      category: "Language",
      name: "Conditionals",
      signature: "if (condition) { } else { }",
      summary:
        "Braced conditions. Comparisons produce boolean values that plug straight into the If node's Condition pin.",
      example: "if (count > 3) {\n    System.out.println(\"many\");\n} else {\n    System.out.println(\"few\");\n}",
    },
    {
      category: "Language",
      name: "Loops",
      signature: "while (condition) { }",
      summary:
        "The While node becomes a braced while loop. Update a variable inside the body so the condition can eventually turn false.",
      example: "long i = 0;\nwhile (i < 5) {\n    i = (i + 1);\n}",
    },
    {
      category: "Functions",
      name: "Methods",
      signature: "static long name() { }",
      summary:
        "A Function node becomes a private static method that returns long, String, boolean or List<Long>; a body with no Return emits void. Call it by name from the graph.",
      example: "static long addTwo() {\n    return (1 + 2);\n}",
    },
    {
      category: "Data Structures",
      name: "Lists",
      signature: "List<Long> · ArrayList · Arrays.asList",
      summary:
        "Lists are ArrayList<Long>. The generated class includes studioAppend, studioSort, studioReverse, studioSum and studioIndexOf helpers so list operations stay expressions.",
      example: "List<Long> nums = new ArrayList<>(Arrays.asList(3L, 1L, 2L));\nSystem.out.println(studioSort(nums));",
    },
    {
      category: "Strings",
      name: "Text",
      signature: "String · + · .length()",
      summary:
        "Text is an immutable String; + concatenates. Note that Java compares text with .equals rather than ==, so use the Contains or Starts With nodes for text comparisons.",
      example: 'String msg = ("hello " + "world");\nSystem.out.println(msg.length());',
    },
    {
      category: "Language",
      name: "Build and run",
      signature: "javac Main.java && java Main",
      summary: `File: ${LANGUAGE_FILES.java}. The generated class is public, so the file must be named Main.java. Any JDK 8 or newer compiles it.`,
      example: "javac Main.java && java Main",
    },
  ],
  lua: [
    {
      category: "Language",
      name: "Program entry",
      signature: "main.lua — one chunk, top to bottom",
      summary: `File: ${LANGUAGE_FILES.lua}. Lua runs a file as one chunk, so the Start node becomes the first statement and no main() wrapper is written.`,
      example: 'print("hello")',
    },
    {
      category: "I/O",
      name: "Write to stdout",
      signature: "print(value)",
      summary:
        "print writes each value and a newline. A table on its own prints as an address, so the Print node formats lists with a small dc_show helper that gives the same `[3, 1, 2]` text the other targets print.",
      example: 'print("hello")\nprint(42)',
    },
    {
      category: "Language",
      name: "Variables and types",
      signature: "local name = value",
      summary:
        "Values are dynamically typed. `local` scopes a name to its block, which is what the Declare node writes; an assignment without it would reach the global table.",
      example: 'local count = 0\nlocal title = "studio"',
    },
    {
      category: "Language",
      name: "Conditionals",
      signature: "if condition then … elseif … else … end",
      summary:
        "Blocks end with `end`, and only nil and false are falsey — 0 and \"\" are true, unlike Python. Comparisons return real booleans, which is what the If node's Condition pin expects.",
      example: "if count > 0 then\n    print(count)\nelse\n    print(0)\nend",
    },
    {
      category: "Language",
      name: "Loops",
      signature: "while condition do … end · for _, item in ipairs(items) do … end",
      summary:
        "The While node becomes `while … do … end`; For Each walks a table with `ipairs` (or is a numeric `for i = a, b` when the header was a range). There is no `continue`: the generator writes `goto continue` and a label at the end of the loop.",
      example: "while count < 3 do\n    count = count + 1\nend",
    },
    {
      category: "Functions",
      name: "Functions",
      signature: "local function name(a, b) … end",
      summary:
        "Functions are values declared with `local function`. Arguments are positional; the Return node's value is what the function hands back, and a function with no Return gives nothing.",
      example: "local function addTwo(a, b)\n    return a + b\nend",
    },
    {
      category: "Data Structures",
      name: "Tables (lists)",
      signature: "{3, 1, 2} · #items · table.sort",
      summary:
        "A list is a table with integer keys. Lua counts from 1, so the generator adds one to every index the canvas supplies (and takes one off in `list.indexOf`), which keeps the graph's 0-based model. `#items` is the length.",
      example: "local items = {3, 1, 2}\ntable.sort(items)\nprint(#items)",
    },
    {
      category: "Strings",
      name: "Strings",
      signature: '"text" · .. · #s · string.upper(s)',
      summary:
        "Text is a byte string; `..` concatenates and `#s` counts bytes. Functions live in the `string` table and can also be called as methods, `s:upper()`.",
      example: 'print(string.upper("  hi  "))',
    },
    {
      category: "Language",
      name: "Comments",
      signature: "-- comment",
      summary: "A line comment starts with `--`; `--[[ … ]]` spans lines.",
      example: "-- explain the next step",
    },
    {
      category: "Language",
      name: "Build and run",
      signature: "lua main.lua",
      summary: `File: ${LANGUAGE_FILES.lua}. Needs Lua 5.3 or newer: floor division, bitwise operators and integer subtypes all arrived there.`,
      example: "lua main.lua",
    },
  ],
  perl: [
    {
      category: "Language",
      name: "Program entry",
      signature: "main.pl — one script, top to bottom",
      summary: `File: ${LANGUAGE_FILES.perl}. Perl runs the file as one script; the generated file starts with a shebang, \`use strict;\` and \`use warnings;\`, then the graph's statements.`,
      example: 'print "hello", "\\n";',
    },
    {
      category: "I/O",
      name: "Write to stdout",
      signature: 'print value, "\\n";',
      summary:
        "print takes a list of values. The Print node adds the newline itself and formats lists through a helper, so a list prints as `[3, 1, 2]` like it does in Python.",
      example: 'print "hello", "\\n";\nprint 42, "\\n";',
    },
    {
      category: "Language",
      name: "Variables and types",
      signature: "my $name = value; · my @list = (…);",
      summary:
        "A scalar (`$`) holds a number or text; an array (`@`) holds a list. The sigil follows the value's type, and `my` declares it in the current scope — `use strict` requires it.",
      example: 'my $count = 0;\nmy $title = "studio";\nmy @nums = (3, 1, 2);',
    },
    {
      category: "Language",
      name: "Conditionals",
      signature: "if ($condition) { … } else { … }",
      summary:
        "Braced blocks; 0, \"\" and undef are false. Text compares with `eq`/`ne` and numbers with `==`/`!=`, and the generator picks the pair from the operand type.",
      example: 'if ($count > 0) {\n    print $count, "\\n";\n} else {\n    print 0, "\\n";\n}',
    },
    {
      category: "Language",
      name: "Loops",
      signature: "while ($c) { … } · for my $item (@items) { … }",
      summary:
        "The While node becomes `while (…) { … }` and For Each walks an array with `for my $item (@items)`. `last` leaves a loop and `next` skips an iteration — that is what Break and Continue emit.",
      example: "while ($count < 3) {\n    $count = $count + 1;\n}",
    },
    {
      category: "Functions",
      name: "Functions",
      signature: "sub name { my ($a, $b) = @_; … }",
      summary:
        "A Function node becomes a `sub`; Perl passes arguments in `@_`, so the body starts by copying them into named scalars. Return hands a value back.",
      example: "sub addTwo {\n    my ($a, $b) = @_;\n    return $a + $b;\n}",
    },
    {
      category: "Data Structures",
      name: "Arrays (lists)",
      signature: "(3, 1, 2) · scalar(@a) · sort { $a <=> $b } @a",
      summary:
        "A list is an array. `scalar(@a)` is its length, `$a[0]` an element, `sort` returns a new list and `reverse` flips one. List results are copied, so the source list is unchanged.",
      example: "my @nums = (3, 1, 2);\nmy @ordered = sort { $a <=> $b } @nums;\nprint scalar(@ordered), \"\\n\";",
    },
    {
      category: "Strings",
      name: "Strings",
      signature: '"text" · . · length($s) · uc($s)',
      summary:
        "Text and numbers share a scalar. `.` concatenates, `length` counts characters, and the case helpers are `uc` and `lc`. Double-quoted text interpolates `$` and `@`, so the generator escapes them.",
      example: 'print uc("  hi  "), "\\n";',
    },
    {
      category: "Language",
      name: "Comments",
      signature: "# comment",
      summary: "Everything after `#` on a line is ignored; POD blocks document modules.",
      example: "# explain the next step",
    },
    {
      category: "Language",
      name: "Build and run",
      signature: "perl main.pl",
      summary: `File: ${LANGUAGE_FILES.perl}. Any Perl 5 runs it; the numeric helpers use POSIX, which ships with core Perl.`,
      example: "perl main.pl",
    },
  ],
  sql: [
    {
      category: "Language",
      name: "Program entry",
      signature: "DO $$ … $$;",
      summary: `File: ${LANGUAGE_FILES.sql}. Plain SQL has no variables, branches or loops, so the graph is emitted as one anonymous PL/pgSQL block. Statements run top to bottom when the script is sent to PostgreSQL.`,
      example: "DO $$\nBEGIN\n    RAISE NOTICE '%', 42;\nEND\n$$;",
    },
    {
      category: "Language",
      name: "Variables and types",
      signature: "DECLARE name bigint; · bigint · text · boolean · bigint[]",
      summary:
        "PL/pgSQL needs every variable declared before the first statement, so DimensionalCoder collects them into the block's DECLARE section. Numbers are bigint, text is text, flags are boolean and lists are bigint arrays.",
      example: "DECLARE\n    count bigint;\n    name text;\nBEGIN\n    count := 0;\n    name := 'studio';",
    },
    {
      category: "I/O",
      name: "Write to stdout",
      signature: "RAISE NOTICE '%', value",
      summary:
        "SQL has no stdout inside a function, so printed values become NOTICE messages. psql shows them as `NOTICE:  42` lines while the script runs.",
      example: "RAISE NOTICE '%', 'hello';",
    },
    {
      category: "Language",
      name: "Conditionals",
      signature: "IF condition THEN … ELSE … END IF;",
      summary:
        "A PL/pgSQL IF statement. Comparisons return boolean values, exactly what the If node's Condition pin expects.",
      example: "IF count > 3 THEN\n    RAISE NOTICE '%', 'many';\nELSE\n    RAISE NOTICE '%', 'few';\nEND IF;",
    },
    {
      category: "Language",
      name: "Loops",
      signature: "WHILE condition LOOP … END LOOP;",
      summary:
        "The While node becomes a PL/pgSQL WHILE loop. Variables are assigned with := so the condition can change inside the body.",
      example: "WHILE i < 5 LOOP\n    i := (i + 1);\nEND LOOP;",
    },
    {
      category: "Functions",
      name: "Functions",
      signature: "CREATE OR REPLACE FUNCTION name() RETURNS bigint AS $$ … $$",
      summary:
        "A Function node is emitted as a real PostgreSQL function before the DO block, with its own DECLARE section, so the main flow can call it by name.",
      example: "CREATE OR REPLACE FUNCTION addTwo() RETURNS bigint AS $$\nBEGIN\n    RETURN (1 + 2);\nEND;\n$$ LANGUAGE plpgsql;",
    },
    {
      category: "Data Structures",
      name: "Lists",
      signature: "bigint[] · unnest · ARRAY(…)",
      summary:
        "Lists are bigint arrays. Sorting and reversing expand the array with unnest and rebuild it with ARRAY(…), and Sum adds the elements up.",
      example: "nums := ARRAY[3, 1, 2]::bigint[];\nordered := ARRAY(SELECT x FROM unnest(nums) AS x ORDER BY x);",
    },
    {
      category: "Strings",
      name: "Text",
      signature: "text · || · length() · position()",
      summary:
        "Text is the text type; || concatenates. Every string helper maps to a built-in SQL function such as upper, btrim, replace or substr, and indices are shifted so they stay zero-based like the rest of DimensionalCoder.",
      example: "msg := ('hello ' || 'world');\nRAISE NOTICE '%', position('world' in msg) - 1;",
    },
    {
      category: "Language",
      name: "Build and run",
      signature: "psql -f main.sql",
      summary: `File: ${LANGUAGE_FILES.sql}. Run it against any PostgreSQL 11+ database. The script creates no tables and drops nothing; it only declares variables and prints NOTICE lines.`,
      example: "psql -d postgres -f main.sql",
    },
  ],
};

const cache = new Map<LanguageId, DocEntry[]>();

/** Everything DimensionalCoder can emit for one target, core syntax first. */
export function docsFor(language: LanguageId): DocEntry[] {
  const cached = cache.get(language);
  if (cached) return cached;

  const library = BUILTIN_SPECS.map((spec) => {
    const emitter = spec.emit[language];
    const args = spec.params.map((p, i) => p.id || `arg${i + 1}`);
    const example = emitter
      ? emitter(args, { ...docsCtx, types: spec.params.map((p) => p.type) })
      : "";
    return {
      category: spec.domain,
      name: spec.label,
      signature: spec.api[language] ?? "not available in this target",
      summary: spec.summary,
      example,
    } satisfies DocEntry;
  });

  // The Import node's catalog is the per-target library reference: standard
  // libraries and the specialized packages people install on top of them.
  const packages = librariesFor(language).map((entry) => {
    const line = entry.imports[language] ?? "";
    const install = libraryInstall(language, entry.id);
    return {
      category: "Libraries",
      name: `${entry.label} · ${entry.group}`,
      signature: line,
      summary: install ? `${entry.summary} Install: ${install}` : entry.summary,
      example: entry.examples?.[language] ?? line,
      notes: libraryTeachingNotes(entry.id, entry.group),
    } satisfies DocEntry;
  });

  const entries = [...CORE[language], ...EXTRA[language], ...ECOSYSTEM[language], ...packages, ...library];
  cache.set(language, entries);
  return entries;
}

export function categoriesFor(language: LanguageId): string[] {
  const present = new Set(docsFor(language).map((entry) => entry.category));
  return CATEGORY_ORDER.filter((category) => present.has(category));
}

export function languageTitle(language: LanguageId): string {
  return LANGUAGE_LABELS[language];
}
