import type { DocEntry } from "../types";

/**
 * Go teaching entries: zero values, slices, errors as values, goroutines,
 * channels, context, database/sql and net/http.
 */
export const GO_DOCS: DocEntry[] = [
  {
    category: "Tooling",
    name: "Modules, build and test",
    signature: "go mod init · go run · go build · go test",
    summary:
      "A Go module is a directory with a go.mod file that pins dependencies. `go run` compiles and runs, `go build` produces a binary, and `go test` runs tests. `go mod tidy` adds missing and removes unused dependencies.",
    example:
      "go mod init example.com/app\ngo get github.com/lib/pq\ngo mod tidy\ngo run .\ngo test ./...\ngo build -o app.exe .",
    notes: [
      "Go compiles to a single static binary with no runtime to install.",
      "`go test ./...` covers every package below the current directory.",
      "The race detector is opt-in: `go test -race ./...` and `go run -race`.",
      "Modules replace GOPATH; never copy dependencies into your source tree.",
      "Cross-compile with GOOS and GOARCH, for example GOOS=linux GOARCH=amd64 go build.",
    ],
  },
  {
    category: "Language",
    name: "Declarations and zero values",
    signature: "var x T · x := value · const",
    summary:
      "`var` declares with an explicit type and gives the zero value: 0, false, empty string, nil for slices, maps, pointers and interfaces. `:=` declares and infers inside a function. There are no uninitialised variables.",
    example:
      "var count int        // 0\nvar name string      // \"\"\nvar ready bool       // false\nvar items []int      // nil slice\n\ncount := 1\nname, age := \"Ada\", 36\nconst limit = 10",
    notes: [
      "A nil slice is usable with append and len, but a nil map is not writable until make().",
      "`:=` must introduce at least one new variable on the left.",
      "Package-level declarations cannot use `:=`.",
      "Iota generates enum-like constants inside a const block.",
      "Shadowing with `:=` inside an if block is a common source of bugs.",
    ],
  },
  {
    category: "Edge cases",
    name: "Unused variables and imports are errors",
    signature: "declared and not used · imported and not used",
    summary:
      "Go refuses to compile when a local variable or import is unused. This keeps code clean but means temporary debugging variables must be removed or blanked. The blank identifier `_` discards a value intentionally.",
    example:
      "import (\n    \"fmt\"\n    \"strings\"\n)\n\nfunc main() {\n    _ = strings.ToUpper(\"x\") // explicitly discard\n    value, _ := fmt.Println(\"ok\")\n    _ = value\n    // fmt.Println(\"debug\") // would be fine, fmt is used above\n}",
    notes: [
      "Only local variables trigger the rule; package-level declarations may be unused.",
      "`_ = x` is the idiomatic way to keep a value the compiler would reject.",
      "Unused imports force you to remove the dependency rather than accumulate dead code.",
      "Blank imports (`_ \"driver\"`) run a package's init function for side effects, such as a database driver.",
    ],
  },
  {
    category: "Edge cases",
    name: "Arrays, slices and append aliasing",
    signature: "[]T · make · append · copy",
    summary:
      "An array has a fixed length and is copied by value. A slice is a view with a pointer, length and capacity. append may reuse the backing array or allocate a new one, so two slices can share memory in surprising ways.",
    example:
      "base := []int{1, 2, 3}\nview := base[0:2]      // shares storage\nview[0] = 99           // base[0] is now 99\n\nmore := append(base, 4) // may or may not share\nindependent := append([]int(nil), base...)\ncopy(independent, base)",
    notes: [
      "Slicing does not copy; use append([]T(nil), src...) or copy for independence.",
      "len is the number of elements, cap is the room before append reallocates.",
      "Appending to a slice with spare capacity can overwrite a sibling slice's elements.",
      "make([]T, 0, n) preallocates capacity and avoids repeated growth.",
      "A nil slice is a valid empty slice; a nil map must be made before writing.",
    ],
  },
  {
    category: "Edge cases",
    name: "Errors are values",
    signature: "error · errors.New · fmt.Errorf(\"%w\") · errors.Is",
    summary:
      "Go has no exceptions. A function returns an error as its last value, and the caller checks it. Wrap errors with %w to preserve the chain, then test with errors.Is or errors.As. Panic is reserved for unrecoverable bugs.",
    example:
      "import (\n    \"errors\"\n    \"fmt\"\n)\n\nvar ErrNotFound = errors.New(\"not found\")\n\nfunc load(id int) (string, error) {\n    if id <= 0 {\n        return \"\", fmt.Errorf(\"load %d: %w\", id, ErrNotFound)\n    }\n    return \"ok\", nil\n}\n\nif _, err := load(0); errors.Is(err, ErrNotFound) {\n    fmt.Println(\"missing\")\n}",
    notes: [
      "Check errors immediately; ignoring one with `_` is a decision, not a default.",
      "`%v` loses the chain; `%w` wraps it so errors.Is can find the original.",
      "errors.As extracts a concrete error type from the chain.",
      "panic/recover exists but is not a substitute for returned errors.",
      "Sentinel errors are comparable with errors.Is; custom types with errors.As.",
    ],
  },
  {
    category: "Edge cases",
    name: "Integer division, overflow and floating point",
    signature: "a / b · math.MaxInt64 · math.IsNaN",
    summary:
      "Integer division truncates toward zero, and Go silently wraps on overflow. Division by zero at runtime panics. Floats follow IEEE-754, including NaN and infinities.",
    example:
      "q := 7 / 2       // 3\nr := 7 % 2       // 1\nneg := -7 / 2    // -3 (truncates toward zero)\n\nif divisor == 0 {\n    return 0, errors.New(\"division by zero\")\n}\n\nf := 1.0 / 0.0   // +Inf\nnan := math.NaN()",
    notes: [
      "Use math/big for arbitrary precision integers or rationals.",
      "Overflow is silent; check bounds before adding or multiplying.",
      "`int` is 64-bit on most platforms but 32-bit on some; use int64 for wire formats.",
      "Comparing NaN to anything is false; use math.IsNaN.",
      "The studio emits studioToInt and friends so generated code stays explicit about conversions.",
    ],
  },
  {
    category: "Strings",
    name: "Strings, runes and bytes",
    signature: "len(s) · []rune(s) · strings.Split · utf8",
    summary:
      "A Go string is an immutable byte sequence, usually UTF-8. len counts bytes, not characters. Convert to []rune to iterate code points. The strings package has the common transforms; use a Builder for concatenation in loops.",
    example:
      "s := \"héllo\"\nfmt.Println(len(s))          // 6 bytes\nfmt.Println(len([]rune(s)))  // 5 runes\n\nfor index, r := range s {\n    fmt.Println(index, string(r))\n}\n\nparts := strings.Split(\"a,b\", \",\")\njoined := strings.Join(parts, \"-\")\nfmt.Println(strings.ToUpper(strings.TrimSpace(\"  ok  \")))",
    notes: [
      "Indexing a string returns a byte, not a character.",
      "range over a string decodes UTF-8 and yields the byte index plus a rune.",
      "strings.Builder avoids O(n^2) concatenation in loops.",
      "strings.EqualFold compares case-insensitively for Unicode.",
      "Use bytes package for byte slices and strconv for number conversions.",
    ],
  },
  {
    category: "Data Structures",
    name: "Maps, structs and pointers",
    signature: "map[K]V · struct · &T · *T",
    summary:
      "Maps are reference types with O(1) average lookup; reading a missing key returns the value's zero value. Structs group fields and are copied by value. Use pointers when you need to mutate or avoid copying a large struct.",
    example:
      "type Note struct {\n    ID   int\n    Body string\n}\n\nnotes := map[int]Note{}\nnotes[1] = Note{ID: 1, Body: \"hi\"}\nif note, ok := notes[2]; !ok {\n    fmt.Println(\"missing\")\n}\n\nfunc rename(n *Note, body string) { n.Body = body }\nrename(&notes[1], \"updated\")",
    notes: [
      "The comma-ok form distinguishes a missing key from a zero value.",
      "delete(m, key) removes an entry; len(m) counts entries.",
      "Iteration order is deliberately randomised; sort keys if output must be stable.",
      "Never write to a nil map; initialise with make or a literal.",
      "A struct containing a sync.Mutex must not be copied.",
    ],
  },
  {
    category: "Language",
    name: "Interfaces and embedding",
    signature: "type I interface { M() } · embedding",
    summary:
      "An interface is a set of methods; any type with those methods satisfies it implicitly. Small interfaces such as io.Reader compose well. Embedding promotes fields and methods from another type, which is Go's form of composition.",
    example:
      "type Reader interface { Read([]byte) (int, error) }\n\ntype Logger struct { Prefix string }\nfunc (l Logger) Log(msg string) { fmt.Println(l.Prefix, msg) }\n\ntype Service struct {\n    Logger          // embedded: Service gains Log\n    Name string\n}\n\nvar _ Reader = (*bytes.Buffer)(nil) // compile-time check",
    notes: [
      "Interfaces are satisfied implicitly; there is no `implements` keyword.",
      "Accept interfaces, return concrete types is the usual API guideline.",
      "An interface value is nil only when both its type and value are nil; a typed nil inside an interface is not nil.",
      "Embedding is not inheritance; the outer type does not become the inner type.",
      "Keep interfaces small; one or two methods are easier to implement and mock.",
    ],
  },
  {
    category: "Concurrency",
    name: "Goroutines, channels and select",
    signature: "go f() · make(chan T) · <-ch · select",
    summary:
      "A goroutine is a lightweight thread scheduled by the Go runtime. Channels pass values between goroutines safely. `select` waits on several channel operations and is how timeouts and cancellation are composed.",
    example:
      "jobs := make(chan int)\nresults := make(chan int)\n\ngo func() {\n    for j := range jobs {\n        results <- j * j\n    }\n    close(results)\n}()\n\ngo func() { jobs <- 3; close(jobs) }()\n\nfor value := range results {\n    fmt.Println(value)\n}\n\nselect {\ncase v := <-results:\n    fmt.Println(v)\ncase <-time.After(time.Second):\n    fmt.Println(\"timeout\")\n}",
    notes: [
      "Unbuffered channels synchronise sender and receiver; buffered channels decouple them up to capacity.",
      "Only the sender should close a channel; closing twice panics.",
      "A nil channel blocks forever, which is useful in select to disable a case.",
      "Use sync.WaitGroup to wait for a set of goroutines to finish.",
      "Always run the race detector when you touch shared state.",
    ],
  },
  {
    category: "Concurrency",
    name: "Context, cancellation and sync",
    signature: "context.Context · WithTimeout · sync.Mutex · atomic",
    summary:
      "Context carries deadlines, cancellation and request-scoped values across API boundaries. Pass it as the first parameter. For shared state, use a mutex or atomics; channels are for ownership transfer, not a replacement for every lock.",
    example:
      "ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)\ndefer cancel()\n\nreq, _ := http.NewRequestWithContext(ctx, \"GET\", url, nil)\nresp, err := client.Do(req)\n\nvar mu sync.Mutex\nmu.Lock()\ncounter++\nmu.Unlock()\n\nvar hits atomic.Int64\nhits.Add(1)",
    notes: [
      "Never store a Context in a struct; pass it explicitly.",
      "Always call the cancel function to release resources, even on success.",
      "Context values are for request-scoped metadata, not optional parameters.",
      "A mutex must not be copied after first use; embed it as a field.",
      "Use sync.Once for one-time initialisation.",
    ],
  },
  {
    category: "Database",
    name: "database/sql: connections, queries, transactions",
    signature: "sql.Open · QueryContext · ExecContext · BeginTx",
    summary:
      "database/sql is a generic interface over drivers. sql.Open does not connect; the pool connects lazily. Use QueryContext and ExecContext with placeholders, scan rows, and wrap multi-step writes in a transaction.",
    example:
      "import (\n    \"database/sql\"\n    _ \"github.com/lib/pq\"\n)\n\ndb, err := sql.Open(\"postgres\", dsn)\nif err != nil { return err }\ndefer db.Close()\ndb.SetMaxOpenConns(20)\ndb.SetMaxIdleConns(10)\n\nctx := context.Background()\nrow := db.QueryRowContext(ctx, \"SELECT body FROM notes WHERE id = $1\", 7)\nvar body string\nif err := row.Scan(&body); err != nil { return err }\n\ntx, err := db.BeginTx(ctx, nil)\nif err != nil { return err }\n_, err = tx.ExecContext(ctx, \"UPDATE notes SET body = $1 WHERE id = $2\", \"new\", 7)\nif err != nil { tx.Rollback(); return err }\nreturn tx.Commit()",
    notes: [
      "Import the driver with `_` for its side effects; the app does not call it directly.",
      "Placeholders are $1 for PostgreSQL and ? for MySQL/SQLite; never build SQL with fmt.Sprintf.",
      "sql.Open validates the DSN but does not prove the database is reachable; PingContext does.",
      "Always Scan or Close rows; leaked rows exhaust the pool.",
      "Set pool limits to match the database, and give transactions a context with a deadline.",
    ],
  },
  {
    category: "Database",
    name: "sqlx and GORM",
    signature: "sqlx.Connect · StructScan · gorm.Open",
    summary:
      "sqlx extends database/sql with struct scanning and named parameters. GORM is a full ORM with models, associations and migrations. Use sqlx when you want SQL in plain sight and GORM for CRUD-heavy domains.",
    example:
      "// sqlx\ndb, err := sqlx.Connect(\"postgres\", dsn)\ntype Note struct {\n    ID   int\n    Body string\n}\nvar notes []Note\nerr = db.SelectContext(ctx, &notes, \"SELECT id, body FROM notes WHERE id > $1\", 10)\n\n// GORM\ntype Note struct {\n    ID   uint\n    Body string\n}\ndb.Create(&Note{Body: \"hi\"})\ndb.Where(\"id > ?\", 10).Find(&notes)",
    notes: [
      "sqlx still uses database/sql's pool; tune it the same way.",
      "Struct tags map columns; a missing tag falls back to lowercase field names.",
      "GORM uses reflection and generates SQL; log slow queries and inspect them.",
      "Preload associations explicitly to avoid N+1 queries.",
      "Migrations belong in a versioned tool, not in application startup for production.",
    ],
  },
  {
    category: "Networking",
    name: "net/http client with timeouts",
    signature: "http.Client · NewRequestWithContext · Timeout",
    summary:
      "http.Client is safe for concurrent use and should be reused. Configure a timeout, pass a context, check the status, and close the response body. Never use the zero-value client in production because it has no timeout.",
    example:
      "client := &http.Client{Timeout: 10 * time.Second}\nreq, err := http.NewRequestWithContext(ctx, \"GET\", url, nil)\nif err != nil { return err }\nreq.Header.Set(\"Accept\", \"application/json\")\n\nresp, err := client.Do(req)\nif err != nil { return err }\ndefer resp.Body.Close()\nif resp.StatusCode != http.StatusOK {\n    return fmt.Errorf(\"status %d\", resp.StatusCode)\n}\nbody, err := io.ReadAll(io.LimitReader(resp.Body, 1<<20))",
    notes: [
      "The default http.Client has no timeout; always set one.",
      "Close the body even on error, or the connection cannot be reused.",
      "io.LimitReader protects against unbounded responses.",
      "Use http.NewServeMux or a router for servers; wrap handlers with logging and recovery middleware.",
      "For JSON, encoding/json marshals structs with json tags; use DisallowUnknownFields when strict.",
    ],
  },
  {
    category: "Networking",
    name: "TCP, HTTP servers and graceful shutdown",
    signature: "net.Listen · http.Server · Shutdown",
    summary:
      "net.Listen gives you a raw TCP listener; accept connections and frame messages yourself. For HTTP, register handlers on a ServeMux or router and run http.Server. Shut down gracefully so in-flight requests finish.",
    example:
      "srv := &http.Server{Addr: \":8080\", Handler: mux, ReadHeaderTimeout: 5 * time.Second}\n\nmux.HandleFunc(\"/health\", func(w http.ResponseWriter, r *http.Request) {\n    w.Header().Set(\"Content-Type\", \"application/json\")\n    io.WriteString(w, \"{\\\"ok\\\":true}\")\n})\n\ngo func() {\n    if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {\n        log.Fatal(err)\n    }\n}()\n\n<-ctx.Done()\nsrv.Shutdown(context.Background())",
    notes: [
      "TCP is a byte stream; use length prefixes or newline delimiters to delimit messages.",
      "Set ReadHeaderTimeout and ReadTimeout to slowloris attacks.",
      "http.Server.Shutdown stops accepting and waits for active handlers up to the context deadline.",
      "Use net/url to build URLs and escape query parameters.",
      "For raw TLS use crypto/tls and always verify certificates.",
    ],
  },
  {
    category: "Testing",
    name: "Table tests, httptest and benchmarks",
    signature: "func TestX(t *testing.T) · t.Run · httptest",
    summary:
      "Go's testing package uses plain functions. Table-driven tests run the same logic over many cases with subtests. httptest starts an in-process HTTP server so client code can be tested without the network. Benchmarks measure with `go test -bench`.",
    example:
      "func TestAdd(t *testing.T) {\n    cases := []struct{ a, b, want int }{\n        {2, 2, 4},\n        {-1, 1, 0},\n    }\n    for _, c := range cases {\n        t.Run(fmt.Sprint(c.a, \"+\", c.b), func(t *testing.T) {\n            if got := add(c.a, c.b); got != c.want {\n                t.Fatalf(\"got %d want %d\", got, c.want)\n            }\n        })\n    }\n}\n\nfunc BenchmarkAdd(b *testing.B) {\n    for i := 0; i < b.N; i++ { add(1, 2) }\n}",
    notes: [
      "Call t.Parallel() in independent subtests to run them concurrently.",
      "httptest.NewServer gives a real URL and handler without binding a public port.",
      "Use `go test -cover` and `go test -race`; coverage shows untested branches, not correctness.",
      "Test files end in _test.go and are excluded from normal builds.",
      "Keep integration tests behind a build tag or an environment check so unit tests stay fast.",
    ],
  },
  {
    category: "Serialization",
    name: "JSON with encoding/json",
    signature: "json.Marshal · json.Unmarshal · struct tags",
    summary:
      "encoding/json maps exported struct fields to JSON keys. Tags rename fields and control omission. Marshal returns bytes; Unmarshal fills a pointer. Use a Decoder with DisallowUnknownFields for strict input.",
    example:
      "type Note struct {\n    ID   int    `json:\"id\"`\n    Body string `json:\"body,omitempty\"`\n}\n\ndata, err := json.Marshal(Note{ID: 1, Body: \"hi\"})\nvar back Note\nif err := json.Unmarshal(data, &back); err != nil { return err }\n\ndec := json.NewDecoder(reader)\ndec.DisallowUnknownFields()\nif err := dec.Decode(&back); err != nil { return err }",
    notes: [
      "Only exported fields (capitalised) are serialised.",
      "Numbers decode to float64 by default; use json.Number or a typed struct field to keep integers.",
      "omitempty drops zero values; it does not distinguish absent from zero.",
      "Use json.RawMessage to defer decoding part of a payload.",
      "Stream with Encoder/Decoder for large or newline-delimited JSON.",
    ],
  },
];
