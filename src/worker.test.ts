import { beforeEach, describe, expect, it, vi } from 'vitest'

const HOME = 'https://site.test/play/'
/** What the server answers. A missing entry means that there is no network. */
let server: Record<string, string>
let stores: Map<string, Map<string, Response>>
let act: Record<string, (e: unknown) => void>

const open = async (name: string) => {
  const store = stores.get(name) ?? new Map<string, Response>()
  stores.set(name, store)
  const full = (url: string) => new URL(url, HOME).href
  return {
    match: async (url: string) => store.get(full(url))?.clone(),
    put: async (url: string, r: Response) => void store.set(full(url), r),
    addAll: async (urls: string[]) => {
      for (const url of urls) store.set(full(url), await load(full(url)))
    },
  }
}
const load = async (what: string | { url: string }) => {
  const url = typeof what === 'string' ? what : what.url
  if (!(url in server)) throw new TypeError('no network')
  return new Response(server[url])
}
const send = async (type: string) => {
  let work: Promise<unknown> = Promise.resolve()
  act[type]({ waitUntil: (p: Promise<unknown>) => (work = p) })
  await work
}
/** The answer of the worker, or null when it leaves a request to the browser. */
const ask = async (url: string, mode = 'cors', method = 'GET') => {
  let answer: Promise<Response> | null = null
  act.fetch({ request: { url, mode, method }, respondWith: (r: Promise<Response>) => (answer = r) })
  return answer && (await (await answer as Response).text())
}

beforeEach(async () => {
  server = { [HOME]: 'page 1', [`${HOME}__FILES__`]: 'file 1' }
  stores = new Map([['another page', new Map()], ['circuit-playground old', new Map()]])
  act = {}
  vi.resetModules()
  vi.stubGlobal('location', new URL('sw.js', HOME))
  vi.stubGlobal('fetch', load)
  vi.stubGlobal('caches', { open, keys: async () => [...stores.keys()], delete: async (name: string) => stores.delete(name) })
  vi.stubGlobal('self', { skipWaiting: async () => {}, clients: { claim: async () => {} }, addEventListener: (type: string, f: (e: unknown) => void) => (act[type] = f) })
  await import('./worker')
  await send('install')
  await send('activate')
})

describe('without a network', () => {
  it('opens the page and its files', async () => {
    server = {}
    expect(await ask(HOME, 'navigate')).toBe('page 1')
    expect(await ask(`${HOME}index.html`, 'navigate')).toBe('page 1')
    expect(await ask(`${HOME}__FILES__`)).toBe('file 1')
  })

  it('has what was used before', async () => {
    server[`${HOME}assets/rare.woff2`] = 'font'
    expect(await ask(`${HOME}assets/rare.woff2`)).toBe('font')
    server = {}
    expect(await ask(`${HOME}assets/rare.woff2`)).toBe('font')
  })
})

describe('with a network', () => {
  it('shows a new page at once', async () => {
    server[HOME] = 'page 2'
    expect(await ask(HOME, 'navigate')).toBe('page 2')
  })

  it('does not wait forever for a slow one', async () => {
    vi.useFakeTimers()
    vi.stubGlobal('fetch', () => new Promise(() => {}))
    const page = ask(HOME, 'navigate')
    await vi.advanceTimersByTimeAsync(5000)
    expect(await page).toBe('page 1')
    vi.useRealTimers()
  })

  it('stays out of everything else', async () => {
    expect(await ask(`${HOME}?123`)).toBeNull()
    expect(await ask('https://site.test/other/', 'navigate')).toBeNull()
    expect(await ask('https://elsewhere.test/assets/a.js')).toBeNull()
    expect(await ask(HOME, 'cors', 'POST')).toBeNull()
  })

  it('only throws away its own old copies', () => {
    expect([...stores.keys()]).toEqual(['another page', 'circuit-playground __VERSION__'])
  })
})
