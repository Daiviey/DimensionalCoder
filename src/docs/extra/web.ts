import type { DocEntry } from "../types";

/**
 * Teaching entries for the web targets. They follow the same shape as the other
 * per-language doc files: one task per entry, a signature line, an example and
 * the mistakes worth knowing before the example runs.
 */

export const JAVASCRIPT_DOCS: DocEntry[] = [
  {
    category: "Language",
    name: "Modules and the entry module",
    signature: "import … from · export · node main.mjs",
    summary:
      "The generated file is an ES module. Imports sit at the top, names are module-scoped, and Node runs it with `node main.mjs` (the .mjs extension opts into module syntax). A browser needs `<script type=\"module\">` and a server, because file:// modules are blocked by CORS.",
    example:
      'import { readFileSync } from "node:fs";\n\nexport function greet(name) {\n  return `hello ${name}`;\n}\n\nconsole.log(greet("studio"));',
    notes: [
      "`import` is hoisted: the statement runs before any other top-level line, even if it is written lower down.",
      "In CommonJS use `require` and `module.exports`; mixing the two in one file is the usual `require is not defined` error.",
      "Node treats `.js` as CommonJS unless package.json sets `\"type\": \"module\"`; `.mjs` is always a module.",
      "An import specifier without `./` or `../` is a package name resolved from node_modules.",
      "A module body runs once per process; state in module scope is shared by every importer.",
    ],
  },
  {
    category: "Concepts",
    name: "let, const and block scope",
    signature: "let name = value · const name = value",
    summary:
      "`const` binds a name once but does not freeze the value: an object or array bound with const can still be mutated. `let` allows reassignment. Both are block-scoped, unlike `var`, which leaks to the enclosing function.",
    example:
      "const totals = [1, 2, 3];\ntotals.push(4);\n\nlet count = 0;\ncount += 1;\n\nif (count > 0) {\n  const label = \"non-empty\";\n  console.log(label);\n}",
    notes: [
      "`const` only prevents rebinding, not mutation — `Object.freeze` is needed for a frozen value (and is shallow).",
      "A `let` declared inside a block is gone after it; the same name outside is a different variable.",
      "Accessing a `let`/`const` before its declaration throws ReferenceError (the temporal dead zone).",
      "Prefer `const` by default and reach for `let` only when reassigning.",
      "`var` is function-scoped and hoisted with the value undefined, which hides mistakes.",
    ],
  },
  {
    category: "Strings",
    name: "Template literals and text methods",
    signature: "`text ${value}` · .toUpperCase · .split · .replaceAll",
    summary:
      "Backtick strings interpolate `${expression}` directly and can span lines, which removes most concatenation. Strings are immutable, so every method returns a new string; `replace` changes only the first match, `replaceAll` changes every one.",
    example:
      "const user = \"Ada\";\nconst line = `hello ${user.toUpperCase()}`;\n\nconst parts = \"a,b,c\".split(\",\");\nconst joined = parts.join(\"-\");\nconst cleaned = \"  padded  \".trim();\n\nconsole.log(line, joined, cleaned.length);",
    notes: [
      "Indexing returns a UTF-16 code unit: an emoji is two indexes long. Use `[...text]` or Intl.Segmenter for characters.",
      "`==` coerces (`\"1\" == 1` is true); `===` does not. The generators write `===`.",
      "`+` concatenates but also adds, so mixing numbers and strings can surprise: `1 + \"2\"` is \"12\".",
      "`String(value)` and `value.toString()` differ for null/undefined; `String` never throws.",
      "`JSON.stringify` escapes quotes and newlines, which is why the generator uses it for string literals.",
    ],
  },
  {
    category: "Data Structures",
    name: "Arrays and objects",
    signature: "[…] · { key: value } · .map · .filter · .reduce",
    summary:
      "An array is ordered and zero-indexed; an object maps string keys to values. `map`, `filter` and `reduce` return new arrays instead of mutating, which matches the graph's list operations. `sort` mutates and sorts lexicographically by default, so numbers need a comparator.",
    example:
      "const numbers = [3, 1, 2];\nconst doubled = numbers.map((n) => n * 2);\nconst big = numbers.filter((n) => n > 1);\nconst total = numbers.reduce((sum, n) => sum + n, 0);\n\nconst scores = { ada: 10, grace: 12 };\nconsole.log(doubled, big, total, scores.ada, Object.keys(scores));",
    notes: [
      "`[1, 10, 2].sort()` gives [1, 10, 2]: default sort compares text. Pass `(a, b) => a - b`.",
      "`includes` and `indexOf` compare with SameValueZero, not deep equality: two equal objects are different.",
      "Spreading (`[...items]`) copies one level; nested objects are still shared.",
      "A missing key reads as undefined rather than throwing; use `in` or `??` for defaults.",
      "Property order for string keys is insertion order, but integer-like keys come first.",
    ],
  },
  {
    category: "Errors",
    name: "try, catch and Error",
    signature: "try { … } catch (error) { … } finally { … }",
    summary:
      "`throw` can throw any value, but an Error instance carries a stack and a message. `catch` binds whatever was thrown; `instanceof` narrows it. `finally` runs on every path out of the block, including a return inside try.",
    example:
      "function parseCount(text) {\n  const value = Number.parseInt(text, 10);\n  if (Number.isNaN(value)) {\n    throw new Error(`not a number: ${text}`);\n  }\n  return value;\n}\n\ntry {\n  console.log(parseCount(\"42\"));\n} catch (error) {\n  console.error(error.message);\n} finally {\n  console.log(\"done\");\n}",
    notes: [
      "`catch` without a binding (`catch {`) is valid when the error object is not needed.",
      "Throwing inside an async function rejects its promise; nothing runs until the caller awaits.",
      "`error.message` alone loses the stack; log the error object or `error.stack`.",
      "A rejected promise with no handler terminates modern Node with an unhandledRejection error.",
      "`finally` that returns or throws swallows the original outcome — keep it cleanup-only.",
    ],
  },
  {
    category: "Tooling",
    name: "npm, packages and scripts",
    signature: "npm install · npm run · package.json",
    summary:
      "`package.json` records dependencies and named scripts. `npm install <pkg>` adds a runtime dependency; `--save-dev` is for tools. `npm ci` installs exactly the lockfile, which is what CI should run.",
    example:
      '{\n  "name": "studio-app",\n  "type": "module",\n  "scripts": {\n    "start": "node main.mjs",\n    "test": "node --test"\n  },\n  "dependencies": {\n    "express": "^4.19.0"\n  }\n}',
    notes: [
      "Commit package-lock.json: it pins transitive versions so installs are reproducible.",
      "`^1.2.3` allows minor updates, `~1.2.3` only patches, `1.2.3` exact.",
      "`npx <tool>` runs a package binary without a global install.",
      "`node --test` is the built-in test runner; no framework needed for small suites.",
      "Native addons break across Node major versions; check engines before upgrading.",
    ],
  },
];

