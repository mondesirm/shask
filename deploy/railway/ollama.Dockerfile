FROM ollama/ollama:0.40.17
COPY deploy/railway/ollama-start.sh /ollama-start.sh
ENV OLLAMA_HOST=0.0.0.0:11434
ENTRYPOINT ["/bin/sh", "/ollama-start.sh"]
