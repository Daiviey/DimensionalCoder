import { useEffect, useMemo, useRef, useState } from "react";

export interface PaletteCommand {
  id: string;
  label: string;
  hint?: string;
  keys?: string;
  run: () => void;
}

interface Props {
  open: boolean;
  commands: PaletteCommand[];
  onClose: () => void;
}

/**
 * Ctrl+K: one searchable list of every action, sample and target, so nothing
 * in the toolbar has to be hunted for.
 */
export function CommandPalette({ open, commands, onClose }: Props) {
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setIndex(0);
    const frame = window.requestAnimationFrame(() => inputRef.current?.focus());
    return () => window.cancelAnimationFrame(frame);
  }, [open]);

  const matches = useMemo(() => {
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return commands;
    return commands.filter((command) => {
      const text = `${command.label} ${command.hint ?? ""}`.toLowerCase();
      return words.every((word) => text.includes(word));
    });
  }, [commands, query]);

  useEffect(() => {
    setIndex(0);
  }, [query]);

  if (!open) return null;

  const run = (command: PaletteCommand | undefined) => {
    if (!command) return;
    onClose();
    command.run();
  };

  const step = (delta: number) => {
    if (!matches.length) return;
    setIndex((current) => (current + delta + matches.length) % matches.length);
  };

  return (
    <div className="cmdk-backdrop" onClick={onClose}>
      <div
        className="cmdk"
        role="dialog"
        aria-label="Command palette"
        onClick={(event) => event.stopPropagation()}
      >
        <input
          ref={inputRef}
          className="cmdk-input"
          value={query}
          placeholder="Type a command, sample or target…"
          spellCheck={false}
          aria-label="Search commands"
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown") {
              event.preventDefault();
              step(1);
            } else if (event.key === "ArrowUp") {
              event.preventDefault();
              step(-1);
            } else if (event.key === "Enter") {
              event.preventDefault();
              run(matches[index]);
            } else if (event.key === "Escape") {
              event.preventDefault();
              onClose();
            }
          }}
        />
        <div className="cmdk-list" role="listbox" aria-label="Commands">
          {matches.length ? (
            matches.map((command, position) => (
              <button
                key={command.id}
                role="option"
                aria-selected={position === index}
                className={`cmdk-item ${position === index ? "active" : ""}`}
                onMouseEnter={() => setIndex(position)}
                onClick={() => run(command)}
              >
                <span className="cmdk-label">
                  {command.label}
                  {command.hint && <span className="cmdk-hint">{command.hint}</span>}
                </span>
                {command.keys && <span className="cmdk-keys">{command.keys}</span>}
              </button>
            ))
          ) : (
            <p className="cmdk-empty">Nothing matches “{query.trim()}”.</p>
          )}
        </div>
      </div>
    </div>
  );
}
