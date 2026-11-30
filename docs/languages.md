# Target languages

The same graph is emitted for every target. What differs is the runtime model, the helpers the file
carries, and the handful of constructs a target genuinely cannot express. A helper is written only
when the program calls it, so a graph that prints one number carries no list or text machinery, and
`check:generated` fails if a call ever outlives its definition. That information is here;
the node-by-node API names are in [nodes.md](nodes.md), whose **Targets** column is the authoritative
answer to "is this node offered for that language?".

## All targets at a glance

| Target | File | Runs with | Rebuilds a graph from code? |
|---|---|---|---|
| Python | `main.py` | `python main.py` | yes |
| C++ | `main.cpp` | `g++ -std=c++17 main.cpp -o main` | yes |
| C# | `Program.cs` | `dotnet run` | yes |
| Go | `main.go` | `go run main.go` | yes |
| Rust | `main.rs` | `rustc main.rs` | yes |
| Java | `Main.java` | `javac Main.java && java Main` | yes |
| JavaScript | `main.mjs` | `node main.mjs` | no |
| TypeScript | `main.ts` | `npx tsc main.ts --target es2022 && node main.js` | no |
| PHP | `index.php` | `php index.php` | no |
| Ruby | `main.rb` | `ruby main.rb` | no |
| Dart | `main.dart` | `dart run main.dart` | no |
| PowerShell | `main.ps1` | `pwsh main.ps1` | no |
| Bash | `main.sh` | `bash main.sh` | no |
| Swift | `main.swift` | `swift main.swift` | no |
| Pascal | `main.pas` | `fpc main.pas` | no |
| C | `main.c` | `cc -std=c11 main.c -o main` | no |
| Cilk | `main.cilk.c` | `cc -fcilkplus main.cilk.c -o main` | no |
| Zig | `main.zig` | `zig run main.zig` | no |
| Lisp | `main.lisp` | `sbcl --script main.lisp` | no |
| Lua | `main.lua` | `lua main.lua` | no |
| Perl | `main.pl` | `perl main.pl` | no |
| SQL | `main.sql` | `psql -f main.sql` | yes |
| HLSL | `main.hlsl` | `fxc -T ps_5_0 -E main main.hlsl` (compiled, never run) | no |
| RPG | `main.rpgle` | `CRTBNDRPG` on IBM i, or an RPGLE cross-compiler | no |
| Lean 4 | `main.lean` | `lean main.lean` (typecheck) or `lean --run main.lean` | yes (`lean --run`) |
| Julia | `main.jl` | `julia main.jl` | no |
| CSS | `styles.css` | nothing — a browser applies the sheet | no |
| Assembly | `main.s` | `gcc -nostdlib main.s -o main` (Linux) | no |

Common ideas in every generator:

- The **Start** node's statements become the entry point (`main`, `Main`, `fn main`, the Python module
  body, the PL/pgSQL `DO` body).
- **Declare/Assign** write the variable; **Get Variable** reads it.
- **If/While/For Each** become the language's own control flow; a loop body links back to its header.
- **Function** nodes become top-level functions, and **Call Function** invokes them by name.
- **Import** nodes are collected into the file header.
- A construct with no emitter produces a warning naming the node — never a guessed value.
- **CSS is the exception**: a stylesheet has no statements, so Declare writes a custom property in
  `:root` and the imperative nodes are not offered for that target.
- **HLSL is the other exception**: a shader has no output stream. The file is one pixel-shader entry,
  `float4 main(float2 uv : TEXCOORD0) : SV_Target`, and the graph accumulates into the `color` that
  entry declares and returns. Print, Import, lists, records, text and errors are not offered.
- Only Python, C++, C#, Go, Rust, Java and SQL have an importer. Every other target is a generation
  target only, so the Code panel marks it output-only.
- Hovering a node shows the code shape it writes in the selected target; [nodes.md](nodes.md) lists
the same shape in Python, and the tooltip's table covers every target.

## Library imports

The **Import** node's Library menu lists the whole catalog on every target. It writes the selected
target's own import line when that target has one; entries without a line are marked in the picker.
Switching Target resolves the same library again, and the Problems panel explains when the target
cannot import it. External packages also produce a Problems reminder with the install command for the
selected target — for example `pip install numpy`, `vcpkg install fmt`, `cargo add serde` or
`luarocks install luasocket`.

The catalog is grouped by domain: standard library, collections, data and science, files and OS, web
and network, serialization, testing, CLI, database and runtime, plus audio, input and MIDI, wireless,
hardware, systems, mathematics and physics. A group only says where to look — every entry is listed for
every target, and an entry carries a line only for the targets that really have such a library. There is
no 3D physics package for Go or Java, no Bluetooth package for Perl, and Assembly has no import
mechanism at all, so those combinations are marked in the picker rather than invented.

