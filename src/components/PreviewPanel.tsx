import { useMemo } from "react";
import { generateCode } from "../codegen";
import { emptySource } from "../model/languageSyntax";
import { useStudio } from "../model/store";
import { graphContentKey } from "../model/graphKey";
import { LANGUAGE_FILES, LANGUAGE_LABELS, type LanguageId } from "../model/types";

interface Props {
  open: boolean;
  language: LanguageId;
  onClose: () => void;
}

/**
 * The whole graph written out in the selected target beside the canvas,
 * regenerated as the graph or target changes.
 */
export function PreviewPanel({ open, language, onClose }: Props) {
  // Regenerate only when the program changes: with `nodes` in the dependency
  // list every drag frame rewrote the whole file here.
  const contentKey = useStudio((s) => graphContentKey(s.nodes, s.edges));
  const result = useMemo(() => {
    if (!open) return null;
    const { nodes, edges } = useStudio.getState();
    return generateCode(language, nodes, edges);
  }, [open, language, contentKey]);

  if (!open || !result) return null;

  const lines = result.code ? result.code.replace(/\n+$/, "").split("\n").length : 0;
  const label = LANGUAGE_LABELS[language];
  const filename = LANGUAGE_FILES[language];

  return (
    <aside className="preview-panel" aria-label={`${label} source`}>
      <header className="preview-head">
        <div>
          <h2>{label}</h2>
          <span className="preview-file">
            {filename} · {lines} {lines === 1 ? "line" : "lines"} · live
          </span>
        </div>
        <button
          className="tb-btn"
          onClick={onClose}
          title="Hide the preview panel"
          aria-label="Hide the preview panel"
        >
          ×
        </button>
      </header>
      {result.warnings.length > 0 && (
        <p className="preview-warnings">
          {result.warnings.length} warning{result.warnings.length === 1 ? "" : "s"} — see Problems
        </p>
      )}
      <pre className="preview-code">
        <code>{result.code || `${emptySource(language)}\n`}</code>
      </pre>
    </aside>
  );
}
