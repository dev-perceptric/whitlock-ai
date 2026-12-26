/** The Whitlock team, from STAFF_EMAILS. They can see the numbers page, and get an email when a payment is refunded or disputed. */
export const staffEmails = (): string[] =>
  (process.env.STAFF_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
