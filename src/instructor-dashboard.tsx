import { ChartNoAxesColumnIncreasing, ChevronLeft, CircleCheck, Clock3, Fingerprint, Hand, Music2, Pencil, Target } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { Link } from 'react-router-dom'
import { client } from './auth'
import { LOCALE } from './config'
import type { DailyPracticeItem, PracticeSession, StudentExercise } from './database'
import { growthRange, growthStudent, loadGrowth } from './growth-data'
import { formatJalaliDay, formatJalaliTime, shiftISO } from './jalali-date'
import { JalaliPicker } from './jalali-picker'
import { categoryLabels, formatDuration, loadPractice, tehranDate } from './practice-data'
import type { PracticeSnapshot } from './practice-data'
import { Button, Card, Dialog, Progress } from './ui'

const number = new Intl.NumberFormat(LOCALE)
const weekdayLabels = ['شنبه', 'یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه']
const exerciseIcons = { bowing: Pencil, touch: Fingerprint, without_bow: Hand, general: Music2 }

async function loadWeek(userId: string, range: ReturnType<typeof growthRange>) {
  const studentId = await growthStudent('instructor', userId)
  if (!client) throw new Error('اتصال به دفتر برقرار نیست.')
  const [growth, mistakes] = await Promise.all([
    loadGrowth(studentId, range),
    client.from('mistakes').select('id', { count: 'exact', head: true })
      .eq('student_id', studentId).neq('status', 'resolved'),
  ])
  const planned = new Map<string, number>()
  for (const item of growth.items) {
    const date = growth.planDates.get(item.plan_id)
    if (date && item.is_active) planned.set(date, (planned.get(date) ?? 0) + item.planned_seconds)
  }
  return { growth, planned, mistakes: mistakes.error ? null : mistakes.count }
}

export function InstructorWeek({ userId }: { userId: string }) {
  const today = tehranDate()
  const [attempt, setAttempt] = useState(0)
  const [report, setReport] = useState<Awaited<ReturnType<typeof loadWeek>>>()
  const [error, setError] = useState(false)

  useEffect(() => {
    let active = true
    void loadWeek(userId, growthRange('week')).then((result) => {
      if (active) setReport(result)
    }).catch(() => {
      if (active) setError(true)
    })
    return () => { active = false }
  }, [userId, today, attempt])

  const range = growthRange('week')
  return <>
    <Card className="instructor-chart">
      <h2><ChartNoAxesColumnIncreasing aria-hidden="true" />روند تمرین هفته</h2>
      <p className="feedback-meta">{formatJalaliDay(range.from)} تا {formatJalaliDay(shiftISO(range.from, 6))}</p>
      {report ? <WeekChart from={range.from} until={range.until} actual={report.growth.dayTotals} planned={report.planned} /> :
        error ? <div role="alert"><p>گزارش هفته بارگذاری نشد.</p><Button className="button-outline" onClick={() => {
          setError(false)
          setAttempt((value) => value + 1)
        }}>تلاش دوباره</Button></div> :
        <p className="instructor-chart-status" role="status">در حال دریافت گزارش هفته…</p>}
    </Card>
    <dl className="instructor-metrics">
      <div><dt><Clock3 aria-hidden="true" />مجموع تمرین هفته</dt><dd>{report ? formatDuration(report.growth.metrics.actual) : '—'}</dd></div>
      <div><dt><CircleCheck aria-hidden="true" />پایبندی به برنامه</dt><dd>{report?.growth.metrics.adherence == null ? '—' : number.format(report.growth.metrics.adherence) + '٪'}</dd></div>
      <div><dt><Target aria-hidden="true" />اشتباهات فعال</dt><dd>{report?.mistakes == null ? '—' : number.format(report.mistakes)}</dd></div>
    </dl>
  </>
}

