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

## Setup

1. In Stripe, create three recurring prices (monthly, per unit). Put their ids in `STRIPE_PRICE_STARTER`, `STRIPE_PRICE_TEAM` and `STRIPE_PRICE_FIRM`.
2. Set `STRIPE_SECRET_KEY`.
3. Add a webhook endpoint at `https://app.askwhitlock.com/api/billing/webhook` with these events:
   `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`,
   `customer.subscription.deleted`, `invoice.payment_failed`, `invoice.paid`.
   Put its signing secret in `STRIPE_WEBHOOK_SECRET`.
4. Turn on the customer portal in Stripe settings, with invoice history, card updates and cancellation. Set cancellation to
   "at the end of the billing period", which is what the terms promise, and leave refunds to staff.
