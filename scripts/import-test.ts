import { spawnSync } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { graphFromSource } from "../src/import/toGraph";
import { detectLanguage } from "../src/import/parse";
import { setPythonAstRunner } from "../src/import/pythonAst";
import { generateCode } from "../src/codegen";

const inDir = process.env.IN_DIR ?? ".verify/gen";
const outDir = process.env.OUT_DIR ?? ".verify/rt";

/**
 * The app reaches CPython through the desktop bridge; here we stand in for it so
 * the AST import path runs under Node with the same script the exe ships.
 */
function findPython(): { command: string; prefix: string[] } | null {
  const candidates: { command: string; prefix: string[] }[] = [];
  const root = process.env.LOCALAPPDATA ? join(process.env.LOCALAPPDATA, "Programs", "Python") : "";
  if (root) {
    try {
      for (const entry of readdirSync(root)
        .filter((name) => /^Python3\d+$/.test(name))
        .sort()
        .reverse()) {
        candidates.push({ command: join(root, entry, "python.exe"), prefix: [] });
      }
    } catch {
      /* no per-user install */
    }
  }
  candidates.push({ command: "python", prefix: [] }, { command: "py", prefix: ["-3"] });

  for (const candidate of candidates) {
    const probe = spawnSync(candidate.command, [...candidate.prefix, "--version"], {
      encoding: "utf8",
    });
    if (!probe.error && probe.status === 0) return candidate;
  }
  return null;
}

async function main() {
  mkdirSync(outDir, { recursive: true });

  const python = process.env.PYTHON
    ? { command: process.env.PYTHON, prefix: [] }
    : findPython();
  const scriptPath = resolve("scripts/ast_parser.py");

  if (python) {
    console.log(
      `python: ${python.command}${python.prefix.length ? ` ${python.prefix.join(" ")}` : ""}`,
    );
    setPythonAstRunner(async (source) => {
      const result = spawnSync(python.command, [...python.prefix, scriptPath, "-"], {
        input: source,
        encoding: "utf8",
        maxBuffer: 32 * 1024 * 1024,
      });
      if (result.error) return { ok: false, error: String(result.error) };
      try {
        return JSON.parse(result.stdout);
      } catch {
        return { ok: false, error: `unreadable AST output: ${(result.stderr || "").slice(0, 200)}` };
      }
    });
  } else {
    console.log("python: not found — Python files use the built-in parser");
  }

  let count = 0;

  for (const file of readdirSync(inDir).sort()) {
    const text = readFileSync(join(inDir, file), "utf8");
    const language = detectLanguage(file, text);
    if (!language) {
      console.log(`\n=== ${file}: no language detected, skipped`);
      continue;
    }
    if (language === "asm" || language === "sql") continue;

    const imported = await graphFromSource(text, language);
    console.log(
      `\n=== ${file} (${language}, ${imported.engine}) — ${imported.summary.statements} statements, ` +
        `${imported.summary.nodes} nodes, ${imported.summary.edges} links, ` +
        `${imported.summary.comments} comments`,
    );
    for (const warning of imported.warnings) console.log(`  ! ${warning}`);
    if (!imported.nodes.length) continue;

    const regenerated = generateCode(language, imported.nodes, imported.edges);
    writeFileSync(join(outDir, `rt-${file}`), regenerated.code, "utf8");
    if (regenerated.warnings.length) {
      console.log("  regenerated with warnings:");
      for (const warning of regenerated.warnings) console.log(`    - ${warning}`);
    }
    count += 1;
  }

  console.log(`\nregenerated ${count} file(s) into ${outDir}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