| Target | Standard-library examples | Specialized packages (catalog examples) |
|---|---|---|
| Python | math, random, datetime, pathlib, json, re, collections, argparse, threading, sqlite3, hashlib, csv, uuid, zipfile, logging, struct, ctypes, statistics | NumPy, pandas, SciPy, Matplotlib, requests, pytest, PyYAML, Pillow, Flask, SQLAlchemy, pydantic, Redis, PyMongo, gRPC, sounddevice, soundfile, pyserial, pynput, mido, bleak, smbus2, gpiozero, bitarray, sympy, pint, pymunk, pybullet |
| C++ | `<cmath>`, `<random>`, `<chrono>`, `<filesystem>`, `<regex>`, `<thread>`, `<bitset>`, `<cstdint>`, `<numeric>`, `<linux/module.h>`, `<sys/syscall.h>`, STL containers | fmt, Eigen, Boost, spdlog, nlohmann/json, CLI11, cURL, yaml-cpp, OpenCV, libpqxx, GoogleTest, Catch2, gRPC, protobuf, PortAudio, libsndfile, RtMidi, SimpleBLE, libserialport, libgpiod, Box2D, Bullet, FFTW, Boost.Units, GiNaC |
| C# | System, Collections.Generic, Text.Json, IO, Net.Http, Security.Cryptography, Buffers.Binary, Runtime.InteropServices, IO.Ports | Newtonsoft.Json, Dapper, Serilog, Entity Framework Core, System.CommandLine, xUnit, YamlDotNet, CsvHelper, ImageSharp, FluentValidation, Moq, StackExchange.Redis, MongoDB, gRPC, NAudio, DryWetMidi, Plugin.BLE, System.Device.Gpio, UnitsNet, Aether.Physics2D, BepuPhysics, MathNet.Numerics, MathNet.Symbolics |
| Go | fmt, strings, strconv, sort, math, math/rand, math/bits, time, os, encoding/json, encoding/binary, net/http, regexp, database/sql, encoding/csv, errors, archive/zip, image | Gin, GORM, Zap, Testify, Echo, Cobra, Chi, sqlx, validator, go-redis, MongoDB, gRPC, YAML, oto, go-audio/wav, tcell, gomidi, go-ble, go.bug.st/serial, periph.io, gonum, x/sys/unix, martinlindhe/unit |
| Rust | std::collections, std::fs, std::time, std::thread, std::sync, std::env, std::f64::consts | Serde, Serde JSON, rand, regex, Tokio, Reqwest, Clap, serde_yaml, csv, uuid, image, Axum, SQLx, validator, anyhow, thiserror, Chrono, tracing, tonic, prost, rodio, hound, crossterm, midir, btleplug, serialport, rppal, linux-embedded-hal, byteorder, bitflags, libc, statrs, symbolica, peroxide, uom, rapier2d, rapier3d, rustfft |
| Java | java.util, java.time, java.nio.file, java.util.regex, java.util.concurrent, java.security, java.sql, java.util.zip, java.nio.ByteBuffer, java.util.BitSet, javax.sound.sampled, javax.sound.midi | Jackson, JUnit 5, SLF4J, Guava, Gson, Hibernate, Spring Boot, Log4j2, Mockito, SnakeYAML, Commons CSV, Jedis, MongoDB, gRPC, JLine, bluez-dbus, jSerialComm, Pi4J, JNA, commons-math3, Symja, Indriya, JBox2D |
| JavaScript | Math, JSON, Intl, Array/String methods, `node:fs`, `node:path`, fetch | Express, axios, React, Lodash, Zod, Vitest |
| TypeScript | the same runtime as JavaScript, plus the type system | Express, axios, React, Lodash, Zod, Vitest |
| PHP | array_*, str_*, preg_*, PDO, json_*, DateTime, random_int | Composer, Guzzle, Monolog, PHPUnit, Laravel Collections, Symfony Console |
| CSS | custom properties, `calc`/`min`/`max`/`clamp`, `@media`, `@layer`, `@supports` | Tailwind CSS, Bootstrap, normalize.css, Animate.css |
| Swift | Foundation, ArgumentParser, Collections, XCTest | — |
| Pascal | SysUtils, StrUtils, Math, DateUtils (RTL units) | — |
| C | stdio.h, stdlib.h, string.h, math.h, time.h | — |
| Cilk | Cilk runtime (`cilk/cilk.h`) plus the C headers | — |
| Zig | `std`, `std.json` | — |
| Lisp | SBCL runtime, ASDF | — |
| Ruby | json, yaml, csv, net/http, sqlite3, minitest, optparse, logger, securerandom, set, rspec, sinatra | — |
| Dart | dart:convert, dart:io, dart:math, dart:async, dart:collection, package:http, package:test, package:path, package:args, package:yaml | — |
| PowerShell | Microsoft.PowerShell.Utility/Management/Archive, ImportExcel, Pester, SqlServer, PSScriptAnalyzer, System.Threading | — |
| Bash | bash-completion (a shell has no module system) | — |
| Lua | string, table, math, io, os, coroutine (`string.pack` for binary data) | LuaSocket, LÖVE, LPeg, lua-cjson, Penlight, busted, LuaFileSystem, dkjson, lyaml, redis-lua, luasdl2, rs232, linenoise |
| Perl | strict, warnings, List::Util, File::Spec, JSON::PP, Digest::SHA, Getopt::Long, POSIX | DBI, LWP::UserAgent, Moose, YAML::XS, Text::CSV, Try::Tiny, Imager, Mojolicious, Log::Log4perl, Audio::Wav, Device::SerialPort, MIDI::Simple, Term::ReadKey, Statistics::Descriptive, Math::Symbolic, Bit::Vector, Sys::Syscall |
| PostgreSQL | built-in text, array, numeric and jsonb functions | PostGIS, pgcrypto, pg_trgm, pgvector (through CREATE EXTENSION) |
| HLSL | none — a shader imports no package from this catalog | none — the picker marks every entry as unavailable, since the Import node is not offered for this target |
| RPG | none — the Import node is not offered for this target | none — ILE RPG has no module system here; `/copy` is a source include, not a package |
| Lean 4 | none in the catalog — type the line in the Import node (`import Mathlib`) | none — a package is whatever the module imports, which is outside this catalog |
| Julia | Random, Dates, Statistics, Test, Logging, SHA, UUIDs, Base.Threads, DelimitedFiles (standard libraries) | JSON3, HTTP, SQLite (installed with `julia -e 'using Pkg; Pkg.add("…")'`) |
| Assembly | none — the target is syscall-only by design | none — the picker marks every catalog entry as unavailable, since assembly has no import mechanism |

## Checking generated syntax

The **Problems** panel has a **Check syntax** button for the current target. It writes the generated file
to a temporary folder and compiles or parses it without running it:

| Target | Check |
|---|---|
| Python | `python -m py_compile` (a real CPython install) |
| C++ | `g++ -std=c++17 -fsyntax-only` or `clang++` |
| C# | `dotnet build` of a temporary project |
| Go | `go build` |
| Rust | `rustc --edition 2021 --emit=metadata` |
| Java | `javac` |
| JavaScript | `node --check` (parses the module without running it) |
| TypeScript | No single-file check: `tsc` needs the project's compiler options, so the panel says to run `npx tsc --noEmit` |
| PHP | `php -l` |
| Ruby | `ruby -c` |
| Dart | `dart analyze --no-fatal-warnings` (a lone file still parses; unresolved imports are reported by the analyser) |
| PowerShell | The PowerShell parser through `pwsh -NoProfile -Command` |
| Bash | `bash -n` |
| Swift | `swiftc -typecheck` |
| Pascal | `fpc` with `-O-` into a throwaway output |
| C | `cc -fsyntax-only -std=c11` (or `gcc`/`clang`) |
| Cilk | The same compile with `-fcilkplus` |
| Zig | `zig ast-check` |
| Lisp | SBCL's reader over the whole file, without evaluating a form |
| Lua | `luac -p` (or `lua` with `loadfile`) |
| Perl | `perl -c` |
| CSS | No checker: a browser applies the sheet |
| SQL | Requires a live PostgreSQL server; use **Run** or `psql -f main.sql` |
| HLSL | `fxc -T ps_5_0 -E main main.hlsl -Fo main.cso`, using the fxc that ships in the Windows SDK (found automatically, on PATH first). A real SM 5.0 compile; `dxc` only promotes the profile to 6.0 |
| RPG | No local compiler. The panel runs a 28-rule review of the free-form member (structure, scopes, blocks, prototypes, declarations, `for` headers) and labels the result a rules review, not a compile |
| Lean 4 | `lean main.lean` typechecks the module (Check syntax); Run uses `lean --run`, which compiles and executes `main`. Both find Lean through elan in `~/.elan/bin` when it is not on PATH |
| Julia | `julia` parses `main.jl` with `Meta.parseall`, which builds the syntax tree without running a line, when `julia` is on PATH |
| Assembly | Requires Linux; assemble the `.s` file there or in WSL |

The button reports missing toolchains and SQL/assembly limits as notes rather than calling the code
checked. A compiler error becomes an error row and its full output stays in the panel.

A library import only brings the package into the file. Its functions are called from **Call Function**
with a qualified name such as `numpy.mean`, `fmt::format`, `JsonConvert.SerializeObject` or
`List::Util::sum`, from **Method Call** for an object method, or from **Raw Code** when the API needs
syntax the canvas has no node for.

## Matching output across targets

Python is the reference: its `print` decides what the text should look like, and every other target is
made to agree with it. Two rules and one exception:

- **A list prints the way Python's `print` does: `[1, 2, 3]`, and `['red', 'green']` for text.**
  Brackets, `, ` between items, single quotes around text. Each runtime would otherwise choose for
  itself — Go prints `[1 2 3]`, C# prints `1, 2, 3`, Rust prints `["red"]` — so every target
  formats the list with its own helper instead (`studioList` in Go and Java, `StudioList` in C#,
  `studio_list` in C++ and Rust).
- **A list literal takes its element type from its own items.** All items numbers is the number list
  (`List<int>`, `List<Long>`, `[]int`, `Vec<i64>`, `std::vector<int>`); all items quoted strings is
  the text list (`List<string>`, `List<String>`, `[]string`, `Vec<String>`,
  `std::vector<std::string>`). Items that are names or calls leave the target's default in place,
  which is the number list. Java needs the element type spelled out on the declaration, so
  `List<String> words = new ArrayList<>(Arrays.asList("red", "green"));`.
- **Booleans keep the language's spelling.** Python and C# print `True` and `False`; C++, Go, Rust,
  Java and Lua print `true` and `false`; Perl has no boolean type, so a comparison is `1` or `""`.
  That is what the language's own print does, and rewriting it would make the generated line
  misreport the value's type. It is the only stdout difference left among the reference programs
  `npm run check:programs` runs, and only when a program prints a boolean at all.

Where the rule stops:

- **List operations are number lists.** `Append`, `Sort`, `Reverse`, `Sum`, `Index Of` and `Get`
  take the numeric list type in C#, Go, Rust and Java, so a text list cannot be handed to them
  there; C++ and Python helpers are generic. Build a text list with a List node and print it, or
  stay numeric.
