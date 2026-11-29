const { app, BrowserWindow, dialog, ipcMain, Menu } = require("electron");
const { spawn } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { fxcArgs, fxcFromSdk } = require("./hlsl.cjs");
const { review: reviewRpg, formatIssues: formatRpgIssues } = require("./rpg-rules.cjs");

// The binary is named DimensionalCoder; keep the app (and its userData folder)
// under the same name when running from source too.
app.setName("DimensionalCoder");

let mainWindow = null;

// Once the user clears the run-confirmation dialog (optionally for the whole
// session), generated programs run without prompting again until the app exits.
// Automated checks cannot dismiss the Run confirmation dialog, so a launch with
// this variable set starts already trusted — exactly what the dialog's checkbox
// does. Never set it for a normal launch.
let runTrustedThisSession = process.env.DIMENSIONAL_CODER_TRUST_RUN === "1";

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 980,
    minHeight: 640,
    backgroundColor: "#0b1020",
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.once("ready-to-show", () => mainWindow.show());
  mainWindow.loadFile(path.join(__dirname, "..", "dist", "index.html"));
  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

/* ------------------------------------------------------------------ */
/* Process helpers                                                     */
/* ------------------------------------------------------------------ */

const MAX_OUTPUT = 200_000;

function clip(text) {
  if (text.length <= MAX_OUTPUT) return text;
  return `${text.slice(0, MAX_OUTPUT)}\n… output truncated …`;
}

/**
 * Environment variables a child toolchain legitimately needs. Everything else
 * in the parent environment (API keys, DATABASE_URL, cloud tokens, …) is kept
 * out of spawned programs so generated code cannot read it.
 */
const SAFE_ENV_KEYS = [
  "PATH", "Path", "PATHEXT",
  "HOME", "USERPROFILE", "HOMEDRIVE", "HOMEPATH", "USERNAME", "USER", "LOGNAME",
  "SYSTEMROOT", "SYSTEMDRIVE", "WINDIR", "ALLUSERSPROFILE",
  "TEMP", "TMP", "TMPDIR", "LANG", "LC_ALL", "LC_CTYPE", "TZ",
  "COMSPEC", "ComSpec", "SHELL",
  "LOCALAPPDATA", "APPDATA", "PROGRAMDATA",
  "PROGRAMFILES", "PROGRAMFILES(X86)", "PROGRAMW6432",
  "NUMBER_OF_PROCESSORS", "PROCESSOR_ARCHITECTURE",
  "GOPATH", "GOCACHE", "GOMODCACHE", "GOBIN",
  "CARGO_HOME", "RUSTUP_HOME",
  "JAVA_HOME", "JDK_HOME", "CLASSPATH",
  "DOTNET_ROOT", "DOTNET_CLI_HOME", "DOTNET_CLI_TELEMETRY_OPTOUT", "DOTNET_NOLOGO",
  "SDKROOT", "CC", "CXX", "CFLAGS", "CXXFLAGS", "LDFLAGS",
  "LUA_PATH", "LUA_CPATH", "PERL5LIB", "PYTHONPATH", "PYTHONHOME",
  "NODE_PATH",
];

/** Keys whose names look secret-bearing; never forwarded through overrides. */
const SECRET_KEY = /(URL|TOKEN|KEY|SECRET|PASSWORD|PASSWD|CREDENTIAL|AUTH|COOKIE|API)/i;

/**
 * Build a minimal child environment from an allowlist, then apply explicit
 * overrides (minus anything that looks like a secret). This replaces the old
 * `{ ...process.env }` spread that leaked every credential to spawned programs.
 */
function safeEnv(overrides) {
  const env = {};
  for (const key of SAFE_ENV_KEYS) {
    if (process.env[key] !== undefined) env[key] = process.env[key];
  }
  if (overrides) {
    for (const [key, value] of Object.entries(overrides)) {
      if (value === undefined) continue;
      if (SECRET_KEY.test(key)) continue;
      env[key] = value;
    }
  }
  return env;
}

function runProcess(command, args, options = {}) {
  return new Promise((resolve) => {
    const started = Date.now();
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    let settled = false;
    let child;

    const finish = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({
        ...result,
        stdout: clip(stdout),
        stderr: clip(stderr),
        durationMs: Date.now() - started,
      });
    };

    try {
      child = spawn(command, args, {
        cwd: options.cwd,
        env: safeEnv(options.env),
        windowsHide: true,
        shell: false,
      });
    } catch (error) {
      resolve({
        code: -1,
        stdout: "",
        stderr: error instanceof Error ? error.message : String(error),
        durationMs: Date.now() - started,
        notFound: true,
        timedOut: false,
      });
      return;
    }

    const timer = setTimeout(() => {
      timedOut = true;
      child.kill();
    }, options.timeout ?? 20_000);

    child.stdout?.on("data", (chunk) => {
      stdout += chunk.toString();
    });
    child.stderr?.on("data", (chunk) => {
      stderr += chunk.toString();
    });
    child.on("error", (error) => {
      finish({
        code: -1,
        notFound: error?.code === "ENOENT",
        timedOut,
        stderr: `${stderr}${error.message}`,
      });
    });
    child.on("close", (code, signal) => {
      if (timedOut) stderr += `\nProcess stopped after the time limit.`;
      finish({ code: code ?? (signal ? -1 : 0), timedOut });
    });
  });
}

const finder = process.platform === "win32" ? "where.exe" : "which";

async function commandExists(command) {
  if (!command) return false;
  const result = await runProcess(finder, [command], { timeout: 4000 });
  return result.code === 0 && `${result.stdout}`.trim().length > 0;
}

async function firstAvailable(commands) {
  for (const command of commands) {
    if (await commandExists(command)) return command;
  }
  return null;
}

