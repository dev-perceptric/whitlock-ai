import { cspReportLine } from "@/lib/csp-report";

const NO_CONTENT = 204;

/** Browsers post Content Security Policy violations here. Each is logged as one short line. */
export async function POST(req: Request): Promise<Response> {
  const line = cspReportLine(await req.text(), Date.now());
  if (line) console.warn(line);
  return new Response(null, { status: NO_CONTENT });
}
