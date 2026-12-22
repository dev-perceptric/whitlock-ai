import { Folder } from "lucide-react";

const LABEL: Record<string, string> = { docx: "DOC", xlsx: "XLS", pptx: "PPT" };

export function FileIcon({ name }: { name: string }) {
  const ext = (name.split(".").pop() ?? "").toLowerCase();
  const kind = ext === "pdf" ? "pdf" : ext === "docx" ? "docx" : ext === "xlsx" ? "xlsx" : ext === "pptx" ? "pptx" : ext === "md" ? "md" : "txt";
  return <span className={`ficon ${kind}`}>{LABEL[kind] ?? kind.toUpperCase()}</span>;
}

export function FolderIcon() {
  return <Folder size={19} className="ficon-folder" fill="#dbe3ea" />;
}
