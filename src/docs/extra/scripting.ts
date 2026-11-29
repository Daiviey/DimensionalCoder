import type { DocEntry } from "../types";

/** Teaching entries for the four scripting targets. */

export const RUBY_DOCS: DocEntry[] = [
  {
    category: "Language",
    name: "Everything is an object",
    signature: "value.method · value.method! · nil?",
    summary:
      "In Ruby every value is an object and most operations are method calls: `\"a\".upcase`, `[1, 2].sum`, `5.times`. A method ending in `?` answers a question, one ending in `!` mutates in place, and `nil` is the only false value besides `false`.",
    example:
      'name = "studio"\nputs name.upcase\nputs [1, 2, 3].sum\n\ncount = 0\ncount += 1 while count < 3\nputs count',
    notes: [
      "Only `nil` and `false` are falsy; `0` and `\"\"` are true, unlike Python, C and JavaScript.",
      "`==` compares values, `equal?` compares identity, `eql?` adds type checking.",
      "Methods ending in `!` usually replace the receiver; the plain form returns a new object.",
      "Blocks (`do |x| … end` or `{ |x| … }`) are how iteration is written, not a special for statement.",
      "`frozen_string_literal: true` makes string literals immutable and is a common first comment.",
    ],
  },
  {
    category: "Data Structures",
    name: "Arrays, hashes and symbols",
    signature: "[…] · { key => value } · :symbol",
    summary:
      "Arrays are ordered and zero-indexed; hashes map keys to values and keep insertion order. Symbols are interned names often used as hash keys. `map`, `select`, `reduce` return new collections, and `each` is for side effects.",
    example:
      "scores = { \"ada\" => 10, \"grace\" => 12 }\nscores[\"linus\"] = 9\n\nnames = scores.keys.map { |name| name.upcase }\ntotal = scores.values.sum\nputs names.join(\", \"), total",
    notes: [
      "`[]` on a missing hash key returns nil; `fetch` raises or takes a default.",
      "`each` returns the receiver, `map` returns a new array — mixing them up is the usual bug.",
      "`sort` compares with `<=>`; objects need that operator or a block.",
      "A hash with a default proc (`Hash.new { |h, k| h[k] = [] }`) is the idiomatic grouping tool.",
      "`freeze` prevents later mutation; frozen arrays and hashes make safe constants.",
    ],
  },
  {
    category: "Errors",
    name: "begin, rescue and ensure",
    signature: "begin … rescue => e … ensure … end",
    summary:
      "Ruby raises exceptions with `raise` and handles them with `begin`/`rescue`. `ensure` runs on every path out of the block, like `finally`. A method body is an implicit begin, so `def … rescue … end` is valid.",
    example:
      "def parse_count(text)\n  Integer(text)\nrescue ArgumentError => error\n  warn \"not a number: #{error.message}\"\n  0\nensure\n  puts \"checked\"\nend\n\nputs parse_count(\"42\")\nputs parse_count(\"nope\")",
    notes: [
      "`rescue` without a class catches StandardError; Exception also covers signals and exits, which you rarely want.",
      "`retry` re-runs the begin block; cap it or a permanent failure loops forever.",
      "`raise` with no arguments re-raises the current exception inside a rescue.",
      "`ensure` runs even when the block returns, but a `return` in ensure discards the result.",
      "`Integer(\"x\")` raises; `\"x\".to_i` silently returns 0. Pick deliberately.",
    ],
  },
];

