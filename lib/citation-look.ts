// What a checked citation still needs from a person. No server code here, so the page can use it too.

/** "failed" means the check could not be done. */
export type Support = "supports" | "partly" | "does_not" | "unclear" | "failed";

/** Whether a person should look at a citation: it was not found under that name, or nobody can say yet that it supports its sentence. */
export const needsLook = (c: { status: string; support: Support | null }): boolean => c.status !== "found" || (c.support !== null && c.support !== "supports");
