import type { DocEntry } from "../types";

/**
 * Java teaching entries: the type system, collections, generations,
 * checked exceptions, JDBC/JPA, HttpClient and JUnit.
 */
export const JAVA_DOCS: DocEntry[] = [
  {
    category: "Tooling",
    name: "JDK, classpath and build tools",
    signature: "javac Main.java · java Main · mvn · gradle",
    summary:
      "The JDK compiles .java to .class bytecode and the JVM runs it. javac and java are enough for one file; Maven or Gradle manage dependencies, compilation and packaging for real projects. The class name must match the file name when the class is public.",
    example:
      "javac Main.java\njava Main\n\n# Maven layout: src/main/java/...\nmvn compile\nmvn test\nmvn package",
    notes: [
      "The generated file is Main.java with a public class Main; any JDK 8+ compiles it.",
      "`java Main` runs a class; `java -jar app.jar` runs a packaged application.",
      "The classpath tells the JVM where compiled classes and jars live: `-cp lib/*`.",
      "Maven's pom.xml and Gradle's build.gradle both declare dependencies and plugins.",
      "Use a JDBC driver jar on the classpath to talk to a database; modern drivers auto-register.",
    ],
  },
  {
    category: "Language",
    name: "Primitives, objects and autoboxing",
    signature: "int · long · double · Integer · Long · String",
    summary:
      "Java has eight primitive types and a class for each (int/Integer, long/Long, double/Double). Collections store objects, so primitives are boxed automatically. Boxing allocates and makes == identity comparison, which is a classic bug.",
    example:
      "int primitive = 42;\nInteger boxed = primitive;      // autoboxing\nint back = boxed;               // unboxing (NPE if null)\n\nInteger a = 127;\nInteger b = 127;\nSystem.out.println(a == b);      // true, cached\nInteger c = 1000;\nInteger d = 1000;\nSystem.out.println(c == d);      // false\nSystem.out.println(c.equals(d)); // true",
    notes: [
      "Always compare object values with .equals, never == (except enums).",
      "Integer caching covers -128..127 by default; identity outside that range is not guaranteed.",
      "Unboxing a null Integer throws NullPointerException.",
      "Use long for the studio's numbers; Java int is only 32-bit.",
      "Prefer primitive locals in hot loops to avoid boxing overhead.",
    ],
  },
  {
    category: "Edge cases",
    name: "Integer overflow, division and BigDecimal",
    signature: "Math.addExact · / · ArithmeticException · BigDecimal",
    summary:
      "Java integer arithmetic silently wraps on overflow. Division by zero throws ArithmeticException for integers but produces Infinity for doubles. Use Math.addExact or a wider type to detect overflow, and BigDecimal for money.",
    example:
      "int max = Integer.MAX_VALUE;\n// max + 1 wraps to Integer.MIN_VALUE\nlong safe = (long) max + 1;\n\ntry {\n    int bad = 1 / 0;\n} catch (ArithmeticException e) {\n    System.out.println(\"division by zero\");\n}\n\ndouble inf = 1.0 / 0.0;   // Infinity\nBigDecimal price = new BigDecimal(\"19.99\");",
    notes: [
      "Math.addExact, subtractExact and multiplyExact throw on overflow.",
      "Integer division truncates toward zero: -7 / 2 is -3.",
      "Always construct BigDecimal from a String, not a double, to avoid binary artefacts.",
      "BigDecimal.equals compares scale too; compareTo ignores it.",
      "Float and double are binary floating point; use them for measurements, not money.",
    ],
  },
  {
    category: "Edge cases",
    name: "String immutability, == and StringBuilder",
    signature: "String · .equals · StringBuilder · .intern()",
    summary:
      "A String is immutable. Concatenation creates a new object, so use StringBuilder in loops. `==` compares references, not text; use equals or equalsIgnoreCase. String literals are interned, which is why small examples sometimes appear to work with ==.",
    example:
      "String a = \"hello\";\nString b = new String(\"hello\");\nSystem.out.println(a == b);        // false\nSystem.out.println(a.equals(b));   // true\n\nStringBuilder sb = new StringBuilder();\nfor (int i = 0; i < 10; i++) sb.append(i).append(',');\nString text = sb.toString();\n\nString upper = text.toUpperCase();   // new string",
    notes: [
      "Objects.compare(a, b, Comparator.naturalOrder()) gives a null-safe comparator.",
      "Text blocks (\"\"\" ... \"\"\") span lines but still produce a String.",
      "String.format and formatted() use %s/%d/%f placeholders.",
      "Use equals for String, Objects.equals for nullable values.",
      "String is final; you cannot subclass it, which keeps its behaviour safe.",
    ],
  },
  {
    category: "Edge cases",
    name: "Null, Optional and null-safe access",
    signature: "Optional<T> · Objects.requireNonNull · @Nullable",
    summary:
      "Java references may be null. Optional makes 'might be absent' explicit in return types, but it is not a general-purpose null replacement. Validate parameters with Objects.requireNonNull and avoid returning null collections.",
    example:
      "Optional<String> name = findName();\nString display = name.orElse(\"(anonymous)\");\nname.ifPresent(n -> System.out.println(n));\n\nString required = Objects.requireNonNull(input, \"input\");\n\n// Avoid Optional for fields and parameters; it is mainly a return type.\nreturn Optional.empty();",
    notes: [
      "Optional.of(null) throws; use Optional.ofNullable for a possibly-null value.",
      "Never call Optional.get() without checking; use orElse, orElseThrow or ifPresent.",
      "Return an empty collection rather than null so callers can iterate safely.",
      "`var` infers types but does not change nullability.",
      "Annotations such as @Nullable are checked by tools, not by the JVM.",
    ],
  },
  {
    category: "Data Structures",
    name: "ArrayList, HashMap and HashSet",
    signature: "List<T> · Map<K,V> · Set<T> · ArrayDeque<T>",
    summary:
      "Use interfaces for variables and concrete classes for construction. ArrayList is the growable list, HashMap the hash map, HashSet unique values, ArrayDeque a fast queue/stack. The collections framework shares algorithms through Collections and streams.",
    example:
      "import java.util.*;\n\nList<Long> items = new ArrayList<>(Arrays.asList(3L, 1L, 2L));\nCollections.sort(items);\nitems.add(4L);\n\nMap<String, Long> counts = new HashMap<>();\ncounts.merge(\"a\", 1L, Long::sum);\nLong value = counts.getOrDefault(\"b\", 0L);\n\nSet<Long> unique = new HashSet<>(items);\nDeque<String> queue = new ArrayDeque<>();\nqueue.addLast(\"first\");",
    notes: [
      "HashMap lookup is average O(1); ArrayList search is O(n); TreeMap is O(log n) and sorted.",
      "`map.get(missing)` returns null; getOrDefault avoids a null check.",
      "Do not modify a collection while iterating it; use Iterator.remove or removeIf.",
      "HashMap iteration order is unspecified; LinkedHashMap preserves insertion order.",
      "Use unmodifiableList/Map.of for read-only data, and List.copyOf for a defensive copy.",
    ],
  },
  {
    category: "Language",
    name: "Generics and type erasure",
    signature: "List<T> · <T extends Number> · ? extends T",
    summary:
      "Generics give compile-time type safety over collections. At runtime the type arguments are erased, so you cannot create `new T[]` or test `instanceof List<String>`. Wildcards express producer/consumer variance.",
    example:
      "class Box<T> {\n    private T value;\n    Box(T value) { this.value = value; }\n    T get() { return value; }\n}\n\nstatic double sum(List<? extends Number> numbers) {\n    double total = 0;\n    for (Number n : numbers) total += n.doubleValue();\n    return total;\n}\n\nList<Integer> ints = List.of(1, 2, 3);\nsum(ints);",
    notes: [
      "`? extends T` is a producer you can read from; `? super T` is a consumer you can write to.",
      "Erasure means overloads that differ only by type argument do not compile.",
      "Arrays are covariant and checked at runtime; generics are invariant and checked at compile time.",
      "Prefer List<T> over raw List to keep compiler checks.",
      "Records and sealed interfaces pair well with pattern matching in modern Java.",
    ],
  },
  {
    category: "Errors",
    name: "Checked exceptions and try-with-resources",
    signature: "throws IOException · try/catch · try (resource)",
    summary:
      "Checked exceptions must be declared or caught; unchecked exceptions (RuntimeException) need not be. try-with-resources closes anything implementing AutoCloseable, even when an exception is thrown — the Java equivalent of deterministic cleanup.",
    example:
      "import java.io.*;\n\nstatic String read(Path path) throws IOException {\n    try (BufferedReader reader = Files.newBufferedReader(path)) {\n        return reader.readLine();\n    }\n}\n\ntry {\n    read(Path.of(\"missing.txt\"));\n} catch (IOException e) {\n    throw new UncheckedIOException(e);\n}",
    notes: [
      "Do not catch Exception broadly unless you log and rethrow or are at a boundary.",
      "Wrap checked exceptions when a functional interface cannot declare them.",
      "A try-with-resources can declare several resources; they close in reverse order.",
      "finally still exists and runs after catch; use it for cleanup not covered by resources.",
      "Custom exceptions extend Exception (checked) or RuntimeException (unchecked) deliberately.",
    ],
  },
  {
    category: "Concurrency",
    name: "Threads, executors and CompletableFuture",
    signature: "ExecutorService · Future · CompletableFuture",
    summary:
      "Create threads through an ExecutorService rather than raw Thread. submit returns a Future; CompletableFuture composes asynchronous steps. Shared mutable state needs synchronized, a lock or an atomic type.",
    example:
      "import java.util.concurrent.*;\n\nExecutorService pool = Executors.newFixedThreadPool(4);\nFuture<Integer> task = pool.submit(() -> 1 + 2);\nSystem.out.println(task.get());\npool.shutdown();\n\nCompletableFuture<String> result = CompletableFuture\n    .supplyAsync(() -> \"hello\")\n    .thenApply(String::toUpperCase);\nSystem.out.println(result.join());",
    notes: [
      "Always shut down an executor, or the JVM may keep running.",
      "`synchronized` locks an object; `volatile` guarantees visibility but not atomicity.",
      "java.util.concurrent.atomic provides lock-free counters and references.",
      "Never block a pool thread on another task in the same pool; it can deadlock.",
      "Virtual threads (Java 21) make blocking-style code cheap, but shared state rules still apply.",
    ],
  },
  {
    category: "Database",
    name: "JDBC: prepared statements and transactions",
    signature: "Connection · PreparedStatement · ResultSet",
    summary:
      "JDBC is the standard database API. Get a Connection, prepare a statement with ? placeholders, execute it, read a ResultSet. Set autoCommit false for an explicit transaction and commit or roll back.",
    example:
      "try (Connection conn = DriverManager.getConnection(url, user, pass)) {\n    conn.setAutoCommit(false);\n    try (PreparedStatement ps = conn.prepareStatement(\n            \"SELECT id, body FROM notes WHERE id > ?\")) {\n        ps.setLong(1, 10);\n        try (ResultSet rs = ps.executeQuery()) {\n            while (rs.next()) {\n                System.out.println(rs.getLong(\"id\") + \" \" + rs.getString(\"body\"));\n            }\n        }\n        conn.commit();\n    } catch (Exception e) {\n        conn.rollback();\n        throw e;\n    }\n}",
    notes: [
      "Always use PreparedStatement with ? placeholders; string concatenation enables SQL injection.",
      "A Connection is not thread-safe; take one from a pool per unit of work.",
      "Close ResultSet, Statement and Connection; try-with-resources does it in order.",
      "HikariCP is the standard connection pool; configure maximumPoolSize to the database limit.",
      "Batch inserts with addBatch/executeBatch instead of one round trip per row.",
    ],
  },
  {
    category: "Database",
    name: "JPA and Hibernate",
    signature: "@Entity · EntityManager · @Transactional",
    summary:
      "JPA maps classes to tables; Hibernate is the common implementation. An EntityManager (or Spring Data repository) persists and queries entities inside a transaction. JPQL queries entities, not tables, and lazy loading controls when related rows are fetched.",
    example:
      "@Entity\npublic class Note {\n    @Id @GeneratedValue\n    private Long id;\n    private String body;\n}\n\n@Transactional\npublic Note create(String body) {\n    Note note = new Note();\n    note.setBody(body);\n    em.persist(note);\n    return note;\n}\n\nList<Note> recent = em.createQuery(\n    \"select n from Note n where n.id > :id\", Note.class)\n    .setParameter(\"id\", 10L)\n    .getResultList();",
    notes: [
      "Lazy relationships trigger extra queries on access; N+1 queries are the usual performance bug.",
      "Use JOIN FETCH or entity graphs to load what a view needs.",
      "A transaction is the unit of work; entities outside it are detached.",
      "Prefer constructor projections or DTOs for read models instead of loading full entities.",
      "Schema generation is convenient in development; use Flyway or Liquibase migrations in production.",
    ],
  },
  {
    category: "Networking",
    name: "HttpClient and TCP sockets",
    signature: "java.net.http.HttpClient · Socket · ServerSocket",
    summary:
      "Modern Java ships java.net.http.HttpClient with timeouts, HTTP/2 and async requests. For raw networking, Socket and ServerSocket expose TCP streams. HTTP is the right default; sockets are for custom protocols.",
    example:
      "import java.net.http.*;\nimport java.net.URI;\nimport java.time.Duration;\n\nHttpClient client = HttpClient.newBuilder()\n    .connectTimeout(Duration.ofSeconds(5))\n    .build();\n\nHttpRequest request = HttpRequest.newBuilder(URI.create(\"https://example.com\"))\n    .timeout(Duration.ofSeconds(10))\n    .GET()\n    .build();\n\nHttpResponse<String> response = client.send(request, HttpResponse.BodyHandlers.ofString());\nSystem.out.println(response.statusCode());",
    notes: [
      "The client is reusable and thread-safe; create it once.",
      "`send` blocks; `sendAsync` returns CompletableFuture.",
      "Check statusCode before using the body; HttpRequest does not throw on 4xx/5xx.",
      "TCP is a byte stream with no message boundaries; frame your own messages.",
      "For servers use a framework (Spring Boot, Javalin, Jetty) rather than a hand-written accept loop.",
    ],
  },
  {
    category: "Language",
    name: "Lambdas, streams and functional style",
    signature: "x -> x * 2 · .stream() · .filter() · .collect()",
    summary:
      "A lambda implements a functional interface. Streams process collections through lazy intermediate operations and a terminal operation. They read well for transforms; use loops when the body is stateful or must break early.",
    example:
      "import java.util.*;\nimport java.util.stream.*;\n\nList<Long> items = List.of(3L, 1L, 2L, 4L);\nList<Long> evens = items.stream()\n    .filter(n -> n % 2 == 0)\n    .map(n -> n * n)\n    .collect(Collectors.toList());\n\nlong total = items.stream().mapToLong(Long::longValue).sum();\nMap<Boolean, List<Long>> groups = items.stream()\n    .collect(Collectors.partitioningBy(n -> n % 2 == 0));",
    notes: [
      "Streams are lazy until a terminal operation such as collect, sum or forEach.",
      "A stream can be consumed once; reuse the collection, not the stream.",
      "`parallelStream` uses the common fork-join pool; measure before assuming it is faster.",
      "Lambdas capture effectively-final locals only.",
      "Method references (String::toUpperCase) are shorter when the lambda just forwards.",
    ],
  },
  {
    category: "Testing",
    name: "JUnit 5 and Mockito",
    signature: "@Test · @ParameterizedTest · assertThrows · Mockito",
    summary:
      "JUnit 5 discovers @Test methods, supports parameterized tests and lifecycle hooks. Assertions cover equality, exceptions and timeouts. Mockito creates test doubles for interfaces so a unit test can isolate dependencies.",
    example:
      "import org.junit.jupiter.api.*;\nimport static org.junit.jupiter.api.Assertions.*;\n\nclass CalculatorTest {\n    @ParameterizedTest\n    @org.junit.jupiter.params.provider.CsvSource({\"2,2,4\", \"-1,1,0\"})\n    void adds(int a, int b, int expected) {\n        assertEquals(expected, a + b);\n    }\n\n    @Test\n    void rejectsNull() {\n        assertThrows(NullPointerException.class, () -> Objects.requireNonNull(null));\n    }\n}",
    notes: [
      "@BeforeEach runs before every test; @BeforeAll is static and runs once.",
      "Use assertAll to report several failures in one test.",
      "Mockito's when(...).thenReturn(...) stubs; verify(...) checks interactions.",
      "Prefer real objects and fakes over mocks where the dependency is fast and deterministic.",
      "Maven Surefire or Gradle's test task runs JUnit and reports failures in CI.",
    ],
  },
  {
    category: "Concepts",
    name: "Memory, garbage collection and references",
    signature: "new · GC · WeakReference · try-with-resources",
    summary:
      "Objects live on the heap and are reclaimed by the garbage collector when unreachable. Memory leaks are usually retained references: static collections, listeners and caches. Close native resources explicitly; the GC does not know about file handles or sockets.",
    example:
      "List<byte[]> cache = new ArrayList<>();\n// grows forever; a static collection is a common leak\n\nWeakReference<byte[]> weak = new WeakReference<>(new byte[1024]);\n\n// try-with-resources for anything holding a native handle\ntry (var stream = Files.newInputStream(path)) {\n    stream.readAllBytes();\n}",
    notes: [
      "The GC is generational; short-lived objects are cheap, long-lived promotion is not.",
      "`System.gc()` is a suggestion, not a command; never rely on it.",
      "Caches need eviction policies, not just a map.",
      "Listeners and thread-locals can retain objects far longer than intended.",
      "Use -Xmx to set the heap and -Xlog:gc to observe collections when diagnosing.",
    ],
  },
];
