#!/bin/sh



set -e

SECRETS_FILE="${SECRETS_FILE:-/data/secrets.env}"
mkdir -p /app/secret "$(dirname "$SECRETS_FILE")"

rand() { head -c "$1" /dev/urandom | od -An -tx1 | tr -d ' \n'; }

# shellcheck disable=SC1090
[ -f "$SECRETS_FILE" ] && . "$SECRETS_FILE"


FLAG="${FLAG:-SSL_CTF{typ3d_rpc_r3hydr4t10n_g4dg3t_p4st_th3_w4f}}"

SERVICE_KEY_OLGA="${SERVICE_KEY_OLGA:-${SAVED_KEY:-orb_$(rand 18)}}"
SERVICE_TOKEN_ID="${SERVICE_TOKEN_ID:-${SAVED_ID:-tk-$(rand 8)}}"
SESSION_SECRET="${SESSION_SECRET:-${SAVED_SESSION:-$(rand 24)}}"

cat > "$SECRETS_FILE" <<EOF
SAVED_FLAG='$FLAG'
SAVED_KEY='$SERVICE_KEY_OLGA'
SAVED_ID='$SERVICE_TOKEN_ID'
SAVED_SESSION='$SESSION_SECRET'
EOF
chmod 600 "$SECRETS_FILE"

export FLAG SERVICE_KEY_OLGA SERVICE_TOKEN_ID SESSION_SECRET
printf '%s' "$FLAG" > /app/secret/flag.txt

echo "entrypoint: secrets ready (flag len=${#FLAG}, key id=$SERVICE_TOKEN_ID)"
exec node server.js
