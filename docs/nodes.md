# Node reference

Generated from `src/model/registry.ts` and `src/model/builtins.ts` by `npm run docs:nodes`.
Do not edit by hand — change the catalog and regenerate.

The catalog holds **89 nodes**: 47 structural nodes in 9 domains, and 42 standard-library operations generated from the built-in table.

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
| **If**<br>Run a branch only when a condition is true. | `flow.if` | if condition:<br>&nbsp;&nbsp;&nbsp;&nbsp;...<br>else:<br>&nbsp;&nbsp;&nbsp;&nbsp;... | Condition (boolean) | — | Statement | all targets |
| **While**<br>Repeat a body while a condition stays true. | `flow.while` | while condition:<br>&nbsp;&nbsp;&nbsp;&nbsp;... | Condition (boolean) | — | Statement | all targets |
| **For Each**<br>Run a body once for every item of a value. | `flow.foreach` | for item in items:<br>&nbsp;&nbsp;&nbsp;&nbsp;... | Over (any) | — | Statement | all targets |
| **Function**<br>Define a reusable, named block of statements. | `flow.func` | def name(params):<br>&nbsp;&nbsp;&nbsp;&nbsp;... | — | — | Statement | all targets |
| **With**<br>Run a block inside a context manager. | `flow.with` | with header:<br>&nbsp;&nbsp;&nbsp;&nbsp;... | — | — | Statement | Python |
| **Return**<br>End a function and hand a value back. | `flow.return` | return value | Value (any) | — | Statement | all targets |
| **Comment**<br>Add an explanatory note to the generated code. | `flow.comment` | # text | — | — | Statement | all targets |
| **Expression**<br>Run an expression for its effect, such as a method call. | `flow.expr` | value | Value (any) | — | Statement | all targets |
| **Break**<br>Leave the enclosing loop immediately. | `flow.break` | break | — | — | Statement | all targets |
| **Continue**<br>Skip to the next iteration of the enclosing loop. | `flow.continue` | continue | — | — | Statement | all targets |
| **Raise**<br>Report an error and stop the current path. | `flow.raise` | raise value | Value (any), Cause (any) | — | Statement | Python, C++, C#, Go, Rust, Java, Lua, Perl, SQL |
| **Try**<br>Run a block and handle an error it raises. | `flow.try` | try:<br>&nbsp;&nbsp;&nbsp;&nbsp;...<br>except error as e:<br>&nbsp;&nbsp;&nbsp;&nbsp;... | — | — | Statement | Python, C++, C#, Go, Rust, Java, Lua, Perl, SQL |
| **Import**<br>Bring a library into the generated program. | `flow.import` | import module | — | — | Statement | all targets |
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
| **String**<br>A text constant such as "hello". | `lit.string` | "text" | — | Value (string) | Value | Python, C++, C#, Go, Rust, Java, Lua, Perl, SQL |
| **Boolean**<br>A true/false constant. | `lit.boolean` | True | — | Value (boolean) | Value | all targets |
| **Nothing**<br>The absence of a value (None/null/nil). | `lit.null` | None | — | Value (any) | Value | all targets |
| **Object**<br>A keyed record built from values. | `lit.object` | {"key": value} | Value 1 (any), Value 2 (any), Value 3 (any), Value 4 (any), Value 5 (any), Value 6 (any), Value 7 (any), Value 8 (any) | Object (object) | Value | Python, C++, C#, Go, Rust, Java, Lua, Perl, SQL |
| **Set Property**<br>Write a named field of a value. | `value.set` | obj.field = value | Object (any), Value (any) | — | Statement | Python, C++, C#, Go, Rust, Java, Lua, Perl, SQL |

## Data Structures

| Node | id | Writes | Inputs | Outputs | Role | Targets |
|---|---|---|---|---|---|---|
| **Set Item**<br>Write a value into a list or record by index or key. | `list.set` | items[index] = value | List / Object (any), Index / Key (any), Value (any) | — | Statement | Python, C++, C#, Go, Rust, Java, Lua, Perl, SQL |
| **List**<br>A list literal of values. | `list.literal` | [1, 2, 3] | — | List (list) | Value | Python, C++, C#, Go, Rust, Java, Lua, Perl, SQL |

## Math

