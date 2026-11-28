import { useMemo } from "react";
import { generateCode } from "../codegen";
import { useStudio } from "../model/store";

interface Props {
  open: boolean;
  onClose: () => void;
}

/**
 * The whole graph written out as Python beside the canvas, regenerated as the
 * graph changes. Python is the reference target, so this is the script the
 * graph means, whichever language the toolbar has selected.
 */
export function PythonPanel({ open, onClose }: Props) {
  const nodes = useStudio((s) => s.nodes);
  const edges = useStudio((s) => s.edges);
  const result = useMemo(
    () => (open ? generateCode("python", nodes, edges) : null),
    [open, nodes, edges],
  );

  if (!open || !result) return null;

  const lines = result.code ? result.code.replace(/\n+$/, "").split("\n").length : 0;

  return (
    <aside className="python-panel" aria-label="Python source">
      <header className="python-head">
        <div>
          <h2>Python</h2>
          <span className="python-file">
            main.py · {lines} {lines === 1 ? "line" : "lines"} · live
          </span>
        </div>
        <button
          className="tb-btn"
          onClick={onClose}
          title="Hide the Python panel"
          aria-label="Hide the Python panel"
        >
          ×
        </button>
      </header>
      {result.warnings.length > 0 && (
        <p className="python-warnings">
          {result.warnings.length} warning{result.warnings.length === 1 ? "" : "s"} — see Problems
        </p>
      )}
      <pre className="python-code">
        <code>{result.code || "# nothing to write yet — add a Start node\n"}</code>
      </pre>
    </aside>
  );
}
