// Firm roles. No Next.js imports, so lib code that checks roles stays testable.

export type Role = "owner" | "admin" | "member";

export function isAdmin(role: Role): boolean {
  return role === "owner" || role === "admin";
}
