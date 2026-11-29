import type { DocEntry } from "../types";

/**
 * Perl teaching entries: sigils and context, references, regex, OO,
 * DBI, LWP/HTTP::Tiny, testing and the classic traps.
 */
export const PERL_DOCS: DocEntry[] = [
  {
    category: "Tooling",
    name: "Interpreter, CPAN and prove",
    signature: "perl main.pl · cpanm Module · prove -l t/",
    summary:
      "Perl runs a script directly. cpanm installs modules from CPAN, the comprehensive Perl archive network. prove runs .t test files. Start every file with `use strict; use warnings;` so mistakes become errors.",
    example:
      "perl main.pl\ncpanm DBI\ncpanm --installdeps .\nprove -lv t/\n\n# Check syntax only:\nperl -c main.pl",
    notes: [
      "The studio writes `use strict; use warnings;` and adds `use POSIX;` when numeric helpers need it.",
      "`perl -c` compiles without running; it catches syntax errors and some strict violations.",
      "cpanfile plus Carton pins dependencies for reproducible deployments.",
      "`use v5.36;` enables a modern feature bundle; older code uses feature pragmas.",
      "Always declare variables with my/our; strict rejects undeclared globals.",
    ],
  },
  {
    category: "Language",
    name: "Sigils, context and declarations",
    signature: "$scalar · @array · %hash · my",
    summary:
      "A scalar ($) holds one value, an array (@) an ordered list, a hash (%) key/value pairs. The sigil describes how you are using the variable, not only what it stores. `my` declares a lexical variable in the current scope.",
    example:
      "my $name = \"Ada\";\nmy @items = (3, 1, 2);\nmy %counts = (a => 1, b => 2);\n\nprint $items[0];       # scalar element\nprint $counts{a};      # hash value\nprint scalar(@items);  # array length\nprint $#items;         # last index",
    notes: [
      "`@items` in scalar context yields the number of elements; `scalar(@items)` makes that explicit.",
      "`$#items` is the last index, so the length is `$#items + 1`.",
      "A hash key is a single scalar, so `$counts{key}` uses `$`, not `%`.",
      "List context vs scalar context changes what a function returns; see the context entry.",
      "`our` declares a package global; prefer `my` for almost everything.",
    ],
  },
  {
    category: "Edge cases",
    name: "String versus numeric comparison",
    signature: "eq ne cmp · == != <=>",
    summary:
      "Perl has separate operators for text and numbers. `eq`, `ne`, `lt`, `gt` and `cmp` compare strings; `==`, `!=`, `<`, `>` and `<=>` compare numbers. Using the wrong pair silently gives wrong answers.",
    example:
      "my $a = \"10\";\nmy $b = \"9\";\n\nprint($a eq $b ? \"same text\" : \"different text\");\nprint($a == $b ? \"same number\" : \"different number\");\n\nmy @sorted_text = sort { $a cmp $b } @words;\nmy @sorted_num  = sort { $a <=> $b } @numbers;",
    notes: [
      "`sort` compares strings by default; use `<=>` for numbers.",
      "`==` on two non-numeric strings converts both to 0, so they compare equal.",
      "`eq` on numbers compares their string forms, which can differ for 1 vs 1.0.",
      "`use warnings` reports numeric conversion of non-numeric strings.",
      "The generated Perl chooses eq/== from the static operand types.",
    ],
  },
  {
    category: "Edge cases",
    name: "undef, defined and exists",
    signature: "undef · defined($x) · exists $h{k}",
    summary:
      "An undefined value is undef, which numifies to 0 and stringifies to the empty string. defined tests whether a value exists; exists tests whether a hash key or array index has ever been assigned, even if its value is undef.",
    example:
      "my $value;\nprint defined($value) ? \"set\" : \"undef\";\n\nmy %h = (a => undef);\nprint exists $h{a} ? \"key exists\" : \"no key\";\nprint defined $h{a} ? \"value set\" : \"value undef\";\n\nmy $name = $input // \"default\";  # defined-or",
    notes: [
      "`//` is defined-or; `||` is false-or, so 0 and \"\" trigger the fallback.",
      "Using undef as a hash key turns it into the empty string and warns.",
      "delete removes a key so exists becomes false.",
      "Returning undef from a function is normal; document whether callers should test defined.",
      "`say` is print with an automatic newline (needs feature say or v5.10+).",
    ],
  },
  {
    category: "Data Structures",
    name: "References and nested structures",
    signature: "\\@array · \\%hash · $ref->{key} · @{$ref}",
    summary:
      "A reference is a scalar pointing at another variable or data structure. `\\@a` references an array, `\\%h` a hash. Dereference with `->` for elements or a sigil block for the whole structure. Nested hashes and arrays are how Perl models objects and records.",
    example:
      "my @items = (1, 2, 3);\nmy $list = \\@items;\nprint $list->[0];\nprint scalar(@$list);\n\nmy %user = (name => \"Ada\", tags => [\"math\", \"code\"]);\nmy $ref = \\%user;\nprint $ref->{name};\nprint $ref->{tags}[0];\n\nmy @users = (\n    { name => \"Ada\", age => 36 },\n    { name => \"Grace\", age => 45 },\n);\nprint $users[1]{name};",
    notes: [
      "`->` is optional between two subscripts: `$users[1]{name}` means `$users[1]->{name}`.",
      "`@{$ref}` and `%{$ref}` dereference to a list or hash.",
      "References are what you pass to functions to avoid copying large structures.",
      "A hash reference is the usual record; an array reference the usual list.",
      "Use Data::Dumper or Data::Printer to inspect a nested structure.",
    ],
  },
  {
    category: "Data Structures",
    name: "Sorting and list operations",
    signature: "sort { } @list · map · grep · join",
    summary:
      "sort takes an optional comparator block and a list. map transforms each element, grep filters, and join concatenates. These are expressions, so they compose; `$a` and `$b` are the comparator's special globals.",
    example:
      "my @nums = (3, 1, 2);\nmy @asc = sort { $a <=> $b } @nums;\nmy @desc = sort { $b <=> $a } @nums;\n\nmy @doubled = map { $_ * 2 } @nums;\nmy @evens = grep { $_ % 2 == 0 } @nums;\n\nmy $text = join(\",\", @asc);\nmy @pairs = map { [$_ => $_ * $_] } @nums;",
    notes: [
      "Do not use `$a`/`$b` as ordinary variable names inside a sort block; they are reserved by sort.",
      "`map` and `grep` return lists; use `scalar grep` for a count.",
      "A sort comparator must return -1, 0 or 1 for a correct ordering.",
      "`List::Util` adds sum, min, max, first, any and all.",
      "`reverse` in list context reverses a list; in scalar context it reverses a string.",
    ],
  },
  {
    category: "Strings",
    name: "Regular expressions",
    signature: "=~ m// · s/// · =~ tr/// · /x",
    summary:
      "Perl's regex engine is a core strength. `m//` matches, `s///` substitutes, `tr///` transliterates. Captures land in $1, $2 and named captures in %+. The /x flag allows whitespace and comments inside a pattern.",
    example:
      "my $text = \"key=value\";\nif ($text =~ m/^(\\w+)=(\\w+)$/) {\n    print \"$1 -> $2\\n\";\n}\n\n$text =~ s/=/:/g;\n$text =~ tr/a-z/A-Z/;\n\nif (my ($key) = $text =~ m/^(\\w+)/) {\n    print $key;\n}\n\nif ($text =~ m/(?<word>\\w+)/) {\n    print $+{word};\n}",
    notes: [
      "`=~` binds a match to a variable; without it, Perl matches against $_.",
      "`/g` in list context returns all captures; in scalar context it iterates matches.",
      "`\\Q...\\E` quotes metacharacters in an interpolated string.",
      "`/i` ignores case, `/m` makes ^/$ match per line, `/s` makes . match newline, `/x` allows layout.",
      "Use `qr//` to compile a pattern once and reuse it.",
    ],
  },
  {
    category: "Functions",
    name: "Subroutines, @_ and context",
    signature: "sub f { my ($a, $b) = @_; } · wantarray",
    summary:
      "Arguments arrive in the @_ array. Copy them into named lexicals at the top of the sub. A sub can return a list in list context or a scalar in scalar context; wantarray tells it which the caller wants.",
    example:
      "sub add {\n    my ($a, $b) = @_;\n    return $a + $b;\n}\n\nsub minmax {\n    my @sorted = sort { $a <=> $b } @_;\n    return wantarray ? ($sorted[0], $sorted[-1]) : $sorted[0];\n}\n\nmy $sum = add(2, 3);\nmy ($lo, $hi) = minmax(3, 1, 2);\nmy $only = minmax(3, 1, 2);",
    notes: [
      "`@_` aliases the caller's variables; modifying it modifies the caller's values unless you copy first.",
      "Returning a list in scalar context gives the last value, which is rarely what you want.",
      "Use `wantarray` to support both list and scalar callers deliberately.",
      "Prototypes are not parameter type checks; they change parsing. Avoid them for ordinary subs.",
      "Named arguments are conventional: `f(name => $n, age => $a)` reads the hash from @_.",
    ],
  },
  {
    category: "Concepts",
    name: "Object orientation with bless, Moo and Moose",
    signature: "bless · package · Moo/Moose attributes",
    summary:
      "A Perl object is a reference blessed into a package. Methods are subs that receive the object or class as their first argument. Moo and Moose add declarative attributes, roles, type constraints and constructors.",
    example:
      "package Account {\n    sub new {\n        my ($class, %args) = @_;\n        return bless { balance => $args{balance} // 0 }, $class;\n    }\n    sub deposit {\n        my ($self, $amount) = @_;\n        $self->{balance} += $amount;\n    }\n    sub balance { $_[0]->{balance} }\n}\n\nmy $a = Account->new(balance => 10);\n$a->deposit(5);\nprint $a->balance;",
    notes: [
      "`bless` ties a reference to a package name; method resolution searches that package's @ISA.",
      "`$self` is conventional but is just the first argument.",
      "Moose is powerful but slow to load; Moo is lighter; MooseX and Moo roles compose behaviour.",
      "Always use accessors rather than reaching into another object's hash.",
      "`use parent -norequire, 'Base';` sets up inheritance.",
    ],
  },
  {
    category: "Errors",
    name: "die, eval and Try::Tiny",
    signature: "die · eval { } · $@ · try/catch",
    summary:
      "die raises an exception (a string or an object). eval catches it and leaves the error in $@. The modern approach is Try::Tiny or a similar module, which handles the subtle $@/local issues correctly.",
    example:
      "sub divide {\n    my ($a, $b) = @_;\n    die \"division by zero\\n\" if $b == 0;\n    return $a / $b;\n}\n\neval { divide(1, 0); 1 } or do {\n    my $err = $@;\n    warn \"caught: $err\";\n};\n\nuse Try::Tiny;\ntry { divide(1, 0) }\ncatch { warn \"caught: $_\" }\nfinally { warn \"done\" };",
    notes: [
      "Always append a newline to a die message, or Perl adds the file and line.",
      "die with an object preserves structured error data.",
      "`eval { } or ...` is unsafe if the block can return a false value; use the `1` sentinel as above.",
      "Try::Tiny saves and restores $@ correctly and provides finally.",
      "`use autodie` turns failed system calls such as open into exceptions automatically.",
    ],
  },
  {
    category: "Database",
    name: "DBI: placeholders and transactions",
    signature: "DBI->connect · prepare · execute · begin_work",
    summary:
      "DBI is Perl's database interface. Connect with a DSN, prepare a statement with ? placeholders, execute with values, and fetch rows. Turn on RaiseError so failures throw instead of returning false. Use begin_work/commit/rollback for transactions.",
    example:
      "use DBI;\n\nmy $dbh = DBI->connect(\n    \"dbi:SQLite:dbname=app.db\", \"\", \"\",\n    { RaiseError => 1, AutoCommit => 1 },\n);\n\n$dbh->do(\"CREATE TABLE IF NOT EXISTS notes (id INTEGER PRIMARY KEY, body TEXT)\");\nmy $sth = $dbh->prepare(\"INSERT INTO notes (body) VALUES (?)\");\n$sth->execute(\"hello\");\n\nmy $rows = $dbh->selectall_arrayref(\n    \"SELECT id, body FROM notes WHERE id > ?\", undef, 0);\n\n$dbh->begin_work;\neval {\n    $dbh->do(\"UPDATE notes SET body = ? WHERE id = ?\", undef, \"new\", 1);\n    $dbh->commit;\n    1;\n} or do {\n    my $err = $@;\n    $dbh->rollback;\n    die $err;\n};",
    notes: [
      "Never interpolate values into SQL; `?` placeholders make the driver quote them safely.",
      "RaiseError plus PrintError gives immediate, visible database failures.",
      "A DSN names the driver and database: dbi:Pg:dbname=..., dbi:mysql:..., dbi:SQLite:...",
      "prepare_cached reuses a statement handle across calls with the same SQL.",
      "The DBD driver for your database must be installed; DBI alone is not enough.",
    ],
  },
  {
    category: "Networking",
    name: "HTTP::Tiny, LWP and sockets",
    signature: "HTTP::Tiny->get · LWP::UserAgent · IO::Socket::INET",
    summary:
      "HTTP::Tiny is a small core HTTP client. LWP::UserAgent is the full-featured classic with cookies and redirects. IO::Socket::INET exposes TCP. Always set a timeout and check the response status.",
    example:
      "use HTTP::Tiny;\n\nmy $http = HTTP::Tiny->new(timeout => 10);\nmy $res = $http->get(\"https://example.com/api\");\nif ($res->{success}) {\n    print $res->{content};\n} else {\n    warn \"$res->{status} $res->{reason}\";\n}\n\nuse LWP::UserAgent;\nmy $ua = LWP::UserAgent->new(timeout => 10);\nmy $response = $ua->get(\"https://example.com\");\nprint $response->code;",
    notes: [
      "HTTP::Tiny is in core Perl; it requires IO::Socket::SSL for https URLs.",
      "LWP::UserAgent handles redirects, cookies and proxies but is a CPAN install.",
      "Check `success`/`is_success` and the status before trusting the body.",
      "For raw TCP, IO::Socket::INET's connect/send/recv form a byte stream; frame your own messages.",
      "Use `binmode` and explicit encoding for binary network payloads.",
    ],
  },
  {
    category: "Testing",
    name: "Test::More and prove",
    signature: "ok · is · is_deeply · done_testing",
    summary:
      "Test::More is the standard test library. Plan a number of tests or call done_testing, then assert with ok, is, like and is_deeply. prove discovers t/*.t files and reports pass/fail; `prove -l` adds lib/ to the include path.",
    example:
      "use Test::More;\n\nis(2 + 2, 4, \"addition works\");\nok(defined $value, \"value is defined\");\nlike(\"hello world\", qr/^hello/, \"starts with hello\");\nis_deeply([1, 2], [1, 2], \"lists match\");\n\nsubtest \"edge cases\" => sub {\n    is(0, 0, \"zero\");\n};\n\ndone_testing();",
    notes: [
      "A test file ends in .t and lives under t/ by convention.",
      "`use Test::More tests => N;` fails early if the count is wrong; done_testing avoids counting.",
      "`is_deeply` compares nested references structurally.",
      "`Test::Fatal` checks that code dies; `Test::MockModule` replaces methods temporarily.",
      "Run `prove -lvc t/` for verbose colour output during development.",
    ],
  },
  {
    category: "I/O",
    name: "Files, slurp and autodie",
    signature: "open my $fh, '<', $path · local $/ · autodie",
    summary:
      "Use the three-argument open with a lexical filehandle, check the result, and close the handle. Set local $/ to undef to slurp a whole file. `use autodie` turns open/close failures into exceptions.",
    example:
      "use autodie;\n\nopen my $in, '<:encoding(UTF-8)', 'data.txt';\nwhile (my $line = <$in>) {\n    chomp $line;\n    print \"$line\\n\";\n}\nclose $in;\n\nopen my $out, '>:encoding(UTF-8)', 'out.txt';\nprint $out \"hello\\n\";\nclose $out;\n\nopen my $all, '<:raw', 'data.bin';\nlocal $/;\nmy $bytes = <$all>;\nclose $all;",
    notes: [
      "The two-argument open can execute a filename beginning with a pipe; the three-argument form is safer.",
      "`:encoding(UTF-8)` decodes text on read and encodes on write.",
      "`chomp` removes the trailing newline; `chop` removes the last character.",
      "`local $/` inside a block restores the previous value afterwards.",
      "`File::Spec` and `Path::Tiny` handle paths portably; do not concatenate separators by hand.",
    ],
  },
  {
    category: "Edge cases",
    name: "Unicode and byte strings",
    signature: "use utf8 · binmode · Encode",
    summary:
      "Perl distinguishes character strings from byte strings. Source with non-ASCII text needs `use utf8`. Handles need an encoding layer or binmode. Encode converts explicitly when neither layer is in place.",
    example:
      "use utf8;\nuse Encode qw(encode decode);\n\nmy $text = \"café\";\nmy $bytes = encode(\"UTF-8\", $text);\nmy $back = decode(\"UTF-8\", $bytes);\n\nopen my $fh, '<:encoding(UTF-8)', 'input.txt';\n\nprint length($text);   # characters\nprint length($bytes);  # bytes",
    notes: [
      "Without `use utf8`, non-ASCII literals in source are treated as bytes and warn.",
      "Mixing encoded and raw strings produces mojibake and wide-character warnings.",
      "`binmode STDOUT, ':encoding(UTF-8)'` makes terminal output consistent.",
      "`Encode::is_utf8` tells you whether a scalar is currently a character string.",
      "JSON and database drivers expect UTF-8 bytes; encode at the boundary.",
    ],
  },
  {
    category: "Edge cases",
    name: "Context and autovivification",
    signature: "scalar/list context · $h{a}{b}",
    summary:
      "The same expression can mean different things in scalar and list context. Reading a nested hash autovivifies intermediate levels, creating empty containers as a side effect. Both features are powerful and easy to trigger accidentally.",
    example:
      "my @list = (1, 2, 3);\nmy $count = @list;          # scalar context: 3\nmy @copy = @list;           # list context: the elements\n\nmy %h;\nif (exists $h{a}{b}) { }    # autovivifies $h{a} as a hashref\nprint scalar keys %{$h{a}}; # 0\n\nmy @result = map { $_ * 2 } @list;\nmy $last = map { $_ * 2 } @list;  # last value only",
    notes: [
      "Check nested keys with `exists $h{a} && exists $h{a}{b}` to avoid autovivification.",
      "`scalar` forces scalar context; parentheses do not.",
      "A function's return value depends on the caller's context; document both.",
      "`each %hash` returns a key/value pair in list context and a key in scalar context.",
      "`wantarray` is the sub's way to detect list vs scalar context.",
    ],
  },
];
