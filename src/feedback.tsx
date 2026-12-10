import { useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { CalendarDays, ClipboardCheck, Plus, Target, TriangleAlert } from 'lucide-react'
import { LOCALE, TIME_ZONE } from './config'
import type { CriticismDraft, InstructorExercise, LessonStatus, Mistake, MistakeAction, MistakeStatus, PracticeCategory, Role, WeeklyLesson } from './database'
import { addCorrection, recurrence, recurrenceLabel, recommendCorrection, saveLesson, transitionMistake, useFeedback } from './feedback-data'
import type { Feedback, LessonForm } from './feedback-data'
import { categoryLabels, formatDuration, tehranDate } from './practice-data'
import { Badge, Button, Card, Dialog, Input, Select, Textarea } from './ui'

const number = new Intl.NumberFormat(LOCALE)
const dateFormat = new Intl.DateTimeFormat(LOCALE, { dateStyle: 'medium', timeZone: TIME_ZONE })
const eventFormat = new Intl.DateTimeFormat(LOCALE, { dateStyle: 'medium', timeStyle: 'short', timeZone: TIME_ZONE })
const dateLabel = (value: string) => dateFormat.format(new Date(value + 'T12:00:00+03:30'))
const lessonLabels: Record<LessonStatus, string> = { scheduled: 'برنامه‌ریزی‌شده', draft: 'پیش‌نویس', completed: 'تکمیل‌شده', canceled: 'لغوشده' }
const mistakeLabels: Record<MistakeStatus, string> = {
  unresolved: 'اصلاح نشده', in_progress: 'در حال اصلاح', awaiting_review: 'در انتظار بررسی استاد', resolved: 'اصلاح شده',
}
const eventLabels = {
  created: 'نخستین مشاهده', observed: 'مشاهدهٔ دوباره', started: 'شروع تمرین اصلاحی', requested: 'درخواست بررسی',
  returned: 'بازگشت به تمرین اصلاحی', resolved: 'تأیید اصلاح', reopened: 'بازگشایی', instruction: 'راهنمای اصلاحی تازه',
}
const emptyCriticism = (): CriticismDraft => ({ title: '', explanation: '', category: 'general', instruction: '', mistake_id: '', library_id: '', minutes: 10 })
const categories: PracticeCategory[] = ['bowing','touch','without_bow','general']
const isCategory = (value: string): value is PracticeCategory => categories.some((category) => category === value)

function useSave(onSuccess: (message: string) => void) {
  const locked = useRef(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function run(action: () => Promise<void>, success: string) {
    if (locked.current) return
    locked.current = true
    setBusy(true)
    setError('')
    try { await action(); onSuccess(success) }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'ذخیره انجام نشد.') }
    finally { locked.current = false; setBusy(false) }
  }
  return { busy, error, run }
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="practice-field"><span>{label}</span>{children}</label>
}

function Problem({ message }: { message?: string }) {
  return message ? <p className="error" role="alert">{message}</p> : null
}

function LoadFeedback({ error, retry }: { error?: string; retry: () => void }) {
  return error ? <Card className="feedback-card"><Problem message={error} /><Button onClick={retry}>تلاش دوباره</Button></Card>
    : <p className="practice-loading" role="status">در حال بارگذاری دفتر مدرس…</p>
}

function Status({ status }: { status: MistakeStatus }) {
  return <Badge className={'mistake-status ' + status}>{mistakeLabels[status]}</Badge>
}

function Category({ value, onChange }: { value: PracticeCategory; onChange: (value: PracticeCategory) => void }) {
  return <Select value={value} onChange={(event) => {
    const next = event.target.value
    if (isCategory(next)) onChange(next)
  }}>{categories.map((category) => <option key={category} value={category}>{categoryLabels[category]}</option>)}</Select>
}

function sunday(date: string) {
  const result = new Date(date + 'T12:00:00+03:30')
  result.setUTCDate(result.getUTCDate() - result.getUTCDay())
  return tehranDate(result)
}

