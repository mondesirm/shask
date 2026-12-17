#!/bin/sh
# Replaces the local ollama-pull sidecar. Railway attaches one volume to one
# service, so a second container cannot share /root/.ollama.
set -eu
ollama serve &
pid=$!
ready=0
i=0
while [ "$i" -lt 60 ]; do
  if ollama list >/dev/null 2>&1; then
    ready=1
    break
  fi
  i=$((i + 1))
  sleep 2
done
if [ "$ready" -ne 1 ]; then
  echo "Ollama did not open port 11434" >&2
  exit 1
fi
ollama pull llama3.2:3b
ollama pull nomic-embed-text
wait "$pid"