function WeekChart({ from, until, actual, planned }: {
  from: string; until: string; actual: Map<string, number>; planned: Map<string, number>
}) {
  const gradient = useId()
  const days = weekdayLabels.map((label, index) => {
    const date = shiftISO(from, index)
    return { label, date, x: 520 - index * 80, future: date >= until, actual: actual.get(date) ?? 0, planned: planned.get(date) ?? 0 }
  })
  const elapsed = days.filter((day) => !day.future)
  const peak = Math.max(900, ...elapsed.flatMap((day) => [day.actual, day.planned]))
  const step = Math.ceil(peak / 2700) * 900
  const y = (seconds: number) => 150 - seconds / (step * 3) * 135
  return <figure className="instructor-week-figure">
    <ul className="instructor-chart-legend">
      <li><span aria-hidden="true" />ثبت‌شده</li>
      <li><span aria-hidden="true" />برنامه</li>
      <li><span aria-hidden="true" />روزهای آینده</li>
      <li>مقیاس به دقیقه</li>
    </ul>
    <svg viewBox="-42 0 602 161" role="img" aria-label="دقایق تمرین ثبت‌شده و برنامهٔ روزانه از شنبه تا جمعه">
      <defs><linearGradient id={gradient} x2="0" y2="1"><stop stopColor="#497c48" /><stop offset="1" stopColor="#c9ddb2" /></linearGradient></defs>
      {[0, 1, 2, 3].map((tick) => <g key={tick}>
        <line x1="0" x2="560" y1={y(tick * step)} y2={y(tick * step)} stroke="#e5d9c9" />
        <text x="-7" y={y(tick * step) + 5} textAnchor="end" direction="ltr" fill="#695747" fontSize="16">{number.format(tick * step / 60)}</text>
      </g>)}
      {days.map((day) => day.future
        ? <rect key={day.date} x={day.x - 23} y="146" width="46" height="4" rx="2" fill="#e5d9c9" opacity=".6" />
        : <rect key={day.date} x={day.x - 23} y={Math.min(148, y(day.actual))}
          width="46" height={Math.max(2, 150 - y(day.actual))} rx="5" fill={'url(#' + gradient + ')'} />)}
      <polyline points={elapsed.map((day) => day.x + ',' + y(day.planned)).join(' ')}
        fill="none" stroke="#a75b15" strokeWidth="3" strokeLinejoin="round" />
      {elapsed.map((day) => <circle key={day.date} cx={day.x} cy={y(day.planned)} r="4"
        fill="#fffdf8" stroke="#a75b15" strokeWidth="2" />)}
    </svg>
    <ol className="instructor-week-labels" aria-hidden="true">{days.map((day) =>
      <li key={day.date} className={day.future ? 'future' : undefined}>{day.label}</li>)}</ol>
    <details className="growth-chart-values">
      <summary>مقادیر روزانه</summary>
      <ul>{days.map((day) => <li key={day.date}>{day.label}، {formatJalaliDay(day.date)} · {day.future
        ? 'روز آینده' : formatDuration(day.actual) + ' ثبت‌شده · ' + formatDuration(day.planned) + ' برنامه'}</li>)}</ul>
    </details>
  </figure>
}

type ExerciseRow = {
  key: string; title: string; item?: DailyPracticeItem; sessions: PracticeSession[]
}

function exerciseRows(snapshot: PracticeSnapshot) {
  const planned = new Map<string, ExerciseRow>(snapshot.items.map((item) => [
    item.id, { key: item.id, title: item.title, item, sessions: [] },
  ]))
  const independent: ExerciseRow[] = []
  for (const session of snapshot.sessions) {
    const row = session.plan_item_id ? planned.get(session.plan_item_id) : undefined
    if (row) row.sessions.push(session)
    else independent.push({ key: session.id, title: session.title, sessions: [session] })
  }
  return [...planned.values(), ...independent]
}

