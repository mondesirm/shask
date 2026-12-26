import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = process.env.CHECK_DOCS_ROOT || join(dirname(fileURLToPath(import.meta.url)), '..')
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
const version = pkg.version
const changelog = readFileSync(join(root, 'CHANGELOG.md'), 'utf8')
const readme = readFileSync(join(root, 'README.md'), 'utf8')
const contributing = readFileSync(join(root, 'CONTRIBUTING.md'), 'utf8')

const errors = []
if (!changelog.includes(`## [${version}]`)) {
  errors.push(`CHANGELOG.md is missing a ## [${version}] section`)
}
if (!readme.includes(`Version ${version}`)) {
  errors.push(`README.md must contain "Version ${version}" so it matches this release`)
}
for (const heading of ['## Usage', '## Options', '## Prerequisites', '## Changelog']) {
  if (!readme.includes(heading)) errors.push(`README.md is missing ${heading}`)
}
if (!readme.includes('CHANGELOG.md')) errors.push('README.md must link to CHANGELOG.md')
if (!contributing.includes('README.md') || !contributing.includes('CHANGELOG.md')) {
  errors.push('CONTRIBUTING.md must require README.md and CHANGELOG.md updates on every version bump')
}
if (!/npm version/.test(contributing)) {
  errors.push('CONTRIBUTING.md must document the npm version release flow')
}

const released = [...changelog.matchAll(/^## \[(\d+\.\d+\.\d+)\]/gm)].map((match) => match[1])
const latestReleased = released[0]
const unreleasedMatch = changelog.match(/^## \[Unreleased\]\n([\s\S]*?)(?=^## \[)/m)
const unreleasedBody = unreleasedMatch ? unreleasedMatch[1].trim() : ''
const unreleasedHasNotes = /^- /m.test(unreleasedBody)

if (unreleasedHasNotes && latestReleased && version === latestReleased) {
  errors.push(
    `CHANGELOG.md has Unreleased notes while package.json is still ${version}. Bump the version and move those notes into ## [${version}].`,
  )
}

const readmeVersion = /Version (\d+\.\d+\.\d+)/.exec(readme)?.[1]
if (readmeVersion && version !== readmeVersion) {
  errors.push(`README.md says Version ${readmeVersion} while package.json is ${version}`)
}
if (readmeVersion && latestReleased && readmeVersion === latestReleased && unreleasedHasNotes) {
  errors.push(
    `README.md still says Version ${readmeVersion} while CHANGELOG.md has Unreleased notes. Set README Version to the new package version.`,
  )
}

const unreleasedFlags = [...unreleasedBody.matchAll(/`(--[a-z0-9-]+)`/g)].map((match) => match[1])
if (unreleasedHasNotes) {
  for (const flag of unreleasedFlags) {
    if (readme.includes(flag) && readmeVersion && latestReleased && readmeVersion === latestReleased) {
      errors.push(
        `README.md documents ${flag} from Unreleased while still claiming Version ${readmeVersion}`,
      )
    }
  }
}

if (latestReleased && !changelog.includes(`[${latestReleased}]:`)) {
  errors.push(`CHANGELOG.md is missing a compare link for ${latestReleased}`)
}

if (errors.length > 0) {
  console.error(errors.join('\n'))
  process.exit(1)
}

console.log(`release docs OK for ${version}`)
