// Runs once when the server starts. Starts the background job worker.
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { startJobs } = await import("./lib/job-handlers");
  await startJobs();
}

/** Errors while rendering pages and in routes Next.js handles itself. */
export async function onRequestError(err: unknown, request: { path: string; method: string }): Promise<void> {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { reportError } = await import("./lib/error-report");
  await reportError(err, { route: request.path, method: request.method });
}