- **SQL is a database, not stdout.** A printed array arrives as a `RAISE NOTICE` line in PL/pgSQL's
  own array format (`{red,green}`), so SQL cannot join the list-print rule. Text lists are declared
  `text[]` and written `ARRAY['red', 'green']::text[]`; number lists stay `bigint[]`.
- **Assembly has no lists, strings or objects at all.** Those nodes are hidden for that target and
  reported if a graph already carries them.

Lua and Perl join the list rule with a helper of their own: `dc_show` in Lua (tables) and the same
name in Perl (array refs). Both quote text inside a list and leave numbers bare, so
`[3, 1, 2]` and `['red', 'green']` come out exactly as Python writes them.

The reference programs are run wherever a toolchain exists and their stdout is compared with Python's;
`npm run check:toolchains` says which targets this machine can run, and the recorded results are in
[development.md](development.md). C++ is generated as `g++ -std=c++17` output but no C++ compiler is
installed on this machine, so its stdout has been inspected rather than measured. The language tours
are different: each one is written for its own target, imports that target's libraries and is
generated only for it, so its output is checked against the target's own semantics rather than
against Python's.

---

## Python

| | |
|---|---|
| File | `main.py` |
| Run | `python main.py` |
| Values | Untyped: numbers, `str`, `bool`, `list`, `dict` |
| Objects | `dict` literals: `{"noun": "dog"}` |
| Lists | `list` literals and comprehensions-free loops; `+` concatenates |
| Errors | real `try` / `except … as e` / `finally`, `raise` |

Python is the reference target: the importer and generator round-trip real scripts byte-for-byte in
stdout for the tested samples. Objects print with Python's own `print(dict)`.

Notes:

- `print(a, b)` in imported source is folded into one value with a space, because a Print node shows
  one value.
- Imports are collected at the top of the file, deduplicated against Import nodes.
- A Function node is written where the flow runs into it, so module-level values it uses stay above
  it and a call written after it still finds it. A definition no flow reaches is written beside the
  other definitions rather than dropped, so a Call never names a function that is missing.
- A `try` handler type is emitted verbatim, including tuples: `except (ValueError, OSError) as exc:`.
- A With node is the only target construct that exits its context manager: `with <header>:` is
  written as it was imported, so `with open(p) as f:` closes at the end of the block. Every other
  target warns and writes the body alone.
- A Function whose Signature field is filled writes that text between the parentheses, so
  `def f(a, b=1, *rest, **opts):` stays exactly as written. The Param fields still drive the pins
  and every other target.
- Python returns `None` when a function falls off its end, so no trailing `return` is appended there;
  an empty body gets `pass`.
- A For Each writes its Header verbatim: `for k, v in counts.items():` and `for i in range(10):` come
  back exactly as imported, so dicts, sets, generators, `enumerate`, `zip`, unpacking and mutation
  during iteration behave as they did in the source.
- An Augment Assign stays compound (`total += step`), so list `+=` still extends in place.
- Brackets are printed only where Python needs them: `(a + b) * c` keeps its pair, `a + b * c` gets
  none, and `a ** b ** c` stays right-associative while `(a ** b) ** c` keeps the pair that says so.
- Functions are written where they sit in the graph, not hoisted above the code that calls them, so an
  imported module keeps its order. Other targets hoist them, which C++ needs.
- An import block keeps the spacing it had: a blank line between two import groups and the blank lines
  before the first definition are written back as they were, so a regenerated file matches the source's
  header line for line.
- Notably missing: `not (a > b)` comes back as `not a > b`. Python reads both the same way.

---

## Round-trip coverage per target

Token identity after importing a target's own generated program and writing it out again, measured on
the importable targets: C# 100%, Java 100%, Go 100% (97–100% on hand-written code), C++ 99.3–100% and
Rust 98.7–100%. Python, measured on six hand-written app scripts by comparing `tokenize` streams with
`difflib`, keeps 96–100%; the smallest of them comes back byte for byte. Java, C# and Go reproduce a
hand-written inventory program token for token; C++ and Go keep 86–95% of one, Rust about 60%. SQL
round-trips a `DO` block, its control flow and its `CREATE FUNCTION` definitions, while a plain
`SELECT` or DDL statement stays source. Every other target has no importer, so there is no round-trip
to measure: Lua, Perl, JavaScript, TypeScript, PHP, CSS, Ruby, Dart, PowerShell, Bash, Swift, Pascal,
C, Cilk, Zig, Lisp, HLSL, RPG, Lean and Julia generate code only.

Re-imported for-each loops keep their header, type declarations that carry data are kept whole, and
runtime helpers (`studio*`) are skipped so the generator does not write them twice.

Module-level statements keep the order the source had them in: a module docstring stays first, above the
import header, so it is still the module's `__doc__`, and a class or function sits where it was written
rather than being hoisted. Only imports move, into the header the file starts with.

What still differs in Python: adjacent string literals are merged, redundant brackets in comparisons are
dropped, tuple unpacking goes through a temporary, and tabs become four spaces.

---

## C++

| | |
|---|---|
| File | `main.cpp` |
| Run | `g++ -std=c++17 main.cpp -o main` (MinGW-w64 or LLVM on Windows) |
| Values | `long long`, `std::string`, `bool`, `std::vector<int>`, `std::map<std::string, std::string>` |
| Errors | `try` / `catch (const std::exception& e)`; **no `finally` keyword** — a scope guard runs the cleanup |
| Helpers | `studio_append`, `studio_sort`, `studio_reverse`, `studio_concat`, `studio_sum`, `studio_index_of`, `studio_upper`, `studio_lower`, `studio_trim`, `studio_replace`, `studio_ends_with`, `studio_to_int`, `studio_map_text`, `studio_list`/`studio_item`, `studio_finally_guard` |

- Declarations use `auto`, so literals decide the type.
- Text literals are wrapped in `std::string(...)` so `+`, `==`, `.find` and `<<` behave.
- Objects print through `studio_map_text`; lists print through `studio_list`, which quotes text
  the way Python does.
- `Raise` becomes `throw std::runtime_error(value)`. There is no exception *cause* in C++.
- For Each emits `for (const auto& item : values)`, and a `range(…)` header becomes a counted `for`.
- Division and modulo go through `studio_div` / `studio_mod`, which throw on a zero divisor. C++
  otherwise leaves `a / 0` as undefined behaviour — the process dies instead of the Try catching it.
- A `switch` only takes an integer, so a Switch on text becomes an `if` / `else if` chain of the same
  `std::string` comparison tests, with the default as the final `else`.

---

## C#

| | |
|---|---|
| File | `Program.cs` |
| Run | `dotnet run` (or the app writes a `.csproj` next to it) |
| Values | `long`, `string`, `bool`, `List<int>`, `Dictionary<string, string>` |
| Errors | `try` / `catch (Exception e)` / `finally` |
| Helpers | `StudioAppend`, `StudioSort`, `StudioReverse`, `StudioSum`, `StudioConcat`, `StudioToLong`, `StudioMapText`, `StudioList<T>` |

- Numeric lines use `var`/`long` and the helpers copy lists rather than mutating them, matching the
  node's "returns a new list" semantics.
- `Raise` becomes `throw new Exception(value)`.
- For Each emits `foreach (var item in values)`, and a `range(…)` header becomes a counted `for`.
- The runner creates `Dimensional.csproj` in its temp folder with `ImplicitUsings` and the installed
  SDK's target framework.

---

## Go

| | |
|---|---|
| File | `main.go` |
| Run | `go run main.go` |
| Values | `int`, `string`, `bool`, `[]int`, `map[string]string` |
| Errors | no exceptions: a **Try** becomes a closure with `defer`/`recover`, and `Raise` a `panic(value)` |
| Helpers | `studioList`, `studioSort`, `studioReverse`, `studioContains`, `studioIndexOf`, `studioSum`, `studioToInt`, … |

