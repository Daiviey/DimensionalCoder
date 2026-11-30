import { execFileSync, execSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { generateCode } from "../src/codegen";
import { getBuiltin } from "../src/model/builtins";
import { NODE_DEFINITIONS } from "../src/model/registry";

const node = (id: string, definitionId: string, data: Record<string, unknown> = {}) => ({
  id,
  type: "blueprint",
  position: { x: 0, y: 0 },
  data: { definitionId, label: definitionId, ...data },
});
const edge = (id: string, source: string, sourceHandle: string, target: string, targetHandle: string) => ({
  id,
  source,
  sourceHandle,
  target,
  targetHandle,
});

const root = `${process.env.TEMP?.replace(/\\/g, "/")}/dc-json`;
mkdirSync(root, { recursive: true });

const writeGraph = (file: string) => ({
  nodes: [
    node("s", "flow.start"),
    node("w", "fn.file.write", { builtin: "file.write" }),
    node("wp", "lit.string", { value: file }),
    node("wt", "lit.string", { value: "hello world" }),
    node("d", "var.declare", { varName: "text" }),
    node("r", "fn.file.read", { builtin: "file.read" }),
    node("rp", "lit.string", { value: file }),
    node("p", "io.print"),
    node("pr", "var.read", { varName: "text" }),
  ],
  edges: [
    edge("e1", "s", "execOut", "w", "execIn"),
    edge("e2", "wp", "out-value", "w", "in-path"),
    edge("e3", "wt", "out-value", "w", "in-text"),
    edge("e4", "w", "execOut", "d", "execIn"),
    edge("e5", "r", "out-result", "d", "in-value"),
    edge("e6", "rp", "out-value", "r", "in-path"),
    edge("e7", "d", "execOut", "p", "execIn"),
    edge("e8", "pr", "out-value", "p", "in-value"),
  ],
});

const jsonGraph = (withParse: boolean) => {
  const nodes = [
    node("s", "flow.start"),
    node("d1", "var.declare", { varName: "one" }),
    node("j1", "fn.json.stringify", { builtin: "json.stringify" }),
    node("l1", "list.literal", { value: "1, 2, 3" }),
    node("p1", "io.print"),
    node("r1", "var.read", { varName: "one" }),
    node("d2", "var.declare", { varName: "two" }),
    node("j2", "fn.json.stringify", { builtin: "json.stringify" }),
    node("t2", "lit.string", { value: 'he"llo' }),
    node("p2", "io.print"),
    node("r2", "var.read", { varName: "two" }),
  ];
  const edges = [
    edge("e1", "s", "execOut", "d1", "execIn"),
    edge("e2", "j1", "out-result", "d1", "in-value"),
    edge("e3", "l1", "out-value", "j1", "in-value"),
    edge("e4", "d1", "execOut", "p1", "execIn"),
    edge("e5", "r1", "out-value", "p1", "in-value"),
    edge("e6", "p1", "execOut", "d2", "execIn"),
    edge("e7", "j2", "out-result", "d2", "in-value"),
    edge("e8", "t2", "out-value", "j2", "in-value"),
    edge("e9", "d2", "execOut", "p2", "execIn"),
    edge("e10", "r2", "out-value", "p2", "in-value"),
  ];
  if (withParse) {
    nodes.push(
      node("d3", "var.declare", { varName: "back" }),
      node("j3", "fn.json.parse", { builtin: "json.parse" }),
      node("t3", "lit.string", { value: '{"a":1,"b":2}' }),
      node("d4", "var.declare", { varName: "again" }),
      node("j4", "fn.json.stringify", { builtin: "json.stringify" }),
      node("r3", "var.read", { varName: "back" }),
      node("p3", "io.print"),
      node("r4", "var.read", { varName: "again" }),
    );
    edges.push(
      edge("e11", "p2", "execOut", "d3", "execIn"),
      edge("e12", "j3", "out-result", "d3", "in-value"),
      edge("e13", "t3", "out-value", "j3", "in-text"),
      edge("e14", "d3", "execOut", "d4", "execIn"),
      edge("e15", "j4", "out-result", "d4", "in-value"),
      edge("e16", "r3", "out-value", "j4", "in-value"),
      edge("e17", "d4", "execOut", "p3", "execIn"),
      edge("e18", "r4", "out-value", "p3", "in-value"),
    );
  }
  return { nodes, edges };
};

const has = (definitionId: string, language: string) => {
  const definition = NODE_DEFINITIONS.find((candidate) => candidate.id === definitionId);
  return !!definition?.languages?.includes(language as never);
};

const run = (command: string, args: string[], file: string) => {
  execFileSync(command, args, { cwd: root, stdio: "pipe", timeout: 180000, env: { ...process.env } });
  return "";
};

const cases: { id: string; file: string; run: (file: string) => void }[] = [
  { id: "python", file: "main.py", run: (f) => execSync(`"C:/Users/David/AppData/Local/Programs/Python/Python313/python.exe" "${f}"`, { cwd: root, encoding: "utf8" }) },
  { id: "javascript", file: "main.js", run: (f) => execSync(`node "${f}"`, { cwd: root, encoding: "utf8" }) },
  { id: "go", file: "main.go", run: (f) => execSync(`go run "${f}"`, { cwd: root, encoding: "utf8" }) },
  { id: "php", file: "main.php", run: (f) => execSync(`php "${f}"`, { cwd: root, encoding: "utf8" }) },
  { id: "ruby", file: "main.rb", run: (f) => execSync(`ruby "${f}"`, { cwd: root, encoding: "utf8" }) },
  { id: "dart", file: "main.dart", run: (f) => execSync(`dart run "${f}"`, { cwd: root, encoding: "utf8" }) },
  { id: "java", file: "Main.java", run: () => execSync(`javac Main.java && java Main`, { cwd: root, encoding: "utf8" }) },
  {
    id: "rust",
    file: "main.rs",
    run: (f) => {
      execSync(`rustc "${f}" -o probe.exe 2>/dev/null`, { cwd: root, stdio: "pipe" });
      return execFileSync(`${root}/probe.exe`, { cwd: root, encoding: "utf8" });
    },
  },
  { id: "perl", file: "main.pl", run: (f) => execSync(`perl "${f}"`, { cwd: root, encoding: "utf8" }) },
  { id: "lua", file: "main.lua", run: (f) => execSync(`lua "${f}"`, { cwd: root, encoding: "utf8" }) },
  { id: "csharp", file: "app/Program.cs", run: () => execSync(`dotnet run --project app`, { cwd: root, encoding: "utf8" }) },
];

execSync(`dotnet new console -o app --force`, { cwd: root, stdio: "ignore", timeout: 180000 });

for (const test of cases) {
  const target = join(root, test.file);
  const path = `${root}/probe-${test.id}.txt`;
  const write = generateCode(test.id as never, writeGraph(path).nodes as never, writeGraph(path).edges as never);
  writeFileSync(target, write.code);
  let written = "";
  try {
    written = test.run(target).trim().replace(/\r/g, "");
  } catch (error) {
    written = `FAILED ${String((error as Error).message).split("\n").slice(0, 6).join(" / ")}`;
  }

  const parse = has("fn.json.parse", test.id);
  const stringify = has("fn.json.stringify", test.id);
  let json = "n/a";
  if (stringify) {
    const graph = jsonGraph(parse);
    const code = generateCode(test.id as never, graph.nodes as never, graph.edges as never);
    writeFileSync(target, code.code);
    try {
      json = test.run(target).trim().replace(/\r/g, "").split("\n").join(" | ");
    } catch (error) {
      json = `FAILED ${String((error as Error).message).split("\n").slice(0, 6).join(" / ")}`;
    }
  }
  console.log(`${test.id.padEnd(10)} write-read=${written}   json=${json}`);
}
console.log(`\nwrite stub: ${getBuiltin("file.write")?.sideEffect} parse emits: ${Object.keys(getBuiltin("json.parse")?.emit ?? {}).join(",")}`);