| Node | id | Writes | Inputs | Outputs | Role | Targets |
|---|---|---|---|---|---|---|
| **Add**<br>Adds two numbers (a + b). | `math.add` | a + b | Left (number), Right (number) | Result (number) | Value | all targets |
| **Subtract**<br>Subtracts Right from Left (a - b). | `math.sub` | a - b | Left (number), Right (number) | Result (number) | Value | all targets |
| **Multiply**<br>Multiplies two numbers (a * b). | `math.mul` | a * b | Left (number), Right (number) | Result (number) | Value | all targets |
| **Divide**<br>Divides Left by Right (a / b). | `math.div` | a / b | Left (number), Right (number) | Result (number) | Value | all targets |
| **Modulo**<br>Remainder of Left / Right (a % b). | `math.mod` | a % b | Left (number), Right (number) | Result (number) | Value | all targets |
| **Negate**<br>Flips the sign of a number (-a). | `math.neg` | -value | Value (number) | Result (number) | Value | all targets |

## Logic

| Node | id | Writes | Inputs | Outputs | Role | Targets |
|---|---|---|---|---|---|---|
| **Equal**<br>True when Left equals Right (a == b). | `logic.eq` | a == b | Left (any), Right (any) | Result (boolean) | Value | all targets |
| **Not Equal**<br>True when Left differs from Right (a != b). | `logic.neq` | a != b | Left (any), Right (any) | Result (boolean) | Value | all targets |
| **Less Than**<br>True when Left is less than Right (a < b). | `logic.lt` | a < b | Left (any), Right (any) | Result (boolean) | Value | all targets |
| **Less or Equal**<br>True when Left is at most Right (a <= b). | `logic.lte` | a <= b | Left (any), Right (any) | Result (boolean) | Value | all targets |
| **Greater Than**<br>True when Left is greater than Right (a > b). | `logic.gt` | a > b | Left (any), Right (any) | Result (boolean) | Value | all targets |
| **Greater or Equal**<br>True when Left is at least Right (a >= b). | `logic.gte` | a >= b | Left (any), Right (any) | Result (boolean) | Value | all targets |
| **And**<br>True when both inputs are true (a and b). | `logic.and` | a and b | Left (boolean), Right (boolean) | Result (boolean) | Value | all targets |
| **Or**<br>True when either input is true (a or b). | `logic.or` | a or b | Left (boolean), Right (boolean) | Result (boolean) | Value | all targets |
| **Not**<br>Inverts a Boolean (not a). | `logic.not` | not value | Value (boolean) | Result (boolean) | Value | all targets |

## I/O

| Node | id | Writes | Inputs | Outputs | Role | Targets |
|---|---|---|---|---|---|---|
| **Print**<br>Write a value to standard output. | `io.print` | print(value) | Value (any) | — | Statement | all targets |

## Functions

| Node | id | Writes | Inputs | Outputs | Role | Targets |
|---|---|---|---|---|---|---|
| **Call Function**<br>Invoke a named function with arguments. | `call.fn` | name(arg0, arg1) | Arg 0 (any), Arg 1 (any) | Result (any) | Value | all targets |
| **Length**<br>Length/size of a list or string. | `call.len` | len(value) | Value (any) | Length (number) | Value | all targets |

## Strings

| Node | id | Writes | Inputs | Outputs | Role | Targets |
|---|---|---|---|---|---|---|
| **Concatenate**<br>Join two strings end to end. | `str.concat` | a + b | Left (string), Right (string) | Result (string) | Value | Python, C++, C#, Go, Rust, Java, Lua, Perl, SQL |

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
- **Lua**: `math.abs(x)`
- **Perl**: `abs(x)`
- **SQL**: `abs(x)`
- **Assembly**: `branchless negate/select`

### `fn.math.min` — Minimum

Built-in · parameters: Left (number), Right (number) · returns: Result (number)

Compares the two inputs and returns the smaller one. Useful for clamping and for choosing between a computed value and a limit.

- **Python**: `min(a, b)`
- **C++**: `std::min(a, b) · <algorithm>`
- **C#**: `Math.Min(a, b)`
- **Go**: `min(a, b) · Go 1.21+`
- **Rust**: `i64::min(a, b)`
- **Java**: `Math.min(a, b)`
- **Lua**: `math.min(a, b)`
- **Perl**: `a < b ? a : b`
- **SQL**: `least(a, b)`
- **Assembly**: `cmp + cmovg`

### `fn.math.max` — Maximum

