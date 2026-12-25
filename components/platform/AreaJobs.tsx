import Link from "next/link";
import { Drawing } from "@/components/Drawing";
import { DEFAULT_INPUTS, INPUT_TYPE_LABEL, TEMPLATES, type PracticeArea, type WorkflowInput } from "@/lib/templates";
import { casePath, caseOf } from "@/lib/use-cases";
import { figureFor } from "@/lib/workflow-figures";

const needs = (inputs: WorkflowInput[]) => (inputs.length ? inputs : DEFAULT_INPUTS).map((i) => ({ label: i.label, how: INPUT_TYPE_LABEL[i.type].replace(/^./, (c) => c.toLowerCase()) }));

/** The ready-made workflows for one practice area, with what each one needs and gives back. */
export function AreaJobs({ area }: { area: PracticeArea }) {
  const jobs = TEMPLATES.filter((t) => t.practiceArea === area);
  return (
    <section className="h-wrap p-jobs">
      <h2>Included workflows</h2>
      <p className="h-sub">These workflows are included with every account. Each one can be adapted to your firm’s process.</p>
      <ul className="h-jobs">
        {jobs.map((t) => {
          const page = caseOf(t.name);
          return (
          <li key={t.name}>
            <Drawing figure={figureFor(t.name)} />
            <div>
              <h3>{page ? <Link href={casePath(page.slug)}>{t.name}</Link> : t.name}</h3>
              <p>{t.description}</p>
              <dl>
                <dt>Input</dt>
                <dd>{needs(t.inputs).map((n) => <span key={n.label}>{n.label} <i>({n.how})</i></span>)}</dd>
                <dt>Output</dt>
                <dd>{t.steps.map((s) => <span key={s.title}>{s.title}</span>)}</dd>
              </dl>
            </div>
          </li>
          );
        })}
      </ul>
    </section>
  );
}
