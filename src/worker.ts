/**
 * The service worker. It runs next to the page, keeps a copy of all its files, and so opens it without a network.
 * With a network, the page itself always comes from there, so `update.ts` finds new versions as before.
 */

/** The two events that the types of a page do not know. */
interface LastingEvent extends Event {
  waitUntil(work: Promise<unknown>): void
}
interface FetchEvent extends LastingEvent {
  request: Request
  respondWith(response: Promise<Response>): void
}
interface Worker {
  skipWaiting(): Promise<void>
  clients: { claim(): Promise<void> }
  addEventListener(type: 'install' | 'activate', act: (e: LastingEvent) => void): void
  addEventListener(type: 'fetch', act: (e: FetchEvent) => void): void
}
const worker = self as unknown as Worker
// Types and tests see a module. The build leaves nothing of this line.
export {}

// The build writes these two, see `vite.config.ts`.
const VERSION = '__VERSION__'
const FILES = '__FILES__'.split(' ')

/** Other pages of the same site share this storage, so only what starts like this is ours. */
const OURS = 'circuit-playground '
const COPY = OURS + VERSION
const HOME = new URL('./', location.href).href
/** With a very slow network, the copy comes first after this many milliseconds. */
const PATIENCE = 4000

async function install() {
  const page = await fetch(HOME, { cache: 'no-store' })
  const html = await page.clone().text()
  // For some minutes after a new version is published, the server may still hand out the old page. It would look for files that are gone.
  const needed = html.match(/assets\/[\w-]+\.js/g) ?? []
  if (!page.ok || !needed.every((f) => FILES.includes(f))) throw new Error('The page and its files are from different versions.')
  const copy = await caches.open(COPY)
  await copy.addAll(FILES)
  await copy.put(HOME, page)
  await worker.skipWaiting()
}

async function cleanUp() {
  const old = (await caches.keys()).filter((name) => name.startsWith(OURS) && name !== COPY)
  await Promise.all(old.map((name) => caches.delete(name)))
  await worker.clients.claim()
}

async function openPage(request: Request): Promise<Response> {
  const fresh = fetch(request)
  const copy = await (await caches.open(COPY)).match(HOME)
  if (!copy) return fresh
  const late = new Promise<null>((resolve) => setTimeout(() => resolve(null), PATIENCE))
  const page = await Promise.race([fresh.catch(() => null), late])
  return page && page.status < 500 ? page : copy
}

/** The name of a built file changes with its content, so a copy is always right. */
async function openFile(request: Request): Promise<Response> {
  const copy = await caches.open(COPY)
  const found = await copy.match(request.url)
  if (found) return found
  const fresh = await fetch(request)
  if (fresh.status === 200) await copy.put(request.url, fresh.clone())
  return fresh
}

worker.addEventListener('install', (e) => e.waitUntil(install()))
worker.addEventListener('activate', (e) => e.waitUntil(cleanUp()))
worker.addEventListener('fetch', (e) => {
  const { request } = e
  const [url] = request.url.split('#')
  if (request.method !== 'GET') return
  if (request.mode === 'navigate') {
    if (url === HOME || url === `${HOME}index.html`) e.respondWith(openPage(request))
  } else if (url.startsWith(`${HOME}assets/`) || FILES.some((f) => HOME + f === url)) e.respondWith(openFile(request))
})
