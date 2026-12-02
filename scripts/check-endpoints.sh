#!/usr/bin/env sh
# Probe the host endpoints that clients such as .deploy call, using the same
# unauthenticated paths. Prints status codes only. Exit 1 if any is down.
#
# Override targets with N8N_URL, OLLAMA_URL, QDRANT_URL (no trailing slash).
set -eu

N8N_URL="${N8N_URL:-http://localhost:5678}"
OLLAMA_URL="${OLLAMA_URL:-http://localhost:11434}"
QDRANT_URL="${QDRANT_URL:-http://localhost:6333}"

if ! command -v curl >/dev/null 2>&1; then
	printf 'curl is required\n' >&2
	exit 1
fi

failed=0

probe() {
	name="$1"
	url="$2"
	code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 3 "$url" 2>/dev/null || true)"
	case "$code" in
	2??)
		printf '%-7s ok    %s (%s)\n' "$name" "$url" "$code"
		;;
	*)
		if [ -z "$code" ] || [ "$code" = "000" ]; then
			code="unreachable"
		fi
		printf '%-7s DOWN  %s (%s)\n' "$name" "$url" "$code"
		failed=1
		;;
	esac
}

probe n8n "${N8N_URL}/healthz"
probe ollama "${OLLAMA_URL}/v1/models"
probe qdrant "${QDRANT_URL}/collections"

exit "$failed"
