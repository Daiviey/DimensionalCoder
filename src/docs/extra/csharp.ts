import type { DocEntry } from "../types";

/**
 * C# teaching entries: the type system, async, LINQ, ADO.NET/EF Core,
 * HttpClient and the .NET tooling that surrounds a generated Program.cs.
 */
export const CSHARP_DOCS: DocEntry[] = [
  {
    category: "Tooling",
    name: "Projects, the .NET CLI and NuGet",
    signature: "dotnet new · dotnet run · dotnet add package",
    summary:
      "A .NET project is a .csproj file plus source files. The CLI creates projects, restores packages, builds and runs them. NuGet is the package manager; a package reference is recorded in the .csproj.",
    example:
      "dotnet new console -n MyApp\ncd MyApp\ndotnet add package Newtonsoft.Json\ndotnet run\n\ndotnet publish -c Release -r win-x64 --self-contained true",
    notes: [
      "The generated Program.cs needs a project file with a target framework; the app creates one in its temp folder for syntax checks.",
      "`dotnet run` builds first; use `dotnet build` when you only need compile errors.",
      "Self-contained publish bundles the runtime; framework-dependent publish is smaller but needs the runtime installed.",
      "Pin package versions in the .csproj; floating versions are not reproducible.",
      "Use `dotnet format` and nullable annotations rather than ad-hoc style rules.",
    ],
  },
  {
    category: "Language",
    name: "Value types, reference types and structs",
    signature: "class · struct · record · interface",
    summary:
      "Classes are reference types allocated on the heap; structs are value types copied on assignment. Records add value equality and a concise constructor. Interfaces define a contract that classes and structs implement.",
    example:
      "public class Counter { public int Value; }\npublic struct Point { public int X; public int Y; }\npublic record Person(string Name, int Age);\n\nvar a = new Counter { Value = 1 };\nvar b = a;          // same object\nb.Value = 2;        // a.Value is also 2\nvar p1 = new Point(1, 2);\nvar p2 = p1;        // independent copy",
    notes: [
      "A struct is copied by value; keep it small and preferably immutable.",
      "Assigning a class variable copies the reference, not the object.",
      "Records give ==, GetHashCode and ToString based on their fields.",
      "A record struct is a value type with value equality.",
      "Use interfaces for behaviour and abstract classes for shared state.",
    ],
  },
  {
    category: "Edge cases",
    name: "Null, nullable reference types and the null-forgiving operator",
    signature: "string? · ?. · ?? · !",
    summary:
      "Reference types can be null. With nullable reference types enabled the compiler warns when a value may be null, but the runtime still allows it. Use ?. and ?? to handle null, and avoid the null-forgiving `!` unless you have proven the value.",
    example:
      "string? name = ReadName();\nint length = name?.Length ?? 0;\nConsole.WriteLine(name ?? \"(anonymous)\");\n\n// Only when the invariant is guaranteed:\nstring sure = name!;\n\nif (name is not null && name.Length > 0) { }",
    notes: [
      "Nullable annotations are compile-time information; reflection and external code can still produce null.",
      "`?.` short-circuits the whole chain; `a?.B.C` is safe only if a is the nullable link.",
      "`??=` assigns only when the left side is null.",
      "Enable `<Nullable>enable</Nullable>` in the project and treat warnings as errors in CI.",
      "NullReferenceException is a bug, not a control-flow mechanism.",
    ],
  },
  {
    category: "Edge cases",
    name: "Integer overflow and decimal money",
    signature: "checked · unchecked · decimal",
    summary:
      "By default C# integer arithmetic is unchecked and silently wraps. Use the checked keyword or project setting to throw OverflowException. Use decimal for money and other exact decimal values, never double.",
    example:
      "int max = int.MaxValue;\nunchecked { int wrapped = max + 1; }   // wraps\nchecked   { int boom = max + 1; }      // OverflowException\n\ndecimal price = 19.99m;\ndecimal total = price * 3;             // exact decimal\n\nlong big = 9_000_000_000L;",
    notes: [
      "`long` is 64-bit; `int` is 32-bit and overflows around 2.1 billion.",
      "`double` is binary floating point; 0.1 + 0.2 is not exactly 0.3.",
      "The `m` suffix makes a literal decimal; `f` is float, `d` is double.",
      "checked applies to the expression or block; enable `<CheckForOverflowUnderflow>` project-wide for safety.",
      "Casting a larger integer to a smaller one truncates bits unless checked.",
    ],
  },
  {
    category: "Edge cases",
    name: "Strings, StringBuilder and culture",
    signature: "string · StringBuilder · CultureInfo.InvariantCulture",
    summary:
      "string is immutable, so repeated concatenation allocates a new string each time. Use StringBuilder for loops. Formatting and comparison depend on culture; use InvariantCulture for machine-readable data and an explicit culture for display.",
    example:
      "using System.Globalization;\nusing System.Text;\n\nvar sb = new StringBuilder();\nfor (int i = 0; i < 100; i++) sb.Append(i).Append(',');\n\nstring text = 1234.5.ToString(\"F2\", CultureInfo.InvariantCulture);\ndouble value = double.Parse(\"1234.5\", CultureInfo.InvariantCulture);\n\nbool same = string.Equals(\"a\", \"A\", StringComparison.OrdinalIgnoreCase);",
    notes: [
      "`==` on strings compares values (unlike Java), but it is ordinal by default only for literals; use an explicit StringComparison for intent.",
      "ToUpper()/ToLower() are culture-sensitive; use ToUpperInvariant for protocol values.",
      "Never parse user input with the current culture if the format is fixed; pass InvariantCulture.",
      "Interpolated strings ($\"...\") compile to string.Format and are fine outside hot loops.",
      "`string.Join` and `string.Concat` are clearer than manual separators.",
    ],
  },
  {
    category: "Data Structures",
    name: "List, Dictionary, HashSet and Queue",
    signature: "List<T> · Dictionary<K,V> · HashSet<T> · Queue<T>",
    summary:
      "List<T> is the growable array, Dictionary<K,V> the hash map, HashSet<T> unique values, and Queue<T>/Stack<T> the FIFO/LIFO structures. Choose by the operations you need, and prefer the generic collections over ArrayList or Hashtable.",
    example:
      "using System.Collections.Generic;\n\nvar items = new List<int> { 3, 1, 2 };\nitems.Sort();\nitems.Add(4);\n\nvar counts = new Dictionary<string, int>();\ncounts[\"a\"] = counts.GetValueOrDefault(\"a\") + 1;\ncounts.TryGetValue(\"a\", out int value);\n\nvar unique = new HashSet<int>(items);\nvar queue = new Queue<string>();\nqueue.Enqueue(\"first\");",
    notes: [
      "Dictionary lookup is average O(1); List search is O(n).",
      "`dict[key]` throws KeyNotFoundException when missing; use TryGetValue or GetValueOrDefault.",
      "HashSet<T>.Add returns false when the value already exists.",
      "Queue<T> is FIFO, Stack<T> is LIFO, LinkedList<T> is for frequent middle insertion.",
      "Never modify a collection while enumerating it; take a snapshot with ToList().",
    ],
  },
  {
    category: "Language",
    name: "LINQ and deferred execution",
    signature: "Where · Select · OrderBy · ToList · GroupBy",
    summary:
      "LINQ queries over any IEnumerable<T>. Most operators are lazy: the query runs when you enumerate it. Materialise with ToList or ToArray when you need a stable snapshot or to avoid re-running expensive work.",
    example:
      "using System.Linq;\n\nvar items = new[] { 3, 1, 2, 4 };\nvar evens = items.Where(n => n % 2 == 0).Select(n => n * n);\nforeach (var n in evens) Console.WriteLine(n);\n\nvar list = evens.ToList();\nvar groups = items.GroupBy(n => n % 2);\nvar total = items.Sum();",
    notes: [
      "A deferred query re-executes each time it is enumerated; this is a common performance bug.",
      "`First()` throws when empty; `FirstOrDefault()` returns default(T).",
      "Multiple enumeration of a database-backed query can mean multiple round trips.",
      "OrderBy is stable; ThenBy adds secondary keys.",
      "`IQueryable<T>` translates expressions to SQL; `IEnumerable<T>` runs them in memory.",
    ],
  },
  {
    category: "Language",
    name: "Properties, generics and extension methods",
    signature: "{ get; set; } · <T> · this Type",
    summary:
      "Properties expose fields through get/set accessors with validation and computed values. Generics give type-safe reuse without boxing. Extension methods add methods to existing types without inheritance.",
    example:
      "public class Account {\n    private decimal balance;\n    public decimal Balance {\n        get => balance;\n        set => balance = value >= 0 ? value : throw new ArgumentOutOfRangeException();\n    }\n}\n\npublic static class StringExtensions {\n    public static bool IsBlank(this string text) => string.IsNullOrWhiteSpace(text);\n}\n\nbool blank = \"  \".IsBlank();",
    notes: [
      "Auto-properties `{ get; set; }` synthesise a backing field.",
      "Init-only setters (`{ get; init; }`) make immutable objects with object initialisers.",
      "Constraints such as `where T : class, new()` control what a generic can do.",
      "Extension methods are static methods resolved at compile time; they cannot override instance methods.",
      "Prefer expression-bodied members for one-line members.",
    ],
  },
  {
    category: "Errors",
    name: "Exceptions, using and IDisposable",
    signature: "try/catch/finally · using var · IDisposable",
    summary:
      "Exceptions carry a type, message, stack trace and optional inner exception. Catch specific types and rethrow with `throw;`. `using` calls Dispose even on error, which is how files, connections and locks are released.",
    example:
      "public sealed class ConfigError : Exception {\n    public ConfigError(string message, Exception? inner = null)\n        : base(message, inner) { }\n}\n\ntry {\n    using var stream = File.OpenRead(\"config.json\");\n    using var reader = new StreamReader(stream);\n    return reader.ReadToEnd();\n} catch (IOException err) {\n    throw new ConfigError(\"cannot read config\", err);\n}",
    notes: [
      "`throw err;` resets the stack trace; `throw;` preserves it.",
      "Use `using var` for the rest of the scope, or a `using` block for a narrower scope.",
      "Implement IDisposable on types that own unmanaged resources or other disposables.",
      "Do not catch Exception unless you log and rethrow or are at a process boundary.",
      "A finalizer is a safety net, not a replacement for Dispose.",
    ],
  },
  {
    category: "Concurrency",
    name: "async/await and Task",
    signature: "async Task<T> · await · CancellationToken",
    summary:
      "An async method returns a Task representing work in progress. `await` frees the thread until the operation completes. Use CancellationToken for cancellation, and never block on a Task with .Result or .Wait() in UI or server code.",
    example:
      "public async Task<string> FetchAsync(HttpClient client, CancellationToken token) {\n    using var response = await client.GetAsync(\"https://example.com\", token);\n    response.EnsureSuccessStatusCode();\n    return await response.Content.ReadAsStringAsync(token);\n}\n\nawait Task.WhenAll(FetchAsync(a, token), FetchAsync(b, token));",
    notes: [
      "async void is only for event handlers; otherwise use async Task so errors are observable.",
      "`ConfigureAwait(false)` avoids capturing a context in library code.",
      "Task.WhenAll runs independent operations concurrently; await each one separately would serialise them.",
      "Cancellation is cooperative: pass the token to every await that accepts one.",
      "For CPU-bound work use Task.Run; for I/O use the async API directly.",
    ],
  },
  {
    category: "Concurrency",
    name: "Locks, Interlocked and concurrent collections",
    signature: "lock · Interlocked · ConcurrentDictionary",
    summary:
      "`lock` serialises access to a region using a private object. Interlocked performs atomic arithmetic on a single variable. ConcurrentDictionary and ConcurrentQueue allow safe multi-threaded access without a global lock.",
    example:
      "private readonly object gate = new();\nprivate int counter;\n\nvoid Increment() {\n    lock (gate) { counter++; }\n    Interlocked.Increment(ref counter);\n}\n\nvar cache = new System.Collections.Concurrent.ConcurrentDictionary<string, int>();\ncache.AddOrUpdate(\"a\", 1, (_, old) => old + 1);",
    notes: [
      "Never lock on `this`, a string, or a Type; other code can lock the same object.",
      "A lock is re-entrant for the same thread, which can hide recursive locking bugs.",
      "Interlocked works on a single variable; a compound invariant needs a lock.",
      "Concurrent collections are thread-safe individually, not across a sequence of calls.",
      "Prefer immutable data and message passing where the design allows.",
    ],
  },
  {
    category: "Database",
    name: "ADO.NET: connections, commands, transactions",
    signature: "SqlConnection · SqlCommand · ExecuteReader · transaction",
    summary:
      "ADO.NET is the low-level .NET database API. Open a connection, create a command with parameters, execute it, read rows. A transaction groups commands. Always use parameters; never concatenate values into SQL.",
    example:
      "using Microsoft.Data.SqlClient;\n\nawait using var conn = new SqlConnection(connectionString);\nawait conn.OpenAsync();\nawait using var tx = (SqlTransaction)await conn.BeginTransactionAsync();\n\nawait using var cmd = new SqlCommand(\n    \"SELECT Id, Body FROM Notes WHERE Body = @body\", conn, tx);\ncmd.Parameters.AddWithValue(\"@body\", \"hello\");\nawait using var reader = await cmd.ExecuteReaderAsync();\nwhile (await reader.ReadAsync())\n    Console.WriteLine(reader.GetInt64(0));\n\nawait tx.CommitAsync();",
    notes: [
      "Use `@name` parameters; AddWithValue can infer the wrong type for some columns, so prefer explicit SqlDbType.",
      "Connections are pooled by the provider; open late and close early rather than keeping one global connection.",
      "A transaction must be committed or rolled back; disposal alone rolls back.",
      "`await using` disposes asynchronously, which matters for real database drivers.",
      "Read every column by ordinal in hot loops; string column names add overhead.",
    ],
  },
  {
    category: "Database",
    name: "Dapper and Entity Framework Core",
    signature: "connection.Query<T> · DbContext · AsNoTracking",
    summary:
      "Dapper is a micro-ORM: write SQL, map rows to objects. EF Core is a full ORM: LINQ queries, change tracking, relationships and migrations. Use Dapper for hand-tuned SQL and EF for domain modelling.",
    example:
      "// Dapper\nvar notes = connection.Query<Note>(\n    \"SELECT Id, Body FROM Notes WHERE Id > @id\", new { id = 10 });\n\n// EF Core\npublic class AppDb : DbContext {\n    public DbSet<Note> Notes => Set<Note>();\n}\n\nvar recent = await db.Notes\n    .AsNoTracking()\n    .Where(n => n.Id > 10)\n    .OrderBy(n => n.Id)\n    .ToListAsync();",
    notes: [
      "EF Core tracks every loaded entity by default; use AsNoTracking for read-only queries.",
      "Use Include/ThenInclude or projection to avoid N+1 queries.",
      "Migrations are generated code; review them and never edit a migration that has shipped.",
      "Dapper's Query<T> maps by column name; a mismatch silently leaves the property default.",
      "Both APIs need parameterized SQL for raw queries; Dapper's anonymous object is parameterized.",
    ],
  },
  {
    category: "Networking",
    name: "HttpClient: one client, timeouts and retries",
    signature: "new HttpClient · GetAsync · Timeout · Polly",
    summary:
      "HttpClient is intended to be created once and reused; creating one per request exhausts sockets. Set a timeout, check the status code, and add retries with exponential backoff for transient failures. In .NET Core use IHttpClientFactory for lifetime management.",
    example:
      "using var client = new HttpClient { Timeout = TimeSpan.FromSeconds(10) };\nusing var response = await client.GetAsync(\"https://example.com/api\");\nresponse.EnsureSuccessStatusCode();\nstring body = await response.Content.ReadAsStringAsync();\n\n// Retry with Polly:\nvar policy = Policy.Handle<HttpRequestException>()\n    .WaitAndRetryAsync(3, n => TimeSpan.FromMilliseconds(200 * Math.Pow(2, n)));\nawait policy.ExecuteAsync(() => client.GetAsync(url));",
    notes: [
      "A single static HttpClient is safe for concurrent requests and reuses connections.",
      "The default timeout is 100 seconds, which is far too long for most services.",
      "Retry idempotent GETs; do not automatically retry a POST that may have succeeded.",
      "HttpClient does not throw on 4xx/5xx; call EnsureSuccessStatusCode or check IsSuccessStatusCode.",
      "In ASP.NET Core inject IHttpClientFactory so DNS changes and handler rotation are handled.",
    ],
  },
  {
    category: "Networking",
    name: "TCP sockets and ASP.NET minimal APIs",
    signature: "TcpClient · NetworkStream · WebApplication",
    summary:
      "TcpClient wraps a socket and NetworkStream exposes the byte stream. For HTTP services, ASP.NET Core's minimal API maps routes to handlers and serialises JSON. TCP is a stream: you must frame messages yourself.",
    example:
      "using var client = new TcpClient();\nawait client.ConnectAsync(\"example.com\", 80);\nusing var stream = client.GetStream();\nvar request = Encoding.ASCII.GetBytes(\"GET / HTTP/1.1\\r\\nHost: example.com\\r\\nConnection: close\\r\\n\\r\\n\");\nawait stream.WriteAsync(request);\nusing var reader = new StreamReader(stream);\nstring reply = await reader.ReadToEndAsync();",
    notes: [
      "NetworkStream.ReadAsync can return fewer bytes than requested and zero at end of stream.",
      "Use length-prefixed or delimiter-framed messages; TCP has no message boundaries.",
      "For HTTPS use SslStream and validate the certificate.",
      "Minimal APIs: `app.MapGet(\"/health\", () => Results.Ok(new { ok = true }));` then `app.Run();`.",
      "Always set cancellation tokens and timeouts on network calls.",
    ],
  },
  {
    category: "Testing",
    name: "xUnit and Moq",
    signature: "[Fact] · [Theory] · Mock<T>",
    summary:
      "xUnit discovers [Fact] and [Theory] methods. A Fact runs once; a Theory runs for each InlineData row. Moq creates stand-ins for interfaces so tests can isolate a unit from slow or non-deterministic dependencies.",
    example:
      "using Xunit;\nusing Moq;\n\npublic class CalculatorTests {\n    [Theory]\n    [InlineData(2, 2, 4)]\n    [InlineData(-1, 1, 0)]\n    public void Adds(int a, int b, int expected) {\n        Assert.Equal(expected, a + b);\n    }\n\n    [Fact]\n    public void UsesService() {\n        var mock = new Mock<IClock>();\n        mock.Setup(c => c.Now).Returns(new DateTime(2020, 1, 1));\n        Assert.Equal(2020, mock.Object.Now.Year);\n    }\n}",
    notes: [
      "xUnit creates a new test class instance for each test, so fields are fresh by default.",
      "Use IClassFixture<T> for expensive shared setup and constructor injection for per-test setup.",
      "Assert.Throws<T> checks the exact exception type; use ThrowsAny for derived types.",
      "Mock only external boundaries; mocking your own class makes the test brittle.",
      "Run `dotnet test` in CI and fail on warnings-as-errors for nullable code.",
    ],
  },
  {
    category: "Concepts",
    name: "Garbage collection and IDisposable",
    signature: "GC · finalizer · Dispose · SafeHandle",
    summary:
      "The .NET garbage collector reclaims managed memory automatically, but it does not close files, sockets or database connections. Those need deterministic disposal through IDisposable and `using`; a finalizer is only a last-resort safety net.",
    example:
      "public sealed class TempFile : IDisposable {\n    private readonly string path = Path.GetTempFileName();\n    private bool disposed;\n\n    public void Dispose() {\n        if (disposed) return;\n        File.Delete(path);\n        disposed = true;\n    }\n}\n\nusing (var temp = new TempFile()) {\n    // file is removed at the end of the block\n}",
    notes: [
      "GC is non-deterministic; you cannot predict when memory is reclaimed.",
      "Large objects go on the Large Object Heap and can fragment; pool buffers with ArrayPool<T>.",
      "A finalizer delays collection and should be avoided unless wrapping unmanaged handles.",
      "Implement the dispose pattern with a protected virtual Dispose(bool) in inheritable classes.",
      "`using` is compile-time sugar for try/finally calling Dispose.",
    ],
  },
  {
    category: "Serialization",
    name: "System.Text.Json",
    signature: "JsonSerializer.Serialize · Deserialize<T>",
    summary:
      "System.Text.Json is the built-in JSON library. Serialize turns an object graph into text or bytes; Deserialize<T> maps JSON back to a type. Configure naming policy and converters instead of hand-parsing.",
    example:
      "using System.Text.Json;\n\nvar options = new JsonSerializerOptions {\n    PropertyNamingPolicy = JsonNamingPolicy.CamelCase,\n    WriteIndented = true\n};\nstring json = JsonSerializer.Serialize(note, options);\nNote? back = JsonSerializer.Deserialize<Note>(json, options);\n\nusing var doc = JsonDocument.Parse(json);\nstring body = doc.RootElement.GetProperty(\"body\").GetString()!;",
    notes: [
      "By default property names are case-sensitive on read; set PropertyNameCaseInsensitive for lenient input.",
      "Unknown members are ignored by default; use UnmappedMemberHandling.Disallow to reject them.",
      "Use source-generated contexts for trimming/AOT scenarios.",
      "JsonDocument is read-only and pooled-friendly; JsonNode is mutable.",
      "Dates and enums need explicit converters if the wire format differs from the default.",
    ],
  },
];