async function detectToolchains() {
  // `resolvePython` already knows about a per-user install under
  // %LOCALAPPDATA%\Programs\Python, which a GUI process does not see on PATH.
  // Order must match the Promise.all below: lean sits between lua and perl.
  const [python, cpp, dotnet, go, rustc, javac, java, lua, lean, perl, psql, gcc] =
    await Promise.all([
      resolvePython(),
      firstAvailable(["g++", "clang++"]),
      commandExists("dotnet"),
      commandExists("go"),
      commandExists("rustc"),
      commandExists("javac"),
      commandExists("java"),
      resolveLua(),
      resolveLean(),
      commandExists("perl"),
      commandExists("psql"),
      commandExists("gcc"),
    ]);

  return {
    python: python ? python.command : null,
    cpp: cpp,
    csharp: dotnet ? "dotnet" : null,
    go: go ? "go" : null,
    rust: rustc ? "rustc" : null,
    java: javac && java ? "java" : null,
    lua: lua,
    lean: lean,
    perl: perl ? "perl" : null,
    sql: psql ? "psql" : null,
    asm: process.platform === "linux" && gcc ? "gcc" : null,
    platform: process.platform,
  };
}

/**
 * Find a Lua interpreter. `winget install DEVCOM.Lua` puts it under the user's
 * Programs folder, which is not always on PATH for a GUI process.
 */
async function resolveLua() {
  if (await commandExists("lua")) return "lua";
  const root = process.env.LOCALAPPDATA
    ? path.join(process.env.LOCALAPPDATA, "Programs", "Lua", "bin")
    : "";
  if (!root) return null;
  for (const name of ["lua54.exe", "lua.exe"]) {
    const candidate = path.join(root, name);
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

/**
 * Find Lean 4. elan keeps the toolchain in %USERPROFILE%\.elan\bin and never
 * touches PATH, so a GUI process cannot see `lean` even when `lean --version`
 * works in a terminal.
 */
async function resolveLean() {
  if (await commandExists("lean")) return "lean";
  const home = process.env.USERPROFILE || process.env.HOME;
  if (!home) return null;
  const root = path.join(home, ".elan", "bin");
  for (const name of process.platform === "win32" ? ["lean.exe", "lean"] : ["lean"]) {
    const candidate = path.join(root, name);
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

/**
 * Find a Julia interpreter. The Windows installer unpacks into
 * %LOCALAPPDATA%\Programs\Julia-<version>\bin, which a GUI process started from
 * Explorer does not see on PATH, and juliaup keeps a launcher in
 * %USERPROFILE%\.juliaup\bin. Newest install first, like the Python resolver.
 */
async function resolveJulia() {
  if (await commandExists("julia")) return "julia";
  const programs = process.env.LOCALAPPDATA
    ? path.join(process.env.LOCALAPPDATA, "Programs")
    : "";
  const candidates = [];
  if (programs) {
    try {
      const installs = fs
        .readdirSync(programs, { withFileTypes: true })
        // A junction is not an `isDirectory` entry, and some installers link
        // one; the bin check below is what decides.
        .filter((entry) => /^julia[-_ ]?\d/i.test(entry.name))
        .map((entry) => entry.name)
        .sort(compareJuliaVersions)
        .reverse();
      for (const install of installs) {
        candidates.push(path.join(programs, install, "bin", "julia.exe"));
      }
    } catch {
      /* no per-user Julia install */
    }
    candidates.push(path.join(programs, "Julia", "bin", "julia.exe"));
  }
  if (process.env.USERPROFILE) {
    candidates.push(path.join(process.env.USERPROFILE, ".juliaup", "bin", "julia.exe"));
  }
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

/** Ascending numeric order, so `Julia-1.10.2` sorts below `Julia-1.9.4` reversed. */
function compareJuliaVersions(left, right) {
  const parts = (name) => (name.match(/\d+/g) ?? []).map(Number);
  const a = parts(left);
  const b = parts(right);
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
    const diff = (a[i] ?? 0) - (b[i] ?? 0);
    if (diff) return diff;
  }
  return 0;
}

/** Find the Lua compiler alongside the interpreter; `luac -p` never runs code. */
async function resolveLuac(lua) {
  if (lua && lua !== "lua") {
    const candidate = path.join(
      path.dirname(lua),
      process.platform === "win32" ? "luac.exe" : "luac",
    );
    if (fs.existsSync(candidate)) return candidate;
  }
  if (await commandExists("luac")) return "luac";
  return null;
}

/* ------------------------------------------------------------------ */
/* Python AST importer                                                 */
/* ------------------------------------------------------------------ */

/**
 * Find a real CPython 3 for the AST importer.
 *
 * A bare `python` on Windows is often the Microsoft Store alias, which opens the
 * Store instead of running anything, so installed interpreters are probed first
 * and the `py` launcher is the fallback.
 */
async function resolvePython() {
  const candidates = [];
  const root = process.env.LOCALAPPDATA
    ? path.join(process.env.LOCALAPPDATA, "Programs", "Python")
    : "";
  if (root) {
    try {
      const installs = fs
        .readdirSync(root)
        .filter((name) => /^Python3\d+$/.test(name))
        .sort()
        .reverse();
      for (const install of installs) candidates.push(path.join(root, install, "python.exe"));
    } catch {
      /* no per-user Python install */
    }
  }
  if (await commandExists("py")) candidates.push("py");

  for (const candidate of candidates) {
    const prefix = candidate === "py" ? ["-3"] : [];
    const probe = await runProcess(candidate, [...prefix, "--version"], { timeout: 8000 });
    if (probe.code === 0) return { command: candidate, prefix };
  }
  return null;
}

function astScriptPath() {
  return app.isPackaged
    ? path.join(process.resourcesPath, "ast_parser.py")
    : path.join(__dirname, "..", "scripts", "ast_parser.py");
}

function runProcessWithInput(command, args, input, options = {}) {
  return new Promise((resolve) => {
    const started = Date.now();
    let stdout = "";
    let stderr = "";
    let child;

    try {
      child = spawn(command, args, { windowsHide: true, shell: false, env: safeEnv() });
    } catch (error) {
      resolve({ code: -1, stdout: "", stderr: String(error), durationMs: 0 });
      return;
    }

    const timer = setTimeout(() => child.kill(), options.timeout ?? 20_000);
    child.stdout.on("data", (chunk) => {
      stdout += chunk.toString();
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
    });
    child.on("error", (error) => {
      clearTimeout(timer);
      resolve({ code: -1, stdout, stderr: `${stderr}${error.message}`, durationMs: Date.now() - started });
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code: code ?? -1, stdout: clip(stdout), stderr: clip(stderr), durationMs: Date.now() - started });
    });

    child.stdin.on("error", () => {});
    child.stdin.end(input);
  });
}

ipcMain.handle("studio:parse-python", async (_event, request = {}) => {
  const source = String(request.source ?? "");
  const python = await resolvePython();
  if (!python) {
    return { ok: false, error: "Python 3 was not found on this computer." };
  }
  const script = astScriptPath();
  if (!fs.existsSync(script)) {
    return { ok: false, error: `The AST helper is missing: ${script}` };
  }

  const args = [...python.prefix, script, "-"];
  const result = await runProcessWithInput(python.command, args, source, { timeout: 30_000 });
  if (!result.stdout.trim()) {
    return {
      ok: false,
      error: (result.stderr || "the Python AST parser produced no output").trim().slice(0, 500),
    };
  }
  try {
    return JSON.parse(result.stdout.trim());
  } catch (error) {
    return { ok: false, error: `The Python AST parser returned unreadable output: ${String(error)}` };
  }
});

/* ------------------------------------------------------------------ */
/* File dialogs                                                         */
/* ------------------------------------------------------------------ */

ipcMain.handle("studio:save-file", async (_event, options = {}) => {
  const result = await dialog.showSaveDialog(mainWindow, {
    title: options.title ?? "Save",
    defaultPath: options.filename ?? "untitled.txt",
    filters: options.filters ?? [
      { name: "Text", extensions: ["txt"] },
      { name: "All files", extensions: ["*"] },
    ],
  });
  if (result.canceled || !result.filePath) return { canceled: true };
  await fs.promises.writeFile(result.filePath, String(options.content ?? ""), "utf8");
  return { canceled: false, path: result.filePath, name: path.basename(result.filePath) };
});

ipcMain.handle("studio:open-file", async (_event, options = {}) => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: options.title ?? "Open",
    properties: ["openFile"],
    filters: options.filters ?? [{ name: "All files", extensions: ["*"] }],
  });
  if (result.canceled || !result.filePaths.length) return { canceled: true };
  const filePath = result.filePaths[0];
  const content = await fs.promises.readFile(filePath, "utf8");
  return {
    canceled: false,
    path: filePath,
    name: path.basename(filePath),
    content,
  };
});

