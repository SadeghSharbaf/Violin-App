import '@fontsource-variable/vazirmatn'
import '@fontsource-variable/cormorant-garamond/wght-italic.css'
import './styles.css'
import './crescendo.css'
import { createRoot } from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import { App } from './app'

createRoot(document.getElementById('root')!).render(
  <HashRouter>
    <App />
  </HashRouter>,
)