Built-in · parameters: Left (number), Right (number) · returns: Result (number)

Compares the two inputs and returns the larger one. The counterpart of Minimum.

- **Python**: `max(a, b)`
- **C++**: `std::max(a, b) · <algorithm>`
- **C#**: `Math.Max(a, b)`
- **Go**: `max(a, b) · Go 1.21+`
- **Rust**: `i64::max(a, b)`
- **Java**: `Math.max(a, b)`
- **Lua**: `math.max(a, b)`
- **Perl**: `a > b ? a : b`
- **SQL**: `greatest(a, b)`
- **Assembly**: `cmp + cmovl`

### `fn.math.pow` — Power

Built-in · parameters: Base (number), Exponent (number) · returns: Result (number)

Computes base raised to exponent. Integer targets use integer exponentiation; floating point targets follow their standard library's power function.

- **Python**: `base ** exp`
- **C++**: `std::pow(base, exp) · <cmath>`
- **C#**: `Math.Pow(base, exp)`
- **Go**: `math.Pow(float64(base), float64(exp))`
- **Rust**: `i64::pow(base, exp as u32)`
- **Java**: `(long) Math.pow(base, exp)`
- **Lua**: `base ^ exp`
- **Perl**: `base ** exp`
- **SQL**: `power(base::double precision, exp::double precision)::bigint`
- **Assembly**: `__pow runtime helper`

### `fn.math.sqrt` — Square Root

Built-in · parameters: Value (number) · returns: Result (number)

Returns the non-negative square root. Targets with only integer types truncate the result toward zero; the Assembly target has no floating-point unit in this backend and warns.

- **Python**: `math.sqrt(x) · import math`
- **C++**: `std::sqrt(x) · <cmath>`
- **C#**: `Math.Sqrt(x)`
- **Go**: `math.Sqrt(float64(x))`
- **Rust**: `(x as f64).sqrt() as i64`
- **Java**: `(long) Math.sqrt(x)`
- **Lua**: `math.sqrt(x)`
- **Perl**: `sqrt(x)`
- **SQL**: `floor(sqrt(x::double precision))::bigint`
- **Assembly**: `not available (no FPU path)`

### `fn.math.floor` — Floor

Rounding · parameters: Value (number) · returns: Result (number)

Rounds the value down to the nearest integer. Integer values are returned unchanged, which keeps the node harmless in integer-only graphs.

- **Python**: `math.floor(x) · import math`
- **C++**: `std::floor(x) · <cmath>`
- **C#**: `Math.Floor(x)`
- **Go**: `math.Floor(float64(x))`
- **Rust**: `(x as f64).floor() as i64`
- **Java**: `(long) Math.floor(x)`
- **Lua**: `math.floor(x)`
- **Perl**: `POSIX::floor(x)`
- **SQL**: `floor(x)::bigint`
- **Assembly**: `identity (integers only)`

### `fn.math.ceil` — Ceiling

Rounding · parameters: Value (number) · returns: Result (number)

Rounds the value up to the nearest integer. Integer values are returned unchanged.

- **Python**: `math.ceil(x) · import math`
- **C++**: `std::ceil(x) · <cmath>`
- **C#**: `Math.Ceiling(x)`
- **Go**: `math.Ceil(float64(x))`
- **Rust**: `(x as f64).ceil() as i64`
- **Java**: `(long) Math.ceil(x)`
- **Lua**: `math.ceil(x)`
- **Perl**: `POSIX::ceil(x)`
- **SQL**: `ceil(x)::bigint`
- **Assembly**: `identity (integers only)`

### `fn.math.round` — Round

Rounding · parameters: Value (number) · returns: Result (number)

Rounds to the nearest integer using the target's default rounding rule. Integer values are returned unchanged.

- **Python**: `round(x)`
- **C++**: `std::round(x) · <cmath>`
- **C#**: `Math.Round(x)`
- **Go**: `math.Round(float64(x))`
- **Rust**: `(x as f64).round() as i64`
- **Java**: `Math.round(x)`
- **Lua**: `math.floor(x + 0.5) · no round() in Lua`
- **Perl**: `POSIX::floor(x + 0.5)`
- **SQL**: `round(x)::bigint`
- **Assembly**: `identity (integers only)`

### `fn.math.clamp` — Clamp

Built-in · parameters: Value (number), Minimum (number), Maximum (number) · returns: Result (number)

