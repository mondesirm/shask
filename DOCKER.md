# Docker image

This repository can build a local image that runs `create-shask` (`@mondesirm/create-shask`). The image is not published to a registry yet.

The image uses Node 22, which satisfies `engines.node` (`>=20`). It does not include provider API keys or `.env` files.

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

The same generate path is available with Compose:

```bash
mkdir -p out
SHASK_UID="$(id -u)" SHASK_GID="$(id -g)" docker compose run --rm create-shask
```

Then start the generated stack on the host with Docker Compose, as usual. The scaffolder image does not start that stack.
