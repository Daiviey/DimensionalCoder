# Node reference

Generated from `src/model/registry.ts` and `src/model/builtins.ts` by `npm run docs:nodes`.
Do not edit by hand — change the catalog and regenerate.

The catalog holds **114 nodes**: 51 structural nodes in 9 domains, and 63 standard-library operations generated from the built-in table.

## How to read a node

- **Inputs** are the value pins, left side, in top-to-bottom order. **Outputs** are the right side.
- **Statement** nodes carry execution: they are entered through the white flow pin and continue through their exec-out pins.
- Nodes with a *Targets* limit are only offered for those languages; the palette hides them elsewhere and validation flags them if they are already on the canvas.
- Every definition id is stable: saved graphs store `data.definitionId`.
- **Writes** is the code shape the node produces, in Python. The node's tooltip shows the same shape for whichever target is selected, with the target's own syntax.

## Flow

| Node | id | Writes | Inputs | Outputs | Role | Targets |
|---|---|---|---|---|---|---|
| **Start**<br>Entry point where execution begins. | `flow.start` | # program starts here | — | — | Statement | all targets |
| **If**<br>Run a branch only when a condition is true. | `flow.if` | if condition:<br>&nbsp;&nbsp;&nbsp;&nbsp;...<br>else:<br>&nbsp;&nbsp;&nbsp;&nbsp;... | Condition (boolean) | — | Statement | Python, C++, C#, Go, Rust, Java, JavaScript, TypeScript, PHP, Ruby, Dart, PowerShell, Bash, Swift, Pascal, C, Cilk, Zig, Lisp, Lua, Perl, SQL (PostgreSQL), HLSL (pixel shader), RPG (ILE free-form), Lean 4, Julia, Assembly (x86-64) |
| **While**<br>Repeat a body while a condition stays true. | `flow.while` | while condition:<br>&nbsp;&nbsp;&nbsp;&nbsp;... | Condition (boolean) | — | Statement | Python, C++, C#, Go, Rust, Java, JavaScript, TypeScript, PHP, Ruby, Dart, PowerShell, Bash, Swift, Pascal, C, Cilk, Zig, Lisp, Lua, Perl, SQL (PostgreSQL), HLSL (pixel shader), RPG (ILE free-form), Lean 4, Julia, Assembly (x86-64) |
| **For Each**<br>Run a body once for every item of a value. | `flow.foreach` | for item in items:<br>&nbsp;&nbsp;&nbsp;&nbsp;... | Over (any) | — | Statement | Python, C++, C#, Go, Rust, Java, JavaScript, TypeScript, PHP, Ruby, Dart, PowerShell, Bash, Swift, Pascal, C, Cilk, Zig, Lisp, Lua, Perl, SQL (PostgreSQL), Lean 4, Julia, Assembly (x86-64) |
| **Function**<br>Define a reusable, named block of statements. | `flow.func` | def name(params):<br>&nbsp;&nbsp;&nbsp;&nbsp;... | — | — | Statement | Python, C++, C#, Go, Rust, Java, JavaScript, TypeScript, PHP, Ruby, Dart, PowerShell, Bash, Swift, Pascal, C, Cilk, Zig, Lisp, Lua, Perl, SQL (PostgreSQL), HLSL (pixel shader), RPG (ILE free-form), Lean 4, Julia, Assembly (x86-64) |
| **With**<br>Run a block inside a context manager. | `flow.with` | with header:<br>&nbsp;&nbsp;&nbsp;&nbsp;... | — | — | Statement | Python |
| **Return**<br>End a function and hand a value back. | `flow.return` | return value | Value (any) | — | Statement | Python, C++, C#, Go, Rust, Java, JavaScript, TypeScript, PHP, Ruby, Dart, PowerShell, Bash, Swift, Pascal, C, Cilk, Zig, Lisp, Lua, Perl, SQL (PostgreSQL), HLSL (pixel shader), RPG (ILE free-form), Lean 4, Julia, Assembly (x86-64) |
| **Comment**<br>Add an explanatory note to the generated code. | `flow.comment` | # text | — | — | Statement | all targets |
| **Expression**<br>Run an expression for its effect, such as a method call. | `flow.expr` | value | Value (any) | — | Statement | Python, C++, C#, Go, Rust, Java, JavaScript, TypeScript, PHP, Ruby, Dart, PowerShell, Bash, Swift, Pascal, C, Cilk, Zig, Lisp, Lua, Perl, SQL (PostgreSQL), HLSL (pixel shader), RPG (ILE free-form), Lean 4, Julia, Assembly (x86-64) |
| **Break**<br>Leave the enclosing loop immediately. | `flow.break` | break | — | — | Statement | Python, C++, C#, Go, Rust, Java, JavaScript, TypeScript, PHP, Ruby, Dart, PowerShell, Bash, Swift, Pascal, C, Cilk, Zig, Lisp, Lua, Perl, SQL (PostgreSQL), HLSL (pixel shader), RPG (ILE free-form), Lean 4, Julia, Assembly (x86-64) |
| **Continue**<br>Skip to the next iteration of the enclosing loop. | `flow.continue` | continue | — | — | Statement | Python, C++, C#, Go, Rust, Java, JavaScript, TypeScript, PHP, Ruby, Dart, PowerShell, Bash, Swift, Pascal, C, Cilk, Zig, Lisp, Lua, Perl, SQL (PostgreSQL), HLSL (pixel shader), RPG (ILE free-form), Lean 4, Julia, Assembly (x86-64) |
| **Raise**<br>Report an error and stop the current path. | `flow.raise` | raise value | Value (any), Cause (any) | — | Statement | Python, C++, C#, Go, Rust, Java, JavaScript, TypeScript, PHP, Ruby, Dart, PowerShell, Swift, Lua, Perl, SQL (PostgreSQL), Julia |
| **Try**<br>Run a block and handle an error it raises. | `flow.try` | try:<br>&nbsp;&nbsp;&nbsp;&nbsp;...<br>except error as e:<br>&nbsp;&nbsp;&nbsp;&nbsp;... | — | — | Statement | Python, C++, C#, Go, Rust, Java, JavaScript, TypeScript, PHP, Ruby, Dart, PowerShell, Swift, Lua, Perl, SQL (PostgreSQL), Julia, Pascal |
| **Switch**<br>Run the branch whose Case matches a value. | `flow.switch` | switch value:<br>&nbsp;&nbsp;&nbsp;&nbsp;case a:<br>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;...<br>&nbsp;&nbsp;&nbsp;&nbsp;default:<br>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;... | Value (string), Case 1 (string), Case 2 (string), Case 3 (string) | — | Statement | C, C++, C#, Java, JavaScript, TypeScript, Dart, Go, Swift, PowerShell |
| **Assert**<br>Stop with an error when a condition is false. | `flow.assert` | assert condition | Condition (boolean), Message (string) | — | Statement | Python, C++, C#, Rust, Java, JavaScript, TypeScript, PHP, Ruby, Dart, PowerShell, Swift, Lua, Perl, Bash |
| **Exit**<br>Stop the whole program with an exit code. | `flow.exit` | sys.exit(0) | Exit code (number) | — | Statement | Python, C++, C#, Rust, Java, JavaScript, TypeScript, PHP, Ruby, PowerShell, Lua, Perl, Bash |
| **Import**<br>Bring a library into the generated program. | `flow.import` | import module | — | — | Statement | Python, C++, C#, Go, Rust, Java, JavaScript, TypeScript, PHP, Ruby, Dart, PowerShell, Bash, Swift, Pascal, C, Cilk, Zig, Lisp, Lua, Perl, SQL (PostgreSQL), CSS (stylesheet), Lean 4, Julia, Assembly (x86-64) |
| **Raw Code**<br>Insert verbatim source code that passes through unchanged. | `flow.raw` | # written exactly as it appears | — | — | Statement | all targets |
| **Group**<br>Compose several nodes into one collapsible block. | `flow.group` | — | — | — | Value | all targets |

## Variables

| Node | id | Writes | Inputs | Outputs | Role | Targets |
|---|---|---|---|---|---|---|
| **Declare Variable**<br>Create a named variable from a value. | `var.declare` | x = value | Value (any) | Reference (any) | Statement | all targets |
| **Assign Variable**<br>Update an existing variable with a new value. | `var.assign` | x = value | Value (any) | Reference (any) | Statement | all targets |
| **Add To Variable**<br>Combine a variable with a value using an operator, in place. | `var.augment` | x += value | Value (any) | — | Statement | all targets |
| **Get Variable**<br>Read the current value of a variable. | `var.read` | x | — | Value (any) | Value | all targets |

## Values

| Node | id | Writes | Inputs | Outputs | Role | Targets |
|---|---|---|---|---|---|---|
| **Number**<br>A numeric constant such as 42 or 3.14. | `lit.number` | 42 | — | Value (number) | Value | all targets |
| **String**<br>A text constant such as "hello". | `lit.string` | "text" | — | Value (string) | Value | Python, C++, C#, Go, Rust, Java, JavaScript, TypeScript, PHP, Ruby, Dart, PowerShell, Bash, Swift, Pascal, C, Cilk, Zig, Lisp, Lua, Perl, SQL (PostgreSQL), RPG (ILE free-form), Lean 4, Julia |
| **Regex**<br>A regular-expression pattern. | `lit.regex` | /^[a-z]+$/ | — | Pattern (string) | Value | all targets |
| **Boolean**<br>A true/false constant. | `lit.boolean` | True | — | Value (boolean) | Value | Python, C++, C#, Go, Rust, Java, JavaScript, TypeScript, PHP, Ruby, Dart, PowerShell, Bash, Swift, Pascal, C, Cilk, Zig, Lisp, Lua, Perl, SQL (PostgreSQL), HLSL (pixel shader), RPG (ILE free-form), Lean 4, Julia, Assembly (x86-64) |
| **Nothing**<br>The absence of a value (None/null/nil). | `lit.null` | None | — | Value (any) | Value | Python, C++, C#, Go, Rust, Java, JavaScript, TypeScript, PHP, Ruby, Dart, PowerShell, Bash, Swift, Pascal, C, Cilk, Zig, Lisp, Lua, Perl, SQL (PostgreSQL), Julia, Assembly (x86-64) |
| **Object**<br>A keyed record built from values. | `lit.object` | {"key": value} | Value 1 (any), Value 2 (any), Value 3 (any), Value 4 (any), Value 5 (any), Value 6 (any), Value 7 (any), Value 8 (any) | Object (object) | Value | Python, C++, C#, Go, Rust, Java, JavaScript, TypeScript, PHP, Ruby, Dart, PowerShell, Swift, Lua, Perl, SQL (PostgreSQL), Julia |
| **Set Property**<br>Write a named field of a value. | `value.set` | obj.field = value | Object (any), Value (any) | — | Statement | Python, C++, C#, Go, Rust, Java, JavaScript, TypeScript, PHP, Ruby, Dart, PowerShell, Swift, Lua, Perl, SQL (PostgreSQL), Julia |

## Data Structures

| Node | id | Writes | Inputs | Outputs | Role | Targets |
|---|---|---|---|---|---|---|
| **Set Item**<br>Write a value into a list or record by index or key. | `list.set` | items[index] = value | List / Object (any), Index / Key (any), Value (any) | — | Statement | Python, C++, C#, Go, Rust, Java, JavaScript, TypeScript, PHP, Ruby, Dart, PowerShell, Swift, Lua, Perl, SQL (PostgreSQL), Julia |
| **List**<br>A list literal of values. | `list.literal` | [1, 2, 3] | — | List (list) | Value | Python, C++, C#, Go, Rust, Java, JavaScript, TypeScript, PHP, Ruby, Dart, PowerShell, Bash, Swift, Pascal, C, Cilk, Zig, Lisp, Lua, Perl, SQL (PostgreSQL), Lean 4, Julia |

## Math

