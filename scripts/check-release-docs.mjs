import { readFileSync } from 'node:fs'

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
const version = pkg.version
const changelog = readFileSync(new URL('../CHANGELOG.md', import.meta.url), 'utf8')
const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8')
const contributing = readFileSync(new URL('../CONTRIBUTING.md', import.meta.url), 'utf8')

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

if (errors.length > 0) {
  console.error(errors.join('\n'))
  process.exit(1)
}

console.log(`release docs OK for ${version}`)
