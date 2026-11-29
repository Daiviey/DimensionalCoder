import type { DocEntry } from "../types";

/**
 * Lua teaching entries: tables, metatables, coroutines, patterns, modules,
 * sockets, databases and the 1-based indexing model.
 */
export const LUA_DOCS: DocEntry[] = [
  {
    category: "Tooling",
    name: "Running scripts and installing rocks",
    signature: "lua main.lua · luac -p · luarocks install",
    summary:
      "The lua interpreter runs a chunk. luac -p parses without executing, which is a syntax check. LuaRocks is the package manager; a rock installs a module into a path the interpreter searches.",
    example:
      "lua main.lua\nluac -p main.lua\nluarocks install luasocket\nluarocks install lua-cjson\n\n# Show the module search path:\nlua -e \"print(package.path)\"",
    notes: [
      "The studio targets Lua 5.3 or newer; generated programs are tested with 5.4.",
      "Lua has no built-in package manager; LuaRocks is the common choice.",
      "A module is a .lua file on package.path or a shared library on package.cpath.",
      "`lua -e` runs an expression without a file, useful for quick checks.",
      "Embedded Lua (games, nginx, Redis) may expose a restricted standard library.",
    ],
  },
  {
    category: "Language",
    name: "Tables: arrays, records and namespaces",
    signature: "{1, 2, 3} · { key = value } · t[key]",
    summary:
      "Tables are Lua's only composite type. A table with consecutive integer keys acts as an array; string keys make a record; any table can be a namespace or module. Two tables are equal only if they are the same object.",
    example:
      "local list = { 10, 20, 30 }\nlocal record = { name = \"Ada\", age = 36 }\nlocal mixed = { [1] = \"a\", key = \"b\" }\n\nprint(list[1])        -- 10, indexing starts at 1\nprint(record.name)    -- Ada\nprint(record[\"age\"])  -- 36\n\nrecord.age = 37\nlist[#list + 1] = 40",
    notes: [
      "`#t` is the length only for a sequence without holes; a table with nil in the middle has an undefined length.",
      "`t.name` is sugar for `t[\"name\"]`.",
      "Assigning nil removes a key; it does not leave a hole you can count safely.",
      "Tables are reference types; assignment copies the reference, not the contents.",
      "Use table.insert/remove for array operations, and a deep copy helper for nested tables.",
    ],
  },
  {
    category: "Edge cases",
    name: "Truthiness: only nil and false are false",
    signature: "if value then · and/or · ~= nil",
    summary:
      "In Lua every value is true except nil and false. That means 0 and the empty string are true, which differs from Python, C and JavaScript. Test explicitly for nil or an empty string when that is what you mean.",
    example:
      "if 0 then print(\"0 is true\") end\nif \"\" then print(\"empty string is true\") end\n\nlocal value = nil\nif value == nil then print(\"missing\") end\n\nlocal name = user_input or \"default\"\nlocal ok = value ~= nil and value ~= \"\"",
    notes: [
      "`and` returns its first false operand or the last value, not a boolean.",
      "`or` returns the first truthy operand, which makes `x or default` a common idiom.",
      "`not nil` is true and `not 0` is false.",
      "Use `== nil`/`~= nil` rather than relying on truthiness when zero is valid.",
      "There is no separate boolean conversion function; `not not x` normalises to boolean.",
    ],
  },
  {
    category: "Edge cases",
    name: "Integers, floats and floor division",
    signature: "math.type · // · % · math.maxinteger",
    summary:
      "Since 5.3 numbers have integer and float subtypes. `/` always produces a float; `//` is floor division; `%` follows the divisor's sign. Integers wrap on overflow; floats do not. Division by zero raises for integers but gives infinity for floats.",
    example:
      "print(7 / 2)          -- 3.5\nprint(7 // 2)         -- 3\nprint(7 % 2)          -- 1\nprint(-7 // 2)        -- -4\nprint(math.type(1))   -- integer\nprint(math.type(1.0)) -- float\n\nlocal max = math.maxinteger\n-- max + 1 wraps to math.mininteger",
    notes: [
      "Lua's `%` result has the sign of the divisor, like Python's.",
      "Converting a float to an integer with math.tointeger returns nil when it does not fit.",
      "Use math.floor/ceil/abs/max/min; there is no built-in round, so write math.floor(x + 0.5).",
      "Floating point has the usual precision limits; compare with a tolerance.",
      "The studio routes Division through dc_div so a zero divisor raises and a Try/pcall can catch it.",
    ],
  },
  {
    category: "Strings",
    name: "String library and patterns",
    signature: "string.format · :gsub · :match · %d %a %s",
    summary:
      "Lua strings are immutable byte sequences. The string library provides format, find, match, gsub, sub and rep. Lua patterns are not regular expressions: they are simpler, with captures and character classes.",
    example:
      "local text = \"key=value\"\nlocal key, value = text:match(\"^(%w+)=(%w+)$\")\nprint(key, value)\n\nlocal replaced = text:gsub(\"=\", \":\")\nprint(string.format(\"%s has %d items\", \"cart\", 3))\nprint((\"  hi  \"):gsub(\"^%s+\", \"\"):gsub(\"%s+$\", \"\"))",
    notes: [
      "`%d` digit, `%a` letter, `%w` alphanumeric, `%s` space, `%p` punctuation; uppercase negates.",
      "`-` is a non-greedy repetition; `*` is greedy.",
      "`gsub` returns the new string and the number of substitutions.",
      "Use `%.` to match a literal dot, since `.` matches any character.",
      "For complex grammars use LPeg rather than stacking patterns.",
    ],
  },
  {
    category: "Functions",
    name: "Multiple returns, varargs and closures",
    signature: "function f(...) · local function · select('#', ...)",
    summary:
      "Functions are first-class values. They can return several values, accept varargs with `...`, and close over outer locals. A closure keeps its upvalues alive between calls, which is how stateful iterators work.",
    example:
      "local function minmax(a, b)\n    if a < b then return a, b else return b, a end\nend\n\nlocal lo, hi = minmax(3, 1)\n\nlocal function count(...)\n    return select('#', ...)\nend\n\nlocal function counter()\n    local n = 0\n    return function()\n        n = n + 1\n        return n\n    end\nend\n\nlocal next = counter()\nprint(next(), next())",
    notes: [
      "Multiple returns adjust to the number of targets in an assignment; extra values are dropped.",
      "A vararg expression in the middle of an argument list expands to all values.",
      "`select('#', ...)` counts arguments; `select(n, ...)` returns from n onward.",
      "Tail calls are optimised, so recursion can be used for loops in some designs.",
      "`local function f` allows recursion; `local f = function` does not see itself yet.",
    ],
  },
  {
    category: "Concepts",
    name: "Metatables and object orientation",
    signature: "setmetatable · __index · __add · __tostring",
    summary:
      "A metatable customises a table's behaviour: __index for missing keys and inheritance, __add/__eq for operators, __tostring for printing, __call for callable tables. OOP in Lua is a table plus a metatable whose __index points at a methods table.",
    example:
      "local Account = {}\nAccount.__index = Account\n\nfunction Account.new(balance)\n    return setmetatable({ balance = balance }, Account)\nend\n\nfunction Account:deposit(amount)\n    self.balance = self.balance + amount\nend\n\nfunction Account:__tostring()\n    return \"Account(\" .. self.balance .. \")\"\nend\n\nlocal a = Account.new(10)\na:deposit(5)\nprint(tostring(a))",
    notes: [
      "`__index` can be a table (inheritance) or a function (dynamic lookup).",
      "`__newindex` intercepts writes; `rawset` bypasses it.",
      "`self` is just the first argument; `a:deposit(5)` is sugar for `a.deposit(a, 5)`.",
      "`__eq` is called only when both operands share the same metamethod.",
      "Inheritance is a chain of metatables; keep it shallow for clarity.",
    ],
  },
  {
    category: "Concurrency",
    name: "Coroutines",
    signature: "coroutine.create · resume · yield · wrap",
    summary:
      "A coroutine is a cooperative task that yields control back to its resumer. It is not an OS thread: only one runs at a time, and switching is explicit. Coroutines model generators, state machines and cooperative schedulers.",
    example:
      "local function producer()\n    for i = 1, 3 do\n        coroutine.yield(i)\n    end\nend\n\nlocal co = coroutine.create(producer)\nwhile true do\n    local ok, value = coroutine.resume(co)\n    if not ok or value == nil then break end\n    print(value)\nend\n\nlocal wrapped = coroutine.wrap(producer)\nprint(wrapped())",
    notes: [
      "resume returns true plus yielded values, or false plus an error message.",
      "A coroutine that has finished cannot be resumed again.",
      "yield can cross C boundaries only where the C function allows it.",
      "LuaSocket and some I/O libraries block; coroutines do not make blocking calls concurrent by themselves.",
      "LuaRocks' lanes provides preemptive threads for CPU work.",
    ],
  },
  {
    category: "Errors",
    name: "pcall, xpcall and error values",
    signature: "pcall(f, ...) · xpcall(f, handler) · error(msg)",
    summary:
      "Lua has no exceptions. A function signals failure with error(value). pcall runs a function and returns true plus results or false plus the error. xpcall adds a message handler that can add a traceback.",
    example:
      "local function divide(a, b)\n    if b == 0 then\n        error(\"division by zero\", 2)\n    end\n    return a / b\nend\n\nlocal ok, result = pcall(divide, 10, 0)\nif not ok then\n    print(\"failed:\", result)\nend\n\nlocal ok2, err = xpcall(divide, debug.traceback, 1, 0)\nprint(ok2, err)",
    notes: [
      "The second argument to error sets the stack level reported as the error position.",
      "pcall catches runtime errors but not syntax errors in the loaded chunk.",
      "Use a table with a code and message for structured errors.",
      "A Try node with a Finally pin emits cleanup after the pcall because pcall has no finally block.",
      "`assert(condition, message)` raises when the condition is false or nil.",
    ],
  },
  {
    category: "Concepts",
    name: "Modules and require",
    signature: "local m = require(\"mod\") · return M · package.path",
    summary:
      "A module is a file that returns a value, usually a table. require caches the result, so the file runs once. Use local names inside the module and expose only the public API.",
    example:
      "-- mathx.lua\nlocal M = {}\n\nfunction M.double(n)\n    return n * 2\nend\n\nreturn M\n\n-- main.lua\nlocal mathx = require(\"mathx\")\nprint(mathx.double(21))",
    notes: [
      "`require(\"mathx\")` searches package.path for mathx.lua; dots become directory separators.",
      "The first return value is cached in package.loaded.",
      "Never rely on globals for module state; keep it local to the module.",
      "An Import node written as Python becomes `local math = require(\"math\")` for the Lua target.",
      "A C module is a .dll/.so found on package.cpath.",
    ],
  },
  {
    category: "I/O",
    name: "Files and standard streams",
    signature: "io.open · :read · :write · io.lines",
    summary:
      "io.open returns a file handle or nil plus an error. Read with \"l\" for a line, \"a\" for the rest, \"n\" for a number or a byte count. Always close handles, preferably with a scoped helper, because Lua has no automatic close.",
    example:
      "local file, err = io.open(\"data.txt\", \"r\")\nif not file then error(err) end\nfor line in file:lines() do\n    print(line)\nend\nfile:close()\n\nlocal out = assert(io.open(\"out.txt\", \"w\"))\nout:write(\"hello\\n\")\nout:close()\n\nfor line in io.lines(\"data.txt\") do print(line) end",
    notes: [
      "io.open returns nil plus a message on failure; pipe it through assert or check explicitly.",
      "Use \"wb\"/\"rb\" on Windows for binary data to avoid newline translation.",
      "`file:lines()` iterates lines and closes when the loop ends only if called as io.lines.",
      "LuaFileSystem (lfs) adds directory listing, attributes and current directory.",
      "A file handle is a userdata with methods; it is not a number or string.",
    ],
  },
  {
    category: "Networking",
    name: "LuaSocket: TCP and HTTP",
    signature: "socket.tcp · :connect · :send · :receive · http.request",
    summary:
      "LuaSocket provides TCP/UDP sockets and simple HTTP. TCP is a byte stream, so delimit or length-prefix messages. Calls block, so integrate with a coroutine scheduler or use a non-blocking pattern for concurrency.",
    example:
      "local socket = require(\"socket\")\nlocal http = require(\"socket.http\")\n\nlocal body, code = http.request(\"http://example.com\")\nprint(code, #body)\n\nlocal client = assert(socket.tcp())\nclient:settimeout(5)\nassert(client:connect(\"example.com\", 80))\nclient:send(\"GET / HTTP/1.1\\r\\nHost: example.com\\r\\nConnection: close\\r\\n\\r\\n\")\nlocal line = client:receive(\"*l\")\nclient:close()",
    notes: [
      "luarocks install luasocket installs the module.",
      "`settimeout` prevents a dead peer from blocking forever.",
      "receive(\"*l\") reads a line, receive(n) reads n bytes, receive(\"*a\") reads to EOF.",
      "LuaSocket's HTTP client does not verify TLS by default in older versions; use luasec for HTTPS.",
      "For servers, accept in a loop and handle each client; blocking handlers limit concurrency.",
    ],
  },
  {
    category: "Database",
    name: "LuaSQL and Redis",
    signature: "luasql · conn:execute · redis:get",
    summary:
      "LuaSQL provides drivers for SQLite, MySQL and PostgreSQL. A connection executes SQL; parameter binding depends on the driver, so prefer prepared statements where available. redis-lua talks to Redis over a socket.",
    example:
      "local luasql = require(\"luasql.sqlite3\")\nlocal env = luasql.sqlite3()\nlocal conn = assert(env:connect(\"app.db\"))\n\nconn:execute(\"CREATE TABLE IF NOT EXISTS notes (id INTEGER PRIMARY KEY, body TEXT)\")\nconn:execute(\"INSERT INTO notes (body) VALUES ('hello')\")\nlocal cur = assert(conn:execute(\"SELECT id, body FROM notes\"))\nlocal row = cur:fetch({}, \"a\")\nprint(row.id, row.body)\ncur:close()\nconn:close()\nenv:close()",
    notes: [
      "The safe API differs per driver; check whether it supports placeholders before building SQL strings.",
      "luarocks install luasql-sqlite3 (or -postgres, -mysql) installs the driver.",
      "Transactions are explicit SQL: BEGIN, COMMIT, ROLLBACK.",
      "Redis is often a better fit for Lua game servers and caches; use connection pooling or a persistent client.",
      "Never interpolate untrusted text into SQL; validate and bind.",
    ],
  },
  {
    category: "Testing",
    name: "busted and assertions",
    signature: "describe · it · assert.are.equal",
    summary:
      "busted is the common Lua test framework. describe groups tests, it defines a case, and assertions compare values. It also supports setup/teardown and mocks. Run it with `busted` from the project root.",
    example:
      "-- spec/math_spec.lua\ndescribe(\"double\", function()\n    it(\"multiplies by two\", function()\n        assert.are.equal(4, 2 * 2)\n    end)\n\n    it(\"handles negatives\", function()\n        assert.are.equal(-2, -1 * 2)\n    end)\nend)",
    notes: [
      "luarocks install busted installs the runner.",
      "`assert.are.same` compares tables structurally; `equal` is for scalars.",
      "before_each/after_each provide per-test setup and cleanup.",
      "Use `spy.on` to replace a function and assert it was called.",
      "Plain Lua can also test with assert and a small runner, which is useful in embedded environments.",
    ],
  },
  {
    category: "Edge cases",
    name: "ipairs, pairs and table.sort",
    signature: "ipairs(t) · pairs(t) · table.sort(t, cmp)",
    summary:
      "ipairs walks consecutive integer keys from 1 and stops at the first nil. pairs walks every key in unspecified order. table.sort sorts an array in place; the comparator must be a strict weak ordering or the result is undefined.",
    example:
      "local t = { 10, 20, 30 }\nfor i, v in ipairs(t) do print(i, v) end\nfor k, v in pairs({ a = 1, b = 2 }) do print(k, v) end\n\ntable.sort(t, function(a, b) return a > b end)  -- descending\n\n-- Build a stable key list if order matters:\nlocal keys = {}\nfor k in pairs(t) do keys[#keys + 1] = k end\ntable.sort(keys)",
    notes: [
      "`pairs` order changes between runs; sort keys before printing.",
      "A comparator that returns true for equal values can crash table.sort.",
      "ipairs ignores non-integer keys and stops at a hole.",
      "Use `next(t)` to iterate manually, and `rawget`/`rawset` to bypass metamethods.",
      "`#t` is only reliable for sequences without holes.",
    ],
  },
];
