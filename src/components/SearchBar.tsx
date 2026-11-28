import { useStudio } from "../model/store";
import { matchesSearch } from "../model/search";

/** Finds nodes by name, value or type and highlights them on the canvas. */
export function SearchBar() {
  const nodes = useStudio((s) => s.nodes);
  const search = useStudio((s) => s.search);
  const setSearch = useStudio((s) => s.setSearch);

  const query = search.trim();
  const count = query
    ? nodes.filter((node) => node.type !== "group" && matchesSearch(node.data, query)).length
    : 0;

  return (
    <div className="search-bar">
      <input
        className="search-input"
        value={search}
        placeholder="Search nodes by name, value or type"
        spellCheck={false}
        aria-label="Search nodes"
        title="Highlight the nodes whose name, value or type contains every word you type"
        onChange={(event) => setSearch(event.target.value)}
      />
      {query && (
        <span className={`search-count ${count ? "" : "empty"}`}>
          {count ? `${count} ${count === 1 ? "node" : "nodes"}` : "no match"}
        </span>
      )}
      {search && (
        <button
          className="search-clear"
          onClick={() => setSearch("")}
          title="Clear the search"
          aria-label="Clear the search"
        >
          ×
        </button>
      )}
    </div>
  );
}
