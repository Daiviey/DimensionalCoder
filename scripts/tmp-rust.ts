import { execFileSync, execSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { generateCode } from "../src/codegen";

const n = (id: string, d: string, data: Record<string, unknown> = {}) => ({
  id,
  type: "blueprint",
  position: { x: 0, y: 0 },
  data: { definitionId: d, label: d, ...data },
});
const e = (id: string, s: string, sh: string, t: string, th: string) => ({
  id,
  source: s,
  sourceHandle: sh,
  target: t,
  targetHandle: th,
});

const root = `${process.env.TEMP?.replace(/\\/g, "/")}/dc-rust`;
mkdirSync(root, { recursive: true });
const path = `${root}/probe.txt`;
const nodes = [
  n("s", "flow.start"),
  n("w", "fn.file.write", { builtin: "file.write" }),
  n("wp", "lit.string", { value: path }),
  n("wt", "lit.string", { value: "hello world" }),
  n("d", "var.declare", { varName: "text" }),
  n("r", "fn.file.read", { builtin: "file.read" }),
  n("rp", "lit.string", { value: path }),
  n("p", "io.print"),
  n("pr", "var.read", { varName: "text" }),
];
const edges = [
  e("e1", "s", "execOut", "w", "execIn"),
  e("e2", "wp", "out-value", "w", "in-path"),
  e("e3", "wt", "out-value", "w", "in-text"),
  e("e4", "w", "execOut", "d", "execIn"),
  e("e5", "r", "out-result", "d", "in-value"),
  e("e6", "rp", "out-value", "r", "in-path"),
  e("e7", "d", "execOut", "p", "execIn"),
  e("e8", "pr", "out-value", "p", "in-value"),
];

const code = generateCode("rust", nodes as never, edges as never).code;
console.log(code);
writeFileSync(`${root}/main.rs`, code);
try {
  execSync(`rustc main.rs -o probe.exe`, { cwd: root, stdio: "pipe" });
  console.log(execFileSync(join(root, "probe.exe"), { cwd: root, encoding: "utf8" }));
} catch (error) {
  console.log("FAILED\n" + String((error as { stdout?: string; stderr?: string }).stdout ?? ""));
  console.log(String((error as { stderr?: string }).stderr ?? (error as Error).message));
}