- A `try` block that must rethrow re-panics inside the deferred function, so the surrounding
  behaviour matches the other targets.
- `finally` runs inside the same closure.
- Maps print as `map[k:v]` (Go's own formatting).
- For Each emits `for _, item := range values`, and a `range(…)` header becomes a counted `for`.

---

## Rust

| | |
|---|---|
| File | `main.rs` |
| Run | `rustc main.rs` |
| Values | `i64`, `String`, `bool`, `Vec<i64>`, `std::collections::HashMap<String, String>` |
| Errors | `catch_unwind` around the body; `Raise` is `panic!`; the handler prints the panic message |
| Helpers | `studio_map`, `studio_to_int`, `studio_panic_text`, `studio_list` (with the `StudioText` trait), list helpers |

- Variables are `let mut` only where the graph assigns to them.
- For Each emits `for item in values`, and a `range(…)` header becomes `for i in a..b` (with
  `step_by` when the header gives a step).
- `try`/`finally` are implemented with `catch_unwind` plus a typed result carried out of the closure.
- Panics that are caught still print Rust's default panic line on stderr; that is the standard hook and
  is kept so an uncaught panic stays visible.

---

## Java

| | |
|---|---|
| File | `Main.java` |
| Run | `javac Main.java && java Main` |
| Values | `long` (literals get an `L` suffix), `String`, `boolean`, `ArrayList<Long>`, `Map<String, String>` |
| Errors | `try` / `catch (Exception e)` / `finally`; `Raise` throws `RuntimeException` |
| Helpers | `studioAppend`, `studioSort`, `studioReverse`, `studioSum`, `studioConcat`, `studioIndexOf`, `studioToInt`, `studioMap`, `studioList` |

- A single `Main` class holds the helpers, your functions and `main`.
- Field writes use the same dotted form in every target, so a **Set Property** node reads the same
  everywhere; only SQL has no equivalent and says so.
- Containers write differently: **Set Item** emits `map.put(key, value)` for a record and
  `list.set(index, value)` for a list, chosen from the container's static type.
- For Each emits `for (var item : values)`, and a `range(…)` header becomes a counted `for`.
- Text indices are shifted to the Java API's own argument order by the emitters (`substring`,
  `charAt`).

---

## JavaScript (Node, ES modules)

| | |
|---|---|
| File | `main.mjs` |
| Run | `node main.mjs` (Node 18+); in a browser, `<script type="module">` |
| Values | `number`, `string`, `boolean`, `null`, arrays, plain objects |
| Objects | `{ "key": value }` |
| Lists | arrays — `[1, 2, 3]`, `.length`, `.slice`, `.includes` |
| Errors | `try` / `catch (error)` / `finally` |
| Helpers | `studioShow` (list and record printing), `studioMod` (Python-style `%`) |

Notes:

- Declarations are `let` with an inferred type: a graph may assign a different type to the same name
  later, and JavaScript allows it.
- Functions are `function name(params) { … }`. A function that falls off its end returns `undefined`,
  which is Python's `None`, so no default return is invented.
- For Each writes `for (const item of items)`; a counted range writes
  `for (let i = 0; i < n; i += 1)` (and `>` for a negative step).
- Division is `/`, which is floating point like Python's; **modulo goes through `studioMod`**, because
  JavaScript's `%` keeps the sign of the dividend while Python keeps the sign of the divisor.
- Imports are ES module lines and are written verbatim at the top. An Import node already written as
  `import`, `export`, `const … require(…)` or `//` is kept; anything else is commented out with a
  warning, since `import math` is not JavaScript.
- Lists and records print through `studioShow`, so a list reads `[3, 'two']` the way Python prints it.
  Numbers, text and booleans print directly — `true`/`false` is a deliberate difference from Python's
  `True`/`False`, the same one C++ and Java make.
- String literals are `JSON.stringify` output, so quotes, backslashes and newlines survive exactly.
- Raise writes `throw new Error(String(value))`. JavaScript has no exception cause argument as Python
  does, so a connected Cause value is reported and dropped.
- A Record Literal writes one quoted key per field; reading a field is `object.field`.

## TypeScript

| | |
|---|---|
| File | `main.ts` |
| Run | `npx tsc main.ts --target es2022 --module es2022 && node main.js`, or `npx tsx main.ts` |
| Values | the JavaScript runtime, typed as `number`, `string`, `boolean`, `number[]`, `Record<string, unknown>` |
| Errors | `try` / `catch (error)` / `finally` |
| Helpers | `studioShow`, `studioMod`, both typed |

Notes:

- TypeScript is a superset of JavaScript, so the two targets share every emitter. The difference is in
  the signature: a Function node's parameters and return value are annotated from the graph's port
  types, and a function with no return value is `void`.
- Declarations stay `let name = value` and rely on inference. Annotating them would fight the graph,
  where one name can hold a number and later a string.
- The generated helper is `function studioShow(value: unknown): string`, and the code type-checks under
  `strict` on its own.
- Any expression written by the JavaScript target is valid TypeScript; the docs and the API reference
  list the same names for both.
- Node built-ins such as `node:fs` need `@types/node`; without it, `tsc` reports the module but still
  emits the file.
- Remember that types are erased: `tsc` checks the file, the runtime does not.

## PHP

| | |
|---|---|
| File | `index.php` |
| Run | `php index.php` (PHP 8.0+) |
| Values | `int`, `float`, `string`, `bool`, `null`, arrays |
| Objects | arrays with string keys, `["key" => value]`; dynamic properties as `->{name}` |
| Lists | arrays — `[1, 2, 3]`, `count`, `array_merge` |
| Errors | `try` / `catch (Throwable $e)` / `finally` |
| Helpers | `dc_show`, `dc_sum`, `dc_index`, `dc_sort`, `dc_reverse`, `dc_slice`, `dc_slice_from`, `dc_slice_to` |

Notes:

- Every variable carries its `$` sigil; the generated file opens with `<?php` and
  `declare(strict_types=1);`.
- Text joins with `.`, not `+`. Appending to a list uses `array_merge`, because `+` on arrays is a key
  union that keeps the left side's keys.
- Print uses `echo`. Lists, records **and booleans** go through `dc_show`, because `echo true` prints
  `1` and `echo false` prints nothing, while Python prints `True`/`False`.
- For Each writes `foreach ($items as $item)`; a counted range writes a `for` loop, with `>` and a
  negative step for a descending range.
- `catch (Throwable $e)` catches both `Exception` and `Error`; a graph's catch type has no PHP class
  behind it, so the broad type is the honest mapping.
- Raise writes `throw new RuntimeException(value)`. PHP has no raise-from, so a Cause value is reported
  and dropped.
- Division by zero throws `DivisionByZeroError`, which a Try catches — the same behaviour as Python.
- An Import node written as `use …`, `require`, `include` or a comment is copied; anything else is
  commented out with a warning.
- A closure's `fn` and PHP 8 functions (`str_contains`, `str_starts_with`, `array_is_list`) are used
  freely: the target is PHP 8, not PHP 5.

## C

| | |
|---|---|
| File | `main.c` |
| Run | `cc -std=c11 main.c -o main && ./main` |
| Values | `long long`, `const char *`, `int` (boolean) |
| Objects | not offered |
| Lists | whole-number lists through `studio_list`, a counted `long long` array; text lists are not modelled |
| Errors | not offered |
| Helpers | `studioMod`, `studioConcat`, `studio_list_make`, `studio_list_len`, `studio_list_get`, `studio_list_sum`, `studio_list_has`, `studio_list_sort`, `studio_list_reverse`, `studio_print_list` |

Notes:

- Start's statements become the body of `int main(void)`; routines get prototypes above `main` so the
  order they are written in does not matter.
- A number is `long long` and a whole-number literal carries the `LL` suffix; text is `const char *`
  and a boolean is an `int` whose Print uses `%d`.
