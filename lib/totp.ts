// Two-step sign-in codes (TOTP, RFC 6238): 6 digits from an authenticator app, new every 30 seconds.
import crypto from "node:crypto";

const STEP_SECONDS = 30;
const DIGITS = 6;
const SECRET_BYTES = 20;
const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const BITS_PER_CHAR = 5;
const BITS_PER_BYTE = 8;
const LOW_NIBBLE = 0x0f;
const TOP_BIT_OFF = 0x7fffffff;
const SECOND_MS = 1000;
/** Accept the code from one step before or after, for clocks that drift. */
const DRIFT_STEPS = [-1, 0, 1];
const BACKUP_COUNT = 10;
const BACKUP_BYTES = 5;
const DIGIT_MOD = 10 ** DIGITS;

export function base32Encode(buf: Buffer): string {
  const bits = [...buf].map((b) => b.toString(2).padStart(BITS_PER_BYTE, "0")).join("");
  const padded = bits.padEnd(Math.ceil(bits.length / BITS_PER_CHAR) * BITS_PER_CHAR, "0");
  return Array.from({ length: padded.length / BITS_PER_CHAR }, (_, i) => BASE32[parseInt(padded.slice(i * BITS_PER_CHAR, (i + 1) * BITS_PER_CHAR), 2)]).join("");
}

export function base32Decode(text: string): Buffer {
  const clean = text.toUpperCase().split("").filter((c) => BASE32.includes(c));
  const bits = clean.map((c) => BASE32.indexOf(c).toString(2).padStart(BITS_PER_CHAR, "0")).join("");
  const bytes = Math.floor(bits.length / BITS_PER_BYTE);
  return Buffer.from(Array.from({ length: bytes }, (_, i) => parseInt(bits.slice(i * BITS_PER_BYTE, (i + 1) * BITS_PER_BYTE), 2)));
}

export function newSecret(): string {
  return base32Encode(crypto.randomBytes(SECRET_BYTES));
}

export function currentStep(now = Date.now()): number {
  return Math.floor(now / SECOND_MS / STEP_SECONDS);
}

export function codeAt(secret: string, step: number): string {
  const counter = Buffer.alloc(BITS_PER_BYTE);
  counter.writeBigUInt64BE(BigInt(step));
  const mac = crypto.createHmac("sha1", base32Decode(secret)).update(counter).digest();
  const offset = mac[mac.length - 1] & LOW_NIBBLE;
  const value = (mac.readUInt32BE(offset) & TOP_BIT_OFF) % DIGIT_MOD;
  return String(value).padStart(DIGITS, "0");
}

/**
 * Check a code. Returns the step it matched, or null.
 * A step at or before lastStep is refused, so a code cannot be used twice.
 */
export function verifyCode(secret: string, code: string, lastStep: number | null, now = Date.now()): number | null {
  // Drops spaces people type in codes. Matches " " in "123 456"; nothing in "123456".
  // https://regex101.com/?regex=%5Cs&testString=123%20456
  const clean = code.replace(/\s/g, "");
  const step = currentStep(now);
  const match = DRIFT_STEPS.map((d) => step + d).find((s) => (lastStep === null || s > lastStep) && safeEqual(codeAt(secret, s), clean));
  return match ?? null;
}

function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

export function otpauthUrl(secret: string, account: string, issuer = "Whitlock"): string {
  const label = encodeURIComponent(`${issuer}:${account}`);
  return `otpauth://totp/${label}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=${DIGITS}&period=${STEP_SECONDS}`;
}

/** Ten one-use backup codes like "a1b2c-3d4e5". Show once; store only hashes. */
export function newBackupCodes(): string[] {
  return Array.from({ length: BACKUP_COUNT }, () => {
    const hex = crypto.randomBytes(BACKUP_BYTES).toString("hex");
    return `${hex.slice(0, BACKUP_BYTES)}-${hex.slice(BACKUP_BYTES)}`;
  });
}

export function hashBackupCode(code: string): string {
  return crypto.createHash("sha256").update(code.trim().toLowerCase()).digest("hex");
}

