import type { DocEntry } from "../types";

/**
 * Python teaching entries. These supplement the compact language reference in
 * api.ts: concepts, edge cases, ecosystem tools, database use and networking.
 */
export const PYTHON_DOCS: DocEntry[] = [
  {
    category: "Tooling",
    name: "Virtual environments and pip",
    signature: "python -m venv .venv · pip install package",
    summary:
      "A virtual environment is a private folder of packages for one project. Create it once, activate it in each shell, then install dependencies into it so projects cannot break each other.",
    example:
      "python -m venv .venv\n# Windows\n.venv\\Scripts\\activate\n# macOS / Linux\nsource .venv/bin/activate\npip install requests\npip freeze > requirements.txt",
    notes: [
      "Never install project packages into the system interpreter; the next project will inherit them.",
      "Commit requirements.txt or pyproject.toml, not the .venv folder.",
      "pip install -r requirements.txt reproduces an environment; pin versions for applications.",
      "Use `python -m pip` when several interpreters are installed so pip belongs to the interpreter you mean.",
    ],
  },
  {
    category: "Language",
    name: "Operators and precedence",
    signature: "+ - * / // % ** · and or not · == != < >",
    summary:
      "Python follows standard arithmetic precedence: ** binds tightest, then unary minus, then * / // %, then + -. Comparisons chain (`0 < x < 10`), and `and` binds tighter than `or`. Parenthesise anything whose meaning is not obvious.",
    example:
      "total = 2 + 3 * 4        # 14\npower = 2 ** 3 ** 2      # 512, right-associative\nchained = 0 <= score < 100\nratio = (a + b) / (c - d)",
    notes: [
      "`//` is floor division: 7 // 2 is 3 and -7 // 2 is -4 (rounds toward negative infinity).",
      "`%` has the sign of the divisor in Python: -7 % 3 is 2, unlike C where it is -1.",
      "`/` always produces a float, even for two integers.",
      "`**` is right-associative, so `2 ** 3 ** 2` means `2 ** (3 ** 2)`.",
      "There is no `++` or `--`; write `x += 1`.",
    ],
  },
  {
    category: "Edge cases",
    name: "Integer division and modulo",
    signature: "a // b · a % b · divmod(a, b)",
    summary:
      "Python's floor division rounds toward negative infinity, and modulo follows the divisor's sign. divmod returns both at once. This differs from C, C++, Java, C# and Go, which truncate toward zero and give the remainder the dividend's sign.",
    example:
      "print(7 // 2, 7 % 2)      # 3 1\nprint(-7 // 2, -7 % 2)    # -4 1\nprint(divmod(-7, 2))       # (-4, 1)\nq, r = divmod(n, d)",
    notes: [
      "Division or modulo by zero raises ZeroDivisionError, which a Try node can catch.",
      "Use `divmod` when you need both quotient and remainder; it is one operation.",
      "Converting a negative float to int truncates toward zero, while `//` floors: int(-1.5) is -1, -1.5 // 1 is -2.0.",
      "For cyclic indices use `(i % n + n) % n` if you need a non-negative result in other languages; Python already returns non-negative when n is positive.",
    ],
  },
  {
    category: "Edge cases",
    name: "Floating point and money",
    signature: "float · round(x, n) · math.isclose · decimal.Decimal",
    summary:
      "Binary floats cannot represent most decimal fractions exactly, so 0.1 + 0.2 is not 0.3. Compare with math.isclose or a tolerance, and use integer cents or decimal.Decimal for money.",
    example:
      "import math\nfrom decimal import Decimal\n\nprint(0.1 + 0.2)                       # 0.30000000000000004\nprint(math.isclose(0.1 + 0.2, 0.3))    # True\nprice = Decimal(\"19.99\") * 3           # exact decimal math",
    notes: [
      "round() uses banker's rounding: round(2.5) is 2 and round(3.5) is 4.",
      "NaN is not equal to itself; test with math.isnan(x).",
      "Never use `==` on computed floats; use a tolerance relative to magnitude.",
      "Float has about 15-17 significant decimal digits; huge integers converted to float lose precision.",
      "Decimal is slower than float; use it where exact decimal behaviour is required, not everywhere.",
    ],
  },
  {
    category: "Edge cases",
    name: "Truthiness and identity",
    signature: "if value: · x is None · x == y",
    summary:
      "Every value has a truth value: 0, 0.0, \"\", [], {}, set(), None and False are false; everything else is true. Use `is None` for the singleton None and `==` for value equality.",
    example:
      "if not items:\n    print(\"empty\")\n\nif value is None:\n    print(\"missing\")\n\n# Never do this:\n# if value == None:",
    notes: [
      "`is` compares object identity, not value. Small integers and interned strings may happen to be identical, which makes identity tests flaky.",
      "Only use `is` with None, True, False and sentinels you created.",
      "`bool([])` is False, so `if not items` is clearer than `if len(items) == 0`.",
      "A class can define __bool__ or __len__ to control truthiness.",
    ],
  },
  {
    category: "Edge cases",
    name: "Mutable default arguments",
    signature: "def f(items=None):",
    summary:
      "Default values are evaluated once when the function is defined, so a list or dict default is shared across every call. Use None as the default and create the container inside the body.",
    example:
      "def add(item, bucket=None):\n    if bucket is None:\n        bucket = []\n    bucket.append(item)\n    return bucket\n\nprint(add(1))  # [1]\nprint(add(2))  # [2], not [1, 2]",
    notes: [
      "The same trap applies to sets, dicts and any mutable object used as a default.",
      "A default tuple or string is safe because it is immutable.",
      "Dataclasses use `field(default_factory=list)` for the same reason.",
    ],
  },
  {
    category: "Edge cases",
    name: "Aliasing, shallow and deep copy",
    signature: "b = a · b = a.copy() · copy.deepcopy(a)",
    summary:
      "Assignment binds a new name to the same object; it does not copy. A shallow copy duplicates the outer container but shares nested objects, while deepcopy recursively copies everything.",
    example:
      "import copy\n\na = [[1, 2], [3, 4]]\nb = a              # same list\nc = a.copy()       # new outer list, shared inner lists\nd = copy.deepcopy(a)\n\na[0].append(99)\nprint(b, c, d)",
    notes: [
      "Function arguments are passed by object reference; mutating a list parameter is visible to the caller.",
      "Immutable values (int, str, tuple of immutables) can be shared safely.",
      "Deepcopy handles cycles and custom classes but is slower and can copy more than intended.",
      "For large NumPy arrays, slicing returns a view; use .copy() for independence.",
    ],
  },
  {
    category: "Edge cases",
    name: "Unbounded integers",
    signature: "int — arbitrary precision",
    summary:
      "Python integers grow as needed, so they never overflow. That is convenient but can hide algorithm costs: multiplying huge integers is not constant time, and converting a giant int to text can be slow.",
    example:
      "big = 2 ** 200\nprint(big + 1)\nprint(big.bit_length())\n\n# Other languages overflow here:\n# 2 ** 63 wraps or raises",
    notes: [
      "Very large integers still allocate memory; a runaway loop can exhaust it.",
      "`sys.set_int_max_str_digits` limits int-to-string conversion in newer Python for safety.",
      "Use the array or numpy modules for dense numeric data; a list of ints is memory-heavy.",
    ],
  },
  {
    category: "Strings",
    name: "Formatting with f-strings",
    signature: 'f"{value:.2f}" · str.format · %',
    summary:
      "f-strings embed expressions directly and are the modern default. Format specifiers control width, precision, alignment and number bases; str.format is equivalent when the template is data.",
    example:
      "name = \"Ada\"\nscore = 91.5678\nprint(f\"{name:>10} scored {score:.1f}%\")\nprint(f\"{255:#x} {255:08b}\")\nprint(\"{0} {1}\".format(name, score))\nprint(\"%s: %.2f\" % (name, score))",
    notes: [
      "Expression results are converted with str(), so objects need __str__ for readable output.",
      "Use `!r` to call repr() instead: f\"{value!r}\".",
      "Format specs use `[[fill]align][width][,][.precision][type]`; `,` groups thousands.",
      "Nested braces are escaped as `{{` and `}}`.",
      "Never build SQL with f-strings; use parameters.",
    ],
  },
  {
    category: "Strings",
    name: "Slicing and indexing",
    signature: "s[start:stop:step] · s[-1] · s[::-1]",
    summary:
      "A slice is a new string: start is inclusive, stop exclusive, and a negative index counts from the end. Omitting a bound means the beginning or end. The step can be negative to reverse.",
    example:
      "s = \"dimensional\"\nprint(s[0], s[-1])      # d l\nprint(s[2:6])           # mens\nprint(s[:4], s[4:])     # dime nsional\nprint(s[::-1])           # lanoisnemid\nprint(s[::2])            # dmninl",
    notes: [
      "Slices never raise for out-of-range bounds; they clamp.",
      "Indexing with [] raises IndexError for a bad single index.",
      "Assigning to a slice mutates a list: items[1:3] = [9].",
      "Strings are immutable, so slicing produces a copy unless the whole string is requested.",
    ],
  },
  {
    category: "Strings",
    name: "Unicode, encoding and bytes",
    signature: "str · .encode(\"utf-8\") · bytes · .decode(\"utf-8\")",
    summary:
      "str is a sequence of Unicode code points; bytes is a sequence of raw octets. File and network boundaries use bytes, so encode on the way out and decode on the way in, always naming UTF-8 explicitly.",
    example:
      "text = \"café\"\nraw = text.encode(\"utf-8\")\nprint(raw, len(raw))        # b'caf\\xc3\\xa9' 5\nprint(raw.decode(\"utf-8\"))\nprint(len(text))            # 4 code points",
    notes: [
      "len(str) counts code points, not user-perceived characters; an emoji with modifiers can be several.",
      "Opening a file in text mode uses a platform encoding unless you pass encoding=\"utf-8\".",
      "Decoding invalid bytes raises UnicodeDecodeError; use errors=\"replace\" only when lossy output is acceptable.",
      "Do not slice UTF-8 bytes by character offsets; slice the decoded str.",
    ],
  },
  {
    category: "Data Structures",
    name: "Dictionaries",
    signature: "d = {key: value} · d.get · d.items · d.setdefault",
    summary:
      "A dict maps hashable keys to values with expected O(1) lookup. Iteration preserves insertion order. Use get or setdefault for optional keys, and items() to walk pairs.",
    example:
      "counts = {}\nfor word in [\"a\", \"b\", \"a\"]:\n    counts[word] = counts.get(word, 0) + 1\n\ncounts.setdefault(\"c\", 0)\nfor key, value in counts.items():\n    print(key, value)\nprint(counts.pop(\"c\", None))",
    notes: [
      "d[key] raises KeyError when missing; d.get(key) returns None or a supplied default.",
      "Keys must be hashable: tuples and frozen strings are fine, lists and dicts are not.",
      "`in` tests keys, not values.",
      "Use collections.Counter for counting, defaultdict for auto-initialised defaults.",
      "Never mutate a dict while iterating it; iterate list(d.items()) or build a new dict.",
    ],
  },
  {
    category: "Data Structures",
    name: "Sets",
    signature: "set() · {1, 2} · | & - ^ · in",
    summary:
      "A set stores unique hashable values with fast membership tests and mathematical operations: union, intersection, difference and symmetric difference. Use sets to deduplicate and to test overlap.",
    example:
      "a = {1, 2, 3}\nb = {3, 4}\nprint(a | b)   # union\nprint(a & b)   # intersection\nprint(a - b)   # difference\nprint(3 in a)  # membership\n\nunique = list(set(items))",
    notes: [
      "`{}` is an empty dict; use set() for an empty set.",
      "Sets are unordered: never rely on iteration order for output.",
      "Only hashable values can be members; use a frozenset for a set key.",
      "Deduplicating with a set loses order; use dict.fromkeys(items) to keep it.",
    ],
  },
  {
    category: "Data Structures",
    name: "Tuples and unpacking",
    signature: "(a, b) · a, b = b, a · *rest",
    summary:
      "A tuple is an immutable, fixed-length sequence. Unpacking assigns elements to names and swaps values without a temporary. A starred target collects the rest into a list.",
    example:
      "point = (3, 4)\nx, y = point\nx, y = y, x\nfirst, *middle, last = [1, 2, 3, 4]\nprint(first, middle, last)  # 1 [2, 3] 4\n\nfor index, value in enumerate(items):\n    print(index, value)",
    notes: [
      "A one-element tuple needs a trailing comma: (1,).",
      "Tuples are hashable only if all their elements are.",
      "Unpacking requires the exact length unless a starred target is present.",
      "Named tuples and dataclasses give tuples readable field names.",
    ],
  },
  {
    category: "Data Structures",
    name: "Comprehensions",
    signature: "[expr for x in xs if cond] · {k: v for …}",
    summary:
      "A comprehension builds a list, set or dict in one expression. It is faster and clearer than append in a loop for simple transforms; use a plain loop when the body has side effects or several steps.",
    example:
      "squares = [n * n for n in range(10) if n % 2 == 0]\nlookup = {name: len(name) for name in [\"a\", \"bb\"]}\nunique = {c.lower() for c in \"Hello\"}\n\nmatrix = [[r * c for c in range(3)] for r in range(3)]",
    notes: [
      "Nested comprehensions read left to right; the outer loop comes first.",
      "A generator expression `(x for x in xs)` is lazy and avoids building a list.",
      "Do not use a comprehension only for side effects; that is what for loops are for.",
      "Very deep nesting hurts readability; name an inner function instead.",
    ],
  },
  {
    category: "Functions",
    name: "Parameters: defaults, *args, **kwargs",
    signature: "def f(a, b=1, *args, key=None, **kwargs)",
    summary:
      "Parameters can have defaults, accept extra positional arguments with *args and extra keyword arguments with **kwargs. A bare * marks the following parameters as keyword-only.",
    example:
      "def report(title, *rows, sep=\"-\", **meta):\n    print(title)\n    for row in rows:\n        print(row)\n    for key, value in meta.items():\n        print(key, value)\n\nreport(\"sales\", \"a\", \"b\", sep=\"=\", region=\"eu\")",
    notes: [
      "Positional arguments must come before keyword arguments at the call site.",
      "Mutable defaults are shared; use None and create inside (see the edge-case entry).",
      "`*args` is a tuple and `**kwargs` is a dict, so iterate them like containers.",
      "Calling `f(*items)` and `f(**mapping)` unpacks arguments from containers.",
      "Keyword-only parameters prevent accidental positional misuse.",
    ],
  },
  {
    category: "Functions",
    name: "Closures and late binding",
    signature: "def outer(): def inner(): …",
    summary:
      "An inner function closes over names from the enclosing scope. The closure captures the variable, not its value at definition time, so loops can surprise you. Use a default argument or functools.partial to bind a value now.",
    example:
      "def make_adder(n):\n    def add(x):\n        return x + n\n    return add\n\nfns = [lambda x, i=i: x + i for i in range(3)]\nprint([f(10) for f in fns])  # [10, 11, 12]\n\nadd5 = make_adder(5)\nprint(add5(2))",
    notes: [
      "Assigning to a closed-over name needs `nonlocal`; otherwise Python creates a local.",
      "A closure keeps referenced objects alive, which can retain more memory than expected.",
      "functools.partial is clearer than a lambda default when binding arguments.",
    ],
  },
  {
    category: "Functions",
    name: "Decorators",
    signature: "@decorator · functools.wraps",
    summary:
      "A decorator is a function that takes a function and returns a replacement. Use functools.wraps to preserve the wrapped function's name and docstring. Decorators are how logging, caching, timing and authentication are attached without editing the body.",
    example:
      "import functools\n\ndef timed(fn):\n    @functools.wraps(fn)\n    def wrapper(*args, **kwargs):\n        print(\"calling\", fn.__name__)\n        return fn(*args, **kwargs)\n    return wrapper\n\n@timed\ndef square(x):\n    return x * x\n\nprint(square(4))",
    notes: [
      "Without functools.wraps, introspection and documentation see the wrapper's name.",
      "Decorators run once at definition time; a decorator with arguments needs a factory.",
      "functools.lru_cache caches results and requires hashable arguments.",
      "Stacked decorators apply bottom-up.",
    ],
  },
  {
    category: "Errors",
    name: "Custom exceptions and chaining",
    signature: "class MyError(Exception) · raise … from err",
    summary:
      "Define an exception class to give callers something specific to catch. Raise it with `from` to preserve the original cause, and catch the narrowest type you can actually handle.",
    example:
      "class ConfigError(Exception):\n    pass\n\ndef load(path):\n    try:\n        return open(path).read()\n    except OSError as err:\n        raise ConfigError(f\"cannot read {path}\") from err\n\ntry:\n    load(\"missing.toml\")\nexcept ConfigError as err:\n    print(err, \"caused by\", err.__cause__)",
    notes: [
      "Bare `except:` also catches KeyboardInterrupt and SystemExit; catch Exception instead.",
      "`raise` with no argument re-raises the current exception, preserving the traceback.",
      "Use `finally` or a context manager for cleanup; it runs on success, error and return.",
      "Exception messages should add context (what failed, with which value), not just repeat the type.",
    ],
  },
  {
    category: "Errors",
    name: "Context managers and WITH",
    signature: "with resource as name: · __enter__ / __exit__",
    summary:
      "A context manager guarantees cleanup when a block exits, including on an exception. Files, locks, transactions and temporary directories all use this pattern. The With node writes the header verbatim.",
    example:
      "with open(\"data.txt\", encoding=\"utf-8\") as handle:\n    for line in handle:\n        print(line.rstrip())\n\n# Several resources at once:\nwith open(\"in.txt\") as src, open(\"out.txt\", \"w\") as dst:\n    dst.write(src.read())",
    notes: [
      "__exit__ receives the exception type, value and traceback; returning True swallows it.",
      "contextlib.contextmanager turns a generator with one yield into a context manager.",
      "Opening a file without `with` leaks a handle until garbage collection.",
      "Use `with` for locks and database transactions so the rollback cannot be skipped.",
    ],
  },
  {
    category: "Concurrency",
    name: "Threads and the GIL",
    signature: "threading.Thread · concurrent.futures",
    summary:
      "Threads share memory and are good for waiting on I/O. CPython's global interpreter lock means pure-Python CPU work does not run in parallel; use multiprocessing for CPU-bound parallelism.",
    example:
      "from concurrent.futures import ThreadPoolExecutor\n\ndef fetch(url):\n    return len(url)\n\nwith ThreadPoolExecutor(max_workers=4) as pool:\n    results = list(pool.map(fetch, [\"a\", \"bb\", \"ccc\"]))\nprint(results)",
    notes: [
      "Any mutable state shared between threads needs a Lock, Queue or other synchronisation.",
      "ThreadPoolExecutor is usually simpler than creating and joining threads by hand.",
      "A blocking C extension may release the GIL; that is why NumPy can use several cores.",
      "Threads do not make code faster if the bottleneck is Python bytecode.",
    ],
  },
  {
    category: "Concurrency",
    name: "Async and await",
    signature: "async def · await · asyncio.run",
    summary:
      "asyncio runs many cooperative tasks on one thread. A coroutine yields at `await`, letting other tasks run while it waits. Use it for high-volume network I/O, not for CPU-bound work.",
    example:
      "import asyncio\n\nasync def fetch(name, delay):\n    await asyncio.sleep(delay)\n    return name\n\nasync def main():\n    results = await asyncio.gather(\n        fetch(\"a\", 0.2),\n        fetch(\"b\", 0.1),\n    )\n    print(results)\n\nasyncio.run(main())",
    notes: [
      "Calling a coroutine without awaiting it does nothing; you get a RuntimeWarning.",
      "Never call time.sleep or a blocking socket in a coroutine; it freezes every task.",
      "Use asyncio.gather for concurrency, asyncio.wait_for or timeouts for deadlines.",
      "Cancellation raises CancelledError inside the task; clean up in finally blocks.",
    ],
  },
  {
    category: "Database",
    name: "sqlite3: queries and transactions",
    signature: "sqlite3.connect · cursor.execute · commit · rollback",
    summary:
      "The standard library ships a SQLite driver. Always pass values as parameters (`?`) so the driver quotes them; never concatenate user input into SQL. A connection is a transaction: commit to save or roll back on error.",
    example:
      "import sqlite3\n\nconn = sqlite3.connect(\"app.db\")\nconn.execute(\"CREATE TABLE IF NOT EXISTS notes (id INTEGER PRIMARY KEY, body TEXT)\")\nwith conn:\n    conn.execute(\"INSERT INTO notes (body) VALUES (?)\", (\"hello\",))\nrow = conn.execute(\"SELECT id, body FROM notes WHERE body = ?\", (\"hello\",)).fetchone()\nprint(row)\nconn.close()",
    notes: [
      "Use `with conn:` for a transaction; it commits on success and rolls back on exception.",
      "`executemany` batches inserts; it is much faster than looping execute.",
      "Set `conn.row_factory = sqlite3.Row` to access columns by name.",
      "SQLite allows one writer at a time; use WAL mode for read concurrency.",
      "SQL injection is prevented by parameters, not by escaping quotes yourself.",
    ],
  },
  {
    category: "Database",
    name: "SQLAlchemy: engines, sessions, ORM",
    signature: "create_engine · Session · select(Model)",
    summary:
      "SQLAlchemy has two layers: Core for SQL expressions and the ORM for mapping classes to tables. The engine owns a connection pool; a Session is a unit of work that tracks changes and flushes them in a transaction.",
    example:
      "from sqlalchemy import create_engine, String\nfrom sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, Session\n\nclass Base(DeclarativeBase):\n    pass\n\nclass Note(Base):\n    __tablename__ = \"notes\"\n    id: Mapped[int] = mapped_column(primary_key=True)\n    body: Mapped[str] = mapped_column(String)\n\nengine = create_engine(\"sqlite:///app.db\")\nBase.metadata.create_all(engine)\nwith Session(engine) as session:\n    session.add(Note(body=\"hello\"))\n    session.commit()",
    notes: [
      "The engine is expensive and thread-safe; create it once per process, not per request.",
      "A Session is not thread-safe; use one per request or unit of work.",
      "Use `select()` and `session.scalars()` for queries; avoid legacy Query where possible.",
      "`expire_on_commit` controls whether attributes reload after commit.",
      "For reports, drop to Core or raw SQL with bound parameters rather than fighting the ORM.",
    ],
  },
  {
    category: "Networking",
    name: "Sockets: TCP basics",
    signature: "socket.socket · connect · sendall · recv",
    summary:
      "A socket is an endpoint for network communication. TCP gives an ordered byte stream, not messages, so you must frame data yourself (length prefixes or delimiters) and loop until the expected bytes arrive.",
    example:
      "import socket\n\nwith socket.create_connection((\"example.com\", 80), timeout=5) as sock:\n    request = b\"GET / HTTP/1.1\\r\\nHost: example.com\\r\\nConnection: close\\r\\n\\r\\n\"\n    sock.sendall(request)\n    chunks = []\n    while True:\n        chunk = sock.recv(4096)\n        if not chunk:\n            break\n        chunks.append(chunk)\nprint(b\"\".join(chunks).split(b\"\\r\\n\", 1)[0])",
    notes: [
      "recv returns whatever is available, possibly fewer bytes than requested or zero at end of stream.",
      "Always set a timeout; without one a dead peer blocks forever.",
      "TCP has no message boundaries; a single send may arrive as several recv calls.",
      "UDP is datagram-based, unreliable and unordered; use it only when that is acceptable.",
      "Close sockets with `with` or call close in finally.",
    ],
  },
  {
    category: "Networking",
    name: "HTTP with requests: timeouts and retries",
    signature: "requests.get(url, timeout=…) · raise_for_status",
    summary:
      "requests is the ergonomic HTTP client. Set a timeout on every call, call raise_for_status before trusting the body, and use a Session to reuse connections. Retry only idempotent requests with backoff.",
    example:
      "import requests\nfrom requests.adapters import HTTPAdapter\nfrom urllib3.util.retry import Retry\n\nsession = requests.Session()\nretry = Retry(total=3, backoff_factor=0.5, status_forcelist=[502, 503, 504])\nsession.mount(\"https://\", HTTPAdapter(max_retries=retry))\n\nresponse = session.get(\"https://example.com/api\", timeout=(3.05, 10))\nresponse.raise_for_status()\nprint(response.json())",
    notes: [
      "timeout can be one number or a (connect, read) pair; the default is no timeout.",
      "requests does not retry by default; configure an adapter or loop yourself.",
      "A JSONDecodeError means the server did not return JSON, often an HTML error page.",
      "Stream large downloads with `stream=True` and iter_content; otherwise the body loads into memory.",
      "Never send credentials over plain http; verify TLS (the default).",
    ],
  },
  {
    category: "Networking",
    name: "Building an HTTP server",
    signature: "http.server · Flask · FastAPI",
    summary:
      "An HTTP server maps method plus path to a handler, parses the body, and returns a status, headers and body. Use http.server for a quick local demo, Flask for small services, FastAPI when you want typed validation and async.",
    example:
      "from http.server import BaseHTTPRequestHandler, HTTPServer\nimport json\n\nclass Handler(BaseHTTPRequestHandler):\n    def do_GET(self):\n        body = json.dumps({\"ok\": True}).encode()\n        self.send_response(200)\n        self.send_header(\"Content-Type\", \"application/json\")\n        self.send_header(\"Content-Length\", str(len(body)))\n        self.end_headers()\n        self.wfile.write(body)\n\nHTTPServer((\"127.0.0.1\", 8000), Handler).serve_forever()",
    notes: [
      "The development server is single-threaded and not suitable for production.",
      "Always send Content-Length or use chunked encoding so clients know where the body ends.",
      "Validate and authorise every request; never trust a path, query or header.",
      "Return the right status: 400 for bad input, 401/403 for auth, 404 for missing, 500 for bugs.",
      "For production run a real WSGI/ASGI server behind a reverse proxy with TLS.",
    ],
  },
  {
    category: "Testing",
    name: "pytest: assertions, fixtures, parametrize",
    signature: "def test_x(): · @pytest.fixture · @pytest.mark.parametrize",
    summary:
      "pytest discovers functions named test_*, uses plain assert with rich failure output, and provides fixtures for setup/teardown. Parametrize runs the same test over several inputs. Keep each test independent and deterministic.",
    example:
      "import pytest\n\n@pytest.fixture\ndef items():\n    return [3, 1, 2]\n\n@pytest.mark.parametrize(\"value,expected\", [(0, True), (1, False)])\ndef test_truthiness(value, expected):\n    assert bool(value) is expected\n\ndef test_sorted(items):\n    assert sorted(items) == [1, 2, 3]",
    notes: [
      "Fixtures can be scoped to function, module, class or session; choose the narrowest scope.",
      "Use `pytest.raises(ValueError)` to assert an error path.",
      "Mock at the boundary (network, clock, filesystem), not deep inside your own code.",
      "`-x` stops at the first failure, `-k` selects by name, `-q` keeps output short.",
      "A flaky test usually depends on time, ordering, shared state or the network.",
    ],
  },
  {
    category: "Concepts",
    name: "Generators and iterators",
    signature: "yield · next() · for x in iterable",
    summary:
      "A generator produces values lazily, one at a time. It keeps local state between yields and is ideal for large or infinite sequences. Anything with __iter__ and __next__ is an iterator.",
    example:
      "def countdown(n):\n    while n > 0:\n        yield n\n        n -= 1\n\nfor value in countdown(3):\n    print(value)\n\ngen = (x * x for x in range(5))\nprint(next(gen), next(gen))",
    notes: [
      "A generator can be consumed only once; create a new one to iterate again.",
      "`yield from other` delegates to a sub-iterator.",
      "Lazy pipelines avoid building intermediate lists, which matters for large data.",
      "Exceptions inside a generator surface at the point of consumption.",
    ],
  },
  {
    category: "Concepts",
    name: "Type hints and dataclasses",
    signature: "x: int · def f(a: str) -> bool · @dataclass",
    summary:
      "Type hints document intent and power editors and checkers such as mypy; Python itself does not enforce them at runtime. Dataclasses generate __init__, __repr__ and equality from annotated fields.",
    example:
      "from dataclasses import dataclass, field\n\n@dataclass\nclass Point:\n    x: int\n    y: int\n    tags: list[str] = field(default_factory=list)\n\ndef norm(p: Point) -> float:\n    return (p.x ** 2 + p.y ** 2) ** 0.5\n\nprint(norm(Point(3, 4)))",
    notes: [
      "Hints are not validation; use pydantic or explicit checks at boundaries.",
      "`list[str]` works in Python 3.9+; older code imports List from typing.",
      "Use field(default_factory=...) for mutable dataclass defaults.",
      "`from __future__ import annotations` postpones evaluation and allows forward references.",
      "Optional[T] means T or None; it does not mean the argument may be omitted.",
    ],
  },
];