function initialLesson(lesson: WeeklyLesson | null, criticism: boolean): LessonForm {
  const today = tehranDate()
  return lesson ? { date: lesson.lesson_date, week: lesson.session_week, score: lesson.score,
    focus: lesson.focus, notes: lesson.notes, criticisms: lesson.draft_criticisms.length || !criticism ? lesson.draft_criticisms : [emptyCriticism()] }
    : { date: today, week: sunday(today), score: null, focus: '', notes: '', criticisms: criticism ? [emptyCriticism()] : [] }
}

function CriticismFields({ row, index, data, update, remove }: {
  row: CriticismDraft; index: number; data: Feedback
  update: (patch: Partial<CriticismDraft>) => void; remove: () => void
}) {
  const selected = data.mistakes.find((item) => item.id === row.mistake_id)
  const previous = data.criticisms.filter((item) => item.mistake_id === row.mistake_id).slice(-3).reverse()
  return <fieldset className="feedback-criticism">
    <legend>انتقاد {number.format(index + 1)}</legend>
    <Field label="اشتباه مرتبط"><Select value={row.mistake_id} onChange={(event) => {
      const problem = data.mistakes.find((item) => item.id === event.target.value)
      update({ mistake_id: event.target.value, ...(problem ? { category: problem.category } : {}) })
    }}>
      <option value="">ایجاد اشتباه تازه</option>
      {data.mistakes.map((item) => <option key={item.id} value={item.id}>{item.title} · {mistakeLabels[item.status]}</option>)}
    </Select></Field>
    {selected && <details>
      <summary>مرور سابقهٔ {selected.title}</summary>
      <p>{selected.description}</p>
      {selected.instruction && <p>{selected.instruction}</p>}
      {previous.map((item) => <p className="feedback-meta" key={item.id}>
        {eventFormat.format(new Date(item.created_at))} · {item.explanation}
      </p>)}
    </details>}
    <Field label="عنوان مشاهده"><Input maxLength={120} value={row.title} onChange={(event) => update({ title: event.target.value })} /></Field>
    <Field label="شرح مشاهده"><Textarea rows={2} maxLength={2000} value={row.explanation} onChange={(event) => update({ explanation: event.target.value })} /></Field>
    <Field label="دسته‌بندی"><Category value={row.category} onChange={(category) => update({ category })} /></Field>
    <Field label="راهنمای اصلاح"><Textarea rows={2} maxLength={1000} value={row.instruction} onChange={(event) => update({ instruction: event.target.value })} /></Field>
    {!!data.library.length && <Field label="تمرین اصلاحی از کتابخانه"><Select value={row.library_id} onChange={(event) => update({ library_id: event.target.value })}>
      <option value="">بدون تمرین</option>{data.library.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
    </Select></Field>}
    {row.library_id && <Field label="مدت پیشنهادی به دقیقه"><Input type="number" min={1} max={480} value={row.minutes}
      onChange={(event) => update({ minutes: Number(event.target.value) })} /></Field>}
    <Button className="button-outline" onClick={remove}>حذف این انتقاد</Button>
  </fieldset>
}

function LessonEditor({ lesson, data, close, saved, criticism }: { lesson: WeeklyLesson | null; criticism: boolean; data: Feedback; close: () => void; saved: (message: string) => void }) {
  const [form, setForm] = useState(() => initialLesson(lesson, criticism))
  const [validation, setValidation] = useState('')
  const { busy, error, run } = useSave(saved)
  const update = (patch: Partial<LessonForm>) => setForm((current) => ({ ...current, ...patch }))
  function submit(status: LessonStatus) {
    setValidation('')
    if (!form.date || !form.week || sunday(form.week) !== form.week) return setValidation('برای هفتهٔ جلسه یک تاریخ معتبرِ یکشنبه انتخاب کنید.')
    if (status === 'completed') {
      if (form.date > tehranDate()) return setValidation('فقط جلسه‌ای که برگزار شده قابل نهایی‌سازی است.')
      if (form.score === null || !form.focus.trim() || !form.criticisms.length ||
        form.criticisms.some((row) => !row.title.trim() || !row.explanation.trim() ||
          (row.library_id && (!Number.isInteger(row.minutes) || row.minutes < 1 || row.minutes > 480)))) {
        return setValidation('امتیاز، اولویت هفته و دست‌کم یک انتقاد با عنوان و شرح معتبر لازم است.')
      }
      if (!window.confirm('ارزیابی نهایی شود؟ پس از نهایی‌سازی قابل ویرایش نیست.')) return
    }
    void run(() => saveLesson(lesson, form, status), 'جلسه ذخیره شد.')
  }
  return <Dialog title={lesson ? 'ویرایش جلسه' : 'ثبت جلسه جدید'} open onClose={() => { if (!busy) close() }}>
    <form className="practice-form" onSubmit={(event) => event.preventDefault()} aria-busy={busy}>
      <div className="feedback-pair">
        <Field label="یکشنبهٔ هفتهٔ جلسه"><Input dir="ltr" type="date" value={form.week} disabled={Boolean(lesson)} onChange={(event) => update({ week: event.target.value })} /></Field>
        <Field label="تاریخ برگزاری"><Input dir="ltr" type="date" value={form.date} onChange={(event) => update({ date: event.target.value })} /></Field>
      </div>
      {form.date && <p className="dialog-date">{dateLabel(form.date)}</p>}
      <div className="feedback-score">
        <strong>{form.score === null ? '—' : number.format(form.score)}</strong>
        <Field label="امتیاز کلی از ۱۰"><Select value={form.score ?? ''} onChange={(event) => update({ score: event.target.value === '' ? null : Number(event.target.value) })}>
          <option value="">انتخاب امتیاز</option>{Array.from({ length: 21 }, (_, index) => index / 2).map((score) =>
            <option key={score} value={score}>{number.format(score)}</option>)}
        </Select></Field>
      </div>
      <Field label="اولویت تمرین هفته"><Input maxLength={1000} value={form.focus} onChange={(event) => update({ focus: event.target.value })} /></Field>
      <Field label="یادداشت فنی (اختیاری)"><Textarea rows={2} maxLength={4000} value={form.notes} onChange={(event) => update({ notes: event.target.value })} /></Field>
      {form.criticisms.map((row, index) => <CriticismFields key={index} row={row} index={index} data={data}
        update={(patch) => setForm((current) => ({ ...current, criticisms: current.criticisms.map((item, i) => i === index ? { ...item, ...patch } : item) }))}
        remove={() => setForm((current) => ({ ...current, criticisms: current.criticisms.filter((_, i) => i !== index) }))} />)}
      <Button className="button-outline" disabled={busy || form.criticisms.length >= 30} onClick={() => update({ criticisms: [...form.criticisms, emptyCriticism()] })}><Plus size={18} />افزودن انتقاد</Button>
      <Problem message={validation || error} />
      <div className="feedback-actions">
        <Button disabled={busy} onClick={() => submit('completed')}>نهایی‌سازی ارزیابی</Button>
        <Button disabled={busy} className="button-outline" onClick={() => submit('draft')}>ذخیرهٔ پیش‌نویس</Button>
        <Button disabled={busy} className="button-outline" onClick={() => submit('scheduled')}>ثبت زمان جلسه</Button>
        <Button disabled={busy} className="button-outline" onClick={() => {
          if (window.confirm('جلسه به‌عنوان لغوشده ثبت شود؟')) submit('canceled')
        }}>ثبت لغو</Button>
      </div>
    </form>
  </Dialog>
}

export function Lessons({ role }: { role: Role }) {
  const { data, error, refresh } = useFeedback(role)
  const [params, setParams] = useSearchParams()
  const [edit, setEdit] = useState<WeeklyLesson | null | undefined>(undefined)
  const [notice, setNotice] = useState('')
  const [opened, setOpened] = useState<string | null>(null)
  if (!data) return <LoadFeedback error={error} retry={refresh} />
  const instructor = role === 'instructor'
  const criticism = params.get('criticism') === '1'
  const quickAction = instructor && (params.get('new') === '1' || criticism) && edit === undefined
  const pendingLesson = criticism ? data.lessons.find((item) => (item.status === 'draft' || item.status === 'scheduled') && item.session_week === sunday(tehranDate())) : undefined
  function close() { setEdit(undefined); if (params.has('new') || params.has('criticism')) setParams({}, { replace: true }) }
  return <div className="feedback-page">
    <header className="feedback-heading"><h1><CalendarDays />کلاس‌ها</h1>
      {instructor && <Button onClick={() => setEdit(null)}><Plus size={18} />ثبت جلسه جدید</Button>}
    </header>
    <Problem message={error} />
    {notice && <p className="success-message" role="status">{notice}</p>}
    {!data.lessons.length && <Card className="feedback-card"><p>هنوز جلسه‌ای ثبت نشده است.</p></Card>}
    {data.lessons.map((lesson) => {
      const criticisms = data.criticisms.filter((row) => row.lesson_id === lesson.id)
      return <Card className="feedback-card" key={lesson.id}>
        <div className="feedback-heading"><h2>{dateLabel(lesson.lesson_date)}</h2><Badge>{lessonLabels[lesson.status]}</Badge></div>
        <div className="feedback-meta">
          {lesson.score !== null && <span>امتیاز {number.format(lesson.score)} از ۱۰</span>}
          {lesson.status === 'completed' && <span>{number.format(criticisms.length)} انتقاد</span>}
          {!!lesson.focus && <span>{lesson.focus}</span>}
          {data.mistakes.filter((item) => criticisms.some((row) => row.mistake_id === item.id)).map((item) => <Badge key={item.id}>{item.title}</Badge>)}
        </div>
        <div className="feedback-actions">
          <Button className="button-outline" onClick={() => setOpened(lesson.id)}>جزئیات جلسه</Button>
          {instructor && lesson.status !== 'completed' && <Button onClick={() => setEdit(lesson)}>ویرایش و ارزیابی</Button>}
        </div>
        {opened === lesson.id && <Dialog title={'جلسهٔ ' + dateLabel(lesson.lesson_date)} open onClose={() => setOpened(null)}>
          <div className="feedback-stack">
            <Badge>{lessonLabels[lesson.status]}</Badge>
            {lesson.score !== null && <p className="feedback-score"><strong>{number.format(lesson.score)}</strong> از ۱۰</p>}
            {lesson.focus && <p><b>اولویت هفته</b> · {lesson.focus}</p>}
            {lesson.notes && <p>{lesson.notes}</p>}
            {(lesson.status === 'draft' ? lesson.draft_criticisms : criticisms).map((row, index) =>
              <div className="feedback-criticism" key={index}>
                <h3>{row.title || 'انتقاد بدون عنوان'}</h3><Badge>{categoryLabels[row.category]}</Badge>
                <p>{row.explanation}</p>{row.instruction && <p>{row.instruction}</p>}
                {row.mistake_id && <Link className="feedback-link" to={'/journal?mistake=' + row.mistake_id}>مشاهدهٔ اشتباه مرتبط</Link>}
              </div>)}
            {data.exercises.filter((row) => row.lesson_id === lesson.id).map((row) => <p key={row.id}>{row.title} · {formatDuration(row.recommended_seconds)}</p>)}
            {instructor && <Link className="feedback-link" to="/journal">مرور بانک اشتباهات</Link>}
          </div>
        </Dialog>}
      </Card>
    })}
    {instructor && (edit !== undefined || quickAction) && <LessonEditor key={(edit === undefined ? pendingLesson : edit)?.id ?? 'new'}
      lesson={edit === undefined ? pendingLesson ?? null : edit} criticism={criticism} data={data}
      close={close} saved={(message) => { setNotice(message); close(); refresh() }} />}
  </div>
}

function CorrectionForm({ item, library, run, busy }: {
  item: Mistake; library: InstructorExercise[]; busy: boolean
  run: (action: () => Promise<void>, success: string) => Promise<void>
}) {
  const [libraryId, setLibraryId] = useState('')
  const [category, setCategory] = useState<PracticeCategory>(item.category)
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const title = String(form.get('title') ?? '').trim()
    const minutes = Number(form.get('minutes'))
    if ((libraryId || title) && Number.isInteger(minutes) && minutes >= 1 && minutes <= 480) {
      void run(() => recommendCorrection(item.id, libraryId, minutes, String(form.get('instructions') ?? ''), title, category), 'تمرین اصلاحی ثبت شد.')
    }
  }
  return <details>
    <summary>تعریف تمرین اصلاحی</summary>
    <form className="practice-form" onSubmit={submit}>
      {!!library.length && <Field label="منبع تمرین"><Select value={libraryId} onChange={(event) => setLibraryId(event.target.value)}><option value="">تمرین تازه در کتابخانه</option>
        {library.map((row) => <option key={row.id} value={row.id}>{row.title}</option>)}
      </Select></Field>}
      {!libraryId && <>
        <Field label="عنوان تمرین تازه"><Input name="title" maxLength={120} required /></Field>
        <Field label="دسته‌بندی"><Category value={category} onChange={setCategory} /></Field>
      </>}
      <Field label="مدت پیشنهادی به دقیقه"><Input name="minutes" type="number" min={1} max={480} defaultValue={10} required /></Field>
      <Field label="راهنمای اختصاصی"><Textarea name="instructions" rows={2} maxLength={1000} /></Field>
      <Button type="submit" disabled={busy}>ثبت تمرین اصلاحی</Button>
    </form>
  </details>
}

