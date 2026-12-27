import '@fontsource/barlow/latin-400.css'
import '@fontsource/barlow/latin-400-italic.css'
import '@fontsource/barlow/latin-500.css'
import '@fontsource/barlow/latin-600.css'
import '@fontsource/barlow/latin-600-italic.css'
import '../../src/styles.css'
import './bar.css'
import { createRoot } from 'react-dom/client'
import { App } from '../../src/App'
import { installBuiltIn, loadPacks } from '../../src/packs/content'
import { nameDatabase } from '../../src/storage/db'
import { nextcloudBar } from './Bar'
import { placeOf } from './dav'

// The app as Nextcloud shows it. The standalone app starts in src/main.tsx and contains nothing of this folder.
const root = document.getElementById('root')!
const place = placeOf(root)
// Everybody who signs in to this Nextcloud in this browser has a library of their own.
nameDatabase(`rope-canvas-nextcloud-${place.user}`)
installBuiltIn()
void loadPacks().catch(() => undefined)
createRoot(root).render(<App host={nextcloudBar(place)} />)
