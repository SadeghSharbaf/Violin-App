import { BookOpen, CalendarDays, ChartNoAxesCombined, House } from 'lucide-react'
import { useLayoutEffect, useRef } from 'react'
import type { CSSProperties } from 'react'
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import musicStand from './assets/music-stand.jpg'
import { PracticeWorkspace } from './practice'
import { APP_SUBTITLE, LOCALE, TIME_ZONE } from './config'
import type { Profile, Role } from './database'
import { AccountMenu, BrandMark, Card, Ornament, Wordmark } from './ui'

const roleLabels = { student: 'هنرجو', instructor: 'مدرس' }

const destinations = [
  { path: '/', label: 'خانه', icon: House },
  { path: '/growth', label: 'روند رشد', icon: ChartNoAxesCombined, empty: 'هنوز گزارشی از روند رشد ثبت نشده است.' },
  { path: '/lessons', label: 'کلاس‌ها', icon: CalendarDays, empty: 'هنوز کلاسی در دفتر ثبت نشده است.' },
  { path: '/journal', label: 'دفتر رشد', icon: BookOpen, empty: 'دفتر رشد هنوز یادداشتی ندارد.' },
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

type DestinationPage = Extract<(typeof destinations)[number], { empty: string }>

function EmptyPage({ destination, userId, role }: { destination: DestinationPage; userId: string; role: Role }) {
  if (destination.path === '/growth') return <PracticeWorkspace userId={userId} role={role} growth />
  return (
    <>
      <div className="page-intro">
        <h1>{destination.label}</h1>
        <Ornament />
      </div>
      <Card className="empty-page">
        <img src={musicStand} alt="" width={320} height={320} decoding="async" />
        <p>{destination.empty}</p>
      </Card>
    </>
  )
}

function JournalNavigation({ pathname }: { pathname: string }) {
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
          </Link>
        ))}
      </div>
    </nav>
  )
}

export function Journal({ profile, busy, error, onSignOut }: {
  profile: Pick<Profile, 'id' | 'display_name' | 'role'>
  busy: boolean
  error: string | null
  onSignOut: () => void
}) {
  const { pathname } = useLocation()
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
          <AccountMenu name={profile.display_name} role={roleLabels[profile.role]} busy={busy} onSignOut={onSignOut} />
        </div>
      </header>
      <main className="shell-width journal-main" ref={main} tabIndex={-1}>
        {error && <p className="error mb-4" role="alert">{error}</p>}
        <div className="journal-page" key={pathname}>
          <Routes>
            <Route index element={<JournalHome role={profile.role} userId={profile.id} name={profile.display_name} />} />
            {destinations.map((destination) => 'empty' in destination && (
              <Route key={destination.path} path={destination.path} element={<EmptyPage destination={destination} userId={profile.id} role={profile.role} />} />
            ))}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </div>
      </main>
      <JournalNavigation pathname={pathname} />
    </div>
  )
}
