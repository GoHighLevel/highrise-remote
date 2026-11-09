// The contract is bundled into the JavaScript build (D3) and is not a runtime dependency, so its type declarations
// must ship inside this package too. This copies them to dist/types/_contract and points every declaration at the
// copy, then fails the build if any shipped file still imports the contract package.
import { cpSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const CONTRACT = '@gohighlevel/highrise-remote-contract'
const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const dist = join(root, 'dist')
const types = join(dist, 'types')
const contractTypes = join(types, '_contract')

function files(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    return statSync(path).isDirectory() ? files(path) : [path]
  })
}

cpSync(join(root, 'node_modules', CONTRACT, 'dist'), contractTypes, {
  recursive: true,
  filter: (source) => statSync(source).isDirectory() || source.endsWith('.d.ts'),
})

for (const file of files(types)) {
  if (!file.endsWith('.d.ts') || file.startsWith(contractTypes)) continue
  const source = readFileSync(file, 'utf8')
  if (!source.includes(CONTRACT)) continue
  let target = relative(dirname(file), join(contractTypes, 'index')).split(sep).join('/')
  if (!target.startsWith('.')) target = `./${target}`
  writeFileSync(file, source.replaceAll(`'${CONTRACT}'`, `'${target}'`).replaceAll(`"${CONTRACT}"`, `"${target}"`))
}

// Module specifiers only: bundled code keeps the contract's file path in a comment, which is fine.
const IMPORT = new RegExp(`(from|import|require)\\s*\\(?\\s*['"]${CONTRACT}`)
const leaks = files(dist).filter(
  (file) => (file.endsWith('.js') || file.endsWith('.d.ts')) && IMPORT.test(readFileSync(file, 'utf8')),
)
if (leaks.length > 0) {
  console.error(`These built files still import ${CONTRACT}:\n${leaks.map((file) => `  ${relative(root, file)}`).join('\n')}`)
  process.exit(1)
}
console.log(`Contract types inlined; no built file imports ${CONTRACT}.`)
