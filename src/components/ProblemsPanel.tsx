import { useEffect, useMemo, useRef, useState } from "react";
import { countProblems, validateGraph, type Diagnostic } from "../model/validate";
import { useStudio } from "../model/store";
import { graphContentKey } from "../model/graphKey";
import { LANGUAGE_FILES, LANGUAGE_LABELS, type LanguageId } from "../model/types";
import type { DesktopSyntaxResult } from "../electron";

interface Props {
  open: boolean;
  language: LanguageId;
  /** Warnings produced by the code generators for the current target. */
  generatorWarnings: string[];
  /** Generated code for the current target; the syntax checker uses it. */
  source: string;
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
  source,
  onClose,
  onFocusNode,
}: Props) {
  // The key changes only when the program does, so dragging a node neither
  // re-renders this panel nor re-validates the graph.
  const contentKey = useStudio((s) => graphContentKey(s.nodes, s.edges));
  const [syntax, setSyntax] = useState<DesktopSyntaxResult | null>(null);
  const [checking, setChecking] = useState(false);
  const requestSeq = useRef(0);
  const desktop = typeof window !== "undefined" ? window.studio : undefined;

  const diagnostics = useMemo(() => {
    // The badge on the toolbar already covers the closed panel.
    if (!open) return [];
    const { nodes, edges } = useStudio.getState();
    return validateGraph(nodes, edges, language);
  }, [open, language, contentKey]);

  // A previous result describes other code; discard it instead of showing a
  // misleading pass after the graph changes.
  useEffect(() => {
    requestSeq.current += 1;
    setSyntax(null);
    setChecking(false);
  }, [language, source]);

  const runSyntax = async () => {
    if (!desktop || checking || !source.trim()) return;
    const sequence = ++requestSeq.current;
    setChecking(true);
    setSyntax(null);
    try {
      const result = await desktop.checkSyntax({
        language,
        code: source,
        filename: LANGUAGE_FILES[language],
      });
      if (sequence === requestSeq.current) setSyntax(result);
    } catch (error) {
      if (sequence === requestSeq.current) {
        setSyntax({
          checked: false,
          ok: false,
          stdout: "",
          stderr: "",
          durationMs: 0,
          hint: error instanceof Error ? error.message : String(error),
        });
      }
    } finally {
      if (sequence === requestSeq.current) setChecking(false);
    }
  };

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

  const review = syntax?.mode === "review";
  const reviewIssues = review ? (syntax?.issues ?? []) : [];
  if (syntax && !syntax.checked) {
    rows.push({
      id: "syntax",
      severity: "info",
      message: `Syntax check unavailable for ${LANGUAGE_LABELS[language]}: ${syntax.hint ?? "no checker is configured"}`,
    });
  } else if (reviewIssues.length > 0) {
    // A rules review reports each violation with its rule id and line, so the
    // panel does not hide them inside one summary row or a blob of output.
    for (const [index, issue] of reviewIssues.entries()) {
      rows.push({
        id: `syntax:${index}`,
        severity: issue.severity,
        message: `${issue.rule} · line ${issue.line}: ${issue.message}`,
      });
    }
  } else if (syntax && !syntax.ok) {
    rows.push({
      id: "syntax",
      severity: "error",
      message: `${LANGUAGE_LABELS[language]} syntax check failed. See the compiler output below.`,
    });
  }

  const counts = countProblems(rows);
  // Review issues are already listed as rows, so their raw text would repeat them.
  const details = syntax && !review ? syntax.stderr.trim() || syntax.stdout.trim() : "";

  return (
    <div className="problems-panel" role="region" aria-label="Problems">
      <header className="problems-head">
        <h2>Problems</h2>
        <span className="problems-counts">
          <span className="sev-error">{counts.errors} errors</span>
          <span className="sev-warning">{counts.warnings} warnings</span>
          <span className="sev-info">{counts.infos} notes</span>
        </span>
        {desktop && (
          <button
            className="tb-btn"
            onClick={runSyntax}
            disabled={checking || !source.trim()}
            title={
              language === "rpg"
                ? "Review the generated ILE RPG against the documented language rules (there is no IBM i compiler here)"
                : `Compile or parse the generated ${LANGUAGE_LABELS[language]} without running it`
            }
          >
            {checking ? "Checking…" : language === "rpg" ? "Review rules" : "Check syntax"}
          </button>
        )}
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
      {syntax && (
        <div
          className={`problems-syntax ${syntax.checked ? (syntax.ok ? "ok" : "bad") : "note"}`}
        >
          <div className="problems-syntax-head">
            <strong>
              {!syntax.checked
                ? "Syntax check unavailable"
                : review
                  ? syntax.ok
                    ? "✓ Rules review passed"
                    : "✕ Rules review found issues"
                  : syntax.ok
                    ? "✓ Syntax check passed"
                    : "✕ Syntax check failed"}
            </strong>
            {syntax.command && <code>{syntax.command}</code>}
            <span>{syntax.durationMs ? `${syntax.durationMs} ms` : ""}</span>
          </div>
          {syntax.hint && <p>{syntax.hint}</p>}
          {details && <pre>{details}</pre>}
        </div>
      )}
    </div>
  );
}