export function InstructorExercises({ userId, snapshot, today }: { userId: string; snapshot: PracticeSnapshot; today: string }) {
  const [day, setDay] = useState(today)
  const [past, setPast] = useState<{ day: string; snapshot?: PracticeSnapshot; error?: boolean }>()
  const [attempt, setAttempt] = useState(0)
  const [selected, setSelected] = useState<ExerciseRow>()
  const [definitions, setDefinitions] = useState(false)
  const view = day === today ? snapshot : past?.day === day ? past.snapshot : undefined

  useEffect(() => {
    if (day === today) return
    let current = true
    void loadPractice(userId, 'instructor', day).then((data) => {
      if (current) setPast({ day, snapshot: data })
    }).catch(() => {
      if (current) setPast({ day, error: true })
    })
    return () => { current = false }
  }, [userId, day, today, attempt])

  const rows = view ? exerciseRows(view) : []
  return <Card className="instructor-exercises">
    <div className="practice-section-heading">
      <div><h2>{day === today ? 'تمرین‌های امروز هنرجو' : 'تمرین‌های هنرجو'}</h2><p>فقط مشاهده</p></div>
      <JalaliPicker label="روز مشاهده" value={day} max={today} onChange={(value) => {
        if (value === day) return
        setPast(undefined)
        setDay(value)
      }} />
    </div>
    {view ? rows.length ? <ul className="instructor-exercise-list">{rows.map((row) => {
      const category = row.item?.category ?? row.sessions[0]?.category ?? 'general'
      const Icon = exerciseIcons[category]
      const actual = row.sessions.reduce((sum, session) => sum + session.duration_seconds, 0)
      const planned = row.item?.planned_seconds
      const recordedTitles = [...new Set(row.sessions.map((session) => session.title))]
      const title = recordedTitles.length ? recordedTitles.join('، ') : row.title
      return <li key={row.key}><button type="button" className="instructor-exercise-row" onClick={() => setSelected({ ...row, title })}>
        <Icon aria-hidden="true" />
        <span><strong>{title}</strong><small>{formatDuration(actual)} ثبت‌شده{planned != null && ' · ' + formatDuration(planned) + ' برنامه'}{row.item?.is_active === false && ' · بایگانی‌شده'}</small>
          {planned != null && <Progress label="پیشرفت تمرین" value={Math.min(100, actual / planned * 100)} />}
        </span>
        <ChevronLeft aria-hidden="true" />
      </button></li>
    })}</ul> : <p className="compact-empty">برای این روز تمرینی ثبت نشده است.</p> :
      past?.day === day && past.error ? <div role="alert"><p>تمرین‌های این روز بارگذاری نشدند.</p>
        <Button className="button-outline" onClick={() => { setPast(undefined); setAttempt((value) => value + 1) }}>تلاش دوباره</Button></div> :
        <p className="compact-empty" role="status">در حال دریافت تمرین‌ها…</p>}
    <div className="instructor-detail-actions">
      <Button className="button-text" onClick={() => setDefinitions(true)}>تمرین‌های شخصی هنرجو</Button>
      <Link className="feedback-link summary-action" to="/growth?history=1">سوابق و روند رشد<ChevronLeft size={17} aria-hidden="true" /></Link>
    </div>
    <Dialog title={selected?.title ?? ''} open={Boolean(selected)} onClose={() => setSelected(undefined)}>
      {selected && <ExerciseDetails row={selected} personal={snapshot.personalExercises}
        mistake={selected.item && view?.correctiveMistakes?.get(selected.item.id)} />}
    </Dialog>
    <Dialog title="تمرین‌های شخصی هنرجو" open={definitions} onClose={() => setDefinitions(false)}>
      {snapshot.personalExercises.length ? <ul className="instructor-exercise-definitions">
        {snapshot.personalExercises.map((exercise) => <li key={exercise.id}>
          <strong>{exercise.title}</strong><p>{categoryLabels[exercise.category]}</p>
          {exercise.description && <p>{exercise.description}</p>}
        </li>)}</ul> : <p>تمرین شخصی تعریف نشده است.</p>}
    </Dialog>
  </Card>
}

function ExerciseDetails({ row, personal, mistake }: { row: ExerciseRow; personal: StudentExercise[]; mistake?: string }) {
  const definition = personal.find((exercise) => exercise.id === (row.item?.exercise_id ?? row.sessions[0]?.exercise_id))
  return <div className="feedback-stack">
    {row.item && <div>
      <p>{row.item.title} · {categoryLabels[row.item.category]} · {formatDuration(row.item.planned_seconds)} برنامه</p>
      {row.item.description && <p>{row.item.description}</p>}
    </div>}
    {definition?.description && definition.description !== row.item?.description && <p>{definition.description}</p>}
    <RelatedPractice task={row.item?.task_id} mistake={mistake} />
    {row.sessions.length ? <ul className="instructor-exercise-definitions">{row.sessions.map((session) => <li key={session.id}>
      <strong>{session.title}</strong>
      <p>{formatJalaliTime(new Date(session.practiced_at))}</p>
      <p>{formatDuration(session.duration_seconds)} · {categoryLabels[session.category]} · {session.timer_id ? 'زمان‌سنج' : 'ثبت دستی'}</p>
      {session.notes && <p>{session.notes}</p>}
      <RelatedPractice task={session.task_id} mistake={session.mistake_id} />
    </li>)}</ul> : <p>هنوز جلسهٔ تمرینی ثبت نشده است.</p>}
  </div>
}

function RelatedPractice({ task, mistake }: { task?: string | null; mistake?: string | null }) {
  if (!task && !mistake) return null
  return <div className="instructor-detail-actions">
    {task && <Link className="feedback-link summary-action" to={'/lessons?view=tasks&task=' + task}>مشاهدهٔ تکلیف</Link>}
    {mistake && <Link className="feedback-link summary-action" to={'/journal?mistake=' + mistake}>مشاهدهٔ اشتباه</Link>}
  </div>
}
