/**
 * Which toolchains this computer actually has, per target.
 *
 * The app can generate all 27 targets, but only the ones with an installed
 * compiler or interpreter can be checked or run here. This report separates
 * "the app can write it" from "this machine can compile it", so the docs and
 * the audit can cite a measurement instead of a memory. It never claims a
 * target was exercised: `check:programs` is the check that runs programs.
 */
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";
import { spawnSync } from "node:child_process";
import { LANGUAGE_ORDER } from "../src/codegen";
import type { LanguageId } from "../src/model/types";

interface Toolchain {
  /** Interpreter or compiler used by Run. */
  run: string[];
  /** Tool used by Check syntax; empty when no parser exists here. */
  check: string[];
  note?: string;
}

const TOOLCHAINS: Record<LanguageId, Toolchain> = {
  python: { run: ["python", "py"], check: ["python", "py"] },
  cpp: { run: ["g++", "clang++"], check: ["g++", "clang++"] },
  csharp: { run: ["dotnet"], check: ["dotnet"] },
  go: { run: ["go"], check: ["go"] },
  rust: { run: ["rustc"], check: ["rustc"] },
  java: { run: ["javac", "java"], check: ["javac"] },
  javascript: { run: ["node"], check: ["node"] },
  typescript: { run: ["node"], check: ["tsc"] },
  php: { run: ["php"], check: ["php"] },
  ruby: { run: ["ruby"], check: ["ruby"] },
  dart: { run: ["dart"], check: ["dart"] },
  powershell: { run: ["pwsh"], check: ["pwsh"] },
  bash: { run: ["bash"], check: ["bash"] },
  swift: { run: ["swiftc"], check: ["swiftc"] },
  pascal: { run: ["fpc"], check: ["fpc"] },
  c: { run: ["gcc", "cc", "clang"], check: ["gcc", "cc", "clang"] },
  cilk: {
    run: ["gcc"],
    check: ["gcc"],
    note: "needs -fcilkplus, which GCC removed after version 7",
  },
  zig: { run: ["zig"], check: ["zig"] },
  lisp: { run: ["sbcl"], check: ["sbcl"] },
  lua: { run: ["lua"], check: ["luac"] },
  perl: { run: ["perl"], check: ["perl"] },
  sql: { run: ["psql"], check: [], note: "a server is needed to run SQL" },
  css: { run: [], check: [], note: "applied by a browser, not compiled" },
  hlsl: { run: [], check: ["fxc"], note: "fxc ships with the Windows SDK" },
  rpg: { run: [], check: [], note: "compiled by IBM i or a cross-compiler" },
  julia: { run: ["julia"], check: ["julia"] },
  lean: { run: ["lean"], check: ["lean"] },
  asm: { run: ["gcc"], check: ["gcc"], note: "assembled and linked with the C toolchain" },
};

const finder = process.platform === "win32" ? "where.exe" : "which";

function onPath(command: string): boolean {
  const result = spawnSync(finder, [command], { encoding: "utf8" });
  return result.status === 0 && `${result.stdout ?? ""}`.trim().length > 0;
}

/**
 * Interpreters installed per user are not always on the PATH a GUI process
 * inherits: CPython from python.org and the winget Lua build both land in
 * %LOCALAPPDATA%\Programs. The app resolves them, so this report does too.
 */
function perUserInstalls(command: string): string | null {
  // elan installs Lean into ~/.elan/bin and never touches the PATH.
  if (command === "lean" || command === "lake") {
    const elan = join(
      homedir(),
      ".elan",
      "bin",
      process.platform === "win32" ? `${command}.exe` : command,
    );
    if (existsSync(elan)) return elan;
  }
  if (process.platform !== "win32" || !process.env.LOCALAPPDATA) return null;
  const programs = join(process.env.LOCALAPPDATA, "Programs");
  if (!existsSync(programs)) return null;
  if (command === "python" || command === "py") {
    const root = join(programs, "Python");
    try {
      const install = readdirSync(root)
        .filter((name) => /^Python3\d+$/.test(name))
        .sort()
        .reverse()[0];
      if (!install) return null;
      const exe = join(root, install, "python.exe");
      return existsSync(exe) ? exe : null;
    } catch {
      return null;
    }
  }
  if (command === "lua" || command === "luac") {
    for (const name of ["lua54.exe", "lua.exe", "luac.exe"]) {
      const exe = join(programs, "Lua", "bin", name);
      if (existsSync(exe)) return exe;
    }
  }
  return null;
}

/** The first command that exists, with where it was found. */
function resolve(commands: string[]): { command: string; source: string } | null {
  for (const command of commands) {
    if (onPath(command)) return { command, source: "PATH" };
  }
  for (const command of commands) {
    const installed = perUserInstalls(command);
    if (installed) return { command: installed, source: "per-user install" };
  }
  return null;
}

const HEADERS = ["target", "run tool", "found via", "check tool", "found via"];
const widths = [12, 24, 20, 24, 20];
/** A resolved command can be a long absolute path; keep the table aligned. */
const short = (cell: string, width: number) => {
  if (cell.length <= width) return cell.padEnd(width);
  const tail = cell.slice(cell.length - (width - 1));
  const cut = tail.indexOf("\\");
  return `${cut > 0 ? tail.slice(cut) : tail}`.padEnd(width);
};
const line = (cells: string[]) =>
  cells.map((cell, index) => short(cell, widths[index])).join(" ").trimEnd();

console.log(`Toolchains: ${LANGUAGE_ORDER.length} targets, ${process.platform}.\n`);
console.log(line(HEADERS));

let runnable = 0;
let checkable = 0;
for (const language of LANGUAGE_ORDER) {
  const tool = TOOLCHAINS[language];
  const run = resolve(tool.run);
  const check = resolve(tool.check);
  if (run) runnable += 1;
  if (check) checkable += 1;
  console.log(
    line([
      language,
      run?.command ?? (tool.run.length ? `missing (${tool.run.join("/")})` : "not applicable"),
      run?.source ?? "-",
      check?.command ?? (tool.check.length ? `missing (${tool.check.join("/")})` : "not applicable"),
      check?.source ?? "-",
    ]),
  );
  if (tool.note) console.log(`             ${tool.note}`);
}

console.log(
  `\n${runnable} of ${LANGUAGE_ORDER.length} targets can be run here, ${checkable} can be parsed or compiled.`,
);
console.log(
  "This report only probes the machine: nothing is compiled or executed, so a found toolchain is not a verified target.",
);
console.log(
  "A per-user Python install (python.org, under %LOCALAPPDATA%\\Programs\\Python) is used even when PATH does not name it.",
);