export const TYPESCRIPT_DOCS: DocEntry[] = [
  {
    category: "Language",
    name: "Types are erased at run time",
    signature: "let name: type = value · npx tsc main.ts",
    summary:
      "TypeScript compiles to JavaScript by removing annotations: nothing checks types while the program runs. The compiler (`tsc`) is the checker, so a build or editor step is part of the workflow. The generated file compiles with `--target es2022`.",
    example:
      "function double(value: number): number {\n  return value * 2;\n}\n\nconst counts: number[] = [1, 2, 3];\nconsole.log(counts.map(double));",
    notes: [
      "`any` disables checking for that value; `unknown` keeps it safe and requires narrowing.",
      "Type assertions (`value as string`) are erased too — they convince the compiler, not the runtime.",
      "A type error does not stop `tsc` from emitting JavaScript unless `noEmitOnError` is set.",
      "`strict` turns on strictNullChecks, noImplicitAny and the rest; new projects should start there.",
      "`ts-node`, `tsx` and bundlers run TypeScript directly, but they still only strip types.",
    ],
  },
  {
    category: "Concepts",
    name: "Interfaces, type aliases and unions",
    signature: "interface Name { … } · type A = B | C",
    summary:
      "An interface describes an object's shape and can be extended; a type alias names any type, including unions. A union says a value is one of several shapes, and the compiler only allows a member's fields after a check narrows which one it is.",
    example:
      'interface User {\n  id: number;\n  name: string;\n}\n\ntype Result = { ok: true; user: User } | { ok: false; error: string };\n\nfunction describe(result: Result): string {\n  return result.ok ? result.user.name : result.error;\n}',
    notes: [
      "`interface` merges declarations with the same name; `type` cannot be reopened.",
      "A discriminated union needs a literal field (`ok: true`) for narrowing to work.",
      "Optional fields (`name?: string`) are `string | undefined`; read them with `??`.",
      "`readonly` and `ReadonlyArray<T>` are compile-time only.",
      "Prefer `unknown` over `any` at boundaries such as JSON.parse results.",
    ],
  },
  {
    category: "Edge cases",
    name: "null, undefined and strictness",
    signature: "value ?? fallback · value?.field",
    summary:
      "With strictNullChecks, null and undefined are separate types and must be handled before use. Optional chaining short-circuits on null/undefined, and `??` supplies a default only for those two (unlike `||`, which also replaces 0 and \"\").",
    example:
      "const raw: string | undefined = undefined;\nconst label = raw ?? \"(none)\";\n\nconst user: { name?: string } = {};\nconsole.log(user.name?.toUpperCase() ?? \"anonymous\", label);",
    notes: [
      "`0 || 10` is 10; `0 ?? 10` is 0. Use `??` for defaults.",
      "`?.` stops at the first null/undefined in the chain and yields undefined.",
      "Non-null assertion `value!` silences the compiler without any runtime check.",
      "`Array.find` returns `T | undefined`; handle the miss before using the result.",
      "Exact optional property types (a compiler flag) separates `{a?: string}` from `{a: string | undefined}`.",
    ],
  },
  {
    category: "Tooling",
    name: "tsconfig and the build",
    signature: "npx tsc --init · npx tsc --noEmit",
    summary:
      "tsconfig.json holds the compiler options for a project. `tsc --noEmit` type-checks without writing files (what CI wants); `tsc` emits JavaScript beside the sources or into `outDir`. Editors read the same file, so the command line and the squiggles agree.",
    example:
      '{\n  "compilerOptions": {\n    "target": "es2022",\n    "module": "es2022",\n    "strict": true,\n    "outDir": "dist",\n    "skipLibCheck": true\n  },\n  "include": ["src"]\n}',
    notes: [
      "`moduleResolution: bundler` fits Vite/webpack; `node16`/`nodenext` enforces explicit extensions.",
      "`isolatedModules` catches constructs a per-file transpiler cannot handle.",
      "`skipLibCheck` skips checking .d.ts files and hides dependency type conflicts.",
      "Install `@types/node` before importing node:fs or other Node built-ins.",
      "Run `tsc --noEmit` in CI and let the bundler do the actual emit.",
    ],
  },
];

