// What Whitlock does comes from lib/platform.ts and docs/SECURITY.md. The other column describes general chatbots as a
// group, so it says only what holds for most of them.
const ROWS = [
  { name: "Sources", us: "Chat answers link to the passage in your files, with the words marked.", them: "Answers often draw on general knowledge. Links to sources vary by tool and by question." },
  { name: "Many documents", us: "One table answers up to 20 questions for every file, with quotes and pages.", them: "Files are usually discussed in one conversation, without a row and a quote for each." },
  { name: "Your standards", us: "Contracts are checked against your firm’s playbook, with tracked changes in Word.", them: "Standards usually have to be added to each project or conversation." },
  { name: "Access", us: "An ethical wall can close a matter to anyone, including administrators.", them: "Access is usually managed by workspace, and options depend on the plan." },
  { name: "Your content", us: "Your files and questions are not used to train AI models, on any plan.", them: "Training terms depend on the provider, the plan and the settings." },
];

const US = "Whitlock";
const THEM = "A general chatbot";

/** Whitlock beside the tool most lawyers have already tried. */
export function Versus() {
  return (
    <section className="w-band w-versus">
      <div className="h-wrap">
        <p className="w-tag">Why Whitlock</p>
        <h2>Whitlock and a general chatbot.</h2>
        <table>
          <thead><tr><td /><th scope="col">{US}</th><th scope="col">{THEM}</th></tr></thead>
          <tbody>
            {ROWS.map((r) => <tr key={r.name}><th scope="row">{r.name}</th><td data-by={US}>{r.us}</td><td data-by={THEM}>{r.them}</td></tr>)}
          </tbody>
        </table>
        <p className="w-note">General chatbots are useful for everyday writing and research. Whitlock is designed for work on a client’s files.</p>
      </div>
    </section>
  );
}