Returns the value limited to the inclusive range between Minimum and Maximum. Use it to keep user input, counters and indices inside safe bounds.

- **Python**: `max(low, min(x, high))`
- **C++**: `std::clamp(x, low, high) · <algorithm>, C++17`
- **C#**: `Math.Clamp(x, low, high)`
- **Go**: `min(max(x, low), high)`
- **Rust**: `x.clamp(low, high)`
- **Java**: `Math.max(low, Math.min(high, x))`
- **Lua**: `math.max(low, math.min(x, high))`
- **Perl**: `nested ternary`
- **SQL**: `least(greatest(x, low), high)`
- **Assembly**: `cmp + cmov (composed)`

### `fn.math.floorDiv` — Floor Divide

Arithmetic · parameters: Left (number), Right (number) · returns: Result (number)

Divides Left by Right and floors the result: Python's `a // b`. Targets with integer division truncate toward zero natively, so the emitters go through a floating-point floor or a floor-division routine to keep negative values matching Python.

- **Python**: `a // b`
- **C++**: `std::floor(a / b) · <cmath>`
- **C#**: `Math.Floor((double) a / b)`
- **Go**: `math.Floor(float64(a) / float64(b))`
- **Rust**: `(a as f64 / b as f64).floor() as i64`
- **Java**: `Math.floorDiv(a, b)`
- **Lua**: `a // b · Lua 5.3+`
- **Perl**: `POSIX::floor(a / b)`
- **SQL**: `floor(a::double precision / b::double precision)::bigint`
- **Assembly**: `idiv truncates; not offered`

### `fn.math.matMul` — Matrix Multiply

Arithmetic · parameters: Left (number), Right (number) · returns: Result (number)

Python's matrix-multiplication operator, `a @ b`, used by numpy, mathutils and similar libraries. Only the Python target can express it: the other targets have no matrix type, so they report the node instead of guessing.

- **Python**: `a @ b · numpy arrays, mathutils matrices`

### `fn.math.bitOr` — Bitwise Or

Bitwise · parameters: Left (number), Right (number) · returns: Result (number)

Sets every bit that is set in either value: `a | b`. On Python's dictionaries and sets `|` also merges, which the same operator preserves.

- **Python**: `a \| b`
- **C++**: `a \| b`
- **C#**: `a \| b`
- **Go**: `a \| b`
- **Rust**: `a \| b`
- **Java**: `a \| b`
- **Lua**: `a \| b · Lua 5.3+`
- **Perl**: `a \| b`
- **SQL**: `a \| b`
- **Assembly**: `popq · orq · pushq`

### `fn.math.bitAnd` — Bitwise And

Bitwise · parameters: Left (number), Right (number) · returns: Result (number)

Keeps every bit that is set in both values: `a & b`. The usual way to test a bit flag.

- **Python**: `a & b`
- **C++**: `a & b`
- **C#**: `a & b`
- **Go**: `a & b`
- **Rust**: `a & b`
- **Java**: `a & b`
- **Lua**: `a & b · Lua 5.3+`
- **Perl**: `a & b`
- **SQL**: `a & b`
- **Assembly**: `popq · andq · pushq`

### `fn.math.bitXor` — Bitwise Xor

Bitwise · parameters: Left (number), Right (number) · returns: Result (number)

Keeps every bit that is set in one value but not both: `a ^ b`. PostgreSQL spells it `#`.

- **Python**: `a ^ b`
- **C++**: `a ^ b`
- **C#**: `a ^ b`
- **Go**: `a ^ b`
- **Rust**: `a ^ b`
- **Java**: `a ^ b`
- **Lua**: `a ~ b · Lua 5.3+`
- **Perl**: `a ^ b`
- **SQL**: `a # b`
- **Assembly**: `popq · xorq · pushq`

### `fn.math.shiftLeft` — Shift Left

Bitwise · parameters: Value (number), Bits (number) · returns: Result (number)

Shifts every bit left, which multiplies by two per step: `a << b`. Languages whose shift count must be an `int` or `u32` get the cast automatically.

- **Python**: `a << b`
- **C++**: `a << b`
- **C#**: `a << (int) b`
- **Go**: `a << b`
- **Rust**: `a << b as u32`
- **Java**: `a << (int) b`
- **Lua**: `a << b · Lua 5.3+`
- **Perl**: `a << b`
- **SQL**: `a << b`
- **Assembly**: `popq · shlq %cl`