- `%` goes through `studioMod` for Python's sign rule; `/` is C's integer division, so it truncates
  (no float is produced the way Python's `/` does).
- Text concatenation is `studioConcat`, which allocates a new string with `malloc`; there is no garbage
  collector, so a loop that concatenates a lot grows the heap.
- A `switch` only takes an integer, so a Switch on text becomes an `if` / `else if` chain that compares
  with `strcmp(…) == 0`, which is the equality `const char *` values actually have.
- **Records and exceptions are not offered**, and a graph that already carries one reports it. A list
  is the `studio_list` helper's counted array: a List node, Length, For Each, Sum, Sort, Reverse and
  Contains work on it, and a text list is not modelled because `const char **` would need its own
  lifetime rules.
- The Import node accepts `#include` lines and they are merged with the fixed `stdio.h`, `stdlib.h` and
  `string.h` headers. Library call nodes are hidden for C for now: the imports work, the per-call
  emitters do not exist yet.

## Cilk

| | |
|---|---|
| File | `main.cilk.c` |
| Run | `cc -fcilkplus main.cilk.c -o main` |
| Values | same as C |
| Lists | same as C — whole-number `studio_list` arrays |
| Objects / errors | not offered |
| Header | `#include <cilk/cilk.h>` |

Notes:

- Cilk is C plus parallel loops: a counted For with step 1 writes `cilk_for`, and any other step stays
  an ordinary `for` because `cilk_for` requires the canonical `i++` form.
- Everything else — types, printing, helpers, the gated palette — is the C target; the tour is the C
  tour with the runtime header available.
- A compiler with Cilk Plus support is required (GCC 5–7 with `-fcilkplus`, or Intel's compiler);
  without it the file is ordinary C except for `cilk_for`.

## Lisp

| | |
|---|---|
| File | `main.lisp` |
| Run | `sbcl --script main.lisp` (SBCL) |
| Values | exact numbers, strings, `t`/`nil` |
| Objects | not offered |
| Lists | proper lists — `(list …)`, walked with `dolist` and reordered with `sort`/`reverse` |
| Errors | not offered |
| Helpers | none; forms only |

Notes:

- Every construct is a form. A block opens the operator and a `progn`, so all blocks close with
  `))` — the tour shows `if`, `loop` and `defun` in that shape.
- A Declare node is `(defparameter name value)`, a later write is `(setq name value)`.
- `%` is `(mod a b)`, which follows the divisor's sign like Python's; `/` is exact and produces a
  rational (`7/2`), not a float.
- Print is `(format t "~a~%" value)`; booleans print as `T`/`NIL`.
- A function is `(defun name (a b) (progn …))` and returns with `(return-from name value)`.
- **Records and exceptions are not offered**, and a graph that already carries one reports it.
- Run and the Problems-panel reader check use SBCL.

## HLSL (pixel shader)

| | |
|---|---|
| File | `main.hlsl` |
| Run | `dxc /T ps_5_0 /E main main.hlsl` (or fxc); no shader compiler is installed here |
| Entry | `float4 main(float2 uv : TEXCOORD0) : SV_Target` |
| Values | `float`, `bool` |
| Objects | not offered |
| Lists | not offered |
| Errors | not offered |
| Text | not offered — no Print, Import or string nodes |
| Helpers | none; the entry declares `float4 color` and returns it |

Notes:

- A shader is not a console program: there is no output stream. The Start node's statements are the
  body of the pixel shader, the coordinate arrives in `uv`, and the entry declares
  `float4 color = float4(0.0, 0.0, 0.0, 1.0)` before them and returns it after them. A graph that
  declares its own `color` keeps that declaration instead, and a scalar one is splatted into RGBA on
  the way out, so Raw Code can own the accumulator.
- **The result is the colour.** Accumulate with an Augment node (`color += shade;`) or overwrite it
  with an Assign node; there is nothing to print.
- Declarations are `float name = value;` (or `bool`), arithmetic is parenthesised C-style, and Modulo
  is `fmod(a, b)` because `%` is integer-only in HLSL.
- **Every loop is bounded.** A While is emitted with a guard counter that stops it after 1024 passes,
  and a counted For is `for (int i = 0; i < n; i += step)`, which a compiler can unroll.
- Functions become `float` helpers above the entry point (`float name(float a)`), and a typed function
  always ends with a return so every path is covered.
- **Print, Import, lists, records, Raise/Try and text are not offered.** The palette hides them for this
  target and a graph that already carries one reports it. Package, file and string built-ins are absent
  for the same reason, so there is no library wall in the tour — its first note says so instead.
- The tour and its three examples were compiled on this machine with `fxc` (a real `ps_5_0`, confirmed
  from the binary's `SHEX` version token) and `dxc` (`ps_6_0`, DXIL), both from Windows SDK
  10.0.26100: four of four, no warnings, strict mode included. `dxc -T ps_5_0` accepts the profile but
  promotes it to 6.0, so `fxc` is the true SM 5.0 check.
- Check syntax is a real compile: it locates `fxc.exe` (PATH first, then the newest
  `Windows Kits\10\bin\<version>\x64\fxc.exe`) and runs `-T ps_5_0 -E main`, so a type error or a bad
  entry point arrives as the compiler's own `error X####` line. Run still has nothing to execute: a
  shader is drawn by a host, so that button explains it instead of pretending to run.
- When no SDK is present the panel says fxc was not found rather than claiming the shader compiles.

## RPG (ILE free-form)

| | |
|---|---|
| File | `main.rpgle` |
| Run | IBM i (`CRTBNDRPG`) or an RPGLE cross-compiler; no local toolchain |
| Values | `int(20)`, `varchar(256)`, `ind` |
| Objects | not offered |
| Lists | not offered |
| Errors | not offered |
| Helpers | none; `dcl-pr` prototypes for the graph's subprocedures |

Notes:

- Every member opens with `**free`. Start's statements are the calculations; a
  Function node is a `dcl-proc … end-proc` subprocedure whose return type and
  parameters live in `dcl-pi`, and a `dcl-pr` prototype for each of them is
  written in the declaration section so a call above the definition still
  resolves.
- **Declarations are a section, not a statement.** RPG rejects a `dcl-s` inside
  an If or a loop, so each scope collects its own declarations at its top: the
  program's in the member's declaration section, a procedure's directly after
  its `end-pi;`. That is also what makes a procedure's variables local, so two
  subprocedures can both declare `total` without sharing one field, and the
  initialising assignment still happens where the node was. Duplicate names
  within one scope are collapsed to the first declaration.
- Types follow the canvas: `int(20)` for a number, `varchar(256)` for text and
  `ind` for a boolean, with `*on`/`*off` for the literals. Print is `dsply`, which
  takes an expression in free-form, so text goes straight in and a number goes
  through `%char`: `dsply %char(n);` prints the digits instead of an edited
  number field.
- Comparisons are `=`, `<>`, `<`, `>`, `<=`, `>=` with `and`, `or` and `not` for
  logic; Modulo is `%rem(a: b)`, since RPG has no `%` operator.
- Blocks close with their own opcode: `endif;`, `enddo;` (`dow` tests before
  every pass, like a C `while`) and `endfor;` for a counted `for i = 1 by 1 to 3;`
  (`BY` and `TO` may be written in either order, and a negative increment counts
  `DOWNTO ... BY`, which is the documented form). A `for` index has to be a
  declared numeric scalar, so a counted loop adds `dcl-s i int(20);` to its
  scope's declaration section even though no Declare node wrote it. The loop
  exits are `leave;` and `iter;`: RPG has no `break` and no `continue`.
- The member is a program, not a module: it asks for `ctl-opt dftactgrp(*no);`
  right after `**free`, which ILE requires of a program that contains
  subprocedures, and it ends its calculations with `*inlr = *on;` so the program
  returns to its caller instead of cycling.
- **Lists, records, Raise/Try, For Each and Import are not offered.** The palette
  hides them and a graph that already carries one reports it.
- **Lists are not offered, deliberately.** ILE RPG has no dynamic array and a
  subprocedure cannot return an array, so a node whose result is a list (Sort,
  Reverse, Insert, Remove) has no honest expression form here. The language does
  have `%LIST` (7.3+ with a PTF), `%SPLIT`, `%ELEM`, `%XFOOT` and `SORTA`, but
  all of them work on a declared `DIM(n)` array and `SORTA` is a statement, not
  a value — supporting them would change the emit contract for list nodes. The
  list, index and For Each nodes stay gated for this target.
- The `%`-function emitters were checked against the ILE RPG Reference: `%SCAN`
  returns 0 when the string is absent, `%DIV(n : m)` returns the integer portion
  of n/m, `%SUBST` is 1-based, and `%UPPER`/`%LOWER` need 7.2 TR / 7.3 TR10 plus
  PTFs. Character Code is *not* offered: `%CHAR` converts numeric data to
  character data, so it never returns the ordinal value of a character.
- There is no RPG compiler on a Windows or Linux workstation, so **Check syntax
  reviews the member against 28 documented rules** instead of claiming a compile:
  `**free` placement and tabs, reserved names, duplicate and late declarations,
  block balance and `else` placement, `leave`/`iter` inside a loop, the procedure
  interface following `dcl-proc`, prototype/interface agreement, declared
  identifiers, `for` headers, literal types, balanced parentheses, unterminated
  statements and literals, unknown built-ins and colon-separated arguments,
  `dsply` operands, `*inlr` and `dftactgrp(*no)` for a program with subprocedures,
  and calculations above the procedures. The panel labels the result a rules
  review rather than a pass, and Run still explains that only IBM i or a
  cross-compiler can execute the program. `npm run check:rpg-rules` runs the same
  review over every generated RPG program and requires every rule to still fire
  on a sample that breaks it, so the review cannot drift into a rubber stamp.

## Lean 4

| | |
|---|---|
| File | `main.lean` |
| Run | `lean main.lean` typechecks; `lean --run main.lean` executes |
| Values | `Int`, `Float`, `String`, `Bool` |
| Objects | not offered |
| Lists | `List Int` / `List String`, walked with `for item in xs do` |
| Errors | not offered |
| Helpers | `Id.run` for pure function bodies |

Notes:

- The file is one `def main : IO Unit := do` block: Start's statements are its
  body, and `IO.println` is where Print goes. Blocks end by indentation, so there
  are no braces or closing tokens anywhere.
- A Declare node is `let mut name : Int := value` (the type follows the value: a
  decimal makes it `Float`) and a later write is `name := value`. Lean's `+=`
  notation is deliberately not used: the assignment is expanded instead.
- If is `if cond then … else …`, a loop is `while cond do …`, a list walk is
  `for item in xs do …` and a counted loop is `for i in [0:3] do …`. Lean's range
  has no step, so a stepped counted loop is reported and counted by one.
- A Function node is pure, so it becomes `def f (n : Int) : Int := Id.run do` with
  an explicit `return`: the same do-notation, run in the identity monad, which
  keeps one statement model for the canvas. A typed function always ends with a
  return so every path has a value, and that closing return is dropped when the
  statement above it at the same depth already returns — it would be dead code.
  A return that follows an `if` branch stays, because that branch may not have
  been taken.
- Text is `String` with `++` for concatenation and `.length` for a length; a list
  literal is `[1, 2, 3]` with its element type inferred from the items.
- **Records, mutable fields, Raise/Try and With are not offered.** Import stays
  enabled — type the module line (`import Mathlib`) — but the catalog has no Lean
  entries, so there is nothing to pick from the menu.
- Check syntax runs `lean main.lean`, which typechecks without running; Run runs
  `lean --run main.lean`, which compiles and executes `main`. Both find Lean
  through elan in `~/.elan/bin`, so no PATH change is needed; otherwise the panel
  says how to install it.
- The generated tour, all five reference examples and the edge cases this page
  describes (a return inside a branch, a `Float`, a `break` inside a `while`, a
  `String` function) were typechecked with Lean 4.36.0, installed with elan, and
  each one's output was compared with the JavaScript rendering of the same graph:
  the printed lines are identical.

## Julia 1.x

| | |
|---|---|
| File | `main.jl` |
| Run | `julia main.jl` (no build step) |
| Values | `Int`, `Float64`, `String`, `Bool`, `nothing` |
| Objects | `Dict{String, Any}`, read and written through a string key |
| Lists | `Vector` with 1-based indexes — `push!`, `sort`, `reverse`, `sum`, `in` |
| Errors | `try` / `catch error` / `finally`, with `Base.error("…")` for Raise |
| Helpers | `studio_div`, `studio_text`, `studio_show`, `studio_index_of`, `studio_list_index_of`, `studio_char_at`, `studio_substring`, `studio_char_code`, `studio_read_number` |

Notes:

- Start's statements are the body of `function main()`, which the last line calls.
  Julia's soft scope would otherwise turn a loop assignment into a new local and
  warn about it; inside a function a loop shares `main`'s locals, so the graph's
  counters and accumulators behave the way they do in every other target.
- A Declare node is a plain assignment (`total = 2 + 3`), a later write is the
  same line and Augment uses `+=`. Julia infers the type from the value, so no
  declaration carries a type name.
- Print is `println`. A boolean prints as `True`/`False` and a list or record is
  rendered the way Python renders it, through `studio_text` and `studio_show`,
  which the file defines only when a Print needs them. A missing value prints
  `None`. Numbers and text print as themselves.
- If is `if cond … elseif … else … end`, a loop is `while cond … end`, For Each is
  `for item in items`, and the counted loop an imported `range(…)` becomes is
  `for i in (start):(step):(stop)`, whose stop is inclusive. Break is `break` and
  continue is `continue`; every block closes with `end`.
- A Function node is `function name(params) … end` with an explicit `return` where
  the graph has one. Functions are written above `main`, so every call has a
  definition to bind to.
- `%` is `mod(a, b)`, which follows the divisor's sign the way Python's `%` does
  (`rem` follows the dividend and would disagree on negative inputs). `/` is
  `studio_div`, which raises on a zero divisor instead of returning `Inf`, again
  matching Python. Power is `^`.
- Lists and records are real values: a list literal is `[1, 2, 3]`, Append is
  `push!`, Sort and Reverse return a new vector, and a record is
  `Dict{String, Any}("key" => value)`. Julia counts from 1 and its slices are
  inclusive on both ends, so Get, Set, Slice, Slice From, Slice To, Char At,
  Substring, Index Of and Char Code go through the `studio_` helpers, which
  translate the canvas' 0-based, end-exclusive positions and clamp a range that
  runs past the end.
- Text uses Julia's own functions: `uppercase`, `lowercase`, `strip`,
  `replace(s, from => to)`, `occursin(needle, s)`, `startswith`, `endswith`,
  `split`, `join` and `repeat`. Concatenation of two values is `string(a, b)`,
  which converts as it joins, and length is `length(value)`.
- Raise is `Base.error(string(value))` (a bare Raise rethrows); Try is
  `try … catch error … finally … end` with the error name bound in the catch.
  The qualified call matters: a Catch variable is usually named `error`, and
  inside that block an unqualified `error(…)` would call the bound exception
  instead of the function, so a Raise inside a Catch would fail with a
  MethodError. `studio_div` uses `Base.error` for the same reason.
- Imports are `using Module`. Random, Dates, Statistics, Test, Logging, SHA,
  UUIDs, Base.Threads and DelimitedFiles are standard libraries; JSON3, HTTP and
  SQLite are packages, and the Problems panel carries the `Pkg.add` line for
  each.
- **With is not offered.** Julia has no context manager to nest a body in, so the
  palette hides that node and a graph that already carries one reports it.
- Check syntax runs `julia` with a short program that `Meta.parseall`s the file:
  Julia's own parser reports a syntax error without evaluating anything. Run
  executes `julia --startup-file=no main.jl`. Both name the install command when
  `julia` is not on PATH.
- The generated tour, all six reference examples and the building-block samples
  were run with Julia 1.13.4 and their output was compared line by line with the
  Python rendering of the same graph: all 30 programs printed identical output.

## Zig

| | |
|---|---|
| File | `main.zig` |
| Run | `zig run main.zig` (Zig 0.11+) |
| Values | `i64`, `[]const u8`, `bool` |
| Objects | not offered |
| Lists | not offered |
| Errors | not offered — Raise and Try are reported, and For Each is not offered either |
| Helpers | `studioMod`, `studioConcat` |

Notes:

- Start's statements become the body of `pub fn main() void`; routines are written above it.
- Zig has no `+` for text: concatenation is `studioConcat`, which allocates with the page allocator.
- `%` goes through `studioMod` (`@mod` follows the divisor's sign, like Python); `/` is integer
  division on `i64`.
- Printing is `std.debug.print` with a compile-time-checked format: `{d}` numbers, `{s}` text, `{}`
  booleans.
- **Lists, records and exceptions are not offered.** The palette hides them and a graph that already
  contains one reports it.
- `zig ast-check main.zig` is the Problems-panel check; `zig run` is the Run button.

## Swift

| | |
|---|---|
| File | `main.swift` |
| Run | `swift main.swift` (Swift 5) |
| Values | `Int`, `Double`, `String`, `Bool`, arrays, dictionaries |
| Objects | `[ "key": value ]`, read with `["key"]` |
| Lists | `[…]`, `.count`, `.sorted()`, `.reduce(0, +)` |
| Errors | `do` / `catch` with a thrown `StudioError` |
| Helpers | `studioShow`, `studioMod`, `studioIndex`, `StudioError` |

Notes:

- Top-level code is allowed because the file is `main.swift`; functions are written above it.
- `%` goes through `studioMod` to keep Python's sign rule; `Int / Int` truncates in Swift, unlike
  Python's float division.
- Lists print through `studioShow`; a dictionary key is read as `object["key"]` and needs a cast when
  the value is used as a number.
- `try` has no `finally` in Swift: a Finally pin on the Try node is reported, not silently moved.
- An Import node is `import Foundation`; other `import` lines are kept as written.
- The generated file has no package manifest: `swift main.swift` runs a single file, and a package is
  needed before adding dependencies.

## Pascal

| | |
|---|---|
| File | `main.pas` |
| Run | `fpc main.pas` (Free Pascal, `{$mode objfpc}`) |
| Values | whole numbers and reals (`Double`), text, `Boolean` |
| Objects | not offered |
| Lists | `TStringArray`, the SysUtils dynamic array, shared by number and text lists |
| Errors | Try is offered as `try … except … end`; Raise is not, and is reported |
| Helpers | `StudioNum`, `StudioMod`, `StudioSum`, `StudioSortNum`, `StudioReverse`, `StudioHas`, `StudioJoin` |

Notes:

- Declarations are hoisted: a Declare node becomes `total := …`, and the wrapper writes every name into
  the program's `var` block before `begin`. Routines therefore assign to global variables rather than
  declaring locals.
- A function returns by assigning its own name (`twice := n * 2;`), which is the Pascal spelling of
  `return`.
- `if`/`while` blocks are `begin … end;`, and `else` is written between the two `end`s.
- Numbers print through `StudioNum` so `5` does not appear as `5.0000000000000000E+000`; `%` goes
  through `StudioMod`.
- **Records are not offered**, and a graph that already carries one reports it. A list is a
  `TStringArray`, so one representation holds both a number list and a word list; the numeric helpers
  convert with `StrToFloat`, which is the price of not guessing an element type at declaration time.
- Every `uses` line is emitted on its own line, so a library import can be recognised by the checker.

## Ruby

| | |
|---|---|
| File | `main.rb` |
| Run | `ruby main.rb` (Ruby 3) |
| Values | integers, floats, strings, booleans, `nil`, arrays, hashes |
| Objects | hashes — `{ "key" => value }`, read with `["key"]` |
| Lists | arrays — `[1, 2, 3]`, `.length`, `.sum`, `.sort` |
| Errors | `begin` / `rescue => e` / `ensure` |
| Helpers | `studio_show` (list and hash printing) |

Notes:

- Blocks close with `end`, so If, While, For Each, Function and Try all use it; `else` has no
  trailing token of its own.
- `%` already keeps the sign of the divisor, exactly like Python's, so no helper is needed.
- Division of two integers is integer division in Ruby, while Python's `/` returns a float. The
  generated code keeps Ruby's behaviour and says so; use a float literal when a fraction is wanted.
- For Each writes `items.each do |item| … end`; a counted range writes `0.step(limit - 1, 1) do |i| … end`.
- `puts` prints text unquoted; lists and hashes go through `studio_show`, which formats them as Python
  does (`[1, 'two']`).
- `raise value` raises a RuntimeError; Ruby has no raise-from, so a Cause is reported and dropped.
- An Import node is `require "json"` (or `require_relative`); anything else is commented out.
- Function parameters are plain names, and a function that falls off its end returns nil.

## Dart

| | |
|---|---|
| File | `main.dart` |
| Run | `dart run main.dart` (Dart 3) |
| Values | numbers, strings, booleans, `null`, `List`, `Map<String, dynamic>` |
| Objects | `{ "key": value }`, read with `["key"]` |
| Lists | `[1, 2, 3]`, `.length`, `.sublist`, `.contains` |
| Errors | `try` / `catch (error)` / `finally` |
| Helpers | `studioShow`, `studioMod` |

Notes:

- The file has a `main()` entry point: Start's statements run inside it and functions are written
  above.
- Variables are declared `dynamic` so a name may change type the way the graph allows; a hand-written
  Dart file should prefer concrete types.
- Function parameters are dynamic for the same reason, and a function with no return value is `void`.
- `%` goes through `studioMod`, because Dart's `%` keeps the sign of the dividend and Python's does
  not.
- Lists and maps print through `studioShow`; Dart's own list printing writes strings with double
  quotes.
- `math.min`, `max`, `pow` and `sqrt` need `dart:math`; the generator adds the import when one is used.
- For Each writes `for (final item in items)`; a counted range writes a `for` loop with the
  comparison reversed for a negative step.
- An Import node is written as `import '…';`; anything else is commented out with a warning.

## PowerShell

| | |
|---|---|
| File | `main.ps1` |
| Run | `pwsh main.ps1` (PowerShell 7) |
| Values | numbers, strings, booleans (`$true`/`$false`), `$null`, arrays, hashtables |
| Objects | `@{ "key" = value }`, read with `["key"]` |
| Lists | `@(1, 2, 3)`, `.Count`, `-contains` |
| Errors | `try` / `catch` / `finally` |
| Helpers | `StudioShow`, `StudioMod` |

Notes:

- Variables carry `$`; comparisons are spelled `-eq`, `-ne`, `-lt`, `-le`, `-gt`, `-ge`, and the
  logical nodes write `-and`, `-or`, `-not`.
- `%` goes through `StudioMod` to keep Python's sign rule.
- A function is `function Name { param($a, $b) … }`; PowerShell returns through the output stream, so
  the generated `return` statement is a statement, not a typed result.
- Function calls are written `Name $arg0 $arg1` because `Name(1, 2)` would pass one array. Calls
  through a method (`object.Method(args)`) keep their parentheses.
- Lists and hashtables print through `StudioShow`.
- `using namespace …` lines are hoisted above `Import-Module` lines, since PowerShell requires them
  first in a script.
- An Import node is `Import-Module X` or `using namespace X`; other text is commented out.
- `throw "message"` is the Raise node; a Cause is reported and dropped.

## Bash

| | |
|---|---|
| File | `main.sh` |
| Run | `bash main.sh` (Bash 5) |
| Values | whole numbers, text, exit statuses |
| Objects | not offered — a shell has no record |
| Lists | a whitespace-separated string, the shell's own list type |
| Errors | not offered — Try and Raise are reported |
| Helpers | `studio_trim`, `studio_replace`, `studio_contains`, `studio_starts`, `studio_ends`, `studio_index`, `studio_char`, `studio_sub` |

Notes:

- Arithmetic is integer-only: every arithmetic node is a `$(( … ))` expansion, division truncates, and
  a decimal literal is reported and truncated.
- A variable is `name=value`; reads are `${name}` and string assembly is adjacent expansion.
- A comparison is an arithmetic expansion too, so `if [ $(( a > b )) -ne 0 ]; then` is the shape a
  condition takes.
- Blocks close with `fi`, `done` or `}`, one per construct.
- A function is `name() { local a="$1" … }`. It returns through stdout (`echo`), so a call is a command
  substitution: `$(name arg)`. A Print inside a called function is therefore captured rather than
  shown.
- **Records and exceptions are not offered** for this target, and the Problems panel reports any that
  are already on the canvas. A list is a whitespace-separated string: an item that itself contains a
  space cannot be represented, which is the documented limit of the model. The literal, Length, For
  Each, Assert and Exit nodes are offered; index, insert and sort-by-key are not, because they need a
  container with positions.
- An Import node is `source path`; anything else is commented out.
- The generated script starts with `#!/usr/bin/env bash` and `set -u`.

## CSS (stylesheet)

| | |
|---|---|
| File | `styles.css` |
| Use | `<link rel="stylesheet" href="styles.css">`, or `@import` it from another sheet |
| Values | numbers, strings, `calc(…)` expressions, custom properties |
| Objects | not offered — a stylesheet has no record |
| Lists | not offered — a stylesheet has no list |
| Errors | none |

Notes:

- This target is a **theme layer**, not a program. Each Declare becomes `--name: value;` inside one
  `:root` block, and Get Variable becomes `var(--name)`, so the values compose with hand-written
  rules exactly like ordinary custom properties.
- Arithmetic is wrapped in `calc()`, because a stylesheet has no expressions outside it.
- An Import node becomes `@import`, which is hoisted above the `:root` block; a line that is not an
  `@import` or a comment is written as a comment and reported.
- Nodes the language cannot express — If, While, For Each, Function, Print, comparisons, lists,
  records, calls — are hidden from the palette for this target and reported by Problems if they are
  already on the canvas. If one is generated anyway, it is written as a CSS comment, so the output is
  still a valid stylesheet rather than a parse error.
- There is no `Run`: the browser applies the sheet. Paste it into DevTools or link it from a page.

## Lua

| | |
|---|---|
| File | `main.lua` |
| Run | `lua main.lua` (Lua 5.3 or newer) |
| Values | numbers, strings, booleans, `nil`, tables |
| Objects | tables with string keys: `{["noun"] = "dog"}` |
| Lists | tables with integer keys; `#items` is the length |
| Errors | `error()` raised, `pcall` caught |

Notes:

- **Tables count from 1, the canvas counts from 0.** List access adds one (`items[i + 1]`) and
  `list.indexOf` takes one off its answer, so the numbers a program sees are Python's.
- **Division by zero is an error, as it is in Python.** Lua's own `1 / 0` is `inf`, so a Divide node
  goes through `dc_div`, which raises; the Try/`pcall` handler then catches it like the source did.
- **There is no `continue`.** A Continue node writes `goto continue`, and a graph containing one has
  its loop bodies wrapped in `do … end` so the label after the body sits outside the scope of any
  local the body declared — the rule Lua enforces for `goto`.
- **There is no `finally`.** A Try with a Finally pin emits its cleanup after the try and reports
  that it did; `pcall` has no block that runs on both paths.
- The try body runs inside a `pcall` function, so a `break` inside it is reported rather than emitted
  into code Lua would reject. A `return` inside it is captured and returned by the code after the try.
- A counted For Each header (`i in range(10)`) becomes Lua's numeric `for i = 0, 10 - 1 do`;
  a plain For Each walks a table with `ipairs`.
- An Import node written as Python (`import math`) becomes `local math = require("math")`.
  A line that is already Lua `require` text is copied as written.
- Lua has no `round()`; the Round node writes `math.floor(x + 0.5)`, which rounds halves up rather
  than Python's halves-to-even.
- Lua 5.3+ is required: floor division (`//`), bitwise operators and integer subtypes all arrive
  there. The generated programs are tested with Lua 5.4.

## Perl

| | |
|---|---|
| File | `main.pl` |
| Run | `perl main.pl` (any Perl 5) |
| Values | scalars (`$`) for numbers and text, arrays (`@`) for lists, hashrefs for objects |
| Objects | `{ "noun" => "dog" }` |
| Lists | arrays; `scalar(@a)` is the length, `@a[0 .. 2]` a slice |
| Errors | `die` raised, `eval { … }` caught with `$@` |

Notes:

- **The sigil follows the type the graph knows.** A list is `my @nums = (3, 1, 2);` and reads as
  `@nums`; everything else is a scalar. A list result is copied, so `sort` and `reverse` leave the
  source list unchanged, as Python's do.
- **Text compares with `eq`, numbers with `==`.** The generator passes the operands' static types to
  the comparison, so `words == words` becomes `eq` rather than two strings compared as zeroes.
- **`print` always takes one parenthesised argument list.** `print (a), "\n"` is Perl's list-operator
  trap — only `(a)` would reach print — so the Print node writes `print(a, "\n");`.
- **There is no `finally`.** A Try with a Finally pin emits its cleanup after the try and says so.
- An Import node written as Python cannot be translated: Perl loads a module with `use Module;`, so
  the statement is commented out with a warning unless it is already Perl text.
- Booleans are `1` and `0`; there is no boolean type to print as `True`/`False`.
- `floor`, `ceil` and floor division use `POSIX`, which ships with core Perl, so the file starts with
  `use strict; use warnings;` and a `use POSIX;` line when it needs one.

## SQL (PostgreSQL, PL/pgSQL)

| | |
|---|---|
| File | `main.sql` |
| Run | `psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f main.sql` |
| Values | `bigint` for numbers, `text` for strings, `boolean`, `bigint[]` for lists, `jsonb` for records |
| Errors | `BEGIN … EXCEPTION WHEN OTHERS THEN …` inside the `DO` block |
| Output | `RAISE NOTICE` — printed values appear as NOTICE lines |

- Every variable is collected into the `DO` block's `DECLARE` section because PL/pgSQL requires it.
- Equality is `=`, inequality `<>`, booleans are `AND`/`OR`.
- Text helpers map to built-ins: `upper`, `lower`, `btrim`, `replace`, `position`, `substr`, …
  Zero-based string indices in the studio are shifted for SQL.
- `finally` cleanup is emitted as statements after the block (PL/pgSQL has no `FINALLY` keyword).
- **For Each emits `FOREACH item IN ARRAY items LOOP`.** A `range(…)` header becomes PL/pgSQL's
  integer `FOR i IN a..b LOOP`, so a counted loop keeps its count.
- **Set Item writes arrays, one-based.** The canvas index is shifted, so `items[0] = 7` becomes
  `items[(0) + 1] = 7`. A jsonb record has no writable element, so Set Item on one warns instead.
- **Set Property updates a jsonb variable** with
  `obj := jsonb_set(obj, '{field}', to_jsonb(value))`. A computed object cannot be updated in place,
  so that form warns rather than writing an invalid statement.
- **SQL can be imported.** A `DO` block, its control flow and `CREATE FUNCTION` definitions rebuild a
  graph; declarations keep their SQL types, and plain `SELECT`/DDL statements are kept as source and
  written before the block.

---

## Assembly (x86-64, Linux, GAS)

| | |
|---|---|
| File | `main.s` |
| Run | `gcc -nostdlib main.s -o main` on Linux (or WSL) |
| Values | integers in registers and `.bss` slots |
| Output | `__write` / `__print_int` helpers using `write(2)` |
| Limits | no strings, lists, objects, exceptions or function parameters; integer programs only |

The assembly backend deliberately stays integer-only: it emits no allocator, no libc and no
floating-point path. Nodes that need any of those are hidden from the palette for this target and
reported if present. This is a documented design decision, not a bug.
