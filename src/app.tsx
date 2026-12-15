import { lazy, Suspense, useState } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { signOut, useAccess } from './auth'
import { Entrance, Login } from './login'
import { LoadBoundary } from './load-boundary'
import { Button } from './ui'

const Journal = lazy(() => import('./journal'))

export function App() {
  const { access, retry, email } = useAccess()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const { pathname } = useLocation()

  async function leave() {
    if (busy) return
    setError(null)
    setBusy(true)
    setError(await signOut())
    setBusy(false)
  }

  switch (access.kind) {
    case 'unconfigured':
      return <Entrance><div className="entrance-content">
        <h1>ورود در دسترس نیست</h1>
        <p>تنظیمات اتصال به سرویس ورود کامل نیست.</p>
      </div></Entrance>
    case 'loading':
      return <Entrance><div className="entrance-content" role="status">
        <p className="flex items-center gap-3"><span className="spinner" aria-hidden="true" />در حال بررسی دسترسی…</p>
      </div></Entrance>
    case 'signed-out':
      return pathname === '/login' ? <Login /> : <Navigate to="/login" replace />
    case 'failed':
    case 'denied':
      return <Entrance><div className="entrance-content">
        <h1>{access.kind === 'denied' ? 'دسترسی به دفتر ممکن نیست' : 'بررسی دسترسی انجام نشد'}</h1>
        <p>{access.kind === 'denied' ? 'برای این حساب نمایهٔ فعال تعریف نشده است.' : 'ارتباط با دفتر برقرار نشد. دوباره تلاش کنید.'}</p>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="status-actions">
          {access.kind === 'failed' && <Button disabled={busy} onClick={retry}>تلاش دوباره</Button>}
          <Button className="button-outline" disabled={busy} onClick={() => void leave()}>
            {busy ? 'در حال خروج…' : 'خروج از حساب'}
          </Button>
        </div>
      </div></Entrance>
    case 'authorized':
      if (pathname === '/login') return <Navigate to="/" replace />
      return <LoadBoundary><Suspense fallback={<Entrance><p className="entrance-content" role="status">در حال باز کردن دفتر…</p></Entrance>}>
        <Journal email={email} key={access.profile.id} profile={access.profile} busy={busy} error={error} onSignOut={() => void leave()} />
      </Suspense></LoadBoundary>
  }
}
