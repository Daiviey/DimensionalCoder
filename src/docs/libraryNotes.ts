/**
 * Teaching notes for the Import-node library catalog.
 *
 * `libraries.ts` says *what line to write*. This file says *what the package
 * is for, how people use it, and where it bites*. Every language's reference
 * shows the same catalog, so these notes are written to be read on any target
 * while the examples stay target-specific.
 */
export interface LibraryTeaching {
  /** Extra bullets merged into the library's DocEntry. */
  notes: string[];
}

const GROUP_NOTES: Record<string, string> = {
  "Standard library":
    "Ships with the language, so there is nothing to install and no version pin to manage.",
  Collections:
    "A library for containers and algorithms. Reach for it when the built-in list/map is missing a shape (queue, set, multimap) or an efficient bulk operation.",
  "Data & science":
    "Numerical and scientific tooling. Expect array-shaped data, vectorised operations and a learning curve around broadcasting and dtypes.",
  "Files & OS":
    "Talks to the operating system: paths, directories, permissions, compression and processes. Prefer the library's path helpers over string concatenation so Windows and Unix both work.",
  "Web & network":
    "Network code fails in ways local code does not: DNS errors, TLS handshakes, timeouts, redirects, partial reads and rate limits. Always set a timeout and decide what to retry.",
  Serialization:
    "Turns in-memory values into text or bytes and back. The schema is the contract; never deserialize untrusted input into a richer type than you need.",
  Testing:
    "Test frameworks give you discovery, assertions, fixtures and mocks. Keep tests deterministic: no real clock, network or shared database unless the test is explicitly an integration test.",
  CLI:
    "Command-line parsing turns argv into typed options, help text and validation. It is the outer contract of a tool, so treat flags as a public API.",
  Database:
    "Database clients and ORMs. Learn the difference between a connection, a connection pool and a transaction; almost every production incident here is one of those three.",
  Runtime:
    "Runtime support code: logging, errors, validation, crypto, UUIDs, configuration. These are cross-cutting concerns, so decide policy once rather than per call site.",
  Audio:
    "Audio work is real-time by nature: keep buffer sizes small, never allocate inside the callback, and expect device sample rates that differ from the file's.",
  "Input & MIDI":
    "Input devices are event streams. Read events on one thread, keep the handler short, and debounce keys and note-on/note-off pairs so a held key or pedal cannot flood the queue.",
  Wireless:
    "Radio links drop. Assume every connection can fail mid-transfer, reconnect with backoff, and treat the negotiated MTU and characteristic sizes as hard limits.",
  Hardware:
    "Hardware code runs where it can hang or damage things: close ports and release pins in a finally-style block, set timeouts on every read, and keep the baud rate or bus speed in one named constant.",
  Systems:
    "This layer sits below the language's safety net. Check every return code, keep buffers and bit widths explicit, and remember that a mistake here can corrupt memory or a running system.",
  Mathematics:
    "Numerical code has accuracy limits: floating point is not exact, many routines expect sorted or normalised input, and results near zero can lose precision. State the tolerance your code accepts.",
  Physics:
    "Simulations advance in fixed time steps. Keep the step small and constant, use the library's units and vectors instead of tuples, and expect tunnelling when bodies move faster than one step of their size.",
};

