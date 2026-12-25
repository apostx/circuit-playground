import '@fontsource-variable/baloo-2'
import '@fontsource-variable/figtree'
import '@fontsource-variable/outfit'
import './themes.css'
import './styles.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { applyTheme, currentTheme } from './theme'
import { keepUpToDate } from './update'

applyTheme(currentTheme())
// Before the app, so that it hears about a new screen first.
keepUpToDate()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
