import { BookOpen, CalendarDays, ChartNoAxesColumnIncreasing, House } from 'lucide-react'
import { lazy, Suspense, useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { PracticeWorkspace } from './practice'
import { LoadBoundary } from './load-boundary'
import { unread, useCommunication } from './communication-data'
import { APP_SUBTITLE, LOCALE, TIME_ZONE } from './config'
import type { Profile, Role } from './database'
import { AccountMenu, Badge, BrandMark, Ornament, Wordmark } from './ui'

const Growth = lazy(() => import('./growth'))
const ClassesHub=lazy(()=>import('./classes-hub'))
const MistakeBank = lazy(() => import('./feedback').then((module) => ({ default: module.MistakeBank })))
const DataExport = lazy(() => import('./data-export'))

const roleLabels = { student: 'هنرجو', instructor: 'مدرس' }

const destinations = [
  { path: '/', label: 'خانه', icon: House },
  { path: '/lessons', label: 'کلاس‌ها', icon: CalendarDays },
  { path: '/growth', label: 'روند رشد', icon: ChartNoAxesColumnIncreasing },
  { path: '/journal', label: 'دفتر رشد', icon: BookOpen },
] as const

function JournalHome({ role, userId, name }: { role: Role; userId: string; name: string }) {
  return <>
    <div className="home-greeting">
      <h1>سلام، <bdi>{name}</bdi></h1>
      <p><CalendarDays size={17} aria-hidden="true" />{new Intl.DateTimeFormat(LOCALE, { dateStyle: 'full', timeZone: TIME_ZONE }).format(new Date())}</p>
      <Ornament />
    </div>
    <PracticeWorkspace userId={userId} role={role} />
  </>
}

function JournalNavigation({ pathname, unreadCount }: { pathname: string; unreadCount:number }) {
  const currentPath = pathname.replace(/\/+$/, '').toLowerCase() || '/'
  const activeIndex = destinations.findIndex(({ path }) => path === currentPath)
  // The lens starts on the right, and each leftward step is one tab wide.
  const position: CSSProperties & { '--nav-offset': string } = { '--nav-offset': `${-100 * activeIndex}%` }

  return (
    <nav className="journal-nav" aria-label="ناوبری دفتر">
      <div className="nav-inner">
        {activeIndex >= 0 && <span className="nav-lens-track" style={position} aria-hidden="true" />}
        {destinations.map(({ path, label, icon: Icon }, index) => (
          <Link key={path} to={path} aria-current={index === activeIndex ? 'page' : undefined} className="nav-link">
            <Icon className="nav-icon" size={22} strokeWidth={1.7} aria-hidden="true" />
            <span>{label}</span>
            {path==='/lessons'&&unreadCount>0&&<Badge className="communication-dot" aria-label="پیام یا تکلیف تازه">{new Intl.NumberFormat(LOCALE).format(unreadCount)}</Badge>}
          </Link>
        ))}
      </div>
    </nav>
  )
}

export default function Journal({ profile, busy, error, onSignOut }: {
  profile: Pick<Profile, 'id' | 'display_name' | 'role'>
  busy: boolean
  error: string | null
  onSignOut: () => void
}) {
  const { pathname } = useLocation()
  const {data:counts}=useCommunication(unread)
  const unreadCount=counts?counts.chat+counts.questions+counts.notes+counts.tasks:0
  const [exportOpen, setExportOpen] = useState(false)
  const main = useRef<HTMLElement>(null)
  const previous = useRef(pathname)

  useLayoutEffect(() => {
    if (previous.current === pathname) return
    previous.current = pathname
    window.scrollTo(0, 0)
    main.current?.focus({ preventScroll: true })
  }, [pathname])

  return (
    <div className="journal">
      <header className="journal-header">
        <div className="shell-width header-inner">
          <BrandMark />
          <Link className="journal-brand" to="/">
            <Wordmark />
            <span>{APP_SUBTITLE}</span>
          </Link>
          <AccountMenu name={profile.display_name} role={roleLabels[profile.role]} busy={busy} onSignOut={onSignOut} onExport={() => setExportOpen(true)} />
        </div>
      </header>
      <main className="shell-width journal-main" ref={main} tabIndex={-1}>
        {error && <p className="error mb-4" role="alert">{error}</p>}
        <div className="journal-page" key={pathname}>
          <LoadBoundary><Suspense fallback={<p className="practice-loading" role="status">در حال بارگذاری…</p>}>
          <Routes>
            <Route index element={<JournalHome role={profile.role} userId={profile.id} name={profile.display_name} />} />
            <Route path="/growth" element={<Growth role={profile.role} userId={profile.id} />} />
            <Route path="/lessons" element={<ClassesHub person={profile} counts={counts}/>} />
            <Route path="/journal" element={<MistakeBank role={profile.role} userId={profile.id} />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          </Suspense></LoadBoundary>
        </div>
      </main>
      <JournalNavigation pathname={pathname} unreadCount={unreadCount}/>
      {exportOpen && <LoadBoundary><Suspense fallback={<p className="sr-only" role="status">در حال آماده‌سازی…</p>}>
        <DataExport userId={profile.id} role={profile.role} close={() => setExportOpen(false)} />
      </Suspense></LoadBoundary>}
    </div>
  )
}
