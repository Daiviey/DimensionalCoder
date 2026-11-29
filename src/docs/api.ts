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
  css: [
    {
      category: "Language",
      name: "Program entry",
      signature: "styles.css · <link rel=\"stylesheet\">",
      summary:
        "Nothing runs: a stylesheet is read by the browser and applied to the document. This target writes the graph's declarations as custom properties inside `:root`, so every value is available as `var(--name)`.",
      example: ":root {\n  --gap: 8px;\n  --total: calc(2 + 3);\n}",
    },
    {
      category: "Language",
      name: "Imports",
      signature: '@import url("theme.css");',
      summary:
        "An Import node becomes `@import`, which must precede every rule except `@charset` and `@layer`. Anything that is not an `@import` is written as a comment and reported.",
      example: '@import url("theme.css");\n\n:root {\n  --gap: 8px;\n}',
    },
    {
      category: "Math",
      name: "Arithmetic needs calc",
      signature: "calc(a + b)",
      summary:
        "CSS has no expressions outside `calc()`, so the generator wraps every arithmetic node. Each variable reference is `var(--name)`, which makes the output composable with hand-written rules.",
      example: ":root {\n  --gap: 8px;\n  --double: calc(var(--gap) * 2);\n  --offset: calc(var(--double) - 4px);\n}",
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
  javascript: [
    {
      category: "Language",
      name: "Program entry",
      signature: "main.mjs · node main.mjs",
      summary:
        "The generated file is an ES module. The Start node becomes its first statement; imports sit above it and functions below it, in the order Node needs them.",
      example: 'console.log("hello");',
    },
    {
      category: "I/O",
      name: "Write to stdout",
      signature: "console.log(value)",
      summary:
        "console.log writes any value and a newline. Lists and records are printed through a helper so they read like Python's, while numbers, text and booleans print directly.",
      example: "console.log(42);\nconsole.log([1, 2, 3]);",
    },
    {
      category: "Language",
      name: "Declarations",
      signature: "let name = value; · const name = value;",
      summary:
        "The generator writes `let` for a declared variable, because a graph may assign to it again later. `const` would be tighter for values that never change and is a safe manual edit.",
      example: 'let count = 0;\ncount += 1;\nlet label = "items";',
    },
  ],
  typescript: [
    {
      category: "Language",
      name: "Program entry",
      signature: "main.ts · npx tsc main.ts --target es2022",
      summary:
        "The generated file is a TypeScript module: JavaScript with annotations on function parameters and return values. Declarations use `let` with an inferred type so a variable may change type the way it can in the source graph.",
      example: 'function greet(name: string): string {\n  return `hello ${name}`;\n}\n\nconsole.log(greet("studio"));',
    },
    {
      category: "I/O",
      name: "Write to stdout",
      signature: "console.log(value)",
      summary:
        "console.log writes any value and a newline. The list/record formatter is typed, so `strict` accepts the generated helper without casts.",
      example: "console.log(42);\nconsole.log([1, 2, 3]);",
    },
    {
      category: "Concepts",
      name: "Function signatures carry types",
      signature: "function name(a: number): number",
      summary:
        "A Function node's parameter and return types come from the graph's port types: number maps to number, text to string, a list to number[], a record to Record<string, unknown>.`, A function with no return port is typed void.",
      example: "function double(value: number): number {\n  return value * 2;\n}",
    },
  ],
  php: [
    {
      category: "Language",
      name: "Program entry",
      signature: "index.php · php index.php",
      summary:
        "The generated file opens with `<?php` and `declare(strict_types=1);`, then runs top to bottom. Variables carry their `$` sigil and text is joined with `.`.",
      example: '<?php\n\ndeclare(strict_types=1);\n\n$name = "studio";\necho "hello {$name}" . PHP_EOL;',
    },
    {
      category: "I/O",
      name: "Write to stdout",
      signature: "echo value . PHP_EOL",
      summary:
        "The Print node becomes `echo`, which keeps text unquoted the way Python's print does. Lists and records go through a formatter so they read as [3, 1, 2] instead of PHP's Array.",
      example: "echo 42 . PHP_EOL;\necho dc_show([1, 2, 3]) . PHP_EOL;",
    },
    {
      category: "Language",
      name: "Arrays and text",
      signature: "[1, 2, 3] · 'a' . 'b'",
      summary:
        "A list literal is a PHP array; the same type also serves as a dictionary. Concatenation uses `.`, and a list grows with array_merge because `+` on arrays is a key union, not an append.",
      example: '$items = [1, 2, 3];\n$items = array_merge($items, [4]);\n$label = "count: " . count($items);',
    },
  ],
  swift: [
    {
      category: "Language",
      name: "Program entry",
      signature: "main.swift · swift main.swift",
      summary:
        "Swift runs top-level code in a file named `main.swift`. The Start node becomes the first statement, functions are collected above it, and braces close every block.",
      example: 'import Foundation\n\nvar total = 2 + 3\nprint(total)',
    },
    {
      category: "I/O",
      name: "Write to stdout",
      signature: "print(value)",
      summary:
        "The Print node becomes `print`. Lists and dictionaries go through `studioShow`, because Swift's own printing puts quotes around every string.",
      example: 'print("hello")\nprint(studioShow([3, 1, 2]))',
    },
  ],
  pascal: [
    {
      category: "Language",
      name: "Program structure",
      signature: "program Main; · var · begin … end.",
      summary:
        "A Pascal program declares its variables in a `var` block, then runs the statements between `begin` and `end.`. Declare nodes become assignments to variables the generator hoists into that block.",
      example: 'program Main;\n\n{$mode objfpc}{$H+}\n\nuses SysUtils, Math;\n\nvar\n  total: Double;\n\nbegin\n  total := 2 + 3;\n  writeln(total);\nend.',
    },
    {
      category: "I/O",
      name: "Write to stdout",
      signature: "writeln(value)",
      summary:
        "The Print node becomes `writeln`. Numbers go through `StudioNum` so a whole number prints as `5` rather than Pascal's `5.0000000000000000E+000`.",
      example: "writeln(StudioNum(5));",
    },
  ],
  c: [
    {
      category: "Language",
      name: "Program structure",
      signature: "int main(void) · #include <stdio.h>",
      summary:
        "C runs from `main`. The Start node becomes the body of `main`, functions are declared with prototypes above it, and every value has a concrete type: numbers are `long long`, text is `const char *` and a boolean is `int`.",
      example: "#include <stdio.h>\n\nint main(void) {\n    long long total = 2 + 3;\n    printf(\"%lld\\n\", total);\n    return 0;\n}",
    },
    {
      category: "I/O",
      name: "Write to stdout",
      signature: "printf(\"%lld\\n\", value)",
      summary:
        "The Print node becomes `printf` with the format that matches the value: `%lld` for a whole number, `%s` for text and `%d` for a boolean.",
      example: 'printf("%s\\n", "hello");\nprintf("%lld\\n", 42LL);',
    },
  ],
  cilk: [
    {
      category: "Concurrency",
      name: "cilk_for",
      signature: "cilk_for (long long i = 0; i < n; i++)",
      summary:
        "Cilk adds parallel loops to C. A counted For writes `cilk_for` when the step is 1, which lets the runtime divide the iterations across workers; every other loop stays an ordinary `for`.",
      example: "#include <cilk/cilk.h>\n\ncilk_for (long long i = 0; i < 8; i++) {\n    printf(\"%lld\\n\", i);\n}",
    },
    {
      category: "Tooling",
      name: "Compiling a Cilk file",
      signature: "cc -fcilkplus main.cilk.c -o main",
      summary:
        "A Cilk file needs a compiler with Cilk Plus support (GCC 5–7 with `-fcilkplus`, or Intel's compiler). Without it the file is still valid C except for `cilk_for` and the header.",
      example: "cc -fcilkplus -O2 main.cilk.c -o main",
    },
  ],
  zig: [
    {
      category: "Language",
      name: "Program structure",
      signature: "pub fn main() void · const std = @import(\"std\");",
      summary:
        "Zig runs from `main`. The Start node becomes its body, functions are written above it, and every value is typed: whole numbers are `i64`, text is `[]const u8` and a boolean is `bool`.",
      example: 'const std = @import("std");\n\npub fn main() void {\n    var total: i64 = 2 + 3;\n    std.debug.print("{d}\\n", .{total});\n}',
    },
    {
      category: "I/O",
      name: "Write to stdout",
      signature: 'std.debug.print("{d}\\n", .{value})',
      summary:
        "The Print node becomes `std.debug.print` with the format that matches the value: `{d}` for a whole number, `{s}` for text and `{}` for a boolean. Zig's format strings are checked at compile time.",
      example: 'std.debug.print("{s}\\n", .{"hello"});\nstd.debug.print("{d}\\n", .{42});',
    },
  ],
  lisp: [
    {
      category: "Language",
      name: "Forms and blocks",
      signature: "(defparameter x 5) · (progn … ) · (format t \"~a~%\" x)",
      summary:
        "Lisp code is a sequence of forms. A block is a form that opens two parens — the operator and a `progn` — so every construct closes with `))`. Declarations are `defparameter`, later writes are `setq`.",
      example:
        '(defparameter total (+ 2 3))\n(format t "~a~%" total)\n(if (> total 4) (progn (format t "large~%")) (progn (format t "small~%")))',
    },
    {
      category: "Language",
      name: "Numbers and printing",
      signature: "(+ a b) · (mod a b) · (format t \"~a~%\" value)",
      summary:
        "Arithmetic is prefix and exact. `mod` follows the divisor's sign like Python's `%`; `/` produces an exact rational rather than a float. `format` with `~a~%` prints a value and a newline.",
      example: '(format t "~a~%" (mod 17 5))\n(format t "~a~%" (/ 7 2))',
    },
  ],
  ruby: [
    {
      category: "Language",
      name: "Program entry",
      signature: "main.rb · ruby main.rb",
      summary:
        "Ruby runs top to bottom. The Start node becomes the first statement of the file, functions are collected above it, and blocks close with `end`.",
      example: 'puts "hello"',
    },
    {
      category: "I/O",
      name: "Write to stdout",
      signature: "puts value",
      summary:
        "puts writes a value and a newline. Lists and hashes print through `studio_show`, so they read the way Python prints them.",
      example: "puts 42\nputs studio_show([1, 2, 3])",
    },
    {
      category: "Language",
      name: "Variables and blocks",
      signature: "name = value · if cond … end",
      summary:
        "Assignment needs no keyword and returns the value. Blocks end with `end`, so the generator writes `end` for If, While, For Each, Function and Try alike.",
      example: 'count = 0\ncount += 1\nif count > 0\n  puts "non-empty"\nend',
    },
  ],
  dart: [
    {
      category: "Language",
      name: "Program entry",
      signature: "main.dart · dart run main.dart",
      summary:
        "Dart needs a `main()` entry point, which the generated file provides; the Start node's statements run inside it and functions are written above.",
      example: 'void main() {\n  print("hello");\n}',
    },
    {
      category: "I/O",
      name: "Write to stdout",
      signature: "print(value)",
      summary:
        "print writes a value and a newline. Lists and maps go through `studioShow`, because Dart prints strings with double quotes inside a list.",
      example: "print(42);\nprint(studioShow([1, 2, 3]));",
    },
    {
      category: "Concepts",
      name: "dynamic declarations",
      signature: "dynamic name = value;",
      summary:
        "The generator declares variables `dynamic` so a name may hold a number and later text, exactly as the source graph allows. Function parameters are dynamic for the same reason.",
      example: "dynamic count = 0;\ncount += 1;\nprint(count);",
    },
  ],
  powershell: [
    {
      category: "Language",
      name: "Program entry",
      signature: "main.ps1 · pwsh main.ps1",
      summary:
        "A script runs top to bottom. Variables carry `$`, comparisons are operators (`-eq`, `-gt`, …) and blocks close with `}`.",
      example: '$name = "studio"\nWrite-Output "hello $name"',
    },
    {
      category: "I/O",
      name: "Write to stdout",
      signature: "Write-Output value",
      summary:
        "Write-Output sends a value down the pipeline. Lists and hashtables print through `StudioShow`, so they read as Python prints them.",
      example: "Write-Output 42\nWrite-Output (StudioShow @(1, 2, 3))",
    },
    {
      category: "Concepts",
      name: "Comparisons are words",
      signature: "-eq · -ne · -lt · -gt · -and · -or",
      summary:
        "PowerShell spells comparisons as operators instead of symbols; the generator maps each graph comparison onto the matching word and writes `-and`/`-or`/`-not` for the logical nodes.",
      example: "if ($count -gt 0 -and $count -lt 10) {\n    Write-Output 'in range'\n}",
    },
  ],
  bash: [
    {
      category: "Language",
      name: "Program entry",
      signature: "main.sh · bash main.sh",
      summary:
        "The generated script starts with a shebang and `set -u`. Start's statements run top to bottom; functions are declared above them and return through stdout.",
      example: "#!/usr/bin/env bash\nset -u\n\necho \"hello\"",
    },
    {
      category: "I/O",
      name: "Write to stdout",
      signature: "echo value",
      summary:
        "echo writes its arguments and a newline. Bash has no typed values, so a boolean prints as 1 or 0 rather than True or False.",
      example: "echo 42\necho \"hello\"",
    },
    {
      category: "Math",
      name: "Integer arithmetic only",
      signature: "$(( a + b ))",
      summary:
        "Every arithmetic node becomes an arithmetic expansion, which works on whole numbers. Division truncates and there is no floating point; a decimal literal is reported and truncated.",
      example: "total=$(( 2 + 3 ))\nrest=$(( 17 % 5 ))\necho $total $rest",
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
  hlsl: [
    {
      category: "Language",
      name: "Shader entry point",
      signature: "float4 main(float2 uv : TEXCOORD0) : SV_Target",
      summary:
        "A shader has no console: the generated file is one pixel shader that runs once per covered pixel and returns its colour. The Start node's statements are the body of main, and the coordinate is available as uv.",
      example:
        "float4 main(float2 uv : TEXCOORD0) : SV_Target\n{\n    return float4(uv.x, uv.y, 0.0, 1.0);\n}",
    },
    {
      category: "Language",
      name: "The output colour",
      signature: "float4 color = float4(0.0, 0.0, 0.0, 1.0);",
      summary:
        "Because there is no Print, the shader returns a colour: color is declared at the top of main, the graph accumulates into it, and main returns it. Assign or Augment the variable named color to decide what the pixel shows.",
      example: "color += 0.25;\ncolor = shade;",
    },
    {
      category: "Language",
      name: "Values and types",
      signature: "float · bool",
      summary:
        "Numbers are float and comparisons are bool; there is no text, list or record in this target, so those nodes are hidden from the palette and reported if a graph still carries them.",
      example: "float shade = (0.25 + 0.5);\nbool bright = (shade > 0.5);",
    },
    {
      category: "Language",
      name: "Conditionals",
      signature: "if (condition) { } else { }",
      summary:
        "Exactly like C: parenthesised condition, braces around each branch. A shader branches per pixel, so the If node is the usual way to pick a colour.",
      example: "if (shade > 0.5) {\n    color += 0.1;\n} else {\n    color += 0.05;\n}",
    },
    {
      category: "Language",
      name: "Loops",
      signature: "for (int i = 0; i < n; i++) · while with a guard",
      summary:
        "Loops must terminate for a shader compiler to unroll or bound them. A counted loop is the C-style for; a While is emitted with an iteration guard of 1024 passes so it can never hang a draw call.",
      example:
        "for (int i = 0; i < 4; i++) {\n    color += float4(0.01, 0.01, 0.01, 0.0);\n}",
    },
    {
      category: "Functions",
      name: "Functions",
      signature: "float name(float a, float b) { … }",
      summary:
        "A Function node becomes a float helper above main and is called by name. Parameters take their type from the values the graph passes, and every path returns a value.",
      example: "float luminance(float r, float g, float b) {\n    return ((r * 0.3) + (g * 0.6));\n}",
    },
    {
      category: "Math",
      name: "Remainder",
      signature: "fmod(a, b)",
      summary:
        "The canvas's Modulo node uses fmod, because HLSL's % operator is integer-only and the canvas's numbers are floats.",
      example: "float rest = fmod(0.75, 0.4);",
    },
    {
      category: "Language",
      name: "Comments",
      signature: "// comment",
      summary: "The Comment node writes a // line, which the compiler ignores.",
      example: "// shade the left half\ncolor = float4(uv.x, 0.0, 0.0, 1.0);",
    },
    {
      category: "Language",
      name: "Not offered for this target",
      signature: "no Print · no Import · no lists · no records · no errors · no text",
      summary:
        "A shader has no output stream, no packages, no container values and no exceptions, so Print, Import, list, record, Raise, Try and text nodes are removed from the palette for this target.",
      example: "// accumulate into color instead of printing",
    },
    {
      category: "Language",
      name: "Build",
      signature: "dxc /T ps_5_0 /E main main.hlsl",
      summary: `File: ${LANGUAGE_FILES.hlsl}. Check syntax compiles it as ps_5_0 with fxc, which ships in the Windows SDK and is found automatically; dxc or a game engine's shader pipeline can build it too (dxc promotes ps_5_0 to 6.0). A shader is drawn by a host, so Run has no program to execute.`,
      example: "fxc -T ps_5_0 -E main main.hlsl -Fo main.cso",
    },
  ],
  rpg: [
    {
      category: "Language",
      name: "Free-form program",
      signature: "**free",
      summary: `File: ${LANGUAGE_FILES.rpg}. The file opens with **free, which switches the whole member to free-form, and every statement below it is written without columns.`,
      example: "**free\n// ILE RPG\ndsply 'hello';",
    },
    {
      category: "Language",
      name: "Declarations",
      signature: "dcl-s name int(20);",
      summary:
        "A Declare node is a dcl-s line with its type: int(20) for a number, varchar(256) for text, ind for a boolean. RPG declares in a section rather than inside a statement, so each scope gets its own: the program's at the top of the member, a procedure's directly after its end-pi, which makes it local to that procedure. The initialising assignment stays where the node was.",
      example: "dcl-s total int(20);\ndcl-s tag varchar(256);\ndcl-s ready ind;",
    },
    {
      category: "Language",
      name: "Printing",
      signature: "dsply value;",
      summary:
        "Print is the DSPLY opcode. It wants character data, so a number is converted with %char on the way in.",
      example: "dsply %char(total);\ndsply tag;",
    },
    {
      category: "Language",
      name: "Conditionals and loops",
      signature: "if (c); … endif; · dow (c); … enddo; · for i = 1 to 3 by 1; … endfor;",
      summary:
        "Each construct has its own closer: endif, enddo and endfor. dow tests before every pass, and a counted loop is the free-form for with a start, an end and a step.",
      example: "if (total > 4);\n  dsply 'more than four';\nelse;\n  dsply 'four or less';\nendif;",
    },
    {
      category: "Functions",
      name: "Subprocedures",
      signature: "dcl-proc name export; dcl-pi *n int(20); … end-pi; … end-proc;",
      summary:
        "A Function node becomes a subprocedure: dcl-proc opens it, dcl-pi declares the return type and the parameters, and end-proc closes it. Call Function calls it by name.",
      example: "dcl-proc twice export;\n  dcl-pi *n int(20);\n    n int(20);\n  end-pi;\n  return (n * 2);\nend-proc;",
    },
    {
      category: "Math",
      name: "Remainder",
      signature: "%rem(a: b)",
      summary:
        "The canvas's Modulo node becomes the %rem built-in, whose two operands are separated by a colon; RPG has no % operator.",
      example: "dcl-s rest int(20);\nrest = %rem(17: 5);",
    },
    {
      category: "Language",
      name: "Not offered for this target",
      signature: "no lists · no records · no exceptions · no for-each · no packages",
      summary:
        "This target has no list or record value, no exception handling the canvas can model, no iterable and no module system, so those nodes are removed from the palette and reported if a graph still carries them.",
      example: "// numbers, text, branches, loops and subprocedures only",
    },
    {
      category: "Language",
      name: "Build",
      signature: "CRTRPGMOD / RPGLE cross-compiler",
      summary: `File: ${LANGUAGE_FILES.rpg}. ILE RPG is compiled by IBM i itself, or by a cross-compiler such as the RPGLE cross-compiler. Neither is on a typical workstation, so Check syntax and Run explain that instead of pretending the file was compiled.`,
      example: "// on IBM i: CRTBNDRPG PGM(MYPGM) SRCFILE(MYLIB/QRPGLESRC)",
    },
  ],
  lean: [
    {
      category: "Language",
      name: "Program block",
      signature: "def main : IO Unit := do",
      summary: `File: ${LANGUAGE_FILES.lean}. The Start node's statements are the body of main, a do block in IO, which is where IO.println may run. Blocks end by indentation rather than by a token.`,
      example: "def main : IO Unit := do\n  IO.println 5",
    },
    {
      category: "Language",
      name: "Declarations and assignment",
      signature: "let mut x : Int := 0 · x := 1",
      summary:
        "A Declare node is `let mut` with the type the value shows; a later write is `:=`. Numbers are Int (Float where the graph writes a decimal), text is String and a boolean is Bool.",
      example: "let mut total : Int := 5\ntotal := total + 1",
    },
    {
      category: "Language",
      name: "Printing",
      signature: "IO.println (value)",
      summary:
        "Print writes a line with IO.println. Text prints as its own characters, a number as its digits and a boolean as true or false.",
      example: "IO.println (\"hello lean\")",
    },
    {
      category: "Language",
      name: "Conditionals and loops",
      signature: "if c then … else … · while c do … · for i in [0:3] do …",
      summary:
        "if/then/else, `while … do` and `for … in … do` all work inside a do block. A list is walked with `for item in items do`, and a counted loop uses Lean's range: a start and a stop.",
      example: "for i in [0:3] do\n  IO.println i",
    },
    {
      category: "Functions",
      name: "Functions",
      signature: "def name (n : Int) : Int := Id.run do … return n",
      summary:
        "A studio Function is pure, so it is `Id.run do`: the same do notation run in the identity monad, with an explicit return for the value. Call Function applies it, and every path of a typed function returns.",
      example: "def twice (n : Int) : Int := Id.run do\n  return n * 2",
    },
    {
      category: "Language",
      name: "Lists and text",
      signature: "[1, 2, 3] · List Int · s ++ t · s.length",
      summary:
        "A list literal is `[1, 2, 3]` typed List Int (or List String), for-each walks it, `++` joins two strings and `.length` measures a string or a list.",
      example: "let mut xs : List Int := [1, 2, 3]\nIO.println (xs.length)",
    },
    {
      category: "Language",
      name: "Not offered for this target",
      signature: "no records · no mutable fields · no exceptions · no context managers",
      summary:
        "A record, a field write, a throw/catch pair and a context manager have no spelling in this target, so those nodes are removed from the palette and reported if a graph still carries them.",
      example: "-- numbers, text, lists, branches, loops and defs",
    },
    {
      category: "Language",
      name: "Build",
      signature: "lean main.lean",
      summary: `File: ${LANGUAGE_FILES.lean}. Check syntax runs \`lean main.lean\`, which typechecks the module without running it, and says so when Lean is not installed (elan install leanprover/lean4:stable). \`lean --run main.lean\` executes the program itself.`,
      example: "lean main.lean",
    },
  ],
  julia: [
    {
      category: "Language",
      name: "Program file",
      signature: "# Julia 1.x · main.jl",
      summary: `File: ${LANGUAGE_FILES.julia}. Julia runs a file from the top down: the Start node's statements execute in order, and every Function node is written above them so the definitions exist before they are called. Blocks close with \`end\`.`,
      example: "total = 2 + 3\nprintln(total)",
    },
    {
      category: "Language",
      name: "Declarations and assignment",
      signature: "name = value · name += value",
      summary:
        "A Declare node is a plain assignment; Julia infers the type from the value and a variable may change type later. A later write is the same assignment, and a compound write uses +=, -=, *= or /=. A missing value is nothing.",
      example: "total = 5\ntotal += 1\nprintln(total)",
    },
    {
      category: "I/O",
      name: "Printing",
      signature: "println(value)",
      summary:
        "Print writes a line with println. Numbers and text print as their own characters; a boolean prints as true or false and a list or record is rendered the way Python prints it, through the studio_show helper the generator writes when a Print needs it.",
      example: "println(\"hello julia\")\nprintln([1, 2, 3])",
    },
    {
      category: "Language",
      name: "Conditionals and loops",
      signature: "if cond … end · while cond … end · for i in (1):(1):(3) … end",
      summary:
        "If is `if cond … else … end` (Julia also has `elseif`), a loop is `while cond … end`, a counted loop is `for i in (start):(step):(stop)` with an inclusive stop, and For Each is `for item in items`. Break is `break` and continue is `continue`; both blocks close with `end`.",
      example: "for i in (1):(1):(3)\n    println(i)\nend",
    },
    {
      category: "Functions",
      name: "Functions",
      signature: "function name(params)\n    …\nend",
      summary:
        "A Function node is a `function`, its parameters are untyped names, and a `return` writes the value. Julia returns the last expression of a body as well, but the canvas always makes the return explicit where the graph has one.",
      example: "function twice(n)\n    return n * 2\nend",
    },
    {
      category: "Data Structures",
      name: "Lists and records",
      signature: "[1, 2, 3] · Dict{String, Any}(\"key\" => value)",
      summary:
        "A list literal is a Vector with 1-based indexes; the canvas counts from 0, so Get, Set, Slice and the text helpers add one to the index and the helpers clamp a range that runs past the end. Append is push!, Sort and Reverse return a copy, and a record is a Dict{String, Any} read and written through a string key.",
      example: "items = [1, 2, 3]\npush!(items, 4)\nprintln(sum(items))",
    },
    {
      category: "Strings",
      name: "Text",
      signature: "uppercase · strip · occursin · string(a, b) · split · join",
      summary:
        "Julia's Base string functions cover the whole text chapter: uppercase/lowercase, strip, replace, occursin (needle first), startswith/endswith, split and join. Concatenation of two values is `string(a, b)`, length is `length(s)`, and the character, substring and index operations go through studio_ helpers because Julia counts from 1 and slices inclusively.",
      example: "println(string(\"hello \", \"julia\"))\nprintln(join(String.(split(\"a,b\", \",\")), \"-\"))",
    },
    {
      category: "Errors",
      name: "Errors",
      signature: "try … catch error … finally … end · error(\"message\")",
      summary:
        "Raise throws an ErrorException with Base.error(message) — qualified because a Catch variable is often named error, and unqualified `error(…)` inside that block would call the bound exception. Try becomes `try … catch error … finally … end`, where the catch name is the bound exception, and a bare Raise rethrows it.",
      example: "try\n    error(\"boom\")\ncatch error\n    println(error)\nend",
    },
    {
      category: "Language",
      name: "Not offered for this target",
      signature: "no context managers",
      summary:
        "Julia has no `with` statement to nest a body in, so the With node is removed from the palette for this target and a graph that already carries one reports it.",
      example: "# lists, records, exceptions, imports and text are all available",
    },
    {
      category: "Language",
      name: "Build",
      signature: "julia main.jl",
      summary: `File: ${LANGUAGE_FILES.julia}. Run executes \`julia --startup-file=no main.jl\`, and Check syntax parses the file with Julia's own parser (Meta.parseall) without running it, so a syntax error is reported without side effects. Both need \`julia\` on PATH and say how to install it when it is missing.`,
      example: "julia main.jl",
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
