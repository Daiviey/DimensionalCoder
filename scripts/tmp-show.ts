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

const nodes = [
  n("s", "flow.start"),
  n("d3", "var.declare", { varName: "back" }),
  n("j3", "fn.json.parse", { builtin: "json.parse" }),
  n("t3", "lit.string", { value: '{"a":1,"b":2}' }),
  n("d4", "var.declare", { varName: "again" }),
  n("j4", "fn.json.stringify", { builtin: "json.stringify" }),
  n("r3", "var.read", { varName: "back" }),
  n("p3", "io.print"),
  n("r4", "var.read", { varName: "again" }),
];
const edges = [
  e("e1", "s", "execOut", "d3", "execIn"),
  e("e2", "j3", "out-result", "d3", "in-value"),
  e("e3", "t3", "out-value", "j3", "in-text"),
  e("e4", "d3", "execOut", "d4", "execIn"),
  e("e5", "j4", "out-result", "d4", "in-value"),
  e("e6", "r3", "out-value", "j4", "in-value"),
  e("e7", "d4", "execOut", "p3", "execIn"),
  e("e8", "r4", "out-value", "p3", "in-value"),
];

console.log(generateCode("php", nodes as never, edges as never).code);