export const PHP_DOCS: DocEntry[] = [
  {
    category: "Language",
    name: "The entry file and <?php",
    signature: "<?php … · php index.php",
    summary:
      "A PHP file starts in HTML mode and switches to code with `<?php`. The generated file opens with that tag and `declare(strict_types=1);`, then runs top to bottom. Text outside the tags is sent to the output, which is why a stray blank line before `<?php` breaks headers.",
    example:
      "<?php\n\ndeclare(strict_types=1);\n\n$name = \"studio\";\necho \"hello {$name}\" . PHP_EOL;",
    notes: [
      "No closing `?>` is best in a pure-PHP file: whitespace after it becomes output.",
      "`PHP_EOL` is the platform newline; `\"\\n\"` is always a line feed.",
      "`declare(strict_types=1)` must be the first statement and applies per file.",
      "`php -l index.php` lints syntax without running the program.",
      "A web request runs the file through the server; the CLI runs it once and exits.",
    ],
  },
  {
    category: "Concepts",
    name: "Variables, sigils and types",
    signature: "$name = value · .  concatenation",
    summary:
      "Every variable name starts with `$`, and types are checked at run time. Text joins with `.`, not `+`; `+` on arrays is a union that keeps the left side's keys. `.=` appends to a string and `+=` adds to a number.",
    example:
      "$count = 1;\n$label = \"item\";\n$line = $label . \" \" . $count;\n$count += 1;\n$line .= \"!\";\n\necho $line . PHP_EOL;\nvar_dump($count);",
    notes: [
      "`\"$name\"` interpolates; `'$name'` is literal. Complex expressions need braces: `\"{$user->name}\"`.",
      "`==` coerces (`\"1\" == 1`), `===` compares type and value. Prefer `===`.",
      "Undefined variables warn and read as null; `??` supplies a default without the warning.",
      "Arrays are ordered maps: they serve as both lists and dictionaries.",
      "`declare(strict_types=1)` makes argument and return types strict for calls made from that file.",
    ],
  },
  {
    category: "Data Structures",
    name: "Arrays as lists and maps",
    signature: "[] · [key => value] · count · array_map",
    summary:
      "One array type covers lists and dictionaries. `array_is_list` tells the two apart, `count` measures either, and `array_map`/`array_filter` return new arrays. `sort` mutates and discards keys; `usort` takes a comparator.",
    example:
      "$numbers = [3, 1, 2];\n$numbers[] = 4;\nsort($numbers);\n\n$scores = [\"ada\" => 10, \"grace\" => 12];\n$names = array_map(fn($n) => strtoupper($n), array_keys($scores));\n\necho count($numbers) . \" \" . implode(\",\", $names) . PHP_EOL;",
    notes: [
      "`$list[] = $value` appends; `array_push` does the same with function-call cost.",
      "`array_merge` renumbers numeric keys and overwrites string keys; `+` keeps the left side.",
      "`sort` reindexes; `asort` keeps keys, `ksort` orders by key.",
      "Copy-on-write means assignment copies logically until one side is modified.",
      "`array_map` with a null callback zips arrays; mismatched lengths pad with null.",
    ],
  },
  {
    category: "Errors",
    name: "Exceptions and finally",
    signature: "throw new RuntimeException(…) · try { … } catch (Throwable $e)",
    summary:
      "PHP 7+ throws `Throwable`, split into `Exception` and `Error`. A catch clause names the class it handles, so catching `Throwable` catches everything. `finally` runs on every path, and an uncaught throwable ends the request with a fatal error.",
    example:
      "function parseCount(string $text): int {\n    if (!ctype_digit($text)) {\n        throw new InvalidArgumentException(\"not a number: {$text}\");\n    }\n    return (int) $text;\n}\n\ntry {\n    echo parseCount(\"42\") . PHP_EOL;\n} catch (InvalidArgumentException $error) {\n    echo $error->getMessage() . PHP_EOL;\n} finally {\n    echo \"done\" . PHP_EOL;\n}",
    notes: [
      "`catch (Exception $e)` misses TypeError and other engine errors; `Throwable` catches both.",
      "`throw` takes an object, never a string (that was PHP 5).",
      "`set_exception_handler` catches what escapes; it does not stop the fatal exit afterwards.",
      "`error_log` and `ini_set('display_errors', '0')` keep messages out of a response.",
      "Return types and strict_types make many errors fail at the call site instead of silently coercing.",
    ],
  },
  {
    category: "Tooling",
    name: "Composer and autoloading",
    signature: "composer require · vendor/autoload.php",
    summary:
      "Composer installs packages into `vendor/` and writes an autoloader. A script that uses a package must `require __DIR__ . '/vendor/autoload.php'` first; `composer.json` records the dependency and `composer.lock` pins it.",
    example:
      "<?php\n\nrequire __DIR__ . '/vendor/autoload.php';\n\nuse GuzzleHttp\\Client;\n\n$client = new Client([\"timeout\" => 5]);\n$response = $client->get(\"https://example.com\");\necho $response->getStatusCode() . PHP_EOL;",
    notes: [
      "Commit composer.lock for applications; libraries usually leave it out.",
      "`composer install` uses the lockfile, `composer update` changes it.",
      "`composer dump-autoload` regenerates the class map after adding files by hand.",
      "PSR-4 maps namespaces to directories; a class name must match its file name.",
      "`vendor/` belongs in .gitignore — it is rebuilt from the lockfile.",
    ],
  },
];

