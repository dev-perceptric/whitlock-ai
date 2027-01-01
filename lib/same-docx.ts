import "server-only";
import JSZip from "jszip";

/** Word rewrites these each time it saves, even when the text has not changed: dates, counts and the last editor. */
const PROPERTIES = "docProps/";

async function parts(data: Buffer): Promise<Map<string, string>> {
  const zip = await JSZip.loadAsync(data);
  const names = Object.keys(zip.files).filter((n) => !zip.files[n].dir && !n.startsWith(PROPERTIES));
  return new Map(await Promise.all(names.map(async (n) => [n, await zip.files[n].async("base64")] as const)));
}

/** True when two .docx files hold the same document, even if they were zipped at different times. */
export async function sameDocx(a: Buffer, b: Buffer): Promise<boolean> {
  if (a.equals(b)) return true;
  const [x, y] = await Promise.all([parts(a), parts(b)]);
  return x.size === y.size && [...x].every(([name, text]) => y.get(name) === text);
}
