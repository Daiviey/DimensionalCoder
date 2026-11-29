/**
 * Generated programs, executed.
 *
 * `check:generated` proves a file has an entry point and balanced blocks;
 * `check:coverage` proves a target can express the sample vocabulary. Neither
 * runs anything. This check closes that gap for the targets whose toolchain is
 * installed here: it generates the five reference examples for each target,
 * compiles or interprets them, and requires the printed output to match what
 * Python printed for the same graph.
 *
 * A target whose toolchain is missing is skipped with an explicit line — never
 * counted as verified. `npm run check:toolchains` lists what this machine has.
 */
import { mkdtempSync, writeFileSync, rmSync, existsSync } from "node:fs";
import { join } from "node:path";
import { homedir, tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { generateCode } from "../src/codegen";
import { LANGUAGE_EXAMPLES } from "../src/model/examples";
import { LANGUAGE_TOURS } from "../src/model/tours";
import { getDefinition } from "../src/model/registry";
import type { BlueprintEdge, BlueprintNode, LanguageId } from "../src/model/types";

interface Program {
  language: LanguageId;
  /** Tools that must exist for this target, in order. */
  needs: string[];
  /** Compile step, when the target has one. `stem` keeps artifacts distinct. */
  build?: (file: string, dir: string, stem: string) => [string, string[]];
  run: (file: string, dir: string, stem: string) => [string, string[]];
}

/** One output name per chapter, so a target never overwrites a binary in use. */
const binaryFor = (stem: string) =>
  process.platform === "win32" ? `${stem}.exe` : stem;

const PROGRAMS: Program[] = [
  { language: "python", needs: ["python"], run: (file) => ["python", [file]] },
  { language: "javascript", needs: ["node"], run: (file) => ["node", [file]] },
  { language: "go", needs: ["go"], run: (file) => ["go", ["run", file]] },
  {
    language: "rust",
    needs: ["rustc"],
    build: (file, dir, stem) => ["rustc", ["-O", "-o", join(dir, binaryFor(stem)), file]],
    run: (_file, dir, stem) => [join(dir, binaryFor(stem)), []],
  },
  {
    language: "java",
    needs: ["javac", "java"],
    build: (file, dir) => ["javac", ["-d", dir, file]],
    run: () => ["java", ["-cp", "DIR", "Main"]],
  },
  { language: "perl", needs: ["perl"], run: (file) => ["perl", [file]] },
  { language: "lua", needs: ["lua"], run: (file) => ["lua", [file]] },
  { language: "bash", needs: ["bash"], run: (file) => ["bash", [file]] },
  // `lean --run` typechecks the file and then executes `main`, so one command
  // proves both halves: the program is well-typed and it prints what Python
  // printed for the same graph.
  { language: "lean", needs: ["lean"], run: (file) => ["lean", ["--run", file]] },
];

const finder = process.platform === "win32" ? "where.exe" : "which";

function onPath(command: string): boolean {
  const result = spawnSync(finder, [command], { encoding: "utf8" });
  return result.status === 0 && `${result.stdout ?? ""}`.trim().length > 0;
}

/** Why a command that exists on PATH is still not usable here. */
const unusable = new Map<string, string>();

/**
 * A name on PATH is not proof that the tool runs. On Windows, `bash` is the
 * WSL relay: it appears in `where.exe` even when no distribution is installed,
 * and every real invocation then fails with "execvpe(/bin/bash)". Ask the tool
 * to do the smallest possible thing, so a broken shim is skipped, not failed.
 */
function starts(command: string): boolean {
  if (command !== "bash") return true;
  const result = spawnSync(command, ["-c", "exit 0"], { encoding: "utf8", timeout: 15_000 });
  if (result.status === 0) return true;
  unusable.set(
    command,
    process.platform === "win32"
      ? "bash resolves to the WSL relay, but no WSL distribution is installed"
      : "bash is present but cannot start",
  );
  return false;
}

/** Interpreters installed per user are not on a GUI process's PATH. */
function perUserPython(): string | null {
  if (process.platform !== "win32" || !process.env.LOCALAPPDATA) return null;
  const root = join(process.env.LOCALAPPDATA, "Programs", "Python");
  if (!existsSync(root)) return null;
  for (const name of ["Python313", "Python312", "Python311"]) {
    const exe = join(root, name, "python.exe");
    if (existsSync(exe)) return exe;
  }
  return null;
}

function resolvePython(): string | null {
  if (onPath("python")) return "python";
  return perUserPython();
}

/** The command to use for a tool, or null when it is not installed. */
function resolveTool(command: string): string | null {
  if (command === "python") return resolvePython();
  if (onPath(command)) return starts(command) ? command : null;
  // elan installs Lean into its own directory instead of the PATH.
  for (const name of process.platform === "win32" ? [`${command}.exe`, command] : [command]) {
    const candidate = join(homedir(), ".elan", "bin", name);
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

function run(command: string, args: string[], cwd: string) {
  const result = spawnSync(command, args, { cwd, encoding: "utf8", timeout: 90_000 });
  return {
    code: result.status ?? -1,
    stdout: `${result.stdout ?? ""}`,
    stderr: `${result.stderr ?? ""}${result.error ? String(result.error) : ""}`.slice(0, 600).trim(),
  };
}

/** The first line of a compiler's complaint that is not a warning. */
function firstProblem(stderr: string): string {
  const line = stderr
    .split("\n")
    .map((entry) => entry.trim())
    .find((entry) => entry && !/^warning/.test(entry) && !/^\^|^\||= /.test(entry));
  return line ?? stderr.split("\n")[0] ?? "no detail";
}

/** Compare printed output, ignoring the line ending the platform chose. */
function normalize(text: string): string {
  return text
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((line) => line.trimEnd())
    .join("\n")
    .trim();
}

function graph(preset: (typeof LANGUAGE_EXAMPLES)[number]) {
  const ids = new Map<string, string>();
  const nodes: BlueprintNode[] = preset.nodes.map((entry) => {
    const id = `${preset.id}:${entry.id}`;
    ids.set(entry.id, id);
    const definition = getDefinition(entry.definitionId);
    return {
      id,
      type: "blueprint",
      position: { x: entry.at[0], y: entry.at[1] },
      data: {
        definitionId: entry.definitionId,
        label: definition?.label ?? entry.definitionId,
        ...(definition?.defaults ?? {}),
        ...entry.data,
      },
    };
  });
  const edges: BlueprintEdge[] = preset.wires.map((wire, index) => ({
    id: `${preset.id}:e${index}`,
    source: ids.get(wire.from) ?? wire.from,
    sourceHandle: wire.fromHandle,
    target: ids.get(wire.to) ?? wire.to,
    targetHandle: wire.toHandle,
  }));
  return { nodes, edges };
}

/** The file name a target's own toolchain expects for a one-file program. */
function fileName(language: LanguageId, presetId: string): string {
  const chapter = presetId.replace(/^example-[a-z0-9]+-/, "");
  if (language === "java") return "Main.java";
  if (language === "csharp") return "Program.cs";
  const extensions: Partial<Record<LanguageId, string>> = {
    python: "py",
    javascript: "mjs",
    typescript: "ts",
    go: "go",
    rust: "rs",
    perl: "pl",
    lua: "lua",
    bash: "sh",
    ruby: "rb",
    php: "php",
    dart: "dart",
    swift: "swift",
    powershell: "ps1",
    pascal: "pas",
    c: "c",
    zig: "zig",
    lisp: "lisp",
  };
  return `${chapter}.${extensions[language] ?? "txt"}`;
}

const python = resolvePython();
if (!python) {
  console.log(
    "check:programs skipped: Python is needed to produce the expected output and none was found.",
  );
  process.exit(0);
}

const dir = mkdtempSync(join(tmpdir(), "dimensional-coder-programs-"));
const failures: string[] = [];
const verified: string[] = [];
const skipped: string[] = [];
/**
 * Tours that are run as programs.
 *
 * A tour exercises far more of a target than a chapter-sized example, so the
 * ones whose output is stable are asserted here. Bash is first because its
 * word-list model — literal, Length, Sum, Sort and For Each — is proven by
 * these numbers and by nothing else.
 */
const TOUR_PROGRAMS: Partial<Record<LanguageId, { id: string; expected: string }>> = {
  bash: {
    id: "tour-bash",
    expected: "5\nhello bash\ntotal is more than four\n1\n2\n3\n42\n3\n18\n1 3 5 9\n5\n3\n9\n1",
  },
  lean: {
    id: "tour-lean",
    expected: "5\nhello lean\ntotal is more than four\n1\n2\n3\n42",
  },
};

/** Chapters with no Python twin, and the output they must print. */
const EXPECTED_WITHOUT_PYTHON: Record<string, string> = {
  switching: "cool\nchecked",
};

const expected = new Map<string, string>();

/** Python first: its output for each chapter is the reference every target must match. */
for (const example of LANGUAGE_EXAMPLES.filter((entry) => entry.language === "python")) {
  const { nodes, edges } = graph(example);
  const file = join(dir, fileName("python", example.id));
  writeFileSync(file, generateCode("python", nodes, edges).code, "utf8");
  const result = run(python, [file], dir);
  const chapter = example.id.replace(/^example-python-/, "");
  if (result.code !== 0) {
    failures.push(`python/${chapter}: exited ${result.code} — ${result.stderr}`);
    continue;
  }
  expected.set(chapter, normalize(result.stdout));
}
verified.push("python");

for (const program of PROGRAMS.filter((entry) => entry.language !== "python")) {
  const tools = program.needs.map((name) => resolveTool(name));
  const missing = program.needs.filter((_, index) => !tools[index]);
  if (missing.length) {
    const reasons = missing.map((name) => unusable.get(name) ?? `install ${name}`);
    skipped.push(`${program.language} (${reasons.join("; ")})`);
    continue;
  }
  const [buildTool, runTool] = tools as string[];
  let passed = 0;
  let attempted = 0;
  for (const example of LANGUAGE_EXAMPLES.filter((entry) => entry.language === program.language)) {
    const chapter = example.id.replace(new RegExp(`^example-${program.language}-`), "");
    const file = fileName(program.language, example.id);
    const { nodes, edges } = graph(example);
    writeFileSync(join(dir, file), generateCode(program.language, nodes, edges).code, "utf8");
    const stem = `${program.language}-${chapter}`;
    if (program.build) {
      const [tool, args] = program.build(file, dir, stem);
      const compiled = run(buildTool ?? tool, args, dir);
      if (compiled.code !== 0) {
        failures.push(
          `${program.language}/${chapter}: did not compile — ${firstProblem(compiled.stderr)}`,
        );
        attempted += 1;
        continue;
      }
    }
    const [tool, args] = program.run(file, dir, stem);
    // A resolved path (Lean lives in ~/.elan/bin) must win over the bare name.
    const executed = run(
      program.build ? tool : (tools[0] ?? tool),
      args.map((arg) => (arg === "DIR" ? dir : arg)),
      dir,
    );
    attempted += 1;
    if (executed.code !== 0) {
      failures.push(
        `${program.language}/${chapter}: exited ${executed.code} — ${firstProblem(executed.stderr)}`,
      );
      continue;
    }
    // A chapter Python cannot express (a switch statement, for example) has no
    // generated reference, so it states its output here: an example that ran is
    // still compared, not merely counted because it exited 0.
    const want = expected.get(chapter) ?? EXPECTED_WITHOUT_PYTHON[chapter];
    if (want === undefined) continue;
    if (normalize(executed.stdout) !== want) {
      failures.push(
        `${program.language}/${chapter}: printed different output\n      expected ${JSON.stringify(
          want,
        )}\n      actual   ${JSON.stringify(normalize(executed.stdout))}`,
      );
      continue;
    }
    passed += 1;
  }
  // A tour, run as one more program for this target.
  const tour = TOUR_PROGRAMS[program.language];
  if (tour) {
    const preset = LANGUAGE_TOURS.find((entry) => entry.id === tour.id);
    if (!preset) {
      failures.push(`${program.language}/tour: no tour named ${tour.id}`);
    } else {
      const { nodes, edges } = graph(preset);
      const generated = generateCode(program.language, nodes, edges);
      const file = fileName(program.language, preset.id);
      writeFileSync(join(dir, file), generated.code, "utf8");
      const stem = `${program.language}-tour`;
      attempted += 1;
      if (generated.warnings.length) {
        failures.push(
          `${program.language}/tour: generated ${generated.warnings.length} warning(s) — ${generated.warnings[0]}`,
        );
      } else if (program.build) {
        failures.push(`${program.language}/tour: this target needs a build step, which the tour check has not been taught`);
      } else {
        const [tool, args] = program.run(file, dir, stem);
        const executed = run(
          program.build ? tool : (tools[0] ?? tool),
          args.map((arg) => (arg === "DIR" ? dir : arg)),
          dir,
        );
        if (executed.code !== 0) {
          failures.push(
            `${program.language}/tour: exited ${executed.code} — ${firstProblem(executed.stderr)}`,
          );
        } else if (normalize(executed.stdout) !== tour.expected) {
          failures.push(
            `${program.language}/tour: printed different output\n      expected ${JSON.stringify(
              tour.expected,
            )}\n      actual   ${JSON.stringify(normalize(executed.stdout))}`,
          );
        } else {
          passed += 1;
        }
      }
    }
  }

  if (attempted && passed === attempted) {
    verified.push(program.language);
  } else if (attempted) {
    verified.push(`${program.language} (${passed}/${attempted})`);
  }
  void runTool;
}

try {
  rmSync(dir, { recursive: true, force: true });
} catch {
  /* temp folder */
}

console.log(
  `Executed the reference examples for ${verified.length} target(s): ${verified.join(", ")}.`,
);
if (skipped.length) {
  console.log(`Skipped ${skipped.length} target(s) with no toolchain here: ${skipped.join(", ")}.`);
}
console.log(
  "A skipped target is not verified. Only the targets above compiled or interpreted here and printed what Python printed.",
);

if (failures.length) {
  console.error(`\n${failures.length} program(s) failed:`);
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exit(1);
}
