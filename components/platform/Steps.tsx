type Step = { title: string; text: string };

/** The job in three numbered cards, on a pale band. */
export function Steps({ title, steps }: { title: string; steps: Step[] }) {
  return (
    <section className="w-band w-how">
      <div className="h-wrap">
        <p className="w-tag">How it works</p>
        <h2>{title}</h2>
        <ol>
          {steps.map((s, i) => <li key={s.title}><i aria-hidden="true">0{i + 1}</i><h3>{s.title}</h3><p>{s.text}</p></li>)}
        </ol>
      </div>
    </section>
  );
}
