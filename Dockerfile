# syntax=docker/dockerfile:1

# Production dependencies for the published scaffolder CLI.
FROM node:22.24.0-alpine3.25 AS deps
WORKDIR /src
RUN --mount=type=bind,source=package.json,target=package.json \
    --mount=type=bind,source=package-lock.json,target=package-lock.json \
    --mount=type=secret,id=npmrc,target=/root/.npmrc,required=false \
    --mount=type=cache,target=/root/.npm \
    npm ci --omit=dev

# Compile TypeScript. Dev dependencies stay in this stage.
FROM node:22.24.0-alpine3.25 AS build
WORKDIR /src
RUN --mount=type=bind,source=package.json,target=package.json \
    --mount=type=bind,source=package-lock.json,target=package-lock.json \
    --mount=type=secret,id=npmrc,target=/root/.npmrc,required=false \
    --mount=type=cache,target=/root/.npm \
    npm ci
COPY --link package.json package-lock.json tsconfig.json ./
COPY --link src ./src
RUN npm run build

# Runtime image for create-shask / @mondesirm/create-shask.
FROM node:22.24.0-alpine3.25 AS runtime
WORKDIR /app

# git is required when the CLI initializes a repository in the generated project.
RUN --mount=type=cache,target=/etc/apk/cache,sharing=locked \
    apk add git

COPY --link package.json ./
COPY --from=deps --link --chown=1000:1000 /src/node_modules ./node_modules
COPY --from=build --link --chown=1000:1000 /src/dist ./dist
COPY --link --chown=1000:1000 bin ./bin
COPY --link --chown=1000:1000 templates ./templates
COPY --link --chown=1000:1000 LICENSE ./

RUN chmod 755 /app/bin/create-shask.js \
    && ln -s /app/bin/create-shask.js /usr/local/bin/create-shask \
    && ln -s /app/bin/create-shask.js /usr/local/bin/init-shask \
    && mkdir -p /work \
    && chown 1000:1000 /work

USER node
WORKDIR /work

LABEL org.opencontainers.image.source="https://github.com/mondesirm/shask"
LABEL org.opencontainers.image.title="create-shask"
LABEL org.opencontainers.image.description="Scaffold a local Shask stack with @mondesirm/create-shask"

ENTRYPOINT ["create-shask"]
CMD ["--help"]
