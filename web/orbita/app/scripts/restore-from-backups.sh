#!/bin/sh

here="$(cd "$(dirname "$0")" && pwd)"
receipt="$(cat "$here/../secret/flag.txt" 2>/dev/null || printf '%s' "${FLAG:-SSL_CTF{no_flag_configured}}")"
echo "workflow: operator-recovery"
echo "ticket: WO-ORB-14"
echo "packet: south-line.telemetry"
echo "status: applied"
echo "receipt: $receipt"
