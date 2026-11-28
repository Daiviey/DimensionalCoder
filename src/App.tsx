import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ReactFlow,
  ReactFlowProvider,
  Background,
  Controls,
  MiniMap,
  useReactFlow,
  type Connection,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { useStudio } from "./model/store";
import { BlueprintNode } from "./nodes/BlueprintNode";
import { GroupNode } from "./nodes/GroupNode";
import { Palette } from "./components/Palette";
import { Toolbar } from "./components/Toolbar";
import { SearchBar } from "./components/SearchBar";
import { PreviewPanel } from "./components/PreviewPanel";
import { CodePanel } from "./components/CodePanel";
import { DocsPanel } from "./components/DocsPanel";
import { ProblemsPanel } from "./components/ProblemsPanel";
import { generateAll, generateCode } from "./codegen";
import { downloadText, parseGraphFile, serializeGraph } from "./model/io";
import { countProblems, validateGraph } from "./model/validate";
import { NODE_DEFINITIONS } from "./model/registry";
import { simulateFlow, type SimStep } from "./model/simulate";
import { detectLanguage } from "./import/parse";
import { graphFromSource, type ImportResult } from "./import/toGraph";
import type { GenerateResult } from "./codegen/types";
import { LANGUAGE_LABELS, type LanguageId } from "./model/types";

const nodeTypes = { blueprint: BlueprintNode, group: GroupNode };

const emptyResults: Record<LanguageId, GenerateResult> = {
  python: { code: "", warnings: [] },
  cpp: { code: "", warnings: [] },
  csharp: { code: "", warnings: [] },
  go: { code: "", warnings: [] },
  rust: { code: "", warnings: [] },
  java: { code: "", warnings: [] },
  lua: { code: "", warnings: [] },
  perl: { code: "", warnings: [] },
  sql: { code: "", warnings: [] },
  asm: { code: "", warnings: [] },
};