| Node | id | Writes | Inputs | Outputs | Role | Targets |
|---|---|---|---|---|---|---|
| **Add**<br>Adds two numbers (a + b). | `math.add` | a + b | Left (number), Right (number) | Result (number) | Value | all targets |
| **Subtract**<br>Subtracts Right from Left (a - b). | `math.sub` | a - b | Left (number), Right (number) | Result (number) | Value | all targets |
| **Multiply**<br>Multiplies two numbers (a * b). | `math.mul` | a * b | Left (number), Right (number) | Result (number) | Value | all targets |
| **Divide**<br>Divides Left by Right (a / b). | `math.div` | a / b | Left (number), Right (number) | Result (number) | Value | all targets |
| **Modulo**<br>Remainder of Left / Right (a % b). | `math.mod` | a % b | Left (number), Right (number) | Result (number) | Value | Python, C++, C#, Go, Rust, Java, JavaScript, TypeScript, PHP, Ruby, Dart, PowerShell, Bash, Swift, Pascal, C, Cilk, Zig, Lisp, Lua, Perl, SQL (PostgreSQL), HLSL (pixel shader), RPG (ILE free-form), Lean 4, Julia, Assembly (x86-64) |
| **Negate**<br>Flips the sign of a number (-a). | `math.neg` | -value | Value (number) | Result (number) | Value | all targets |

## Logic

| Node | id | Writes | Inputs | Outputs | Role | Targets |
|---|---|---|---|---|---|---|
| **Equal**<br>True when Left equals Right (a == b). | `logic.eq` | a == b | Left (any), Right (any) | Result (boolean) | Value | Python, C++, C#, Go, Rust, Java, JavaScript, TypeScript, PHP, Ruby, Dart, PowerShell, Bash, Swift, Pascal, C, Cilk, Zig, Lisp, Lua, Perl, SQL (PostgreSQL), HLSL (pixel shader), RPG (ILE free-form), Lean 4, Julia, Assembly (x86-64) |
| **Not Equal**<br>True when Left differs from Right (a != b). | `logic.neq` | a != b | Left (any), Right (any) | Result (boolean) | Value | Python, C++, C#, Go, Rust, Java, JavaScript, TypeScript, PHP, Ruby, Dart, PowerShell, Bash, Swift, Pascal, C, Cilk, Zig, Lisp, Lua, Perl, SQL (PostgreSQL), HLSL (pixel shader), RPG (ILE free-form), Lean 4, Julia, Assembly (x86-64) |
| **Less Than**<br>True when Left is less than Right (a < b). | `logic.lt` | a < b | Left (any), Right (any) | Result (boolean) | Value | Python, C++, C#, Go, Rust, Java, JavaScript, TypeScript, PHP, Ruby, Dart, PowerShell, Bash, Swift, Pascal, C, Cilk, Zig, Lisp, Lua, Perl, SQL (PostgreSQL), HLSL (pixel shader), RPG (ILE free-form), Lean 4, Julia, Assembly (x86-64) |
| **Less or Equal**<br>True when Left is at most Right (a <= b). | `logic.lte` | a <= b | Left (any), Right (any) | Result (boolean) | Value | Python, C++, C#, Go, Rust, Java, JavaScript, TypeScript, PHP, Ruby, Dart, PowerShell, Bash, Swift, Pascal, C, Cilk, Zig, Lisp, Lua, Perl, SQL (PostgreSQL), HLSL (pixel shader), RPG (ILE free-form), Lean 4, Julia, Assembly (x86-64) |
| **Greater Than**<br>True when Left is greater than Right (a > b). | `logic.gt` | a > b | Left (any), Right (any) | Result (boolean) | Value | Python, C++, C#, Go, Rust, Java, JavaScript, TypeScript, PHP, Ruby, Dart, PowerShell, Bash, Swift, Pascal, C, Cilk, Zig, Lisp, Lua, Perl, SQL (PostgreSQL), HLSL (pixel shader), RPG (ILE free-form), Lean 4, Julia, Assembly (x86-64) |
| **Greater or Equal**<br>True when Left is at least Right (a >= b). | `logic.gte` | a >= b | Left (any), Right (any) | Result (boolean) | Value | Python, C++, C#, Go, Rust, Java, JavaScript, TypeScript, PHP, Ruby, Dart, PowerShell, Bash, Swift, Pascal, C, Cilk, Zig, Lisp, Lua, Perl, SQL (PostgreSQL), HLSL (pixel shader), RPG (ILE free-form), Lean 4, Julia, Assembly (x86-64) |
| **And**<br>True when both inputs are true (a and b). | `logic.and` | a and b | Left (boolean), Right (boolean) | Result (boolean) | Value | Python, C++, C#, Go, Rust, Java, JavaScript, TypeScript, PHP, Ruby, Dart, PowerShell, Bash, Swift, Pascal, C, Cilk, Zig, Lisp, Lua, Perl, SQL (PostgreSQL), HLSL (pixel shader), RPG (ILE free-form), Lean 4, Julia, Assembly (x86-64) |
| **Or**<br>True when either input is true (a or b). | `logic.or` | a or b | Left (boolean), Right (boolean) | Result (boolean) | Value | Python, C++, C#, Go, Rust, Java, JavaScript, TypeScript, PHP, Ruby, Dart, PowerShell, Bash, Swift, Pascal, C, Cilk, Zig, Lisp, Lua, Perl, SQL (PostgreSQL), HLSL (pixel shader), RPG (ILE free-form), Lean 4, Julia, Assembly (x86-64) |
| **Not**<br>Inverts a Boolean (not a). | `logic.not` | not value | Value (boolean) | Result (boolean) | Value | Python, C++, C#, Go, Rust, Java, JavaScript, TypeScript, PHP, Ruby, Dart, PowerShell, Bash, Swift, Pascal, C, Cilk, Zig, Lisp, Lua, Perl, SQL (PostgreSQL), HLSL (pixel shader), RPG (ILE free-form), Lean 4, Julia, Assembly (x86-64) |

## I/O

| Node | id | Writes | Inputs | Outputs | Role | Targets |
|---|---|---|---|---|---|---|
| **Print**<br>Write a value to standard output. | `io.print` | print(value) | Value (any) | — | Statement | Python, C++, C#, Go, Rust, Java, JavaScript, TypeScript, PHP, Ruby, Dart, PowerShell, Bash, Swift, Pascal, C, Cilk, Zig, Lisp, Lua, Perl, SQL (PostgreSQL), RPG (ILE free-form), Lean 4, Julia, Assembly (x86-64) |

## Functions

| Node | id | Writes | Inputs | Outputs | Role | Targets |
|---|---|---|---|---|---|---|
| **Call Function**<br>Invoke a named function with arguments. | `call.fn` | name(arg0, arg1) | Arg 0 (any), Arg 1 (any) | Result (any) | Value | Python, C++, C#, Go, Rust, Java, JavaScript, TypeScript, PHP, Ruby, Dart, PowerShell, Bash, Swift, Pascal, C, Cilk, Zig, Lisp, Lua, Perl, SQL (PostgreSQL), HLSL (pixel shader), RPG (ILE free-form), Lean 4, Julia, Assembly (x86-64) |
| **Length**<br>Length/size of a list or string. | `call.len` | len(value) | Value (any) | Length (number) | Value | Python, C++, C#, Go, Rust, Java, JavaScript, TypeScript, PHP, Ruby, Dart, PowerShell, Bash, Swift, Pascal, C, Cilk, Zig, Lisp, Lua, Perl, SQL (PostgreSQL), Lean 4, Julia, Assembly (x86-64) |

## Strings

| Node | id | Writes | Inputs | Outputs | Role | Targets |
|---|---|---|---|---|---|---|
| **Concatenate**<br>Join two strings end to end. | `str.concat` | a + b | Left (string), Right (string) | Result (string) | Value | Python, C++, C#, Go, Rust, Java, JavaScript, TypeScript, PHP, Ruby, Dart, PowerShell, Bash, Swift, Pascal, C, Cilk, Zig, Lisp, Lua, Perl, SQL (PostgreSQL), RPG (ILE free-form), Lean 4, Julia |

## Math (standard library)

### `fn.math.abs` — Absolute Value

Built-in · parameters: Value (number) · returns: Result (number)

Returns the absolute value of the input: negative values become positive, positive values are unchanged. Maps to the standard library's absolute-value function in every target.

- **Python**: `abs(x)`
- **C++**: `std::abs(x) · <cmath>`
- **C#**: `Math.Abs(x)`
- **Go**: `max(x, -x) · Go 1.21+`
- **Rust**: `i64::abs(x)`
- **Java**: `Math.abs(x)`
- **JavaScript**: `Math.abs(x)`
- **TypeScript**: `Math.abs(x)`
- **PHP**: `abs(x)`
- **Ruby**: `x.abs`
- **Dart**: `x.abs()`
- **PowerShell**: `[Math]::Abs(x)`
- **Bash**: `$(( x < 0 ? -x : x ))`
- **Swift**: `abs(x)`
- **Pascal**: `Abs(x)`
- **Lisp**: `(abs x)`
- **Lua**: `math.abs(x)`
- **Perl**: `abs(x)`
- **SQL (PostgreSQL)**: `abs(x)`
- **Julia**: `abs(x)`
- **Assembly (x86-64)**: `branchless negate/select`

### `fn.math.min` — Minimum

Built-in · parameters: Left (number), Right (number) · returns: Result (number)

Compares the two inputs and returns the smaller one. Useful for clamping and for choosing between a computed value and a limit.

- **Python**: `min(a, b)`
- **C++**: `std::min(a, b) · <algorithm>`
- **C#**: `Math.Min(a, b)`
- **Go**: `min(a, b) · Go 1.21+`
- **Rust**: `i64::min(a, b)`
- **Java**: `Math.min(a, b)`
- **JavaScript**: `Math.min(a, b)`
- **TypeScript**: `Math.min(a, b)`
- **PHP**: `min(a, b)`
- **Ruby**: `[a, b].min`
- **Dart**: `math.min(a, b)`
- **PowerShell**: `[Math]::Min(a, b)`
- **Bash**: `$(( a < b ? a : b ))`
- **Swift**: `min(a, b)`
- **Pascal**: `Min(a, b)`
- **Lisp**: `(min a b)`
- **Lua**: `math.min(a, b)`
- **Perl**: `a < b ? a : b`
- **SQL (PostgreSQL)**: `least(a, b)`
- **Julia**: `min(a, b)`
- **Assembly (x86-64)**: `cmp + cmovg`

### `fn.math.max` — Maximum

Built-in · parameters: Left (number), Right (number) · returns: Result (number)

Compares the two inputs and returns the larger one. The counterpart of Minimum.

- **Python**: `max(a, b)`
- **C++**: `std::max(a, b) · <algorithm>`
- **C#**: `Math.Max(a, b)`
- **Go**: `max(a, b) · Go 1.21+`
- **Rust**: `i64::max(a, b)`
- **Java**: `Math.max(a, b)`
- **JavaScript**: `Math.max(a, b)`
- **TypeScript**: `Math.max(a, b)`
- **PHP**: `max(a, b)`
- **Ruby**: `[a, b].max`
- **Dart**: `math.max(a, b)`
- **PowerShell**: `[Math]::Max(a, b)`
- **Bash**: `$(( a > b ? a : b ))`
- **Swift**: `max(a, b)`
- **Pascal**: `Max(a, b)`
- **Lisp**: `(max a b)`
- **Lua**: `math.max(a, b)`
- **Perl**: `a > b ? a : b`
- **SQL (PostgreSQL)**: `greatest(a, b)`
- **Julia**: `max(a, b)`
- **Assembly (x86-64)**: `cmp + cmovl`

### `fn.math.pow` — Power

Built-in · parameters: Base (number), Exponent (number) · returns: Result (number)

Computes base raised to exponent. Integer targets use integer exponentiation; floating point targets follow their standard library's power function.

- **Python**: `base ** exp`
- **C++**: `std::pow(base, exp) · <cmath>`
- **C#**: `Math.Pow(base, exp)`
- **Go**: `math.Pow(float64(base), float64(exp))`
- **Rust**: `i64::pow(base, exp as u32)`
- **Java**: `(long) Math.pow(base, exp)`
- **JavaScript**: `base ** exp`
- **TypeScript**: `base ** exp`
- **PHP**: `base ** exp`
- **Ruby**: `base ** exp`
- **Dart**: `math.pow(base, exp)`
- **PowerShell**: `[Math]::Pow(base, exp)`
- **Bash**: `$(( base ** exp ))`
- **Swift**: `pow(base, exp)`
- **Pascal**: `Power(base, exp)`
- **Lua**: `base ^ exp`
- **Perl**: `base ** exp`
- **SQL (PostgreSQL)**: `power(base::double precision, exp::double precision)::bigint`
- **Julia**: `base^exp`
- **Assembly (x86-64)**: `__pow runtime helper`

