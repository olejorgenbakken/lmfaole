// The design system's catalogue and stories, read at build time in Node and given to the pages as three virtual modules, because the
// pages are prerendered where there is no file system and no TypeScript (the function's runtime):
//
// - `virtual:catalogue`: the data. Every component's props and named types, every story file's comments and code, and the pages
//   (`lib/catalogue.ts`), in Storybook's order.
// - `virtual:catalogue/stories`: the story modules themselves, by path, for their prose, `args` and `decorators`. Imported by the server
//   only, so a page sends none of it.
// - `virtual:catalogue/components`: a loader for each component that gets a playground, so a page's island loads its own component's
//   chunk and nothing else.
//
// A story imports `storybook/test` for its `play`, which the portal never runs, so that import is a stub (`lib/storybook-test.ts`) and
// the app needs no Storybook.
//
// In dev, the dependency scan cannot see through a virtual module, so the packages the stories and components import would be found only
// when a page asks for them, and bundled again while it is drawn: the function's runtime then holds two copies of React, and every hook throws
// («Invalid hook call»). So the server's environments are given that list up front (`serverDependencies`), computed from the sources.
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { manifest } from '@lmfaole/designsystem/catalogue'
import { sortedByOrder, storyFile, storySortOf } from '@lmfaole/designsystem/catalogue/stories'
import type { AstroIntegration } from 'astro'
import { field, isFields } from '@lmfaole/web/json'

import { pagesOf, type CataloguedComponent, type ComponentPage, type StoryFileRead } from '../lib/catalogue.ts'

export interface Catalogue {
  version: string
  components: readonly CataloguedComponent[]
  files: readonly StoryFileRead[]
  pages: readonly ComponentPage[]
}

/** The design system's folder, from where its catalogue is. */
const ROOT = join(dirname(fileURLToPath(import.meta.resolve('@lmfaole/designsystem/catalogue'))), '..')

/** The catalogue, the story files in Storybook's order, and the pages made of them. */
export function readCatalogue(root = ROOT): Catalogue {
  const { version, components }: { version: string; components: CataloguedComponent[] } = manifest(root)
  // A component's stories stand beside it (`src/components/<name>/`), the rest in `stories/`; each is named by its path in the package.
  const paths = ['stories', 'src/components'].flatMap((folder) =>
    readdirSync(join(root, folder), { recursive: true, encoding: 'utf8' })
      .filter((path) => path.endsWith('.stories.tsx') && !path.includes('__screenshots__'))
      .map((path) => `${folder}/${path.replaceAll('\\', '/')}`),
  )
  const read = paths.map((path): StoryFileRead => ({ path, ...storyFile(readFileSync(join(root, path), 'utf8'), path) }))
  const order = storySortOf(readFileSync(join(root, '.storybook', 'preview.tsx'), 'utf8'))
  const titles = sortedByOrder(
    read.flatMap((file) => (file.title === undefined ? [] : [file.title])),
    order,
  )
  const files = read.toSorted((a, b) => titles.indexOf(a.title ?? '') - titles.indexOf(b.title ?? ''))
  const sources = new Map(components.map((component) => [component.file, readFileSync(join(root, component.file), 'utf8')]))
  return { version, components, files, pages: pagesOf(components, files, sources) }
}

/** The packages a source imports at run time (not `import type`), with their subpath (`@tanstack/charts/scales/point`). */
export function bareImports(source: string): string[] {
  const statics = [...source.matchAll(/^\s*(?:import|export)\s+(?!type\b)[^'"]*?from\s+['"]([^'"]+)['"]/gmu)]
  const dynamics = [...source.matchAll(/\bimport\(\s*['"]([^'"]+)['"]\s*\)/gu)]
  return [...statics, ...dynamics]
    .map((match) => match[1] ?? '')
    .filter((specifier) => specifier !== '' && !specifier.startsWith('.') && !specifier.startsWith('/'))
}

/** A specifier's package: `@scope/name` or `name`. */
const packageOf = (specifier: string): string =>
  specifier
    .split('/')
    .slice(0, specifier.startsWith('@') ? 2 : 1)
    .join('/')

/**
 * Every package the design system's components, libs and stories import at run time, that is one of its dependencies (so not `node:`,
 * not Storybook, not a test's), with React's server and runtime entries, sorted: what the server's environments bundle ahead in dev.
 */
export function serverDependencies(root = ROOT): string[] {
  const own: unknown = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
  const names = (kind: string): string[] => {
    const named = field(own, kind)
    return isFields(named) ? Object.keys(named) : []
  }
  const allowed = new Set([...names('dependencies'), ...names('peerDependencies')])
  const sources = ['src/components', 'src/lib', 'stories'].flatMap((folder) =>
    readdirSync(join(root, folder), { recursive: true, encoding: 'utf8' })
      .filter((path) => /\.tsx?$/u.test(path) && !/\.test\.tsx?$/u.test(path) && !path.includes('__screenshots__'))
      .map((path) => readFileSync(join(root, folder, path), 'utf8')),
  )
  const found = sources.flatMap(bareImports).filter((specifier) => allowed.has(packageOf(specifier)))
  return [...new Set([...found, 'react', 'react/jsx-runtime', 'react/jsx-dev-runtime', 'react-dom/server'])].toSorted()
}

const DATA = 'virtual:catalogue'
const STORIES = 'virtual:catalogue/stories'
const COMPONENTS = 'virtual:catalogue/components'

/** The source of each virtual module. */
export function modules(read: Catalogue): Record<string, string> {
  const shown = read.pages.flatMap((page) => (page.story === undefined ? [] : [page.story]))
  const tried = read.pages.filter((page) => page.pattern === undefined)
  const bySpecifier = new Map(read.components.map((component) => [component.name, component.specifier]))
  return {
    [DATA]: `export const CATALOGUE = ${JSON.stringify(read)}`,
    [STORIES]: [
      ...shown.map((path, at) => `import * as s${at} from ${JSON.stringify(`@lmfaole/designsystem/${path}`)}`),
      `export const MODULES = { ${shown.map((path, at) => `${JSON.stringify(path)}: s${at}`).join(', ')} }`,
    ].join('\n'),
    [COMPONENTS]: `export const LOADERS = { ${tried
      .map(
        (page) =>
          `${JSON.stringify(page.name)}: () => import(${JSON.stringify(bySpecifier.get(page.name))}).then((module) => module[${JSON.stringify(page.name)}])`,
      )
      .join(', ')} }`,
  }
}

/** The integration: the virtual modules, and `storybook/test` as a stub. */
export function catalogue(): AstroIntegration {
  return {
    name: 'catalogue',
    hooks: {
      'astro:config:setup': ({ updateConfig }) => {
        let sources: Record<string, string> | undefined
        updateConfig({
          vite: {
            resolve: { alias: { 'storybook/test': fileURLToPath(new URL('../lib/storybook-test.ts', import.meta.url)) } },
            plugins: [
              {
                name: 'catalogue',
                configEnvironment: (name: string) => (name === 'client' ? undefined : { optimizeDeps: { include: serverDependencies() } }),
                resolveId: (id: string) => (id === DATA || id === STORIES || id === COMPONENTS ? `\0${id}` : undefined),
                load: (id: string) => {
                  if (!id.startsWith('\0virtual:catalogue')) return
                  sources ??= modules(readCatalogue())
                  return sources[id.slice(1)]
                },
              },
            ],
          },
        })
      },
    },
  }
}
