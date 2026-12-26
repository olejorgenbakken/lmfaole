import { lstat, readdir, readFile, realpath } from 'node:fs/promises'
import { error, log } from 'node:console'
import process from 'node:process'
import { join } from 'node:path'

const skillsRoot = '.agents/skills'
const claudeSkills = '.claude/skills'
const codexInstructionLimit = 32 * 1024
const violations = []

const skills = (await readdir(skillsRoot, { withFileTypes: true })).filter((entry) => entry.isDirectory())

for (const { name } of skills) {
  const file = join(skillsRoot, name, 'SKILL.md')
  const content = await readFile(file, 'utf8').catch(() => '')
  const frontmatter = content.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n/)?.[1]
  if (!frontmatter) {
    violations.push(`${file}: missing file or frontmatter.`)
    continue
  }
  const fields = new Map()
  for (const line of frontmatter.split(/\r?\n/)) {
    const field = line.match(/^([a-z-]+): (\S.*)$/)
    if (!field) {
      violations.push(`${file}: use single-line "key: value" frontmatter, found "${line}".`)
      continue
    }
    const [, key, value] = field
    // An unquoted ": " or " #" is invalid or truncated YAML, so agents silently drop the skill.
    if (/: | #|:$/.test(value) || /^[[\]{}>|*&!%@`"'#,?-]/.test(value)) {
      violations.push(`${file}: rephrase "${key}" as plain text without YAML syntax such as ": " or quotes.`)
    }
    fields.set(key, value)
  }
  if (fields.get('name') !== name) violations.push(`${file}: "name" must match the directory name "${name}".`)
  const description = fields.get('description') ?? ''
  if (!description || description.length > 1024) {
    violations.push(`${file}: "description" must be 1-1024 characters.`)
  }
}

const claudeLink = await lstat(claudeSkills).catch(() => null)
if (!claudeLink?.isSymbolicLink() || (await realpath(claudeSkills).catch(() => '')) !== (await realpath(skillsRoot))) {
  violations.push(`${claudeSkills}: must be a symlink to ../.agents/skills (on Windows, enable git core.symlinks).`)
}

for (const file of ['CLAUDE.md', '.claude/CLAUDE.md', 'AGENTS.override.md', '.github/copilot-instructions.md']) {
  if (await lstat(file).catch(() => null)) {
    violations.push(`${file}: put shared instructions in AGENTS.md; this file would replace or duplicate it.`)
  }
}

if ((await lstat('AGENTS.md')).size > codexInstructionLimit) {
  violations.push('AGENTS.md: exceeds 32 KiB, the default Codex limit; move task procedures into skills.')
}

const { mcpServers } = JSON.parse(await readFile('.mcp.json', 'utf8'))
const expectedToml = Object.entries(mcpServers)
  .map(([name, { command, args }]) => {
    const list = args.map((arg) => JSON.stringify(arg)).join(', ')
    return `[mcp_servers.${name}]\ncommand = ${JSON.stringify(command)}\nargs = [${list}]`
  })
  .join('\n\n')
const actualToml = (await readFile('.codex/config.toml', 'utf8'))
  .split(/\r?\n/)
  .filter((line) => !line.startsWith('#'))
  .join('\n')
  .trim()
if (actualToml !== expectedToml) {
  violations.push(`.codex/config.toml: MCP servers must match .mcp.json. Expected:\n${expectedToml}`)
}

if (violations.length > 0) {
  error('Agent configuration checks failed:')
  for (const violation of violations) error(`- ${violation}`)
  process.exitCode = 1
} else {
  log(`Agent configuration checks passed (${skills.length} skills).`)
}
