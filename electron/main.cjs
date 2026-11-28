const { app, BrowserWindow, dialog, ipcMain, Menu } = require("electron");
const { spawn } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

// The binary is named DimensionalCoder; keep the app (and its userData folder)
// under the same name when running from source too.
app.setName("DimensionalCoder");

let mainWindow = null;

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
        env: { ...process.env, ...(options.env ?? {}) },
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

function looksLikeWindowsStoreAlias(command) {
  return process.platform === "win32" && command === "python";
}

async function detectToolchains() {
  const [python, py, cpp, dotnet, go, rustc, javac, java, lua, perl, psql, gcc] =
    await Promise.all([
      commandExists("python"),
      commandExists("py"),
      firstAvailable(["g++", "clang++"]),
      commandExists("dotnet"),
      commandExists("go"),
      commandExists("rustc"),
      commandExists("javac"),
      commandExists("java"),
      resolveLua(),
      commandExists("perl"),
      commandExists("psql"),
      commandExists("gcc"),
    ]);

  return {
    python: python && !looksLikeWindowsStoreAlias("python") ? "python" : py ? "py" : null,
    cpp: cpp,
    csharp: dotnet ? "dotnet" : null,
    go: go ? "go" : null,
    rust: rustc ? "rustc" : null,
    java: javac && java ? "java" : null,
    lua: lua,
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
      child = spawn(command, args, { windowsHide: true, shell: false, env: process.env });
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
  if (language === "go") return "main.go";
  if (language === "rust") return "main.rs";
  if (language === "lua") return "main.lua";
  if (language === "perl") return "main.pl";
  if (language === "sql") return "main.sql";
  if (language === "asm") return "main.s";
  return path.basename(filename || "main.txt");
}

function quoteCommand(command, args) {
  return [command, ...args].map((part) => (/\s/.test(part) ? `"${part}"` : part)).join(" ");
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
        hint: "Install Python 3 and make sure `python` or `py` is on PATH.",
      };
    }
    const args = tool.python === "py" ? ["-3", full] : [full];
    const result = await runProcess(tool.python, args, { cwd: dir, timeout: RUN_TIMEOUT });
    return { ...result, command: quoteCommand(tool.python, args) };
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
    const result = await runProcess("psql", args, {
      cwd: dir,
      timeout: RUN_TIMEOUT,
      env,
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
    if (!python) return syntaxUnavailable("Install Python 3 and make sure `python` or `py` is on PATH.");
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