/* ------------------------------------------------------------------ */
/* Run generated programs                                               */
/* ------------------------------------------------------------------ */

const COMPILE_TIMEOUT = 120_000;
const RUN_TIMEOUT = 20_000;

function projectFile(language, filename) {
  if (language === "java") return "Main.java";
  if (language === "csharp") return "Program.cs";
  if (language === "python") return "main.py";
  if (language === "cpp") return "main.cpp";
  if (language === "c") return "main.c";
  if (language === "cilk") return "main.cilk.c";
  if (language === "zig") return "main.zig";
  if (language === "lisp") return "main.lisp";
  if (language === "go") return "main.go";
  if (language === "rust") return "main.rs";
  if (language === "lua") return "main.lua";
  if (language === "perl") return "main.pl";
  if (language === "sql") return "main.sql";
  if (language === "hlsl") return "main.hlsl";
  if (language === "rpg") return "main.rpgle";
  if (language === "lean") return "main.lean";
  if (language === "julia") return "main.jl";
  if (language === "javascript") return "main.mjs";
  if (language === "typescript") return "main.ts";
  if (language === "php") return "index.php";
  if (language === "ruby") return "main.rb";
  if (language === "swift") return "main.swift";
  if (language === "pascal") return "main.pas";
  if (language === "dart") return "main.dart";
  if (language === "powershell") return "main.ps1";
  if (language === "bash") return "main.sh";
  if (language === "css") return "styles.css";
  if (language === "asm") return "main.s";
  return path.basename(filename || "main.txt");
}

function quoteCommand(command, args) {
  return [command, ...args].map((part) => (/\s/.test(part) ? `"${part}"` : part)).join(" ");
}

/**
 * Split a connection URL into a password-less conninfo string and the password,
 * so the secret can travel in the child environment (PGPASSWORD) instead of the
 * process command line, where other local processes could read it.
 */
function splitDatabaseUrl(raw) {
  try {
    const url = new URL(raw);
    const password = url.password || "";
    url.password = "";
    return { conninfo: url.toString(), password };
  } catch {
    return { conninfo: raw, password: "" };
  }
}

async function dotnetTargetFramework() {
  const info = await runProcess("dotnet", ["--list-sdks"], { timeout: 8000 });
  const match = /^(\d+)\./m.exec(info.stdout ?? "");
  return match ? `net${match[1]}.0` : "net8.0";
}

/** Write the small project file a C# build needs; used by Run and syntax checks. */
async function csharpProject(dir) {
  const target = await dotnetTargetFramework();
  const project = path.join(dir, "Dimensional.csproj");
  const csproj = `<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <OutputType>Exe</OutputType>
    <TargetFramework>${target}</TargetFramework>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>disable</Nullable>
    <AssemblyName>DimensionalProgram</AssemblyName>
  </PropertyGroup>
</Project>
`;
  await fs.promises.writeFile(project, csproj, "utf8");
  return project;
}