### `fn.math.shiftRight` — Shift Right

Bitwise · parameters: Value (number), Bits (number) · returns: Result (number)

Shifts every bit right, keeping the sign, which halves the value per step: `a >> b`. The Assembly emitter uses `sarq`, which is Python's arithmetic shift.

- **Python**: `a >> b`
- **C++**: `a >> b`
- **C#**: `a >> (int) b`
- **Go**: `a >> b`
- **Rust**: `a >> b as u32`
- **Java**: `a >> (int) b`
- **Lua**: `a >> b · Lua 5.3+`
- **Perl**: `a >> b`
- **SQL**: `a >> b`
- **Assembly**: `popq · sarq %cl`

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
- **Lua**: `string.upper(s)`
- **Perl**: `uc(s)`
- **SQL**: `upper(s)`
- **Assembly**: `not available (no allocator)`

### `fn.str.lower` — To Lower Case

Transform · parameters: Text (string) · returns: Result (string)

Returns the text with every letter converted to lower case. Useful for case-insensitive comparisons.

- **Python**: `str.lower(s)`
- **C++**: `studio_lower(s) · std::tolower`
- **C#**: `s.ToLower()`
- **Go**: `strings.ToLower(s)`
- **Rust**: `s.to_lowercase()`
- **Java**: `s.toLowerCase()`
- **Lua**: `string.lower(s)`
- **Perl**: `lc(s)`
- **SQL**: `lower(s)`
- **Assembly**: `not available (no allocator)`

### `fn.str.trim` — Trim

Transform · parameters: Text (string) · returns: Result (string)

Strips spaces, tabs and newlines from both ends of the text. The usual first step before parsing user input.

- **Python**: `str.strip(s)`
- **C++**: `studio_trim(s)`
- **C#**: `s.Trim()`
- **Go**: `strings.TrimSpace(s)`
- **Rust**: `s.trim().to_string()`
- **Java**: `s.trim()`
- **Lua**: `dc_trim(s) · ^%s+ / %s+$ gsub`
- **Perl**: `dc_trim(s)`
- **SQL**: `btrim(s)`
- **Assembly**: `not available (no allocator)`

### `fn.str.replace` — Replace

Transform · parameters: Text (string), Find (string), Replace with (string) · returns: Result (string)

Returns a copy of the text with every occurrence of Find replaced by Replace with. Replacing with an empty string deletes the occurrences.

- **Python**: `str.replace(s, old, new)`
- **C++**: `studio_replace(s, from, to)`
- **C#**: `s.Replace(old, new)`
- **Go**: `strings.ReplaceAll(s, old, new)`
- **Rust**: `s.replace(old, new)`
- **Java**: `s.replace(from, to)`
- **Lua**: `dc_replace(s, from, to) · plain-text find`
- **Perl**: `dc_replace(s, from, to) · s/\Q…\E/…/g`
- **SQL**: `replace(s, from, to)`
- **Assembly**: `not available (no allocator)`

### `fn.str.contains` — Contains

Search · parameters: Text (string), Needle (string) · returns: Result (boolean)

Returns true when Needle appears anywhere inside the text. Pairs naturally with an If node for validation.

- **Python**: `needle in s`
- **C++**: `s.find(needle) != std::string::npos`
- **C#**: `s.Contains(needle)`
- **Go**: `strings.Contains(s, needle)`
- **Rust**: `s.contains(needle)`
- **Java**: `s.contains(needle)`
- **Lua**: `string.find(s, needle, 1, true) ~= nil`
- **Perl**: `index(s, needle) >= 0`
- **SQL**: `position(needle in s) > 0`
- **Assembly**: `not available (no allocator)`

### `fn.str.startsWith` — Starts With

Search · parameters: Text (string), Prefix (string) · returns: Result (boolean)

Returns true when the text begins with Prefix. Common for checking command names and file extensions.

- **Python**: `str.startswith(s, prefix)`
- **C++**: `s.rfind(prefix, 0) == 0`
- **C#**: `s.StartsWith(prefix)`
- **Go**: `strings.HasPrefix(s, prefix)`
- **Rust**: `s.starts_with(prefix)`
- **Java**: `s.startsWith(prefix)`
- **Lua**: `string.sub(s, 1, #prefix) == prefix`
- **Perl**: `substr(s, 0, length(prefix)) eq prefix`
- **SQL**: `left(s, length(prefix)) = prefix`
- **Assembly**: `not available (no allocator)`