function MistakeControls({ item, role, data, busy, run }: {
  item: Mistake; role: Role; data: Feedback; busy: boolean
  run: (action: () => Promise<void>, success: string) => Promise<void>
}) {
  const [note, setNote] = useState('')
  const [lesson, setLesson] = useState('')
  function change(action: MistakeAction) {
    void run(async () => {
      await transitionMistake(item.id, action, note, role === 'instructor' ? lesson || undefined : undefined)
      setNote('')
      setLesson('')
    }, 'تغییر ثبت شد.')
  }
  if (role === 'student') {
    if (item.status === 'unresolved') return <Button disabled={busy} onClick={() => change('started')}>شروع اصلاح</Button>
    if (item.status === 'in_progress') return <Button disabled={busy} onClick={() => change('requested')}>درخواست بررسی استاد</Button>
    return null
  }
  const completed = data.lessons.filter((row) => row.status === 'completed')
  return <div className="practice-form">
    <Field label="یادداشت یا راهنمای تازه"><Textarea maxLength={1000} rows={2} value={note} onChange={(event) => setNote(event.target.value)} /></Field>
    <Field label="جلسهٔ مرتبط (برای تأیید مستقیم لازم است)"><Select value={lesson} onChange={(event) => setLesson(event.target.value)}>
      <option value="">بدون جلسه</option>{completed.map((row) => <option key={row.id} value={row.id}>{dateLabel(row.lesson_date)}</option>)}
    </Select></Field>
    <div className="feedback-actions">
      {item.status !== 'resolved' && <Button disabled={busy || (item.status !== 'awaiting_review' && !lesson)} onClick={() => change('resolved')}>تأیید اصلاح</Button>}
      {item.status === 'awaiting_review' && <Button className="button-outline" disabled={busy} onClick={() => change('returned')}>بازگشت به تمرین</Button>}
      {item.status === 'resolved' && <Button className="button-outline" disabled={busy} onClick={() => change('reopened')}>بازگشایی اشتباه</Button>}
      <Button className="button-outline" disabled={busy || !note.trim()} onClick={() => change('instruction')}>ثبت راهنمای تازه</Button>
    </div>
  </div>
}

