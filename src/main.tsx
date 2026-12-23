import '@fontsource/barlow/latin-400.css'
import '@fontsource/barlow/latin-400-italic.css'
import '@fontsource/barlow/latin-500.css'
import '@fontsource/barlow/latin-600.css'
import '@fontsource/barlow/latin-600-italic.css'
import './styles.css'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { installBuiltIn, loadPacks } from './packs/content'

// Content packs: those built in at once, those imported on this device as soon as storage answers.
installBuiltIn()
void loadPacks().catch(() => undefined)
createRoot(document.getElementById('root')!).render(<App />)

if (import.meta.env.PROD && 'serviceWorker' in navigator) void navigator.serviceWorker.register('./sw.js')
// Ask the browser not to evict local designs when disk space runs low.
void navigator.storage?.persist?.()
