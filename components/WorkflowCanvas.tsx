import { FileUp, MessageSquare, Sparkles } from "lucide-react";

const COLORS = ["purple", "orange", "green", "blue"];

/** Read-only picture of a workflow: an input node, then one node per step. */
export function WorkflowCanvas({ steps }: { steps: { title: string; prompt: string }[] }) {
  return (
    <div className="canvas">
      <div className="node">
        <div className="node-head">
          <span className="node-ic blue">
            <FileUp size={14} />
          </span>
          Input
          <span className="spacer" />
          <span className="muted small" style={{ fontWeight: 400 }}>
            File or pasted text
          </span>
        </div>
        <div className="node-body">
          Output <span className="tag">input</span>
        </div>
      </div>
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
