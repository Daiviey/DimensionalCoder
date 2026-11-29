import { useEffect, useState } from "react";
import { useStudio } from "../model/store";
import {
  readHistory,
  recordHistory,
  removeHistoryEntry,
  type HistoryEntry,
} from "../model/history";
import { readWorkspace, removeSavedGraph, saveGraphAs, type SavedGraph } from "../model/workspace";
import { LANGUAGE_LABELS } from "../model/types";

interface Props {
  open: boolean;
  onClose: () => void;
}

const when = (at: number) => new Date(at).toLocaleString();

const describe = (entry: { nodes: unknown[]; edges: unknown[] }) =>
  `${entry.nodes.length} nodes · ${entry.edges.length} links`;

/** Autosaved versions and named graphs, side by side. */
export function HistoryPanel({ open, onClose }: Props) {
  const loadGraph = useStudio((s) => s.loadGraph);
  const [tab, setTab] = useState<"versions" | "graphs">("versions");
  const [entries, setEntries] = useState<HistoryEntry[]>([]);
  const [graphs, setGraphs] = useState<SavedGraph[]>([]);
  const [name, setName] = useState("");
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setEntries(readHistory());
    setGraphs(readWorkspace());
    setMessage(null);
  }, [open]);

  if (!open) return null;

  const snapshot = () => {
    const before = readHistory()[0]?.fingerprint;
    const { nodes, edges, language } = useStudio.getState();
    const next = recordHistory(nodes, edges, language, "Manual snapshot");
    setEntries(next);
    setMessage(
      next[0]?.fingerprint === before
        ? "Nothing has changed since the last snapshot."
        : "Snapshot saved.",
    );
  };

  const restore = (entry: HistoryEntry) => {
    // Keep the graph being replaced, so a restore is undoable twice over.
    const { nodes, edges, language } = useStudio.getState();
    recordHistory(nodes, edges, language, "Before restore");
    loadGraph({ nodes: entry.nodes, edges: entry.edges, language: entry.language });
    setEntries(readHistory());
    setMessage(`Restored the version from ${when(entry.at)}.`);
  };

  const save = () => {
    const saved = name.trim() || `Graph ${graphs.length + 1}`;
    const { nodes, edges, language } = useStudio.getState();
    setGraphs(saveGraphAs(saved, { nodes, edges, language }));
    setName("");
    setMessage(`Saved “${saved}” to this computer.`);
  };

  const openSaved = (graph: SavedGraph) => {
    const { nodes, edges, language } = useStudio.getState();
    recordHistory(nodes, edges, language, `Before opening “${graph.name}”`);
    loadGraph({ nodes: graph.nodes, edges: graph.edges, language: graph.language });
    setMessage(`Opened “${graph.name}” (${LANGUAGE_LABELS[graph.language]}).`);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card history-card" onClick={(event) => event.stopPropagation()}>
        <header className="modal-head">
          <h2>History and saved graphs</h2>
          <button className="tb-btn" onClick={onClose} title="Close">
            Close
          </button>
        </header>

        <div className="history-tabs" role="tablist">
          <button
            role="tab"
            aria-selected={tab === "versions"}
            className={`tb-btn ${tab === "versions" ? "active" : ""}`}
            onClick={() => setTab("versions")}
          >
            Autosaves ({entries.length})
          </button>
          <button
            role="tab"
            aria-selected={tab === "graphs"}
            className={`tb-btn ${tab === "graphs" ? "active" : ""}`}
            onClick={() => setTab("graphs")}
          >
            Saved graphs ({graphs.length})
          </button>
        </div>

        {message && <p className="modal-ok">{message}</p>}

        {tab === "versions" ? (
          <>
            <div className="history-save">
              <button className="tb-btn" onClick={snapshot} title="Save the current graph as a version now">
                Snapshot now
              </button>
              <span className="history-meta">
                A version is recorded automatically a few seconds after every change.
              </span>
            </div>
            {entries.length ? (
              <div className="history-list">
                {entries.map((entry) => (
                  <div key={entry.id} className="history-row">
                    <div>
                      <div className="history-when">{when(entry.at)}</div>
                      <div className="history-meta">
                        {entry.label} · {LANGUAGE_LABELS[entry.language]} · {describe(entry)}
                      </div>
                    </div>
                    <div className="history-actions">
                      <button className="tb-btn" onClick={() => restore(entry)}>
                        Restore
                      </button>
                      <button
                        className="tb-btn danger"
                        onClick={() => setEntries(removeHistoryEntry(entry.id))}
                        title="Delete this version"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="history-meta">No versions yet — edit the canvas and one will appear.</p>
            )}
          </>
        ) : (
          <>
            <div className="history-save">
              <input
                className="search-input"
                value={name}
                placeholder="Name this graph"
                onChange={(event) => setName(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") save();
                }}
              />
              <button className="tb-btn primary" onClick={save}>
                Save current graph
              </button>
            </div>
            {graphs.length ? (
              <div className="history-list">
                {graphs.map((graph) => (
                  <div key={graph.id} className="history-row">
                    <div>
                      <div className="history-when">{graph.name}</div>
                      <div className="history-meta">
                        {LANGUAGE_LABELS[graph.language]} · {describe(graph)} · saved {when(graph.at)}
                      </div>
                    </div>
                    <div className="history-actions">
                      <button className="tb-btn" onClick={() => openSaved(graph)}>
                        Open
                      </button>
                      <button
                        className="tb-btn danger"
                        onClick={() => setGraphs(removeSavedGraph(graph.id))}
                        title="Remove this saved graph"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="history-meta">
                No saved graphs yet. Name the current one and press Save current graph.
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}
