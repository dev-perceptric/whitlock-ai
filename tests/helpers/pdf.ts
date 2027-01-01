/** A small PDF with one line of text on each page. An empty string makes a page with no text, like a scan. */
export function pdfWith(pages: string[]): Buffer {
  const first = 4;
  const objects = [
    "<</Type/Catalog/Pages 2 0 R>>",
    `<</Type/Pages/Count ${pages.length}/Kids[${pages.map((_, i) => `${first + 2 * i} 0 R`).join(" ")}]>>`,
    "<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>",
    ...pages.flatMap((text, i) => {
      const draw = text ? `BT /F1 12 Tf 50 700 Td (${text}) Tj ET` : "";
      return [`<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Resources<</Font<</F1 3 0 R>>>>/Contents ${first + 1 + 2 * i} 0 R>>`, `<</Length ${draw.length}>>stream\n${draw}\nendstream`];
    }),
  ];
  const { out, places } = objects.reduce(
    (done, body, i) => ({ out: `${done.out}${i + 1} 0 obj\n${body}\nendobj\n`, places: [...done.places, done.out.length] }),
    { out: "%PDF-1.4\n", places: [] as number[] },
  );
  const table = places.map((at) => `${String(at).padStart(10, "0")} 00000 n \n`).join("");
  return Buffer.from(`${out}xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${table}trailer<</Size ${objects.length + 1}/Root 1 0 R>>\nstartxref\n${out.length}\n%%EOF`);
}