export const DART_DOCS: DocEntry[] = [
  {
    category: "Language",
    name: "Null safety and dynamic",
    signature: "String? · value! · value?.field",
    summary:
      "Dart is soundly null-safe: a `String` never holds null, a `String?` might. The compiler forces a check before use. The generator declares graph variables `dynamic` because the canvas lets a name change type; hand-written Dart should prefer concrete types where they fit.",
    example:
      "String? label;\nprint(label ?? \"(none)\");\n\nfinal counts = <int>[1, 2, 3];\nprint(counts.length);",
    notes: [
      "`?` makes a type nullable, `!` asserts non-null, `?.` short-circuits and `??` supplies a fallback.",
      "`final` binds once; `const` is a compile-time constant.",
      "`dynamic` turns off checking for that value; `Object?` keeps it safe and needs a cast or type test.",
      "`late` defers initialisation to first use, which is useful for fields set in `initState`.",
      "A missing `main()` is the first error in a new Dart file — the generator always writes one.",
    ],
  },
  {
    category: "Data Structures",
    name: "Lists, maps and spreads",
    signature: "[…] · { key: value } · [...items]",
    summary:
      "Lists are ordered and growable by default; maps preserve insertion order. Collection literals support spreads (`...`), `if` and `for` elements, which is how filtered lists are built without a loop.",
    example:
      "final numbers = [3, 1, 2];\nfinal doubled = [for (final n in numbers) n * 2];\nfinal scores = {\"ada\": 10, \"grace\": 12};\n\nprint(doubled);\nprint(scores[\"ada\"]);",
    notes: [
      "`firstWhere` throws when nothing matches; pass `orElse` for a default.",
      "`sort` takes a comparator: `numbers.sort((a, b) => a - b)`.",
      "A `Map` lookup for a missing key returns null, not an error.",
      "`List.unmodifiable` and `const []` prevent writes at run time.",
      "`Iterable` is lazy; call `toList()` when you need to reuse the result.",
    ],
  },
  {
    category: "Concurrency",
    name: "async, await and streams",
    signature: "Future<T> · async · await · Stream<T>",
    summary:
      "Dart runs on a single isolate event loop: `async` functions return a `Future`, `await` suspends until it completes, and `Stream` delivers many values over time. Real parallelism needs isolates, not threads.",
    example:
      "Future<int> countDown(int n) async {\n  await Future.delayed(const Duration(milliseconds: 10));\n  return n;\n}\n\nFuture<void> main() async {\n  print(await countDown(3));\n}",
    notes: [
      "An `async` function starts running synchronously until its first `await`.",
      "Unawaited futures swallow errors; `unawaited(...)` documents that choice explicitly.",
      "`Future.wait` fails fast on the first error unless `eagerError: false`.",
      "A `Stream` needs `await for` or `listen`; cancelling a subscription stops delivery.",
      "CPU-bound work blocks the loop; move it to an isolate with `Isolate.run`.",
    ],
  },
];

export const POWERSHELL_DOCS: DocEntry[] = [
  {
    category: "Language",
    name: "Objects on the pipeline",
    signature: "cmdlet | cmdlet · $_ · properties",
    summary:
      "PowerShell passes objects, not text: each cmdlet emits .NET objects and the next one reads their properties. `$_` is the current object inside a pipeline script block, and `Select-Object`, `Where-Object` and `ForEach-Object` are the everyday stages.",
    example:
      "Get-ChildItem -File |\n    Where-Object Length -gt 1KB |\n    Sort-Object Length -Descending |\n    Select-Object -First 3 Name, Length",
    notes: [
      "`Write-Output` sends objects down the pipeline; `Write-Host` writes straight to the console and cannot be piped.",
      "`-eq` on a collection filters it instead of comparing the whole thing.",
      "Property names are case-insensitive; `$_` refers to the pipeline item.",
      "`$null` comparisons put `$null` on the left (`$null -eq $x`) so an array result cannot be mistaken for it.",
      "Approved verbs (`Get-`, `Set-`, `New-`, `Remove-`) keep scripts predictable and are checked by PSScriptAnalyzer.",
    ],
  },
  {
    category: "Errors",
    name: "Terminating and non-terminating errors",
    signature: "try/catch · -ErrorAction Stop · $Error",
    summary:
      "PowerShell distinguishes terminating errors (caught by `try/catch`) from non-terminating ones (reported and execution continues). `-ErrorAction Stop` promotes a cmdlet's error to terminating so a handler sees it, and `$Error` holds the recent history.",
    example:
      "try {\n    Get-Content -Path ./missing.txt -ErrorAction Stop\n} catch {\n    Write-Output \"failed: $($_.Exception.Message)\"\n} finally {\n    Write-Output \"done\"\n}",
    notes: [
      "`$ErrorActionPreference = 'Stop'` makes every error terminating for the rest of the scope.",
      "`throw` creates a terminating error; a string becomes the message.",
      "`$_.Exception` is the .NET exception, with `Message`, `InnerException` and a stack trace.",
      "`-ErrorVariable` captures non-terminating errors without changing the flow.",
      "A `finally` block runs on success, failure and `Ctrl+C`.",
    ],
  },
  {
    category: "Tooling",
    name: "Modules and the gallery",
    signature: "Import-Module · Install-Module · Get-Help",
    summary:
      "A module is a package of cmdlets, functions and types. Windows ships the Microsoft.PowerShell.* modules; anything else comes from the PowerShell Gallery with `Install-Module`. `Get-Help` reads the comment-based help written above a function.",
    example:
      "Install-Module Pester -Scope CurrentUser\nImport-Module Pester\n\nGet-Help Get-ChildItem -Examples",
    notes: [
      "`-Scope CurrentUser` installs without administrator rights.",
      "`Get-Module -ListAvailable` shows what is installed, `Get-Command -Module X` what a module exports.",
      "`Set-StrictMode -Version Latest` turns unset variables and bad property access into errors.",
      "PowerShell 7 (`pwsh`) runs on Windows, Linux and macOS; Windows PowerShell 5.1 does not.",
      "Comment-based help (`.SYNOPSIS`, `.EXAMPLE`) is what `Get-Help` prints.",
    ],
  },
];

