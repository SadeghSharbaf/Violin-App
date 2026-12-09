import {
  BookOpen, CalendarCheck, CalendarDays, ChartNoAxesCombined, Crosshair, House, Star, Target, TriangleAlert,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useLayoutEffect, useRef } from 'react'
import type { CSSProperties } from 'react'
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import musicStand from './assets/music-stand.jpg'
import { APP_SUBTITLE, LOCALE, TIME_ZONE } from './config'
import type { Profile, Role } from './database'
import { AccountMenu, BrandMark, Ornament, Wordmark } from './ui'

const roleLabels = { student: 'هنرجو', instructor: 'مدرس' }
const dateFormat = new Intl.DateTimeFormat(LOCALE, { dateStyle: 'full', timeZone: TIME_ZONE })
const tehranCivilDate = new Intl.DateTimeFormat('sv-SE', {
  year: 'numeric', month: '2-digit', day: '2-digit', timeZone: TIME_ZONE,
})

function upcomingSunday(today: Date) {
  const [year = 0, month = 1, day = 1] = tehranCivilDate.format(today).split('-').map(Number)
  const sunday = new Date(Date.UTC(year, month - 1, day, 12))
  sunday.setUTCDate(sunday.getUTCDate() + (7 - sunday.getUTCDay()) % 7)
  return sunday
}

const destinations = [
  { path: '/', label: 'خانه', icon: House },
  { path: '/growth', label: 'روند رشد', icon: ChartNoAxesCombined, empty: 'هنوز گزارشی از روند رشد ثبت نشده است.' },
  { path: '/lessons', label: 'کلاس‌ها', icon: CalendarDays, empty: 'هنوز کلاسی در دفتر ثبت نشده است.' },
  { path: '/journal', label: 'دفتر رشد', icon: BookOpen, empty: 'دفتر رشد هنوز یادداشتی ندارد.' },
] as const

const goals = { title: 'هدف‌های ماهانه', empty: 'هنوز هدفی برای این ماه تعیین نشده است.', icon: Target }

type JournalSection = { title: string; empty: string; icon: LucideIcon; date?: string }

const studentSections: JournalSection[] = [
  { title: 'تمرین امروز', empty: 'هنوز تمرینی برای امروز ثبت نشده است.', icon: CalendarCheck },
  { title: 'تمرکز این هفته', empty: 'مدرس هنوز اولویت تمرین این هفته را مشخص نکرده است.', icon: Crosshair },
  { title: 'اشتباه‌های فعال', empty: 'هنوز اشتباهی برای پیگیری ثبت نشده است.', icon: TriangleAlert },
  goals,
  { title: 'آخرین ارزیابی مدرس', empty: 'هنوز ارزیابی‌ای از مدرس ثبت نشده است.', icon: Star },
]

function instructorSections(today: Date): JournalSection[] {
  return [
    { title: 'تمرین هفتگی هنرجو', empty: 'هنوز تمرینی برای این هفته ثبت نشده است.', icon: ChartNoAxesCombined },
    {
      title: 'کلاس پیش رو',
      empty: 'هنوز جلسه‌ای ثبت نشده است.',
      date: dateFormat.format(upcomingSunday(today)),
      icon: CalendarDays,
    },
    { title: 'اشتباه‌های نیازمند بازبینی', empty: 'هنوز اشتباهی برای بازبینی ثبت نشده است.', icon: TriangleAlert },
    { title: 'آخرین ارزیابی کلاس', empty: 'هنوز ارزیابی‌ای برای کلاس ثبت نشده است.', icon: Star },
    goals,
  ]
}

function JournalHome({ role, displayName }: { role: Role; displayName: string }) {
  const today = new Date()
  const isStudent = role === 'student'
  const sections = isStudent ? studentSections : instructorSections(today)

  return (
    <>
      <div className="page-intro">
        <h1>{isStudent ? 'سلام، ' : 'سلام استاد، '}<bdi>{displayName}</bdi></h1>
        <p className="date-line">{dateFormat.format(today)}</p>
        <Ornament />
      </div>
      <div className="section-grid">
        {sections.map(({ title, empty, icon: Icon, date }) => (
          <section className="journal-section" key={title}>
            <Icon className="section-icon" size={23} strokeWidth={1.6} aria-hidden="true" />
            <div>
              <h2>{title}</h2>
              <p>{empty}</p>
              {date && (
                <span className="lesson-date">
                  <CalendarDays size={15} aria-hidden="true" />
                  <span>نوبت معمول کلاس · {date}</span>
                </span>
              )}
            </div>
          </section>
        ))}
      </div>
    </>
  )
}

type DestinationPage = Extract<(typeof destinations)[number], { empty: string }>

function EmptyPage({ destination }: { destination: DestinationPage }) {
  return (
    <>
      <div className="page-intro">
        <h1>{destination.label}</h1>
        <Ornament />
      </div>
      <div className="empty-page">
        <img src={musicStand} alt="" width={320} height={320} decoding="async" />
        <p>{destination.empty}</p>
      </div>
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
  profile: Pick<Profile, 'display_name' | 'role'>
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
            <Route index element={<JournalHome role={profile.role} displayName={profile.display_name} />} />
            {destinations.map((destination) => 'empty' in destination && (
              <Route key={destination.path} path={destination.path} element={<EmptyPage destination={destination} />} />
            ))}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </div>
      </main>
      <JournalNavigation pathname={pathname} />
    </div>
  )
}
