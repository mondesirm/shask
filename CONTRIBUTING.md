# Contributing

## Version checklist

Every version bump updates the docs in the same change as `package.json`:

1. Add a `## [x.y.z] - YYYY-MM-DD` section to `CHANGELOG.md` for the version you are about to release. Follow [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Leave older sections in place.
2. Update `README.md` so it describes only what that version does. It must contain `Version x.y.z`, the `## Usage`, `## Options`, `## Prerequisites`, and `## Changelog` headings, and a link to `CHANGELOG.md`.
3. Run `npm run check:docs`. It fails if `README.md` or `CHANGELOG.md` does not mention the version in `package.json`, if `CHANGELOG.md` still has Unreleased notes while `package.json` is the last released version, or if `README.md` still claims that old version while documenting an Unreleased flag. CI runs the same check.

Do the README and changelog edits before `npm version`, using the version you are about to pass. `npm version` rewrites `package.json`, then the `version` script runs `check:docs` and stages `README.md` and `CHANGELOG.md` into the release commit.

## Release

This package is published from GitHub Actions on every push to `main` when `package.json` names a version that is not already on npm. Do not run `npm publish` from a laptop. A version bump on `main` is enough; a git tag is not required to publish.

The repository secret `NPM_TOKEN` must be an automation token with permission to publish `@mondesirm/create-shask`. If that secret is missing or empty, the publish job fails. The workflow requests npm provenance (`id-token: write`) and passes `--access public`. The `setup-node` step sets the `@mondesirm` scope to `https://registry.npmjs.org`. If the version in `package.json` is already on npm, the job skips publishing.

```bash
npm test
npm run check:docs
npm version 0.5.0
git push origin main
```

`npm version` runs the test suite (`preversion`) and the docs check (`version`). If the docs check fails, fix `CHANGELOG.md` and `README.md` and run it again. Pushing `main` publishes when that version is not already on npm.

## Tests

Prompt collection and file generation are separate. `collectOptions` returns a plain options object. `generateProject` writes files from that object and does not prompt. Add tests against those two functions rather than against a terminal.

```bash
npm test
```
