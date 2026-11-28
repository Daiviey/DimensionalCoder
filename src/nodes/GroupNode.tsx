import { memo } from "react";
import type { NodeProps } from "@xyflow/react";
import type { BlueprintNode as BlueprintNodeType } from "../model/types";
import { useStudio } from "../model/store";

function GroupNodeInner({ id, data, selected }: NodeProps<BlueprintNodeType>) {
  const update = useStudio((s) => s.updateNodeData);
  const ungroup = useStudio((s) => s.ungroup);

  return (
    <div className={`bp-group ${selected ? "selected" : ""}`}>
      <div className="bp-group-head">
        <input
          className="bp-group-title"
          value={String(data.label ?? "Group")}
          onChange={(e) => update(id, { label: e.target.value })}
          onMouseDown={(e) => e.stopPropagation()}
          aria-label="Group name"
        />
        <button
          className="bp-group-btn"
          onClick={(e) => {
            e.stopPropagation();
            ungroup(id);
          }}
          title="Unpack this group back onto the canvas"
        >
          Ungroup
        </button>
      </div>
    </div>
  );
}

export const GroupNode = memo(GroupNodeInner);