const SPECIFIC_NOTES: Record<string, string[]> = {
  math: [
    "Floating-point functions are approximate. Compare results with a tolerance, not with `==`.",
    "Domain errors differ: some languages return NaN, others raise. Validate inputs at the boundary.",
    "For money use integers (cents) or a decimal type, never binary floats.",
  ],
  random: [
    "A PRNG is not cryptography. Use the crypto library for tokens, passwords and keys.",
    "Seed only for reproducible tests or simulations. Seeding in production makes every run identical.",
    "Pick the right range convention: many APIs are half-open `[0, n)`, so `randInt(1, 6)` means 1..6 but `randInt(0, 6)` often means 0..5.",
  ],
  time: [
    "Separate three ideas: an instant (UTC timestamp), a local date-time, and a duration.",
    "Store instants in UTC and convert at the edges. Store the IANA zone name (`Europe/Paris`), not a fixed offset.",
    "Wall clocks can jump backwards; monotonic clocks cannot. Use a monotonic clock for measuring elapsed time.",
    "Add a leap-second and daylight-saving test for anything that schedules future events.",
  ],
  filesystem: [
    "Work in paths, not strings. Join with the library so separators and drive letters are correct.",
    "Always close files, preferably with a scoped construct that closes on error too.",
    "Text encodings are explicit: pass UTF-8 rather than relying on the platform default.",
    "Check existence and permissions, but expect the race between check and use; handle the error as well.",
  ],
  json: [
    "JSON has no integer/float distinction, no date type and no comments. Validate and convert after parsing.",
    "Deserialize into a narrow schema, not a generic map, at trust boundaries.",
    "Beware duplicate keys: most parsers silently keep the last one.",
    "Prefer streaming for large documents; loading a huge array into memory is a common outage.",
  ],
  regex: [
    "Regex is for regular shapes, not for parsing nested structures (HTML, JSON, source code).",
    "Greedy `.*` is the usual bug; prefer explicit character classes and anchors.",
    "Compile once and reuse when the same pattern runs in a loop.",
    "Test against a deliberately malicious input; catastrophic backtracking can hang a process.",
  ],
  http: [
    "Every request needs a timeout. A missing timeout is an outage waiting for a slow server.",
    "Check the status code before reading the body; a 500 with HTML is still a failure.",
    "Retry only idempotent requests, with exponential backoff and jitter, and cap the attempts.",
    "Follow redirects deliberately; an open redirect can leak credentials.",
  ],
  cli: [
    "Print usage and exit non-zero on bad input; scripts depend on exit codes.",
    "Keep stdout for data and stderr for diagnostics so pipes stay clean.",
    "Treat flags as a versioned public interface; deprecate rather than silently rename.",
  ],
  collections: [
    "Know the complexity: list append and map lookup are usually O(1), list search is O(n), tree operations are O(log n).",
    "Beware iteration order guarantees; do not rely on hash-map order across runs or versions.",
    "Prefer immutable containers when sharing across threads.",
  ],
  crypto: [
    "Never invent your own cipher or hash construction. Use the library's high-level API.",
    "Hashing is not encryption; passwords need a slow, salted KDF (bcrypt, scrypt, Argon2).",
    "Compare secrets in constant time, and generate keys from a cryptographic RNG.",
    "Verify signatures and certificates; do not merely decode them.",
  ],
  database: [
    "Use parameterized queries for every value. String-built SQL is how injection happens.",
    "A transaction groups statements so they commit or roll back together; keep it short and retry deadlocks.",
    "A connection pool reuses connections; size it to the database's limits, not to the request count.",
    "Separate schema migrations from application startup; make them ordered and repeatable.",
    "Learn EXPLAIN and indexes before optimizing: most slow queries are missing an index or scanning too much.",
  ],
  orm: [
    "An ORM maps rows to objects, but it does not remove SQL. Know what query it generates.",
    "Watch for N+1 queries: loading N parents and then each child is N+1 round trips.",
    "Use migrations for schema, and keep transactions around multi-step writes.",
    "Escape hatches matter; a query builder that cannot express a report is the wrong tool.",
  ],
  redis: [
    "Redis is an in-memory key/value store, not a general database. Persistence is configurable, not guaranteed.",
    "Use it for caches, counters, queues and short-lived sessions; set TTLs so memory cannot grow forever.",
    "Understand atomic commands and Lua scripts; a read-modify-write in client code races.",
    "Design for eviction and reconnection; a cache miss must be a normal path.",
  ],
  mongo: [
    "Documents are denormalized and schema-flexible; validation is still your job.",
    "Model around how you read. Embed data read together; reference data that changes independently.",
    "Indexes matter as much as in SQL; a collection scan is still a collection scan.",
    "Writes are not transactional across documents by default; use sessions for multi-document atomicity.",
  ],
  grpc: [
    "gRPC is typed RPC over HTTP/2: define messages and services in `.proto` files, then generate clients.",
    "Streaming (client, server, bidirectional) is the feature worth learning beyond request/response.",
    "Deadlines and cancellation are part of the contract; propagate them across calls.",
    "Status codes are richer than HTTP; map them deliberately in your handlers.",
  ],
  protobuf: [
    "Field numbers are the wire contract; never reuse or renumber one. Adding optional fields is safe.",
    "Binary protobuf is smaller and faster than JSON but not human-readable; keep schema versions under control.",
    "Unknown fields are preserved in most implementations, which helps rolling upgrades.",
  ],
  yaml: [
    "YAML is whitespace-sensitive and has surprising type coercions (`yes`, `on`, `1:20`).",
    "Prefer safe loaders; many loaders can construct arbitrary objects from untrusted text.",
    "Use YAML for configuration, not for large data interchange.",
  ],
  csv: [
    "CSV has no universal dialect: delimiters, quoting, encodings and line endings vary.",
    "Always quote fields that may contain the delimiter, quotes or newlines.",
    "Beware spreadsheet formula injection when exporting user data (`=`, `+`, `-`, `@` at field start).",
    "Stream row by row for large files instead of loading everything.",
  ],
  uuid: [
    "A UUID is an identifier, not a security token and not a sortable key.",
    "Prefer v4 (random) or v7 (time-ordered) depending on whether you need index locality.",
    "Store the canonical 16-byte form when possible; text is for display and interchange.",
  ],
  images: [
    "Images are big; decode lazily and downscale before storing thumbnails.",
    "Colour spaces and alpha channels matter. Convert to the format the consumer expects.",
    "Never trust image dimensions from untrusted files; validate them to avoid decompression bombs.",
  ],
  web: [
    "A web framework handles routing, request parsing, middleware and responses. Keep handlers thin.",
    "Validate and authenticate at the edge; never trust a header or query parameter.",
    "Use structured error responses and log with request IDs.",
    "Run behind a real server and terminate TLS there; the framework's dev server is not production.",
  ],
  validation: [
    "Validate at trust boundaries: HTTP input, files, queues and database rows written by others.",
    "Fail with field-level messages so clients can fix the input.",
    "Schema validation is not authorization; check who may perform the action separately.",
  ],
  logging: [
    "Logs are structured events. Include timestamp, level, logger, request/message id and key values.",
    "Never log secrets or full personal data; redact at the source.",
    "Levels are a contract: error means someone must act, warn means degraded, info means audit-worthy.",
    "Correlate logs across services with a trace or request id.",
  ],
  errors: [
    "Errors are values or exceptions depending on the language; either way, add context as they propagate.",
    "Distinguish expected failures (not found, invalid input) from bugs (null dereference, assertion).",
    "Never swallow an error silently; log it or return it with context.",
  ],
  compression: [
    "Compression trades CPU for size. Benchmark both directions before choosing a codec.",
    "Always validate decompressed size; a small archive can expand into a memory bomb.",
    "Formats like zip bundle files and metadata; gzip/zstd are single streams.",
  ],
  threading: [
    "Threads share memory, so shared mutable state needs locks or ownership rules.",
    "Prefer message passing or immutable data when possible; locks are easy to deadlock.",
    "Async is cooperative concurrency, not parallelism: never block the event loop.",
    "Cancellation and timeouts are part of every concurrency design.",
  ],
  testing: [
    "A unit test is fast, isolated and deterministic. Integration tests may use real services, but pin them.",
    "Test behaviour through public interfaces, not private implementation details.",
    "Use fixtures/factories for data and mocks only at slow or non-deterministic boundaries.",
    "One assertion theme per test makes failures readable.",
  ],
  numpy: [
    "An ndarray is a typed, fixed-shape block of memory plus strides; slicing usually returns a view, not a copy.",
    "Vectorised operations replace Python loops. Broadcasting aligns shapes by trailing dimensions.",
    "dtype matters: int64 overflow wraps, float32 loses precision, object arrays lose speed.",
    "Use `.copy()` when you need independence; accidental views are a classic bug.",
  ],
  pandas: [
    "A DataFrame is a labelled table built on NumPy arrays; each column has a dtype.",
    "Index alignment is a feature and a trap: operations align on labels, not positions.",
    "Use vectorised column operations instead of `iterrows` for anything large.",
    "Chained indexing (`df[a][b] = x`) may write to a copy; use `.loc` for assignment.",
  ],
  scipy: [
    "SciPy builds numerical algorithms on NumPy arrays: optimisation, interpolation, signal processing, statistics.",
    "Read the function's assumptions (smoothness, bounds, distribution) before trusting a result.",
    "Numerical routines return status/iterations; check them instead of assuming convergence.",
  ],
  matplotlib: [
    "Separate the figure, axes and artist layers; `fig, ax = plt.subplots()` is the modern API.",
    "Close figures in long-running programs or memory grows.",
    "Use the non-interactive backend (`Agg`) on servers and save to a file.",
  ],
  fmt: [
    "Modern C++ formatting with `{}` placeholders; a type-safe alternative to printf and iostreams.",
    "Format strings are checked at compile time where possible.",
  ],
  eigen: [
    "Header-only linear algebra: fixed and dynamic matrices, decompositions, sparse solvers.",
    "Expression templates fuse operations; avoid `auto` for a product that references temporaries.",
  ],
  boost: [
    "A large peer-reviewed C++ library set: smart pointers, filesystem, asio, graph, multiprecision and more.",
    "Prefer the standard library where it now covers the same ground; Boost fills the gaps.",
  ],
  spdlog: [
    "Fast structured logging for C++ with sinks, levels and formatting.",
    "Choose synchronous logging for simplicity; asynchronous logging for throughput.",
  ],
  newtonsoft: [
    "The long-standing .NET JSON library with flexible serialization settings.",
    "Prefer `System.Text.Json` for new code unless you need Newtonsoft-specific features.",
  ],
  dapper: [
    "A micro-ORM for .NET: write SQL, map rows to objects, keep control of the query.",
    "Parameterize everything and keep the connection lifetime explicit.",
  ],
  serilog: [
    "Structured logging for .NET with sinks and message templates.",
    "Log objects with named properties (`{OrderId}`), not interpolated strings, so logs stay queryable.",
  ],
  entityframework: [
    "A full ORM: LINQ queries, change tracking, migrations and relationships.",
    "Use `AsNoTracking()` for read-only queries, and inspect generated SQL for hot paths.",
    "Migrations are code; review them before they touch production.",
  ],
  gin: [
    "A fast Go HTTP framework with routing, middleware and JSON binding.",
    "Bind and validate request bodies explicitly; return consistent error envelopes.",
  ],
  gorm: [
    "A Go ORM with associations, hooks, migrations and transactions.",
    "Use `Preload`/`Joins` deliberately to avoid N+1 queries; check the SQL it emits.",
  ],
  zap: [
    "A high-performance structured logger for Go with typed fields.",
    "Create one logger and pass it down; avoid global loggers in libraries.",
  ],
  testify: [
    "Assertions, suites and mocks for Go tests.",
    "Prefer table-driven tests; testify's `require` stops the test on failure, `assert` continues.",
  ],
  serde: [
    "Rust's serialization framework: derive `Serialize`/`Deserialize` for your types.",
    "Use `#[serde(rename_all = \"camelCase\")]` to match external schemas, and deny unknown fields when strict.",
  ],
  tokio: [
    "Rust's async runtime: tasks, timers, I/O and channels.",
    "Never block inside an async task; use `spawn_blocking` for CPU or blocking I/O.",
    "Cancellation is dropping the future; design cleanup around that.",
  ],
  reqwest: [
    "An async HTTP client for Rust with TLS, JSON helpers and pooling.",
    "Reuse one `Client`; building a client per request loses connection pooling.",
    "Set timeouts and handle non-success statuses explicitly.",
  ],
  clap: [
    "Rust command-line parsing with derive macros, help text and validation.",
    "Model options as a struct and let the derive generate parsing.",
  ],
  jackson: [
    "Java's most common JSON library: databind, annotations and streaming.",
    "Configure `FAIL_ON_UNKNOWN_PROPERTIES` deliberately for forward compatibility.",
  ],
  junit: [
    "The standard Java test framework: annotations, assertions, parameterized tests.",
    "Use `@BeforeEach` for fresh fixtures and `assertThrows` for error paths.",
  ],
  slf4j: [
    "A logging facade; pick a backend (Logback, Log4j2) at runtime.",
    "Use parameterized messages (`log.info(\"id={}\", id)`) to avoid building strings when disabled.",
  ],
  guava: [
    "Google's core Java utilities: immutable collections, caching, hashing, primitives.",
    "Prefer JDK collections now that they cover more; Guava still shines for caches and immutable builders.",
  ],
  luasocket: [
    "TCP/UDP sockets, HTTP and SMTP for Lua.",
    "LuaSocket is blocking; in a game or server you must integrate with its event loop carefully.",
  ],
  love: [
    "The LÖVE framework for 2D games: graphics, audio, input, physics.",
    "It owns the main loop; structure code around `love.load`, `love.update` and `love.draw`.",
  ],
  lpeg: [
    "Parsing Expression Grammars for Lua: composable patterns with captures.",
    "Great for real grammars; learn ordered choice, since PEG alternatives do not backtrack like regex.",
  ],
  cjson: [
    "Fast JSON encode/decode for Lua with a C implementation.",
    "Decoding untrusted input can produce deeply nested tables; bound the input size.",
  ],
  penlight: [
    "A general-purpose Lua utility library: paths, classes, string/list helpers, testing.",
    "Useful glue for scripts; do not pull it into a size-constrained game runtime.",
  ],
  dbi: [
    "Perl's database interface: connect through a DBD driver and run parameterized SQL.",
    "Always use placeholders (`?`); `RaiseError` and `PrintError` should be explicit.",
    "Transactions are `begin_work`/`commit`/`rollback`, not autocommit per statement.",
  ],
  lwp: [
    "Perl's classic HTTP user agent with cookies, redirects and proxies.",
    "Set a timeout and inspect the response object; a 500 is not a successful fetch.",
  ],
  moose: [
    "A full object system for Perl: attributes, roles, type constraints and method modifiers.",
    "Powerful but heavy; Moo is the lighter alternative for small classes.",
  ],
  "json-pp": [
    "Pure-Perl JSON with a stable core-only implementation.",
    "It is slower than JSON::XS but needs no compiler; use `JSON::PP->new->utf8` for bytes.",
  ],
  postgis: [
    "Spatial types and functions for PostgreSQL: geometry, geography, indexes and distance queries.",
    "Use a GiST index and `ST_DWithin` for radius searches instead of computing distances on every row.",
  ],
  pgcrypto: [
    "Hashing, HMAC, encryption and random bytes inside PostgreSQL.",
    "Database-side crypto can leak secrets into logs and backups; prefer application-side keys where possible.",
  ],
  "pg-trgm": [
    "Trigram indexes for fuzzy text matching and `ILIKE '%term%'` acceleration.",
    "Set `pg_trgm.similarity_threshold` deliberately; the default is not tuned for your data.",
  ],
  pgvector: [
    "Vector columns and approximate nearest-neighbour indexes for embeddings in PostgreSQL.",
    "Choose the distance operator (`<->` L2, `<=>` cosine, `<#>` inner product) to match how the model was trained.",
    "ANN indexes trade recall for speed; measure both before shipping.",
  ],
  gtest: [
    "GoogleTest discovers TEST/TEST_F cases and provides EXPECT_* (continue) and ASSERT_* (stop) assertions.",
    "Use fixtures (TEST_F) for shared setup and `--gtest_filter` to run a subset.",
    "Link gtest_main for a ready-made main, or write one that calls InitGoogleTest and RUN_ALL_TESTS.",
  ],
  catch2: [
    "Catch2 uses TEST_CASE and REQUIRE; a failing REQUIRE aborts that case while CHECK continues.",
    "Sections provide nested setup without fixtures, and generators run a case over many inputs.",
    "Catch2 v3 needs a compiled library; v2 was header-only. Check which one your package manager installs.",
  ],
  moq: [
    "Moq creates test doubles for interfaces and virtual members; `Setup` defines behaviour and `Verify` checks calls.",
    "Mock only slow or non-deterministic boundaries; mocking your own classes couples tests to implementation.",
    "Use `It.IsAny<T>()` for match-any arguments and `Times.Once()` for exact call counts.",
  ],
  cobra: [
    "Cobra builds commands, subcommands, flags and help for Go CLIs; Viper often supplies configuration.",
    "Each command has a RunE returning an error so failures propagate with a non-zero exit code.",
    "Persistent flags are inherited by subcommands; local flags belong to one command.",
  ],
  chi: [
    "Chi is a lightweight router built on net/http, so handlers remain standard http.HandlerFunc values.",
    "Middleware composes per route group; use it for auth, request IDs, logging and recovery.",
    "Chi does not include a server; pair it with http.Server and graceful shutdown.",
  ],
  thiserror: [
    "thiserror derives Display, Error and From for your error enum, reducing boilerplate in libraries.",
    "Add `#[from]` on a variant to get automatic conversion with `?`, and `#[source]` for the cause chain.",
    "Keep application-level context in anyhow and precise error types in library APIs.",
  ],
  chrono: [
    "Chrono provides DateTime, NaiveDateTime, Duration and time-zone handling for Rust.",
    "Use Utc for stored instants and convert to a local zone only for display.",
    "Formatting uses strftime-like specifiers; parsing should include an explicit format and error handling.",
  ],
  gson: [
    "Gson serializes Java objects to JSON and back using reflection and optional type adapters.",
    "Register custom adapters for dates, enums or domain types whose wire form differs from the default.",
    "Gson tolerates unknown fields by default; validate required fields after deserialization.",
  ],
  lfs: [
    "LuaFileSystem adds directory iteration, attributes, symlinks and current-directory control.",
    "`lfs.attributes` returns nil plus an error message when a path is missing.",
    "lfs is about metadata and paths; use io.open for file contents.",
  ],
  dkjson: [
    "dkjson is a pure-Lua JSON encoder/decoder with no C dependency, which makes it easy to ship.",
    "`dkjson.decode` returns the value plus a position and an error; check all three for strict parsing.",
    "It is slower than lua-cjson; choose dkjson for portability and cjson for throughput.",
  ],
  serial: [
    "Open the port with an explicit baud rate, data bits, parity and stop bits; the device's datasheet is the contract.",
    "Reads return what has arrived so far, not a whole message. Frame your own messages (a length prefix or a terminator) and buffer until one is complete.",
    "Always set a read timeout, or a disconnected device will block the program forever.",
  ],
  "keyboard-input": [
    "Terminal input is line-buffered until you switch the terminal to raw or cbreak mode, which you must restore on exit.",
    "A key press is an event, not a character: arrows, function keys and modifiers arrive as escape sequences or key codes.",
    "Global hotkeys need an OS-level hook or accessibility permission; a normal process only sees keys its own window holds.",
  ],
  midi: [
    "MIDI carries notes, controllers and clock in 7-bit values from 0 to 127.",
    "Every note_on needs a matching note_off; a missed note-off leaves a stuck note sounding.",
    "Open ports by name rather than index, because indexes change when devices are plugged in.",
  ],
  ble: [
    "Scanning and connecting are asynchronous and can take seconds; expose progress instead of blocking the UI.",
    "GATT characteristics have a maximum payload (often 20 bytes without negotiation), so chunk larger writes.",
    "Pairing state lives in the OS, not your program; handle the case where the device is already connected elsewhere.",
  ],
  gpio: [
    "Pin numbers are ambiguous: physical header position, BCM number and wiringPi number all differ. Pick one scheme and name it.",
    "Set the pin direction and initial level before using it, especially for outputs that drive a relay or transistor.",
    "Never drive a pin beyond its logic voltage, and use the library's cleanup on exit so pins do not stay energised.",
  ],
  "i2c-spi": [
    "I2C addresses are 7-bit on the wire but often written shifted; check the datasheet before you send.",
    "Every sensor has a register map: write the register, then read the bytes, and respect any conversion delay.",
    "SPI mode (clock polarity and phase), bit order and chip-select are per-device settings; getting them wrong returns plausible garbage.",
  ],
  binary: [
    "Byte order and width are part of the format: write them down next to the struct definition.",
    "Prefer fixed-width integers (`uint32`) over native `int` when a file or packet is involved.",
    "Validate lengths before unpacking, or a truncated buffer becomes a crash or a silently wrong value.",
  ],
  bitflags: [
    "Name every bit and combine masks with OR; magic numbers in a shift are unreadable a week later.",
    "Test a bit with AND against its mask, clear it with AND NOT, and remember that sign bits make signed shifts implementation-defined.",
  ],
  syscalls: [
    "A system call returns -1 and sets errno on failure; check it every time.",
    "Buffers you hand to the kernel must stay alive and correctly sized for the duration of the call.",
    "Use the platform's headers and constants rather than hard-coded numbers, which differ between architectures.",
  ],
  statistics: [
    "Mean alone hides shape: report a spread (standard deviation, IQR) with it.",
    "A sample's variance uses n-1; population variance uses n. Mixing them silently biases small samples.",
    "Percentiles are interpolated differently across libraries, so compare like with like.",
  ],
  "symbolic-math": [
    "Symbolic results are exact expressions, not numbers; evaluate them numerically only when needed.",
    "Simplification is heuristic: two equivalent expressions may print differently.",
    "Derivatives and integrals are returned unevaluated when the library has no closed form for them.",
  ],
  calculus: [
    "Numerical integration error shrinks with step size and with the method's order; compare two step sizes to estimate it.",
    "Quadrature needs a smooth, finite integrand. Split the range at discontinuities and handle singularities explicitly.",
    "Root finders need a bracket or a good starting point, and can converge to the wrong root.",
  ],
  signals: [
    "An FFT assumes a windowed, evenly sampled signal; leakage and aliasing come from ignoring that.",
    "Check the Nyquist limit before trusting a frequency: sample at more than twice the highest frequency you expect.",
    "Filter coefficients are tied to the sample rate, so recompute them after any resampling.",
  ],
  units: [
    "Keep values in SI inside the program and convert only at input and output.",
    "Unit libraries slow arithmetic down; use them at boundaries and plain numbers in tight loops.",
    "Temperature is the classic trap: conversion factors are affine (offset plus scale), not pure ratios.",
  ],
  "physics-2d": [
    "Bodies need a shape, a mass and a material; without them collisions either never happen or happen violently.",
    "Apply impulses for jumps and hits and forces for thrust and gravity, rather than setting positions directly.",
    "Fast, small objects tunnel through thin walls; enable continuous collision detection or thicken the walls.",
  ],
  "physics-3d": [
    "3D solvers want a fixed timestep; stepping with the frame time makes behaviour depend on frame rate.",
    "Contacts and constraints are solved iteratively: more iterations mean steadier stacks and a higher CPU cost.",
    "Keep the collision margin small but non-zero, or resting bodies jitter.",
  ],
  "kernel-module": [
    "A kernel module runs with no safety net: no bounds checks, no floating point, a small stack and no libc.",
    "Every acquisition in init needs the mirror image in exit, or unloading leaks the resource.",
    "Build against the exact running kernel's headers and expect to rebuild after every kernel upgrade.",
  ],
};

export function libraryTeachingNotes(id: string, group: string): string[] {
  const specific = SPECIFIC_NOTES[id] ?? [];
  const groupNote = GROUP_NOTES[group];
  return [...(groupNote ? [groupNote] : []), ...specific];
}
