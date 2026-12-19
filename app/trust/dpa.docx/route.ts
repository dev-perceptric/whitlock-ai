import { DOCX_MIME, markdownToDocx } from "@/lib/docx";
import { DPA_MARKDOWN } from "@/lib/trust";

/** The data processing agreement template, as a Word file anyone can download. */
export async function GET(): Promise<Response> {
  const data = await markdownToDocx(DPA_MARKDOWN, "Whitlock Data Processing Agreement");
  return new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": DOCX_MIME,
      "Content-Disposition": 'attachment; filename="Whitlock-DPA.docx"',
      "Cache-Control": "public, max-age=3600",
    },
  });
}
