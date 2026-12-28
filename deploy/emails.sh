#!/usr/bin/env bash
# Sends Whitlock's emails through Claritia, our own email service. Claritia runs on this server too, so this makes
# everything there: a workspace of its own, the sender, the sending domain, the key and the webhook. It lists the DNS
# records to add, waits until they are found, sends one email to try, saves both secrets in app.env and restarts
# Whitlock. Safe to stop and run again: it goes on where it was. Run it on the server:
#   bash /docker/whitlock/deploy/emails.sh
#   bash /docker/whitlock/deploy/emails.sh new-key     replaces the key and the secret
set -euo pipefail

main() {
	cd "$(dirname "$0")"
	umask 077
	exec 7< "${EMAILS_ANSWERS:-/dev/tty}"
	site="https://$(sed -n 's/^APP_HOST=//p' settings.env | tail -n 1)"
	api="${CLARITIA_URL:-https://app.tryclaritia.com}"
	touch app.env 2> /dev/null && [ -w app.env ] || stop "this user can't write $PWD/app.env."
	claritia="$(docker ps -q | xargs -r docker inspect -f '{{.Id}} {{.Config.Image}}' | awk '$2 ~ "(^|/)claritia-intel([:@]|$)" { print $1; exit }')"
	[ -n "$claritia" ] || stop "Claritia isn't running on this server (no claritia-intel container)."
	docker exec "$claritia" test -f worker-intel/product.ts || stop "Claritia here is too old for this. Update it, then run this again."

	account="$(ask "Email you sign in to Claritia with")"
	from="$(ask "Address the emails come from" no-reply@askwhitlock.com)"

	say "Setting up Claritia"
	shown=
	started=$SECONDS
	while :; do
		# A moment without an answer is no reason to stop waiting, but the first answer has to come.
		if ! told="$(docker exec "$claritia" node worker-intel/product.ts connect Whitlock "$account" "$from" 2>&1 7<&-)"; then
			[ -n "$shown" ] || stop "$(tail -n 1 <<< "$told")"
			told=
		fi
		[ "$(one ready)" != yes ] || break
		now="$(grep -P '^(record|error)\t' <<< "$told" || true)"
		if [ -n "$now" ] && [ "$now" != "$shown" ]; then
			shown=$now
			records
		fi
		[ $((SECONDS - started)) -lt "${LIMIT:-7200}" ] || stop "the records weren't found within two hours. New ones can take a day. Run this again later: it goes on from here."
		sleep "${EVERY:-20}"
	done
	echo "Verified: $(one domain)"

	key="$(setting CLARITIA_API_KEY)"
	secret="$(setting CLARITIA_WEBHOOK_SECRET)"
	if [ -z "$key" ] || [ -z "$secret" ] || [ "${1:-}" = new-key ]; then
		say "Making the key"
		told="$(docker exec "$claritia" node worker-intel/product.ts keys Whitlock "$account" "$site/api/email/events" 2>&1 7<&-)" || stop "$(tail -n 1 <<< "$told")"
		key="$(one key)"
		secret="$(one secret)"
		[ -n "$key" ] && [ -n "$secret" ] || stop "Claritia gave no key. Run this again with new-key."
	fi

	say "Sending an email to $account"
	# The key goes in through stdin, so it never shows in the list of running programs.
	answer="$(printf 'Authorization: Bearer %s\n' "$key" | curl -sS -m 30 -H @- -H 'Content-Type: application/json' -w '\n%{http_code}' \
		-d "{\"email\":\"product\",\"from_name\":\"Whitlock\",\"to\":\"$account\",\"subject\":\"Whitlock emails are on\",\"html\":\"<p>This is a test. Whitlock can send through Claritia.</p>\",\"text\":\"This is a test. Whitlock can send through Claritia.\"}" \
		"$api/api/v1/emails/send")" || stop "Claritia at $api didn't answer. Run this again."
	case "$(tail -n 1 <<< "$answer")" in 2*) ;; *) stop "the test didn't go: $(head -n 1 <<< "$answer" | cut -c1-300) Run this again with new-key." ;; esac
	! grep -q '"status":"suppressed"' <<< "$answer" || stop "Claritia has $account on its blocked list, so nothing was sent."

	# Only a key that works is saved.
	save CLARITIA_WEBHOOK_SECRET "$secret"
	save CLARITIA_API_KEY "$key"
	say "The key is saved. Restarting Whitlock. This takes a few minutes."
	bash deploy.sh 7<&- < /dev/null
	say "Emails are on."
}

# The records as a registrar asks for them, with how each one is doing.
records() {
	problem="$(one error)"
	[ -z "$problem" ] || say "Claritia says: $problem"
	grep -q '^record' <<< "$now" || return 0
	servers="$(one nameservers)"
	say "Add these DNS records for $(one zone)${servers:+ (its DNS is run by $servers)}. Keep the ones that are there already:"
	while IFS=$'\x1f' read -r _ state type name value priority seen; do
		case "$state" in verified) state=found ;; wrong) state="wrong, now: $seen" ;; *) state="not found yet" ;; esac
		printf '\n  %-9s %s\n  %-9s %s\n' Type "$type" Name "$name"
		[ -z "$priority" ] || printf '  %-9s %s\n' Priority "$priority"
		printf '  %-9s %s\n  %-9s %s\n' Value "$value" Status "$state"
	done < <(grep '^record' <<< "$now" | tr '\t' '\037')
	printf '\nLooking for them every %s seconds. Leave this open, or press Ctrl+C and run this again later.\n' "${EVERY:-20}"
}

setting() { sed -n "s/^$1=//p" app.env | tail -n 1; }
# Written over the same file, so its owner and permissions stay.
save() {
	local rest
	rest="$(grep -v "^$1=" app.env || true)"
	printf '%s\n' ${rest:+"$rest"} "$1=$2" > app.env
}
one() { sed -n "s/^$1\t//p" <<< "$told" | head -n 1; }
ask() {
	while :; do
		printf '%s%s: ' "$1" "${2:+ [$2]}" >&2
		read -r answer <&7 || stop "an answer is needed."
		answer="$(tr -d '[:space:]' <<< "${answer:-${2:-}}")"
		# No quotes or backslashes: the address also goes in the test email.
		[[ "$answer" =~ ^[^@\'\"\\]+@[^@\'\"\\]+[.][^@\'\"\\]+$ ]] && { echo "$answer"; return; }
		echo "That isn't an email address." >&2
	done
}
say() { printf '\n%s\n' "$*"; }
stop() { printf '\nStopped: %s\n' "$*" >&2; exit 1; }
main "$@"
