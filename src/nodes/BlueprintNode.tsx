import { memo } from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import type { BlueprintNode as BlueprintNodeType } from "../model/types";
import { H } from "../model/types";
import { getDefinition, DOMAIN_COLORS } from "../model/registry";
import { libraryImport, libraryOptions } from "../model/libraries";
import { useStudio } from "../model/store";
import { matchesSearch } from "../model/search";
import { nodeCode } from "../model/nodeCode";
import { fieldPlaceholder, operatorLabel } from "../model/languageSyntax";
import { LANGUAGE_LABELS, type FieldOption } from "../model/types";

const OP_OPTIONS: Record<string, string[]> = {
  Math: ["+", "-", "*", "/", "%"],
  Logic: ["==", "!=", "<", "<=", ">", ">=", "and", "or"],
  Strings: ["+"],
};

function Field({
  label,
  value,
  onChange,
  options,
  placeholder,
  width = "100%",
  rows,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options?: (string | FieldOption)[];
  placeholder?: string;
  width?: string;
  rows?: number;
}) {
  // A canonical value can be shown with the target's spelling: the select still
  // stores `and` or `!=`, while C++ displays `&&` and SQL displays `<>`.
  const choices = options?.map((option) =>
    typeof option === "string" ? { value: option, label: option } : option,
  );
  return (
    <label className="nf" style={{ width }}>
      <span className="nf-label">{label}</span>
      {choices ? (
        <select className="nf-input" value={value} onChange={(e) => onChange(e.target.value)}>
          {choices.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      ) : rows ? (
        // A multi-line field is where a Raw Code node shows and edits its source.
        <textarea
          className="nf-input nf-code"
          rows={rows}
          placeholder={placeholder}
          spellCheck={false}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      ) : (
        <input
          className="nf-input"
          placeholder={placeholder}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </label>
  );
}

function BlueprintNodeInner({ id, data, selected }: NodeProps<BlueprintNodeType>) {
  const def = getDefinition(data.definitionId);
  const update = useStudio((s) => s.updateNodeData);
  const search = useStudio((s) => s.search);
  const language = useStudio((s) => s.language);
  if (!def) return null;
  const importLibrary = def.id === "flow.import" ? String(data.library ?? "") : "";
  const importText =
    def.id === "flow.import" && importLibrary
      ? libraryImport(language, importLibrary)
      : undefined;
  const hit = matchesSearch(data, search);
  // The tooltip ends with the code this node writes, so the reader sees the
  // structure as well as the prose.
  const snippet = nodeCode(def, language, data);

  const color = DOMAIN_COLORS[def.domain] ?? "#64748b";
  const set = (patch: Record<string, string>) => update(id, patch);

  const dataInputs = def.inputs;
  const dataOutputs = def.outputs;

  // Every statement except Start is entered through its flow pin; Return ends
  // a function so it has an input pin but no output pin.
  const hasExecIn = !!def.isStatement && def.kind !== "start";
  const execOutHandles: { id: string; label: string }[] =
    def.kind === "if"
      ? [
          { id: H.execOutThen, label: "Then" },
          { id: H.execOutElse, label: "Else" },
        ]
      : def.kind === "switch"
        ? [
            { id: H.execOutCase0, label: "Case 1" },
            { id: H.execOutCase1, label: "Case 2" },
            { id: H.execOutCase2, label: "Case 3" },
            { id: H.execOutDefault, label: "Default" },
            { id: H.execOut, label: "After" },
          ]
        : def.kind === "while" || def.kind === "with" || def.kind === "foreach"
        ? [
            { id: H.execOutBody, label: "Body" },
            { id: H.execOut, label: "After" },
          ]
        : def.kind === "try"
          ? [
              { id: H.execOutBody, label: "Body" },
              { id: H.execOutCatch, label: "Catch" },
              { id: H.execOutFinally, label: "Finally" },
              { id: H.execOut, label: "After" },
            ]
        : def.isStatement && def.kind !== "return" && def.kind !== "exit"
          ? [{ id: H.execOut, label: "" }]
          : [];

  const currentOp = String(data.op ?? "+");
  const baseOps =
    def.kind === "unary"
      ? def.id === "logic.not"
        ? ["not"]
        : ["-"]
      : OP_OPTIONS[def.domain] ?? [];
  const opOptions = baseOps.includes(currentOp) ? baseOps : [currentOp, ...baseOps];
  const opChoices = opOptions.map((op) => ({ value: op, label: operatorLabel(language, op) }));

  return (
    <div
      className={`bp-node ${selected ? "selected" : ""} ${hit ? "search-hit" : ""}`}
      style={{ ["--accent" as string]: color }}
    >
      <div className="bp-tip" role="tooltip">
        <strong>{def.label}</strong>
        <em>
          {def.domain} › {def.group}
        </em>
        <p>{def.description}</p>
        {snippet && (
          <pre className="bp-tip-code">
            <span className="bp-tip-code-lang">{LANGUAGE_LABELS[snippet.language]}</span>
            <code>{snippet.text}</code>
          </pre>
        )}
      </div>

      <div className="bp-header">
        <span className="bp-dot" />
        {data.label || def.label}
      </div>

      {hasExecIn && (
        <Handle
          type="target"
          position={Position.Top}
          id={H.execIn}
          className="bp-handle exec"
          title="Flow in"
        />
      )}

      <div className="bp-body">
        {dataInputs.length > 0 && (
          <div className="bp-col">
            {dataInputs.map((p) => (
              <div className="bp-port-row" key={p.id}>
                <Handle
                  type="target"
                  position={Position.Left}
                  id={H.dataIn(p.id)}
                  className="bp-handle data"
                  title={`${p.label} · ${p.type}`}
                />
                <span className="bp-port-label">{p.label}</span>
              </div>
            ))}
          </div>
        )}

        <div className="bp-fields">
          {def.kind === "literal" && def.id !== "list.literal" && def.id !== "lit.object" && (
            def.id === "lit.boolean" ? (
              <Field
                label="Value"
                value={String(data.value ?? "true")}
                options={["true", "false"]}
                onChange={(v) => set({ value: v })}
              />
            ) : (
              <Field label="Value" value={String(data.value ?? "")} onChange={(v) => set({ value: v })} />
            )
          )}
          {def.id === "list.literal" && (
            <Field label="Items" value={String(data.value ?? "")} onChange={(v) => set({ value: v })} />
          )}
          {(def.kind === "declare" || def.kind === "assign" || def.kind === "variable") && (
            <Field label="Name" value={String(data.varName ?? "")} onChange={(v) => set({ varName: v })} />
          )}
          {def.kind === "func" && (
            <Field
              label="Name"
              value={String(data.varName ?? "")}
              onChange={(v) => set({ varName: v })}
            />
          )}
          {(def.kind === "binary" || def.kind === "unary") && (
            <Field
              label="Op"
              width="70px"
              value={currentOp}
              options={opChoices}
              onChange={(v) => set({ op: v })}
            />
          )}
          {def.kind === "call" && def.id !== "call.len" && (
            <Field label="Function" value={String(data.fnName ?? "")} onChange={(v) => set({ fnName: v })} />
          )}
          {def.kind === "comment" && (
            <Field label="Text" value={String(data.text ?? "")} onChange={(v) => set({ text: v })} />
          )}
          {def.fields?.map((field) => {
            const isLibrary = def.id === "flow.import" && field.libraryOptions;
            const isImportText = def.id === "flow.import" && field.id === "text";
            // A selected library shows its line for the current target. Editing
            // that line turns the node back into a custom statement, so the
            // picker never overwrites text the user typed.
            const value =
              isImportText && importText
                ? importText
                : String(data[field.id] ?? "");
            return (
              <Field
                key={field.id}
                label={field.label}
                width={field.width}
                rows={field.rows}
                options={
                  isLibrary
                    ? libraryOptions(language, importLibrary)
                    : field.options
                }
                placeholder={fieldPlaceholder(def.id, field.id, language)}
                value={value}
                onChange={(v) => {
                  if (isLibrary) {
                    const line = libraryImport(language, v);
                    set(line ? { library: v, text: line } : { library: "" });
                    return;
                  }
                  if (isImportText && importLibrary) {
                    set({ text: v, library: "" });
                    return;
                  }
                  set({ [field.id]: v });
                }}
              />
            );
          })}
        </div>

        {dataOutputs.length > 0 && (
          <div className="bp-col outputs">
            {dataOutputs.map((p) => (
              <div className="bp-port-row" key={p.id}>
                <span className="bp-port-label">{p.label}</span>
                <Handle
                  type="source"
                  position={Position.Right}
                  id={H.dataOut(p.id)}
                  className="bp-handle data"
                  title={`${p.label} · ${p.type}`}
                />
              </div>
            ))}
          </div>
        )}
      </div>

      {execOutHandles.length > 0 && (
        <div className="bp-exec-out">
          {execOutHandles.map((h, i) => (
            <Handle
              key={h.id}
              type="source"
              position={Position.Bottom}
              id={h.id}
              className="bp-handle exec"
              title={`Flow out${h.label ? `: ${h.label}` : ""}`}
              style={{
                left: `${((i + 0.5) / execOutHandles.length) * 100}%`,
              }}
            />
          ))}
          {execOutHandles.some((h) => h.label) && (
            <div className="bp-exec-labels">
              {execOutHandles.map((h) => (
                <span key={h.id}>{h.label}</span>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export const BlueprintNode = memo(BlueprintNodeInner);
