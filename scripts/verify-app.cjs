#!/usr/bin/env node
/**
 * Launch the desktop window against a throwaway Chromium profile.
 *
 * Driving the window to check a panel (loading a sample, pressing Check syntax)
 * changes the canvas, and the app autosaves that into its userData folder: the
 * live graph, the autosave history and the saved graphs all live there. Running
 * such a check with the normal profile therefore overwrites real work.
 *
 * `--user-data-dir` moves the whole profile — localStorage included — into a
 * fresh temp folder, which is deleted when the window closes, so a check cannot
 * reach the real one. Extra arguments are passed through to Electron.
 *
 *   npm run app:verify                                   # just open the window
 *   npm run app:verify -- --check                        # drive the real IPC
 *   npm run app:verify -- --remote-debugging-port=9411   # open, debuggable
 *
 * `--check` starts the app with a debugging port, calls the same
 * `window.studio.*` bridge the Run and Check-syntax buttons call, asserts the
 * answers, and exits non-zero when one is wrong. It is the only place the
 * generated-code path is exercised from the renderer through IPC to a real
 * toolchain, so a broken resolver or a misspelled channel fails here rather than
 * in someone's first click.
 *
 * The app asks before its first run of generated code. That dialog cannot be
 * answered by an automated check, so `--check` sets DIMENSIONAL_CODER_TRUST_RUN
 * for the child only; a normal launch never sets it.
 */
const { spawn } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

const root = path.resolve(__dirname, "..");
const args = process.argv.slice(2);
const checking = args.includes("--check");
const timeoutArg = args.find((entry) => entry.startsWith("--timeout="));
const checkTimeout = timeoutArg ? Number(timeoutArg.slice("--timeout=".length)) : 180_000;
const passthrough = args.filter((entry) => entry !== "--check" && !entry.startsWith("--timeout="));
if (checking && !(Number.isFinite(checkTimeout) && checkTimeout > 0)) {
  console.error("app:verify: --timeout expects milliseconds, for example --timeout=120000");
  process.exit(2);
}
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "dimensional-coder-verify-"));
const electron = require("electron");

const port = 9333 + Math.floor(Math.random() * 400);
const launch = [root, `--user-data-dir=${profile}`, ...passthrough];
if (checking) launch.push(`--remote-debugging-port=${port}`);

console.log(`Isolated profile: ${profile}`);
const child = spawn(electron, launch, {
  cwd: root,
  stdio: "inherit",
  env: checking ? { ...process.env, DIMENSIONAL_CODER_TRUST_RUN: "1" } : process.env,
});

let removed = false;

const removeProfile = () => {
  if (removed) return;
  removed = true;
  try {
    // Windows can still hold handles for a moment after the window closes.
    fs.rmSync(profile, { recursive: true, force: true, maxRetries: 8, retryDelay: 250 });
  } catch {
    // A leftover temp folder is harmless; the next run makes a new one.
  }
};

/** Stop the whole tree: Electron's helpers outlive the parent on Windows. */
const stop = () => {
  if (process.platform === "win32" && child.pid) {
    spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
  } else {
    child.kill();
  }
};

const finish = (code) => {
  stop();
  setTimeout(() => {
    removeProfile();
    process.exit(code);
  }, 500);
};

const LEAN_SOURCE = ["def main : IO Unit := do", '  IO.println "lean runs"', ""].join("\n");