### `fn.str.endsWith` — Ends With

Search · parameters: Text (string), Suffix (string) · returns: Result (boolean)

Returns true when the text ends with Suffix. The counterpart of Starts With.

- **Python**: `str.endswith(s, suffix)`
- **C++**: `studio_ends_with(s, suffix)`
- **C#**: `s.EndsWith(suffix)`
- **Go**: `strings.HasSuffix(s, suffix)`
- **Rust**: `s.ends_with(suffix)`
- **Java**: `s.endsWith(suffix)`
- **Lua**: `string.sub(s, -#suffix) == suffix`
- **Perl**: `substr(s, -length(suffix)) eq suffix`
- **SQL**: `right(s, length(suffix)) = suffix`
- **Assembly**: `not available (no allocator)`

### `fn.str.indexOf` — Find Substring

Search · parameters: Text (string), Needle (string) · returns: Position (number)

Returns the zero-based position of Needle inside the text, or -1 when it is not present. Useful for slicing and for detecting separators.

- **Python**: `str.find(s, needle)`
- **C++**: `s.find(needle) as long long`
- **C#**: `s.IndexOf(needle)`
- **Go**: `strings.Index(s, needle)`
- **Rust**: `s.find(needle)`
- **Java**: `(long) s.indexOf(needle)`
- **Lua**: `string.find(s, needle, 1, true) - 1`
- **Perl**: `index(s, needle) · -1 when absent`
- **SQL**: `position(needle in s) - 1`
- **Assembly**: `not available (no allocator)`

### `fn.str.charAt` — Character At

Access · parameters: Text (string), Index (number) · returns: Character (string)

Returns the single-character text at the given zero-based index. Keep the index inside the string's length to avoid an error.

- **Python**: `s[i]`
- **C++**: `std::string(1, s.at(i))`
- **C#**: `s[i].ToString()`
- **Go**: `string([]rune(s)[i])`
- **Rust**: `s.chars().nth(i)`
- **Java**: `String.valueOf(s.charAt((int) i))`
- **Lua**: `string.sub(s, i + 1, i + 1)`
- **Perl**: `substr(s, i, 1)`
- **SQL**: `substr(s, i + 1, 1)`
- **Assembly**: `not available (no allocator)`

### `fn.str.substring` — Substring

Access · parameters: Text (string), Start (number), Length (number) · returns: Slice (string)

Returns Length characters starting at Start (zero-based). Asking for more characters than remain returns what is available in Python and C++; other targets require the range to be valid.

- **Python**: `s[start:start + len]`
- **C++**: `s.substr(start, len)`
- **C#**: `s.Substring(start, len)`
- **Go**: `s[start : start + len]`
- **Rust**: `s.chars().skip(start).take(len)`
- **Java**: `s.substring((int) start, (int) (start + len))`
- **Lua**: `string.sub(s, start + 1, start + len)`
- **Perl**: `substr(s, start, len)`
- **SQL**: `substr(s, start + 1, len)`
- **Assembly**: `not available (no allocator)`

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
- **Lua**: `tostring(v)`
- **Perl**: `'' . v`
- **SQL**: `v::text`
- **Assembly**: `not available (no allocator)`

### `fn.str.toNumber` — To Number

Conversion · parameters: Text (string) · returns: Number (number)

Reads a number from text. Invalid or empty input falls back to 0 in the targets that allow it; C++ throws on unparsable text, so trim and validate first.

- **Python**: `int(s)`
- **C++**: `std::stoll(s)`
- **C#**: `StudioToLong(s)`
- **Go**: `strconv.Atoi(s)`
- **Rust**: `s.trim().parse::<i64>()`
- **Java**: `studioToInt(s)`
- **Lua**: `tonumber(s) or 0`
- **Perl**: `s + 0`
- **SQL**: `CASE WHEN s ~ '^[[:space:]]*-?[0-9]+[[:space:]]*$' THEN btrim(s)::bigint ELSE 0 END`
- **Assembly**: `not available (no allocator)`

### `fn.value.property` — Property

Object · parameters: Object (any) · returns: Value (any)