export const CSS_DOCS: DocEntry[] = [
  {
    category: "Language",
    name: "Declarations, rules and the cascade",
    signature: "selector { property: value; }",
    summary:
      "A stylesheet is a list of rules: a selector, then declarations. When two rules set the same property, the cascade decides — importance, then specificity, then source order. This target writes custom properties into `:root`, which is the most general rule there is.",
    example:
      ":root {\n  --brand: #2563eb;\n  --gap: calc(0.5rem * 2);\n}\n\n.card {\n  color: var(--brand);\n  padding: var(--gap);\n}",
    notes: [
      "Specificity: inline style > id > class/attribute/pseudo-class > element. `!important` beats normal declarations.",
      "Later rules win only when specificity is equal.",
      "Inherited properties (color, font) pass to children; layout properties (margin, border) do not.",
      "`all: unset` resets every property, which is a blunt but effective reset.",
      "`@layer` reorders the cascade without changing selectors — later layers win over earlier ones.",
    ],
  },
  {
    category: "Concepts",
    name: "Custom properties are variables",
    signature: "--name: value · var(--name, fallback)",
    summary:
      "A custom property is written like any declaration but its name starts with `--`. It inherits, so a value set on :root is visible everywhere, and `var()` reads it with an optional fallback. Because the value is substituted before parsing, it can hold a whole shorthand or a fragment of one.",
    example:
      ":root {\n  --brand: rebeccapurple;\n  --pad: 1rem;\n}\n\n.button {\n  background: var(--brand);\n  padding: var(--pad) calc(var(--pad) * 2);\n  color: var(--text, white);\n}",
    notes: [
      "Custom properties are case-sensitive: `--Brand` and `--brand` differ.",
      "An invalid `var()` makes the declaration invalid at computed-value time; the fallback only applies when the property is missing.",
      "They inherit, so setting one on a component root scopes it to that component.",
      "`@property` registers a type, default and inheritance rule, which also makes the value animatable.",
      "Values are tokens, not strings: `--x: 10px` then `width: calc(var(--x) * 2)` works.",
    ],
  },
  {
    category: "Math",
    name: "calc, min, max and clamp",
    signature: "calc(100% - 2rem) · clamp(min, ideal, max)",
    summary:
      "`calc()` mixes units and operators; `+` and `-` need spaces around them. `min`, `max` and `clamp` pick between values at used-value time, which is how fluid type and spacing are written without media queries.",
    example:
      ":root {\n  --gutter: clamp(1rem, 2vw + 1rem, 3rem);\n  --width: calc(100% - var(--gutter) * 2);\n}\n\n.wrap {\n  width: min(60rem, var(--width));\n  margin-inline: auto;\n  padding-inline: var(--gutter);\n}",
    notes: [
      "`calc(100%-2rem)` is invalid: the operators need whitespace around them.",
      "Division needs a unitless right side; `calc(10px / 2px)` is invalid.",
      "Percentages resolve against different things per property (width, font-size, height).",
      "`clamp(a, b, c)` is `max(a, min(b, c))` and keeps the preferred value inside the bounds.",
      "Unitless 0 is fine, but other numbers need a unit: `0px`, not `0` for lengths in calc.",
    ],
  },
  {
    category: "Concepts",
    name: "Imports, layers and media queries",
    signature: '@import url("…") layer(name) · @media (min-width: …)',
    summary:
      "`@import` pulls another stylesheet in and must come before every rule except `@charset` and `@layer` statements. Media queries wrap rules and apply them conditionally; container queries do the same relative to a parent's size.",
    example:
      '@import url("theme.css") layer(theme);\n\n@layer base, components;\n\n@layer components {\n  .card {\n    padding: 1rem;\n  }\n}\n\n@media (min-width: 48rem) {\n  .card {\n    padding: 2rem;\n  }\n}',
    notes: [
      "An `@import` after a rule is ignored by browsers.",
      "Each `@import` is a blocking request unless the bundler inlines it.",
      "Mobile-first queries use `min-width`; overriding them later needs equal or higher specificity.",
      "`prefers-color-scheme` and `prefers-reduced-motion` are media features worth honouring.",
      "`@supports (display: grid)` guards a progressive enhancement.",
    ],
  },
  {
    category: "Edge cases",
    name: "Units, box sizing and layout",
    signature: "box-sizing: border-box · 1rem = root font size",
    summary:
      "`rem` follows the root font size, `em` follows the current element's font size, and `%` depends on the property. `box-sizing: border-box` makes width include padding and border, which is what most layouts expect.",
    example:
      "html {\n  box-sizing: border-box;\n}\n\n*,\n*::before,\n*::after {\n  box-sizing: inherit;\n}\n\n.panel {\n  width: 100%;\n  padding: 1rem;\n  border: 1px solid currentColor;\n}",
    notes: [
      "`em` compounds: padding in em on a nested element grows with each level.",
      "`vh` on mobile browsers can include the collapsing toolbar; `dvh` tracks the real viewport.",
      "Margins collapse vertically between siblings; padding and borders stop the collapse.",
      "`position: absolute` is relative to the nearest positioned ancestor, not the page.",
      "`z-index` only applies to positioned or flex/grid items.",
    ],
  },
];
