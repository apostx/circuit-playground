import { expect, it } from 'vitest'
import { chapters } from './levels'
import { starOf } from './stars'

/** What the map shows. `npx vitest run src/levels/outline.test.ts -u` writes the file after a change of the levels. */
it('the outline for the map is up to date', async () => {
  const lines = chapters.map(({ title, badge, levels }) => {
    const list = levels.map(({ id, title, introduces }) => `    { id: '${id}', title: ${JSON.stringify(title).replace(/^"(.*)"$/, "'$1'")}${introduces ? `, introduces: '${introduces}'` : ''}${starOf(id) ? ', star: true' : ''} },`)
    return `  { title: '${title}', badge: '${badge}', levels: [\n${list.join('\n')}\n  ] },`
  })
  await expect(`// Written by outline.test.ts from levels.ts and stars.ts. Do not change it by hand.

export interface LevelName {
  id: string
  title: string
  /** The part that a card explains when the level opens. */
  introduces?: string
  /** It has a second problem. */
  star?: boolean
}

/** All chapters and levels with nothing but their names. So the map opens before the levels themselves are loaded. */
export const outline: { title: string; badge: string; levels: LevelName[] }[] = [
${lines.join('\n')}
]

export const names = outline.flatMap((c) => c.levels)
export const chapterIn = (id: string) => outline.findIndex((c) => c.levels.some((l) => l.id === id))
`).toMatchFileSnapshot('./outline.ts')
})