Reads Name from the connected object: `object.name`. Python attributes, C#/Java fields and Rust struct members all share this shape. Use it for anything a script reaches into, such as `token.pos_` or `args.input`.

- **Python**: `object.name`
- **C++**: `object.field`
- **C#**: `object.Property`
- **Go**: `object.Field`
- **Rust**: `object.field`
- **Java**: `object.field`
- **Lua**: `object.field`
- **Perl**: `object->{field}`
- **SQL**: `record.field`

### `fn.method.call` — Method Call

Object · parameters: Object (any), Argument 1 (any), Argument 2 (any), Argument 3 (any) · returns: Value (any)

Calls `object.name(arguments…)`. Wire the receiver into Object and up to three values into the argument pins; arguments beyond three, keyword arguments like `encoding="utf-8"` and starred arguments go in the Extra field verbatim. This is the node that keeps real library calls in the graph (`text.read_text(encoding="utf-8")`, `rows.extend(other)`) instead of raw text.

- **Python**: `object.method(args)`
- **C++**: `object.method(args)`
- **C#**: `object.Method(args)`
- **Go**: `object.Method(args)`
- **Rust**: `object.method(args)`
- **Java**: `object.method(args)`
- **Lua**: `object:method(args)`
- **Perl**: `object->method(args)`
- **SQL**: `object.method(args)`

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
- **Lua**: `dc_append(list, value)`
- **Perl**: `(list, value)`
- **SQL**: `list \|\| value`
- **Assembly**: `not available (no allocator)`

### `fn.list.sort` — Sort

Order · parameters: List (list) · returns: List (list)

Produces a new list with the items in ascending order, leaving the original untouched. Lists are integer lists in the compiled targets.

- **Python**: `sorted(list)`
- **C++**: `studio_sort(list)`
- **C#**: `StudioSort(list)`
- **Go**: `studioSort(list)`
- **Rust**: `{ let mut t = list.clone(); t.sort(); t }`
- **Java**: `studioSort(list)`
- **Lua**: `dc_sort(list) · table.sort`
- **Perl**: `sort { $a <=> $b } list`
- **SQL**: `ARRAY(SELECT x FROM unnest(list) AS x ORDER BY x)`
- **Assembly**: `not available (no allocator)`

### `fn.list.reverse` — Reverse

Order · parameters: List (list) · returns: List (list)

Produces a new list with the items in reverse order, leaving the original untouched.

- **Python**: `list[::-1]`
- **C++**: `studio_reverse(list)`
- **C#**: `StudioReverse(list)`
- **Go**: `studioReverse(list)`
- **Rust**: `{ let mut t = list.clone(); t.reverse(); t }`
- **Java**: `studioReverse(list)`
- **Lua**: `dc_reverse(list)`
- **Perl**: `reverse list`
- **SQL**: `ARRAY(SELECT x FROM unnest(list) WITH ORDINALITY AS t(x, n) ORDER BY n DESC)`
- **Assembly**: `not available (no allocator)`

### `fn.list.get` — Get Item

Access · parameters: List (list), Index (number) · returns: Item (number)

Returns the item at the given zero-based position. Keep the index within the list length; out-of-range reads are an error or a panic in most targets.

- **Python**: `list[i]`
- **C++**: `list.at(i)`
- **C#**: `list[i]`
- **Go**: `list[i]`
- **Rust**: `list[i as usize]`
- **Java**: `list.get((int) i)`
- **Lua**: `list[i + 1] · tables are 1-based`
- **Perl**: `list[i]`
- **SQL**: `list[i + 1]`
- **Assembly**: `not available (no allocator)`

### `fn.list.contains` — List Contains

Search · parameters: List (list), Value (number) · returns: Result (boolean)

Returns true when Value appears at least once in the list. Pairs with an If node to guard an index read.

- **Python**: `value in list`
- **C++**: `std::find(...) != end`
- **C#**: `list.Contains(value)`
- **Go**: `studioContains(list, value)`
- **Rust**: `list.contains(&value)`
- **Java**: `list.contains(value)`
- **Lua**: `dc_index(list, value) >= 0`
- **Perl**: `dc_index([list], value) >= 0`
- **SQL**: `value = ANY(list)`
- **Assembly**: `not available (no allocator)`

### `fn.list.sum` — Sum

Aggregate · parameters: List (list) · returns: Total (number)

Returns the total of all items in the list. An empty list sums to 0.