### `fn.math.sqrt` — Square Root

Built-in · parameters: Value (number) · returns: Result (number)

Returns the non-negative square root. Targets with only integer types truncate the result toward zero; the Assembly target has no floating-point unit in this backend and warns.

- **Python**: `math.sqrt(x) · import math`
- **C++**: `std::sqrt(x) · <cmath>`
- **C#**: `Math.Sqrt(x)`
- **Go**: `math.Sqrt(float64(x))`
- **Rust**: `(x as f64).sqrt() as i64`
- **Java**: `(long) Math.sqrt(x)`
- **JavaScript**: `Math.sqrt(x)`
- **TypeScript**: `Math.sqrt(x)`
- **PHP**: `sqrt(x)`
- **Ruby**: `Math.sqrt(x)`
- **Dart**: `math.sqrt(x)`
- **PowerShell**: `[Math]::Sqrt(x)`
- **Swift**: `sqrt(x)`
- **Pascal**: `Sqrt(x)`
- **Lisp**: `(sqrt x)`
- **Lua**: `math.sqrt(x)`
- **Perl**: `sqrt(x)`
- **SQL (PostgreSQL)**: `floor(sqrt(x::double precision))::bigint`
- **Julia**: `sqrt(x)`
- **Assembly (x86-64)**: `not available (no FPU path)`

### `fn.math.floor` — Floor

Rounding · parameters: Value (number) · returns: Result (number)

Rounds the value down to the nearest integer. Integer values are returned unchanged, which keeps the node harmless in integer-only graphs.

- **Python**: `math.floor(x) · import math`
- **C++**: `std::floor(x) · <cmath>`
- **C#**: `Math.Floor(x)`
- **Go**: `math.Floor(float64(x))`
- **Rust**: `(x as f64).floor() as i64`
- **Java**: `(long) Math.floor(x)`
- **JavaScript**: `Math.floor(x)`
- **TypeScript**: `Math.floor(x)`
- **PHP**: `floor(x)`
- **Ruby**: `x.floor`
- **Dart**: `x.floor()`
- **PowerShell**: `[Math]::Floor(x)`
- **Bash**: `integer arithmetic has no fractions`
- **Swift**: `x.rounded(.down)`
- **Pascal**: `Floor(x)`
- **Lisp**: `(floor x)`
- **Lua**: `math.floor(x)`
- **Perl**: `POSIX::floor(x)`
- **SQL (PostgreSQL)**: `floor(x)::bigint`
- **Julia**: `floor(Int, x)`
- **Assembly (x86-64)**: `identity (integers only)`

### `fn.math.ceil` — Ceiling

Rounding · parameters: Value (number) · returns: Result (number)

Rounds the value up to the nearest integer. Integer values are returned unchanged.

- **Python**: `math.ceil(x) · import math`
- **C++**: `std::ceil(x) · <cmath>`
- **C#**: `Math.Ceiling(x)`
- **Go**: `math.Ceil(float64(x))`
- **Rust**: `(x as f64).ceil() as i64`
- **Java**: `(long) Math.ceil(x)`
- **JavaScript**: `Math.ceil(x)`
- **TypeScript**: `Math.ceil(x)`
- **PHP**: `ceil(x)`
- **Ruby**: `x.ceil`
- **Dart**: `x.ceil()`
- **PowerShell**: `[Math]::Ceiling(x)`
- **Bash**: `integer arithmetic has no fractions`
- **Swift**: `x.rounded(.up)`
- **Pascal**: `Ceil(x)`
- **Lua**: `math.ceil(x)`
- **Perl**: `POSIX::ceil(x)`
- **SQL (PostgreSQL)**: `ceil(x)::bigint`
- **Julia**: `ceil(Int, x)`
- **Assembly (x86-64)**: `identity (integers only)`

### `fn.math.round` — Round

Rounding · parameters: Value (number) · returns: Result (number)

Rounds to the nearest integer using the target's default rounding rule. Integer values are returned unchanged.

- **Python**: `round(x)`
- **C++**: `std::round(x) · <cmath>`
- **C#**: `Math.Round(x)`
- **Go**: `math.Round(float64(x))`
- **Rust**: `(x as f64).round() as i64`
- **Java**: `Math.round(x)`
- **JavaScript**: `Math.round(x)`
- **TypeScript**: `Math.round(x)`
- **PHP**: `round(x)`
- **Ruby**: `x.round`
- **Dart**: `x.round()`
- **PowerShell**: `[Math]::Round(x)`
- **Bash**: `integer arithmetic has no fractions`
- **Swift**: `x.rounded()`
- **Pascal**: `Round(x)`
- **Lua**: `math.floor(x + 0.5) · no round() in Lua`
- **Perl**: `POSIX::floor(x + 0.5)`
- **SQL (PostgreSQL)**: `round(x)::bigint`
- **Julia**: `round(Int, x)`
- **Assembly (x86-64)**: `identity (integers only)`

### `fn.math.clamp` — Clamp

Built-in · parameters: Value (number), Minimum (number), Maximum (number) · returns: Result (number)

Returns the value limited to the inclusive range between Minimum and Maximum. Use it to keep user input, counters and indices inside safe bounds.

- **Python**: `max(low, min(x, high))`
- **C++**: `std::clamp(x, low, high) · <algorithm>, C++17`
- **C#**: `Math.Clamp(x, low, high)`
- **Go**: `min(max(x, low), high)`
- **Rust**: `x.clamp(low, high)`
- **Java**: `Math.max(low, Math.min(high, x))`
- **JavaScript**: `Math.max(low, Math.min(x, high))`
- **TypeScript**: `Math.max(low, Math.min(x, high))`
- **PHP**: `max(low, min(x, high))`
- **Ruby**: `[[x, low].max, high].min`
- **Dart**: `x.clamp(low, high)`
- **PowerShell**: `[Math]::Max(low, [Math]::Min(x, high))`
- **Bash**: `$(( x < low ? low : (x > high ? high : x) ))`
- **Swift**: `min(max(x, low), high)`
- **Pascal**: `Min(Max(x, low), high)`
- **Lua**: `math.max(low, math.min(x, high))`
- **Perl**: `nested ternary`
- **SQL (PostgreSQL)**: `least(greatest(x, low), high)`
- **Julia**: `clamp(x, low, high)`
- **Assembly (x86-64)**: `cmp + cmov (composed)`

### `fn.math.randomInt` — Random Integer

Random · parameters: Minimum (number), Maximum (number) · returns: Result (number)

