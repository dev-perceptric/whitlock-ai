import { Archive, Files, FileUp, MessageSquare, Sparkles, Type } from "lucide-react";
import { INPUT_TYPE_LABEL, type InputType, type WorkflowInput } from "@/lib/templates";

const INPUT_ICON: Record<InputType, typeof FileUp> = { file: FileUp, files: Files, vault: Archive, text: Type };

const COLORS = ["purple", "orange", "green", "blue"];

/** Read-only picture of a workflow: one node per input, then one node per step. */
export function WorkflowCanvas({ steps, inputs }: { steps: { title: string; prompt: string }[]; inputs: WorkflowInput[] }) {
  return (
    <div className="canvas">
      {inputs.map((x, i) => {
        const Icon = INPUT_ICON[x.type];
        return (
          <div key={x.key} style={{ display: "contents" }}>
            {i > 0 && <div className="connector" />}
            <div className="node">
              <div className="node-head">
                <span className="node-ic blue">
                  <Icon size={14} />
                </span>
                <span className="ellipsis">{x.label}</span>
                <span className="spacer" />
                <span className="muted small" style={{ fontWeight: 400 }}>
                  {INPUT_TYPE_LABEL[x.type]}
                </span>
              </div>
              <div className="node-body">
                Output <span className="tag">{x.key}</span>
              </div>
            </div>
          </div>
        );
      })}
      {steps.map((s, i) => (
        <div key={i} style={{ display: "contents" }}>
          <div className="connector" />
          <div className="node">
            <div className="node-head">
              <span className={`node-ic ${COLORS[i % COLORS.length]}`}>{i === steps.length - 1 ? <Sparkles size={14} /> : <MessageSquare size={14} />}</span>
              <span className="ellipsis">{s.title}</span>
              <span className="spacer" />
              <span className="muted small" style={{ fontWeight: 400 }}>
                Step {i + 1}
              </span>
            </div>
            <div className="node-body" style={{ display: "block" }}>
              <div style={{ whiteSpace: "pre-wrap", display: "-webkit-box", WebkitLineClamp: 3, WebkitBoxOrient: "vertical", overflow: "hidden", marginBottom: 8 }}>
                {s.prompt}
              </div>
              Output <span className="tag">{i === steps.length - 1 ? "result" : `step_${i + 1}`}</span>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
