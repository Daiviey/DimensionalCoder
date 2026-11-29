import { Fragment, useState } from "react";
import { useStudio } from "../model/store";
import { PRESETS } from "../model/presets";
import { LANGUAGE_LABELS, type LanguageId } from "../model/types";

interface Props {
  onGenerate: () => void;
  onDocs: () => void;
  onProblems: () => void;
  onSave: () => void;
  onLoad: () => void;
  onArrange: () => void;
  onSimulate: () => void;
  simulating: boolean;
  onPreview: () => void;
  previewOpen: boolean;
  onSource: () => void;
  sourceOpen: boolean;
  onHistory: () => void;
  problemCounts: { errors: number; warnings: number };
}

export function Toolbar({
  onGenerate,
  onDocs,
  onProblems,
  onSave,
  onLoad,
  onArrange,
  onSimulate,
  simulating,
  onPreview,
  previewOpen,
  onSource,
  sourceOpen,
  onHistory,
  problemCounts,
}: Props) {
  const language = useStudio((s) => s.language);
  const setLanguage = useStudio((s) => s.setLanguage);
  const loadPreset = useStudio((s) => s.loadPreset);
  const [sampleMenu, setSampleMenu] = useState(false);
  const clear = useStudio((s) => s.clear);
  const groupSelection = useStudio((s) => s.groupSelection);
  const ungroup = useStudio((s) => s.ungroup);
  const deleteSelected = useStudio((s) => s.deleteSelected);
  const undo = useStudio((s) => s.undo);
  const redo = useStudio((s) => s.redo);
  const canUndo = useStudio((s) => s.past.length > 0);
  const canRedo = useStudio((s) => s.future.length > 0);
  const nodes = useStudio((s) => s.nodes);
  const edges = useStudio((s) => s.edges);

  const selected = nodes.filter((n) => n.selected);
  const selectedGroups = selected.filter((n) => n.type === "group");
  const groupable = selected.filter((n) => n.type !== "group" && !n.parentId);
  const problems = problemCounts.errors + problemCounts.warnings;

  return (
    <div className="toolbar">
      <div className="tb-left">
        <label className="tb-lang">
          <span>Target</span>
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value as LanguageId)}
          >
            {(Object.keys(LANGUAGE_LABELS) as LanguageId[]).map((id) => (
              <option key={id} value={id}>
                {LANGUAGE_LABELS[id]}
              </option>
            ))}
          </select>
        </label>
        <span className="tb-count">
          {nodes.length} nodes · {edges.length} links
        </span>
      </div>

      <div className="tb-right">
        <button
          className="tb-btn"
          disabled={!canUndo}
          onClick={undo}
          title="Undo (Ctrl+Z)"
        >
          ↶ Undo
        </button>
        <button
          className="tb-btn"
          disabled={!canRedo}
          onClick={redo}
          title="Redo (Ctrl+Y)"
        >
          ↷ Redo
        </button>
        <button
          className={`tb-btn ${problemCounts.errors ? "danger" : ""}`}
          onClick={onProblems}
          title="Show graph problems and target-specific warnings"
        >
          Problems{problems ? ` (${problems})` : ""}
        </button>
        <button
          className="tb-btn"
          onClick={onArrange}
          disabled={nodes.length < 2}
          title="Tidy the canvas from the wires: execution order down the main flow, values to the left, functions in their own blocks, nothing overlapping"
        >
          Organize
        </button>
        <button
          className={`tb-btn ${simulating ? "active" : ""}`}
          onClick={onSimulate}
          title="Step through the logic: pulse each wire in the order the program runs it (Escape stops)"
        >
          {simulating ? "■ Stop" : "▶ Simulate"}
        </button>
        <button
          className="tb-btn"
          disabled={groupable.length < 1}
          onClick={() => groupSelection(groupable.map((n) => n.id))}
          title="Box the selected nodes into a collapsible group"
        >
          Group{groupable.length ? ` (${groupable.length})` : ""}
        </button>
        <button
          className="tb-btn"
          disabled={selectedGroups.length < 1}
          onClick={() => selectedGroups.forEach((g) => ungroup(g.id))}
          title="Unpack the selected group back onto the canvas"
        >
          Ungroup
        </button>
        <button
          className="tb-btn"
          disabled={selected.length < 1}
          onClick={deleteSelected}
          title="Delete the selected nodes and their links"
        >
          Delete
        </button>
        <button
          className="tb-btn"
          onClick={onDocs}
          title="Browse language syntax, built-in nodes and library imports for every target"
        >
          API Docs
        </button>
        <button className="tb-btn" onClick={onSave} title="Save the graph (Ctrl+S)">
          Save
        </button>
        <button
          className="tb-btn"
          onClick={onHistory}
          title="Autosaved versions and named graphs kept on this computer"
        >
          History
        </button>
        <button
          className="tb-btn"
          onClick={onLoad}
          title="Open a saved graph (.json) or import a Python, C++, C#, Go, Rust, Java or SQL file as a graph"
        >
          Open
        </button>
        <div className="tb-menu">
          <button
            className="tb-btn"
            onClick={() => setSampleMenu((open) => !open)}
            title="Replace the canvas with a ready-made node structure"
            aria-haspopup="menu"
            aria-expanded={sampleMenu}
          >
            Sample ▾
          </button>
          {sampleMenu && (
            <div className="tb-menu-list" role="menu">
              {PRESETS.map((preset, index) => (
                <Fragment key={preset.id}>
                  {(index === 0 || preset.group !== PRESETS[index - 1]?.group) && (
                    <div className="tb-menu-group">{preset.group ?? "Building blocks"}</div>
                  )}
                  <button
                    className="tb-menu-item"
                    role="menuitem"
                    onClick={() => {
                      loadPreset(preset.id);
                      setSampleMenu(false);
                    }}
                  >
                    <span className="tb-menu-label">{preset.label}</span>
                    <span className="tb-menu-hint">{preset.hint}</span>
                  </button>
                </Fragment>
              ))}
            </div>
          )}
        </div>
        <button className="tb-btn danger" onClick={clear} title="Remove every node">
          Clear
        </button>
        <button
          className={`tb-btn ${sourceOpen ? "active" : ""}`}
          onClick={onSource}
          title="Type code in the selected target and rebuild the graph from it"
        >
          Code
        </button>
        <button
          className={`tb-btn ${previewOpen ? "active" : ""}`}
          onClick={onPreview}
          title={`Show the whole graph written out as ${LANGUAGE_LABELS[language]} beside the canvas`}
        >
          Preview
        </button>
        <button className="tb-btn primary" onClick={onGenerate} title="Show the code for every target">
          Generate Code
        </button>
      </div>
    </div>
  );
}