Returns a random whole number between Minimum and Maximum, both ends included (the rule Python's `random.randint` follows). A fresh value is drawn every time the node runs, so a Random Integer inside a loop rolls once per iteration. The bounds are read at run time, so a computed range works. An empty range (Maximum below Minimum) is an error in the targets that validate it and returns Minimum in the ones that do not, which is why the seed state is left to the target's own runtime instead of being faked here.

- **Python**: `random.randint(low, high) · import random`
- **C++**: `low + std::rand() % (high - low + 1) · <cstdlib>`
- **C#**: `Random.Shared.NextInt64(low, high + 1)`
- **Go**: `low + rand.Int63n(high - low + 1) · math/rand`
- **Rust**: `studio_rand(low, high) · xorshift helper`
- **Java**: `ThreadLocalRandom.current().nextLong(low, high + 1)`
- **JavaScript**: `low + Math.floor(Math.random() * (high - low + 1))`
- **TypeScript**: `low + Math.floor(Math.random() * (high - low + 1))`
- **PHP**: `random_int(low, high)`
- **Ruby**: `rand(low..high)`
- **Dart**: `low + math.Random().nextInt(high - low + 1) · dart:math`
- **PowerShell**: `Get-Random -Minimum low -Maximum (high + 1)`
- **Bash**: `$(( low + RANDOM % (high - low + 1) ))`
- **Swift**: `Int.random(in: low...high)`
- **Pascal**: `low + Random(high - low + 1)`
- **C**: `low + rand() % (high - low + 1)`
- **Cilk**: `low + rand() % (high - low + 1)`
- **Zig**: `std.crypto.random.intRangeAtMost(i64, low, high)`
- **Lisp**: `(+ low (random (+ 1 (- high low))))`
- **Lua**: `math.random(low, high)`
- **Perl**: `low + int(rand(high - low + 1))`
- **SQL (PostgreSQL)**: `floor(random() * (high - low + 1)) + low`
- **Julia**: `rand(low:high)`
- **Assembly (x86-64)**: `rdtsc % range + low`

### `fn.math.log` — Natural Log

Analysis · parameters: Value (number) · returns: Result (number)

Returns the natural logarithm of Value (the power e must be raised to), truncated toward zero so it fits the canvas' whole-number value type: the natural log of 100 is 4. Divide two logs for a logarithm in another base. A value of zero or below has no logarithm, so keep the input positive; the targets that raise report it and the floating-point ones truncate to a huge negative number.

- **Python**: `int(math.log(x)) · import math`
- **C++**: `std::log(x) as long long · <cmath>`
- **C#**: `(long) Math.Log(x)`
- **Go**: `int64(math.Log(float64(x))) · math`
- **Rust**: `(x as f64).ln() as i64`
- **Java**: `(long) Math.log(x)`
- **JavaScript**: `Math.floor(Math.log(x))`
- **TypeScript**: `Math.floor(Math.log(x))`
- **PHP**: `(int) log(x)`
- **Ruby**: `Math.log(x).to_i`
- **Dart**: `math.log(x).toInt() · dart:math`
- **PowerShell**: `[long] [Math]::Log(x)`
- **Swift**: `Int(log(Double(x)))`
- **Pascal**: `Trunc(Ln(x))`
- **Lisp**: `(floor (log x))`
- **Lua**: `math.log(x)`
- **Perl**: `int(log(x))`
- **SQL (PostgreSQL)**: `floor(ln(x))::bigint`
- **Julia**: `floor(Int, log(x))`

### `fn.math.exp` — Exponential

Analysis · parameters: Value (number) · returns: Result (number)

Returns e raised to Value, truncated toward zero: the inverse of Natural Log, and the way compound growth, decay and probability weights are computed. Power with e as the base computes the same value with a general exponentiation routine.

- **Python**: `int(math.exp(x)) · import math`
- **C++**: `std::exp(x) as long long · <cmath>`
- **C#**: `(long) Math.Exp(x)`
- **Go**: `int64(math.Exp(float64(x))) · math`
- **Rust**: `(x as f64).exp() as i64`
- **Java**: `(long) Math.exp(x)`
- **JavaScript**: `Math.floor(Math.exp(x))`
- **TypeScript**: `Math.floor(Math.exp(x))`
- **PHP**: `(int) exp(x)`
- **Ruby**: `Math.exp(x).to_i`
- **Dart**: `math.exp(x).toInt() · dart:math`
- **PowerShell**: `[long] [Math]::Exp(x)`
- **Swift**: `Int(exp(Double(x)))`
- **Pascal**: `Trunc(Exp(x))`
- **Lisp**: `(floor (exp x))`
- **Lua**: `math.exp(x)`
- **Perl**: `int(exp(x))`
- **SQL (PostgreSQL)**: `floor(exp(x))::bigint`
- **Julia**: `floor(Int, exp(x))`

### `fn.math.sign` — Sign

Analysis · parameters: Value (number) · returns: Result (number)

Returns -1 for a negative value, 0 for zero and 1 for a positive one. The compact way to branch on direction without writing two comparisons: multiply by it to apply a sign, compare it to detect a crossing point, or add it to a counter to step toward a target.

- **Python**: `1 if x > 0 else (0 if x == 0 else -1)`
- **C++**: `x > 0 ? 1 : (x < 0 ? -1 : 0)`
- **C#**: `Math.Sign(x)`
- **Go**: `inline comparison`
- **Rust**: `x.signum()`
- **Java**: `Long.signum(x)`
- **JavaScript**: `Math.sign(x)`
- **TypeScript**: `Math.sign(x)`
- **PHP**: `(x <=> 0)`
- **Ruby**: `x <=> 0`
- **Dart**: `x.sign`
- **PowerShell**: `[Math]::Sign(x)`
- **Bash**: `$(( x > 0 ? 1 : (x < 0 ? -1 : 0) ))`
- **Swift**: `x.signum()`
- **Pascal**: `Sign(x)`
- **C**: `x > 0 ? 1 : (x < 0 ? -1 : 0)`
- **Cilk**: `x > 0 ? 1 : (x < 0 ? -1 : 0)`
- **Lisp**: `(signum x)`
- **Lua**: `x > 0 and 1 or (x < 0 and -1 or 0)`
- **Perl**: `x <=> 0`
- **SQL (PostgreSQL)**: `sign(x)::bigint`
- **Julia**: `sign(x)`

### `fn.math.floorDiv` — Floor Divide

Arithmetic · parameters: Left (number), Right (number) · returns: Result (number)

Divides Left by Right and floors the result: Python's `a // b`. Targets with integer division truncate toward zero natively, so the emitters go through a floating-point floor or a floor-division routine to keep negative values matching Python.

- **Python**: `a // b`
- **C++**: `std::floor(a / b) · <cmath>`
- **C#**: `Math.Floor((double) a / b)`
- **Go**: `math.Floor(float64(a) / float64(b))`
- **Rust**: `(a as f64 / b as f64).floor() as i64`
- **Java**: `Math.floorDiv(a, b)`
- **JavaScript**: `Math.floor(a / b)`
- **TypeScript**: `Math.floor(a / b)`
- **PHP**: `(int) floor(a / b)`
- **Ruby**: `a.div(b)`
- **Dart**: `(a / b).floor()`
- **PowerShell**: `[Math]::Floor(a / b)`
- **Bash**: `$(( a / b ))`
- **Swift**: `((a) / (b)).rounded(.down)`
- **Pascal**: `Floor(a / b)`
- **C**: `a / b`
- **Cilk**: `a / b`
- **Zig**: `@divTrunc(a, b)`
- **Lisp**: `(floor a b)`
- **Lua**: `a // b · Lua 5.3+`
- **Perl**: `POSIX::floor(a / b)`
- **SQL (PostgreSQL)**: `floor(a::double precision / b::double precision)::bigint`
- **RPG (ILE free-form)**: `%div(a : b)`
- **Lean 4**: `a / b · Int.ediv`
- **Julia**: `fld(a, b)`
- **Assembly (x86-64)**: `idiv truncates; not offered`

### `fn.math.matMul` — Matrix Multiply

Arithmetic · parameters: Left (number), Right (number) · returns: Result (number)

Python's matrix-multiplication operator, `a @ b`, used by numpy, mathutils and similar libraries. Only the Python target can express it: the other targets have no matrix type, so they report the node instead of guessing.

- **Python**: `a @ b · numpy arrays, mathutils matrices`
- **Julia**: `a * b`

### `fn.math.bitOr` — Bitwise Or

Bitwise · parameters: Left (number), Right (number) · returns: Result (number)

Sets every bit that is set in either value: `a | b`. On Python's dictionaries and sets `|` also merges, which the same operator preserves.

- **Python**: `a \| b`
- **C++**: `a \| b`
- **C#**: `a \| b`
- **Go**: `a \| b`
- **Rust**: `a \| b`
- **Java**: `a \| b`
- **JavaScript**: `a \| b`
- **TypeScript**: `a \| b`
- **PHP**: `a \| b`
- **Ruby**: `a \| b`
- **Dart**: `a \| b`
- **PowerShell**: `a -bor b`
- **Bash**: `$(( a \| b ))`
- **Swift**: `a \| b`
- **Pascal**: `a or b`
- **C**: `emitter defined`
- **Lua**: `a \| b · Lua 5.3+`
- **Perl**: `a \| b`
- **SQL (PostgreSQL)**: `a \| b`
- **Julia**: `a \| b`
- **Assembly (x86-64)**: `popq · orq · pushq`

### `fn.math.bitAnd` — Bitwise And

Bitwise · parameters: Left (number), Right (number) · returns: Result (number)

Keeps every bit that is set in both values: `a & b`. The usual way to test a bit flag.

- **Python**: `a & b`
- **C++**: `a & b`
- **C#**: `a & b`
- **Go**: `a & b`
- **Rust**: `a & b`
- **Java**: `a & b`
- **JavaScript**: `a & b`
- **TypeScript**: `a & b`
- **PHP**: `a & b`
- **Ruby**: `a & b`
- **Dart**: `a & b`
- **PowerShell**: `a -band b`
- **Bash**: `$(( a & b ))`
- **Swift**: `a & b`
- **Pascal**: `a and b`
- **C**: `emitter defined`
- **Lua**: `a & b · Lua 5.3+`
- **Perl**: `a & b`
- **SQL (PostgreSQL)**: `a & b`
- **Julia**: `a & b`
- **Assembly (x86-64)**: `popq · andq · pushq`

### `fn.math.bitXor` — Bitwise Xor

Bitwise · parameters: Left (number), Right (number) · returns: Result (number)

Keeps every bit that is set in one value but not both: `a ^ b`. PostgreSQL spells it `#`.

- **Python**: `a ^ b`
- **C++**: `a ^ b`
- **C#**: `a ^ b`
- **Go**: `a ^ b`
- **Rust**: `a ^ b`
- **Java**: `a ^ b`
- **JavaScript**: `a ^ b`
- **TypeScript**: `a ^ b`
- **PHP**: `a ^ b`
- **Ruby**: `a ^ b`
- **Dart**: `a ^ b`
- **PowerShell**: `a -bxor b`
- **Bash**: `$(( a ^ b ))`
- **Swift**: `a ^ b`
- **Pascal**: `a xor b`
- **C**: `emitter defined`
- **Lua**: `a ~ b · Lua 5.3+`
- **Perl**: `a ^ b`
- **SQL (PostgreSQL)**: `a # b`
- **Julia**: `xor(a, b)`
- **Assembly (x86-64)**: `popq · xorq · pushq`

### `fn.math.shiftLeft` — Shift Left

Bitwise · parameters: Value (number), Bits (number) · returns: Result (number)

Shifts every bit left, which multiplies by two per step: `a << b`. Languages whose shift count must be an `int` or `u32` get the cast automatically.

- **Python**: `a << b`
- **C++**: `a << b`
- **C#**: `a << (int) b`
- **Go**: `a << b`
- **Rust**: `a << b as u32`
- **Java**: `a << (int) b`
- **JavaScript**: `a << b`
- **TypeScript**: `a << b`
- **PHP**: `a << b`
- **Ruby**: `a << b`
- **Dart**: `a << b`
- **PowerShell**: `a -shl b`
- **Bash**: `$(( a << b ))`
- **Swift**: `a << b`
- **Pascal**: `a shl b`
- **C**: `emitter defined`
- **Lua**: `a << b · Lua 5.3+`
- **Perl**: `a << b`
- **SQL (PostgreSQL)**: `a << b`
- **Julia**: `a << b`
- **Assembly (x86-64)**: `popq · shlq %cl`

### `fn.math.shiftRight` — Shift Right

Bitwise · parameters: Value (number), Bits (number) · returns: Result (number)

Shifts every bit right, keeping the sign, which halves the value per step: `a >> b`. The Assembly emitter uses `sarq`, which is Python's arithmetic shift.

- **Python**: `a >> b`
- **C++**: `a >> b`
- **C#**: `a >> (int) b`
- **Go**: `a >> b`
- **Rust**: `a >> b as u32`
- **Java**: `a >> (int) b`
- **JavaScript**: `a >> b`
- **TypeScript**: `a >> b`
- **PHP**: `a >> b`
- **Ruby**: `a >> b`
- **Dart**: `a >> b`
- **PowerShell**: `a -shr b`
- **Bash**: `$(( a >> b ))`
- **Swift**: `a >> b`
- **Pascal**: `a shr b`
- **C**: `emitter defined`
- **Lua**: `a >> b · Lua 5.3+`
- **Perl**: `a >> b`
- **SQL (PostgreSQL)**: `a >> b`
- **Julia**: `a >> b`
- **Assembly (x86-64)**: `popq · sarq %cl`

## Strings (standard library)

### `fn.str.upper` — To Upper Case

Transform · parameters: Text (string) · returns: Result (string)

Returns the text with every letter converted to upper case. Digits, punctuation and spaces are unchanged.

- **Python**: `str.upper(s)`
- **C++**: `studio_upper(s) · std::toupper`
- **C#**: `s.ToUpper()`
- **Go**: `strings.ToUpper(s)`
- **Rust**: `s.to_uppercase()`
- **Java**: `s.toUpperCase()`
- **JavaScript**: `s.toUpperCase()`
- **TypeScript**: `s.toUpperCase()`
- **PHP**: `strtoupper(s)`
- **Ruby**: `s.upcase`
- **Dart**: `s.toUpperCase()`
- **PowerShell**: `s.ToUpper()`
- **Bash**: `${s^^}`
- **Swift**: `s.uppercased()`
- **Pascal**: `UpperCase(s)`
- **C**: `studio_upper(s)`
- **Cilk**: `studio_upper(s)`
- **Zig**: `studioUpper(s)`
- **Lisp**: `(string-upcase s)`
- **Lua**: `string.upper(s)`
- **Perl**: `uc(s)`
- **SQL (PostgreSQL)**: `upper(s)`
- **RPG (ILE free-form)**: `%upper(s)`
- **Lean 4**: `s.toUpper`
- **Julia**: `uppercase(s)`
- **Assembly (x86-64)**: `not available (no allocator)`

### `fn.str.lower` — To Lower Case

Transform · parameters: Text (string) · returns: Result (string)

Returns the text with every letter converted to lower case. Useful for case-insensitive comparisons.

- **Python**: `str.lower(s)`
- **C++**: `studio_lower(s) · std::tolower`
- **C#**: `s.ToLower()`
- **Go**: `strings.ToLower(s)`
- **Rust**: `s.to_lowercase()`
- **Java**: `s.toLowerCase()`
- **JavaScript**: `s.toLowerCase()`
- **TypeScript**: `s.toLowerCase()`
- **PHP**: `strtolower(s)`
- **Ruby**: `s.downcase`
- **Dart**: `s.toLowerCase()`
- **PowerShell**: `s.ToLower()`
- **Bash**: `${s,,}`
- **Swift**: `s.lowercased()`
- **Pascal**: `LowerCase(s)`
- **C**: `studio_lower(s)`
- **Cilk**: `studio_lower(s)`
- **Zig**: `studioLower(s)`
- **Lisp**: `(string-downcase s)`
- **Lua**: `string.lower(s)`
- **Perl**: `lc(s)`
- **SQL (PostgreSQL)**: `lower(s)`
- **RPG (ILE free-form)**: `%lower(s)`
- **Lean 4**: `s.toLower`
- **Julia**: `lowercase(s)`
- **Assembly (x86-64)**: `not available (no allocator)`

### `fn.str.trim` — Trim

Transform · parameters: Text (string) · returns: Result (string)

Strips spaces, tabs and newlines from both ends of the text. The usual first step before parsing user input.

- **Python**: `str.strip(s)`
- **C++**: `studio_trim(s)`
- **C#**: `s.Trim()`
- **Go**: `strings.TrimSpace(s)`
- **Rust**: `s.trim().to_string()`
- **Java**: `s.trim()`
- **JavaScript**: `s.trim()`
- **TypeScript**: `s.trim()`
- **PHP**: `trim(s)`
- **Ruby**: `s.strip`
- **Dart**: `s.trim()`
- **PowerShell**: `s.Trim()`
- **Bash**: `$(studio_trim s)`
- **Swift**: `s.trimmingCharacters(in: .whitespacesAndNewlines)`
- **Pascal**: `Trim(s)`
- **C**: `studio_trim(s)`
- **Cilk**: `studio_trim(s)`
- **Zig**: `std.mem.trim(u8, s, " \t\r\n")`
- **Lisp**: `(string-trim '(#\Space #\Tab #\Newline) s)`
- **Lua**: `dc_trim(s) · ^%s+ / %s+$ gsub`
- **Perl**: `dc_trim(s)`
- **SQL (PostgreSQL)**: `btrim(s)`
- **RPG (ILE free-form)**: `%trim(s)`
- **Lean 4**: `s.trim`
- **Julia**: `strip(s)`
- **Assembly (x86-64)**: `not available (no allocator)`

### `fn.str.replace` — Replace

Transform · parameters: Text (string), Find (string), Replace with (string) · returns: Result (string)

Returns a copy of the text with every occurrence of Find replaced by Replace with. Replacing with an empty string deletes the occurrences.

- **Python**: `str.replace(s, old, new)`
- **C++**: `studio_replace(s, from, to)`
- **C#**: `s.Replace(old, new)`
- **Go**: `strings.ReplaceAll(s, old, new)`
- **Rust**: `s.replace(old, new)`
- **Java**: `s.replace(from, to)`
- **JavaScript**: `s.split(from).join(to) · replaces every match`
- **TypeScript**: `s.split(from).join(to) · replaces every match`
- **PHP**: `str_replace(from, to, s) · replaces every match`
- **Ruby**: `s.gsub(from, to)`
- **Dart**: `s.replaceAll(from, to)`
- **PowerShell**: `s.Replace(from, to)`
- **Bash**: `$(studio_replace s from to)`
- **Swift**: `s.replacingOccurrences(of: from, with: to)`
- **Pascal**: `StringReplace(s, from, to, [rfReplaceAll])`
- **C**: `studio_replace(s, from, to)`
- **Cilk**: `studio_replace(s, from, to)`
- **Zig**: `studioReplace(s, from, to)`
- **Lisp**: `(with-output-to-string …) · search/subseq loop`
- **Lua**: `dc_replace(s, from, to) · plain-text find`
- **Perl**: `dc_replace(s, from, to) · s/\Q…\E/…/g`
- **SQL (PostgreSQL)**: `replace(s, from, to)`
- **Lean 4**: `s.replace from to`
- **Julia**: `replace(s, from => to)`
- **Assembly (x86-64)**: `not available (no allocator)`

### `fn.str.contains` — Contains

Search · parameters: Text (string), Needle (string) · returns: Result (boolean)

Returns true when Needle appears anywhere inside the text. Pairs naturally with an If node for validation.

- **Python**: `needle in s`
- **C++**: `s.find(needle) != std::string::npos`
- **C#**: `s.Contains(needle)`
- **Go**: `strings.Contains(s, needle)`
- **Rust**: `s.contains(needle)`
- **Java**: `s.contains(needle)`
- **JavaScript**: `s.includes(needle)`
- **TypeScript**: `s.includes(needle)`
- **PHP**: `str_contains(s, needle) · PHP 8`
- **Ruby**: `s.include?(needle)`
- **Dart**: `s.contains(needle)`
- **PowerShell**: `s.Contains(needle)`
- **Bash**: `studio_contains s needle`
- **Swift**: `s.contains(needle)`
- **Pascal**: `(Pos(needle, s) > 0)`
- **Lua**: `string.find(s, needle, 1, true) ~= nil`
- **Perl**: `index(s, needle) >= 0`
- **SQL (PostgreSQL)**: `position(needle in s) > 0`
- **RPG (ILE free-form)**: `%scan(needle : s) > 0`
- **Julia**: `occursin(needle, s)`
- **Assembly (x86-64)**: `not available (no allocator)`

### `fn.str.startsWith` — Starts With

Search · parameters: Text (string), Prefix (string) · returns: Result (boolean)

Returns true when the text begins with Prefix. Common for checking command names and file extensions.

- **Python**: `str.startswith(s, prefix)`
- **C++**: `s.rfind(prefix, 0) == 0`
- **C#**: `s.StartsWith(prefix)`
- **Go**: `strings.HasPrefix(s, prefix)`
- **Rust**: `s.starts_with(prefix)`
- **Java**: `s.startsWith(prefix)`
- **JavaScript**: `s.startsWith(prefix)`
- **TypeScript**: `s.startsWith(prefix)`
- **PHP**: `str_starts_with(s, prefix) · PHP 8`
- **Ruby**: `s.start_with?(prefix)`
- **Dart**: `s.startsWith(prefix)`
- **PowerShell**: `s.StartsWith(prefix)`
- **Bash**: `studio_starts s prefix`
- **Swift**: `s.hasPrefix(prefix)`
- **Pascal**: `(Copy(s, 1, Length(prefix)) = prefix)`
- **Lua**: `string.sub(s, 1, #prefix) == prefix`
- **Perl**: `substr(s, 0, length(prefix)) eq prefix`
- **SQL (PostgreSQL)**: `left(s, length(prefix)) = prefix`
- **Julia**: `startswith(s, prefix)`
- **Assembly (x86-64)**: `not available (no allocator)`

### `fn.str.endsWith` — Ends With

Search · parameters: Text (string), Suffix (string) · returns: Result (boolean)

Returns true when the text ends with Suffix. The counterpart of Starts With.

- **Python**: `str.endswith(s, suffix)`
- **C++**: `studio_ends_with(s, suffix)`
- **C#**: `s.EndsWith(suffix)`
- **Go**: `strings.HasSuffix(s, suffix)`
- **Rust**: `s.ends_with(suffix)`
- **Java**: `s.endsWith(suffix)`
- **JavaScript**: `s.endsWith(suffix)`
- **TypeScript**: `s.endsWith(suffix)`
- **PHP**: `str_ends_with(s, suffix) · PHP 8`
- **Ruby**: `s.end_with?(suffix)`
- **Dart**: `s.endsWith(suffix)`
- **PowerShell**: `s.EndsWith(suffix)`
- **Bash**: `studio_ends s suffix`
- **Swift**: `s.hasSuffix(suffix)`
- **Pascal**: `EndsStr(suffix, s)`
- **Lua**: `string.sub(s, -#suffix) == suffix`
- **Perl**: `substr(s, -length(suffix)) eq suffix`
- **SQL (PostgreSQL)**: `right(s, length(suffix)) = suffix`
- **Julia**: `endswith(s, suffix)`
- **Assembly (x86-64)**: `not available (no allocator)`

### `fn.str.indexOf` — Find Substring

Search · parameters: Text (string), Needle (string) · returns: Position (number)

Returns the zero-based position of Needle inside the text, or -1 when it is not present. Useful for slicing and for detecting separators.

- **Python**: `str.find(s, needle)`
- **C++**: `s.find(needle) as long long`
- **C#**: `s.IndexOf(needle)`
- **Go**: `strings.Index(s, needle)`
- **Rust**: `s.find(needle)`
- **Java**: `(long) s.indexOf(needle)`
- **JavaScript**: `s.indexOf(needle) · -1 when absent`
- **TypeScript**: `s.indexOf(needle) · -1 when absent`
- **PHP**: `strpos(s, needle) · -1 when absent`
- **Ruby**: `s.index(needle) \|\| -1`
- **Dart**: `s.indexOf(needle)`
- **PowerShell**: `s.IndexOf(needle)`
- **Bash**: `$(studio_index s needle)`
- **Swift**: `studioIndex(s, needle)`
- **Pascal**: `(Pos(needle, s) - 1)`
- **Lua**: `string.find(s, needle, 1, true) - 1`
- **Perl**: `index(s, needle) · -1 when absent`
- **SQL (PostgreSQL)**: `position(needle in s) - 1`
- **Julia**: `studio_index_of(s, needle)`
- **Assembly (x86-64)**: `not available (no allocator)`

### `fn.str.charAt` — Character At

Access · parameters: Text (string), Index (number) · returns: Character (string)

Returns the single-character text at the given zero-based index. Keep the index inside the string's length to avoid an error.

- **Python**: `s[i]`
- **C++**: `std::string(1, s.at(i))`
- **C#**: `s[i].ToString()`
- **Go**: `string([]rune(s)[i])`
- **Rust**: `s.chars().nth(i)`
- **Java**: `String.valueOf(s.charAt((int) i))`
- **JavaScript**: `s[i]`
- **TypeScript**: `s[i]`
- **PHP**: `substr(s, i, 1)`
- **Ruby**: `s[i]`
- **Dart**: `s[i]`
- **PowerShell**: `s[i]`
- **Bash**: `$(studio_char s i)`
- **Swift**: `String(Array(s)[i])`
- **Pascal**: `s[i + 1]`
- **Lua**: `string.sub(s, i + 1, i + 1)`
- **Perl**: `substr(s, i, 1)`
- **SQL (PostgreSQL)**: `substr(s, i + 1, 1)`
- **Julia**: `studio_char_at(s, i)`
- **Assembly (x86-64)**: `not available (no allocator)`

### `fn.str.substring` — Substring

Access · parameters: Text (string), Start (number), Length (number) · returns: Slice (string)

Returns Length characters starting at Start (zero-based). Asking for more characters than remain returns what is available in Python and C++; other targets require the range to be valid.

- **Python**: `s[start:start + len]`
- **C++**: `s.substr(start, len)`
- **C#**: `s.Substring(start, len)`
- **Go**: `s[start : start + len]`
- **Rust**: `s.chars().skip(start).take(len)`
- **Java**: `s.substring((int) start, (int) (start + len))`
- **JavaScript**: `s.slice(start, start + len)`
- **TypeScript**: `s.slice(start, start + len)`
- **PHP**: `substr(s, start, len)`
- **Ruby**: `s[start, len]`
- **Dart**: `s.substring(start, start + len)`
- **PowerShell**: `s.Substring(start, len)`
- **Bash**: `$(studio_sub s start len)`
- **Swift**: `String(Array(s)[start..<(start + len)])`
- **Pascal**: `Copy(s, start + 1, len)`
- **Lua**: `string.sub(s, start + 1, start + len)`
- **Perl**: `substr(s, start, len)`
- **SQL (PostgreSQL)**: `substr(s, start + 1, len)`
- **Julia**: `studio_substring(s, start, len)`
- **Assembly (x86-64)**: `not available (no allocator)`

### `fn.str.split` — Split Text

Build · parameters: Text (string), Separator (string) · returns: Items (list)

Cuts Text wherever Separator appears and returns the pieces as a list of text, the way a spreadsheet splits a CSV row. The separator is matched literally by this catalog's emitters and must not be empty; a text with no separator becomes a one-item list. Pair it with List Length to count fields, Get Item to pick one, or Join Text to write them back with a different separator.

- **Python**: `s.split(sep)`
- **C++**: `studio_split(s, sep)`
- **C#**: `s.Split(new[] { sep }, StringSplitOptions.None)`
- **Go**: `strings.Split(s, sep)`
- **Rust**: `s.split(sep).collect::<Vec<String>>()`
- **Java**: `Arrays.asList(s.split(sep))`
- **JavaScript**: `s.split(sep)`
- **TypeScript**: `s.split(sep)`
- **PHP**: `explode(sep, s)`
- **Ruby**: `s.split(sep)`
- **Dart**: `s.split(sep)`
- **PowerShell**: `s -split [regex]::Escape(sep)`
- **Swift**: `s.components(separatedBy: sep)`
- **Pascal**: `SplitString(s, sep)`
- **Lua**: `dc_split(s, sep) · literal separator`
- **Perl**: `dc_split(s, sep) · a list in list context`
- **Julia**: `String.(split(s, sep))`

### `fn.str.join` — Join Text

Build · parameters: Items (list), Separator (string) · returns: Text (string)

Puts a list of text back together, placing Separator between neighbours: `["a", "b"]` joined with `-` is `a-b`. This is the inverse of Split Text and the usual last step before printing a row, a path or a comma-separated report. The list must hold text, not numbers; convert with To Text first.

- **Python**: `sep.join(items)`
- **C++**: `studio_join(items, sep)`
- **C#**: `string.Join(sep, items)`
- **Go**: `strings.Join(items, sep)`
- **Rust**: `items.join(sep)`
- **Java**: `String.join(sep, items)`
- **JavaScript**: `list.join(sep)`
- **TypeScript**: `list.join(sep)`
- **PHP**: `implode(sep, list)`
- **Ruby**: `list.join(sep)`
- **Dart**: `list.join(sep)`
- **PowerShell**: `list -join sep`
- **Swift**: `list.joined(separator: sep)`
- **Pascal**: `StudioJoin(list, sep)`
- **Lua**: `dc_join(list, sep) · table.concat`
- **Perl**: `join(sep, list)`
- **Julia**: `join(list, sep)`

### `fn.str.repeat` — Repeat Text

Build · parameters: Text (string), Times (number) · returns: Result (string)

Returns Text written Times times in a row: `-` repeated twelve times is a divider. A count of zero or less produces an empty string, so a loop-free pattern is safe to build from a computed count.

- **Python**: `s * n`
- **C++**: `studio_repeat(s, n)`
- **C#**: `StudioRepeat(s, n)`
- **Go**: `strings.Repeat(s, int(n))`
- **Rust**: `s.repeat(n as usize)`
- **Java**: `studioRepeat(s, n)`
- **JavaScript**: `s.repeat(n)`
- **TypeScript**: `s.repeat(n)`
- **PHP**: `str_repeat(s, n)`
- **Ruby**: `s * n`
- **Dart**: `s * n`
- **PowerShell**: `s * n`
- **Swift**: `String(repeating: s, count: n)`
- **Pascal**: `DupeString(s, Trunc(n))`
- **Lisp**: `(format nil "~v@{~a~:*~}" n s)`
- **Lua**: `dc_repeat(s, n)`
- **Perl**: `s x n`
- **Julia**: `repeat(s, n)`

### `fn.str.charCode` — Character Code

Access · parameters: Text (string), Index (number) · returns: Code (number)

Returns the code point of the character at Index as a whole number: `A` is 65 in every target here, because they all agree on ASCII. Use it to classify input, to shift letters in a cipher, or to compare characters as numbers. Out-of-range indices read as 0 instead of failing.

- **Python**: `ord(s[i])`
- **C++**: `studio_char_code(s, i)`
- **C#**: `(long) s[(int) i]`
- **Go**: `int64([]rune(s)[i])`
- **Rust**: `s.chars().nth(i).map(...).unwrap_or(0)`
- **Java**: `(long) s.charAt((int) i)`
- **JavaScript**: `s.charCodeAt(i) · 0 when out of range`
- **TypeScript**: `s.charCodeAt(i) · 0 when out of range`
- **PHP**: `ord(substr(s, i, 1))`
- **Ruby**: `s.bytes[i] \|\| 0`
- **Dart**: `s.codeUnitAt(i)`
- **PowerShell**: `[int][char](s[i])`
- **Swift**: `Array(s)[i].asciiValue`
- **Pascal**: `Ord(s[i + 1]) · strings are 1-based`
- **Lua**: `string.byte(s, i + 1) · strings are 1-based`
- **Perl**: `ord(substr(s, i, 1))`
- **Julia**: `studio_char_code(s, i)`

## Values (standard library)

### `fn.str.toText` — To Text

Conversion · parameters: Value (any) · returns: Text (string)

Formats a number, boolean or list as text so it can be concatenated, printed as a label, or passed to a string function.

- **Python**: `str(v)`
- **C++**: `std::to_string(v)`
- **C#**: `v.ToString()`
- **Go**: `fmt.Sprint(v)`
- **Rust**: `format!("{}", v)`
- **Java**: `String.valueOf(v)`
- **JavaScript**: `String(v)`
- **TypeScript**: `String(v)`
- **PHP**: `(string) v`
- **Ruby**: `v.to_s`
- **Dart**: `v.toString()`
- **PowerShell**: `[string] v`
- **Bash**: `${v}`
- **Swift**: `String(describing: v)`
- **Pascal**: `StudioNum(v)`
- **Lua**: `tostring(v)`
- **Perl**: `'' . v`
- **SQL (PostgreSQL)**: `v::text`
- **Julia**: `string(v)`
- **Assembly (x86-64)**: `not available (no allocator)`

### `fn.str.toNumber` — To Number

Conversion · parameters: Text (string) · returns: Number (number)

Reads a number from text. Invalid or empty input falls back to 0 in the targets that allow it; C++ throws on unparsable text, so trim and validate first.

- **Python**: `int(s)`
- **C++**: `std::stoll(s)`
- **C#**: `StudioToLong(s)`
- **Go**: `strconv.Atoi(s)`
- **Rust**: `s.trim().parse::<i64>()`
- **Java**: `studioToInt(s)`
- **JavaScript**: `Number.parseInt(s, 10)`
- **TypeScript**: `Number.parseInt(s, 10)`
- **PHP**: `intval(s)`
- **Ruby**: `s.to_i`
- **Dart**: `int.parse(s)`
- **PowerShell**: `[int] s`
- **Bash**: `$(( s ))`
- **Swift**: `Int(s) ?? 0`
- **Pascal**: `StrToFloat(s)`
- **C**: `atoll(s)`
- **Cilk**: `atoll(s)`
- **Zig**: `std.fmt.parseInt(i64, s, 10)`
- **Lua**: `tonumber(s) or 0`
- **Perl**: `s + 0`
- **SQL (PostgreSQL)**: `CASE WHEN s ~ '^[[:space:]]*-?[0-9]+[[:space:]]*$' THEN btrim(s)::bigint ELSE 0 END`
- **Julia**: `parse(Int, s)`
- **Assembly (x86-64)**: `not available (no allocator)`

### `fn.value.property` — Property

Object · parameters: Object (any) · returns: Value (any)

Reads Name from the connected object: `object.name`. Python attributes, C#/Java fields and Rust struct members all share this shape. Use it for anything a script reaches into, such as `token.pos_` or `args.input`.

- **Python**: `object.name`
- **C++**: `object.field`
- **C#**: `object.Property`
- **Go**: `object.Field`
- **Rust**: `object.field`
- **Java**: `object.field`
- **JavaScript**: `object.field`
- **TypeScript**: `object.field`
- **PHP**: `object->field`
- **Ruby**: `object["field"]`
- **Dart**: `object["field"]`
- **PowerShell**: `object["field"]`
- **Swift**: `object["field"]`
- **Lua**: `object.field`
- **Perl**: `object->{field}`
- **SQL (PostgreSQL)**: `record.field`
- **Julia**: `object["field"]`

### `fn.method.call` — Method Call

Object · parameters: Object (any), Argument 1 (any), Argument 2 (any), Argument 3 (any) · returns: Value (any)

Calls `object.name(arguments…)`. Wire the receiver into Object and up to three values into the argument pins; arguments beyond three, keyword arguments like `encoding="utf-8"` and starred arguments go in the Extra field verbatim. This is the node that keeps real library calls in the graph (`text.read_text(encoding="utf-8")`, `rows.extend(other)`) instead of raw text.

- **Python**: `object.method(args)`
- **C++**: `object.method(args)`
- **C#**: `object.Method(args)`
- **Go**: `object.Method(args)`
- **Rust**: `object.method(args)`
- **Java**: `object.method(args)`
- **JavaScript**: `object.method(args)`
- **TypeScript**: `object.method(args)`
- **PHP**: `object->method(args)`
- **Ruby**: `object.method(args)`
- **Dart**: `object.method(args)`
- **PowerShell**: `object.Method(args)`
- **Lua**: `object:method(args)`
- **Perl**: `object->method(args)`
- **SQL (PostgreSQL)**: `object.method(args)`
- **Julia**: `object.method(args)`

### `fn.time.now` — Now

Time · parameters: none · returns: Milliseconds (number)

Returns the current time as a whole number of milliseconds since the Unix epoch, the value every target's clock can produce without a date library. Subtract two readings to measure how long a step took: elapsed = Now - started. The value is not repeatable, so a program that prints it cannot be compared line for line.

- **Python**: `int(time.time() * 1000)`
- **C++**: `system_clock::now().time_since_epoch() in ms`
- **C#**: `DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()`
- **Go**: `time.Now().UnixMilli()`
- **Rust**: `SystemTime::now().duration_since(UNIX_EPOCH)`
- **Java**: `System.currentTimeMillis()`
- **JavaScript**: `Date.now()`
- **TypeScript**: `Date.now()`
- **PHP**: `(int) (microtime(true) * 1000)`
- **Ruby**: `(Time.now.to_f * 1000).to_i`
- **Dart**: `DateTime.now().millisecondsSinceEpoch`
- **PowerShell**: `[DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()`
- **Swift**: `Int64(Date().timeIntervalSince1970 * 1000)`
- **Lua**: `os.time() * 1000 · whole seconds`
- **Perl**: `int(time() * 1000)`
- **Julia**: `time()`

## Data Structures (standard library)

### `fn.list.append` — Append

Modify · parameters: List (list), Value (number) · returns: List (list)

Produces a new list with Value added at the end. The source list is left unchanged, which keeps flows predictable when a list feeds several branches.

- **Python**: `list + [value]`
- **C++**: `studio_append(list, value)`
- **C#**: `StudioAppend(list, value)`
- **Go**: `append(list, value)`
- **Rust**: `{ let mut t = list.clone(); t.push(value); t }`
- **Java**: `studioAppend(list, value)`
- **JavaScript**: `[...list, value] · a new array`
- **TypeScript**: `[...list, value] · a new array`
- **PHP**: `array_merge(list, [value]) · a new array`
- **Ruby**: `list + [value]`
- **Dart**: `[...list, value]`
- **PowerShell**: `@(list + @(value))`
- **Swift**: `list + [value]`
- **Lua**: `dc_append(list, value)`
- **Perl**: `(list, value)`
- **SQL (PostgreSQL)**: `list \|\| value`
- **Julia**: `push!(list, value)`
- **Assembly (x86-64)**: `not available (no allocator)`

### `fn.list.sort` — Sort

Order · parameters: List (list) · returns: List (list)

Produces a new list with the items in ascending order, leaving the original untouched. Lists are integer lists in the compiled targets.

- **Python**: `sorted(list)`
- **C++**: `studio_sort(list)`
- **C#**: `StudioSort(list)`
- **Go**: `studioSort(list)`
- **Rust**: `{ let mut t = list.clone(); t.sort(); t }`
- **Java**: `studioSort(list)`
- **JavaScript**: `[...list].sort((a, b) => a - b)`
- **TypeScript**: `[...list].sort((a, b) => a - b)`
- **PHP**: `dc_sort(list) · usort with <=>`
- **Ruby**: `list.sort`
- **Dart**: `([...list]..sort())`
- **PowerShell**: `@(list \| Sort-Object)`
- **Bash**: `studio_sort words`
- **Swift**: `list.sorted()`
- **Pascal**: `StudioSortNum(list)`
- **C**: `studio_list_sort(list)`
- **Cilk**: `studio_list_sort(list)`
- **Zig**: `studioListSort(list)`
- **Lisp**: `(sort (copy-list list) #'<)`
- **Lua**: `dc_sort(list) · table.sort`
- **Perl**: `sort { $a <=> $b } list`
- **SQL (PostgreSQL)**: `ARRAY(SELECT x FROM unnest(list) AS x ORDER BY x)`
- **Lean 4**: `studioSortInts list`
- **Julia**: `sort(list)`
- **Assembly (x86-64)**: `not available (no allocator)`

### `fn.list.reverse` — Reverse

Order · parameters: List (list) · returns: List (list)

Produces a new list with the items in reverse order, leaving the original untouched.

- **Python**: `list[::-1]`
- **C++**: `studio_reverse(list)`
- **C#**: `StudioReverse(list)`
- **Go**: `studioReverse(list)`
- **Rust**: `{ let mut t = list.clone(); t.reverse(); t }`
- **Java**: `studioReverse(list)`
- **JavaScript**: `[...list].reverse()`
- **TypeScript**: `[...list].reverse()`
- **PHP**: `dc_reverse(list)`
- **Ruby**: `list.reverse`
- **Dart**: `list.reversed.toList()`
- **PowerShell**: `@(list \| Select-Object -Last ([int]::MaxValue))`
- **Bash**: `studio_reverse words`
- **Swift**: `list.reversed()`
- **Pascal**: `StudioReverse(list)`
- **C**: `studio_list_reverse(list)`
- **Cilk**: `studio_list_reverse(list)`
- **Zig**: `studioListReverse(list)`
- **Lisp**: `(reverse list)`
- **Lua**: `dc_reverse(list)`
- **Perl**: `reverse list`
- **SQL (PostgreSQL)**: `ARRAY(SELECT x FROM unnest(list) WITH ORDINALITY AS t(x, n) ORDER BY n DESC)`
- **Lean 4**: `list.reverse`
- **Julia**: `reverse(list)`
- **Assembly (x86-64)**: `not available (no allocator)`

### `fn.list.get` — Get Item

Access · parameters: List (list), Index (number) · returns: Item (number)

Returns the item at the given zero-based position. Keep the index within the list length; out-of-range reads are an error or a panic in most targets.

- **Python**: `list[i]`
- **C++**: `list.at(i)`
- **C#**: `list[i]`
- **Go**: `list[i]`
- **Rust**: `list[i as usize]`
- **Java**: `list.get((int) i)`
- **JavaScript**: `list[i]`
- **TypeScript**: `list[i]`
- **PHP**: `list[i]`
- **Ruby**: `list[i]`
- **Dart**: `list[i]`
- **PowerShell**: `list[i]`
- **Swift**: `list[i]`
- **Pascal**: `list[Trunc(i)]`
- **C**: `studio_list_get(list, i)`
- **Cilk**: `studio_list_get(list, i)`
- **Zig**: `studioListGet(list, i)`
- **Lisp**: `(nth i list)`
- **Lua**: `list[i + 1] · tables are 1-based`
- **Perl**: `list[i]`
- **SQL (PostgreSQL)**: `list[i + 1]`
- **Julia**: `list[i + 1]`
- **Assembly (x86-64)**: `not available (no allocator)`

### `fn.list.contains` — List Contains

Search · parameters: List (list), Value (number) · returns: Result (boolean)

Returns true when Value appears at least once in the list. Pairs with an If node to guard an index read.

- **Python**: `value in list`
- **C++**: `std::find(...) != end`
- **C#**: `list.Contains(value)`
- **Go**: `studioContains(list, value)`
- **Rust**: `list.contains(&value)`
- **Java**: `list.contains(value)`
- **JavaScript**: `list.includes(value)`
- **TypeScript**: `list.includes(value)`
- **PHP**: `dc_index(list, value) >= 0`
- **Ruby**: `list.include?(value)`
- **Dart**: `list.contains(value)`
- **PowerShell**: `list -contains value`
- **Swift**: `list.contains(value)`
- **Pascal**: `StudioHas(list, value)`
- **C**: `studio_list_has(list, value)`
- **Cilk**: `studio_list_has(list, value)`
- **Zig**: `studioListHas(list, value)`
- **Lisp**: `(if (member value list) t nil)`
- **Lua**: `dc_index(list, value) >= 0`
- **Perl**: `dc_index([list], value) >= 0`
- **SQL (PostgreSQL)**: `value = ANY(list)`
- **Julia**: `value in list`
- **Assembly (x86-64)**: `not available (no allocator)`

### `fn.list.sum` — Sum

Aggregate · parameters: List (list) · returns: Total (number)

Returns the total of all items in the list. An empty list sums to 0.

- **Python**: `sum(list)`
- **C++**: `studio_sum(list)`
- **C#**: `StudioSum(list)`
- **Go**: `studioSum(list)`
- **Rust**: `list.iter().sum::<i64>()`
- **Java**: `studioSum(list)`
- **JavaScript**: `list.reduce((a, b) => a + b, 0)`
- **TypeScript**: `list.reduce((a, b) => a + b, 0)`
- **PHP**: `dc_sum(list)`
- **Ruby**: `list.sum`
- **Dart**: `list.fold(0, (a, b) => a + b)`
- **PowerShell**: `(list \| Measure-Object -Sum).Sum`
- **Bash**: `studio_sum words`
- **Swift**: `list.reduce(0, +)`
- **Pascal**: `StudioSum(list)`
- **C**: `studio_list_sum(list)`
- **Cilk**: `studio_list_sum(list)`
- **Zig**: `studioListSum(list)`
- **Lisp**: `(reduce #'+ list)`
- **Lua**: `dc_sum(list)`
- **Perl**: `dc_sum([list])`
- **SQL (PostgreSQL)**: `COALESCE((SELECT sum(x)::bigint FROM unnest(list) AS x), 0)`
- **Lean 4**: `list.sum`
- **Julia**: `sum(list)`
- **Assembly (x86-64)**: `not available (no allocator)`

### `fn.list.min` — List Minimum

Aggregate · parameters: List (list) · returns: Smallest (number)

Returns the smallest number in the list: the lowest score, the earliest reading, the floor of a range. An empty list has no minimum, so the compiled targets return 0 and Python raises ValueError; guard with List Length when the list can be empty.

- **Python**: `min(list)`
- **C++**: `studio_min(list)`
- **C#**: `StudioMin(list)`
- **Go**: `slices.Min(list) · Go 1.21+`
- **Rust**: `list.iter().min()`
- **Java**: `Collections.min(list)`
- **JavaScript**: `Math.min(...list)`
- **TypeScript**: `Math.min(...list)`
- **PHP**: `min(list)`
- **Ruby**: `list.min`
- **Dart**: `list.reduce((a, b) => a < b ? a : b)`
- **PowerShell**: `(list \| Measure-Object -Minimum).Minimum`
- **Swift**: `list.min() ?? 0`
- **Lisp**: `(reduce #'min list)`
- **Lua**: `math.min(table.unpack(list))`
- **Perl**: `List::Util::min(list) · use List::Util`
- **SQL (PostgreSQL)**: `min(x) over unnest(list)`
- **Julia**: `minimum(list)`

### `fn.list.max` — List Maximum

Aggregate · parameters: List (list) · returns: Largest (number)

Returns the largest number in the list: the highest score, the peak reading, the ceiling of a range. An empty list has no maximum, so the compiled targets return 0 and Python raises ValueError; guard with List Length when the list can be empty.

- **Python**: `max(list)`
- **C++**: `studio_max(list)`
- **C#**: `StudioMax(list)`
- **Go**: `slices.Max(list) · Go 1.21+`
- **Rust**: `list.iter().max()`
- **Java**: `Collections.max(list)`
- **JavaScript**: `Math.max(...list)`
- **TypeScript**: `Math.max(...list)`
- **PHP**: `max(list)`
- **Ruby**: `list.max`
- **Dart**: `list.reduce((a, b) => a > b ? a : b)`
- **PowerShell**: `(list \| Measure-Object -Maximum).Maximum`
- **Swift**: `list.max() ?? 0`
- **Lisp**: `(reduce #'max list)`
- **Lua**: `math.max(table.unpack(list))`
- **Perl**: `List::Util::max(list) · use List::Util`
- **SQL (PostgreSQL)**: `max(x) over unnest(list)`
- **Julia**: `maximum(list)`

### `fn.list.indexOf` — List Find

Search · parameters: List (list), Value (number) · returns: Position (number)

Returns the zero-based position of the first matching item, or -1 when the value is not present.

- **Python**: `list.index(value)`
- **C++**: `studio_index_of(list, value)`
- **C#**: `list.IndexOf(value)`
- **Go**: `studioIndexOf(list, value)`
- **Rust**: `list.iter().position(...)`
- **Java**: `studioIndexOf(list, value)`
- **JavaScript**: `list.indexOf(value)`
- **TypeScript**: `list.indexOf(value)`
- **PHP**: `dc_index(list, value) · -1 when absent`
- **Ruby**: `list.index(value) \|\| -1`
- **Dart**: `list.indexOf(value)`
- **PowerShell**: `[array]::IndexOf(list, value)`
- **Swift**: `(list.firstIndex(of: value) ?? -1)`
- **Lua**: `dc_index(list, value) · -1 when absent`
- **Perl**: `dc_index([list], value)`
- **SQL (PostgreSQL)**: `COALESCE((SELECT (t.n - 1)::bigint FROM unnest(list) WITH ORDINALITY AS t(x, n) WHERE t.x = value LIMIT 1), -1)`
- **Julia**: `studio_list_index_of(list, value)`
- **Assembly (x86-64)**: `not available (no allocator)`

### `fn.list.slice` — Slice

Access · parameters: List (list), Start (number), End (number) · returns: Result (list)

Copies the elements from Start (inclusive) to End (exclusive): Python's `items[start:end]`. Use Sliced From or Sliced To when one of the bounds is open.

- **Python**: `items[start:end]`
- **C++**: `std::vector<int>(begin() + start, begin() + end)`
- **C#**: `items.GetRange(start, end - start)`
- **Go**: `items[start:end]`
- **Rust**: `items[start..end].to_vec()`
- **Java**: `items.subList(start, end)`
- **JavaScript**: `list.slice(start, stop)`
- **TypeScript**: `list.slice(start, stop)`
- **PHP**: `dc_slice(list, start, stop)`
- **Ruby**: `list[start...stop]`
- **Dart**: `list.sublist(start, stop)`
- **PowerShell**: `@(list[start..(stop - 1)])`
- **Swift**: `Array(list[start..<stop])`
- **Lua**: `dc_slice(list, start, stop)`
- **Perl**: `list[start .. end - 1]`
- **SQL (PostgreSQL)**: `items[(start + 1):(end)]`
- **Julia**: `list[start + 1:stop]`

### `fn.list.sliceFrom` — Sliced From

Access · parameters: List (list), Start (number) · returns: Result (list)

Copies everything from Start onwards: Python's `items[start:]`, or C-like `items[start..]`.

- **Python**: `items[start:]`
- **C++**: `std::vector<int>(begin() + start, end())`
- **C#**: `items.GetRange(start, items.Count - start)`
- **Go**: `items[start:]`
- **Rust**: `items[start..].to_vec()`
- **Java**: `items.subList(start, items.size())`
- **JavaScript**: `list.slice(start)`
- **TypeScript**: `list.slice(start)`
- **PHP**: `dc_slice_from(list, start)`
- **Ruby**: `list[start..]`
- **Dart**: `list.sublist(start)`
- **PowerShell**: `@(list[start..(list.Count - 1)])`
- **Swift**: `Array(list[start...])`
- **Lua**: `dc_slice_from(list, start)`
- **Perl**: `@{ dc_slice_from([list], start) }`
- **SQL (PostgreSQL)**: `items[(start + 1):cardinality(items)]`
- **Julia**: `list[start + 1:end]`

### `fn.list.sliceTo` — Sliced To

Access · parameters: List (list), End (number) · returns: Result (list)

Copies everything before End: Python's `items[:end]`, or C-like `items[..end]`.

- **Python**: `items[:end]`
- **C++**: `std::vector<int>(begin(), begin() + end)`
- **C#**: `items.GetRange(0, end)`
- **Go**: `items[:end]`
- **Rust**: `items[..end].to_vec()`
- **Java**: `items.subList(0, end)`
- **JavaScript**: `list.slice(0, stop)`
- **TypeScript**: `list.slice(0, stop)`
- **PHP**: `dc_slice_to(list, stop)`
- **Ruby**: `list[0...stop]`
- **Dart**: `list.sublist(0, stop)`
- **PowerShell**: `@(list[0..(stop - 1)])`
- **Swift**: `Array(list[0..<stop])`
- **Lua**: `dc_slice_to(list, stop)`
- **Perl**: `@{ dc_slice_to([list], end) }`
- **SQL (PostgreSQL)**: `items[1:end]`
- **Julia**: `list[1:stop]`

### `fn.list.concat` — Join Lists

Build · parameters: First (list), Second (list) · returns: Result (list)

Returns a new list holding every item of the first list, then every item of the second. This is what a script writes as `a + b` or as a literal with a spread: `(head, *tail)`.

- **Python**: `a + b`
- **C++**: `studio_concat(a, b)`
- **C#**: `StudioConcat(a, b)`
- **Go**: `append(a, b...)`
- **Rust**: `[a, b].concat()`
- **Java**: `studioConcat(a, b)`
- **JavaScript**: `a.concat(b)`
- **TypeScript**: `a.concat(b)`
- **PHP**: `array_merge(a, b)`
- **Ruby**: `a + b`
- **Dart**: `[...a, ...b]`
- **PowerShell**: `@(a + b)`
- **Swift**: `a + b`
- **Lua**: `dc_concat(a, b)`
- **Perl**: `(a, b)`
- **SQL (PostgreSQL)**: `a \|\| b`
- **Julia**: `vcat(a, b)`

### `fn.list.insert` — Insert Item

Modify · parameters: List (list), Index (number), Value (number) · returns: List (list)

Produces a new list with Value placed at Index, moving everything from that position one step right. Index 0 puts the item first and an index at the list's length appends it, which is the same rule Python's `list.insert` and JavaScript's `splice` follow. The source list is left unchanged.

- **Python**: `list[:i] + [value] + list[i:]`
- **Rust**: `{ let mut t = list.clone(); t.insert(i as usize, value); t }`
- **JavaScript**: `[...list.slice(0, i), value, ...list.slice(i)]`
- **TypeScript**: `[...list.slice(0, i), value, ...list.slice(i)]`
- **Ruby**: `list.dup.insert(i, value)`
- **PowerShell**: `emitter defined`
- **Swift**: `emitter defined`
- **Lisp**: `(append (subseq list 0 i) (list value) (subseq list i))`
- **Julia**: `insert!(list, i + 1, value)`

### `fn.list.remove` — Remove Item

Modify · parameters: List (list), Index (number) · returns: List (list)

Produces a new list with the item at Index taken out and everything after it moved one step left. An index outside the list changes nothing instead of failing, which keeps a loop that removes while it counts safe.

- **Python**: `list[:i] + list[i + 1:]`
- **Rust**: `{ let mut t = list.clone(); t.remove(i as usize); t }`
- **JavaScript**: `[...list.slice(0, i), ...list.slice(i + 1)]`
- **TypeScript**: `[...list.slice(0, i), ...list.slice(i + 1)]`
- **Ruby**: `list.dup.tap { \|copy\| copy.delete_at(i) }`
- **Lisp**: `(append (subseq list 0 i) (subseq list (1+ i)))`
- **Julia**: `deleteat!(list, i + 1)`

### `fn.list.sortDescending` — Sort Descending

Order · parameters: List (list) · returns: List (list)

The reverse of Sort: the largest item comes first. Sort plus Reverse gives the same list in two steps; this node says the intent once, which is what a leaderboard or a top-three report needs.

- **Python**: `sorted(list, reverse=True)`
- **Rust**: `{ let mut t = list.clone(); t.sort(); t.reverse(); t }`
- **JavaScript**: `[...list].sort((a, b) => b - a)`
- **TypeScript**: `[...list].sort((a, b) => b - a)`
- **Ruby**: `list.sort.reverse`
- **PowerShell**: `emitter defined`
- **Swift**: `emitter defined`
- **Julia**: `sort(list, rev = true)`

## Logic (standard library)

### `fn.logic.ternary` — Choose

Branching · parameters: Condition (boolean), If true (any), If false (any) · returns: Value (any)

The expression form of an If: returns If true when Condition holds and If false otherwise. Use it where a script writes `a if cond else b` (Python) or `cond ? a : b` (C-like) inside a larger expression.

- **Python**: `a if cond else b`
- **C++**: `cond ? a : b`
- **C#**: `cond ? a : b`
- **Go**: `studioChoose(cond, a, b)`
- **Rust**: `if cond { a } else { b }`
- **Java**: `cond ? a : b`
- **JavaScript**: `condition ? a : b`
- **TypeScript**: `condition ? a : b`
- **PHP**: `condition ? a : b`
- **Ruby**: `condition ? a : b`
- **Dart**: `condition ? a : b`
- **PowerShell**: `condition ? a : b`
- **Lua**: `dc_choose(condition, a, b)`
- **Perl**: `condition ? a : b`
- **SQL (PostgreSQL)**: `CASE WHEN cond THEN a ELSE b END`
- **Julia**: `condition ? a : b`

## Data (standard library)

### `fn.json.stringify` — To JSON

JSON · parameters: Value (any) · returns: JSON (string)

Serialises the value to JSON: a record becomes `{"a":1}`, a list `[1,2]`, text is quoted, and booleans become `true`/`false`. The output is compact, with no spaces after `:` or `,`, so the same graph writes the same bytes in every target here. Use it to save state with Write File, to build a log line, or as the body of a request.

- **Python**: `json.dumps(v, separators=(",", ":")) · import json`
- **C#**: `JsonSerializer.Serialize(v) · System.Text.Json`
- **Go**: `studioJson(v) · encoding/json`
- **JavaScript**: `JSON.stringify(v)`
- **TypeScript**: `JSON.stringify(v)`
- **PHP**: `json_encode(v)`
- **Ruby**: `JSON.generate(v) · require "json"`
- **Dart**: `jsonEncode(v) · dart:convert`
- **PowerShell**: `ConvertTo-Json -Compress`
- **Swift**: `JSONSerialization.data(withJSONObject:)`
- **SQL (PostgreSQL)**: `to_jsonb(v)::text`

### `fn.json.parse` — From JSON

JSON · parameters: JSON (string) · returns: Value (any)

Parses JSON text into a value: an object becomes a record, an array a list, a number a number. Only targets with a dynamic value can return one (Python, Go, JavaScript, TypeScript, PHP, Ruby, Dart, PowerShell and SQL); a typed target would have to invent a record shape, so the node is hidden there. Malformed text raises in Python and JavaScript and reads as no value in Go, PHP, Ruby, Dart and SQL.

- **Python**: `json.loads(s) · import json`
- **Go**: `studioParseJson(s) · encoding/json`
- **JavaScript**: `JSON.parse(s)`
- **TypeScript**: `JSON.parse(s)`
- **PHP**: `json_decode(s, true)`
- **Ruby**: `JSON.parse(s) · require "json"`
- **Dart**: `jsonDecode(s) · dart:convert`
- **PowerShell**: `ConvertFrom-Json s`
- **Swift**: `JSONSerialization.jsonObject(with:)`
- **SQL (PostgreSQL)**: `s::jsonb`

## Environment (standard library)

### `fn.env.get` — Environment Variable

System · parameters: Name (string) · returns: Value (string)

Returns the value of the named environment variable, or an empty string when it is not set. This is how a program reads configuration without editing its code: the database URL, the API host, a feature flag, the machine's home directory. Names are looked up at run time, so the same graph behaves differently on each machine and in each shell.

- **Python**: `os.environ.get(name, "") · import os`
- **C++**: `std::getenv(name) · <cstdlib>`
- **C#**: `Environment.GetEnvironmentVariable(name)`
- **Go**: `os.Getenv(name) · os`
- **Rust**: `std::env::var(name).unwrap_or_default()`
- **Java**: `System.getenv(name)`
- **JavaScript**: `process.env[name] ?? ''`
- **TypeScript**: `process.env[name] ?? ''`
- **PHP**: `getenv(name)`
- **Ruby**: `ENV[name]`
- **Dart**: `Platform.environment[name] · dart:io`
- **PowerShell**: `[Environment]::GetEnvironmentVariable(name)`
- **Bash**: `$(printenv NAME)`
- **Swift**: `ProcessInfo.processInfo.environment[name] · Foundation`
- **Pascal**: `GetEnvironmentVariable(name)`
- **C**: `getenv(name)`
- **Cilk**: `getenv(name)`
- **Lisp**: `(sb-ext:posix-getenv name)`
- **Lua**: `os.getenv(name)`
- **Perl**: `$ENV{name}`
- **SQL (PostgreSQL)**: `current_setting(name, true)`
- **Julia**: `get(ENV, name, "")`

## Files (standard library)

### `fn.file.read` — Read File

Read · parameters: Path (string) · returns: Text (string)

Returns the file's contents as one string, with the line endings exactly as they are on disk. A path that does not exist or cannot be read gives an empty string instead of stopping the program, so check the text (or List Length after Split Text) when the file is required. The path is relative to the folder the program runs in.

- **Python**: `open(path).read() when os.path.isfile(path)`
- **C++**: `studio_read_file(path) · ifstream`
- **C#**: `File.ReadAllText(path)`
- **Go**: `studioReadFile(path) · os.ReadFile`
- **Rust**: `std::fs::read_to_string(path)`
- **Java**: `Files.readAllBytes · UTF-8`
- **JavaScript**: `readFileSync(path, "utf8") · node:fs`
- **TypeScript**: `readFileSync(path, "utf8") · node:fs`
- **PHP**: `file_get_contents(path)`
- **Ruby**: `File.read(path)`
- **Dart**: `File(path).readAsStringSync() · dart:io`
- **PowerShell**: `Get-Content -Raw -LiteralPath path`
- **Bash**: `$(cat -- path)`
- **Swift**: `String(contentsOfFile: path, encoding: .utf8)`
- **C**: `studio_read_file(path)`
- **Cilk**: `studio_read_file(path)`
- **Lua**: `io.open(path, "r"):read("a")`
- **Perl**: `slurp a file handle`
- **Julia**: `read(path, String)`

### `fn.file.write` — Write File

Write · parameters: Path (string), Text (string) · returns: nothing

Writes Text to Path as UTF-8, creating the file if it does not exist and replacing it if it does. This is a statement, so it runs where it sits on the flow: connect it between two statements and the write happens at that point, in that order, with nothing wired to a result. The folder must already exist; no target creates parent folders here.

- **Python**: `open(path, "w").write(text)`
- **C++**: `studio_write_file(path, text) · ofstream`
- **C#**: `File.WriteAllText(path, text)`
- **Go**: `studioWriteFile(path, text) · os.WriteFile`
- **Rust**: `std::fs::write(path, text)`
- **Java**: `Files.write · UTF-8`
- **JavaScript**: `writeFileSync(path, text) · node:fs`
- **TypeScript**: `writeFileSync(path, text) · node:fs`
- **PHP**: `file_put_contents(path, text)`
- **Ruby**: `File.write(path, text)`
- **Dart**: `File(path).writeAsStringSync(text) · dart:io`
- **PowerShell**: `Set-Content -LiteralPath path -NoNewline`
- **Swift**: `text.write(toFile: path, atomically: true, encoding: .utf8)`
- **C**: `studio_write_file(path, text)`
- **Cilk**: `studio_write_file(path, text)`
- **Lua**: `io.open(path, "w"):write(text)`
- **Perl**: `open + print`
- **Julia**: `write(path, text)`

## I/O (standard library)

### `fn.io.readline` — Read Line

Read · parameters: none · returns: Line (string)

Reads a line from standard input and returns it without the line ending, the value Python's `input()` produces. The program waits until the user presses Enter, so a graph that reads must have something to feed it: a terminal, a pipe, or a file redirected into the run. This is the node that makes an interactive exercise possible.

- **Python**: `input()`
- **C++**: `std::getline(std::cin, line)`
- **C#**: `Console.ReadLine()`
- **Go**: `bufio.NewReader(os.Stdin).ReadString('\n')`
- **Rust**: `std::io::stdin().read_line(&mut line)`
- **Java**: `new Scanner(System.in).nextLine()`
- **JavaScript**: `readFileSync(0, "utf8").trim() · node:fs`
- **TypeScript**: `readFileSync(0, "utf8").trim() · node:fs`
- **PHP**: `trim(fgets(STDIN))`
- **Ruby**: `(gets \|\| "").chomp`
- **Dart**: `stdin.readLineSync() ?? "" · dart:io`
- **PowerShell**: `Read-Host`
- **Swift**: `readLine() ?? ""`
- **Lua**: `io.read("l") · nil at end of input`
- **Perl**: `dc_read_line() · chomped`
- **Julia**: `readline()`

### `fn.io.readNumber` — Read Number

Read · parameters: none · returns: Number (number)

Reads a line from standard input and parses it as a whole number, the value Python's `int(input())` produces. A line that is not a number stops a Python program with a ValueError and becomes 0 in the targets that parse leniently, so validate with To Number when the input is not under your control. Read Line plus To Number is the same thing written in two nodes.

- **Python**: `int(input())`
- **C++**: `std::stoll(std::getline(std::cin, line))`
- **C#**: `long.Parse(Console.ReadLine())`
- **Go**: `strconv.Atoi(readLine())`
- **Rust**: `line.trim().parse::<i64>()`
- **Java**: `Long.parseLong(new Scanner(System.in).nextLine())`
- **JavaScript**: `Number.parseInt(readFileSync(0, "utf8"), 10) \|\| 0`
- **TypeScript**: `Number.parseInt(readFileSync(0, "utf8"), 10) \|\| 0`
- **PHP**: `intval(fgets(STDIN))`
- **Ruby**: `gets.to_i`
- **Dart**: `int.tryParse(stdin.readLineSync() ?? "") ?? 0`
- **PowerShell**: `[long] (Read-Host)`
- **Swift**: `Int(readLine() ?? "") ?? 0`
- **Lua**: `tonumber(io.read("l")) or 0`
- **Perl**: `dc_read_line() + 0`
- **Julia**: `studio_read_number()`

---

Per-language limits and runtime helpers: [languages.md](languages.md). Import behaviour: [importing.md](importing.md).