async function execute(language, dir, filename) {
  const file = projectFile(language, filename);
  const full = path.join(dir, file);
  const env = {};

  if (language === "python") {
    const tool = await detectToolchains();
    if (!tool.python) {
      return {
        ok: false,
        command: "python",
        hint:
          "Install Python 3 from python.org (a per-user install under %LOCALAPPDATA%\\Programs\\Python is found automatically). The Microsoft Store's `python` alias is a launcher, not an interpreter, so it does not count.",
      };
    }
    const args = tool.python === "py" ? ["-3", full] : [full];
    const result = await runProcess(tool.python, args, { cwd: dir, timeout: RUN_TIMEOUT });
    return { ...result, command: quoteCommand(tool.python, args) };
  }

  if (language === "javascript") {
    if (!(await commandExists("node"))) {
      return { ok: false, command: "node", hint: "Install Node.js and make sure `node` is on PATH." };
    }
    const args = [full];
    const result = await runProcess("node", args, { cwd: dir, timeout: RUN_TIMEOUT });
    return { ...result, command: quoteCommand("node", args) };
  }

  if (language === "php") {
    if (!(await commandExists("php"))) {
      return { ok: false, command: "php", hint: "Install PHP 8 and make sure `php` is on PATH." };
    }
    const args = [full];
    const result = await runProcess("php", args, { cwd: dir, timeout: RUN_TIMEOUT });
    return { ...result, command: quoteCommand("php", args) };
  }

  if (language === "ruby") {
    if (!(await commandExists("ruby"))) {
      return { ok: false, command: "ruby", hint: "Install Ruby 3 and make sure `ruby` is on PATH." };
    }
    const args = [full];
    const result = await runProcess("ruby", args, { cwd: dir, timeout: RUN_TIMEOUT });
    return { ...result, command: quoteCommand("ruby", args) };
  }

  if (language === "julia") {
    const julia = await resolveJulia();
    if (!julia) {
      return {
        ok: false,
        command: "julia",
        hint: "Install Julia 1.x from julialang.org (or `winget install Julialang.Julia`); a per-user install under %LOCALAPPDATA%\\Programs is found automatically.",
      };
    }
    const args = ["--startup-file=no", "--color=no", full];
    const result = await runProcess(julia, args, { cwd: dir, timeout: RUN_TIMEOUT });
    return { ...result, ok: result.code === 0, command: quoteCommand(julia, args) };
  }

  if (language === "swift") {
    if (!(await commandExists("swift"))) {
      return { ok: false, command: "swift", hint: "Install the Swift toolchain and make sure `swift` is on PATH." };
    }
    const args = [full];
    const result = await runProcess("swift", args, { cwd: dir, timeout: RUN_TIMEOUT });
    return { ...result, ok: result.code === 0, command: quoteCommand("swift", args) };
  }

  if (language === "pascal") {
    if (!(await commandExists("fpc"))) {
      return { ok: false, command: "fpc", hint: "Install Free Pascal (fpc) and make sure `fpc` is on PATH." };
    }
    const exe = path.join(dir, process.platform === "win32" ? "program.exe" : "program");
    const args = ["-O1", `-o${exe}`, full];
    const compile = await runProcess("fpc", args, { cwd: dir, timeout: COMPILE_TIMEOUT });
    if (compile.code !== 0) {
      return {
        ...compile,
        ok: false,
        command: quoteCommand("fpc", args),
        stderr: compile.stderr || compile.stdout,
      };
    }
    const result = await runProcess(exe, [], { cwd: dir, timeout: RUN_TIMEOUT });
    return { ...result, ok: result.code === 0, command: exe };
  }

  if (language === "dart") {
    if (!(await commandExists("dart"))) {
      return { ok: false, command: "dart", hint: "Install the Dart SDK and make sure `dart` is on PATH." };
    }
    const args = ["run", full];
    const result = await runProcess("dart", args, { cwd: dir, timeout: RUN_TIMEOUT });
    return { ...result, command: quoteCommand("dart", args) };
  }

  if (language === "powershell") {
    const shell = (await commandExists("pwsh")) ? "pwsh" : null;
    if (!shell) {
      return { ok: false, command: "pwsh", hint: "Install PowerShell 7 and make sure `pwsh` is on PATH." };
    }
    const args = ["-NoProfile", "-File", full];
    const result = await runProcess(shell, args, { cwd: dir, timeout: RUN_TIMEOUT });
    return { ...result, command: quoteCommand(shell, args) };
  }

  if (language === "bash") {
    if (!(await commandExists("bash"))) {
      return { ok: false, command: "bash", hint: "Install Bash and make sure `bash` is on PATH." };
    }
    const args = [full];
    const result = await runProcess("bash", args, { cwd: dir, timeout: RUN_TIMEOUT });
    return { ...result, command: quoteCommand("bash", args) };
  }

  if (language === "lisp") {
    if (!(await commandExists("sbcl"))) {
      return { ok: false, command: "sbcl", hint: "Install Steel Bank Common Lisp and make sure `sbcl` is on PATH." };
    }
    const args = ["--script", full];
    const result = await runProcess("sbcl", args, { cwd: dir, timeout: RUN_TIMEOUT });
    return { ...result, ok: result.code === 0, command: quoteCommand("sbcl", args) };
  }

  if (language === "zig") {
    if (!(await commandExists("zig"))) {
      return { ok: false, command: "zig", hint: "Install Zig 0.11+ and make sure `zig` is on PATH." };
    }
    const args = ["run", full];
    const result = await runProcess("zig", args, { cwd: dir, timeout: RUN_TIMEOUT });
    return { ...result, ok: result.code === 0, command: quoteCommand("zig", args) };
  }

  if (language === "c" || language === "cilk") {
    const compiler = await firstAvailable(["cc", "gcc", "clang"]);
    if (!compiler) {
      return {
        ok: false,
        command: "cc",
        hint: "Install a C compiler such as GCC (MinGW-w64) or Clang.",
      };
    }
    const exe = path.join(dir, process.platform === "win32" ? "program.exe" : "program");
    const compileArgs = ["-std=c11", ...(language === "cilk" ? ["-fcilkplus"] : []), full, "-o", exe];
    const compile = await runProcess(compiler, compileArgs, { cwd: dir, timeout: COMPILE_TIMEOUT });
    if (compile.code !== 0) {
      return {
        ...compile,
        ok: false,
        command: quoteCommand(compiler, compileArgs),
        stderr: compile.stderr || compile.stdout,
      };
    }
    const result = await runProcess(exe, [], { cwd: dir, timeout: RUN_TIMEOUT });
    return { ...result, ok: result.code === 0, command: exe };
  }

  if (language === "cpp") {
    const compiler = await firstAvailable(["g++", "clang++"]);
    if (!compiler) {
      return {
        ok: false,
        command: "g++",
        hint: "Install a C++ compiler such as MinGW-w64 (g++) or LLVM (clang++).",
      };
    }
    const exe = path.join(dir, process.platform === "win32" ? "program.exe" : "program");
    const compileArgs = ["-std=c++17", full, "-o", exe];
    const compile = await runProcess(compiler, compileArgs, {
      cwd: dir,
      timeout: COMPILE_TIMEOUT,
    });
    if (compile.code !== 0) {
      return {
        ...compile,
        ok: false,
        command: quoteCommand(compiler, compileArgs),
        stderr: compile.stderr || compile.stdout,
      };
    }
    const result = await runProcess(exe, [], { cwd: dir, timeout: RUN_TIMEOUT });
    return { ...result, ok: result.code === 0, command: exe };
  }

  if (language === "csharp") {
    const project = await csharpProject(dir);
    const args = [
      "run",
      "--project",
      project,
      "--nologo",
      "-v",
      "q",
    ];
    const result = await runProcess("dotnet", args, {
      cwd: dir,
      timeout: COMPILE_TIMEOUT,
      env,
    });
    return { ...result, ok: result.code === 0, command: quoteCommand("dotnet", args) };
  }

  if (language === "go") {
    const args = ["run", full];
    const result = await runProcess("go", args, { cwd: dir, timeout: COMPILE_TIMEOUT });
    return { ...result, ok: result.code === 0, command: quoteCommand("go", args) };
  }

  if (language === "rust") {
    const exe = path.join(dir, process.platform === "win32" ? "main.exe" : "main");
    const compile = await runProcess("rustc", [full, "-o", exe], {
      cwd: dir,
      timeout: COMPILE_TIMEOUT,
    });
    if (compile.code !== 0) {
      return {
        ...compile,
        ok: false,
        command: quoteCommand("rustc", [full, "-o", exe]),
        stderr: compile.stderr || compile.stdout,
      };
    }
    const result = await runProcess(exe, [], { cwd: dir, timeout: RUN_TIMEOUT });
    return { ...result, ok: result.code === 0, command: exe };
  }

  if (language === "java") {
    const compile = await runProcess("javac", [full], {
      cwd: dir,
      timeout: COMPILE_TIMEOUT,
    });
    if (compile.code !== 0) {
      return {
        ...compile,
        ok: false,
        command: quoteCommand("javac", [full]),
        stderr: compile.stderr || compile.stdout,
      };
    }
    const args = ["-cp", dir, "Main"];
    const result = await runProcess("java", args, { cwd: dir, timeout: RUN_TIMEOUT });
    return { ...result, ok: result.code === 0, command: quoteCommand("java", args) };
  }

  if (language === "lua") {
    const lua = await resolveLua();
    if (!lua) {
      return {
        ok: false,
        command: "lua",
        hint: "Install Lua 5.3+ (winget install DEVCOM.Lua) and make sure `lua` is on PATH.",
      };
    }
    const args = [full];
    const result = await runProcess(lua, args, { cwd: dir, timeout: RUN_TIMEOUT });
    return { ...result, ok: result.code === 0, command: quoteCommand(lua, args) };
  }

  if (language === "perl") {
    if (!(await commandExists("perl"))) {
      return {
        ok: false,
        command: "perl",
        hint: "Install Perl 5 (Strawberry Perl or Cygwin) and make sure `perl` is on PATH.",
      };
    }
    const args = [full];
    const result = await runProcess("perl", args, { cwd: dir, timeout: RUN_TIMEOUT });
    return { ...result, ok: result.code === 0, command: quoteCommand("perl", args) };
  }

  if (language === "sql") {
    const url = process.env.STUDIO_DATABASE_URL || process.env.DATABASE_URL;
    if (!url) {
      return {
        ok: false,
        command: "psql",
        hint: "Set DATABASE_URL (for example postgresql://user:pass@localhost/db) and restart DimensionalCoder, or run main.sql in psql.",
      };
    }
    const args = [url, "-v", "ON_ERROR_STOP=1", "-f", full];
    // Keep the password out of the command line (visible to other processes):
    // pass a password-less conninfo in argv and the secret via PGPASSWORD.
    const { conninfo, password } = splitDatabaseUrl(url);
    const sqlEnv = safeEnv();
    if (password) sqlEnv.PGPASSWORD = password;
    args[0] = conninfo;
    const result = await runProcess("psql", args, {
      cwd: dir,
      timeout: RUN_TIMEOUT,
      env: sqlEnv,
    });
    return { ...result, ok: result.code === 0, command: quoteCommand("psql", args) };
  }

  if (language === "asm") {
    if (process.platform !== "linux") {
      return {
        ok: false,
        command: "gcc",
        hint: "Assembly target is Linux x86-64; run the .s file on Linux or WSL.",
      };
    }
    const exe = path.join(dir, "program");
    const compile = await runProcess("gcc", ["-nostdlib", full, "-o", exe], {
      cwd: dir,
      timeout: COMPILE_TIMEOUT,
    });
    if (compile.code !== 0) {
      return {
        ...compile,
        ok: false,
        command: "gcc -nostdlib main.s -o program",
        stderr: compile.stderr || compile.stdout,
      };
    }
    const result = await runProcess(exe, [], { cwd: dir, timeout: RUN_TIMEOUT });
    return { ...result, ok: result.code === 0, command: exe };
  }

  if (language === "rpg") {
    return {
      ok: false,
      command: "rpgle",
      hint: "ILE RPG runs on IBM i with its own compiler, which is not on this machine, so main.rpgle was written but not run. Check syntax says the same thing: the file needs an IBM i or a cross-compiler.",
    };
  }

  if (language === "lean") {
    const lean = await resolveLean();
    if (!lean) {
      return {
        ok: false,
        command: "lean",
        hint: "Install Lean 4 with elan (`elan install leanprover/lean4:stable`). Run looks in %USERPROFILE%\\.elan\\bin, so no PATH change is needed.",
      };
    }
    // `lean --run` typechecks the module and then runs `main`, which is both
    // halves of what Run should do for this target.
    const args = ["--run", full];
    const result = await runProcess(lean, args, { cwd: dir, timeout: COMPILE_TIMEOUT });
    return { ...result, ok: result.code === 0, command: quoteCommand(lean, args) };
  }

  if (language === "hlsl") {
    return {
      ok: false,
      command: "dxc",
      hint: "A shader is compiled and drawn by a host, not run as a program. Check syntax already compiles main.hlsl as ps_5_0 with fxc from the Windows SDK, so use that to validate the file; there is no renderer here to draw the result.",
    };
  }

  return { ok: false, command: language, hint: `No runner is configured for "${language}".` };
}

