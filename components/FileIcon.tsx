import { Folder } from "lucide-react";

export function FileIcon({ name }: { name: string }) {
  const ext = (name.split(".").pop() ?? "").toLowerCase();
  const kind = ext === "pdf" ? "pdf" : ext === "docx" ? "docx" : ext === "md" ? "md" : "txt";
  return <span className={`ficon ${kind}`}>{kind === "docx" ? "DOC" : kind.toUpperCase()}</span>;
}

export function FolderIcon() {
  return <Folder size={19} className="ficon-folder" fill="#dbe3ea" />;
}
