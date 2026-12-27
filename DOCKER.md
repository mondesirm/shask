# Docker image

This repository publishes `ghcr.io/mondesirm/shask`, which runs `create-shask` (`@mondesirm/create-shask`). Tags are the `package.json` version and `latest`. You can also build the same image locally.

The image uses Node 22, which satisfies `engines.node` (`>=20`). It does not include provider API keys or `.env` files.

## Pull

```bash
docker pull ghcr.io/mondesirm/shask:0.4.0
docker run --rm ghcr.io/mondesirm/shask:0.4.0 --version
```

## Build

```bash
docker build -t create-shask:local .
```

## Version

```bash
docker run --rm create-shask:local --version
```

That prints the version from `package.json`.

## Generate a project

Write files into a host directory. Match the container user to your host user so the generated files stay writable:

```bash
mkdir -p out
docker run --rm \
  -u "$(id -u):$(id -g)" \
  -v "$PWD/out:/work" \
  -w /work \
  create-shask:local \
  my-stack --yes --no-git --no-setup --no-install --no-start
```

The published image uses the same flags. Replace `create-shask:local` with `ghcr.io/mondesirm/shask:0.4.0`.

The same generate path is available with Compose:

```bash
mkdir -p out
SHASK_UID="$(id -u)" SHASK_GID="$(id -g)" docker compose run --rm create-shask
```

Then start the generated stack on the host with Docker Compose, as usual. The scaffolder image does not start that stack.