/* ------------------------------------------------------------------ */
/* Syntax-only checks for the Problems panel                           */
/* ------------------------------------------------------------------ */

const syntaxUnavailable = (hint) => ({
  checked: false,
  ok: false,
  stdout: "",
  stderr: "",
  durationMs: 0,
  hint,
});

const syntaxFinished = (result, command) => ({
  checked: true,
  ok: result.code === 0,
  command,
  stdout: result.stdout ?? "",
  stderr: result.stderr ?? "",
  durationMs: result.durationMs ?? 0,
  timedOut: !!result.timedOut,
  hint: result.timedOut ? "The syntax check timed out before it finished." : undefined,
});

/**
 * Compile or parse the generated file without running it. Every available
 * target uses its own toolchain, so the result is real syntax (and usually
 * type) checking rather than a second heuristic in the renderer. SQL and
 * assembly are reported as unavailable when they cannot be checked safely or
 * on this platform; they must be run in their real environment.
 */
async function checkSyntax(language, dir, filename) {
  const file = projectFile(language, filename);
  const full = path.join(dir, file);

  if (language === "python") {
    // Prefer the PATH interpreter the Run button uses, then fall back to the
    // AST importer's resolver for a per-user install. Either way this only
    // compiles the file; py_compile never executes it.
    const tool = await detectToolchains();
    const python = tool.python
      ? { command: tool.python, prefix: tool.python === "py" ? ["-3"] : [] }
      : await resolvePython();
    if (!python) {
      return syntaxUnavailable(
        "Install Python 3 from python.org (a per-user install under %LOCALAPPDATA%\\Programs\\Python is found automatically). The Microsoft Store's `python` alias launches the Store instead of compiling, so it does not count.",
      );
    }
    const args = [...python.prefix, "-m", "py_compile", full];
    const result = await runProcess(python.command, args, { cwd: dir, timeout: COMPILE_TIMEOUT });
    return syntaxFinished(result, quoteCommand(python.command, args));
  }

  if (language === "cpp") {
    const compiler = await firstAvailable(["g++", "clang++"]);
    if (!compiler) return syntaxUnavailable("Install a C++ compiler such as MinGW-w64 (g++) or LLVM (clang++).");
    const args = ["-std=c++17", "-fsyntax-only", full];
    const result = await runProcess(compiler, args, { cwd: dir, timeout: COMPILE_TIMEOUT });
    return syntaxFinished(result, quoteCommand(compiler, args));
  }

  if (language === "csharp") {
    if (!(await commandExists("dotnet"))) return syntaxUnavailable("Install the .NET SDK and make sure `dotnet` is on PATH.");
    const project = await csharpProject(dir);
    const args = ["build", project, "--nologo", "-v", "q"];
    const result = await runProcess("dotnet", args, { cwd: dir, timeout: COMPILE_TIMEOUT });
    return syntaxFinished(result, quoteCommand("dotnet", args));
  }

  if (language === "go") {
    if (!(await commandExists("go"))) return syntaxUnavailable("Install Go and make sure `go` is on PATH.");
    const out = path.join(dir, process.platform === "win32" ? "syntax-check.exe" : "syntax-check");
    const args = ["build", "-o", out, full];
    const result = await runProcess("go", args, { cwd: dir, timeout: COMPILE_TIMEOUT });
    return syntaxFinished(result, quoteCommand("go", args));
  }

  if (language === "lisp") {
    if (!(await commandExists("sbcl"))) return syntaxUnavailable("Install Steel Bank Common Lisp and make sure `sbcl` is on PATH.");
    const form = `(handler-case (with-open-file (s ${JSON.stringify(full)}) (loop for form = (read s nil :eof) until (eq form :eof))) (error (e) (format t "~a" e) (sb-ext:exit :code 1)))`;
    const args = ["--non-interactive", "--eval", form];
    const result = await runProcess("sbcl", args, { cwd: dir, timeout: COMPILE_TIMEOUT });
    return syntaxFinished(result, "sbcl read");
  }

  if (language === "zig") {
    if (!(await commandExists("zig"))) return syntaxUnavailable("Install Zig 0.11+ and make sure `zig` is on PATH.");
    const args = ["ast-check", full];
    const result = await runProcess("zig", args, { cwd: dir, timeout: COMPILE_TIMEOUT });
    return syntaxFinished(result, quoteCommand("zig", args));
  }

  if (language === "c" || language === "cilk") {
    const compiler = await firstAvailable(["cc", "gcc", "clang"]);
    if (!compiler) return syntaxUnavailable("Install a C compiler such as GCC (MinGW-w64) or Clang.");
    const args = ["-std=c11", "-fsyntax-only", ...(language === "cilk" ? ["-fcilkplus"] : []), full];
    const result = await runProcess(compiler, args, { cwd: dir, timeout: COMPILE_TIMEOUT });
    return syntaxFinished(result, quoteCommand(compiler, args));
  }

  if (language === "rust") {
    if (!(await commandExists("rustc"))) return syntaxUnavailable("Install Rust and make sure `rustc` is on PATH.");
    const out = path.join(dir, "syntax-check.rmeta");
    const args = ["--edition", "2021", "--emit=metadata", "-o", out, full];
    const result = await runProcess("rustc", args, { cwd: dir, timeout: COMPILE_TIMEOUT });
    return syntaxFinished(result, quoteCommand("rustc", args));
  }

  if (language === "java") {
    if (!(await commandExists("javac"))) return syntaxUnavailable("Install a JDK and make sure `javac` is on PATH.");
    const classes = path.join(dir, "classes");
    await fs.promises.mkdir(classes, { recursive: true });
    const args = ["-d", classes, full];
    const result = await runProcess("javac", args, { cwd: dir, timeout: COMPILE_TIMEOUT });
    return syntaxFinished(result, quoteCommand("javac", args));
  }

  if (language === "lua") {
    const lua = await resolveLua();
    if (!lua) return syntaxUnavailable("Install Lua 5.3+ (winget install DEVCOM.Lua) and make sure `lua` is on PATH.");
    const luac = await resolveLuac(lua);
    if (luac) {
      const args = ["-p", full];
      const result = await runProcess(luac, args, { cwd: dir, timeout: RUN_TIMEOUT });
      return syntaxFinished(result, quoteCommand(luac, args));
    }
    // `lua -e chunk file` runs file after the chunk. Embed the path in the
    // chunk and pass no script argument; loadfile compiles without executing.
    const check = `local f, err = loadfile(${JSON.stringify(full)}); if not f then io.stderr:write(err or "syntax error"); os.exit(1) end`;
    const args = ["-e", check];
    const result = await runProcess(lua, args, { cwd: dir, timeout: RUN_TIMEOUT });
    return syntaxFinished(result, quoteCommand(lua, args));
  }

  if (language === "perl") {
    if (!(await commandExists("perl"))) return syntaxUnavailable("Install Perl 5 and make sure `perl` is on PATH.");
    const args = ["-c", full];
    const result = await runProcess("perl", args, { cwd: dir, timeout: COMPILE_TIMEOUT });
    return syntaxFinished(result, quoteCommand("perl", args));
  }

  if (language === "javascript") {
    if (!(await commandExists("node"))) return syntaxUnavailable("Install Node.js and make sure `node` is on PATH.");
    // `--check` parses without running the module; the .mjs extension makes it a module.
    const args = ["--check", full];
    const result = await runProcess("node", args, { cwd: dir, timeout: COMPILE_TIMEOUT });
    return syntaxFinished(result, quoteCommand("node", args));
  }

  if (language === "php") {
    if (!(await commandExists("php"))) return syntaxUnavailable("Install PHP 8 and make sure `php` is on PATH.");
    const args = ["-l", full];
    const result = await runProcess("php", args, { cwd: dir, timeout: COMPILE_TIMEOUT });
    return syntaxFinished(result, quoteCommand("php", args));
  }

  if (language === "ruby") {
    if (!(await commandExists("ruby"))) return syntaxUnavailable("Install Ruby 3 and make sure `ruby` is on PATH.");
    const args = ["-c", full];
    const result = await runProcess("ruby", args, { cwd: dir, timeout: COMPILE_TIMEOUT });
    return syntaxFinished(result, quoteCommand("ruby", args));
  }

  if (language === "bash") {
    if (!(await commandExists("bash"))) return syntaxUnavailable("Install Bash and make sure `bash` is on PATH.");
    const args = ["-n", full];
    const result = await runProcess("bash", args, { cwd: dir, timeout: COMPILE_TIMEOUT });
    return syntaxFinished(result, quoteCommand("bash", args));
  }

  if (language === "powershell") {
    const shell = (await commandExists("pwsh")) ? "pwsh" : null;
    if (!shell) return syntaxUnavailable("Install PowerShell 7 and make sure `pwsh` is on PATH.");
    const script = `$errors = $null; [System.Management.Automation.Language.Parser]::ParseFile(${JSON.stringify(
      full,
    )}, [ref]$null, [ref]$errors) | Out-Null; if ($errors) { $errors | ForEach-Object { Write-Error $_.Message }; exit 1 }`;
    const args = ["-NoProfile", "-Command", script];
    const result = await runProcess(shell, args, { cwd: dir, timeout: COMPILE_TIMEOUT });
    return syntaxFinished(result, "pwsh parser");
  }

  if (language === "swift") {
    if (!(await commandExists("swiftc"))) {
      return syntaxUnavailable("Install the Swift toolchain and make sure `swiftc` is on PATH.");
    }
    const args = ["-typecheck", full];
    const result = await runProcess("swiftc", args, { cwd: dir, timeout: COMPILE_TIMEOUT });
    return syntaxFinished(result, quoteCommand("swiftc", args));
  }

  if (language === "pascal") {
    if (!(await commandExists("fpc"))) {
      return syntaxUnavailable("Install Free Pascal (fpc) and make sure `fpc` is on PATH.");
    }
    const out = path.join(dir, process.platform === "win32" ? "syntax-check.exe" : "syntax-check");
    const args = ["-vew", "-O-", `-o${out}`, `-FE${dir}`, full];
    const result = await runProcess("fpc", args, { cwd: dir, timeout: COMPILE_TIMEOUT });
    return syntaxFinished(result, quoteCommand("fpc", args));
  }

  if (language === "dart") {
    if (!(await commandExists("dart"))) return syntaxUnavailable("Install the Dart SDK and make sure `dart` is on PATH.");
    // `dart analyze` needs a package config for imported packages; a lone file
    // still parses, so unresolved imports are reported by the analyser below.
    const args = ["analyze", "--no-fatal-warnings", full];
    const result = await runProcess("dart", args, { cwd: dir, timeout: COMPILE_TIMEOUT });
    return syntaxFinished(result, quoteCommand("dart", args));
  }

  if (language === "typescript") {
    return syntaxUnavailable(
      "TypeScript is checked by tsc, which needs the project's compiler options. Run `npx tsc --noEmit` in the folder with main.ts, or use the editor's TypeScript service.",
    );
  }

  if (language === "css") {
    return syntaxUnavailable(
      "No CSS checker is configured; a stylesheet is applied by the browser. Paste it into DevTools or run a linter such as stylelint in your project.",
    );
  }

  if (language === "sql") {
    return syntaxUnavailable(
      "PostgreSQL validates SQL against a live server. Set DATABASE_URL and use Run, or run main.sql in psql; the Problems panel does not execute SQL just to parse it.",
    );
  }

  if (language === "asm") {
    if (process.platform !== "linux") {
      return syntaxUnavailable("Assembly syntax is checked with GNU as on Linux; run main.s in Linux or WSL.");
    }
    if (!(await commandExists("gcc"))) return syntaxUnavailable("Install gcc to assemble the generated .s file.");
    const out = path.join(dir, "syntax-check.o");
    const args = ["-nostdlib", "-c", full, "-o", out];
    const result = await runProcess("gcc", args, { cwd: dir, timeout: COMPILE_TIMEOUT });
    return syntaxFinished(result, quoteCommand("gcc", args));
  }

  if (language === "hlsl") {
    // A real ps_5_0 compile. fxc is the only compiler here that does SM 5.0:
    // dxc accepts the profile but promotes it to 6.0, so it is not used.
    const fxc = (await commandExists("fxc")) ? "fxc" : await fxcFromSdk();
    if (!fxc) {
      return syntaxUnavailable(
        process.platform === "win32"
          ? "fxc was not found, so the shader was not compiled. It ships with the Windows SDK (Windows Kits\\10\\bin\\<version>\\x64\\fxc.exe); install the SDK and try again."
          : "fxc ships with the Windows SDK, which is Windows-only, so main.hlsl was not compiled here. Use dxc or a shader toolchain for this platform.",
      );
    }
    const output = path.join(dir, "main.ps_5_0.cso");
    const args = fxcArgs(full, output);
    const result = await runProcess(fxc, args, { cwd: dir, timeout: COMPILE_TIMEOUT });
    return syntaxFinished(result, quoteCommand(fxc, args));
  }

  if (language === "rpg") {
    // No RPG compiler exists off IBM i, so the file it just wrote gets a rules
    // review instead: free-form structure, declaration order and scope, block
    // matching, prototype/interface agreement, FOR headers and declared names.
    // It is reported as a review, never as a compile.
    const started = Date.now();
    const source = await fs.promises.readFile(full, "utf8");
    const review = reviewRpg(source);
    return {
      checked: true,
      mode: "review",
      ok: review.ok,
      command: `rules review · ${review.rulesChecked} rules`,
      stdout: formatRpgIssues(review.issues),
      stderr: "",
      durationMs: Date.now() - started,
      hint: review.ok
        ? `Reviewed against ${review.rulesChecked} documented ILE RPG rules (free-form syntax, declarations, blocks, prototypes, FOR headers). No IBM i compiler is on this machine, so this is a review and not a compile: CRTBNDRPG remains the final authority.`
        : "These are rules the compiler would object to as well. Fix them and review again; CRTBNDRPG remains the final authority.",
      issues: review.issues,
    };
  }

  if (language === "lean") {
    // `lean main.lean` typechecks the module without running it, which is exactly
    // what a syntax check should do.
    const lean = await resolveLean();
    if (!lean) {
      return syntaxUnavailable(
        "Install Lean 4 with elan (`elan install leanprover/lean4:stable`). Check syntax looks in %USERPROFILE%\\.elan\\bin, so no PATH change is needed.",
      );
    }
    const args = [full];
    const result = await runProcess(lean, args, { cwd: dir, timeout: COMPILE_TIMEOUT });
    return syntaxFinished(result, quoteCommand(lean, args));
  }

  if (language === "julia") {
    // Julia parses the file without evaluating a single line: Meta.parseall
    // builds the syntax tree, so a check has no side effects.
    const julia = await resolveJulia();
    if (!julia) {
      return syntaxUnavailable(
        "Install Julia 1.x from julialang.org (or `winget install Julialang.Julia`); a per-user install under %LOCALAPPDATA%\\Programs is found automatically.",
      );
    }
    const parse = [
      "path = ARGS[1]",
      "source = read(path, String)",
      "try",
      "    Meta.parseall(source; filename = path)",
      "catch error",
      "    showerror(stderr, error)",
      "    println(stderr)",
      "    exit(1)",
      "end",
    ].join("\n");
    const args = ["--startup-file=no", "--color=no", "-e", parse, full];
    const result = await runProcess(julia, args, { cwd: dir, timeout: COMPILE_TIMEOUT });
    return syntaxFinished(result, quoteCommand(julia, args));
  }

  return syntaxUnavailable(`No syntax checker is configured for "${language}".`);
}