function MistakeDetails({ item, role, userId, data, refresh }: {
  item: Mistake; role: Role; userId: string; data: Feedback; refresh: () => void
}) {
  const [notice, setNotice] = useState('')
  const { busy, error, run } = useSave((message) => { setNotice(message); refresh() })
  const exercises = data.exercises.filter((row) => row.mistake_id === item.id)
  const events = data.events.filter((row) => row.mistake_id === item.id)
  const criticisms = data.criticisms.filter((row) => row.mistake_id === item.id)
  const stats = recurrence(item, data.lessons, data.observations)
  const seconds = data.sessions.reduce((sum, row) => sum + (row.mistake_id === item.id ? row.duration_seconds : 0), 0)
  return <div className="feedback-stack">
    <p>{item.description}</p>
    <dl className="feedback-stats">
      <div><dt>جلسه با مشاهده</dt><dd>{number.format(stats.total)}</dd></div>
      <div><dt>تکرار پیاپی فعلی</dt><dd>{number.format(stats.current)}</dd></div>
      <div><dt>بیشترین تکرار پیاپی</dt><dd>{number.format(stats.longest)}</dd></div>
      <div><dt>تمرین مرتبط</dt><dd>{formatDuration(seconds)}</dd></div>
    </dl>
    <p className="feedback-meta">نخستین مشاهده {dateLabel(item.first_observed)} · تازه‌ترین مشاهده {dateLabel(item.last_observed)}</p>
    {item.resolved_at && <p className="feedback-meta">تأیید اصلاح {eventFormat.format(new Date(item.resolved_at))}</p>}
    {item.instruction && <p><b>راهنمای فعلی</b> · {item.instruction}</p>}
    <MistakeControls item={item} role={role} data={data} busy={busy} run={run} />
    <h3>تمرین‌های اصلاحی</h3>
    {!exercises.length && <p className="feedback-meta">هنوز تمرین اصلاحی پیشنهاد نشده است.</p>}
    {exercises.map((row) => <div key={row.id} className="feedback-criticism">
      <strong>{row.title}</strong><p className="feedback-meta">{categoryLabels[row.category]} · {formatDuration(row.recommended_seconds)}</p>
      {row.instructions && <p>{row.instructions}</p>}
      {role === 'student' && item.status !== 'resolved' && <Button className="button-outline" disabled={busy}
        onClick={() => void run(() => addCorrection(userId, row.id), 'تمرین به برنامهٔ امروز اضافه شد.')}>افزودن به برنامهٔ امروز</Button>}
    </div>)}
    {role === 'instructor' && <CorrectionForm item={item} library={data.library} run={run} busy={busy} />}
    <Problem message={error} />
    {notice && <p className="success-message" role="status">{notice}</p>}
    <details><summary>مشاهدات جلسه‌ها ({number.format(criticisms.length)})</summary>
      {criticisms.map((row) => {
        const lesson = data.lessons.find((entry) => entry.id === row.lesson_id)
        return <article className="feedback-criticism" key={row.id}>
          <strong>{row.title}</strong>{lesson && <span className="feedback-meta"> · {dateLabel(lesson.lesson_date)}</span>}
          <p>{row.explanation}</p>{row.instruction && <p>{row.instruction}</p>}
        </article>
      })}
    </details>
    <details><summary>تاریخچهٔ تغییرات</summary><ol className="feedback-timeline">
      {events.map((event) => {
        const lesson = data.lessons.find((entry) => entry.id === event.lesson_id)
        return <li key={event.id}><strong>{eventLabels[event.event_type]}</strong><p className="feedback-meta">
          {event.actor_id === item.student_id ? 'هنرجو' : 'مدرس'} · {eventFormat.format(new Date(event.created_at))}
          {lesson && ' · جلسهٔ ' + dateLabel(lesson.lesson_date)}</p>{event.note && <p>{event.note}</p>}</li>
      })}
    </ol></details>
  </div>
}