async function page() {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    try {
      const reply = await fetch(`http://127.0.0.1:${port}/json/list`);
      const list = await reply.json();
      const found = list.find((entry) => entry.type === "page" && entry.webSocketDebuggerUrl);
      if (found) return found;
    } catch {
      // The window is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  return null;
}

function evaluate(socket, id, expression, timeoutMs = 60_000) {
  return new Promise((resolve, reject) => {
    // A toolchain that hangs (or an app that dies mid-call) leaves the promise
    // pending forever, so every call gets its own deadline.
    const timer = setTimeout(() => {
      socket.removeEventListener("message", onMessage);
      reject(new Error(`no answer within ${timeoutMs} ms`));
    }, timeoutMs);
    const onMessage = (event) => {
      const message = JSON.parse(event.data);
      if (message.id !== id) return;
      clearTimeout(timer);
      socket.removeEventListener("message", onMessage);
      if (message.error) reject(new Error(JSON.stringify(message.error)));
      else resolve(message.result?.result?.value);
    };
    socket.addEventListener("message", onMessage);
    socket.send(
      JSON.stringify({
        id,
        method: "Runtime.evaluate",
        params: { expression, awaitPromise: true, returnByValue: true },
      }),
    );
  });
}

async function runChecks() {
  const target = await page();
  if (!target) {
    console.log("\napp:verify --check FAILED: the window never exposed a debugging port.");
    return 1;
  }
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.addEventListener("open", resolve, { once: true });
    socket.addEventListener("error", reject, { once: true });
  });

  const problems = [];
  const record = (name, ok, detail) => {
    console.log(`  ${ok ? "ok" : "FAILED"}  ${name}${detail ? ` — ${detail}` : ""}`);
    if (!ok) problems.push(name);
  };

  const bridge = await evaluate(socket, 1, "typeof window.studio === 'object'");
  record("preload bridge exists", bridge === true, String(bridge));

  const toolchains = await evaluate(socket, 2, "window.studio.toolchains()");
  const lean = toolchains?.lean ?? null;
  if (!lean) {
    console.log("  skip  lean run/check — no Lean toolchain found for this user");
    socket.close();
    console.log("\napp:verify --check passed with 1 skipped target.");
    return 0;
  }
  record("toolchain detection finds Lean", true, lean);

  const syntax = await evaluate(
    socket,
    3,
    `window.studio.checkSyntax(${JSON.stringify({ language: "lean", code: LEAN_SOURCE })})`,
  );
  record("check-syntax accepts valid Lean", syntax?.ok === true, syntax?.command);

  const run = await evaluate(
    socket,
    4,
    `window.studio.run(${JSON.stringify({ language: "lean", code: LEAN_SOURCE })})`,
  );
  record(
    "run executes Lean and returns its output",
    run?.ok === true && String(run?.stdout ?? "").includes("lean runs"),
    `exit ${run?.exitCode}, stdout ${JSON.stringify(String(run?.stdout ?? "").trim())}`,
  );

  const broken = await evaluate(
    socket,
    5,
    `window.studio.checkSyntax(${JSON.stringify({
      language: "lean",
      code: "def main : IO Unit := do\n  IO.println (",
    })})`,
  );
  record("check-syntax rejects invalid Lean", broken?.ok === false, JSON.stringify(broken?.issues ?? []));

  socket.close();
  if (problems.length) {
    console.log(`\napp:verify --check FAILED: ${problems.join(", ")}`);
    return 1;
  }
  console.log("\napp:verify --check passed.");
  return 0;
}

let settled = false;
child.on("exit", (code, signal) => {
  if (settled) return;
  settled = true;
  if (checking) {
    // The window closing before the checks answer is a failure, even when it
    // exits 0: nothing was asserted.
    console.log(
      `\napp:verify --check FAILED: the app exited before the checks finished ` +
        `(code ${code ?? "none"}${signal ? `, ${signal}` : ""}).`,
    );
    removeProfile();
    process.exit(1);
  }
  removeProfile();
  process.exit(signal ? 1 : (code ?? 0));
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => finish(1));
}

if (checking) {
  // Overall watchdog: a hung app (no page, a stuck dialog, a dead port) must
  // fail the command instead of leaving CI waiting forever.
  const watchdog = setTimeout(() => {
    if (settled) return;
    settled = true;
    console.log(`\napp:verify --check FAILED: no result within ${checkTimeout} ms; the app is hung.`);
    finish(1);
  }, checkTimeout);

  runChecks()
    .then((code) => {
      settled = true;
      clearTimeout(watchdog);
      finish(code);
    })
    .catch((error) => {
      settled = true;
      clearTimeout(watchdog);
      console.log(`\napp:verify --check FAILED: ${error instanceof Error ? error.message : error}`);
      finish(1);
    });
}