ipcMain.handle("studio:check-syntax", async (_event, request = {}) => {
  const language = String(request.language ?? "");
  const code = String(request.code ?? "");
  if (!code.trim()) return syntaxUnavailable("Generate some code first.");

  const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), "dimensional-coder-syntax-"));
  try {
    const file = projectFile(language, request.filename);
    await fs.promises.writeFile(path.join(dir, file), code, "utf8");
    return await checkSyntax(language, dir, request.filename);
  } catch (error) {
    return syntaxUnavailable(error instanceof Error ? error.message : String(error));
  } finally {
    setTimeout(() => {
      try {
        fs.rmSync(dir, { recursive: true, force: true });
      } catch {
        /* best effort */
      }
    }, 250);
  }
});

ipcMain.handle("studio:run", async (_event, request = {}) => {
  const language = String(request.language ?? "");
  const code = String(request.code ?? "");
  if (!code.trim()) {
    return { ok: false, command: language, hint: "Generate some code first." };
  }

  // Generated code runs with the user's full account. Gate the first run of a
  // session behind an explicit confirmation so a malicious graph or imported
  // file cannot execute without the user seeing a warning. The user can opt to
  // trust the session; the warning calls out opened/imported files by name.
  if (!runTrustedThisSession) {
    const { response, checkboxChecked } = await dialog.showMessageBox(mainWindow, {
      type: "warning",
      buttons: ["Run", "Cancel"],
      defaultId: 1,
      cancelId: 1,
      title: "Run generated code",
      message: "Run this program on your computer?",
      detail:
        `DimensionalCoder will compile and run the ${language} program with your full user account. ` +
        "Only run code you trust. Code opened or imported from a file is untrusted and may do anything " +
        "your account can do.",
      checkboxLabel: "Trust code execution for this session",
      checkboxChecked: false,
    });
    if (response !== 0) {
      return { ok: false, command: language, hint: "Run cancelled." };
    }
    runTrustedThisSession = checkboxChecked;
  }

  const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), "dimensional-coder-"));
  try {
    const file = projectFile(language, request.filename);
    await fs.promises.writeFile(path.join(dir, file), code, "utf8");
    const result = await execute(language, dir, request.filename);
    return {
      ok: result.ok ?? result.code === 0,
      exitCode: result.code,
      command: result.command,
      stdout: result.stdout ?? "",
      stderr: result.stderr ?? "",
      durationMs: result.durationMs ?? 0,
      timedOut: !!result.timedOut,
      hint: result.hint,
    };
  } catch (error) {
    return {
      ok: false,
      command: language,
      exitCode: -1,
      stdout: "",
      stderr: error instanceof Error ? error.message : String(error),
    };
  } finally {
    // Give the OS a moment to release executable handles on Windows.
    setTimeout(() => {
      try {
        fs.rmSync(dir, { recursive: true, force: true });
      } catch {
        /* best effort */
      }
    }, 250);
  }
});

ipcMain.handle("studio:toolchains", () => detectToolchains());

/* ------------------------------------------------------------------ */

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