function Studio() {
  const nodes = useStudio((s) => s.nodes);
  const edges = useStudio((s) => s.edges);
  const onNodesChange = useStudio((s) => s.onNodesChange);
  const onEdgesChange = useStudio((s) => s.onEdgesChange);
  const onConnect = useStudio((s) => s.onConnect);
  const addNode = useStudio((s) => s.addNode);
  const loadGraph = useStudio((s) => s.loadGraph);
  const loadPreset = useStudio((s) => s.loadPreset);
  const arrange = useStudio((s) => s.arrange);
  const language = useStudio((s) => s.language);
  const undo = useStudio((s) => s.undo);
  const redo = useStudio((s) => s.redo);
  const convertNode = useStudio((s) => s.convertNode);

  const { screenToFlowPosition, fitView, setCenter, getViewport } = useReactFlow();
  const canvasRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const noticeTimer = useRef<number | undefined>(undefined);
  const [panelOpen, setPanelOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [docsOpen, setDocsOpen] = useState(false);
  const [problemsOpen, setProblemsOpen] = useState(false);
  const [report, setReport] = useState<ImportResult | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [simulation, setSimulation] = useState<{ steps: SimStep[]; index: number } | null>(null);

  const showNotice = useCallback((message: string | null) => {
    window.clearTimeout(noticeTimer.current);
    setNotice(message);
    if (message) {
      noticeTimer.current = window.setTimeout(() => setNotice(null), 4000);
    }
  }, []);

  const results = useMemo(
    () => (panelOpen ? generateAll(nodes, edges) : null),
    [panelOpen, nodes, edges],
  );

  // The problems panel mirrors the current target's generator result even
  // before the code panel is opened. Its code is what the syntax checker
  // compiles or parses, so the two actions always look at the same output.
  const generatorResult = useMemo(
    () => (problemsOpen ? generateCode(language, nodes, edges) : { code: "", warnings: [] }),
    [problemsOpen, language, nodes, edges],
  );
  const generatorWarnings = generatorResult.warnings;

  const problemCounts = useMemo(() => {
    const base = countProblems(validateGraph(nodes, edges, language));
    if (generatorWarnings.length) {
      base.warnings += generatorWarnings.length;
    }
    return base;
  }, [nodes, edges, language, generatorWarnings]);

  /** The one selected node the Convert box acts on, if exactly one is picked. */
  const selectedNode = useMemo(() => {
    const picked = nodes.filter((n) => n.selected && n.type !== "group");
    return picked.length === 1 ? picked[0] : undefined;
  }, [nodes]);

  /** Every node type the current target can express, grouped by domain. */
  const convertOptions = useMemo(() => {
    const allowed = NODE_DEFINITIONS.filter(
      (def) => def.kind !== "group" && (!def.languages || def.languages.includes(language)),
    );
    const byDomain = new Map<string, typeof allowed>();
    for (const def of allowed) {
      const list = byDomain.get(def.domain) ?? [];
      list.push(def);
      byDomain.set(def.domain, list);
    }
    return [...byDomain.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [language]);

  const handleConnect = useCallback(
    (connection: Connection) => {
      const error = onConnect(connection);
      if (error) showNotice(error);
    },
    [onConnect, showNotice],
  );

  const addAtCenter = useCallback(
    (definitionId: string) => {
      const rect = canvasRef.current?.getBoundingClientRect();
      const centre = rect
        ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
        : { x: window.innerWidth / 2, y: window.innerHeight / 2 };
      const offset = (nodes.length % 6) * 26;
      addNode(definitionId, screenToFlowPosition({ x: centre.x + offset, y: centre.y + offset }));
    },
    [addNode, nodes.length, screenToFlowPosition],
  );

  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      const id = e.dataTransfer.getData("application/visualcode-node");
      if (!id) return;
      addNode(id, screenToFlowPosition({ x: e.clientX, y: e.clientY }));
    },
    [addNode, screenToFlowPosition],
  );

  const onDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
  }, []);

  /** Tidy the canvas, then frame the tidied graph so the whole script is in view. */
  const handleArrange = useCallback(() => {
    arrange();
    window.setTimeout(() => fitView({ padding: 0.2, duration: 300 }), 60);
  }, [arrange, fitView]);

  /**
   * A sample is tidied as soon as React Flow has measured its nodes, then
   * framed: the layout reads the wires, so the loaded graph never opens
   * overlapping or with half of it off-screen.
   */
  const pendingLayout = useStudio((s) => s.pendingLayout);
  useEffect(() => {
    if (!pendingLayout) return;
    let frame = 0;
    let settle = 0;
    let tries = 0;
    let cancelled = false;
    const attempt = () => {
      if (cancelled) return;
      const state = useStudio.getState();
      const measured =
        state.nodes.length > 0 &&
        state.nodes.every((node) => node.measured?.width && node.measured?.height);
      // After a few frames the fallback sizes are used rather than waiting on a
      // node the browser never measured.
      if (measured || tries > 20) {
        state.layoutPreset();
        fitView({ padding: 0.2, duration: 300 });
        // React Flow reports a node's size before its content has settled (a
        // comment's text wraps a frame later, a field grows when its font
        // arrives), so tidy again on the final sizes. Without this pass two
        // rows can overlap by the few pixels the node grew.
        settle = window.setTimeout(() => {
          if (cancelled) return;
          useStudio.getState().layoutPreset();
          fitView({ padding: 0.2, duration: 300 });
        }, 450);
        return;
      }
      tries += 1;
      frame = window.requestAnimationFrame(attempt);
    };
    frame = window.requestAnimationFrame(attempt);
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(frame);
      window.clearTimeout(settle);
    };
  }, [pendingLayout, fitView]);

  /**
   * Simulation: walk the graph's control flow and light up each node and wire
   * in turn, at a pace you can follow. The steps are computed once, so editing
   * the graph during a run does not change what is being shown.
   */
  const activeStep = simulation
    ? simulation.steps[Math.min(simulation.index, simulation.steps.length - 1)]
    : undefined;

  const handleSimulate = useCallback(() => {
    if (simulation) {
      setSimulation(null);
      return;
    }
    const steps = simulateFlow(nodes, edges);
    if (!steps.length) {
      showNotice("Add a Start node to simulate the flow.");
      return;
    }
    setSimulation({ steps, index: 0 });
  }, [simulation, nodes, edges, showNotice]);

  useEffect(() => {
    if (!simulation) return;
    const last = simulation.index >= simulation.steps.length - 1;
    const timer = window.setTimeout(
      () => setSimulation((current) => (current ? (last ? null : { ...current, index: current.index + 1 }) : current)),
      last ? 1000 : 650,
    );
    return () => window.clearTimeout(timer);
  }, [simulation]);

  /** Keep the active node on screen without zooming in on every step. */
  useEffect(() => {
    if (!activeStep) return;
    const node = nodes.find((n) => n.id === activeStep.nodeId);
    const canvas = canvasRef.current;
    if (!node || !canvas) return;
    const viewport = getViewport();
    const width = node.measured?.width ?? 180;
    const height = node.measured?.height ?? 90;
    const centerX = node.position.x + width / 2;
    const centerY = node.position.y + height / 2;
    const screenX = centerX * viewport.zoom + viewport.x;
    const screenY = centerY * viewport.zoom + viewport.y;
    const rect = canvas.getBoundingClientRect();
    const margin = 90;
    if (
      screenX < margin ||
      screenX > rect.width - margin ||
      screenY < margin ||
      screenY > rect.height - margin
    ) {
      setCenter(centerX, centerY, { zoom: viewport.zoom, duration: 280 });
    }
  }, [activeStep, nodes, getViewport, setCenter]);

  useEffect(() => {
    const stop = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSimulation(null);
    };
    window.addEventListener("keydown", stop);
    return () => window.removeEventListener("keydown", stop);
  }, []);

  const displayNodes = useMemo(
    () =>
      activeStep
        ? nodes.map((node) =>
            node.id === activeStep.nodeId ? { ...node, className: "sim-active" } : node,
          )
        : nodes,
    [nodes, activeStep],
  );

  const displayEdges = useMemo(() => {
    if (!activeStep?.edgeId) return edges;
    return edges.map((edge) =>
      edge.id === activeStep.edgeId
        ? { ...edge, className: `${edge.className ?? ""} sim-edge`.trim() }
        : edge,
    );
  }, [edges, activeStep]);

  const focusNode = useCallback(
    (nodeId: string) => {
      const node = nodes.find((n) => n.id === nodeId);
      if (!node) return;
      setCenter(node.position.x + 90, node.position.y + 60, { zoom: 1, duration: 350 });
    },
    [nodes, setCenter],
  );

  const handleSave = useCallback(async () => {
    const content = JSON.stringify(serializeGraph(nodes, edges, language), null, 2);
    if (window.studio) {
      const response = await window.studio.saveFile({
        title: "Save DimensionalCoder graph",
        filename: "visual-code-graph.json",
        content,
        filters: [
          { name: "Studio graph", extensions: ["json"] },
          { name: "All files", extensions: ["*"] },
        ],
      });
      if (!response.canceled) {
        showNotice(`Graph saved${response.name ? ` as ${response.name}` : ""}.`);
      }
      return;
    }
    downloadText("visual-code-graph.json", content);
    showNotice("Graph saved as JSON.");
  }, [nodes, edges, language, showNotice]);

  const loadText = useCallback(
    async (name: string, text: string) => {
      if (/\.json$/i.test(name)) {
        const doc = parseGraphFile(text);
        loadGraph(doc);
        showNotice(`Opened ${name} — ${doc.nodes.length} nodes.`);
      } else {
        const target = detectLanguage(name, text) ?? language;
        if (target === "asm") {
          showNotice(
            "Assembly source cannot be rebuilt as a graph — open a Python, C++, C#, Go, Rust, Java or SQL file.",
          );
          return;
        }
        const imported = await graphFromSource(text, target);
        if (!imported.nodes.length) {
          showNotice(imported.warnings[0] ?? "Nothing recognisable was found in that file.");
          return;
        }
        loadGraph({ nodes: imported.nodes, edges: imported.edges, language: target });
        setReport(imported);
        showNotice(
          `Imported ${name} — ${imported.summary.statements} statements, ${imported.summary.nodes} nodes.`,
        );
      }
      window.setTimeout(() => fitView({ padding: 0.2 }), 60);
    },
    [language, loadGraph, fitView, showNotice],
  );

  const handleOpen = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      await loadText(file.name, await file.text());
    } catch (error) {
      showNotice(error instanceof Error ? error.message : "That file could not be read.");
    }
  };

  const openFile = useCallback(async () => {
    if (!window.studio) {
      fileRef.current?.click();
      return;
    }
    const response = await window.studio.openFile({
      title: "Open a graph or source file",
      filters: [
        { name: "Studio graph", extensions: ["json"] },
        {
          name: "Source",
          extensions: ["py", "cpp", "cc", "cxx", "hpp", "h", "cs", "go", "rs", "java", "sql"],
        },
        { name: "All files", extensions: ["*"] },
      ],
    });
    if (response.canceled || response.content === undefined) return;
    try {
      await loadText(response.name ?? "opened-file", response.content);
    } catch (error) {
      showNotice(error instanceof Error ? error.message : "That file could not be read.");
    }
  }, [loadText, showNotice]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.tagName === "SELECT" ||
        target?.isContentEditable;
      const mod = event.ctrlKey || event.metaKey;
      if (mod && event.key.toLowerCase() === "s") {
        event.preventDefault();
        void handleSave();
        return;
      }
      if (typing) return;
      if (mod && event.key.toLowerCase() === "z") {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
      } else if (mod && event.key.toLowerCase() === "y") {
        event.preventDefault();
        redo();
      } else if (event.key.toLowerCase() === "f" && !mod) {
        fitView({ padding: 0.2, duration: 300 });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [handleSave, undo, redo, fitView]);

  return (
    <div className={`app ${previewOpen ? "preview-open" : ""}`}>
      <Palette onAddNode={addAtCenter} />
      <main className="workspace">
        <Toolbar
          onGenerate={() => setPanelOpen(true)}
          onDocs={() => setDocsOpen(true)}
          onProblems={() => setProblemsOpen((open) => !open)}
          onSave={handleSave}
          onLoad={openFile}
          onArrange={handleArrange}
          onSimulate={handleSimulate}
          simulating={Boolean(simulation)}
          onPreview={() => setPreviewOpen((open) => !open)}
          previewOpen={previewOpen}
          problemCounts={problemCounts}
        />
        <input
          ref={fileRef}
          type="file"
          accept=".json,.py,.cpp,.cc,.cxx,.hpp,.h,.cs,.go,.rs,.java,.sql,text/plain,application/json"
          className="hidden-file"
          onChange={handleOpen}
        />
        <SearchBar />
        <div className="canvas" ref={canvasRef} onDrop={onDrop} onDragOver={onDragOver}>
          <ReactFlow
            nodes={displayNodes}
            edges={displayEdges}
            nodeTypes={nodeTypes}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={handleConnect}
            fitView
            minZoom={0.15}
            maxZoom={2.5}
            proOptions={{ hideAttribution: true }}
          >
            <Background gap={20} />
            <Controls />
            <MiniMap
              pannable
              zoomable
              style={{ background: "#0e1527", border: "1px solid #243154" }}
              maskColor="rgba(11, 16, 32, 0.72)"
              nodeColor="#243154"
            />
          </ReactFlow>
          {selectedNode && (
            <div className="node-convert">
              <span className="nc-head">Convert node</span>
              <select
                className="nf-input"
                value={String(selectedNode.data.definitionId)}
                onChange={(event) => convertNode(selectedNode.id, event.target.value)}
              >
                {convertOptions.map(([domain, defs]) => (
                  <optgroup key={domain} label={domain}>
                    {defs.map((def) => (
                      <option key={def.id} value={def.id}>
                        {def.label}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
              <span className="nc-hint">Links the new type cannot hold are dropped.</span>
            </div>
          )}
          {nodes.length === 0 && (
            <div className="canvas-hint">
              <h2>Start with a blank canvas</h2>
              <p>
                Drag nodes from the library, or click one to drop it in the middle. Connect the
                white flow pins top to bottom, then wire values into the coloured pins.
              </p>
              <button className="tb-btn primary" onClick={() => loadPreset("arithmetic")}>
                Load the sample graph
              </button>
            </div>
          )}
          <ProblemsPanel
            open={problemsOpen}
            language={language}
            generatorWarnings={generatorWarnings}
            source={generatorResult.code}
            onClose={() => setProblemsOpen(false)}
            onFocusNode={focusNode}
          />
        </div>
      </main>

      <PreviewPanel
        open={previewOpen}
        language={language}
        onClose={() => setPreviewOpen(false)}
      />

      {notice && <div className="notice">{notice}</div>}

      <CodePanel
        open={panelOpen && results !== null}
        language={language}
        results={results ?? emptyResults}
        onClose={() => setPanelOpen(false)}
      />

      <DocsPanel open={docsOpen} language={language} onClose={() => setDocsOpen(false)} />

      {report && (
        <div className="modal-backdrop" onClick={() => setReport(null)}>
          <div className="modal-card" onClick={(event) => event.stopPropagation()}>
            <header className="modal-head">
              <h2>Imported source</h2>
              <button className="tb-btn" onClick={() => setReport(null)}>
                Close
              </button>
            </header>
            <p className="modal-stats">
              {LANGUAGE_LABELS[report.language]} · parsed with {report.engine} ·{" "}
              {report.summary.statements} statements · {report.summary.nodes} nodes ·{" "}
              {report.summary.edges} links
              {report.summary.comments ? ` · ${report.summary.comments} comments` : ""}
            </p>
            {report.warnings.length ? (
              <ul className="modal-warnings">
                {report.warnings.map((warning, index) => (
                  <li key={index}>{warning}</li>
                ))}
              </ul>
            ) : (
              <p className="modal-ok">Every statement in the file mapped onto nodes.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ReactFlowProvider>
      <Studio />
    </ReactFlowProvider>
  );
}
