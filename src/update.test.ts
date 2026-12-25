import { describe, expect, it } from 'vitest'
import { versionOf } from './update'

const page = (js: string, css: string) => `<!doctype html><head><script type="module" crossorigin src="./assets/index-${js}.js"></script><link rel="stylesheet" crossorigin href="./assets/index-${css}.css"></head>`

describe('version of a page', () => {
  it('changes with the code and with the styles', () => {
    expect(versionOf(page('D3_a-x', 'B1'))).toBe('assets/index-B1.css assets/index-D3_a-x.js')
    expect(versionOf(page('A', 'B'))).not.toBe(versionOf(page('A2', 'B')))
    expect(versionOf(page('A', 'B'))).not.toBe(versionOf(page('A', 'B2')))
  })

  it('does not depend on how the browser writes the page down', () => {
    expect(versionOf('<link href="./assets/index-B.css"><script src="./assets/index-A.js">')).toBe(versionOf(page('A', 'B')))
  })

  it('is empty for anything that is not this page', () => {
    expect(versionOf('<h1>Sign in to the network</h1>')).toBe('')
    expect(versionOf('<script type="module" src="/src/main.tsx"></script>')).toBe('')
  })
})