export const BASH_DOCS: DocEntry[] = [
  {
    category: "Language",
    name: "Words, expansion and quoting",
    signature: "$name · ${name} · \"$name\" · '$name'",
    summary:
      "Bash splits unquoted expansions into words and re-globs them. Double quotes keep one word and still expand variables; single quotes keep the text literally. The generator writes `${name}` so a name cannot run into the text after it.",
    example:
      "name=\"studio\"\nprintf 'hello %s\\n' \"$name\"\n\nfor file in *.txt; do\n    printf '%s\\n' \"$file\"\ndone",
    notes: [
      "Unquoted `$var` is the source of most Bash bugs: spaces split, `*` expands.",
      "`${#name}` is the length, `${name%%.*}` strips a suffix, `${name:-default}` supplies a default.",
      "`$(( … ))` is arithmetic; `$( … )` is command substitution.",
      "`printf` is more predictable than `echo`, especially with backslashes and leading dashes.",
      "`set -u` turns an unset variable into an error, which is why the generated script starts with it.",
    ],
  },
  {
    category: "Concepts",
    name: "Exit status and conditionals",
    signature: "if cmd; then … fi · [ … ] · [[ … ]]",
    summary:
      "A command's exit status is its result: 0 means success. `if` runs a command and takes the branch from that status, which is why comparisons are `[ … ]` commands or `(( … ))` arithmetic rather than expressions.",
    example:
      "if (( 3 > 2 )); then\n    echo \"greater\"\nfi\n\nif [ -f notes.txt ]; then\n    echo \"file exists\"\nfi\n\nfalse || echo \"the fallback ran\"",
    notes: [
      "`[[ … ]]` is a Bash keyword with pattern matching and safer quoting; `[ … ]` is the portable command.",
      "`&&` runs the next command only on success, `||` only on failure.",
      "A function returns 0–255; a value comes back through stdout and `$(…)`.",
      "`set -e` stops on the first failure, but its rules around pipelines and conditionals surprise people.",
      "`$?` is the last status; read it immediately, before another command runs.",
    ],
  },
  {
    category: "Tooling",
    name: "ShellCheck and strict mode",
    signature: "shellcheck main.sh · set -euo pipefail",
    summary:
      "ShellCheck is a static analyser for shell scripts: it catches unquoted expansions, wrong test operators and many portability traps. `set -euo pipefail` is the usual strict-mode preamble for scripts that should stop on mistakes.",
    example:
      "#!/usr/bin/env bash\nset -euo pipefail\n\nname=${1:?usage: main.sh NAME}\nprintf 'hello %s\\n' \"$name\"",
    notes: [
      "`-e` exits on a failed command, `-u` on an unset variable, `-o pipefail` on any pipeline stage failing.",
      "`${1:?message}` prints the message and exits when the argument is missing.",
      "ShellCheck directives (`# shellcheck disable=SC2086`) should be rare and explained.",
      "`trap 'cleanup' EXIT` is how temporary files are removed reliably.",
      "Bash 5 adds associative arrays and `${var@Q}`; POSIX `sh` has neither.",
    ],
  },
];
