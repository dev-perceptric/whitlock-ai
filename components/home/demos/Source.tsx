import { FileText } from "lucide-react";

export type Quote = { file: string; page: number | string; before?: string; quote: string; after?: string };

/** The page behind an answer, with the words highlighted. */
export function Source({ file, page, before, quote, after }: Quote) {
  return (
    <div className="s-page" key={`${file}-${page}-${quote}`}>
      <span><FileText size={14} aria-hidden /> <b>{file}</b> page {page}</span>
      <p>{before} <mark>{quote}</mark> {after}</p>
    </div>
  );
}