export function MistakeBank({ role, userId }: { role: Role; userId: string }) {
  const { data, error, refresh } = useFeedback(role)
  const [params, setParams] = useSearchParams()
  const [filter, setFilter] = useState('all')
  if (!data) return <LoadFeedback error={error} retry={refresh} />
  const items = data.mistakes.filter((item) => filter === 'all' || item.status === filter)
  const target = params.get('mistake')
  return <div className="feedback-page">
    <header className="feedback-heading"><h1><Target />بانک اشتباهات</h1>
      <Select aria-label="فیلتر وضعیت" value={filter} onChange={(event) => setFilter(event.target.value)}>
        <option value="all">همهٔ وضعیت‌ها</option>
        {Object.entries(mistakeLabels).map(([key, value]) => <option key={key} value={key}>{value}</option>)}
      </Select>
    </header>
    <Problem message={error} />
    {target && !data.mistakes.some((item) => item.id === target) && <Problem message="اشتباه انتخابی در دسترس نیست." />}
    {!items.length && <Card className="feedback-card"><p>اشتباهی در این وضعیت ثبت نشده است.</p></Card>}
    {items.map((item) => {
      const stats = recurrence(item, data.lessons, data.observations)
      return <Card className="feedback-card" key={item.id}>
        <div className="feedback-heading"><h2>{item.title}</h2><Status status={item.status} /></div>
        <p className="feedback-meta">{categoryLabels[item.category]} · {recurrenceLabel(stats.total, stats.current)} · {dateLabel(item.last_observed)}</p>
        <details open={target === item.id || undefined} onToggle={(event) => {
          if (!event.currentTarget.open && target === item.id) setParams({}, { replace: true })
        }}><summary>جزئیات، تمرین و تاریخچه</summary>
          <MistakeDetails item={item} role={role} userId={userId} data={data} refresh={refresh} />
        </details>
      </Card>
    })}
  </div>
}

