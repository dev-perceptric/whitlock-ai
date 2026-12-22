// Copy the PDF viewer's fonts, character maps and image decoders into public/pdf, so the
// browser loads them from our own server. Runs before dev and build.
import { cpSync, rmSync } from "node:fs";
import path from "node:path";

const from = path.join(process.cwd(), "node_modules", "pdfjs-dist");
const to = path.join(process.cwd(), "public", "pdf");
rmSync(to, { recursive: true, force: true });
["cmaps", "standard_fonts", "wasm", "iccs"].forEach((dir) => cpSync(path.join(from, dir), path.join(to, dir), { recursive: true }));
