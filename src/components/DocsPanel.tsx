import { useEffect, useMemo, useState } from "react";
import { categoriesFor, docsFor } from "../docs/api";
import { LANGUAGE_OVERVIEWS } from "../docs/overview";
import { LANGUAGE_LABELS, type LanguageId } from "../model/types";

interface Props {
  open: boolean;
  language: LanguageId;
  onClose: () => void;
}

const LANGUAGES = Object.keys(LANGUAGE_LABELS) as LanguageId[];

export function DocsPanel({ open, language, onClose }: Props) {
  const [active, setActive] = useState<LanguageId>(language);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string | null>(null);

  useEffect(() => {
    setActive(language);
  }, [language]);

  useEffect(() => {
    setCategory(null);
    setQuery("");
  }, [active]);

  const entries = useMemo(() => (open ? docsFor(active) : []), [open, active]);
  const categories = useMemo(() => (open ? categoriesFor(active) : []), [open, active]);
  const overview = LANGUAGE_OVERVIEWS[active];

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return entries.filter((entry) => {
      if (category && entry.category !== category) return false;
      if (!needle) return true;
      return [entry.name, entry.signature, entry.summary, entry.category, ...(entry.notes ?? [])]
        .join(" ")
        .toLowerCase()
        .includes(needle);
    });
  }, [entries, category, query]);

  if (!open) return null;

  return (
    <div className="code-overlay" onMouseDown={onClose}>
      <div className="docs-panel" onMouseDown={(e) => e.stopPropagation()}>
        <div className="code-head">
          <div>
            <h2>API reference</h2>
            <span className="code-file">
              {LANGUAGE_LABELS[active]} · {entries.length} entries · syntax, built-in nodes and library imports
            </span>
          </div>
          <div className="code-actions">
            <button className="tb-btn" onClick={onClose}>
              Close
            </button>
          </div>
        </div>

        <div className="code-tabs" role="tablist">
          {LANGUAGES.map((id) => (
            <button
              key={id}
              role="tab"
              aria-selected={id === active}
              className={`code-tab ${id === active ? "active" : ""}`}
              onClick={() => setActive(id)}
            >
              {LANGUAGE_LABELS[id]}
            </button>
          ))}
        </div>

        <div className="docs-toolbar">
          <input
            className="palette-search docs-search"
            placeholder="Search the reference — function, method, keyword…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <div className="docs-filters">
            <button
              className={`docs-chip ${category === null ? "active" : ""}`}
              onClick={() => setCategory(null)}
            >
              All
            </button>
            {categories.map((item) => (
              <button
                key={item}
                className={`docs-chip ${category === item ? "active" : ""}`}
                onClick={() => setCategory(item)}
              >
                {item}
              </button>
            ))}
          </div>
        </div>

        <div className="docs-body">
          {!query.trim() && category === null && (
            <section className="docs-overview">
              <header className="doc-head">
                <h3>{LANGUAGE_LABELS[active]}</h3>
                <span className="doc-category">Overview</span>
              </header>
              <p className="docs-overview-tagline">{overview.tagline}</p>
              <ul className="docs-overview-facts">
                <li>
                  <strong>Used for</strong>
                  <span>{overview.use}</span>
                </li>
                <li>
                  <strong>In this target</strong>
                  <span>{overview.target}</span>
                </li>
              </ul>
            </section>
          )}
          {filtered.length === 0 && (
            <p className="palette-empty">Nothing matches “{query}” in this section.</p>
          )}
          {filtered.map((entry, index) => (
            <article className="doc-entry" key={`${entry.category}-${entry.name}-${index}`}>
              <header className="doc-head">
                <h3>{entry.name}</h3>
                <span className="doc-category">{entry.category}</span>
              </header>
              <code className="doc-signature">{entry.signature}</code>
              <p className="doc-summary">{entry.summary}</p>
              {entry.example ? (
                <pre className="doc-example">{entry.example}</pre>
              ) : (
                <p className="doc-unavailable">Not available in this target.</p>
              )}
              {entry.notes && entry.notes.length > 0 && (
                <ul className="doc-notes">
                  {entry.notes.map((note, noteIndex) => (
                    <li key={noteIndex}>{note}</li>
                  ))}
                </ul>
              )}
            </article>
          ))}
        </div>
      </div>
    </div>
  );
}
