import type { DocEntry } from "../types";

/**
 * Rust teaching entries: ownership, borrowing, Option/Result, traits,
 * iterators, async, databases, networking and cargo.
 */
export const RUST_DOCS: DocEntry[] = [
  {
    category: "Tooling",
    name: "Cargo: build, run, test, add",
    signature: "cargo new · cargo run · cargo test · cargo add",
    summary:
      "Cargo is the build system and package manager. A crate is a package with a Cargo.toml manifest. Dependencies are added with cargo add, built with cargo build, and tested with cargo test. Release builds are optimised; debug builds are fast to compile.",
    example:
      "cargo new app\ncd app\ncargo add serde --features derive\ncargo run\ncargo test\ncargo build --release\ncargo clippy -- -D warnings",
    notes: [
      "The studio emits a single main.rs that compiles with plain rustc, so no Cargo project is required for generated programs.",
      "Debug builds enable overflow checks and debug assertions; release builds disable them.",
      "Cargo.lock pins exact versions and belongs in version control for applications.",
      "cargo fmt and cargo clippy are the standard formatting and lint tools.",
      "Feature flags let a crate compile optional code; enable only what you use.",
    ],
  },
  {
    category: "Language",
    name: "Ownership, borrowing and moves",
    signature: "let x = value · &x · &mut x · clone()",
    summary:
      "Every value has one owner. Assigning or passing a non-Copy value moves ownership; the old binding can no longer be used. Borrowing with & gives a shared reference, &mut an exclusive one. At any time you may have many shared borrows or one mutable borrow, never both.",
    example:
      "let text = String::from(\"hello\");\nlet moved = text;\n// println!(\"{}\", text); // error: text was moved\n\nfn length(s: &str) -> usize { s.len() }\nprintln!(\"{}\", length(&moved));\n\nlet mut list = vec![1, 2];\nlet first = &list[0];\n// list.push(3); // error: mutable borrow while first is alive\nprintln!(\"{}\", first);",
    notes: [
      "Copy types (integers, floats, bool, char, tuples of Copy) are copied instead of moved.",
      "The borrow checker proves memory safety at compile time; there is no garbage collector.",
      "clone() makes an explicit deep copy and is the escape hatch when sharing is not possible.",
      "Returning a reference requires the input to outlive it, which is what lifetimes express.",
      "Interior mutability (Cell, RefCell, Mutex) moves the borrow check to runtime.",
    ],
  },
  {
    category: "Language",
    name: "Lifetimes",
    signature: "&'a str · fn f<'a>(x: &'a str) -> &'a str",
    summary:
      "A lifetime is a name for how long a borrow is valid. Most lifetimes are inferred; you write them when a function returns a reference and the compiler cannot tell which input it came from. Lifetimes never change runtime behaviour; they only describe it.",
    example:
      "fn longest<'a>(a: &'a str, b: &'a str) -> &'a str {\n    if a.len() >= b.len() { a } else { b }\n}\n\nstruct Parser<'a> {\n    input: &'a str,\n}\n\nimpl<'a> Parser<'a> {\n    fn rest(&self) -> &'a str { self.input }\n}",
    notes: [
      "`'static` means the reference lives for the whole program, as string literals do.",
      "A struct holding a reference needs a lifetime parameter.",
      "Do not add lifetimes to every function; start without them and let the compiler ask.",
      "Returning a reference to a local is always rejected, because the local dies at the end of the function.",
      "Lifetime elision rules cover the common single-input and method cases.",
    ],
  },
  {
    category: "Edge cases",
    name: "Option and Result",
    signature: "Option<T> · Result<T, E> · ? · match",
    summary:
      "Rust has no null. Option<T> is Some(value) or None. Result<T, E> is Ok(value) or Err(error). The ? operator returns early on Err or None, converting the error if a From implementation exists. Pattern matching forces you to handle every case.",
    example:
      "fn parse(text: &str) -> Result<i64, std::num::ParseIntError> {\n    let value: i64 = text.trim().parse()?;\n    Ok(value * 2)\n}\n\nlet maybe: Option<i32> = Some(3);\nif let Some(value) = maybe {\n    println!(\"{}\", value);\n}\n\nlet default = maybe.unwrap_or(0);\nlet mapped = maybe.map(|v| v + 1);",
    notes: [
      "unwrap() and expect() panic on None/Err; use them only when a failure is a bug.",
      "`?` works only in functions returning Option or Result (or a type implementing Try).",
      "`ok_or` converts Option to Result with a chosen error.",
      "`if let` and `while let` handle one pattern; `match` handles all of them.",
      "Result is not an exception: it is an ordinary enum returned by value.",
    ],
  },
  {
    category: "Edge cases",
    name: "Integer overflow and division by zero",
    signature: "wrapping_add · checked_add · saturating_add",
    summary:
      "In debug builds integer overflow panics; in release builds it wraps. Use checked_* for an Option, saturating_* to clamp, or wrapping_* when wrap is intended. Integer division by zero always panics, in both profiles.",
    example:
      "let max = i64::MAX;\nlet checked = max.checked_add(1);      // None\nlet saturated = max.saturating_add(1); // i64::MAX\nlet wrapped = max.wrapping_add(1);     // i64::MIN\n\nif divisor == 0 {\n    return Err(\"division by zero\".into());\n}\nlet q = numerator / divisor;",
    notes: [
      "The studio emits studio_div/studio_mod equivalents where needed so a Try node can catch a zero divisor.",
      "`i64` is the studio's numeric type; `usize` is for indices and lengths.",
      "Use `as` casts deliberately: a narrowing cast truncates silently.",
      "`f64` division by zero gives infinity or NaN, not a panic.",
      "Arithmetic on unsigned types wraps in release and panics in debug, like signed types.",
    ],
  },
  {
    category: "Edge cases",
    name: "String, &str and UTF-8 indexing",
    signature: "String · &str · .chars() · .bytes()",
    summary:
      "String owns a growable UTF-8 buffer; &str is a borrowed view. Indexing with [] is not allowed because a byte index might split a character. Iterate chars() for characters or bytes() for raw bytes, and use get() for a checked slice.",
    example:
      "let owned = String::from(\"héllo\");\nlet view: &str = &owned;\n\nprintln!(\"{}\", owned.len());          // bytes\nprintln!(\"{}\", owned.chars().count()); // characters\nfor ch in owned.chars() {\n    println!(\"{}\", ch);\n}\n\nlet slice = owned.get(0..1); // Option<&str>, may be None",
    notes: [
      "String concatenation with + consumes the left String; use format! or push_str to avoid that.",
      "&str parameters are more flexible than String parameters.",
      "Slicing a String by a byte range panics if it is not on a char boundary.",
      "`.to_uppercase()` handles Unicode; `.to_ascii_uppercase()` is byte-only.",
      "Use OsString/PathBuf for filesystem paths that may not be valid UTF-8.",
    ],
  },
  {
    category: "Data Structures",
    name: "Vec, HashMap and HashSet",
    signature: "Vec<T> · HashMap<K,V> · HashSet<T>",
    summary:
      "Vec is the growable array, HashMap the hash table and HashSet unique values. HashMap is not in the prelude, so import it. Entry API inserts or updates in one lookup.",
    example:
      "use std::collections::{HashMap, HashSet};\n\nlet mut items = vec![3, 1, 2];\nitems.push(4);\nitems.sort();\n\nlet mut counts: HashMap<String, i64> = HashMap::new();\n*counts.entry(\"a\".to_string()).or_insert(0) += 1;\n\nlet unique: HashSet<i64> = items.iter().copied().collect();",
    notes: [
      "HashMap iteration order is not stable and changes between runs.",
      "`get` returns Option<&V>; indexing with [] panics when the key is missing.",
      "Use `entry().or_insert_with(...)` to avoid a second lookup.",
      "VecDeque is the double-ended queue; BinaryHeap is a priority queue.",
      "Reserve capacity with Vec::with_capacity when the size is known.",
    ],
  },
  {
    category: "Language",
    name: "Iterators and closures",
    signature: ".iter() · .map() · .filter() · .collect()",
    summary:
      "Iterators are lazy chains over a sequence. map, filter and take build a pipeline that runs when a consumer such as collect, sum or for_each drives it. Closures capture by reference, by mutable reference or by value as needed.",
    example:
      "let items = vec![1, 2, 3, 4];\nlet doubled: Vec<i64> = items.iter().map(|n| n * 2).collect();\nlet total: i64 = items.iter().sum();\nlet evens: Vec<_> = items.iter().filter(|n| **n % 2 == 0).collect();\n\nlet threshold = 2;\nlet above = items.iter().filter(|n| **n > threshold).count();",
    notes: [
      "Iterator chains compile to efficient loops; there is no per-step allocation until collect.",
      "`.iter()` borrows, `.into_iter()` consumes, `.iter_mut()` borrows mutably.",
      "A closure that moves a captured value cannot be called twice unless the value is Copy.",
      "`collect()` needs a target type annotation or turbofish.",
      "Use `for` loops when the body has side effects or complex control flow.",
    ],
  },
  {
    category: "Language",
    name: "Traits and generics",
    signature: "trait Name { fn m(&self); } · impl · <T: Trait>",
    summary:
      "A trait is a shared behaviour contract. Implement it for your types, and use it as a generic bound or a trait object. Generics are monomorphised, so they cost nothing at runtime; trait objects (dyn) add dynamic dispatch.",
    example:
      "trait Summary {\n    fn summary(&self) -> String;\n}\n\nstruct Note { body: String }\nimpl Summary for Note {\n    fn summary(&self) -> String { self.body.clone() }\n}\n\nfn print_all<T: Summary>(items: &[T]) {\n    for item in items { println!(\"{}\", item.summary()); }\n}\n\nfn dynamic(items: &[Box<dyn Summary>]) {\n    for item in items { println!(\"{}\", item.summary()); }\n}",
    notes: [
      "Implementing Display and Debug gives you formatting and diagnostic output.",
      "Derive common traits with #[derive(Debug, Clone, PartialEq)].",
      "A trait must be in scope for its methods to be callable.",
      "`impl Trait` in argument position is shorthand for a generic parameter.",
      "Trait objects need a pointer (Box<dyn T>, &dyn T) because the size is unknown.",
    ],
  },
  {
    category: "Errors",
    name: "Custom errors and the ? operator",
    signature: "enum AppError · impl From · Box<dyn Error>",
    summary:
      "Define an enum for the ways an operation can fail, implement Display and Error, and let `?` convert lower-level errors through From. For applications, anyhow::Result and the anyhow! macro reduce boilerplate; for libraries, prefer precise enum errors.",
    example:
      "use std::fmt;\n\n#[derive(Debug)]\nenum AppError {\n    Missing(String),\n    Parse(std::num::ParseIntError),\n}\n\nimpl fmt::Display for AppError {\n    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {\n        match self {\n            AppError::Missing(k) => write!(f, \"missing {}\", k),\n            AppError::Parse(e) => write!(f, \"parse: {}\", e),\n        }\n    }\n}\n\nimpl From<std::num::ParseIntError> for AppError {\n    fn from(e: std::num::ParseIntError) -> Self { AppError::Parse(e) }\n}\n\nfn load(text: &str) -> Result<i64, AppError> {\n    Ok(text.parse::<i64>()?)\n}",
    notes: [
      "Implement std::error::Error for library errors so callers can box them.",
      "thiserror derives Display/Error/From for enum errors; anyhow is for application-level context.",
      "`?` on Option returns None early; mixing Option and Result needs ok_or or transpose.",
      "Panics are for bugs and unrecoverable states, not expected validation failures.",
      "The studio's Try node maps to catch_unwind around the body, so panics from Raise are caught.",
    ],
  },
  {
    category: "Concurrency",
    name: "Threads, Arc, Mutex and channels",
    signature: "std::thread::spawn · Arc<Mutex<T>> · mpsc",
    summary:
      "Rust threads are OS threads with compile-time data-race prevention. Share ownership across threads with Arc, and mutate shared state through a Mutex or RwLock. Channels (mpsc) pass messages and transfer ownership, which is often simpler.",
    example:
      "use std::sync::{Arc, Mutex};\nuse std::thread;\n\nlet counter = Arc::new(Mutex::new(0));\nlet mut handles = vec![];\nfor _ in 0..4 {\n    let counter = Arc::clone(&counter);\n    handles.push(thread::spawn(move || {\n        let mut value = counter.lock().unwrap();\n        *value += 1;\n    }));\n}\nfor handle in handles { handle.join().unwrap(); }\nprintln!(\"{}\", *counter.lock().unwrap());",
    notes: [
      "`move` closures take ownership of captured variables into the thread.",
      "A Mutex is poisoned if a thread panics while holding it; lock() returns a Result.",
      "std::sync::mpsc is multi-producer, single-consumer; crossbeam provides multi-consumer channels.",
      "Send and Sync are auto traits describing thread safety; the compiler enforces them.",
      "Prefer channels or scoped threads when shared mutation is not necessary.",
    ],
  },
  {
    category: "Concurrency",
    name: "Async with Tokio",
    signature: "async fn · .await · tokio::spawn · join!",
    summary:
      "async fn returns a Future that does nothing until awaited. Tokio is the common runtime: it polls futures, drives timers and I/O, and schedules tasks. Async is for many concurrent I/O operations, not for CPU-bound work on one thread.",
    example:
      "#[tokio::main]\nasync fn main() {\n    let (a, b) = tokio::join!(fetch(\"a\"), fetch(\"b\"));\n    println!(\"{} {}\", a, b);\n}\n\nasync fn fetch(name: &str) -> usize {\n    tokio::time::sleep(std::time::Duration::from_millis(10)).await;\n    name.len()\n}",
    notes: [
      "Never block inside async code; use tokio::task::spawn_blocking for blocking calls.",
      "Futures are lazy; creating one without awaiting or spawning it does nothing.",
      "tokio::spawn requires the future to be Send + 'static, so it cannot borrow locals.",
      "Cancellation is dropping the future; cleanup must be cancellation-safe.",
      "Use tokio::select! to race several futures and handle the first to finish.",
    ],
  },
  {
    category: "Database",
    name: "SQLx and rusqlite",
    signature: "PgPool · query! · transaction · Connection",
    summary:
      "SQLx is an async SQL toolkit with compile-time checked queries and connection pooling. rusqlite is a synchronous SQLite binding. Both use bound parameters and explicit transactions; never format values into SQL.",
    example:
      "// SQLx (PostgreSQL)\nlet pool = sqlx::PgPool::connect(&dsn).await?;\nlet rows = sqlx::query!(\"SELECT id, body FROM notes WHERE id > $1\", 10)\n    .fetch_all(&pool)\n    .await?;\n\nlet mut tx = pool.begin().await?;\nsqlx::query(\"UPDATE notes SET body = $1 WHERE id = $2\")\n    .bind(\"new\")\n    .bind(7)\n    .execute(&mut *tx)\n    .await?;\ntx.commit().await?;\n\n// rusqlite (SQLite)\nlet conn = rusqlite::Connection::open(\"app.db\")?;\nlet mut stmt = conn.prepare(\"SELECT body FROM notes WHERE id = ?1\")?;",
    notes: [
      "`query!` checks SQL against a live database schema at compile time; `query_as` maps rows to structs.",
      "A Pool is cheap to clone and should be created once per application.",
      "Transactions borrow the connection mutably; commit or roll back before reuse.",
      "SQLx supports Postgres, MySQL and SQLite; rusqlite is SQLite-only and synchronous.",
      "Configure pool size and acquire timeouts to match the database's limits.",
    ],
  },
  {
    category: "Networking",
    name: "reqwest: HTTP client",
    signature: "Client · .get() · .timeout() · .json()",
    summary:
      "reqwest is the async HTTP client built on hyper. Reuse one Client for connection pooling, set timeouts, check status with error_for_status, and deserialize JSON into typed structs with serde.",
    example:
      "let client = reqwest::Client::builder()\n    .timeout(std::time::Duration::from_secs(10))\n    .build()?;\n\nlet response = client.get(\"https://example.com/api\")\n    .header(\"Accept\", \"application/json\")\n    .send()\n    .await?\n    .error_for_status()?;\n\nlet data: serde_json::Value = response.json().await?;",
    notes: [
      "Build the Client once; creating one per request loses pooling and TLS session reuse.",
      "The default timeout is none, so set one explicitly.",
      "`error_for_status` turns 4xx/5xx into an error instead of a successful response.",
      "Use `.bytes_stream()` for large bodies instead of buffering everything.",
      "For blocking code use reqwest::blocking, but not inside an async runtime.",
    ],
  },
  {
    category: "Networking",
    name: "TCP streams and Axum servers",
    signature: "TcpStream · Axum Router · Listener",
    summary:
      "std::net::TcpStream and tokio::net::TcpStream expose a raw byte stream. Axum is a tower-based HTTP framework: build a Router, attach handlers, and serve it. Handlers extract typed path, query and JSON inputs.",
    example:
      "use axum::{routing::get, Router, Json};\nuse serde_json::json;\n\nlet app = Router::new().route(\"/health\", get(|| async {\n    Json(json!({\"ok\": true}))\n}));\n\nlet listener = tokio::net::TcpListener::bind(\"0.0.0.0:8080\").await?;\naxum::serve(listener, app).await?;",
    notes: [
      "TCP is a stream; frame messages with length prefixes or a codec such as tokio_util::codec.",
      "Reading a stream returns 0 bytes at end of stream, not an error.",
      "For HTTPS terminate TLS at a proxy or use rustls with axum-server.",
      "Axum handlers are async and return types implementing IntoResponse.",
      "Set request body limits and timeouts; frameworks do not protect you from slow clients by default.",
    ],
  },
  {
    category: "Testing",
    name: "Unit and integration tests",
    signature: "#[test] · assert_eq! · cargo test",
    summary:
      "Unit tests live beside the code in a #[cfg(test)] module; integration tests live in tests/ and use the crate as a library. cargo test runs both. Assertions are macros with helpful failure output; should_panic and Result-returning tests cover error paths.",
    example:
      "#[cfg(test)]\nmod tests {\n    use super::*;\n\n    #[test]\n    fn adds() {\n        assert_eq!(add(2, 2), 4);\n    }\n\n    #[test]\n    fn rejects_negative() {\n        assert!(parse(\"-1\").is_err());\n    }\n}",
    notes: [
      "`#[should_panic(expected = \"...\")]` asserts a panic and its message.",
      "A test can return Result<(), Box<dyn Error>> and use `?`.",
      "Integration tests cannot access private items; that is the point.",
      "Use `cargo test -- --nocapture` to see println! output.",
      "Property-based testing with proptest or quickcheck finds edge cases you did not enumerate.",
    ],
  },
  {
    category: "Serialization",
    name: "Serde: derive and JSON",
    signature: "Serialize · Deserialize · serde_json",
    summary:
      "Serde converts Rust data to and from many formats. Derive Serialize and Deserialize on your types, then use serde_json for JSON. Attributes rename fields, skip values and choose representations; unknown fields are ignored by default.",
    example:
      "use serde::{Deserialize, Serialize};\n\n#[derive(Debug, Serialize, Deserialize)]\nstruct Note {\n    id: i64,\n    body: String,\n}\n\nlet text = serde_json::to_string(&Note { id: 1, body: \"hi\".into() })?;\nlet note: Note = serde_json::from_str(&text)?;\n\n#[derive(Deserialize)]\n#[serde(deny_unknown_fields)]\nstruct Strict { id: i64 }",
    notes: [
      "`#[serde(rename_all = \"camelCase\")]` keeps Rust names while matching a JSON API.",
      "`#[serde(default)]` uses Default for missing fields; `skip_serializing_if` omits empties.",
      "Enums have several representations: externally tagged (default), internally tagged, adjacently tagged or untagged.",
      "Serialization errors are ordinary Result values; propagate with `?`.",
      "Use serde_yaml, toml or bincode with the same derives when the format changes.",
    ],
  },
  {
    category: "Concepts",
    name: "Smart pointers and interior mutability",
    signature: "Box<T> · Rc<T> · RefCell<T>",
    summary:
      "Box owns a heap value with a single owner. Rc shares ownership on one thread with reference counting; Arc is the thread-safe version. RefCell moves borrow checking to runtime, allowing mutation through a shared reference when you accept the risk of a panic.",
    example:
      "use std::rc::Rc;\nuse std::cell::RefCell;\n\nlet shared = Rc::new(RefCell::new(vec![1, 2]));\nlet clone = Rc::clone(&shared);\nclone.borrow_mut().push(3);\nprintln!(\"{:?}\", shared.borrow());\n\nlet boxed: Box<i64> = Box::new(42);",
    notes: [
      "Rc is not Send; use Arc across threads.",
      "Rc cycles leak memory; use Weak to break them.",
      "RefCell panics if you borrow mutably while another borrow is alive.",
      "Box<dyn Trait> stores a trait object with dynamic dispatch.",
      "Prefer plain ownership and borrowing; smart pointers are for specific shapes.",
    ],
  },
];
