import { ArrowRight, MessageCircle, UserRound, BookOpen, CalendarDays, ChartNoAxesColumnIncreasing, House } from 'lucide-react'
import { lazy, Suspense, useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { PracticeWorkspace } from './practice'
import { LoadBoundary } from './load-boundary'
import { unread, useCommunication } from './communication-data'
import { APP_SUBTITLE, LOCALE } from './config'
import { formatJalaliWeekday } from './jalali-date'
import type { Profile, Role } from './database'
import { Button, Badge, BrandMark, Ornament, Wordmark } from './ui'

const Growth = lazy(() => import('./growth'))
const ClassesHub=lazy(()=>import('./classes-hub'))
const MistakeBank = lazy(() => import('./feedback').then((module) => ({ default: module.MistakeBank })))
const DataExport = lazy(() => import('./data-export'))

const Chat = lazy(() => import('./classes-hub').then(module => ({ default: module.Chat })))
const ProfilePage = lazy(() => import('./profile'))

function SecondaryHeading({ title }: { title: string }) {
  const { state } = useLocation()
  const navigate = useNavigate()
  return <header className="secondary-heading">
    <Button className="icon-button" aria-label="بازگشت" onClick={() => {
      if (state?.fromHeader) void navigate(-1)
      else void navigate('/', { replace: true })
    }}><ArrowRight size={20} /></Button>
    <h1>{title}</h1>
  </header>
}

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
      <p><CalendarDays size={17} aria-hidden="true" />{formatJalaliWeekday(new Date())}</p>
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
            {path==='/lessons'&&unreadCount>0&&<Badge className="communication-dot" aria-label="مورد تازه در کلاس‌ها">{new Intl.NumberFormat(LOCALE).format(unreadCount)}</Badge>}
          </Link>
        ))}
      </div>
    </nav>
  )
}

export default function Journal({ email, profile, busy, error, onSignOut }: {
  email: string | undefined
  profile: Pick<Profile, 'id' | 'display_name' | 'role'>
  busy: boolean
  error: string | null
  onSignOut: () => void
}) {
  const { pathname, state } = useLocation()
  const inProfile = /^\/profile\/?$/i.test(pathname)
  const {data:counts}=useCommunication(unread)
  const chatCount = counts?.chat ?? 0
  const chatLabel = chatCount ? 'گفتگوی خصوصی، ' + chatCount.toLocaleString(LOCALE) + ' پیام خوانده‌نشده' : 'گفتگوی خصوصی'
  const inChat = /^\/chat\/?$/i.test(pathname)
  const unreadCount=counts?counts.questions+counts.notes+counts.tasks:0
  const [exportOpen, setExportOpen] = useState(false)
  const main = useRef<HTMLElement>(null)
  const previous = useRef(pathname)

  useLayoutEffect(() => {
    const viewport = window.visualViewport
    const container = main.current
    if (!viewport || !container || !/^\/(chat|profile)\/?$/i.test(pathname)) return
    function updateViewport() {
      if (!viewport || !container) return
      container.style.setProperty('--visible-height', viewport.height + 'px')
      container.style.setProperty('--visible-top', viewport.offsetTop + 'px')
      const field = document.activeElement
      if (field instanceof HTMLInputElement && field.closest('dialog[open]')) {
        field.scrollIntoView({ block: 'nearest' })
      }
    }
    updateViewport()
    viewport.addEventListener('resize', updateViewport)
    viewport.addEventListener('scroll', updateViewport)
    return () => {
      viewport.removeEventListener('resize', updateViewport)
      viewport.removeEventListener('scroll', updateViewport)
      container.style.removeProperty('--visible-height')
      container.style.removeProperty('--visible-top')
    }
  }, [pathname])

  useLayoutEffect(() => {
    if (previous.current === pathname) return
    previous.current = pathname
    window.scrollTo(0, 0)
    main.current?.focus({ preventScroll: true })
  }, [pathname])

  return (
    <div className={inChat ? "journal conversation" : "journal"}>
      <header className="journal-header">
        <div className="shell-width header-inner">
          <BrandMark />
          <Link className="journal-brand" to="/">
            <Wordmark />
            <span>{APP_SUBTITLE}</span>
          </Link>
          <div className="header-actions">
            <Link to="/chat" replace={inChat} state={{ fromHeader: inChat ? state?.fromHeader : true }} className="button icon-button" aria-label={chatLabel}>
              <MessageCircle size={20} aria-hidden="true" />
              {chatCount > 0 && <Badge className="chat-count" aria-hidden="true">{chatCount > 99 ? '۹۹+' : chatCount.toLocaleString(LOCALE)}</Badge>}
            </Link>
            <Link to="/profile" replace={inProfile} state={{ fromHeader: inProfile ? state?.fromHeader : true }} className="button icon-button" aria-label="حساب کاربری">
              <UserRound size={20} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </header>
      <main className="shell-width journal-main" ref={main} tabIndex={-1}>
        {error && <p className="error mb-4" role="alert">{error}</p>}
        <div className="journal-page" key={pathname}>
          <LoadBoundary><Suspense fallback={<p className="practice-loading" role="status">در حال بارگذاری…</p>}>
          <Routes>
            <Route index element={<JournalHome role={profile.role} userId={profile.id} name={profile.display_name} />} />
            <Route path="/chat" element={<section className="chat-page">
              <SecondaryHeading title="گفتگوی خصوصی" />
              <Chat person={profile} />
            </section>} />
            <Route path="/profile" element={<div className="profile-page">
              <SecondaryHeading title="حساب کاربری" />
              <ProfilePage profile={profile} email={email} busy={busy} onSignOut={onSignOut} onExport={() => setExportOpen(true)} />
            </div>} />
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
