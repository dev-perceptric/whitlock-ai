type LabelCell = { status: string; answer: string; found: boolean; note: string; stale?: boolean; manual?: boolean };

/** What a screen reader says for a cell in a review table: where it is, its answer, and anything to check. */
export function cellLabel(column: string, file: string, fileStatus: string, cell: LabelCell | undefined, comments: number): string {
  const answer = () => {
    if (fileStatus !== "ready") return fileStatus === "failed" ? "the file could not be read" : "the file is still being read";
    if (!cell) return "not filled yet";
    if (cell.status === "error") return "error, could not be read";
    return cell.found ? cell.answer : "not found";
  };
  const marks = [
    cell?.stale && "Out of date",
    cell?.manual && "Edited by hand",
    cell?.note && !cell.note.startsWith("Demo mode") && cell.note,
    comments > 0 && `${comments} open ${comments === 1 ? "comment" : "comments"}`,
  ].filter(Boolean);
  return [`${column} for ${file}: ${answer()}`, ...marks].join(". ");
}
