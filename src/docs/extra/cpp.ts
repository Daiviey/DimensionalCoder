import type { DocEntry } from "../types";

/**
 * C++ teaching entries: value semantics, memory, the STL, exceptions,
 * concurrency, databases and networking, plus the traps that make C++
 * different from the managed languages.
 */
export const CPP_DOCS: DocEntry[] = [
  {
    category: "Tooling",
    name: "Compile, link and run",
    signature: "g++ -std=c++17 -Wall -Wextra main.cpp -o main",
    summary:
      "C++ is compiled to machine code in two stages: each translation unit becomes an object file, then the linker joins them with libraries. Name the standard, enable warnings, and link the libraries you use.",
    example:
      "g++ -std=c++17 -Wall -Wextra -O2 main.cpp -o main\n./main\n\n# With a library and its include path:\ng++ -std=c++17 main.cpp -lpqxx -lpq -o main",
    notes: [
      "Always compile with -Wall -Wextra; many bugs are warnings you did not ask to see.",
      "-O2 or -O3 enables optimisation only after the code is correct; debug with -g -O0 first.",
      "Use -fsanitize=address,undefined during development to catch memory errors and UB.",
      "A linker error means a symbol was declared but never defined, or the library is missing.",
      "C++20 adds concepts, ranges and modules; this studio targets C++17 for portability.",
    ],
  },
  {
    category: "Language",
    name: "Values, references and pointers",
    signature: "T value · T& ref · const T& · T* ptr",
    summary:
      "A value is copied. A reference is another name for an existing object and cannot be null. A pointer holds an address, may be null and must be checked before dereferencing. Pass large read-only objects by const reference and mutate through a non-const reference or pointer.",
    example:
      "void addOne(int& value) { value += 1; }\nvoid print(const std::string& text) { std::cout << text; }\n\nint n = 4;\naddOne(n);\nint* p = &n;\nif (p) std::cout << *p;\nint& alias = n;",
    notes: [
      "A reference must be initialised and cannot be reseated to another object.",
      "A const reference can bind to a temporary and extends its lifetime for the call.",
      "Returning a reference to a local variable creates a dangling reference.",
      "Prefer references to pointers when null is not a valid state, and smart pointers when ownership is involved.",
      "`auto` copies unless you write `auto&` or `const auto&`.",
    ],
  },
  {
    category: "Language",
    name: "RAII and smart pointers",
    signature: "std::unique_ptr<T> · std::shared_ptr<T> · destructor",
    summary:
      "RAII ties a resource's lifetime to an object's scope: the constructor acquires, the destructor releases. Smart pointers apply that to heap memory, so cleanup happens even when an exception unwinds the stack.",
    example:
      "#include <memory>\n\nauto owned = std::make_unique<int>(42);\nauto shared = std::make_shared<std::string>(\"hello\");\nauto copy = shared;  // reference count is now 2\n\n// owned and shared are freed automatically at the end of scope.",
    notes: [
      "unique_ptr is the default choice: one owner, zero overhead, movable but not copyable.",
      "shared_ptr is for genuinely shared ownership; cycles leak, so break them with weak_ptr.",
      "Never create two shared_ptrs from the same raw pointer.",
      "The studio's cleanup for a missing `finally` is a scope guard: a destructor runs on both paths.",
      "std::make_unique and std::make_shared are exception-safe and usually faster than `new`.",
    ],
  },
  {
    category: "Edge cases",
    name: "Integer overflow and unsigned wrap",
    signature: "INT_MAX + 1 · unsigned wraparound · <limits>",
    summary:
      "Signed overflow is undefined behaviour in C++: the optimiser may assume it never happens. Unsigned arithmetic wraps modulo 2^n, which is defined but often unintended. Use a wider type or check before operating.",
    example:
      "#include <limits>\n\nint big = std::numeric_limits<int>::max();\n// big + 1 is undefined behaviour\n\nunsigned small = 0;\nsmall - 1;  // wraps to 4294967295\n\nif (big > 0 && other > std::numeric_limits<int>::max() - big) {\n    // handle overflow before adding\n}",
    notes: [
      "Use `long long` (at least 64 bits) for values that can exceed two billion.",
      "Mixing signed and unsigned in a comparison converts the signed value to unsigned; a negative value becomes huge.",
      "The studio's assembly target has the same 64-bit wrap behaviour, but Python does not.",
      "Floating point has its own infinities and NaN; integer overflow does not produce them.",
    ],
  },
  {
    category: "Edge cases",
    name: "Division by zero and undefined behaviour",
    signature: "a / b · a % b · std::runtime_error",
    summary:
      "Integer division or modulo by zero is undefined behaviour in C++; the process usually crashes without an exception. The studio routes division through studio_div and studio_mod so a Try node can catch it, but hand-written code must check the divisor.",
    example:
      "if (divisor == 0) {\n    throw std::runtime_error(\"division by zero\");\n}\nauto q = numerator / divisor;\nauto r = numerator % divisor;\n\n// Floating point does not throw:\ndouble inf = 1.0 / 0.0;  // infinity",
    notes: [
      "Floating-point division by zero yields ±inf or NaN, not an exception.",
      "Modulo by zero crashes just like division by zero.",
      "The studio helpers throw std::runtime_error, which the generated try/catch can handle.",
      "Compilers may optimise assuming a divisor is non-zero; always guard in real code.",
    ],
  },
  {
    category: "Edge cases",
    name: "Dangling references and iterator invalidation",
    signature: "&local · vector::push_back · erase",
    summary:
      "A reference or iterator that outlives its container or scope points at freed memory. Vector growth reallocates its buffer, invalidating every pointer, reference and iterator into it. Erasing shifts the elements after the erased one.",
    example:
      "std::vector<int> items{1, 2, 3};\nint& first = items[0];\nitems.push_back(4);   // may reallocate; first may dangle\n\nfor (auto it = items.begin(); it != items.end(); ) {\n    if (*it == 2) it = items.erase(it);\n    else ++it;\n}",
    notes: [
      "Reserve capacity when you know the size to avoid reallocation.",
      "Use indices rather than iterators when the container may change.",
      "`erase` returns the next valid iterator; do not increment the old one.",
      "Returning a reference to a local, or to an element of a local container, is always a bug.",
      "std::string has the same invalidation rules as vector.",
    ],
  },
  {
    category: "Edge cases",
    name: "Object slicing and virtual destructors",
    signature: "Base b = derived · virtual ~Base()",
    summary:
      "Copying a derived object into a base-class value slices off the derived part. Polymorphism needs references or pointers. A base class destroyed through a base pointer needs a virtual destructor, or the derived destructor never runs.",
    example:
      "struct Base {\n    virtual ~Base() = default;\n    virtual std::string name() const { return \"base\"; }\n};\n\nstruct Derived : Base {\n    std::string name() const override { return \"derived\"; }\n};\n\nDerived d;\nBase& ref = d;          // polymorphic\nBase sliced = d;        // loses Derived's data",
    notes: [
      "Use `override` so a signature mismatch is a compile error rather than silent non-override.",
      "Pass polymorphic objects by reference or smart pointer, never by value.",
      "A class with virtual functions should have a virtual destructor if it can be deleted polymorphically.",
      "Prefer composition over inheritance when the relationship is not truly is-a.",
    ],
  },
  {
    category: "Strings",
    name: "std::string: find, substr and conversion",
    signature: ".size() · .find() · .substr() · std::stoi · std::to_string",
    summary:
      "std::string owns its bytes and supports comparison, concatenation and search. find returns std::string::npos when absent. substr takes a position and a length, not an end index. Use std::stoi and std::to_string for number conversion.",
    example:
      "#include <string>\n\nstd::string text = \"key=value\";\nauto pos = text.find('=');\nif (pos != std::string::npos) {\n    auto key = text.substr(0, pos);\n    auto value = text.substr(pos + 1);\n    std::cout << key << \" -> \" << value;\n}\nint n = std::stoi(\"42\");\nstd::string s = std::to_string(n);",
    notes: [
      "std::stoi throws std::invalid_argument or std::out_of_range; catch or validate first.",
      "A char* literal is not a std::string; wrap it as std::string(\"text\") before using +, == or .find.",
      "`text[i]` is unchecked; `.at(i)` throws std::out_of_range.",
      "Use std::string_view for read-only parameters to avoid copies, but never store one beyond the source's lifetime.",
      "Strings are byte sequences; UTF-8 indexing is by byte, not by character.",
    ],
  },
  {
    category: "Data Structures",
    name: "STL containers and complexity",
    signature: "vector · map · unordered_map · set · deque",
    summary:
      "Choose a container by the operations you need: vector for contiguous storage and fast iteration, map for sorted keys, unordered_map for average O(1) lookup, set for unique sorted values, deque for fast push at both ends.",
    example:
      "#include <vector>\n#include <map>\n#include <unordered_map>\n\nstd::vector<int> items{3, 1, 2};\nstd::map<std::string, int> ordered;\nstd::unordered_map<std::string, int> lookup;\nordered[\"a\"] = 1;\nlookup[\"a\"] = 1;\nitems.push_back(4);",
    notes: [
      "`map` is a balanced tree: O(log n) operations and sorted iteration.",
      "`unordered_map` is a hash table: average O(1), no order, and worst-case O(n) under attack or bad hashing.",
      "`vector` push_back is amortised O(1); insertion in the middle is O(n).",
      "Reserve vector capacity up front when the size is known.",
      "Use `emplace_back` to construct in place and avoid a temporary.",
    ],
  },
  {
    category: "Data Structures",
    name: "Iterators and algorithms",
    signature: "std::sort · std::find · std::accumulate · ranges",
    summary:
      "The STL separates containers from algorithms through iterators. Algorithms take a half-open range [begin, end) and are usually clearer and faster than hand-written loops. C++20 ranges make the same calls composable.",
    example:
      "#include <algorithm>\n#include <numeric>\n\nstd::sort(items.begin(), items.end());\nauto it = std::find(items.begin(), items.end(), 2);\nint total = std::accumulate(items.begin(), items.end(), 0);\nbool has = std::any_of(items.begin(), items.end(), [](int n) { return n > 3; });",
    notes: [
      "Ranges are half-open: end points one past the last element, so `end - begin` is the size.",
      "`std::sort` is not stable; use `std::stable_sort` when equal elements must keep their order.",
      "Algorithms that remove elements (`std::remove`) only move them; pair with `erase` (erase-remove idiom).",
      "A lambda capturing by reference must not outlive the referenced variables.",
      "`<numeric>` holds accumulate, iota and reduce.",
    ],
  },
  {
    category: "Functions",
    name: "Templates, overloads and lambdas",
    signature: "template<class T> · auto f(T x) · [capture](args){ }",
    summary:
      "Templates generate code for each type, giving type-safe generics with no runtime cost. Overloads pick a function by argument types. Lambdas are inline function objects with an explicit capture list.",
    example:
      "template <class T>\nT twice(T value) { return value + value; }\n\nauto square = [](int x) { return x * x; };\nint total = 0;\nauto add = [&total](int x) { total += x; };\nadd(square(3));\n\nstd::cout << twice(21) << twice(std::string(\"ab\"));",
    notes: [
      "Template errors are reported at instantiation and can be long; keep constraints simple.",
      "`[&]` captures everything by reference, `[=]` by value; prefer naming captures explicitly.",
      "A lambda that captures by reference cannot be returned safely.",
      "Function templates must usually be defined in a header so every translation unit can instantiate them.",
      "`std::function` erases the type at a small runtime cost; templates avoid it.",
    ],
  },
  {
    category: "Errors",
    name: "Exceptions and cleanup without finally",
    signature: "try { } catch (const std::exception& e) { }",
    summary:
      "C++ has exceptions but no finally keyword. Cleanup is done by destructors: local objects unwind automatically, which is the RAII guarantee. Catch by const reference and rethrow with `throw;` when you cannot handle the error.",
    example:
      "#include <stdexcept>\n\ntry {\n    if (value < 0) throw std::invalid_argument(\"negative\");\n    work();\n} catch (const std::invalid_argument& err) {\n    std::cerr << err.what();\n} catch (const std::exception& err) {\n    std::cerr << \"unexpected: \" << err.what();\n    throw;\n}",
    notes: [
      "Catch by const reference; catching by value slices derived exceptions.",
      "`throw;` rethrows the current exception; `throw err;` copies and loses the original type.",
      "Destructors must not throw during stack unwinding; mark them noexcept.",
      "A scope guard runs arbitrary cleanup on exit: the studio emits studio_finally_guard for finally.",
      "`std::exception` has no cause chain; wrap the message if you need context.",
    ],
  },
  {
    category: "Concurrency",
    name: "Threads, mutexes and atomics",
    signature: "std::thread · std::mutex · std::lock_guard · std::atomic",
    summary:
      "C++ threads run truly in parallel. Shared mutable data needs a mutex or an atomic. Join or detach every thread before its destructor runs, and prefer RAII locks so an exception cannot leave a mutex locked.",
    example:
      "#include <thread>\n#include <mutex>\n#include <atomic>\n\nstd::mutex gate;\nstd::atomic<int> counter{0};\n\nauto worker = [&] {\n    for (int i = 0; i < 1000; ++i) counter.fetch_add(1);\n    std::lock_guard<std::mutex> lock(gate);\n    std::cout << \"done\\n\";\n};\nstd::thread a(worker), b(worker);\na.join();\nb.join();",
    notes: [
      "Two threads writing the same non-atomic variable is a data race and undefined behaviour.",
      "lock_guard locks in the constructor and unlocks in the destructor; unique_lock can unlock early.",
      "Lock multiple mutexes with std::scoped_lock to avoid deadlock from inconsistent order.",
      "Atomics guarantee indivisible operations, not that a whole sequence is atomic.",
      "A condition_variable waits for a predicate and must be used with a mutex.",
    ],
  },
  {
    category: "Database",
    name: "PostgreSQL with libpqxx",
    signature: "pqxx::connection · pqxx::work · exec_params",
    summary:
      "libpqxx is the C++ client for PostgreSQL. A work object is a transaction: commit() saves, abort() or destruction rolls back. Use exec_params with placeholders ($1, $2) so values are never spliced into SQL.",
    example:
      "#include <pqxx/pqxx>\n\npqxx::connection conn(\"postgresql://user:pass@localhost/db\");\npqxx::work tx(conn);\nauto rows = tx.exec_params(\n    \"SELECT id, body FROM notes WHERE body = $1\",\n    std::string(\"hello\"));\nfor (const auto& row : rows) {\n    std::cout << row[0].as<long>() << row[1].as<std::string>();\n}\ntx.commit();",
    notes: [
      "One connection is not thread-safe; use a connection pool for concurrent requests.",
      "Placeholders are numbered ($1, $2) and typed by the value you pass.",
      "Keep transactions short; a long transaction holds locks and blocks vacuum.",
      "Check errors by catching pqxx::sql_error and roll back explicitly where needed.",
      "Use COPY for bulk loads; row-by-row inserts are orders of magnitude slower.",
    ],
  },
  {
    category: "Database",
    name: "SQLite with the C API or a wrapper",
    signature: "sqlite3_open · sqlite3_prepare_v2 · bind · step",
    summary:
      "SQLite is an embedded file database with no server. The C API prepares a statement, binds parameters, steps through rows and finalizes. Wrappers such as SQLiteCpp or sqlite_orm make this RAII-friendly.",
    example:
      "sqlite3* db = nullptr;\nsqlite3_open(\"app.db\", &db);\nsqlite3_stmt* stmt = nullptr;\nsqlite3_prepare_v2(db, \"SELECT body FROM notes WHERE id = ?\", -1, &stmt, nullptr);\nsqlite3_bind_int(stmt, 1, 7);\nwhile (sqlite3_step(stmt) == SQLITE_ROW) {\n    auto text = reinterpret_cast<const char*>(sqlite3_column_text(stmt, 0));\n}\nsqlite3_finalize(stmt);\nsqlite3_close(db);",
    notes: [
      "Bind every parameter; sqlite3_mprintf with %q is not a substitute for parameters.",
      "SQLite allows one writer at a time; use WAL mode for concurrent readers.",
      "Always check the return code of every call; the C API reports errors rather than throwing.",
      "Finalize statements even on the error path, or you leak resources.",
      "For production C++, prefer a RAII wrapper over raw handles.",
    ],
  },
  {
    category: "Networking",
    name: "TCP sockets and HTTP clients",
    signature: "socket · connect · send · recv · cURL · Boost.Asio",
    summary:
      "POSIX sockets are the primitive: create, connect, send and receive bytes. TCP is a stream with no message boundaries. For HTTP use libcurl, and for high-performance async I/O use Boost.Asio or standalone Asio.",
    example:
      "#include <sys/socket.h>\n#include <arpa/inet.h>\n#include <unistd.h>\n\nint fd = socket(AF_INET, SOCK_STREAM, 0);\nsockaddr_in addr{};\naddr.sin_family = AF_INET;\naddr.sin_port = htons(80);\ninet_pton(AF_INET, \"93.184.216.34\", &addr.sin_addr);\nconnect(fd, reinterpret_cast<sockaddr*>(&addr), sizeof(addr));\nsend(fd, request.data(), request.size(), 0);\n// loop recv until it returns 0\nclose(fd);",
    notes: [
      "On Windows the same calls need Winsock initialisation and different headers; prefer a portable library.",
      "recv can return fewer bytes than requested; loop and frame messages yourself.",
      "Set SO_RCVTIMEO or use non-blocking sockets plus a poll loop so a dead peer cannot hang you.",
      "libcurl handles TLS, redirects, proxies and timeouts for HTTP; do not hand-roll those.",
      "Boost.Asio's io_context runs asynchronous handlers, usually on one or more threads.",
    ],
  },
  {
    category: "Testing",
    name: "GoogleTest and Catch2",
    signature: "TEST(Suite, Name) · REQUIRE(expr)",
    summary:
      "Both frameworks discover tests, print rich failure messages and integrate with CTest. Prefer small deterministic tests, and use fixtures for shared setup. GoogleTest uses TEST and EXPECT_*; Catch2 uses TEST_CASE and REQUIRE.",
    example:
      "// GoogleTest\nTEST(Adder, HandlesPositives) {\n    EXPECT_EQ(4, add(2, 2));\n    EXPECT_THROW(add(-1, 0), std::invalid_argument);\n}\n\n// Catch2\nTEST_CASE(\"adder handles positives\") {\n    REQUIRE(add(2, 2) == 4);\n}",
    notes: [
      "EXPECT_* continues after failure; ASSERT_* stops the test.",
      "Link GoogleTest with gtest_main to get a main(), or write your own.",
      "Catch2 v3 is split into headers and a compiled library; v2 was header-only.",
      "Register tests with CTest so `ctest` runs them in CI.",
      "Test the public interface; do not assert on private implementation details.",
    ],
  },
  {
    category: "Concepts",
    name: "Stack, heap and object lifetime",
    signature: "automatic storage · new/delete · make_unique",
    summary:
      "Local variables live on the stack and die at the end of scope. Heap objects live until deleted. Modern C++ avoids raw new/delete: containers and smart pointers own heap memory and release it deterministically.",
    example:
      "{\n    std::string local = \"stack\";        // destroyed at }\n    auto heap = std::make_unique<int>(7); // deleted at }\n}\n\n// Never:\n// int* p = new int(7); // who deletes it?",
    notes: [
      "Stack allocation is fast but limited; large arrays belong on the heap or in a vector.",
      "Each new needs exactly one delete, and array new needs delete[].",
      "Move semantics transfer ownership without copying; use std::move on values you no longer need.",
      "The address of a stack object is valid only while its scope is alive.",
      "Memory leaks are invisible until the process runs out; use sanitizers to find them.",
    ],
  },
  {
    category: "Concepts",
    name: "Headers, the ODR and build units",
    signature: "#include · #pragma once · translation unit",
    summary:
      "Each .cpp file is compiled separately with the headers it includes. Declarations go in headers, definitions in one .cpp. The One Definition Rule says a non-inline function may be defined only once across the program.",
    example:
      "// math.hpp\n#pragma once\nint add(int a, int b);\n\n// math.cpp\n#include \"math.hpp\"\nint add(int a, int b) { return a + b; }\n\n// main.cpp\n#include \"math.hpp\"\nint main() { return add(1, 2); }",
    notes: [
      "#pragma once is widely supported; include guards are the portable classic.",
      "Defining a function in a header included twice causes a multiple-definition linker error unless it is inline or a template.",
      "Forward declarations reduce compile times and break circular includes.",
      "Use an include-what-you-use discipline; transitive includes change without warning.",
      "CMake models targets and dependencies; raw g++ commands do not scale.",
    ],
  },
];
