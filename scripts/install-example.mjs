// Packs this repo with `npm pack` and installs the tarball into examples/intake-page, so the example (and the host's
// integration suite that serves it) runs what would be published, not the source. Re-run after every change to src/.
// (P3.1 stand-in until the SDK is published to GitHub Packages.)
import { execFileSync } from 'node:child_process'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')

// Build first (prepack would print to stdout and break --json), then pack what was built.
execFileSync('npm', ['run', 'build'], { cwd: root, stdio: 'inherit' })
const [packed] = JSON.parse(execFileSync('npm', ['pack', '--json', '--ignore-scripts'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }))
if (!packed?.filename) throw new Error('npm pack did not report a tarball')
// Naming the tarball makes npm re-read it; `npm install` alone keeps a stale copy with the same version.
execFileSync('npm', ['install', '--no-audit', '--no-fund', join('..', '..', packed.filename)], { cwd: join(root, 'examples/intake-page'), stdio: 'inherit' })
console.log(`examples/intake-page now uses ${packed.filename} (${packed.integrity})`)
