import { toCsv } from "@/lib/review";
import { QUESTIONNAIRE } from "@/lib/trust";

/** Answers to common security questionnaire questions, as a spreadsheet anyone can download. */
export async function GET(): Promise<Response> {
  const csv = "\uFEFF" + toCsv([["Area", "Question", "Answer"], ...QUESTIONNAIRE]);
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="Whitlock-security-questionnaire.csv"',
      "Cache-Control": "public, max-age=3600",
    },
  });
}
