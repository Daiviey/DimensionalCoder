# Target languages

The same graph is emitted for every target. What differs is the runtime model, the helpers the file
carries, and the handful of constructs a target genuinely cannot express. That information is here;
the node-by-node API names are in [nodes.md](nodes.md).

Common ideas in every generator:

- The **Start** node's statements become the entry point (`main`, `Main`, `fn main`, the Python module
  body, the PL/pgSQL `DO` body).
- **Declare/Assign** write the variable; **Get Variable** reads it.
- **If/While/For Each** become the language's own control flow; a loop body links back to its header.
- **Function** nodes become top-level functions, and **Call Function** invokes them by name.
- **Import** nodes are collected into the file header.
- A construct with no emitter produces a warning naming the node — never a guessed value.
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
| Lua | string, table, math, io, os, coroutine (`string.pack` for binary data) | LuaSocket, LÖVE, LPeg, lua-cjson, Penlight, busted, LuaFileSystem, dkjson, lyaml, redis-lua, luasdl2, rs232, linenoise |
| Perl | strict, warnings, List::Util, File::Spec, JSON::PP, Digest::SHA, Getopt::Long, POSIX | DBI, LWP::UserAgent, Moose, YAML::XS, Text::CSV, Try::Tiny, Imager, Mojolicious, Log::Log4perl, Audio::Wav, Device::SerialPort, MIDI::Simple, Term::ReadKey, Statistics::Descriptive, Math::Symbolic, Bit::Vector, Sys::Syscall |
| PostgreSQL | built-in text, array, numeric and jsonb functions | PostGIS, pgcrypto, pg_trgm, pgvector (through CREATE EXTENSION) |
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
| Lua | `luac -p` (or `lua` with `loadfile`) |
| Perl | `perl -c` |
| SQL | Requires a live PostgreSQL server; use **Run** or `psql -f main.sql` |
| Assembly | Requires Linux; assemble the `.s` file there or in WSL |

The button reports missing toolchains and SQL/assembly limits as notes rather than calling the code
checked. A compiler error becomes an error row and its full output stays in the panel.

A library import only brings the package into the file. Its functions are called from **Call Function**
with a qualified name such as `numpy.mean`, `fmt::format`, `JsonConvert.SerializeObject` or
`List::Util::sum`, from **Method Call** for an object method, or from **Raw Code** when the API needs
syntax the canvas has no node for.

## Matching output across targets

Python is the reference: its `print` decides what the text should look like, and the other nine
targets are made to agree with it. Two rules and one exception:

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
  misreport the value's type. It is the only stdout difference left among the ten fixtures this
  repository runs (`scripts/codegen-test.ts`), and only when a program prints a boolean at all.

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

C++ is compiled with `g++ -std=c++17` and run beside Python: all 22 sample graphs produce the same
stdout in both, including the list and text prints above.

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

Token identity after importing each target's own generated program and writing it again (seven
fixtures, C# 100%, Java 100%, Go 100% (97–100% on hand-written code), C++ 99.3–100%, Rust
98.7–100%). Lua and Perl are generation targets only: they have no importer. Python, measured on six
hand-written app scripts by comparing `tokenize` streams with `difflib`, keeps 96–100%; the smallest
of them comes back byte for byte. Java, C# and Go reproduce a hand-written inventory program token for
token; C++ and Go keep 86–95% of one, Rust about 60%.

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
