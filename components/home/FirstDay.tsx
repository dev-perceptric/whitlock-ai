import { Photo } from "./Photo";
import office from "./photos/office.webp";

const STEPS = [
  { title: "Open the sample files", text: "Your account starts with three made-up contracts and a finished review table, so you can look around before you add anything." },
  { title: "Add a matter of your own", text: "Drop in PDFs, Word files, spreadsheets, slides or saved emails. A whole folder works too." },
  { title: "Ask, then check", text: "Type a question the way you’d ask a colleague. Each source number opens the page, so checking takes a click." },
  { title: "Take the work with you", text: "Download drafts as Word files and tables as spreadsheets, or keep working in Word and Outlook." },
];

/** What happens after someone signs up. */
export function FirstDay() {
  return (
    <section className="h-wrap h-day">
      <Photo src={office} alt="Four colleagues talking around a low table in a bright office" />
      <div>
        <h2>What your first day looks like</h2>
        <ol>
          {STEPS.map((s) => (
            <li key={s.title}>
              <h3>{s.title}</h3>
              <p>{s.text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
