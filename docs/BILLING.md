# Billing

Billing uses Stripe Checkout and the Stripe billing portal. It is off until `STRIPE_SECRET_KEY` is set.

## Plans

| Plan | Price per seat / month | AI tokens per seat | Storage | Extra features |
|---|---|---|---|---|
| Starter | $39 | 500k | 10 GB | Google and Microsoft sign-in |
| Team | $89 | 2M | 100 GB | Google and Microsoft sign-in, audit export |
| Firm | $169 | 5M | 1000 GB | everything, including SAML, required SSO and SCIM |

These prices are live. Change them in `lib/plans.ts` and in Stripe together.

## How it works

- A new firm gets a 14-day trial of the Team plan, for up to 5 people (`TRIAL_PEOPLE`), counting invites not used yet. The cap holds until the firm chooses a plan. It is checked wherever someone can join: sending an invite, using one, single sign-on and SCIM. A firm that already had more keeps everyone.
- A firm that chooses a plan during its trial keeps the free days left. Stripe needs the end of a free period 48 hours ahead, so the first payment is at the trial's end or 49 hours from now, whichever is later. Only a firm's first subscription gets this. During those days it has the plan's full limits.
- Owners and admins get an email 3 days before the trial ends, and one when it has ended, saying the files are safe. Nothing is deleted.
- An owner picks a plan in Settings → Billing. Stripe Checkout charges one seat per member.
- Seats follow members. When someone joins or leaves, a job updates the Stripe quantity within a few seconds, with proration.
- When a payment fails, a warning shows for 14 days. After that, and after a trial ends or a plan is canceled, the firm goes read-only: people can read and download, and new work returns 402.
- Owners open the Stripe portal from Settings → Billing for cards and invoices.
- When an owner closes the firm, its plan stops renewing at the end of the paid period. Undoing the close turns renewal back on. If Stripe can't be reached, a job keeps trying for about a day and a half, the nightly cleanup starts it again, and Settings shows the owner a note until it's done.
- Whitlock acts on what Stripe says now, not on what a message says, because messages can arrive late or out of order.
- Opening a checkout page closes the firm's earlier ones, so a firm cannot pay twice.
- When a payment is refunded, disputed or flagged as possible fraud, everyone in `STAFF_EMAILS` gets an email. The firm is not locked; a person decides.
- The first time billing is on, every firm still on a trial gets a full trial from that day.

## Setup

The live Stripe account has the three products (`whitlock_starter`, `whitlock_team`, `whitlock_firm`), their monthly prices and the customer portal settings. Cancellation is at the end of the billing period, which is what the terms promise. The price ids are in `deploy/settings.env`. They are not secret.

1. In Stripe, create a secret key with only these permissions: **Write** for Customers, Checkout Sessions, Subscriptions, Customer portal and Webhook Endpoints, and **Read** for Charges.
2. On the server, run `bash /docker/whitlock/deploy/stripe-setup.sh` and paste the key. It checks the permissions, creates the webhook, saves `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` in `deploy/app.env` and restarts Whitlock. Run it again to replace the key.
3. Put the team's emails in `STAFF_EMAILS` in `deploy/app.env`. Refund and dispute emails also need email to be on (`docs/OPERATIONS.md`).
4. For sales tax, set the head office address and the tax registrations in Stripe Tax, then set `STRIPE_TAX=on`. Stripe collects tax only where there is a registration.

To change a price, add a new price to the product in Stripe, put its id in `deploy/settings.env`, and add it to the portal settings. Firms that already pay keep the old price.
To test without real money, use a Stripe sandbox and a copy of Whitlock. A sandbox has its own keys, price ids and customers.


## Running cost of the trial

| Item | Beta (50 firms) | Growth (500 firms) |
|---|---|---|
| Trial emails through Claritia on Amazon SES, up to 4 for each owner and admin of a new firm ($0.10 per 1,000, check) | under $1 | under $1 |
| Servers: no new service | $0 | $0 |

The cap limits what one trial can cost. At about $11 of AI for a person who uses the whole allowance (`docs/ROADMAP.md`), a trial of 5 people costs at most about $55 for each calendar month it touches, so up to about $110 if it runs across two months. A firm that has chosen a plan and is still in its free days has no cap on people, and on the Firm plan each person's allowance is 5 million tokens.
