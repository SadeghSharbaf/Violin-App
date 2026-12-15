import { CalendarDays, ChevronLeft, ClipboardCheck, ListChecks } from 'lucide-react'
import { Link } from 'react-router-dom'
import { LOCALE, TIME_ZONE } from './config'
import type { Role } from './database'
import { recurrence, recurrenceLabel, useTeachingSummary } from './feedback-data'
import { formatDuration } from './practice-data'
import { Button, Card } from './ui'

const number = new Intl.NumberFormat(LOCALE)
const dateFormat = new Intl.DateTimeFormat(LOCALE, { dateStyle: 'medium', timeZone: TIME_ZONE })
const dateLabel = (value: string) => dateFormat.format(new Date(value + 'T12:00:00+03:30'))

export function TeachingSummary({ role }: { role: Role }) {
  const { data, error, refresh } = useTeachingSummary(role)
  if (!data) return <p className="feedback-meta" role={error ? 'alert' : 'status'}>{error ?? 'در حال دریافت خلاصهٔ آموزش…'} {error && <Button className="button-outline" onClick={refresh}>تلاش دوباره</Button>}</p>
  const active = data.mistakes.filter((item) => item.status !== 'resolved')
  const awaiting = active.filter((item) => item.status === 'awaiting_review')
  const important = active.map((item) => ({ item, ...recurrence(item, data.lessons, data.observations) }))
    .sort((a,b) => Number(b.item.status === 'awaiting_review') - Number(a.item.status === 'awaiting_review') || b.current - a.current || b.total - a.total)
    .slice(0, 3)
  const latest = data.lessons.find((lesson) => lesson.status === 'completed')
  const upcoming = data.upcoming
  const corrections = data.exercises
  return <div className="teaching-summary feedback-stack">
    <Card className="feedback-card">
      <h2 className="feedback-icon-title"><ListChecks size={20} aria-hidden="true" />اشتباه‌های فعال</h2>
      <p className="feedback-meta">{number.format(active.length)} فعال · {number.format(awaiting.length)} در انتظار بررسی</p>
      {important.map(({ item, current, total }) => <Link className="feedback-link" key={item.id} to={'/journal?mistake=' + item.id}>
        {item.title} · {item.status === 'awaiting_review' ? 'در انتظار بررسی استاد' : recurrenceLabel(total, current)}
      </Link>)}
      <Link className="feedback-link summary-action" to="/journal">بانک اشتباهات<ChevronLeft size={17} aria-hidden="true" /></Link>
    </Card>
    {!!corrections.length && <Card className="feedback-card"><h2>تمرین‌های اصلاحی جاری</h2>
      {corrections.map((row) => <Link key={row.id} className="feedback-link" to={'/journal?mistake=' + row.mistake_id}>
        {row.title} · {formatDuration(row.recommended_seconds)}
      </Link>)}
    </Card>}
    <Card className="feedback-card">
      <h2 className="feedback-icon-title"><ClipboardCheck size={20} aria-hidden="true" />آخرین ارزیابی مدرس</h2>
      {latest && latest.score !== null ? <p>{dateLabel(latest.lesson_date)} · {number.format(latest.score)} از ۱۰</p>
        : <p className="feedback-meta">هنوز ارزیابی نهایی ثبت نشده است.</p>}
      <Link className="feedback-link summary-action" to="/lessons">تاریخچهٔ کلاس‌ها<ChevronLeft size={17} aria-hidden="true" /></Link>
    </Card>
    {role === 'instructor' && <Card className="feedback-card">
      <h2 className="feedback-icon-title"><CalendarDays size={20} aria-hidden="true" />جلسهٔ پیش‌رو</h2>
      <p>{upcoming ? dateLabel(upcoming.lesson_date) : 'زمان جلسه هنوز ثبت نشده است.'}</p>
      <div className="feedback-actions">
        <Link className="feedback-link" to="/lessons?new=1">ثبت جلسه جدید</Link>
        <Link className="feedback-link" to="/lessons?criticism=1">ثبت انتقاد</Link>
        <Link className="feedback-link" to="/journal">بررسی اشتباهات</Link>
        <Link className="feedback-link" to={active[0] ? '/journal?mistake=' + active[0].id : '/journal'}>تعریف تمرین اصلاحی</Link>
      </div>
    </Card>}
  </div>
}
