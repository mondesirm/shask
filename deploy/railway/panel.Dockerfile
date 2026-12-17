FROM node:22-bookworm-slim
WORKDIR /stack
COPY templates/panel/server.mjs /stack/panel/server.mjs
COPY templates/panel/deck.html /stack/panel/deck.html
COPY deploy/railway/services.json /stack/panel/services.json
ENV PANEL_HOST=0.0.0.0
ENV PANEL_LISTEN_PORT=8787
ENV STACK_ROOT=/stack
EXPOSE 8787
CMD ["node", "panel/server.mjs"]
