# Billing

Billing uses Stripe Checkout and the Stripe billing portal. It is off until `STRIPE_SECRET_KEY` is set.

## Plans

| Plan | Price per seat / month | AI tokens per seat | Storage | Extra features |
|---|---|---|---|---|
| Starter | $39 | 500k | 10 GB | Google and Microsoft sign-in |
| Team | $89 | 2M | 100 GB | Google and Microsoft sign-in, audit export |
| Firm | $169 | 5M | 1000 GB | everything, including SAML, required SSO and SCIM |

These prices are placeholders. Change them in `lib/plans.ts` and in Stripe together.

## How it works

- A new firm gets a 14-day trial of the Team plan.
- An owner picks a plan in Settings → Billing. Stripe Checkout charges one seat per member.
- Seats follow members. When someone joins or leaves, a job updates the Stripe quantity within a few seconds, with proration.
- When a payment fails, a warning shows for 14 days. After that, and after a trial ends or a plan is canceled, the firm goes read-only: people can read and download, and new work returns 402.
- Owners open the Stripe portal from Settings → Billing for cards and invoices.
- Whitlock acts on what Stripe says now, not on what a message says, because messages can arrive late or out of order.
- Opening a checkout page closes the firm's earlier ones, so a firm cannot pay twice.
- When a payment is refunded, disputed or flagged as possible fraud, everyone in `STAFF_EMAILS` gets an email. The firm is not locked; a person decides.
- The first time billing is on, every firm still on a trial gets a full trial from that day.

## Setup

Do steps 1 to 5 in a Stripe sandbox first, on a copy of Whitlock, never on the live server. A sandbox has its own keys, price ids and customers.
All settings go in `deploy/app.env` on the server. They take effect on the next deploy.

1. In Stripe, create one product per plan, each with a monthly flat-rate price per unit. Put the price ids (`price_...`) in `STRIPE_PRICE_STARTER`, `STRIPE_PRICE_TEAM` and `STRIPE_PRICE_FIRM`.
2. Create a secret key with only these permissions, and put it in `STRIPE_SECRET_KEY`: write for Customers, Checkout Sessions, Subscriptions and Customer portal, and read for Charges.
3. Add an event destination at `https://app.askwhitlock.com/api/billing/webhook` with the payload format **Snapshot** and these events:
   `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`,
   `customer.subscription.deleted`, `invoice.payment_failed`, `invoice.paid`,
   `charge.refunded`, `charge.dispute.created`, `radar.early_fraud_warning.created`.
   Put its signing secret in `STRIPE_WEBHOOK_SECRET`.
4. Turn on the customer portal in Stripe settings, with invoice history, card updates and switching between the three plans. Leave changing quantities off, because seats follow members.
5. Put the team's emails in `STAFF_EMAILS`.
6. For sales tax, set the head office address and the tax registrations in Stripe Tax, then set `STRIPE_TAX=on`. Stripe collects tax only where there is a registration.
