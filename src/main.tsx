import '@fontsource-variable/baloo-2'
import '@fontsource-variable/figtree'
import '@fontsource-variable/outfit'
import './themes.css'
import './styles.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { watchInstall } from './install'
import { applyTheme, currentTheme } from './theme'
import { keepUpToDate } from './update'

applyTheme(currentTheme())
// Every screen decides for itself where it opens.
history.scrollRestoration = 'manual'
// Before the app, so that it hears about a new screen first.
keepUpToDate()
watchInstall()
// After everything else is loaded: the copy for days without a network can wait. Without it, the page works as before.
if (import.meta.env.PROD && 'serviceWorker' in navigator) addEventListener('load', () => void navigator.serviceWorker.register('./sw.js').catch(() => {}))

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
