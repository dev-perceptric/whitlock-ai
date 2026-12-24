import Link from "next/link";
import { areaItem, areaPath } from "@/lib/practice-areas";
import { DEFAULT_INPUTS, INPUT_TYPE_LABEL, TEMPLATES } from "@/lib/templates";
import type { UseItem } from "@/lib/use-cases";

/** A step's instructions as people read them: without the slots that files go into, and with other answers named. */
function plain(prompt: string, inputs: { key: string; label: string }[]) {
  const named = (key: string) => inputs.find((i) => i.key === key)?.label ?? "your file";
  return prompt
    .replace(/\n\n[^\n]*:\n\{\{\w+\}\}/g, "")
    .replace(/\{\{(\w+)\}\}/g, (_, key: string) => `[${named(key)}]`)
    .replace(/"([^"]*)"/g, "“$1”")
    .replace(/(\w)'(\w)/g, "$1’$2");
}

/** The real steps of the workflow behind a use-case page. */
export function CaseSteps({ item }: { item: UseItem }) {
  const workflow = TEMPLATES.find((t) => t.name === item.workflow);
  const area = areaItem(item.area);
  if (!workflow || !area) return null;
  const inputs = workflow.inputs.length ? workflow.inputs : DEFAULT_INPUTS;
  return (
    <section className="h-wrap c-steps">
      <h2>What Whitlock is asked to do</h2>
      <p className="h-sub">These are the real steps in the “{workflow.name}” workflow, which comes with every new account. You can change any of them.</p>
      <ol>
        <li>
          <i>You</i>
          <div><h3>Add your {inputs.length > 1 ? "file and details" : "file"}</h3><p>{inputs.map((i) => <span key={i.key}><b>{i.label}</b> {INPUT_TYPE_LABEL[i.type]}</span>)}</p></div>
        </li>
        {workflow.steps.map((s, n) => <li key={s.title}><i>{n + 1}</i><div><h3>{s.title}</h3><blockquote>{plain(s.prompt, inputs)}</blockquote></div></li>)}
      </ol>
      <p className="h-sub">See the other workflows for <Link href={areaPath(area.slug)}>{area.name.toLowerCase()} work</Link>.</p>
    </section>
  );
}
