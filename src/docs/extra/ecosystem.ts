import type { LanguageId } from "../../model/types";
import type { DocEntry } from "../types";

/**
 * Cross-cutting ecosystem coverage: the tasks every working program needs,
 * shown in each target's own libraries. These supplement the language and
 * database/networking entries with regex, files, CLI, crypto and logging.
 */
export const ECOSYSTEM: Record<LanguageId, DocEntry[]> = {
  hlsl: [],
  rpg: [],
  lean: [],
  julia: [],
  python: [
    {
      category: "Strings",
      name: "Regular expressions with re",
      signature: "re.compile · re.search · m.group · re.sub",
      summary:
        "The re module compiles patterns into objects you can reuse. search finds anywhere, match anchors at the start, findall returns strings or tuples of groups, and sub replaces. Raw strings (r\"...\") avoid double-escaping backslashes.",
      example:
        "import re\n\npattern = re.compile(r\"(?P<key>\\w+)=(?P<value>\\w+)\")\nm = pattern.search(\"a=1 b=2\")\nif m:\n    print(m.group(\"key\"), m.group(\"value\"))\n\nparts = re.split(r\",\\s*\", \"a, b,c\")\ncleaned = re.sub(r\"\\s+\", \" \", \"too   much\").strip()",
      notes: [
        "Compile once outside a loop; the module caches patterns, but an explicit object is clearer.",
        "`\\d` is a Unicode digit by default; use re.ASCII for byte-style classes.",
        "Greedy `.*` is the usual bug; prefer explicit classes or non-greedy `.*?`.",
        "Groups are numbered by opening parenthesis and can also be named with (?P<name>...).",
        "Untrusted patterns can backtrack catastrophically; cap input length or use a safer engine.",
      ],
    },
    {
      category: "I/O",
      name: "Files and paths with pathlib",
      signature: "Path · read_text · write_text · glob · mkdir",
      summary:
        "pathlib treats paths as objects and handles separators across platforms. Read and write text with an explicit encoding, list directories with iterdir or glob, and create parents with mkdir(parents=True).",
      example:
        "from pathlib import Path\n\nroot = Path(\"data\")\nroot.mkdir(parents=True, exist_ok=True)\npath = root / \"notes.txt\"\npath.write_text(\"hello\\n\", encoding=\"utf-8\")\ntext = path.read_text(encoding=\"utf-8\")\n\nfor item in root.glob(\"*.txt\"):\n    print(item.name, item.stat().st_size)",
      notes: [
        "Specify encoding=\"utf-8\"; the platform default is not always UTF-8.",
        "`Path.write_text` truncates and rewrites; for atomic updates write a temp file then os.replace.",
        "`resolve()` makes an absolute path and resolves symlinks; `absolute()` does not.",
        "Use `shutil` for copying trees, removing directories and disk usage.",
        "Opening a file without a context manager can leak the handle.",
      ],
    },
    {
      category: "Tooling",
      name: "Command-line arguments with argparse",
      signature: "ArgumentParser · add_argument · parse_args",
      summary:
        "argparse turns argv into typed options, generates help, and rejects invalid input with a non-zero exit. Positional arguments are required; --flags are optional. Subparsers build multi-command tools.",
      example:
        "import argparse\n\nparser = argparse.ArgumentParser(prog=\"notes\")\nparser.add_argument(\"path\", type=argparse.FileType(\"r\"))\nparser.add_argument(\"--limit\", type=int, default=10)\nparser.add_argument(\"--verbose\", action=\"store_true\")\nargs = parser.parse_args()\nprint(args.path.name, args.limit, args.verbose)",
      notes: [
        "Use `type=` for conversion and `choices=` for a fixed set of values.",
        "`action=\"store_true\"` makes a boolean flag; `count` counts repetitions.",
        "Exit codes matter to scripts: argparse exits 2 on bad usage.",
        "Keep stdout for data and stderr for diagnostics.",
        "For large CLIs, subparsers or the click/typer libraries scale better.",
      ],
    },
    {
      category: "Security",
      name: "Hashing, secrets and passwords",
      signature: "hashlib · secrets · hmac.compare_digest",
      summary:
        "hashlib computes digests (SHA-256 and friends) for integrity. secrets generates cryptographic tokens and random choices. Passwords need a slow, salted KDF such as scrypt, bcrypt or Argon2, never a plain SHA-256.",
      example:
        "import hashlib, hmac, secrets\n\ndigest = hashlib.sha256(b\"payload\").hexdigest()\ntoken = secrets.token_urlsafe(32)\n\nexpected = hmac.new(b\"key\", b\"message\", hashlib.sha256).digest()\nactual = hmac.new(b\"key\", b\"message\", hashlib.sha256).digest()\nprint(hmac.compare_digest(expected, actual))\n\n# Passwords: use a KDF from passlib/argon2-cffi, not sha256.",
      notes: [
        "Random is not cryptographic; use secrets or os.urandom for tokens.",
        "Compare MACs with hmac.compare_digest to avoid timing leaks.",
        "A hash guarantees integrity only when the expected value is trusted.",
        "Salts make precomputed tables useless; the KDF work factor makes guessing slow.",
        "Never log secrets, tokens or full personal data.",
      ],
    },
    {
      category: "Tooling",
      name: "Logging",
      signature: "logging.getLogger · .info · basicConfig",
      summary:
        "The logging module offers levels, handlers and formatters. Get a named logger per module, configure once at the entry point, and log structured messages with parameters. Libraries should add a NullHandler and let the application configure output.",
      example:
        "import logging\n\nlogging.basicConfig(level=logging.INFO,\n                    format=\"%(asctime)s %(levelname)s %(name)s %(message)s\")\nlog = logging.getLogger(\"app\")\nlog.info(\"loaded %d rows\", 42)\nlog.warning(\"retrying %s\", url)\n\ntry:\n    1 / 0\nexcept ZeroDivisionError:\n    log.exception(\"calculation failed\")",
      notes: [
        "Use `%s`-style parameters; the message is only formatted if the level is enabled.",
        "`log.exception` includes the traceback; `log.error` does not.",
        "Handlers decide destination (console, file, syslog); formatters decide shape.",
        "JSON logs are easier to aggregate; a custom formatter can emit them.",
        "Do not configure logging in library code; let the application own it.",
      ],
    },
  ],
  cpp: [
    {
      category: "Strings",
      name: "Regular expressions with <regex>",
      signature: "std::regex · std::regex_search · std::smatch",
      summary:
        "The standard regex library supports ECMAScript, basic, extended and grep grammars. Compile the pattern once, then search or replace. It is convenient but slower than hand-written parsers, so avoid it in hot loops.",
      example:
        "#include <regex>\n#include <string>\n\nstd::regex pattern(R\"((\\w+)=(\\w+))\");\nstd::smatch m;\nstd::string text = \"key=value\";\nif (std::regex_search(text, m, pattern)) {\n    std::cout << m[1] << \" -> \" << m[2];\n}\nauto replaced = std::regex_replace(text, std::regex(\"=\"), \":\");",
      notes: [
        "Use raw string literals for patterns so backslashes are not escaped twice.",
        "Constructing a std::regex is expensive; keep it outside loops.",
        "`std::regex_search` finds anywhere; `std::regex_match` must consume the whole string.",
        "The standard grammar is not PCRE; lookarounds and some constructs are unavailable.",
        "For heavy use, consider RE2, Boost.Regex or a dedicated parser.",
      ],
    },
    {
      category: "I/O",
      name: "Files and paths with <filesystem>",
      signature: "std::filesystem::path · exists · directory_iterator",
      summary:
        "C++17's filesystem library handles paths, existence checks, directory iteration and file operations portably. Use std::ifstream/ofstream for content, and check stream state after every operation.",
      example:
        "#include <filesystem>\n#include <fstream>\n\nnamespace fs = std::filesystem;\nfs::create_directories(\"data\");\nauto path = fs::path(\"data\") / \"notes.txt\";\n\nstd::ofstream out(path);\nout << \"hello\\n\";\nout.close();\n\nfor (const auto& entry : fs::directory_iterator(\"data\")) {\n    std::cout << entry.path().filename() << \"\\n\";\n}",
      notes: [
        "Use `path` and `operator/` rather than string concatenation with separators.",
        "Streams convert to bool; check `if (!out)` after opening and writing.",
        "`directory_iterator` may throw or take an error_code; choose one style consistently.",
        "`fs::remove_all` deletes recursively and is dangerous; guard destructive operations.",
        "Close or flush output before another process reads the file.",
      ],
    },
    {
      category: "Tooling",
      name: "Command-line arguments",
      signature: "int main(int argc, char** argv) · CLI11",
      summary:
        "main receives the argument count and an array of C strings. Parse them yourself for tiny tools, or use CLI11 for typed options, help and validation. Return non-zero on invalid input.",
      example:
        "#include <iostream>\n#include <string>\n\nint main(int argc, char** argv) {\n    if (argc < 2) {\n        std::cerr << \"usage: app <path>\\n\";\n        return 2;\n    }\n    std::string path = argv[1];\n    std::cout << path << \"\\n\";\n    return 0;\n}",
      notes: [
        "argv[0] is the program name; real arguments start at argv[1].",
        "Use std::string(argv[i]) to avoid manual pointer arithmetic.",
        "CLI11 (vcpkg install cli11) provides add_option, add_flag and subcommands.",
        "Keep stdout for data and stderr for usage and errors.",
        "Avoid getopt on Windows; it is POSIX-specific.",
      ],
    },
    {
      category: "Security",
      name: "Hashing with OpenSSL",
      signature: "EVP_Digest · SHA256 · RAND_bytes",
      summary:
        "OpenSSL provides hashing, HMAC, encryption and cryptographic random bytes. Use the EVP high-level API rather than deprecated SHA256_* functions. Never use rand() for security, and never roll your own crypto.",
      example:
        "#include <openssl/evp.h>\n#include <openssl/rand.h>\n\nunsigned char out[EVP_MAX_MD_SIZE];\nunsigned int len = 0;\nEVP_Digest(\"payload\", 7, out, &len, EVP_sha256(), nullptr);\n\nunsigned char key[32];\nRAND_bytes(key, sizeof(key));",
      notes: [
        "Link with -lcrypto; the studio's generated programs do not include crypto.",
        "A digest is not encryption and not a password KDF.",
        "Use HMAC for message authentication and constant-time comparison.",
        "RAND_bytes fails; check its return value.",
        "For passwords use Argon2, scrypt or bcrypt libraries.",
      ],
    },
    {
      category: "Tooling",
      name: "Logging with spdlog or iostreams",
      signature: "spdlog::info · std::cerr · levels",
      summary:
        "For small programs, std::cerr with a level prefix is enough. spdlog adds formatting, sinks, levels and asynchronous logging. Log to stderr so stdout stays machine-readable.",
      example:
        "#include <spdlog/spdlog.h>\n\nspdlog::set_level(spdlog::level::info);\nspdlog::info(\"loaded {} rows\", 42);\nspdlog::warn(\"retrying {}\", url);\nspdlog::error(\"failed: {}\", reason);",
      notes: [
        "spdlog is header-only by default; link the compiled version for faster builds.",
        "Use parameter placeholders; do not build strings that may be discarded by level.",
        "A rotating file sink prevents logs from filling the disk.",
        "Never log secrets or full personal data.",
        "Flush before a crash path if the log must survive.",
      ],
    },
  ],
  csharp: [
    {
      category: "Strings",
      name: "Regular expressions",
      signature: "new Regex · Regex.Match · Regex.Replace",
      summary:
        "System.Text.RegularExpressions supports named groups, lookarounds and replacement patterns. Compile or cache a Regex for repeated use, and set a timeout to bound catastrophic backtracking.",
      example:
        "using System.Text.RegularExpressions;\n\nvar regex = new Regex(@\"(?<key>\\w+)=(?<value>\\w+)\",\n    RegexOptions.Compiled, TimeSpan.FromSeconds(1));\nvar match = regex.Match(\"a=1 b=2\");\nif (match.Success)\n    Console.WriteLine(match.Groups[\"key\"].Value);\n\nstring replaced = Regex.Replace(\"a  b\", @\"\\s+\", \" \");",
      notes: [
        "Use verbatim strings (@\"...\") so backslashes are not escaped twice.",
        "Always pass a timeout for patterns applied to untrusted input.",
        "`RegexOptions.NonBacktracking` (newer .NET) avoids catastrophic backtracking for supported syntax.",
        "Static Regex methods cache recent patterns; an instance is clearer for a hot path.",
        "`[GeneratedRegex]` source-generates the matcher at compile time.",
      ],
    },
    {
      category: "I/O",
      name: "Files, directories and async I/O",
      signature: "File.ReadAllTextAsync · Directory · Path",
      summary:
        "System.IO provides File, Directory and Path helpers. Use async methods for I/O-bound work, specify encodings, and combine paths with Path.Combine rather than string concatenation.",
      example:
        "using System.IO;\nusing System.Text;\n\nstring path = Path.Combine(\"data\", \"notes.txt\");\nDirectory.CreateDirectory(\"data\");\nawait File.WriteAllTextAsync(path, \"hello\\n\", Encoding.UTF8);\nstring text = await File.ReadAllTextAsync(path, Encoding.UTF8);\n\nforeach (string file in Directory.EnumerateFiles(\"data\", \"*.txt\"))\n    Console.WriteLine(Path.GetFileName(file));",
      notes: [
        "`File.ReadAllText` loads the whole file; stream large files with StreamReader.",
        "Use `FileShare.Read` when another process may be writing.",
        "`Path.GetFullPath` normalises; `Path.GetFileName` strips directories.",
        "`File.Move` with overwrite is not atomic across volumes.",
        "File APIs throw IOException/UnauthorizedAccessException; handle or wrap them.",
      ],
    },
    {
      category: "Tooling",
      name: "Command-line arguments and System.CommandLine",
      signature: "args[] · System.CommandLine · --option",
      summary:
        "Main receives a string array. Small tools can parse it directly; System.CommandLine adds typed options, validation, help and subcommands. Return a non-zero exit code on errors.",
      example:
        "static int Main(string[] args) {\n    if (args.Length == 0) {\n        Console.Error.WriteLine(\"usage: app <path>\");\n        return 2;\n    }\n    Console.WriteLine(args[0]);\n    return 0;\n}",
      notes: [
        "Use Environment.ExitCode or return an int to signal failure.",
        "System.CommandLine is a NuGet package; define Option<T> and Command objects.",
        "Keep stdout for data and stderr for diagnostics.",
        "Validate paths and numeric ranges before doing work.",
        "Top-level statements are fine for small tools; a Main method is clearer for options.",
      ],
    },
    {
      category: "Security",
      name: "Hashing, random bytes and AES-GCM",
      signature: "SHA256.HashData · RandomNumberGenerator · AesGcm",
      summary:
        "System.Security.Cryptography provides hashes, HMAC, authenticated encryption and secure random bytes. Use RandomNumberGenerator for tokens, not Random. For passwords use a KDF such as Rfc2898DeriveBytes or a dedicated library.",
      example:
        "using System.Security.Cryptography;\nusing System.Text;\n\nbyte[] digest = SHA256.HashData(Encoding.UTF8.GetBytes(\"payload\"));\nbyte[] token = RandomNumberGenerator.GetBytes(32);\n\nusing var aes = new AesGcm(key, 16);\naes.Encrypt(nonce, plaintext, ciphertext, tag);",
      notes: [
        "Random is predictable and unsuitable for anything security-related.",
        "AES-GCM authenticates as well as encrypts; never reuse a nonce with the same key.",
        "Compare MACs with CryptographicOperations.FixedTimeEquals.",
        "SHA-256 is a digest, not a password hash; use a slow KDF with a salt.",
        "Store keys outside source control, ideally in a secret manager or OS keystore.",
      ],
    },
    {
      category: "Tooling",
      name: "Logging with ILogger and Serilog",
      signature: "ILogger<T> · LogInformation · Serilog",
      summary:
        "Microsoft.Extensions.Logging is the abstraction; Serilog, NLog or the console provider are backends. Inject ILogger<T>, use message templates with named properties, and let configuration decide levels and sinks.",
      example:
        "public class Worker {\n    private readonly ILogger<Worker> log;\n    public Worker(ILogger<Worker> log) { this.log = log; }\n\n    public void Run(int rows) {\n        log.LogInformation(\"loaded {Rows} rows\", rows);\n        log.LogWarning(\"retrying {Url}\", url);\n    }\n}",
      notes: [
        "Named placeholders ({Rows}) become structured fields, unlike string interpolation.",
        "Configure levels per category; verbose library logs can be turned down.",
        "Serilog sinks write to files, Seq, Elasticsearch and more.",
        "Never log secrets or full personal data; redact at the source.",
        "Use scopes or a trace id to correlate a request across services.",
      ],
    },
  ],
  go: [
    {
      category: "Strings",
      name: "Regular expressions with regexp",
      signature: "regexp.MustCompile · FindStringSubmatch · ReplaceAllString",
      summary:
        "The regexp package uses RE2 syntax: linear-time matching with no backreferences or lookarounds. Compile a pattern once, then use Find, Match and Replace. MustCompile panics on a bad pattern, which is appropriate for constants.",
      example:
        "import \"regexp\"\n\nvar pattern = regexp.MustCompile(`(?P<key>\\w+)=(?P<value>\\w+)`)\nm := pattern.FindStringSubmatch(\"a=1 b=2\")\nif m != nil {\n    fmt.Println(m[1], m[2])\n}\n\nout := pattern.ReplaceAllString(\"a=1\", \"$key:$value\")",
      notes: [
        "RE2 rejects backreferences and lookarounds; rewrite the pattern or use a parser.",
        "`MustCompile` is for package-level constants; use Compile for user input and handle the error.",
        "Named groups are available through SubexpIndex.",
        "Go's regexp is safe from catastrophic backtracking by design.",
        "For simple prefix/suffix work, strings.HasPrefix and strings.Cut are faster.",
      ],
    },
    {
      category: "I/O",
      name: "Files and paths with os and filepath",
      signature: "os.ReadFile · os.Create · filepath.Join · WalkDir",
      summary:
        "os reads and writes whole files; filepath builds and cleans paths; filepath.WalkDir walks a tree. Use bufio.Scanner or io.Reader for large files, and always close what you open.",
      example:
        "import (\n    \"os\"\n    \"path/filepath\"\n)\n\ndata, err := os.ReadFile(\"data/notes.txt\")\nif err != nil { return err }\n\npath := filepath.Join(\"data\", \"out.txt\")\nif err := os.WriteFile(path, []byte(\"hello\\n\"), 0o644); err != nil {\n    return err\n}\n\nfilepath.WalkDir(\"data\", func(p string, d os.DirEntry, err error) error {\n    if err != nil { return err }\n    fmt.Println(p)\n    return nil\n})",
      notes: [
        "`os.ReadFile` loads the whole file into memory; use os.Open plus a scanner for large data.",
        "File modes matter on Unix; 0o644 is a common default.",
        "`filepath.Join` cleans separators; do not concatenate with \"/\".",
        "`os.Stat` returns an error you can test with os.IsNotExist.",
        "Defer Close immediately after a successful Open.",
      ],
    },
    {
      category: "Tooling",
      name: "Command-line flags with flag or Cobra",
      signature: "flag.String · flag.Parse · cobra.Command",
      summary:
        "The flag package parses typed flags and generates usage. Positional arguments remain in flag.Args(). Cobra adds subcommands, persistent flags and shell completion for larger tools.",
      example:
        "import \"flag\"\n\npath := flag.String(\"path\", \"data.txt\", \"input file\")\nlimit := flag.Int(\"limit\", 10, \"max rows\")\nverbose := flag.Bool(\"v\", false, \"verbose output\")\nflag.Parse()\n\nif flag.NArg() > 0 {\n    fmt.Println(\"extra:\", flag.Arg(0))\n}\n_ = path; _ = limit; _ = verbose",
      notes: [
        "`flag.Parse()` must run before reading flag values.",
        "Unknown flags print usage and exit 2 by default.",
        "`flag.Args()` returns positional arguments after the flags.",
        "Cobra is the standard for multi-command CLIs; Viper pairs with it for config.",
        "Write usage to stderr and keep stdout for data.",
      ],
    },
    {
      category: "Security",
      name: "Hashing and secure random",
      signature: "sha256.Sum256 · crypto/rand · hmac",
      summary:
        "crypto/sha256 computes digests, crypto/hmac authenticates messages, and crypto/rand provides cryptographic randomness. math/rand is for simulations and tests only.",
      example:
        "import (\n    \"crypto/rand\"\n    \"crypto/sha256\"\n    \"encoding/hex\"\n)\n\nsum := sha256.Sum256([]byte(\"payload\"))\nfmt.Println(hex.EncodeToString(sum[:]))\n\ntoken := make([]byte, 32)\nif _, err := rand.Read(token); err != nil { return err }",
      notes: [
        "`math/rand` is deterministic given a seed and unsuitable for tokens.",
        "Use hmac.Equal for constant-time comparison.",
        "SHA-256 is a digest, not a password hash; use bcrypt or argon2.",
        "crypto/rand.Read fills the slice or returns an error; check it.",
        "Never store keys or tokens in source control.",
      ],
    },
    {
      category: "Tooling",
      name: "Logging with log/slog",
      signature: "slog.Info · slog.With · JSONHandler",
      summary:
        "log/slog (Go 1.21+) emits structured logs with key/value attributes. Use a JSON handler in production and a text handler in development. Pass a logger down rather than relying on the global one in libraries.",
      example:
        "import \"log/slog\"\n\nlogger := slog.New(slog.NewJSONHandler(os.Stdout, nil))\nlogger.Info(\"loaded rows\", \"count\", 42)\nlogger.Warn(\"retrying\", \"url\", url, \"attempt\", 2)\n\nchild := logger.With(\"request_id\", id)\nchild.Error(\"failed\", \"err\", err)",
      notes: [
        "Attributes keep logs queryable; formatted message strings do not.",
        "Set levels on the handler: Debug, Info, Warn, Error.",
        "Log to stderr or a collector, not stdout, if stdout carries data.",
        "Redact secrets and personal data before logging.",
        "A request-scoped logger with an id makes tracing possible.",
      ],
    },
  ],
  rust: [
    {
      category: "Strings",
      name: "Regular expressions with the regex crate",
      signature: "Regex::new · captures · replace_all",
      summary:
        "The regex crate provides linear-time matching without backreferences or lookarounds. Compile once with Regex::new, use captures for groups and replace_all for substitution. Add the crate with cargo add regex.",
      example:
        "use regex::Regex;\n\nlet re = Regex::new(r\"(?P<key>\\w+)=(?P<value>\\w+)\").unwrap();\nlet caps = re.captures(\"a=1 b=2\").unwrap();\nprintln!(\"{} {}\", &caps[\"key\"], &caps[\"value\"]);\n\nlet out = re.replace_all(\"a=1\", \"$key:$value\");\nlet is_match = re.is_match(\"x=2\");",
      notes: [
        "Use raw strings (r\"...\") so backslashes are not escaped twice.",
        "Compiling a regex is expensive; store it once, for example in a OnceLock or lazy_static.",
        "No backreferences or lookaround; use the fancy-regex crate only when necessary.",
        "`captures` returns Option; handle None rather than unwrapping untrusted input.",
        "The crate's linear-time guarantee makes it safe on untrusted input.",
      ],
    },
    {
      category: "I/O",
      name: "Files and paths with std::fs",
      signature: "std::fs::read_to_string · File · PathBuf",
      summary:
        "std::fs reads and writes whole values; File and BufReader stream. Path and PathBuf handle separators portably. Every operation returns io::Result, so use ? and add context.",
      example:
        "use std::fs;\nuse std::io::{BufRead, BufReader};\nuse std::path::PathBuf;\n\nlet path = PathBuf::from(\"data\").join(\"notes.txt\");\nfs::create_dir_all(\"data\")?;\nfs::write(&path, \"hello\\n\")?;\nlet text = fs::read_to_string(&path)?;\n\nlet file = fs::File::open(&path)?;\nfor line in BufReader::new(file).lines() {\n    println!(\"{}\", line?);\n}",
      notes: [
        "Prefer PathBuf and join over string concatenation.",
        "`read_to_string` requires valid UTF-8; use read for bytes.",
        "Stream large files with BufReader instead of loading everything.",
        "Check the error kind with e.kind() when behaviour depends on it (NotFound, PermissionDenied).",
        "Writes are not atomic; write to a temp file and rename for durability.",
      ],
    },
    {
      category: "Tooling",
      name: "Command-line arguments with clap",
      signature: "#[derive(Parser)] · #[arg] · parse",
      summary:
        "clap derives a parser from a struct: each field is an option or positional argument. It generates help, validates types and supports subcommands. cargo add clap --features derive installs it.",
      example:
        "use clap::Parser;\n\n#[derive(Parser, Debug)]\n#[command(name = \"notes\")]\nstruct Args {\n    /// Input file\n    path: String,\n    #[arg(short, long, default_value_t = 10)]\n    limit: usize,\n    #[arg(short, long)]\n    verbose: bool,\n}\n\nlet args = Args::parse();\nprintln!(\"{:?}\", args);",
      notes: [
        "Doc comments become help text, so write them as user-facing descriptions.",
        "`#[arg(short, long)]` creates -l/--limit; a default_value_t keeps it optional.",
        "Subcommands use an enum with #[command(subcommand)].",
        "clap exits with a non-zero status on invalid input automatically.",
        "Keep stdout for data and stderr for diagnostics.",
      ],
    },
    {
      category: "Security",
      name: "Hashing and secure random",
      signature: "sha2 · rand · hmac · argon2",
      summary:
        "Rust splits crypto into focused crates: sha2 for digests, hmac for authentication, rand for randomness and argon2/bcrypt for passwords. Add them with cargo add. Never use a non-cryptographic hasher for security.",
      example:
        "use sha2::{Digest, Sha256};\nuse rand::RngCore;\n\nlet mut hasher = Sha256::new();\nhasher.update(b\"payload\");\nlet digest = hasher.finalize();\n\nlet mut token = [0u8; 32];\nrand::thread_rng().fill_bytes(&mut token);",
      notes: [
        "`rand::thread_rng` is cryptographically secure; use getrandom directly when you need OS entropy.",
        "Use hmac's verify_slice for constant-time comparison.",
        "SHA-256 is a digest, not a password hash; use argon2 or bcrypt.",
        "Zeroize secrets after use when they live in memory.",
        "Never hand-roll encryption; use a reviewed crate such as chacha20poly1305 or aes-gcm.",
      ],
    },
    {
      category: "Tooling",
      name: "Logging with tracing",
      signature: "tracing::info! · #[instrument] · subscriber",
      summary:
        "tracing emits structured events with fields and spans. A subscriber collects them; tracing-subscriber prints or exports them. #[instrument] wraps a function in a span so its arguments and timing are captured.",
      example:
        "use tracing::{info, warn, instrument};\n\n#[instrument]\nfn load(rows: usize) {\n    info!(rows, \"loaded rows\");\n    warn!(url = %url, \"retrying\");\n}\n\nfn main() {\n    tracing_subscriber::fmt::init();\n    load(42);\n}",
      notes: [
        "Add tracing and tracing-subscriber with cargo add.",
        "Fields (`rows`, `url`) stay structured; interpolated strings do not.",
        "Spans nest and carry context across async tasks.",
        "Set the level filter with EnvFilter for production control.",
        "Do not log secrets; redact before emitting.",
      ],
    },
  ],
  java: [
    {
      category: "Strings",
      name: "Regular expressions with java.util.regex",
      signature: "Pattern.compile · Matcher · replaceAll",
      summary:
        "Pattern compiles a regex; Matcher finds, groups and replaces. Compile patterns once and reuse them. Java's syntax supports lookarounds and named groups, but backtracking can be expensive on hostile input.",
      example:
        "import java.util.regex.*;\n\nPattern pattern = Pattern.compile(\"(?<key>\\\\w+)=(?<value>\\\\w+)\");\nMatcher m = pattern.matcher(\"a=1 b=2\");\nif (m.find()) {\n    System.out.println(m.group(\"key\") + \" \" + m.group(\"value\"));\n}\nString out = \"a=1\".replaceAll(\"=\", \":\");",
      notes: [
        "In a Java string, a regex backslash needs a double backslash: \\\\d.",
        "`find` searches anywhere; `matches` must match the whole input.",
        "Named groups require Java 7+ and are retrieved with group(\"name\").",
        "Compile outside loops; Pattern is immutable and thread-safe.",
        "Bound input length or use a timeout thread for untrusted patterns.",
      ],
    },
    {
      category: "I/O",
      name: "Files and paths with java.nio.file",
      signature: "Path.of · Files.readString · Files.writeString",
      summary:
        "java.nio.file is the modern file API. Path represents a location, Files performs operations, and streams or readers handle large content. Specify a charset and prefer try-with-resources for anything open.",
      example:
        "import java.nio.file.*;\nimport java.nio.charset.StandardCharsets;\n\nPath path = Path.of(\"data\", \"notes.txt\");\nFiles.createDirectories(path.getParent());\nFiles.writeString(path, \"hello\\n\", StandardCharsets.UTF_8);\nString text = Files.readString(path, StandardCharsets.UTF_8);\n\ntry (var lines = Files.lines(path)) {\n    lines.forEach(System.out::println);\n}",
      notes: [
        "`Files.readString` loads the whole file; use Files.lines or a BufferedReader for large files.",
        "Always pass StandardCharsets.UTF_8 rather than relying on the platform default.",
        "`Files.walk` streams a directory tree; close the stream.",
        "`Files.move` with StandardCopyOption.ATOMIC_MOVE replaces atomically on the same volume.",
        "Check Files.exists before reading only as a hint; handle NoSuchFileException as the truth.",
      ],
    },
    {
      category: "Tooling",
      name: "Command-line arguments and picocli",
      signature: "args[] · picocli.CommandLine",
      summary:
        "main receives a String array. picocli turns annotated fields into options, help, validation and subcommands. Return a non-zero exit code on bad input.",
      example:
        "public static void main(String[] args) {\n    if (args.length == 0) {\n        System.err.println(\"usage: app <path>\");\n        System.exit(2);\n    }\n    System.out.println(args[0]);\n}\n\n// picocli:\n// @Command(name = \"app\")\n// class App implements Runnable { @Option(names=\"--limit\") int limit; }",
      notes: [
        "Use System.exit with a small, documented set of exit codes.",
        "picocli is a Maven/Gradle dependency; its annotations generate help and parsing.",
        "Args are strings; parse numbers with Integer.parseInt and handle NumberFormatException.",
        "Keep stdout for data, stderr for diagnostics.",
        "Libraries such as JCommander and picocli avoid hand-written parsing.",
      ],
    },
    {
      category: "Security",
      name: "Hashing and secure random",
      signature: "MessageDigest · SecureRandom · Mac",
      summary:
        "MessageDigest computes hashes, Mac computes HMACs, and SecureRandom generates cryptographic values. Use these instead of Random or hashCode. For passwords use a KDF such as PBKDF2, bcrypt or Argon2.",
      example:
        "import java.security.*;\nimport javax.crypto.Mac;\nimport javax.crypto.spec.SecretKeySpec;\n\nMessageDigest md = MessageDigest.getInstance(\"SHA-256\");\nbyte[] digest = md.digest(\"payload\".getBytes(java.nio.charset.StandardCharsets.UTF_8));\n\nSecureRandom random = new SecureRandom();\nbyte[] token = new byte[32];\nrandom.nextBytes(token);\n\nMac mac = Mac.getInstance(\"HmacSHA256\");\nmac.init(new SecretKeySpec(key, \"HmacSHA256\"));",
      notes: [
        "`Random` and `hashCode` are not cryptographic.",
        "Compare digests with MessageDigest.isEqual for constant-time behaviour.",
        "A password hash needs a salt and a work factor; PBKDF2WithHmacSHA256 is built in.",
        "Never log keys or tokens.",
        "Prefer AES-GCM over AES-CBC for authenticated encryption.",
      ],
    },
    {
      category: "Tooling",
      name: "Logging with SLF4J and java.util.logging",
      signature: "LoggerFactory.getLogger · log.info · levels",
      summary:
        "SLF4J is the common facade; Logback or Log4j2 is the backend. Use parameterized messages so formatting is skipped when a level is disabled. java.util.logging is built in and adequate for small tools.",
      example:
        "import org.slf4j.Logger;\nimport org.slf4j.LoggerFactory;\n\npublic class App {\n    private static final Logger log = LoggerFactory.getLogger(App.class);\n\n    void run(int rows) {\n        log.info(\"loaded {} rows\", rows);\n        log.warn(\"retrying {}\", url);\n        log.error(\"failed\", err);\n    }\n}",
      notes: [
        "`log.info(\"id={}\", id)` avoids building a string when info is disabled.",
        "The backend config (logback.xml or log4j2.xml) decides levels, appenders and format.",
        "Never log secrets or full personal data.",
        "Use MDC or a request id to correlate logs.",
        "A library should depend on the SLF4J API, not a concrete backend.",
      ],
    },
  ],
  javascript: [
    {
      category: "Strings",
      name: "Regular expressions",
      signature: "new RegExp · .test · .match · .replace",
      summary:
        "JavaScript regular expressions are objects: build one with a literal (`/a+/g`) or `new RegExp(source, flags)`, then `test` for a boolean, `exec`/`match` for captures and `replace` for rewriting.",
      example:
        'const pattern = /(\\w+)=(\\w+)/g;\nfor (const match of "a=1 b=2".matchAll(pattern)) {\n  console.log(match[1], match[2]);\n}',
      notes: [
        "The `g` flag makes `exec`/`matchAll` iterate; without it only the first match is seen.",
        "`replace` with a string replaces the first match; use `replaceAll` or a `g` regex for every one.",
        "A literal regex is compiled once; `new RegExp` inside a loop recompiles.",
        "Named groups (`(?<year>\\d{4})`) arrive in `match.groups`.",
        "Escape user text with `RegExp.escape` (or a manual helper) before putting it in a pattern.",
      ],
    },
    {
      category: "I/O",
      name: "Files with node:fs",
      signature: "readFileSync · writeFileSync · readdirSync",
      summary:
        "`node:fs` has a synchronous and a promise API for the same operations. Write text with an explicit encoding, and create the directory first — `writeFileSync` does not create parents.",
      example:
        'import { mkdirSync, readFileSync, writeFileSync } from "node:fs";\n\nmkdirSync("data", { recursive: true });\nwriteFileSync("data/notes.txt", "hello\\n", "utf8");\nconsole.log(readFileSync("data/notes.txt", "utf8"));',
      notes: [
        "Always pass `\"utf8\"`; without it the result is a Buffer.",
        "`recursive: true` makes `mkdirSync` idempotent.",
        "Use the `fs/promises` variants in request handlers so the event loop keeps moving.",
        "`writeFileSync` truncates; write a temp file and rename for atomic updates.",
        "Paths come from `node:path`, not string concatenation, so Windows separators work.",
      ],
    },
  ],
  typescript: [
    {
      category: "Concepts",
      name: "Types at the boundary",
      signature: "unknown · type guard · satisfies",
      summary:
        "Data from JSON, HTTP or a form is untrusted. Parse it into `unknown`, narrow it with a type guard, and keep the typed value inside your program. `satisfies` checks a literal against a type without widening it.",
      example:
        'type User = { id: number; name: string };\n\nfunction isUser(value: unknown): value is User {\n  const record = value as Record<string, unknown>;\n  return typeof record.id === "number" && typeof record.name === "string";\n}',
      notes: [
        "`as` is an assertion, not a check; a guard actually inspects the value.",
        "`satisfies Config` catches typos while keeping the literal's narrow type.",
        "Exhaustive `switch` over a union needs a `never` default to fail at compile time.",
        "Zod and similar validators produce both the check and the type from one schema.",
        "Enable `noUncheckedIndexedAccess` to make array reads `T | undefined`.",
      ],
    },
    {
      category: "Tooling",
      name: "Project references and builds",
      signature: "tsc -b · composite · declaration",
      summary:
        "Large projects split into referenced packages so each one type-checks once. `composite: true` writes declarations and a build graph, and `tsc -b` rebuilds only what changed.",
      example:
        '{\n  "compilerOptions": {\n    "composite": true,\n    "declaration": true,\n    "outDir": "dist"\n  },\n  "references": [{ "path": "../shared" }]\n}',
      notes: [
        "A referenced project must be `composite` and have its own tsconfig.",
        "`tsc -b --clean` removes the build outputs and the incremental state.",
        "Declaration files are what consumers type-check against; keep them in sync with emit.",
        "Path aliases must be mirrored in the bundler config; tsc alone does not rewrite them.",
        "`--incremental` caches the last run in `.tsbuildinfo`; commit or ignore it deliberately.",
      ],
    },
  ],
  php: [
    {
      category: "Strings",
      name: "Regular expressions with preg",
      signature: "preg_match · preg_replace · preg_split",
      summary:
        "PHP's PCRE functions take the pattern as a string with delimiters (`/…/`). `preg_match` fills a matches array, `preg_match_all` collects every match, and `preg_replace` rewrites.",
      example:
        'preg_match("/(?P<key>\\w+)=(?P<value>\\w+)/", "a=1", $m);\necho $m["key"] . "=" . $m["value"] . PHP_EOL;\n\necho preg_replace("/\\s+/", " ", "too   much") . PHP_EOL;',
      notes: [
        "A delimiter is required; `/`, `#` and `~` are common choices.",
        "`preg_quote` escapes user text before it goes into a pattern.",
        "`preg_last_error()` explains a false return (backtrack limit, bad UTF-8).",
        "Use the `u` modifier for Unicode strings; without it, `.` works on bytes.",
        "`preg_replace_callback` is the safe way to rewrite with computed replacements.",
      ],
    },
    {
      category: "Database",
      name: "PDO and prepared statements",
      signature: "new PDO · prepare · execute · fetch",
      summary:
        "PDO is the built-in database layer: one API for SQLite, MySQL, PostgreSQL and SQL Server. Prepare a statement with placeholders and bind values so the driver escapes them; never interpolate user input into SQL.",
      example:
        '$pdo = new PDO("sqlite:" . __DIR__ . "/app.db");\n$pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);\n\n$stmt = $pdo->prepare("select name from users where id = :id");\n$stmt->execute(["id" => 1]);\n$row = $stmt->fetch(PDO::FETCH_ASSOC);',
      notes: [
        "`ERRMODE_EXCEPTION` turns database errors into exceptions a Try can catch.",
        "Named placeholders make a query readable; never build SQL with string concatenation.",
        "`fetchAll` loads every row into memory; loop over `fetch` for large results.",
        "A transaction is `beginTransaction` / `commit` / `rollBack` on the connection.",
        "`PDO::ATTR_EMULATE_PREPARES => false` uses real server-side prepares on MySQL.",
      ],
    },
  ],
  css: [
    {
      category: "Concepts",
      name: "Flexbox and grid in one line each",
      signature: "display: flex · display: grid",
      summary:
        "Flexbox distributes items along one axis; grid places them on two. `gap` works in both and replaces most margin hacks, and `minmax` plus `auto-fit` makes a responsive card grid without media queries.",
      example:
        ".row {\n  display: flex;\n  gap: 1rem;\n  align-items: center;\n}\n\n.cards {\n  display: grid;\n  grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr));\n  gap: 1rem;\n}",
      notes: [
        "`flex: 1` is `flex-grow: 1; flex-shrink: 1; flex-basis: 0%`.",
        "Grid items can overlap with `grid-area`; flex items cannot share a cell.",
        "`align-items` works on the cross axis, `justify-content` on the main axis.",
        "`auto-fit` collapses empty tracks; `auto-fill` keeps them.",
        "A flex item will not shrink below its content unless `min-width: 0` is set.",
      ],
    },
    {
      category: "Concepts",
      name: "Transitions and reduced motion",
      signature: "transition · @media (prefers-reduced-motion)",
      summary:
        "A transition animates a property between two states; name only the properties that change, because `transition: all` repaints far more than intended. Honour `prefers-reduced-motion` for anything that moves.",
      example:
        ".button {\n  transition: background-color 150ms ease, transform 150ms ease;\n}\n\n@media (prefers-reduced-motion: reduce) {\n  *,\n  *::before,\n  *::after {\n    transition-duration: 0.01ms !important;\n    animation-duration: 0.01ms !important;\n  }\n}",
      notes: [
        "Only some properties animate cheaply: `transform` and `opacity` avoid layout work.",
        "Animating `height: auto` needs `grid-template-rows` or a measured value.",
        "`will-change` is a hint, not a fix; leaving it on many elements costs memory.",
        "`prefers-reduced-motion` is a media feature, not a setting JavaScript must read.",
        "`@starting-style` (newer browsers) animates an element's first appearance.",
      ],
    },
  ],
  lua: [
    {
      category: "Strings",
      name: "Patterns beyond the basics and LPeg",
      signature: "string.match · %b() · LPeg lpeg.P",
      summary:
        "Lua patterns handle balanced constructs with %b() and captures with (), but they are not a full regex engine. LPeg builds composable parsing expression grammars for real grammars. Use patterns for small jobs and LPeg for structure.",
      example:
        "local s = \"f(a(b)c) tail\"\nprint(s:match(\"%b()\"))          -- (a(b)c)\nprint((\"key=value\"):match(\"(%w+)=(%w+)\"))\n\nlocal lpeg = require(\"lpeg\")\nlocal word = lpeg.R(\"az\", \"AZ\")^1\nlocal pair = lpeg.C(word) * \"=\" * lpeg.C(word)\nprint(pair:match(\"a=b\"))",
      notes: [
        "`%bxy` matches balanced x…y, which regex engines often cannot do.",
        "`-` is non-greedy repetition; `*` is greedy.",
        "LPeg alternatives are ordered and do not backtrack like regex.",
        "luarocks install lpeg installs LPeg.",
        "For file paths and protocol parsing, patterns are usually enough.",
      ],
    },
    {
      category: "I/O",
      name: "Directories and files with LuaFileSystem",
      signature: "lfs.currentdir · lfs.dir · lfs.attributes",
      summary:
        "LuaFileSystem adds directory listing, attributes and current-directory control to the io library. Install it with luarocks install lfs. Directory iteration is stateful: call the iterator until it returns nil.",
      example:
        "local lfs = require(\"lfs\")\n\nprint(lfs.currentdir())\nfor name in lfs.dir(\".\") do\n    if name ~= \".\" and name ~= \"..\" then\n        local attr = lfs.attributes(name)\n        print(name, attr.mode, attr.size)\n    end\nend\n\nlfs.mkdir(\"data\")\nlfs.chdir(\"data\")",
      notes: [
        "`lfs.dir` returns an iterator plus a directory handle; the handle is closed by the generic for loop.",
        "`lfs.attributes` returns nil plus an error when the path does not exist.",
        "Use io.open with explicit modes for content; lfs is about metadata and directories.",
        "Paths are platform strings; join them with package.config's separator or a helper.",
        "LÖVE has its own virtual filesystem and does not use lfs for game assets.",
      ],
    },
    {
      category: "Tooling",
      name: "Command-line arguments",
      signature: "arg[0] · arg[1] · argparse",
      summary:
        "The interpreter fills the global arg table: arg[0] is the script name and arg[1..] are arguments. Parse them manually for tiny scripts, or use the argparse rock for typed flags and help.",
      example:
        "local path = arg[1]\nif not path then\n    io.stderr:write(\"usage: lua main.lua <path>\\n\")\n    os.exit(2)\nend\n\nlocal limit = tonumber(arg[2]) or 10\nprint(path, limit)\n\n-- With argparse:\n-- local parser = require(\"argparse\")(\"notes\")\n-- parser:argument(\"path\")\n-- parser:option(\"--limit\"):convert(tonumber)",
      notes: [
        "Arguments are strings; convert numbers with tonumber and check for nil.",
        "`arg[-1]` is the interpreter path in standalone Lua.",
        "Keep stdout for data and stderr for usage.",
        "luarocks install argparse provides a full parser.",
        "Games and embedded Lua often receive no argv; use a config table instead.",
      ],
    },
    {
      category: "Security",
      name: "Hashing with luaossl or LuaCrypto",
      signature: "openssl.digest · hmac · random",
      summary:
        "Lua has no built-in crypto. luaossl exposes OpenSSL digests, HMAC and random bytes; alternatives include luacrypto. Install with luarocks and keep secret handling in native code where possible.",
      example:
        "local openssl = require(\"openssl\")\n\nlocal digest = openssl.digest.new(\"sha256\")\ndigest:update(\"payload\")\nlocal bytes = digest:final()\nprint((bytes:gsub(\".\", function(c)\n    return string.format(\"%02x\", string.byte(c))\nend)))\n\nlocal rand = require(\"openssl.rand\")\nlocal token = rand.bytes(32)",
      notes: [
        "Standard Lua cannot generate secure random numbers; math.random is predictable.",
        "luaossl requires OpenSSL on the machine; luarocks install luaossl.",
        "Use HMAC for authentication and constant-time comparison.",
        "Passwords need a KDF, not a raw digest.",
        "Never ship secrets inside a .lua file; treat scripts as readable text.",
      ],
    },
    {
      category: "Tooling",
      name: "Logging",
      signature: "io.stderr:write · custom logger table",
      summary:
        "Lua has no standard logging library. Small programs write leveled lines to stderr; larger ones use a small logger table or a rock such as Penlight's logging module. Keep a single configuration point.",
      example:
        "local function log(level, fmt, ...)\n    io.stderr:write(string.format(\"[%s] \" .. fmt .. \"\\n\", level, ...))\nend\n\nlog(\"INFO\", \"loaded %d rows\", 42)\nlog(\"WARN\", \"retrying %s\", url)\n\n-- log to a file instead:\nlocal out = assert(io.open(\"app.log\", \"a\"))\nout:write(\"[INFO] started\\n\")\nout:close()",
      notes: [
        "Write diagnostics to stderr so stdout can carry data.",
        "Include a timestamp with os.date(\"%Y-%m-%dT%H:%M:%S\") when logs are aggregated.",
        "Penlight's logging module adds levels, sinks and formatting.",
        "In LÖVE, use love.log or print to the console; there is no filesystem log by default.",
        "Never log secrets; Lua strings are immutable so redaction creates copies.",
      ],
    },
  ],
  perl: [
    {
      category: "Strings",
      name: "Advanced regex: /x, \\G and named captures",
      signature: "m//x · \\G · %+ · qr//",
      summary:
        "Perl's regex engine is the reference implementation for PCRE. Use /x for readable multi-line patterns, \\G to continue where the last match ended, and named captures for clarity. Compile reusable patterns with qr//.",
      example:
        "my $re = qr{\n    (?<key>   \\w+ )\n    =\n    (?<value> \\w+ )\n}x;\n\nwhile ($text =~ m/\\G$re/gc) {\n    print \"$+{key} -> $+{value}\\n\";\n}\n\nmy @all = ($text =~ m/(\\w+)/g);\n$text =~ s/\\s+/ /g;",
      notes: [
        "`/x` ignores whitespace and allows comments, so patterns can be laid out readably.",
        "`%+` holds named captures; `%-` holds all captures per name.",
        "`\\G` anchors at pos() and works with /gc for incremental parsing.",
        "Use `qr//` to precompile a pattern used many times.",
        "The regex engine can backtrack heavily; bound input or use a timeout library.",
      ],
    },
    {
      category: "I/O",
      name: "Paths, slurp and Path::Tiny",
      signature: "File::Spec · Path::Tiny · local $/",
      summary:
        "File::Spec joins paths portably. Path::Tiny wraps common file operations in one object with slurp/spew and iteration. For a quick whole-file read, localise $/ and read the handle.",
      example:
        "use Path::Tiny;\n\nmy $file = path(\"data\", \"notes.txt\");\n$file->parent->mkpath;\n$file->spew_utf8(\"hello\\n\");\nmy $text = $file->slurp_utf8;\n\n$file->visit(sub {\n    my ($path, $state) = @_;\n    print $path->basename, \"\\n\" if $state->{type} eq \"file\";\n}, { recurse => 1 });",
      notes: [
        "Path::Tiny is a CPAN module: cpanm Path::Tiny.",
        "`spew` writes atomically through a temp file, unlike a plain open/print.",
        "`slurp` loads the whole file; stream with a while-read loop for large files.",
        "Use `use autodie` with raw open/close to turn failures into exceptions.",
        "Always specify an encoding layer or use the _utf8 helpers.",
      ],
    },
    {
      category: "Tooling",
      name: "Command-line options with Getopt::Long",
      signature: "GetOptions · --flag · =s =i",
      summary:
        "Getopt::Long parses GNU-style options, supports short and long names, types, defaults and help. Call GetOptions with a hash of option specs, then check the remaining @ARGV.",
      example:
        "use Getopt::Long;\n\nmy ($limit, $verbose, $path) = (10, 0, undef);\nGetOptions(\n    \"limit=i\" => \\$limit,\n    \"verbose|v\" => \\$verbose,\n    \"path=s\" => \\$path,\n    \"help|h\" => sub { print \"usage: app --path FILE\\n\"; exit 0 },\n) or die \"bad options\\n\";\n\nmy $arg = shift @ARGV;",
      notes: [
        "`=s` string, `=i` integer, `=f` float; `!` is a negatable boolean.",
        "Bundling short flags and abbreviations are configurable.",
        "Getopt::Long is in core Perl.",
        "Validate ranges and required combinations after parsing.",
        "Return a non-zero exit code on bad options.",
      ],
    },
    {
      category: "Security",
      name: "Digests and secure random",
      signature: "Digest::SHA · Crypt::URandom · hmac_sha256",
      summary:
        "Digest::SHA computes SHA digests and HMACs, and is in core Perl. Crypt::URandom provides OS randomness. Passwords need a dedicated KDF such as Argon2, bcrypt or PBKDF2, not a plain digest.",
      example:
        "use Digest::SHA qw(sha256_hex hmac_sha256_hex);\n\nmy $digest = sha256_hex(\"payload\");\nmy $mac = hmac_sha256_hex(\"message\", \"key\");\n\nuse Crypt::URandom qw(urandom);\nmy $token = urandom(32);\n\n# Constant-time comparison:\nuse Digest::SHA qw(hmac_sha256);\nmy $ok = hmac_sha256($msg, $key) eq hmac_sha256($msg, $key);",
      notes: [
        "`rand` is not cryptographically secure; use Crypt::URandom or /dev/urandom.",
        "Compare MACs with a constant-time routine to avoid timing leaks.",
        "A digest verifies integrity; it does not hide the content.",
        "Use Crypt::Argon2 or Authen::Passphrase for password storage.",
        "Never log secrets; Perl strings are mutable, so redact carefully.",
      ],
    },
    {
      category: "Tooling",
      name: "Logging with Log::Log4perl",
      signature: "get_logger · $logger->info · appender",
      summary:
        "Log::Log4perl is the full logging framework: levels, categories, appenders and configuration files. For small scripts, warn and a timestamped helper are enough. Configure once at startup.",
      example:
        "use Log::Log4perl qw(get_logger :levels);\n\nLog::Log4perl->easy_init($INFO);\nmy $log = get_logger(\"app\");\n\n$log->info(\"loaded rows\", 42);\n$log->warn(\"retrying $url\");\n$log->error(\"failed: $err\");\n\n# Or use warn for a tiny script:\nwarn scalar(localtime), \" retrying\\n\";",
      notes: [
        "Categories let you enable debug for one module and keep the rest at info.",
        "Appenders write to files, syslog, screens or sockets.",
        "A configuration file (log4perl.conf) separates logging policy from code.",
        "Never log secrets or full personal data.",
        "Keep stdout for data and stderr for diagnostics.",
      ],
    },
  ],
  sql: [
    {
      category: "Strings",
      name: "POSIX regular expressions in PostgreSQL",
      signature: "~ · ~* · !~ · regexp_replace · regexp_match",
      summary:
        "PostgreSQL supports POSIX regular expressions with the ~ operator. `~*` is case-insensitive, `!~` negates, and regexp_replace/regexp_matches expose captures. They are convenient but cannot use a normal B-tree index.",
      example:
        "SELECT email FROM customers WHERE email ~ '^[a-z0-9._%+-]+@[a-z0-9.-]+\\.[a-z]{2,}$';\n\nSELECT regexp_replace(phone, '\\D', '', 'g') AS digits FROM contacts;\n\nSELECT regexp_matches('a=1 b=2', '(\\w+)=(\\w+)', 'g') FROM t;\n\nSELECT * FROM notes WHERE body ~* 'postgres';",
      notes: [
        "`~` is case-sensitive; `~*` is case-insensitive; both are POSIX, not PCRE.",
        "A regex condition cannot use a plain index; pg_trgm or a generated column can help.",
        "`regexp_replace(..., 'g')` replaces every match; without g only the first.",
        "Backslashes in SQL strings need doubling unless you use dollar quoting.",
        "For token search, full-text search is faster and more linguistically aware.",
      ],
    },
    {
      category: "I/O",
      name: "Bulk data: COPY and file functions",
      signature: "COPY … FROM STDIN · \\copy · pg_read_file",
      summary:
        "COPY is the fast path for bulk import and export. Server-side COPY reads files accessible to the server; psql's \\copy streams through the client. For ad-hoc inspection, pg_read_file reads a server file with superuser rights.",
      example:
        "COPY notes (id, body) FROM '/var/data/notes.csv' WITH (FORMAT csv, HEADER true);\nCOPY (SELECT * FROM notes) TO STDOUT WITH (FORMAT csv);\n\n-- client-side, no server file access:\n-- \\copy notes FROM 'notes.csv' WITH (FORMAT csv, HEADER true)\n\nSELECT pg_read_file('postgresql.conf');",
      notes: [
        "COPY is transactional and much faster than many INSERTs.",
        "Server-side COPY requires the file to be readable by the postgres user.",
        "`\\copy` is a psql meta-command, not SQL; it works with a client-side path.",
        "Use `WITH (FORMAT csv, HEADER true, NULL '')` to control parsing.",
        "For huge loads, drop indexes, load, then recreate indexes and run ANALYZE.",
      ],
    },
    {
      category: "Tooling",
      name: "psql scripting and variables",
      signature: "\\set · :'var' · \\if · \\gset",
      summary:
        "psql scripts can define variables, branch, and capture query results. `:'var'` quotes a value safely; `\\gset` stores a result row in variables. These make repeatable operational scripts without a client language.",
      example:
        "\\set ON_ERROR_STOP on\n\\set table notes\n\nSELECT count(*) AS total FROM :table \\gset\n\\echo Total rows: :total\n\n\\if :total\n    SELECT 'non-empty';\n\\else\n    SELECT 'empty';\n\\endif\n\n-- Safe literal:\n\\set id 42\nSELECT * FROM notes WHERE id = :'id';",
      notes: [
        "`:var` substitutes raw text; `:'var'` quotes as a literal; `:\"var\"` quotes as an identifier.",
        "`\\gset` requires the query to return exactly one row.",
        "`\\if`, `\\elif`, `\\else`, `\\endif` control script flow.",
        "`\\set ON_ERROR_STOP on` is the difference between a safe script and a partial one.",
        "Use `\\timing` and `\\x` while exploring interactively.",
      ],
    },
    {
      category: "Security",
      name: "pgcrypto hashing and encryption",
      signature: "digest · hmac · crypt · gen_random_bytes",
      summary:
        "pgcrypto adds digest, HMAC, password hashing and encryption inside PostgreSQL. Use gen_random_bytes for salts and crypt for password verification. Prefer application-side key management; database dumps can expose database-side secrets.",
      example:
        "CREATE EXTENSION IF NOT EXISTS pgcrypto;\n\nSELECT encode(digest('payload', 'sha256'), 'hex');\nSELECT encode(hmac('message', 'key', 'sha256'), 'hex');\n\nSELECT crypt('password', gen_salt('bf', 12)) AS stored;\nSELECT crypt('password', stored) = stored AS ok FROM users;\n\nSELECT gen_random_bytes(32);",
      notes: [
        "`digest` is a hash, not a password hash; `crypt` with a bf/argon2 salt is the password API.",
        "Use `gen_salt('bf', cost)` and store the returned string; verification re-runs crypt.",
        "Database-side encryption keys appear in queries and backups; use a KMS where possible.",
        "`gen_random_uuid()` is built in on modern PostgreSQL; no extension needed.",
        "Compare MACs in constant time in the application, not with `=` in SQL where possible.",
      ],
    },
    {
      category: "Tooling",
      name: "Server logging and diagnostics",
      signature: "RAISE NOTICE · log_min_duration_statement · pg_stat_activity",
      summary:
        "RAISE NOTICE prints from PL/pgSQL. Server settings such as log_min_duration_statement record slow queries, and pg_stat_activity shows what is running now. These are the database's own observability tools.",
      example:
        "DO $$\nBEGIN\n    RAISE NOTICE 'starting import';\n    RAISE WARNING 'row % has no owner', 42;\n    RAISE EXCEPTION 'abort: %', 'bad input';\nEND\n$$;\n\nSELECT pid, state, wait_event_type, left(query, 80)\nFROM pg_stat_activity\nWHERE state <> 'idle';",
      notes: [
        "`RAISE NOTICE` goes to the client and server log; EXCEPTION aborts the block.",
        "`log_min_duration_statement = 500ms` logs slow statements without sampling.",
        "`auto_explain` can log plans of slow queries automatically.",
        "`pg_stat_statements` aggregates cost by normalised query.",
        "Never log full statements containing secrets; redact parameters.",
      ],
    },
  ],
  swift: [],
  pascal: [],
  c: [],
  cilk: [],
  zig: [],
  lisp: [],
  ruby: [],
  dart: [],
  powershell: [],
  bash: [],
  asm: [
    {
      category: "Concepts",
      name: "What this target does not have",
      signature: "no strings · lists · objects · exceptions · regex",
      summary:
        "The assembly backend is deliberately integer-only: no allocator, libc, floating point, strings, lists, objects or exceptions. These nodes are hidden from the palette and reported if present. This is a design decision, not a missing feature.",
      example:
        "# Available: 64-bit integer variables, arithmetic, branches,\n# loops, function calls and raw Linux syscalls.\n# Not available: text, lists, records, division by a variable zero\n# without a guard, or anything that needs malloc or printf.",
      notes: [
        "String, list and object nodes are unavailable for this target.",
        "Integer division by zero raises SIGFPE; guard the divisor.",
        "There is no runtime to catch exceptions, so a Try node is reported.",
        "Use the higher-level targets when a program needs data structures or text.",
      ],
    },
    {
      category: "I/O",
      name: "Reading and writing files with syscalls",
      signature: "open (2) · read (0) · write (1) · close (3)",
      summary:
        "With no libc, files are opened with syscall 2 (open), read with 0, written with 1 and closed with 3. Flags are numeric constants; the kernel returns a file descriptor or a negative error. All buffers are fixed .bss/.data blocks.",
      example:
        "# open(\"data.txt\", O_RDONLY)\nmovq $2, %rax\nleaq path(%rip), %rdi\nxorl %esi, %esi          # O_RDONLY = 0\nxorl %edx, %edx\nsyscall                  # fd in rax\n\n# read(fd, buffer, 4096)\nmovq %rax, %rdi\nmovq $0, %rax\nleaq buffer(%rip), %rsi\nmovq $4096, %rdx\nsyscall\n\n# close(fd)\nmovq %rdi, %rdi\nmovq $3, %rax\nsyscall\n\n.section .rodata\npath: .asciz \"data.txt\"\n.section .bss\nbuffer: .skip 4096",
      notes: [
        "File descriptors are small integers; 0/1/2 are stdin/stdout/stderr.",
        "Open flags are not portable text names; look up the numeric constants for x86-64 Linux.",
        "read returns 0 at end of file and a negative value on error.",
        "A negative return from a syscall is -errno; do not treat it as a descriptor.",
        "Buffers must have room; the assembler does not bounds-check anything.",
      ],
    },
    {
      category: "Tooling",
      name: "argv and environment on the stack",
      signature: "_start · (%rsp) · argv · envp",
      summary:
        "At _start the kernel leaves argc at (%rsp), argv pointers after it, then a NULL, then envp pointers. A program can read its arguments without libc by walking these pointers, but it must do all parsing in assembly.",
      example:
        "_start:\n    movq (%rsp), %rcx        # argc\n    leaq 8(%rsp), %rdx       # argv[0]\n    # argv[i] is at 8(%rsp,%rsi,8)\n    # after argv[argc] comes a NULL, then envp\n\n    # exit(0)\n    movq $60, %rax\n    xorl %edi, %edi\n    syscall",
      notes: [
        "The layout is set by the kernel's execve, not by any C convention.",
        "Arguments are NUL-terminated byte strings; parsing numbers and flags is your job.",
        "The sixth argument register rules do not apply to the initial stack.",
        "There is no usage message helper; write one with the write syscall.",
        "The studio's generated programs use no arguments at all.",
      ],
    },
    {
      category: "Security",
      name: "Randomness without a library",
      signature: "getrandom (318) · /dev/urandom · rdrand",
      summary:
        "Use the getrandom syscall (318 on x86-64 Linux) to fill a buffer with cryptographic random bytes. Opening /dev/urandom and reading is an older alternative. rdrand is a CPU instruction but needs careful feature detection.",
      example:
        "# getrandom(buffer, 32, 0)\nmovq $318, %rax\nleaq token(%rip), %rdi\nmovq $32, %rsi\nxorl %edx, %edx\nsyscall\n\n.section .bss\ntoken: .skip 32",
      notes: [
        "getrandom returns the number of bytes written or a negative error.",
        "Fall back to /dev/urandom only when getrandom is unavailable.",
        "rdrand requires checking CPUID and can fail; it is not a portable default.",
        "There is no hashing library here; implementing SHA-256 by hand is possible but error-prone.",
        "Never invent cryptography for production; use a higher-level target or a vetted library.",
      ],
    },
    {
      category: "Tooling",
      name: "Profiling and inspecting machine code",
      signature: "perf · objdump · readelf · strace",
      summary:
        "perf samples CPU activity, objdump disassembles, readelf inspects the ELF format and strace traces syscalls. Together they answer what the program executes and where time goes.",
      example:
        "objdump -d -M intel main | less\nreadelf -S main\nstrace -f ./main\n\nperf stat ./main\nperf record ./main\nperf report",
      notes: [
        "`objdump -M intel` switches to Intel operand order if AT&T confuses you.",
        "strace shows each syscall and its return value, which is ideal for I/O bugs.",
        "perf needs permission to access hardware counters on some systems.",
        "Compile with `-g` if you want symbol names in profiles.",
        "Measure before optimizing; instruction count alone does not predict time.",
      ],
    },
  ],
};
