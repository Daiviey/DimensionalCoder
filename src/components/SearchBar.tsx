import { useMemo, useState } from "react";
import { useStudio } from "../model/store";
import { graphContentKey } from "../model/graphKey";
import { matchesSearch } from "../model/search";

/** Finds nodes by name, value or type, and replaces text inside node fields. */
export function SearchBar({ onCommands }: { onCommands?: () => void }) {
  const contentKey = useStudio((s) => graphContentKey(s.nodes, s.edges));
  const search = useStudio((s) => s.search);
  const setSearch = useStudio((s) => s.setSearch);
  const replaceInNodeText = useStudio((s) => s.replaceInNodeText);

  const [replaceOpen, setReplaceOpen] = useState(false);
  const [replacement, setReplacement] = useState("");
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [replaced, setReplaced] = useState<number | null>(null);

  const query = search.trim();
  // Rescanned only when the query or the graph's content changes, not on drag.
  const count = useMemo(() => {
    if (!query) return 0;
    const { nodes } = useStudio.getState();
    return nodes.filter((node) => node.type !== "group" && matchesSearch(node.data, query)).length;
  }, [query, contentKey]);

  const applyReplace = () => {
    setReplaced(replaceInNodeText(query, replacement, caseSensitive));
  };

  return (
    <div className={`search-bar ${replaceOpen ? "replace-open" : ""}`}>
      <input
        className="search-input"
        value={search}
        placeholder="Search nodes by name, value or type"
        spellCheck={false}
        aria-label="Search nodes"
        title="Highlight the nodes whose name, value or type contains every word you type"
        onChange={(event) => {
          setSearch(event.target.value);
          setReplaced(null);
        }}
      />
      {query && (
        <span className={`search-count ${count ? "" : "empty"}`}>
          {count ? `${count} ${count === 1 ? "node" : "nodes"}` : "no match"}
        </span>
      )}
      {search && (
        <button
          className="search-clear"
          onClick={() => {
            setSearch("");
            setReplaced(null);
          }}
          title="Clear the search"
          aria-label="Clear the search"
        >
          ×
        </button>
      )}
      <button
        className={`search-tool ${replaceOpen ? "active" : ""}`}
        onClick={() => setReplaceOpen((open) => !open)}
        title="Find and replace text inside node values, names and comments"
        aria-label="Find and replace"
        aria-expanded={replaceOpen}
      >
        ⇄
      </button>
      {onCommands && (
        <button
          className="search-tool"
          onClick={onCommands}
          title="Command palette (Ctrl+K) — every action, sample and target in one list"
          aria-label="Command palette"
        >
          ⌘K
        </button>
      )}

      {replaceOpen && (
        <div className="search-replace">
          <input
            className="search-input"
            value={replacement}
            placeholder="Replace with"
            spellCheck={false}
            aria-label="Replacement text"
            onChange={(event) => {
              setReplacement(event.target.value);
              setReplaced(null);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") applyReplace();
            }}
          />
          <label className="search-case" title="Match case">
            <input
              type="checkbox"
              checked={caseSensitive}
              onChange={(event) => {
                setCaseSensitive(event.target.checked);
                setReplaced(null);
              }}
            />
            Aa
          </label>
          <button className="tb-btn" disabled={!query} onClick={applyReplace}>
            Replace all
          </button>
          {replaced !== null && (
            <span className="search-count">
              {replaced ? `${replaced} replaced` : "no match"}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
