// Regenerates the "Tag catalogue" section of README.md from the contract the SDK is built against, so the list of
// hl-* tags, props, events, slots and methods an app (or an LLM writing one) reads is exactly what exists.
// Run `npm run docs:catalogue` after updating the contract; a spec fails when README.md is out of date.
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

export const START = '<!-- tag-catalogue:start -->'
export const END = '<!-- tag-catalogue:end -->'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const README = join(root, 'README.md')

const code = (value) => `\`${value}\``
const list = (values, format = code) => (values.length ? values.map(format).join(', ') : '-')

/** Props every tag accepts (contract 1.1 `GLOBAL_PROPERTIES`), listed once instead of on every row. */
export const GLOBAL_PROPS = ['ariaLabel', 'ariaLabelledby', 'ariaDescribedby', 'elementId', 'testId']

/** The catalogue section (between the markers) for a contract. */
export function renderCatalogue(contract, version) {
  const rows = Object.entries(contract).map(([tag, spec]) => {
    const props = Object.entries(spec.properties).filter(([name]) => !GLOBAL_PROPS.includes(name)).map(([name, type]) => `${code(name)} ${[type].flat().join(' \\| ')}`)
    return `| ${code(`<${tag}>`)} | ${spec.since} | ${props.length ? props.join(', ') : '-'} | ${list(spec.events, (event) => code(`@${event}`))} | ${list(spec.slots)} | ${list(spec.methods)} |`
  })
  return [
    START,
    '',
    `Generated from contract ${code(version)} by ${code('npm run docs:catalogue')}. Do not edit by hand.`,
    '',
    'Since: the first HighRise version that renders the tag. A host on an older HighRise drops it; check `host.supports(tag)`.',
    '',
    `Every tag also accepts ${list(GLOBAL_PROPS)} (strings): accessible name, references to other elements by \`elementId\`, and \`data-testid="app-<testId>"\`. Hosts before contract 1.1 drop them; check \`host.isAtLeast('1.1.0')\`.`,
    '',
    '| Tag | Since | Props (type) | Events | Named slots | Methods |',
    '| --- | --- | --- | --- | --- | --- |',
    ...rows,
    '',
    END,
  ].join('\n')
}

/** README text with its catalogue section replaced. */
export function replaceCatalogue(readme, catalogue) {
  const start = readme.indexOf(START)
  const end = readme.indexOf(END)
  if (start === -1 || end === -1 || end < start) throw new Error(`README.md needs the markers ${START} and ${END}`)
  return readme.slice(0, start) + catalogue + readme.slice(end + END.length)
}

/** Loads the installed contract. Its files are read directly: they have no imports. */
export async function loadContract() {
  const dist = join(root, 'node_modules/@gohighlevel/highrise-remote-contract/dist')
  const { REMOTE_CONTRACT } = await import(pathToFileURL(join(dist, 'contract.js')).href)
  const { CONTRACT_VERSION } = await import(pathToFileURL(join(dist, 'version.js')).href)
  return { contract: REMOTE_CONTRACT, version: CONTRACT_VERSION }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { contract, version } = await loadContract()
  writeFileSync(README, replaceCatalogue(readFileSync(README, 'utf8'), renderCatalogue(contract, version)))
  console.log('README.md tag catalogue updated')
}
