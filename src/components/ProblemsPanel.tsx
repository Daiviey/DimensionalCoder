import { useMemo } from "react";
import { countProblems, validateGraph, type Diagnostic } from "../model/validate";
import { useStudio } from "../model/store";
import type { LanguageId } from "../model/types";

interface Props {
  open: boolean;
  language: LanguageId;
  /** Warnings produced by the code generators for the current target. */
  generatorWarnings: string[];
  onClose: () => void;
  onFocusNode: (nodeId: string) => void;
}

const ICON: Record<Diagnostic["severity"], string> = {
  error: "✕",
  warning: "⚠",
  info: "ℹ",
};

export function ProblemsPanel({
  open,
  language,
  generatorWarnings,
  onClose,
  onFocusNode,
}: Props) {
  const nodes = useStudio((s) => s.nodes);
  const edges = useStudio((s) => s.edges);

  const diagnostics = useMemo(
    () => validateGraph(nodes, edges, language),
    [nodes, edges, language],
  );
  const counts = countProblems(diagnostics);

  if (!open) return null;

  const rows: Array<Diagnostic & { generator?: boolean }> = [
    ...diagnostics,
    ...generatorWarnings.map((message, index) => ({
      id: `generator:${index}`,
      severity: "warning" as const,
      message,
      generator: true,
    })),
  ];

  return (
    <div className="problems-panel" role="region" aria-label="Problems">
      <header className="problems-head">
        <h2>Problems</h2>
        <span className="problems-counts">
          <span className="sev-error">{counts.errors} errors</span>
          <span className="sev-warning">{counts.warnings} warnings</span>
          <span className="sev-info">{counts.infos} notes</span>
        </span>
        <button className="tb-btn" onClick={onClose}>
          Hide
        </button>
      </header>
      {rows.length === 0 ? (
        <p className="problems-ok">No problems found. The graph looks consistent.</p>
      ) : (
        <ul className="problems-list">
          {rows.map((row) => (
            <li
              key={row.id}
              className={`problems-row ${row.severity} ${row.generator ? "generator" : ""}`}
              onClick={() => row.nodeId && onFocusNode(row.nodeId)}
              title={row.nodeId ? "Show this node on the canvas" : undefined}
            >
              <span className={`problems-icon ${row.severity}`}>{ICON[row.severity]}</span>
              <span>{row.message}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
