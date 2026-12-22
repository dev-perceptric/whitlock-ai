import { api } from "./client";

export type SendTarget = { id: string; url: string };

const HTTP_OK_MAX = 299;
const POLL_MS = 1000;
/** Long scans and very large files can take a while to read. */
const MAX_POLLS = 600;

/** Send a file's bytes to where the server asked for them. Returns an error, or "" when it worked. */
export function sendFile(target: SendTarget, file: File, onProgress: (p: number) => void): Promise<string> {
  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", target.url);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onload = () => resolve(xhr.status <= HTTP_OK_MAX ? "" : readError(xhr.responseText));
    xhr.onerror = () => resolve("The connection dropped. Try again.");
    xhr.send(file);
  });
}

function readError(text: string): string {
  try {
    return (JSON.parse(text) as { error?: string }).error ?? "Upload failed.";
  } catch {
    return "Upload failed.";
  }
}

/** Send a new version of a file and wait until it has been read. */
export async function sendVersion(documentId: string, file: File, onStep: (text: string) => void): Promise<void> {
  const { target } = await api<{ target: SendTarget }>(`/api/documents/${documentId}/versions`, { body: { name: file.name, size: file.size } });
  const error = await sendFile(target, file, (p) => onStep(`Sending ${Math.round(p * 100)}%`));
  if (error) throw new Error(error);
  onStep("Reading...");
  await api(`/api/uploads/items/${target.id}/done`, { body: {} });
  for (let i = 0; i < MAX_POLLS; i++) {
    const state = await api<{ status: string; error: string | null }>(`/api/uploads/items/${target.id}`);
    if (state.status === "ready") return;
    if (state.status === "failed") throw new Error(state.error ?? "This file could not be read.");
    await new Promise((r) => setTimeout(r, POLL_MS));
  }
  throw new Error("This is taking longer than usual. The new version will show up here once it has been read.");
}
