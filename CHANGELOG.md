# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.0] - 2026-12-14

### Added

- `create-shask`, the scaffolder behind `npm init shask` and `npm create shask`.
- Prompts for the project directory, harnesses (n8n, Nod, Hermes), Ollama models, provider API keys, and Qdrant.
- Optional package-manager detection, git init, dependency install, Compose auto-start, GPU profile, port checks, named volumes or bind mounts, Open WebUI, and an embedding model when Ollama and Qdrant are both selected.
- Non-interactive flags, including `--yes` and `--harness`, and cancel handling that writes nothing.
- Generated `docker-compose.yml`, `.env`, `.env.example`, and a project README that lists only the selected services.
- Release tooling: Keep a Changelog, `npm version` docs check, and a tag-triggered publish workflow with npm provenance.

[0.1.0]: https://github.com/mondesirm/shask/releases/tag/v0.1.0
