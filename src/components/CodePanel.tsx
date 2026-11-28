import { useEffect, useState } from "react";
import {
  LANGUAGE_FILES,
  LANGUAGE_LABELS,
  LANGUAGE_NOTES,
  type LanguageId,
} from "../model/types";
import { downloadText } from "../model/io";
import type { GenerateResult } from "../codegen/types";
import type { DesktopRunResult } from "../electron";

interface Props {
  open: boolean;
  language: LanguageId;
  results: Record<LanguageId, GenerateResult>;
  onClose: () => void;
}

const LANGUAGES = Object.keys(LANGUAGE_LABELS) as LanguageId[];

const formatDuration = (ms: number) =>
  ms >= 1000 ? `${(ms / 1000).toFixed(2)} s` : `${ms} ms`;

export function CodePanel({ open, language, results, onClose }: Props) {
  const [active, setActive] = useState<LanguageId>(language);
  const [copied, setCopied] = useState(false);
  const [run, setRun] = useState<DesktopRunResult | null>(null);
  const [running, setRunning] = useState(false);
  const [saved, setSaved] = useState(false);

  const desktop = typeof window !== "undefined" ? window.studio : undefined;

  useEffect(() => {
    setActive(language);
  }, [language]);

  useEffect(() => {
    // A result belongs to the code it ran; drop it when the user switches target.
    setRun(null);
  }, [active]);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1400);
    return () => window.clearTimeout(timer);
  }, [copied]);

  useEffect(() => {
    if (!saved) return;
    const timer = window.setTimeout(() => setSaved(false), 1400);
    return () => window.clearTimeout(timer);
  }, [saved]);

  if (!open) return null;

  const result = results[active] ?? { code: "", warnings: [] };
  const filename = LANGUAGE_FILES[active];

  const copy = () => {
    navigator.clipboard?.writeText(result.code);
    setCopied(true);
  };

  const downloadAll = () => {
    const bundle = LANGUAGES.map((id) => {
      const r = results[id];
      const header = `/* ===== ${LANGUAGE_LABELS[id]} — ${LANGUAGE_FILES[id]} ===== */`;
      const warnings = r.warnings.length
        ? `\n/* warnings:\n${r.warnings.map((w) => ` * ${w}`).join("\n")}\n */`
        : "";
      return `${header}${warnings}\n\n${r.code}`;
    }).join("\n\n");
    downloadText("dimensional-coder-targets.txt", bundle);
  };

  const saveCode = async () => {
    if (!window.studio) {
      downloadText(filename, result.code);
      setSaved(true);
      return;
    }
    const response = await window.studio.saveFile({
      title: `Save ${LANGUAGE_LABELS[active]} source`,
      filename,
      content: result.code,
      filters: [
        { name: "Source", extensions: [filename.split(".").pop() ?? "txt"] },
        { name: "All files", extensions: ["*"] },
      ],
    });
    if (!response.canceled) setSaved(true);
  };

  const runCode = async () => {
    if (!desktop || running) return;
    setRunning(true);
    setRun(null);
    try {
      const response = await desktop.run({ language: active, code: result.code, filename });
      setRun(response);
    } catch (error) {
      setRun({
        ok: false,
        stdout: "",
        stderr: error instanceof Error ? error.message : String(error),
        durationMs: 0,
      });
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="code-overlay" onMouseDown={onClose}>
      <div className="code-panel" onMouseDown={(e) => e.stopPropagation()}>
        <div className="code-head">
          <div>
            <h2>Generated code</h2>
            <span className="code-file">
              {LANGUAGE_LABELS[active]} · {filename}
            </span>
          </div>
          <div className="code-actions">
            <button className="tb-btn" onClick={copy}>
              {copied ? "Copied" : "Copy"}
            </button>
            <button className="tb-btn" onClick={saveCode} title="Write this file to disk">
              {saved ? "Saved" : window.studio ? "Save file" : "Download"}
            </button>
            <button className="tb-btn" onClick={downloadAll} title="One text file with every target">
              Export all
            </button>
            {desktop && (
              <button
                className="tb-btn primary"
                onClick={runCode}
                disabled={running || !result.code.trim()}
                title="Compile and run this program in a temporary folder"
              >
                {running ? "Running…" : "Run"}
              </button>
            )}
            <button className="tb-btn" onClick={onClose}>
              Close
            </button>
          </div>
        </div>

        <div className="code-tabs" role="tablist">
          {LANGUAGES.map((id) => {
            const warnings = results[id]?.warnings.length ?? 0;
            return (
              <button
                key={id}
                role="tab"
                aria-selected={id === active}
                className={`code-tab ${id === active ? "active" : ""}`}
                onClick={() => setActive(id)}
              >
                {LANGUAGE_LABELS[id]}
                {warnings > 0 && <span className="code-tab-badge">{warnings}</span>}
              </button>
            );
          })}
        </div>

        <p className="code-note">{LANGUAGE_NOTES[active]}</p>

        {result.warnings.length > 0 && (
          <div className="code-warnings">
            {result.warnings.map((w, i) => (
              <div key={i}>⚠ {w}</div>
            ))}
          </div>
        )}

        {run && (
          <div className={`code-run ${run.ok ? "ok" : "bad"}`}>
            <div className="code-run-head">
              <strong>{run.ok ? "✓ Program finished" : "✕ Program failed"}</strong>
              {run.command && <code>{run.command}</code>}
              <span>
                exit {run.exitCode ?? "—"} · {formatDuration(run.durationMs)}
                {run.timedOut ? " · timed out" : ""}
              </span>
            </div>
            {run.hint && <p className="code-run-hint">{run.hint}</p>}
            {run.stdout && <pre className="code-run-out">{run.stdout}</pre>}
            {run.stderr && <pre className="code-run-err">{run.stderr}</pre>}
          </div>
        )}

        <pre className="code-block">
          <code>{result.code}</code>
        </pre>
      </div>
    </div>
  );
}
