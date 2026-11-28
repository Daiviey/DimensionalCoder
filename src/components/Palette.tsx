import { useMemo, useState } from "react";
import {
  definitionsForLanguage,
  DOMAIN_COLORS,
  DOMAIN_ORDER,
} from "../model/registry";
import { LANGUAGE_LABELS, type NodeDefinition } from "../model/types";
import { useStudio } from "../model/store";

interface Props {
  onAddNode?: (definitionId: string) => void;
}

export function Palette({ onAddNode }: Props) {
  const language = useStudio((s) => s.language);
  const [query, setQuery] = useState("");
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  const languageDefs = useMemo(() => definitionsForLanguage(language), [language]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return languageDefs;
    return languageDefs.filter((d) =>
      [d.label, d.summary, d.description, d.domain, d.group]
        .join(" ")
        .toLowerCase()
        .includes(q),
    );
  }, [query, languageDefs]);

  const byDomain = useMemo(() => {
    const map = new Map<string, NodeDefinition[]>();
    for (const d of filtered) {
      if (!map.has(d.domain)) map.set(d.domain, []);
      map.get(d.domain)!.push(d);
    }
    return map;
  }, [filtered]);

  const domains = [
    ...DOMAIN_ORDER.filter((d) => byDomain.has(d)),
    ...[...byDomain.keys()].filter((d) => !DOMAIN_ORDER.includes(d)),
  ];

  const onDragStart = (e: React.DragEvent, def: NodeDefinition) => {
    e.dataTransfer.setData("application/visualcode-node", def.id);
    e.dataTransfer.effectAllowed = "move";
  };

  return (
    <aside className="palette">
      <div className="palette-head">
        <h1>DimensionalCoder</h1>
        <div className="palette-lang">
          {languageDefs.length} nodes · all compile to <strong>{LANGUAGE_LABELS[language]}</strong>
        </div>
        <input
          className="palette-search"
          placeholder="Search nodes (domain, function, use case…)"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      <div className="palette-scroll">
        {domains.length === 0 && (
          <p className="palette-empty">
            {languageDefs.length === 0
              ? `No nodes available for ${LANGUAGE_LABELS[language]}.`
              : `No nodes match “${query}”.`}
          </p>
        )}
        {domains.map((domain) => {
          const items = byDomain.get(domain)!;
          const isCollapsed = collapsed[domain] && !query;
          return (
            <section className="domain" key={domain}>
              <button
                className="domain-head"
                onClick={() => setCollapsed((c) => ({ ...c, [domain]: !c[domain] }))}
              >
                <span
                  className="domain-swatch"
                  style={{ background: DOMAIN_COLORS[domain] ?? "#64748b" }}
                />
                {domain}
                <span className="domain-count">{items.length}</span>
              </button>
              {!isCollapsed && (
                <ul className="domain-items">
                  {items.map((def) => (
                    <li key={def.id}>
                      <div
                        className="palette-item"
                        draggable
                        onDragStart={(e) => onDragStart(e, def)}
                        onClick={() => onAddNode?.(def.id)}
                        title={`${def.description}\n\nDrag onto the canvas, or click to add.`}
                      >
                        <div className="pi-top">
                          <span className="pi-label">{def.label}</span>
                          <span className="pi-group">{def.group}</span>
                        </div>
                        <p className="pi-summary">{def.summary}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          );
        })}
      </div>
    </aside>
  );
}
