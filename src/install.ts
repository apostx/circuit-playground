import { useSyncExternalStore } from 'react'

/** Browsers that can install a page tell it so with this event. */
interface InstallEvent extends Event {
  prompt(): Promise<unknown>
}

let offer: InstallEvent | null = null
const watchers = new Set<() => void>()
const change = (next: InstallEvent | null) => {
  offer = next
  watchers.forEach((tell) => tell())
}

/** Starts listening. The event can come before anything is drawn. */
export function watchInstall() {
  addEventListener('beforeinstallprompt', (e) => {
    // The page has a button of its own for it.
    e.preventDefault()
    change(e as InstallEvent)
  })
  addEventListener('appinstalled', () => change(null))
}

/** Asks the browser to install the page. Each offer works only once. */
const install = () => {
  void offer?.prompt()
  change(null)
}

const watch = (tell: () => void) => {
  watchers.add(tell)
  return () => watchers.delete(tell)
}

/** What installs the page, or null when that is not possible or already done. */
export const useInstall = () => (useSyncExternalStore(watch, () => offer, () => null) ? install : null)
