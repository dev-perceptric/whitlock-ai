// Browser helpers: turn picked or dropped files and folders into a flat list with
// each file's path inside the folder, so the upload keeps the folder layout.

export type PickedFile = { file: File; path: string };

export const ACCEPT = ".pdf,.docx,.xlsx,.pptx,.txt,.md,.eml,.msg,.zip";

/** From an <input type="file">. Folder pickers fill webkitRelativePath. */
export const fromInput = (list: FileList | null): PickedFile[] => Array.from(list ?? []).map((file) => ({ file, path: file.webkitRelativePath || file.name }));

const fileOf = (entry: FileSystemFileEntry) => new Promise<File>((resolve, reject) => entry.file(resolve, reject));

/** readEntries returns at most about 100 entries per call, so keep asking until it returns none. */
async function readAll(reader: FileSystemDirectoryReader): Promise<FileSystemEntry[]> {
  const batch = await new Promise<FileSystemEntry[]>((resolve, reject) => reader.readEntries(resolve, reject));
  return batch.length ? [...batch, ...(await readAll(reader))] : [];
}

async function walk(entry: FileSystemEntry, prefix: string): Promise<PickedFile[]> {
  const here = `${prefix}${entry.name}`;
  if (entry.isFile) return [{ file: await fileOf(entry as FileSystemFileEntry), path: here }];
  if (!entry.isDirectory) return [];
  const children = await readAll((entry as FileSystemDirectoryEntry).createReader());
  return (await Promise.all(children.map((c) => walk(c, `${here}/`)))).flat();
}

/** From a drop. Dropped folders are walked so every file inside comes along with its path. */
export async function fromDrop(data: DataTransfer): Promise<PickedFile[]> {
  const entries = Array.from(data.items)
    .map((i) => i.webkitGetAsEntry?.() ?? null)
    .filter((e): e is FileSystemEntry => e !== null);
  if (!entries.length) return fromInput(data.files);
  return (await Promise.all(entries.map((e) => walk(e, "")))).flat();
}

/** Hand files to the Vault's upload list. */
export function queueUpload(files: PickedFile[]): void {
  if (files.length) window.dispatchEvent(new CustomEvent("wl-upload", { detail: files }));
}
