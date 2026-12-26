#!/usr/bin/env bash
# Turns on payments. Run it on the server: bash /docker/whitlock/deploy/stripe-setup.sh
# It asks for a Stripe secret key, checks it, creates the webhook, saves both secrets in
# app.env and restarts Whitlock. Run it again to replace the key.
set -euo pipefail
cd "$(dirname "$0")"
umask 077

API="${STRIPE_API_URL:-https://api.stripe.com}"
VERSION="2026-12-16.endive"
HOST="$(sed -n 's/^APP_HOST=//p' settings.env | tail -1)"
HOOK="https://$HOST/api/billing/webhook"
EVENTS=(checkout.session.completed customer.subscription.created customer.subscription.updated customer.subscription.deleted
	invoice.payment_failed invoice.paid charge.refunded charge.dispute.created radar.early_fraud_warning.created)

read -rsp "Paste the Stripe secret key (nothing shows while you paste), then press Enter: " KEY || true
echo
KEY="$(printf '%s' "$KEY" | tr -d '[:space:]')"
case "$KEY" in
	rk_live_* | sk_live_*) ;;
	*_test_*) echo "This is a test key. Real payments need a live key."; exit 1 ;;
	*) echo "This is not a Stripe secret key. It should start with rk_live_ or sk_live_."; exit 1 ;;
esac

# The key goes in through stdin, so it never shows in the list of running programs.
# Prints the reply, then the status code on the last line.
stripe() { printf 'header = "Authorization: Bearer %s"\n' "$KEY" | curl -sS --max-time 30 -K - -H "Stripe-Version: $VERSION" -w '\n%{http_code}' "$API$1" "${@:2}"; }
code() { tail -n 1; }

# An unknown parameter makes Stripe refuse the write, so these checks create nothing.
MISSING=()
check() { # label, path, extra curl arguments
	local status; status="$(stripe "$2" "${@:3}" | code)"
	case "$status" in
		401) echo "Stripe does not accept this key. Copy it again."; exit 1 ;;
		403) MISSING+=("$1") ;;
		2* | 400) ;;
		*) echo "Stripe answered $status. Nothing was changed. Try again in a minute."; exit 1 ;;
	esac
}
check "Customers: Write" /v1/customers -d whitlock_check=1
check "Checkout Sessions: Write" /v1/checkout/sessions -d whitlock_check=1
check "Subscriptions: Write" /v1/subscriptions -d whitlock_check=1
check "Customer portal: Write" /v1/billing_portal/sessions -d whitlock_check=1
check "Charges: Read" "/v1/charges?limit=1"
check "Webhook Endpoints: Write" /v1/webhook_endpoints -d whitlock_check=1
if [ "${#MISSING[@]}" -gt 0 ]; then
	echo "The key needs these permissions too. Nothing was changed. Edit the key in Stripe and run this again:"
	printf '  - %s\n' "${MISSING[@]}"
	exit 1
fi

touch app.env
save() { { grep -v "^$1=" app.env || true; printf '%s=%s\n' "$1" "$2"; } > app.env.new; cat app.env.new > app.env; rm app.env.new; }
[ -z "$(tail -c 1 app.env)" ] || echo >> app.env

if ! grep -q '^STRIPE_WEBHOOK_SECRET=whsec_' app.env; then
	if stripe "/v1/webhook_endpoints?limit=100" | grep -qF "\"$HOOK\""; then
		echo "Stripe already has a webhook for $HOOK, but this server does not have its secret."
		echo "Nothing was changed. Delete that webhook in Stripe (Developers, Webhooks) and run this again."
		exit 1
	fi
	ARGS=(--data-urlencode "url=$HOOK" -d "api_version=$VERSION" -d "description=Whitlock billing")
	for e in "${EVENTS[@]}"; do ARGS+=(-d "enabled_events[]=$e"); done
	SECRET="$(stripe /v1/webhook_endpoints "${ARGS[@]}" | grep -oE 'whsec_[A-Za-z0-9]+' | head -n 1 || true)"
	[ -n "$SECRET" ] || { echo "Stripe did not create the webhook. Nothing was saved."; exit 1; }
	save STRIPE_WEBHOOK_SECRET "$SECRET"
	echo "Webhook created."
fi
save STRIPE_SECRET_KEY "$KEY"
echo "Keys saved. Restarting Whitlock. This takes a few minutes."
bash deploy.sh
echo "Payments are on."
