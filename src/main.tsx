import criticalFont from '@fontsource-variable/vazirmatn/files/vazirmatn-arabic-wght-normal.woff2?url'
import './fonts.css'
import './styles.css'
import './crescendo.css'
import { createRoot } from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import { App } from './app'
import { AppStatus } from './app-status'

const preload = document.createElement('link')
preload.rel = 'preload'
preload.as = 'font'
preload.type = 'font/woff2'
preload.crossOrigin = 'anonymous'
preload.href = criticalFont
document.head.append(preload)

createRoot(document.getElementById('root')!).render(
  <HashRouter>
    <AppStatus />
    <App />
  </HashRouter>,
)
