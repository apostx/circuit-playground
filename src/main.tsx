import '@fontsource-variable/figtree'
import '@fontsource-variable/fredoka'
import '@fontsource-variable/outfit'
import './themes.css'
import './styles.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { applyTheme, currentTheme } from './theme'

applyTheme(currentTheme())

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
