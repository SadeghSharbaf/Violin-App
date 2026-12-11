import { useEffect, useState } from 'react'
import { Button } from './ui'

type InstallPrompt = Event & { prompt: () => Promise<unknown> }
function canPrompt(event: Event): event is InstallPrompt {
  return 'prompt' in event && typeof event.prompt === 'function'
}

export function AppStatus() {
  const [online, setOnline] = useState(() => navigator.onLine)
  const [install, setInstall] = useState<InstallPrompt | null>(null)
  const [worker, setWorker] = useState<ServiceWorker | null>(null)
  const [updating, setUpdating] = useState(false)

  useEffect(() => {
    const sync = () => setOnline(navigator.onLine)
    const capture = (event: Event) => {
      if (!canPrompt(event)) return
      event.preventDefault()
      setInstall(event)
    }
    const installed = () => setInstall(null)
    window.addEventListener('online', sync)
    window.addEventListener('offline', sync)
    window.addEventListener('beforeinstallprompt', capture)
    window.addEventListener('appinstalled', installed)
    return () => {
      window.removeEventListener('online', sync)
      window.removeEventListener('offline', sync)
      window.removeEventListener('beforeinstallprompt', capture)
      window.removeEventListener('appinstalled', installed)
    }
  }, [])

  useEffect(() => {
    if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
    const serviceWorker = navigator.serviceWorker
    const base = new URL(import.meta.env.BASE_URL, window.location.href)
    const listeners = new AbortController()
    const { signal } = listeners
    void serviceWorker.register(new URL('sw.js', base), { scope: base.pathname, updateViaCache: 'none' })
      .then((registration) => {
        if (signal.aborted) return
        const update = () => setWorker(serviceWorker.controller ? registration.waiting : null)
        const watch = () => {
          registration.installing?.addEventListener('statechange', update, { signal })
          update()
        }
        registration.addEventListener('updatefound', watch, { signal })
        watch()
        window.addEventListener('focus', () => { void registration.update().catch(() => undefined) }, { signal })
      })
      .catch(() => { /* The online app works when service workers are unavailable. */ })
    return () => listeners.abort()
  }, [])

  async function promptInstall() {
    if (!install) return
    setInstall(null)
    try { await install.prompt() } catch { /* The browser may dismiss the prompt. */ }
  }

  function applyUpdate() {
    if (!worker || updating) return
    const reload = () => window.location.reload()
    navigator.serviceWorker.addEventListener('controllerchange', reload, { once: true })
    setUpdating(true)
    worker.postMessage('ACTIVATE_UPDATE')
  }

  if (online && !worker && !install) return null
  return <aside className="app-status" aria-label="وضعیت برنامه">
    {!online && <p role="status">اتصال قطع است. برای دسترسی به داده‌ها و ثبت تمرین به اینترنت نیاز دارید.</p>}
    {worker && <div><p role="status">نسخهٔ تازه آماده است.</p><Button className="button-outline" disabled={updating} onClick={applyUpdate}>به‌روزرسانی و بارگذاری دوباره</Button></div>}
    {!worker && install && <Button className="button-outline" onClick={() => void promptInstall()}>نصب کرسندو</Button>}
  </aside>
}
