import { useEffect, useState } from "react";
import { generateCode } from "../codegen";
import { useStudio } from "../model/store";
import { LANGUAGE_FILES, LANGUAGE_LABELS, type LanguageId } from "../model/types";

export interface SourceApplyResult {
  ok: boolean;
  message: string;
  warnings: string[];
}

interface Props {
  open: boolean;
  language: LanguageId;
  onClose: () => void;
  /** Turn the typed source into a graph; resolves with what happened. */
  onApply: (text: string) => Promise<SourceApplyResult>;
}

/** Targets the importer can rebuild a graph from. */
const IMPORTABLE: LanguageId[] = [
  "python",
  "cpp",
  "csharp",
  "go",
  "rust",
  "java",
  "javascript",
  "typescript",
  "php",
  "ruby",
  "dart",
  "powershell",
  "bash",
  "swift",
  "pascal",
  "c",
  "cilk",
  "zig",
  "lisp",
  "lua",
  "perl",
  "sql",
  "hlsl",
  "css",
  "rpg",
  "lean",
  "julia",
  "asm",
];

const canImport = (language: LanguageId) => IMPORTABLE.includes(language);

const draftKey = (language: LanguageId) => `dimensional-coder-draft-${language}`;

function readDraft(language: LanguageId): string {
  try {
    return localStorage.getItem(draftKey(language)) ?? "";
  } catch {
    return "";
  }
}

/**
 * A plain source editor beside the canvas: type the program in the selected
 * target, then **Refresh graph** to rebuild the canvas from it. The reverse of
 * the Preview panel, for people who think in code first.
 */
export function SourcePanel({ open, language, onClose, onApply }: Props) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<SourceApplyResult | null>(null);
  const importable = canImport(language);

  // Each target keeps its own draft, so switching Target while writing Python
  // does not replace the editor with an empty Go buffer.
  useEffect(() => {
    if (!open) return;
    setText(readDraft(language));
    setResult(null);
  }, [open, language]);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(draftKey(language), text);
      } catch {
        // The draft is a convenience; the canvas is the real document.
      }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [open, language, text]);

  if (!open) return null;

  const label = LANGUAGE_LABELS[language];
  const filename = LANGUAGE_FILES[language];

  const refresh = async () => {
    if (!importable || busy) return;
    setBusy(true);
    try {
      setResult(await onApply(text));
    } finally {
      setBusy(false);
    }
  };

  /** Tab indents inside the editor instead of moving focus out of it. */
  const onKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Tab") {
      event.preventDefault();
      const area = event.currentTarget;
      const start = area.selectionStart;
      const end = area.selectionEnd;
      const next = `${text.slice(0, start)}  ${text.slice(end)}`;
      setText(next);
      window.requestAnimationFrame(() => {
        area.selectionStart = start + 2;
        area.selectionEnd = start + 2;
      });
    }
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
      event.preventDefault();
      void refresh();
    }
  };

  return (
    <aside className="preview-panel source-panel" aria-label={`${label} code editor`}>
      <header className="preview-head">
        <div>
          <h2>Type code</h2>
          <span className="preview-file">
            {label} · {filename}
          </span>
        </div>
        <button
          className="tb-btn"
          onClick={onClose}
          title="Hide the code editor"
          aria-label="Hide the code editor"
        >
          ×
        </button>
      </header>

      <div className="source-hint">
        {importable
          ? "Write the program here, then press Refresh graph to rebuild the canvas from it."
          : `${label} is an output-only target — switch Target to Python, C++, C#, Go, Rust, Java or SQL to rebuild a graph from code.`}
      </div>

      <textarea
        className="source-editor"
        value={text}
        spellCheck={false}
        wrap="off"
        placeholder={
          importable
            ? "for n in range(1, 4):\n    print(n)\n"
            : "This target cannot be read back into a graph."
        }
        aria-label={`${label} source code`}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={onKeyDown}
      />

      <div className="source-actions">
        <button
          className="tb-btn primary"
          disabled={!importable || busy || !text.trim()}
          onClick={() => void refresh()}
          title="Parse this code and replace the canvas with the graph it describes (Ctrl+Enter)"
        >
          {busy ? "Reading…" : "Refresh graph"}
        </button>
        <button
          className="tb-btn"
          onClick={() => {
            // Read the canvas now, rather than subscribing to it: the editor
            // should not re-render on every node drag.
            const state = useStudio.getState();
            setText(generateCode(language, state.nodes, state.edges).code);
          }}
          title="Fill the editor with the current graph's generated code, as a starting point"
        >
          Use graph's code
        </button>
        <button
          className="tb-btn"
          onClick={() => {
            setText("");
            setResult(null);
          }}
          title="Clear the editor"
        >
          Clear
        </button>
      </div>

      {result && (
        <div className={`source-status ${result.ok ? "ok" : "error"}`}>
          <p>{result.message}</p>
          {result.warnings.length > 0 && (
            <ul className="source-warnings">
              {result.warnings.map((warning, index) => (
                <li key={index}>{warning}</li>
              ))}
            </ul>
          )}
        </div>
      )}
    </aside>
  );
}
