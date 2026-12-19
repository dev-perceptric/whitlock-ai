// Runs once when the server starts. Starts the background job worker.
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { startJobs } = await import("./lib/job-handlers");
  await startJobs();
}
