// Error helpers shared by API routes and lib code. No Next.js imports, so lib code stays testable.

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export const NOT_FOUND = 404;
export const FORBIDDEN = 403;
export const BAD_REQUEST = 400;
export const CONFLICT = 409;
export const UNPROCESSABLE = 422;
export const BAD_GATEWAY = 502;

/** A 404 for something missing or out of reach. We never say which, so ids cannot be probed. */
export function notFound(what: string): HttpError {
  return new HttpError(NOT_FOUND, `${what} not found.`);
}

export function str(value: unknown, field: string, max = 500, required = true): string {
  const s = typeof value === "string" ? value.trim() : "";
  if (required && !s) throw new HttpError(BAD_REQUEST, `${field} is required.`);
  if (s.length > max) throw new HttpError(BAD_REQUEST, `${field} is too long (max ${max} characters).`);
  return s;
}

export const LOCKED = 423;
/** The SQLSTATE the legal hold trigger raises (db/migrations/014_data_controls.sql). */
const HOLD_CODE = "WL001";

/** A database error from the legal hold trigger. Its message is written for people. */
export function isHoldError(err: unknown): err is Error {
  return err instanceof Error && (err as Error & { code?: string }).code === HOLD_CODE;
}

/** Postgres cannot store the null character: in a text value (22021) or inside JSON (22P05). */
const NULL_CHAR_CODES = ["22021", "22P05"];
export const BAD_TEXT = "The text has a character that can't be saved. Take out any odd symbols and try again.";

export function isBadTextError(err: unknown): boolean {
  return err instanceof Error && NULL_CHAR_CODES.includes((err as Error & { code?: string }).code ?? "");
}