- **Python**: `sum(list)`
- **C++**: `studio_sum(list)`
- **C#**: `StudioSum(list)`
- **Go**: `studioSum(list)`
- **Rust**: `list.iter().sum::<i64>()`
- **Java**: `studioSum(list)`
- **Lua**: `dc_sum(list)`
- **Perl**: `dc_sum([list])`
- **SQL**: `COALESCE((SELECT sum(x)::bigint FROM unnest(list) AS x), 0)`
- **Assembly**: `not available (no allocator)`

### `fn.list.indexOf` — List Find

Search · parameters: List (list), Value (number) · returns: Position (number)

Returns the zero-based position of the first matching item, or -1 when the value is not present.

- **Python**: `list.index(value)`
- **C++**: `studio_index_of(list, value)`
- **C#**: `list.IndexOf(value)`
- **Go**: `studioIndexOf(list, value)`
- **Rust**: `list.iter().position(...)`
- **Java**: `studioIndexOf(list, value)`
- **Lua**: `dc_index(list, value) · -1 when absent`
- **Perl**: `dc_index([list], value)`
- **SQL**: `COALESCE((SELECT (t.n - 1)::bigint FROM unnest(list) WITH ORDINALITY AS t(x, n) WHERE t.x = value LIMIT 1), -1)`
- **Assembly**: `not available (no allocator)`

### `fn.list.slice` — Slice

Access · parameters: List (list), Start (number), End (number) · returns: Result (list)

Copies the elements from Start (inclusive) to End (exclusive): Python's `items[start:end]`. Use Sliced From or Sliced To when one of the bounds is open.

- **Python**: `items[start:end]`
- **C++**: `std::vector<int>(begin() + start, begin() + end)`
- **C#**: `items.GetRange(start, end - start)`
- **Go**: `items[start:end]`
- **Rust**: `items[start..end].to_vec()`
- **Java**: `items.subList(start, end)`
- **Lua**: `dc_slice(list, start, stop)`
- **Perl**: `list[start .. end - 1]`
- **SQL**: `items[(start + 1):(end)]`

### `fn.list.sliceFrom` — Sliced From

Access · parameters: List (list), Start (number) · returns: Result (list)

Copies everything from Start onwards: Python's `items[start:]`, or C-like `items[start..]`.

- **Python**: `items[start:]`
- **C++**: `std::vector<int>(begin() + start, end())`
- **C#**: `items.GetRange(start, items.Count - start)`
- **Go**: `items[start:]`
- **Rust**: `items[start..].to_vec()`
- **Java**: `items.subList(start, items.size())`
- **Lua**: `dc_slice_from(list, start)`
- **Perl**: `@{ dc_slice_from([list], start) }`
- **SQL**: `items[(start + 1):cardinality(items)]`

### `fn.list.sliceTo` — Sliced To

Access · parameters: List (list), End (number) · returns: Result (list)

Copies everything before End: Python's `items[:end]`, or C-like `items[..end]`.

- **Python**: `items[:end]`
- **C++**: `std::vector<int>(begin(), begin() + end)`
- **C#**: `items.GetRange(0, end)`
- **Go**: `items[:end]`
- **Rust**: `items[..end].to_vec()`
- **Java**: `items.subList(0, end)`
- **Lua**: `dc_slice_to(list, stop)`
- **Perl**: `@{ dc_slice_to([list], end) }`
- **SQL**: `items[1:end]`

### `fn.list.concat` — Join Lists

Build · parameters: First (list), Second (list) · returns: Result (list)

Returns a new list holding every item of the first list, then every item of the second. This is what a script writes as `a + b` or as a literal with a spread: `(head, *tail)`.

- **Python**: `a + b`
- **C++**: `studio_concat(a, b)`
- **C#**: `StudioConcat(a, b)`
- **Go**: `append(a, b...)`
- **Rust**: `[a, b].concat()`
- **Java**: `studioConcat(a, b)`
- **Lua**: `dc_concat(a, b)`
- **Perl**: `(a, b)`
- **SQL**: `a \|\| b`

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
- **Lua**: `dc_choose(condition, a, b)`
- **Perl**: `condition ? a : b`
- **SQL**: `CASE WHEN cond THEN a ELSE b END`

---

Per-language limits and runtime helpers: [languages.md](languages.md). Import behaviour: [importing.md](importing.md).