export function TeachingSummary({ role }: { role: Role }) {
  const { data, error, refresh } = useFeedback(role)
  if (!data) return <LoadFeedback error={error} retry={refresh} />
  const active = data.mistakes.filter((item) => item.status !== 'resolved')
  const awaiting = active.filter((item) => item.status === 'awaiting_review')
  const important = active.map((item) => ({ item, ...recurrence(item, data.lessons, data.observations) }))
    .sort((a,b) => Number(b.item.status === 'awaiting_review') - Number(a.item.status === 'awaiting_review') || b.current - a.current || b.total - a.total)
    .slice(0, 3)
  const latest = data.lessons.find((lesson) => lesson.status === 'completed')
  const upcoming = data.lessons.filter((lesson) => (lesson.status === 'scheduled' || lesson.status === 'draft') && lesson.lesson_date >= tehranDate()).at(-1)
  const corrections = data.exercises.filter((row) => active.some((item) => item.id === row.mistake_id)).slice(-3).reverse()
  return <div className="teaching-summary feedback-stack">
    <Card className="feedback-card">
      <h2 className="feedback-icon-title"><TriangleAlert size={20} />اشتباه‌های فعال</h2>
      <p className="feedback-meta">{number.format(active.length)} فعال · {number.format(awaiting.length)} در انتظار بررسی</p>
      {important.map(({ item, current, total }) => <Link className="feedback-link" key={item.id} to={'/journal?mistake=' + item.id}>
        {item.title} · {item.status === 'awaiting_review' ? mistakeLabels[item.status] : recurrenceLabel(total, current)}
      </Link>)}
      <Link className="feedback-link" to="/journal">بانک اشتباهات</Link>
    </Card>
    {!!corrections.length && <Card className="feedback-card"><h2>تمرین‌های اصلاحی جاری</h2>
      {corrections.map((row) => <Link key={row.id} className="feedback-link" to={'/journal?mistake=' + row.mistake_id}>
        {row.title} · {formatDuration(row.recommended_seconds)}
      </Link>)}
    </Card>}
    <Card className="feedback-card">
      <h2 className="feedback-icon-title"><ClipboardCheck size={20} />آخرین ارزیابی مدرس</h2>
      {latest && latest.score !== null ? <p>{dateLabel(latest.lesson_date)} · {number.format(latest.score)} از ۱۰</p>
        : <p className="feedback-meta">هنوز ارزیابی نهایی ثبت نشده است.</p>}
      <Link className="feedback-link" to="/lessons">تاریخچهٔ کلاس‌ها</Link>
    </Card>
    {role === 'instructor' && <Card className="feedback-card">
      <h2 className="feedback-icon-title"><CalendarDays size={20} />جلسهٔ پیش‌رو</h2>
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
