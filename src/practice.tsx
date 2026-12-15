import * as Menu from '@radix-ui/react-dropdown-menu'
import {
  ArrowDown, ArrowUp, Check, Clock3, Crosshair, Fingerprint, Hand, History, Layers3, ListChecks, Music2, MoreHorizontal, Pause, Pencil, Play, Plus,
  RotateCcw, Trash2, TriangleAlert,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { client } from './auth'
import { TeachingSummary } from './teaching-summary'
import { summarizePractice } from './practice-metrics'
import { clearPendingFinish, readPendingFinish, storePendingFinish } from './pending-finish'
import { LOCALE, TIME_ZONE } from './config'
import type {
  DailyPracticeItem, InstructorExercise, PracticeCategory, PracticeReason, PracticeSession,
  Role, StudentExercise,
} from './database'
import {
  cancelTimer, categoryLabels, deleteInstructorExercise, deletePersonalExercise, deletePlanItem, deleteSession,
  ensureDailyPlan, finishTimer, formatDuration, hasFinishedTimer, loadPractice, reasonLabels, recordMissedDay,
  restoreDefaultPlan, saveInstructorExercise, savePersonalExercise, savePlanItem, saveSession,
  saveWeeklyItem, saveWeeklyPlan, startTimer, tehranDate, updateTimer,
} from './practice-data'
import type { PracticeSnapshot } from './practice-data'
import { Badge, Button, Card, Dialog, DurationInput, Input, Progress, ProgressRing, Select, Textarea } from './ui'

const categoryOrder: PracticeCategory[] = ['bowing', 'touch', 'without_bow', 'general']
const exerciseIcons = { bowing: Pencil, touch: Fingerprint, without_bow: Hand, general: Music2 }
const reasonOrder: PracticeReason[] = ['time', 'fatigue', 'busy', 'motivation', 'planned_rest', 'illness', 'other']
const dateLabel = new Intl.DateTimeFormat(LOCALE, { dateStyle: 'full', timeZone: TIME_ZONE })

function getWeekStart(date: string) {
  const dateAtNoon = new Date(`${date}T12:00:00+03:30`)
  dateAtNoon.setUTCDate(dateAtNoon.getUTCDate() - ((dateAtNoon.getUTCDay() + 6) % 7))
  return tehranDate(dateAtNoon)
}

function sessionDate(value: string) {
  return new Intl.DateTimeFormat(LOCALE, { dateStyle: 'medium', timeStyle: 'short', timeZone: TIME_ZONE }).format(new Date(value))
}

type EditorSeed = {
  id?: string
  title: string
  category: PracticeCategory
  duration: number
  description: string
  planItemId?: string
  exerciseId?: string | null
  session?: PracticeSession
}

export function PracticeWorkspace({ userId, role, growth = false, onHistoryChange }: { userId: string; role: Role; growth?: boolean; onHistoryChange?: () => void }) {
  const [snapshot, setSnapshot] = useState<PracticeSnapshot | null>(null)
  const snapshotRef = useRef<{ userId: string; role: Role; date: string; snapshot: PracticeSnapshot } | null>(null)
  const snapshotRequest = useRef(0)
  const [history, setHistory] = useState<PracticeSession[]>([])
  const [historyLoading, setHistoryLoading] = useState(true)
  const [historyPlanTotals, setHistoryPlanTotals] = useState<Record<string, number>>({})
  const [historyMissed, setHistoryMissed] = useState<PracticeSnapshot['missedDays']>([])
  const [date, setDate] = useState(() => tehranDate())
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [pending, setPending] = useState(() => role === 'student' && !growth ? readPendingFinish(userId) : null)
  const finishing = useRef(false)
  const [editor, setEditor] = useState<EditorSeed | null>(null)
  const [logTarget, setLogTarget] = useState<DailyPracticeItem | null>(null)
  const [manualOpen, setManualOpen] = useState(false)
  const [missedOpen, setMissedOpen] = useState(false)
  const [exerciseOpen, setExerciseOpen] = useState(false)
  const [tick, setTick] = useState(Date.now())
  const [historyMonth, setHistoryMonth] = useState(() => tehranDate().slice(0, 7))
  function getCurrentSnapshot() {
    const current = snapshotRef.current
    if (!current || current.userId !== userId || current.role !== role || current.date !== date) return null
    return current.snapshot
  }

  const reload = useCallback(async (): Promise<boolean> => {
    const request = ++snapshotRequest.current
    snapshotRef.current = null
    setError(null)
    setSnapshot(null)
    try {
      let result = await loadPractice(userId, role, date)
      if (request !== snapshotRequest.current) return false
      if (role === 'student' && !result.plan && date === tehranDate()) {
        await ensureDailyPlan(userId, date)
        if (request !== snapshotRequest.current) return false
        result = await loadPractice(userId, role, date)
      }
      if (request !== snapshotRequest.current) return false
      snapshotRef.current = { userId, role, date, snapshot: result }
      setSnapshot(result)
      return true
    } catch (cause) {
      if (request === snapshotRequest.current) {
        setError(cause instanceof Error ? cause.message : 'بارگذاری انجام نشد.')
      }
      return false
    }
  }, [date, role, userId])
  const refresh = useCallback(() => {
    void reload()
  }, [reload])

  useEffect(() => {
    void reload()
    return () => {
      snapshotRequest.current += 1
      snapshotRef.current = null
    }
  }, [reload])

  useEffect(() => {
    if (!growth) return
    let cancelled = false
    setHistoryLoading(true)
    setError(null)
    const loadHistory = async () => {
      if (!client) {
        if (!cancelled) { setHistory([]); setHistoryPlanTotals({}); setHistoryMissed([]) }
        return
      }
      let studentId = userId
      if (role === 'instructor') {
        const { data, error: roleError } = await client.rpc('active_student_id')
        if (roleError) throw new Error('شناسایی هنرجو انجام نشد.')
        if (!data) {
          if (!cancelled) { setHistory([]); setHistoryPlanTotals({}); setHistoryMissed([]) }
          return
        }
        studentId = data
      }
      const monthStart = new Date(`${historyMonth}-01T00:00:00+03:30`)
      const rangeStart = new Date(monthStart)
      rangeStart.setUTCDate(rangeStart.getUTCDate() - 13)
      const [year = 0, monthNumber = 1] = historyMonth.split('-').map(Number)
      const nextMonth = new Date(Date.UTC(year, monthNumber, 1, 12))
      const rangeEnd = new Date(`${tehranDate(nextMonth)}T00:00:00+03:30`)
      const { data, error: resultError } = await client.from('practice_sessions').select('*')
        .eq('student_id', studentId).gte('practiced_at', rangeStart.toISOString())
        .lt('practiced_at', rangeEnd.toISOString()).order('practiced_at', { ascending: false })
      if (resultError) throw new Error('بارگذاری تاریخچه انجام نشد.')
      if (cancelled) return
      setHistory(data ?? [])
      const { data: plans, error: planError } = await client.from('daily_practice_plans').select('*')
        .eq('student_id', studentId).gte('practice_date', `${historyMonth}-01`)
        .lt('practice_date', tehranDate(nextMonth))
      if (planError) throw new Error('بارگذاری برنامه‌های پیشین انجام نشد.')
      const { data: missed, error: missedError } = await client.from('missed_practice_days').select('*')
        .eq('student_id', studentId).gte('practice_date', `${historyMonth}-01`)
        .lt('practice_date', tehranDate(nextMonth))
      if (missedError) throw new Error('بارگذاری وضعیت روزها انجام نشد.')
      if (cancelled) return
      setHistoryMissed(missed ?? [])
      const plannedTotals: Record<string, number> = {}
      if (plans?.length) {
        const { data: items, error: itemsError } = await client.from('daily_practice_items').select('*')
          .in('plan_id', plans.map((plan) => plan.id))
        if (itemsError) throw new Error('بارگذاری برنامه‌های پیشین انجام نشد.')
        const planDates = new Map(plans.map((plan) => [plan.id, plan.practice_date]))
        for (const item of items ?? []) {
          const itemDate = planDates.get(item.plan_id)
          if (itemDate && item.is_active) plannedTotals[itemDate] = (plannedTotals[itemDate] ?? 0) + item.planned_seconds
        }
      }
      setHistoryPlanTotals(plannedTotals)
    }
    void loadHistory()
      .catch((cause: unknown) => { if (!cancelled) setError(cause instanceof Error ? cause.message : 'بارگذاری تاریخچه انجام نشد.') })
      .finally(() => { if (!cancelled) setHistoryLoading(false) })
    return () => { cancelled = true }
  }, [growth, historyMonth, role, userId, snapshot?.sessions])

  const timer = snapshot?.timer ?? null
  useEffect(() => {
    if (timer && date !== tehranDate()) setDate(tehranDate())
  }, [date, tick, timer?.id])

  useEffect(() => {
    if (!timer?.is_running || pending?.timerId === timer.id) return
    const timerId = window.setInterval(() => setTick(Date.now()), 1000)
    return () => window.clearInterval(timerId)
  }, [timer?.id, timer?.is_running, timer?.started_at, pending?.timerId])

  const elapsed = useMemo(() => {
    if (!timer) return 0
    if (pending?.timerId === timer.id) return pending.seconds
    return timer.accumulated_seconds + (timer.is_running && timer.started_at
      ? Math.max(0, Math.floor((tick - new Date(timer.started_at).getTime()) / 1000)) : 0)
  }, [tick, timer, pending])

  const { itemSeconds, planned, actual, adherence } = useMemo(
    () => summarizePractice(snapshot?.items ?? [], snapshot?.sessions ?? []),
    [snapshot?.items, snapshot?.sessions],
  )

  async function perform(action: () => Promise<void>, success?: string) {
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      await action()
      const refreshed = await reload()
      if (success && refreshed) setNotice(success)
      if (growth) onHistoryChange?.()
      return true
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'ذخیره انجام نشد.')
      return false
    } finally {
      setBusy(false)
    }
  }

  const isToday = date === tehranDate()

  async function beginTimer(item: DailyPracticeItem) {
    const currentSnapshot = getCurrentSnapshot()
    if (!currentSnapshot) return setError('برای شروع تمرین، ابتدا دفتر را بارگذاری کنید.')
    if (!isToday) return setError('زمان‌سنج فقط برای برنامهٔ امروز فعال است.')
    const currentItem = currentSnapshot.items.find((entry) => entry.id === item.id)
    if (!currentItem) return setError('این تمرین دیگر در برنامهٔ روزانه نیست. دفتر را تازه‌سازی کنید.')
    if (busy || currentSnapshot.timer || pending) return
    await perform(async () => {
      await startTimer({
        student_id: userId, plan_item_id: currentItem.id, exercise_id: currentItem.exercise_id,
        title: currentItem.title, category: currentItem.category, planned_seconds: currentItem.planned_seconds,
        started_at: new Date().toISOString(),
      })
    })
  }

  async function timerAction(action: 'pause' | 'resume' | 'finish' | 'cancel') {
    const currentSnapshot = getCurrentSnapshot()
    const currentTimer = currentSnapshot?.timer
    if (!currentSnapshot || busy || finishing.current) return
    if (action !== 'finish' && (!currentTimer || pending)) return
    if (action === 'cancel' && !window.confirm('زمان‌سنج لغو شود؟ این تمرین در سوابق ثبت نخواهد شد.')) return
    const currentElapsed = currentTimer ? currentTimer.accumulated_seconds + (currentTimer.is_running && currentTimer.started_at
      ? Math.max(0, Math.floor((Date.now() - new Date(currentTimer.started_at).getTime()) / 1000)) : 0) : 0
    if (action !== 'finish') {
      if (!currentTimer) return
      if (!navigator.onLine) return setError('برای تغییر وضعیت زمان‌سنج به اینترنت نیاز دارید.')
      await perform(async () => {
        if (action === 'pause') await updateTimer(currentTimer, false, currentElapsed)
        if (action === 'resume') await updateTimer(currentTimer, true, currentElapsed)
        if (action === 'cancel') await cancelTimer(currentTimer.id)
      })
      return
    }
    const finish = pending ?? (currentTimer ? {
      timerId: currentTimer.id, seconds: currentElapsed, finishedAt: new Date().toISOString(),
    } : null)
    if (!finish) return
    const stored = storePendingFinish(userId, finish)
    setPending(finish)
    setNotice(null)
    if (!navigator.onLine) {
      setError(stored ? 'مدت تمرین در این دستگاه نگه داشته شد. پس از اتصال، ثبت را دوباره بزنید.'
        : 'این دستگاه نتوانست مدت را ذخیره کند. صفحه را باز نگه دارید و پس از اتصال دوباره تلاش کنید.')
      return
    }

    finishing.current = true
    try {
      const saved = await perform(async () => {
        if (currentTimer?.id === finish.timerId) await finishTimer(currentTimer, finish.seconds, finish.finishedAt)
        else if (!(await hasFinishedTimer(userId, finish.timerId))) {
          throw new Error('زمان‌سنج در سرور در دسترس نیست و ثبت قبلی پیدا نشد. مدت را یادداشت کنید و در صورت نیاز تمرین را دستی ثبت کنید.')
        }
        clearPendingFinish(userId)
        setPending(null)
      }, 'زمان تمرین ثبت شد.')
      if (!saved && !stored) setError((message) => (message ? message + ' ' : '') +
        'نسخهٔ محلی ذخیره نشد. صفحه را باز نگه دارید.')
    } finally { finishing.current = false }
  }

  function discardPending() {
    if (busy || !window.confirm('درخواست ثبتِ روی این دستگاه پاک شود؟')) return
    clearPendingFinish(userId)
    setPending(null)
    setTick(Date.now())
    setError(null)
  }

  async function submitPlan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const currentSnapshot = getCurrentSnapshot()
    if (!currentSnapshot) return setError('برای تغییر برنامه، ابتدا دفتر را بارگذاری کنید.')
    if (!isToday) return setError('برنامهٔ روزهای گذشته فقط برای مشاهده است.')
    if (currentSnapshot.timer) return setError('برای تغییر برنامه ابتدا زمان‌سنج را پایان دهید یا لغو کنید.')
    if (busy) return
    const editedItem = editor?.id ? currentSnapshot.items.find((item) => item.id === editor.id) : undefined
    if (editor?.id && !editedItem) return setError('این تمرین دیگر در برنامه نیست. دفتر را تازه‌سازی کنید.')
    const form = new FormData(event.currentTarget)
    const duration = Number(form.get('duration'))
    if (!Number.isInteger(duration) || duration < 1 || duration > 480) {
      setError('زمان باید بین ۱ تا ۴۸۰ دقیقه باشد.')
      return
    }
    const title = String(form.get('title') ?? '').trim()
    if (!title) return setError('عنوان تمرین را وارد کنید.')
    const category = String(form.get('category')) as PracticeCategory
    const exerciseId = String(form.get('exercise_id') ?? '') || null
    await perform(async () => {
      const currentPlan = currentSnapshot.plan ?? await ensureDailyPlan(userId, date)
      const position = editedItem?.position ?? currentSnapshot.items.length
      await savePlanItem(currentPlan.id, userId, {
        id: editor?.id, title, category, planned_seconds: duration * 60,
        description: String(form.get('description') ?? '').trim(), position, exercise_id: exerciseId,
      })
      setEditor(null)
    }, 'برنامهٔ روزانه ذخیره شد.')
  }

  async function submitLog(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const currentSnapshot = getCurrentSnapshot()
    if (!currentSnapshot) return setError('برای ثبت تمرین، ابتدا دفتر را بارگذاری کنید.')
    if (busy) return
    const currentItem = logTarget && currentSnapshot.items.find((item) => item.id === logTarget.id)
    if (logTarget && !currentItem) return setError('تمرین انتخاب‌شده دیگر در برنامه نیست. آن را دوباره انتخاب کنید.')
    const form = new FormData(event.currentTarget)
    const title = String(form.get('title') ?? '').trim()
    const minutes = Number(form.get('duration'))
    if (!title || !Number.isInteger(minutes) || minutes < 1 || minutes > 1440) {
      setError('عنوان و مدت معتبر وارد کنید.')
      return
    }
    const localDate = String(form.get('date') ?? date)
    const savedExerciseId = String(form.get('exercise_id') ?? '') || null
    const assessmentValue = String(form.get('assessment') ?? '')
    const timestamp = new Date(`${localDate}T12:00:00+03:30`).toISOString()
    const originalSessionDate = editor?.session ? tehranDate(new Date(editor.session.practiced_at)) : null
    const planItemId = currentItem && currentSnapshot.plan?.practice_date === localDate
      ? currentItem.id
      : originalSessionDate === localDate ? editor?.session?.plan_item_id ?? null : null
    await perform(async () => {
      await saveSession({
        student_id: userId, plan_item_id: planItemId,
        exercise_id: savedExerciseId,
        title, category: (String(form.get('category')) as PracticeCategory) || currentItem?.category || 'general',
        duration_seconds: minutes * 60, practiced_at: timestamp,
        self_assessment: assessmentValue ? Number(assessmentValue) : null,
        notes: String(form.get('notes') ?? '').trim(),
      }, editor?.session?.id)
      setLogTarget(null)
      setEditor(null)
    }, 'تمرین ثبت شد.')
  }

  async function moveItem(item: DailyPracticeItem, direction: -1 | 1) {
    const currentSnapshot = getCurrentSnapshot()
    if (!currentSnapshot || !isToday || currentSnapshot.timer || busy) return
    const plan = currentSnapshot.plan
    if (!plan) return
    if (!currentSnapshot.items.some((entry) => entry.id === item.id)) return setError('این تمرین دیگر در برنامه نیست. دفتر را تازه‌سازی کنید.')
    const ordered = [...currentSnapshot.items]
    const from = ordered.findIndex((entry) => entry.id === item.id)
    const to = from + direction
    if (to < 0 || to >= ordered.length) return
    const fromItem = ordered[from]
    const toItem = ordered[to]
    if (!fromItem || !toItem) return
    ordered[from] = toItem
    ordered[to] = fromItem
    await perform(async () => {
      for (const [position, row] of ordered.entries()) {
        await savePlanItem(plan.id, userId, {
          id: row.id, title: row.title, category: row.category, planned_seconds: row.planned_seconds,
          description: row.description, position, exercise_id: row.exercise_id,
        })
      }
    })
  }

  async function removePlanItem(item: DailyPracticeItem) {
    const currentSnapshot = getCurrentSnapshot()
    if (!currentSnapshot) return setError('برای تغییر برنامه، ابتدا دفتر را بارگذاری کنید.')
    if (!isToday || currentSnapshot.timer || busy) return
    if (!currentSnapshot.items.some((entry) => entry.id === item.id)) {
      return setError('این تمرین دیگر در برنامه نیست. دفتر را تازه‌سازی کنید.')
    }
    await perform(() => deletePlanItem(item.id), 'تمرین از برنامه حذف شد.')
  }

  async function copyRecommendation(item: PracticeSnapshot['weeklyItems'][number]) {
    const currentSnapshot = getCurrentSnapshot()
    if (!currentSnapshot || !isToday || currentSnapshot.timer || busy) return
    const plan = currentSnapshot.plan
    if (!plan) return
    const currentItem = currentSnapshot.weeklyItems.find((entry) => entry.id === item.id)
    if (!currentItem) return setError('این پیشنهاد دیگر در دسترس نیست. دفتر را تازه‌سازی کنید.')
    await perform(() => savePlanItem(plan.id, userId, {
      title: currentItem.title, category: currentItem.category, planned_seconds: currentItem.recommended_seconds,
      description: currentItem.instructions, position: currentSnapshot.items.length, exercise_id: null,
    }), 'تمرین پیشنهادی به برنامهٔ امروز اضافه شد.')
  }

  const modeTitle = role === 'student' ? isToday ? 'تمرین امروز' : 'مرور تمرین روز' : 'تمرین هنرجو'
  if (!snapshot) return <section className="practice-loading" role={error ? 'alert' : 'status'}>
    {error ? <><p>{error}</p><Button className="button-outline" onClick={() => void reload()}>تلاش دوباره</Button></> : <><span className="spinner" />در حال بارگذاری دفتر تمرین…</>}
  </section>

  if (growth) return <div className="practice-module">
    <PracticeStatus error={error} notice={notice} />
    <HistoryPanel
      sessions={history} month={historyMonth} plannedByDate={historyPlanTotals} missedDays={historyMissed} loading={historyLoading} readOnly={role === 'instructor'} onMonth={setHistoryMonth}
      onEdit={(session) => setEditor({
        title: session.title, category: session.category, duration: Math.max(1, Math.round(session.duration_seconds / 60)),
        description: session.notes, session,
      })}
      onDelete={(session) => window.confirm('این ثبت تمرین حذف شود؟') && void perform(() => deleteSession(session.id), 'ثبت تمرین حذف شد.')}
    />
    <PracticeDialogs
      userId={userId} date={date} editor={editor} logTarget={null} missedOpen={false}
      exerciseOpen={false} manualOpen={false} busy={busy} snapshot={snapshot}
      onClose={() => setEditor(null)} onPlanSubmit={() => {}} onLogSubmit={submitLog}
      onMissedSubmit={() => {}} onExerciseListRefresh={() => {}}
    />
  </div>

  return <div className={role === 'student' ? 'practice-module student-dashboard' : 'practice-module'}>
    <PracticeStatus error={error} notice={notice} />
    {pending && <p className="practice-message pending-finish" role="status">
      ثبت در انتظار تأیید سرور · {formatDuration(pending.seconds)}
      {timer?.id !== pending.timerId && <Button className="button-outline" disabled={busy} onClick={() => void timerAction('finish')}>بررسی ثبت</Button>}
      <Button className="button-outline" disabled={busy} onClick={discardPending}>پاک کردن درخواست محلی</Button>
    </p>}
    {role === 'student' ? (
      <>
        <Card className={timer ? 'practice-overview is-timing' : 'practice-overview'} dir="rtl">
          <div className="overview-copy">
            <h2><ListChecks size={23} aria-hidden="true" />{modeTitle}</h2>
            <p>{dateLabel.format(new Date(date + 'T12:00:00+03:30'))}</p>
          </div>
          <div className="overview-stats">
            <div><Clock3 size={17} aria-hidden="true" /><strong>{formatDuration(planned)}</strong><span>زمان برنامه</span></div>
            <div><Check size={17} aria-hidden="true" /><strong>{formatDuration(actual)}</strong><span>انجام‌شده</span></div>
            <div><Layers3 size={17} aria-hidden="true" /><strong>{new Intl.NumberFormat(LOCALE).format(snapshot.items.length)}</strong><span>تعداد تمرین</span></div>
          </div>
          <ProgressRing value={adherence ?? 0} className="overview-ring">
            <strong>{new Intl.NumberFormat(LOCALE).format(adherence ?? 0)}٪</strong><span>پایبندی برنامه</span>
          </ProgressRing>
          {timer ? <div className="timer-panel" role="timer" aria-live="off">
            <div className="timer-title">
              <strong>{timer.title}</strong><Badge>{categoryLabels[timer.category]}</Badge>
            </div>
            <ProgressRing value={timer.planned_seconds ? Math.min(100, elapsed / timer.planned_seconds * 100) : 0} className="timer-ring">
              <strong className="timer-time">{formatClock(elapsed)}</strong>
              <small>{elapsed > timer.planned_seconds
                ? formatDuration(elapsed - timer.planned_seconds) + ' اضافه'
                : formatDuration(Math.max(timer.planned_seconds - elapsed, 0)) + ' مانده'}</small>
            </ProgressRing>
            <div className="timer-controls">
              <Button className="timer-action" disabled={busy || Boolean(pending)} onClick={() => void timerAction(timer.is_running ? 'pause' : 'resume')}>
                {timer.is_running ? <Pause size={17} /> : <Play size={17} />}{timer.is_running ? 'مکث' : 'ادامه'}
              </Button>
              <Button className="timer-action timer-finish" disabled={busy} onClick={() => void timerAction('finish')}><Check size={17} />{pending ? 'تلاش دوباره برای ثبت' : 'پایان و ثبت'}</Button>
              <button type="button" className="timer-cancel" disabled={busy || Boolean(pending)} onClick={() => void timerAction('cancel')}>لغو</button>
            </div>
          </div> : isToday ? <Button className="overview-start" onClick={() => {
            const firstItem = snapshot.items[0]
            if (firstItem) void beginTimer(firstItem)
          }} disabled={!snapshot.items.length || busy || Boolean(pending)}>
            <Play size={18} fill="currentColor" />شروع تمرین امروز
          </Button> : <p className="past-day-note">سوابق این روز فقط برای مرور نمایش داده می‌شود.</p>}
          <div className="overview-actions">
            <label className="practice-date-picker"><History size={15} /><Input dir="ltr" type="date" value={date} max={tehranDate()} disabled={Boolean(timer)} onChange={(event) => { if (event.target.value) setDate(event.target.value) }} aria-label="روز تمرین" /></label>
            {!actual && <button type="button" disabled={Boolean(timer)} onClick={() => setMissedOpen(true)}><TriangleAlert size={15} />{snapshot.missedDays.length ? 'ویرایش علت تمرین‌نکردن' : 'ثبت علت تمرین‌نکردن'}</button>}
            {isToday && <button type="button" disabled={busy || Boolean(timer) || !snapshot.plan} onClick={() => {
              const currentSnapshot = getCurrentSnapshot()
              if (!currentSnapshot) return setError('برای تغییر برنامه، ابتدا دفتر را بارگذاری کنید.')
              const plan = currentSnapshot.plan
              if (!plan) return setError('برنامه‌ای برای بازیابی پیدا نشد.')
              if (currentSnapshot.timer || busy) return
              if (window.confirm('تمرین‌های امروز با برنامهٔ پیش‌فرض جایگزین شوند؟')) {
                void perform(() => restoreDefaultPlan(plan.id), 'برنامهٔ پیش‌فرض بازیابی شد.')
              }
            }}><RotateCcw size={15} />بازیابی پیش‌فرض</button>}
          </div>
          {snapshot.missedDays[0] && <p className="missed-status" role="status">{snapshot.missedDays[0].reason === 'planned_rest' ? 'استراحت برنامه‌ریزی‌شده' : `علت ثبت‌شده: ${reasonLabels[snapshot.missedDays[0].reason]}`}</p>}
        </Card>
        <Card className="daily-plan">
          <div className="practice-section-heading">
            <div><h2><ListChecks size={20} aria-hidden="true" />برنامهٔ روزانهٔ تمرین</h2><p>{new Intl.NumberFormat('fa-IR').format(snapshot.items.length)} تمرین · {formatDuration(planned)}</p></div>
            <Button className="quiet-add" disabled={!isToday || Boolean(timer) || busy} onClick={() => setEditor({ title: '', category: 'general', duration: 10, description: '' })}><Plus size={19} />افزودن</Button>
          </div>
          {snapshot.items.length ? <ol className="exercise-list">{snapshot.items.map((item, index) => {
            const completed = itemSeconds.get(item.id) ?? 0
            const percent = item.planned_seconds ? Math.min(100, Math.floor(completed / item.planned_seconds * 100)) : 0
            const ExerciseIcon = completed >= item.planned_seconds ? Check : exerciseIcons[item.category]
            return <li className={`exercise-row${completed >= item.planned_seconds ? ' is-complete' : ''}`} key={item.id}>
              <span className="exercise-emblem" aria-hidden="true"><ExerciseIcon size={22} strokeWidth={1.7} /></span>
              <div className="exercise-details">
                <div className="exercise-title"><h3>{item.title}</h3><Badge>{categoryLabels[item.category]}</Badge></div>
                {item.description && <p>{item.description}</p>}
                {item.task_id && <Link className="feedback-meta" to={`/lessons?view=tasks&task=${item.task_id}`}>مشاهدهٔ تکلیف</Link>}
                <div className="exercise-progress"><Progress value={percent} label={`پیشرفت ${item.title}`} /><small>{formatDuration(completed)} از {formatDuration(item.planned_seconds)}</small><span className="completion-label">{completed >= item.planned_seconds ? 'تکمیل‌شده' : completed ? 'در حال تکمیل' : 'شروع‌نشده'}</span></div>
              </div>
              <div className="exercise-tools">
                <button className="round-play" aria-label={`شروع ${item.title}`} disabled={!isToday || busy || Boolean(timer) || Boolean(pending)} onClick={() => void beginTimer(item)}><Play size={19} strokeWidth={1.7} aria-hidden="true" /></button>
                <Menu.Root dir="rtl">
                  <Menu.Trigger asChild>
                    <button className="exercise-more" aria-label={'مدیریت ' + item.title}>
                      <MoreHorizontal size={20} strokeWidth={1.7} aria-hidden="true" />
                    </button>
                  </Menu.Trigger>
                  <Menu.Portal>
                    <Menu.Content className="account-menu exercise-menu" align="end" sideOffset={6} collisionPadding={12}>
                      <Menu.Item className="menu-item" disabled={!isToday || Boolean(timer) || busy}
                        onSelect={() => setEditor({ id: item.id, title: item.title, category: item.category, duration: Math.round(item.planned_seconds / 60), description: item.description, exerciseId: item.exercise_id })}>
                        <Pencil aria-hidden="true" />ویرایش تمرین
                      </Menu.Item>
                      <Menu.Item className="menu-item" onSelect={() => setLogTarget(item)}>
                        <Clock3 aria-hidden="true" />ثبت دستی تمرین
                      </Menu.Item>
                      <Menu.Item className="menu-item" disabled={!isToday || Boolean(timer) || !index || busy} onSelect={() => void moveItem(item, -1)}>
                        <ArrowUp aria-hidden="true" />جابه‌جایی به بالا
                      </Menu.Item>
                      <Menu.Item className="menu-item" disabled={!isToday || Boolean(timer) || index === snapshot.items.length - 1 || busy} onSelect={() => void moveItem(item, 1)}>
                        <ArrowDown aria-hidden="true" />جابه‌جایی به پایین
                      </Menu.Item>
                      <Menu.Separator className="menu-separator" />
                      <Menu.Item className="menu-item remove-button" disabled={!isToday || Boolean(timer) || busy}
                        onSelect={() => { if (window.confirm('«' + item.title + '» از برنامهٔ امروز حذف شود؟')) void removePlanItem(item) }}>
                        <Trash2 aria-hidden="true" />حذف از برنامه
                      </Menu.Item>
                    </Menu.Content>
                  </Menu.Portal>
                </Menu.Root>
              </div>
            </li>
          })}</ol> : <p className="compact-empty">برای این روز برنامه‌ای ثبت نشده است.</p>}
          <div className="plan-footer">
            <Button className="outline-action" disabled={!isToday || Boolean(timer) || busy} onClick={() => setEditor({ title: '', category: 'general', duration: 10, description: '' })}><Plus size={18} />افزودن تمرین دلخواه</Button>
            <Button className="outline-action" onClick={() => setManualOpen(true)}><Clock3 size={17} />ثبت تمرین خارج از برنامه</Button>
            <Button className="outline-action" onClick={() => setExerciseOpen(true)}><MoreHorizontal size={18} />تمرین‌های شخصی من</Button>
          </div>
        </Card>
        {snapshot.weeklyItems.length > 0 && <Card className="recommendation-section">
          <div className="practice-section-heading"><div><p className="eyebrow">پیشنهاد مدرس</p><h2>تمرین‌های پیشنهادی</h2></div></div>
          {snapshot.weeklyItems.map((item) => <div className="recommendation-row" key={item.id}><div><strong>{item.title}</strong><span>{formatDuration(item.recommended_seconds)} · {categoryLabels[item.category]}</span>{item.instructions && <small>{item.instructions}</small>}</div><Button className="recommendation-add" disabled={!isToday || Boolean(timer) || busy} onClick={() => void copyRecommendation(item)}><Plus size={16} />افزودن</Button></div>)}
        </Card>}
        <div className="secondary-grid">
          <section className="journal-section secondary-focus"><CrosshairIcon /><div><h2>تمرکز این هفته</h2><p>{snapshot.weeklyFocus || 'مدرس هنوز اولویت تمرین این هفته را مشخص نکرده است.'}</p></div></section>
          <TeachingSummary role={role} />
        </div>
        <PracticeDialogs
          userId={userId} date={date} editor={editor} logTarget={logTarget} missedOpen={missedOpen}
          exerciseOpen={exerciseOpen} manualOpen={manualOpen} busy={busy} snapshot={snapshot}
          onClose={() => { setEditor(null); setLogTarget(null); setMissedOpen(false); setExerciseOpen(false); setManualOpen(false) }}
          onPlanSubmit={submitPlan} onLogSubmit={submitLog}
          onMissedSubmit={(event) => void submitMissed(event)}
          onExerciseListRefresh={() => { setExerciseOpen(false); refresh() }}
        />
      </>
    ) : <>
      <TeachingSummary role={role} />
      <InstructorWorkspace userId={userId} date={date} onDateChange={setDate} snapshot={snapshot} onReload={refresh} onError={setError} onNotice={setNotice} />
    </>}
  </div>

  async function submitMissed(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const currentSnapshot = getCurrentSnapshot()
    if (!currentSnapshot) return setError('برای ثبت وضعیت روز، ابتدا دفتر را بارگذاری کنید.')
    if (busy) return
    const currentActual = currentSnapshot.sessions.reduce((total, session) => total + session.duration_seconds, 0)
    if (currentActual || currentSnapshot.timer) return setError('برای ثبت روز تمرین‌نکرده، ابتدا ثبت‌های تمرین را بررسی کنید.')
    const form = new FormData(event.currentTarget)
    await perform(() => recordMissedDay({
      student_id: userId, practice_date: date, reason: String(form.get('reason')) as PracticeReason,
      note: String(form.get('note') ?? '').trim(),
    }), 'وضعیت امروز ثبت شد.')
    setMissedOpen(false)
  }
}

function formatClock(seconds: number) {
  const digits = new Intl.NumberFormat('fa-IR-u-nu-latn', { minimumIntegerDigits: 2 })
  return `${digits.format(Math.floor(seconds / 60))}:${digits.format(seconds % 60)}`
}

function CrosshairIcon() { return <Crosshair className="section-icon" size={22} aria-hidden="true" /> }

function PracticeStatus({ error, notice }: { error: string | null; notice: string | null }) {
  return <>{error && <p className="error practice-message" role="alert">{error}</p>}{notice && <p className="success-message" role="status"><Check size={16} />{notice}</p>}</>
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="practice-field"><span>{label}</span>{children}</label>
}

function CategorySelect({ value = 'general' }: { value?: PracticeCategory }) {
  return <Select name="category" defaultValue={value}>{categoryOrder.map((category) => <option value={category} key={category}>{categoryLabels[category]}</option>)}</Select>
}

function PracticeDialogs(props: {
  userId: string; date: string; editor: EditorSeed | null; logTarget: DailyPracticeItem | null
  missedOpen: boolean; exerciseOpen: boolean; manualOpen: boolean; busy: boolean; snapshot: PracticeSnapshot
  onClose: () => void; onPlanSubmit: (event: FormEvent<HTMLFormElement>) => void
  onLogSubmit: (event: FormEvent<HTMLFormElement>) => void
  onMissedSubmit: (event: FormEvent<HTMLFormElement>) => void
  onExerciseListRefresh: () => void
}) {
  const { editor, logTarget, missedOpen, exerciseOpen, manualOpen, snapshot } = props
  const ownExercise = editor?.id ? snapshot.personalExercises.find((exercise) => exercise.id === editor.id) : null
  const taskPlanItem = snapshot.items.some((item) => item.id === editor?.id && item.task_id !== null)
  const taskLog = Boolean(logTarget?.task_id || editor?.session?.task_id)
  return <>
    <Dialog title={editor?.id ? 'ویرایش تمرین روزانه' : 'افزودن تمرین به برنامه'} open={Boolean(editor && !ownExercise && !editor.session)} onClose={props.onClose}>
      <form className="practice-form" onSubmit={props.onPlanSubmit}>
        <Field label="عنوان تمرین"><Input name="title" defaultValue={editor?.title} maxLength={120} required autoFocus /></Field>
        {!taskPlanItem && snapshot.personalExercises.length > 0 && <Field label="تمرین شخصی"><Select name="exercise_id" defaultValue={editor?.exerciseId ?? ''} onChange={(event) => {
          const chosen = snapshot.personalExercises.find((exercise) => exercise.id === event.target.value)
          const form = event.currentTarget.form
          const title = form?.elements.namedItem('title')
          const description = form?.elements.namedItem('description')
          const category = form?.elements.namedItem('category')
          if (title instanceof HTMLInputElement && chosen) title.value = chosen.title
          if (description instanceof HTMLTextAreaElement && chosen) description.value = chosen.description
          if (category instanceof HTMLSelectElement && chosen) category.value = chosen.category
        }}><option value="">انتخاب تمرین شخصی</option>{snapshot.personalExercises.map((exercise) => <option value={exercise.id} key={exercise.id}>{exercise.title}</option>)}</Select></Field>}
        <Field label="دسته‌بندی"><CategorySelect value={editor?.category} /></Field>
        <DurationInput label="زمان برنامه‌ریزی‌شده · دقیقه" value={editor?.duration || 10} max={480} />
        <Field label="توضیحات دلخواه"><Textarea name="description" rows={2} maxLength={1000} defaultValue={editor?.description} /></Field>
        <div className="dialog-actions"><Button type="submit" disabled={props.busy}>ذخیرهٔ تمرین</Button><Button className="button-outline" onClick={props.onClose}>انصراف</Button></div>
      </form>
    </Dialog>
    <Dialog title={editor?.session ? 'ویرایش ثبت تمرین' : 'ثبت دستی تمرین'} open={Boolean(logTarget || editor?.session || manualOpen)} onClose={props.onClose}>
      <form className="practice-form" onSubmit={props.onLogSubmit}>
        {!taskLog && snapshot.personalExercises.length > 0 && <Field label="تمرین شخصی"><Select name="exercise_id" defaultValue={editor?.session?.exercise_id ?? logTarget?.exercise_id ?? ''} onChange={(event) => {
          const chosen = snapshot.personalExercises.find((exercise) => exercise.id === event.target.value)
          const form = event.currentTarget.form
          const title = form?.elements.namedItem('title')
          const category = form?.elements.namedItem('category')
          if (title instanceof HTMLInputElement && chosen) title.value = chosen.title
          if (category instanceof HTMLSelectElement && chosen) category.value = chosen.category
        }}><option value="">ثبت با عنوان دلخواه</option>{snapshot.personalExercises.map((exercise) => <option value={exercise.id} key={exercise.id}>{exercise.title}</option>)}</Select></Field>}
        <Field label="عنوان تمرین"><Input name="title" defaultValue={editor?.session?.title ?? logTarget?.title ?? ''} maxLength={120} required autoFocus /></Field>
        <Field label="دسته‌بندی"><CategorySelect value={editor?.session?.category ?? logTarget?.category} /></Field>
        <Field label="تاریخ تمرین"><Input dir="ltr" name="date" type="date" max={tehranDate()} readOnly={taskLog} defaultValue={editor?.session?.practiced_at ? tehranDate(new Date(editor.session.practiced_at)) : props.date} required /></Field>
        <Field label="زمان تمرین · دقیقه"><Input name="duration" type="number" min="1" max="1440" defaultValue={editor?.session ? Math.max(1, Math.round(editor.session.duration_seconds / 60)) : ''} required inputMode="numeric" /></Field>
        <Field label="ارزیابی شخصی · اختیاری"><Select name="assessment" defaultValue={editor?.session?.self_assessment ?? ''}><option value="">بدون ارزیابی</option>{[1, 2, 3, 4, 5].map((score) => <option value={score} key={score}>{new Intl.NumberFormat('fa-IR').format(score)} از ۵</option>)}</Select></Field>
        <Field label="یادداشت · اختیاری"><Textarea name="notes" rows={2} maxLength={2000} defaultValue={editor?.session?.notes ?? ''} /></Field>
        <div className="dialog-actions"><Button type="submit" disabled={props.busy}>ثبت تمرین</Button><Button className="button-outline" onClick={props.onClose}>انصراف</Button></div>
      </form>
    </Dialog>
    <Dialog title="ثبت تمرین‌نکردن" open={missedOpen} onClose={props.onClose}>
      <form className="practice-form" onSubmit={props.onMissedSubmit}>
        <p className="dialog-date">{dateLabel.format(new Date(`${props.date}T12:00:00+03:30`))}</p>
        <Field label="دلیل"><Select name="reason" defaultValue={snapshot.missedDays[0]?.reason ?? 'time'}>{reasonOrder.map((reason) => <option value={reason} key={reason}>{reasonLabels[reason]}</option>)}</Select></Field>
        <Field label="یادداشت · اختیاری"><Textarea name="note" defaultValue={snapshot.missedDays[0]?.note ?? ''} maxLength={500} rows={2} /></Field>
        <div className="dialog-actions"><Button type="submit" disabled={props.busy}>ثبت وضعیت</Button><Button className="button-outline" onClick={props.onClose}>انصراف</Button></div>
      </form>
    </Dialog>
    <Dialog title="تمرین‌های شخصی من" open={exerciseOpen} onClose={props.onClose}>
      <PersonalExerciseList userId={props.userId} exercises={snapshot.personalExercises} onReload={props.onExerciseListRefresh} />
    </Dialog>
  </>
}

function PersonalExerciseList({ userId, exercises, onReload }: { userId: string; exercises: StudentExercise[]; onReload: () => void }) {
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState<StudentExercise | null>(null)
  const [busy, setBusy] = useState(false)
  async function removeExercise(id: string) {
    setBusy(true)
    setError(null)
    try { await deletePersonalExercise(id); onReload() }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'حذف نشد.') }
    finally { setBusy(false) }
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setBusy(true)
    try {
      await savePersonalExercise({ student_id: userId, title: String(form.get('title')).trim(), category: String(form.get('category')) as PracticeCategory, description: String(form.get('description') ?? '').trim() }, editing?.id)
      setEditing(null)
      onReload()
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'ذخیره نشد.') }
    finally { setBusy(false) }
  }
  return <div className="personal-exercises">
    {error && <p className="error" role="alert">{error}</p>}
    {exercises.map((exercise) => <div className="saved-exercise" key={exercise.id}>
      {editing?.id === exercise.id ? <form className="practice-form" onSubmit={submit}>
        <Field label="عنوان"><Input name="title" defaultValue={exercise.title} required /></Field>
        <Field label="دسته‌بندی"><CategorySelect value={exercise.category} /></Field>
        <Field label="توضیحات"><Textarea name="description" defaultValue={exercise.description} rows={2} /></Field>
        <Button type="submit" disabled={busy}>ذخیره</Button>
      </form> : <><div><strong>{exercise.title}</strong><span>{categoryLabels[exercise.category]}</span></div><button className="exercise-more" aria-label="ویرایش" disabled={busy} onClick={() => setEditing(exercise)}><Pencil size={16} /></button><button className="exercise-more" aria-label="حذف" disabled={busy} onClick={() => window.confirm('این تمرین شخصی حذف شود؟') && void removeExercise(exercise.id)}><Trash2 size={16} /></button></>}
    </div>)}
    <form className="practice-form" onSubmit={submit}>
      <Field label="تمرین شخصی تازه"><Input name="title" maxLength={120} required /></Field>
      <Field label="دسته‌بندی"><CategorySelect /></Field>
      <Field label="توضیحات"><Textarea name="description" rows={2} maxLength={1000} /></Field>
      <Button type="submit" disabled={busy}><Plus size={17} />افزودن به تمرین‌های من</Button>
    </form>
  </div>
}

function monthDayKeys(month: string) {
  const [year = 0, monthNumber = 1] = month.split('-').map(Number)
  const dayCount = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate()
  const today = tehranDate()
  const lastDay = month < today.slice(0, 7) ? dayCount : month > today.slice(0, 7) ? 0 : Number(today.slice(-2))
  return Array.from({ length: lastDay }, (_, index) => `${month}-${String(index + 1).padStart(2, '0')}`)
}

function HistoryPanel({ sessions, month, plannedByDate, missedDays, loading, readOnly, onMonth, onEdit, onDelete }: {
  sessions: PracticeSession[]; month: string; onMonth: (value: string) => void
  plannedByDate: Record<string, number>
  missedDays: PracticeSnapshot['missedDays']
  loading: boolean
  readOnly: boolean
  onEdit: (session: PracticeSession) => void; onDelete: (session: PracticeSession) => void
}) {
  const dailyTotals = new Map<string, number>()
  for (const session of sessions) {
    const day = tehranDate(new Date(session.practiced_at))
    dailyTotals.set(day, (dailyTotals.get(day) ?? 0) + session.duration_seconds)
  }
  const monthSessions = sessions.filter((session) => tehranDate(new Date(session.practiced_at)).startsWith(month))
  const total = monthSessions.reduce((sum, row) => sum + row.duration_seconds, 0)
  const averageRatings = monthSessions.filter((row) => row.self_assessment !== null)
  const average = averageRatings.length ? averageRatings.reduce((sum, row) => sum + (row.self_assessment ?? 0), 0) / averageRatings.length : null
  const [year = 0, monthNumber = 1] = month.split('-').map(Number)
  const monthDayCount = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate()
  const lastDay = month === tehranDate().slice(0, 7) ? Number(tehranDate().slice(-2)) : monthDayCount
  const weekEndDate = new Date(Date.UTC(year, monthNumber - 1, lastDay, 12))
  const weekStartDate = new Date(weekEndDate)
  weekStartDate.setUTCDate(weekStartDate.getUTCDate() - 6)
  const weekDays = Array.from({ length: 7 }, (_, index) => {
    const day = new Date(weekStartDate)
    day.setUTCDate(day.getUTCDate() + index)
    return { day, seconds: dailyTotals.get(tehranDate(day)) ?? 0 }
  })
  const weekTotal = weekDays.reduce((sum, day) => sum + day.seconds, 0)
  const peak = Math.max(1, ...weekDays.map(({ seconds }) => seconds))
  const categoryTotals = new Map<PracticeCategory, number>()
  for (const session of monthSessions) categoryTotals.set(session.category, (categoryTotals.get(session.category) ?? 0) + session.duration_seconds)
  return <Card className="history-panel">
    <div className="practice-section-heading"><div><p className="eyebrow"><History size={15} /> دفتر ثبت تمرین</p><h2>سوابق تمرین</h2></div><Input dir="ltr" type="month" value={month} max={tehranDate().slice(0, 7)} onChange={(event) => { if (event.target.value) onMonth(event.target.value) }} aria-label="ماه سوابق" /></div>
    <div className="history-summary"><div><strong>{formatDuration(total)}</strong><span>مجموع تمرین ماه</span></div><div><strong>{formatDuration(weekTotal)}</strong><span>{month === tehranDate().slice(0, 7) ? 'هفت روز اخیر' : 'هفت روز پایانی ماه'}</span></div><div><strong>{average === null ? '—' : `${new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 1 }).format(average)} از ۵`}</strong><span>ارزیابی شخصی</span></div></div>
    {!loading && weekTotal > 0 && <figure className="history-chart">
      <figcaption>{month === tehranDate().slice(0, 7) ? 'تمرین در هفت روز اخیر' : 'تمرین در هفت روز پایانی ماه'}</figcaption>
      <ol>{weekDays.map(({ day, seconds }) => {
        const label = new Intl.DateTimeFormat(LOCALE, { weekday: 'short', timeZone: TIME_ZONE }).format(day)
        return <li key={tehranDate(day)}>
          <div className="history-bar" aria-hidden="true"><span style={{ height: (seconds / peak * 100) + '%' }} /></div>
          <span>{label}</span><small>{new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 1 }).format(seconds / 60)} دقیقه</small>
        </li>
      })}</ol>
    </figure>}
    <div className="category-summary">{categoryOrder.map((category) => <div key={category}><span>{categoryLabels[category]}</span><strong>{formatDuration(categoryTotals.get(category) ?? 0)}</strong></div>)}</div>
    {loading ? <p className="compact-empty" role="status">در حال بارگذاری سوابق تمرین…</p> : monthSessions.length ? monthSessions.map((session) => <SessionRow key={session.id} session={session} readOnly={readOnly} onEdit={() => onEdit(session)} onDelete={() => onDelete(session)} />) : <p className="compact-empty">برای این ماه تمرینی ثبت نشده است.</p>}
    <details className="recent-history"><summary>روزهای ماه</summary>{monthDayKeys(month).reverse().map((date) => {
      const seconds = dailyTotals.get(date) ?? 0
      const missed = missedDays.find((day) => day.practice_date === date)
      const status = seconds ? 'تمرین ثبت‌شده' : missed?.reason === 'planned_rest' ? 'استراحت برنامه‌ریزی‌شده' : missed ? `تمرین‌نکردن · ${reasonLabels[missed.reason]}` : 'فعالیت ثبت‌نشده'
      const planned = plannedByDate[date] ?? 0
      const totalLabel = planned ? `${formatDuration(seconds)} · ${formatDuration(planned)} برنامه` : seconds ? formatDuration(seconds) : '—'
      return <div className="history-day" key={date}><span>{dateLabel.format(new Date(`${date}T12:00:00+03:30`))}<small>{status}</small></span><strong>{totalLabel}</strong></div>
    })}</details>
  </Card>
}

function SessionRow({ session, onEdit, onDelete, readOnly = false }: {
  session: PracticeSession; onEdit: () => void; onDelete: () => void; readOnly?: boolean
}) {
  return <article className="session-row">
    <div className="session-marker" />
    <div className="session-copy"><h3>{session.title}</h3><p>{categoryLabels[session.category]} · {sessionDate(session.practiced_at)}</p>{session.notes && <small>{session.notes}</small>}</div>
    <strong>{formatDuration(session.duration_seconds)}</strong>
    {!readOnly && <><button className="exercise-more" aria-label="ویرایش ثبت" onClick={onEdit}><Pencil size={16} /></button><button className="exercise-more" aria-label="حذف ثبت" onClick={onDelete}><Trash2 size={16} /></button></>}
  </article>
}

function InstructorWorkspace({ userId, date, onDateChange, snapshot, onReload, onError, onNotice }: {
  userId: string; date: string; onDateChange: (date: string) => void; snapshot: PracticeSnapshot
  onReload: () => void; onError: (message: string | null) => void; onNotice: (message: string | null) => void
}) {
  const [libraryOpen, setLibraryOpen] = useState(false)
  const [recommendationOpen, setRecommendationOpen] = useState(false)
  const [editingExercise, setEditingExercise] = useState<InstructorExercise | null>(null)
  const [libraryBusy, setLibraryBusy] = useState(false)
  const [recommendationBusy, setRecommendationBusy] = useState(false)
  const [focusBusy, setFocusBusy] = useState(false)
  const [focus, setFocus] = useState(snapshot.weeklyPlan?.focus ?? '')
  useEffect(() => setFocus(snapshot.weeklyPlan?.focus ?? ''), [snapshot.weeklyPlan?.id, snapshot.weeklyPlan?.focus])
  async function getStudentId() {
    if (!client) throw new Error('اتصال به دفتر برقرار نیست.')
    const { data, error } = await client.rpc('active_student_id')
    if (error || !data) throw new Error('هنرجوی فعالی برای این حساب پیدا نشد.')
    return data
  }
  async function submitExercise(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!client) return
    const form = new FormData(event.currentTarget)
    setLibraryBusy(true)
    onError(null)
    try {
      await saveInstructorExercise({ instructor_id: userId, title: String(form.get('title')).trim(), category: String(form.get('category')) as PracticeCategory, instructions: String(form.get('instructions') ?? '').trim() }, editingExercise?.id)
      setLibraryOpen(false); setEditingExercise(null); onNotice('تمرین آموزشی ذخیره شد.'); onReload()
    } catch (cause) { onError(cause instanceof Error ? cause.message : 'ذخیره انجام نشد.') }
    finally { setLibraryBusy(false) }
  }
  async function saveFocus() {
    if (focusBusy) return
    setFocusBusy(true)
    onError(null)
    try { await saveWeeklyPlan({ instructor_id: userId, student_id: await getStudentId(), week_start: getWeekStart(date), focus }); onNotice('تمرکز هفتگی ذخیره شد.'); onReload() }
    catch (cause) { onError(cause instanceof Error ? cause.message : 'ذخیره انجام نشد.') }
    finally { setFocusBusy(false) }
  }
  async function addRecommendation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const libraryExerciseId = String(form.get('library_exercise_id') ?? '') || null
    if (recommendationBusy) return
    setRecommendationBusy(true)
    onError(null)
    try {
      const studentId = await getStudentId()
      const duration = Number(form.get('duration'))
      if (!Number.isInteger(duration) || duration < 1 || duration > 480) throw new Error('زمان پیشنهادی باید بین ۱ تا ۴۸۰ دقیقه باشد.')
      const plan = await saveWeeklyPlan({ instructor_id: userId, student_id: studentId, week_start: getWeekStart(date), focus })
      await saveWeeklyItem({ plan_id: plan.id, student_id: studentId, instructor_exercise_id: libraryExerciseId, title: String(form.get('title')).trim(), category: String(form.get('category')) as PracticeCategory, recommended_seconds: duration * 60, instructions: String(form.get('instructions') ?? '').trim(), position: snapshot.weeklyItems.length })
      setRecommendationOpen(false); onNotice('تمرین به پیشنهاد این هفته افزوده شد.'); onReload()
    } catch (cause) { onError(cause instanceof Error ? cause.message : 'ذخیره انجام نشد.') }
    finally { setRecommendationBusy(false) }
  }
  async function removeInstructorExercise(exercise: InstructorExercise) {
    if (!window.confirm(`«${exercise.title}» از کتابخانهٔ آموزشی حذف شود؟`)) return
    if (libraryBusy) return
    setLibraryBusy(true)
    onError(null)
    try { await deleteInstructorExercise(exercise.id); onNotice('تمرین آموزشی حذف شد.'); onReload() }
    catch (cause) { onError(cause instanceof Error ? cause.message : 'حذف انجام نشد.') }
    finally { setLibraryBusy(false) }
  }
  const { actual, planned, adherence } = summarizePractice(snapshot.items, snapshot.sessions)
  const categoryTotals = new Map<PracticeCategory, number>()
  for (const session of snapshot.sessions) categoryTotals.set(session.category, (categoryTotals.get(session.category) ?? 0) + session.duration_seconds)
  return <div className="instructor-practice">
    <Card className="practice-overview instructor-overview">
      <label className="instructor-date">روز مشاهده <Input dir="ltr" type="date" value={date} max={tehranDate()} onChange={(event) => { if (event.target.value) onDateChange(event.target.value) }} /></label>
      <p className="eyebrow">گزارش روزانهٔ هنرجو</p><h2>{formatDuration(actual)} تمرین انجام‌شده</h2>
      <p>{formatDuration(planned)} برنامه‌ریزی‌شده · {snapshot.items.length} تمرین · {new Intl.NumberFormat('fa-IR').format(adherence ?? 0)}٪ پایبندی</p>
    </Card>
    <div className="category-summary instructor-category-summary">{categoryOrder.map((category) => <div key={category}><span>{categoryLabels[category]}</span><strong>{formatDuration(categoryTotals.get(category) ?? 0)}</strong></div>)}</div>
    <Card className="instructor-focus"><div><p className="eyebrow">اولویت این هفته</p>{snapshot.weeklyFocus && <p className="feedback-meta">اولویت منتشرشده · {snapshot.weeklyFocus}</p>}<Textarea value={focus} onChange={(event) => setFocus(event.target.value)} maxLength={1000} rows={2} placeholder="یک نکتهٔ فنی برای تمرین هنرجو…" /></div><Button disabled={focusBusy} onClick={() => void saveFocus()}>{focusBusy ? 'در حال ذخیره…' : 'ذخیرهٔ تمرکز'}</Button></Card>
    <section className="practice-section-heading instructor-heading"><div><h2>تمرین‌های پیشنهادشده</h2><p>برنامهٔ هنرجو مستقل و بدون تغییر باقی می‌ماند.</p></div><Button className="quiet-add" disabled={recommendationBusy} onClick={() => setRecommendationOpen(true)}><Plus size={18} />پیشنهاد تمرین</Button></section>
    {!snapshot.weeklyItems.length && <p className="compact-empty">برای این هفته پیشنهادی ثبت نشده است.</p>}
    {snapshot.weeklyItems.map((item) => <article className="recommendation-row" key={item.id}><div><strong>{item.title}</strong><span>{formatDuration(item.recommended_seconds)} · {categoryLabels[item.category]}</span>{item.instructions && <small>{item.instructions}</small>}</div></article>)}
    <Card className="daily-plan instructor-observation instructor-readonly"><div className="practice-section-heading"><h2>برنامه و ثبت‌های هنرجو</h2><Badge>فقط مشاهده</Badge></div>{snapshot.items.map((item) => <article className="instructor-observed" key={item.id}><div><strong>{item.title}</strong><small>{categoryLabels[item.category]} · {formatDuration(item.planned_seconds)} برنامه</small></div><strong>{formatDuration(snapshot.sessions.filter((session) => session.plan_item_id === item.id).reduce((sum, session) => sum + session.duration_seconds, 0))} ثبت‌شده</strong></article>)}{snapshot.sessions.map((session) => <SessionRow key={session.id} session={session} readOnly onEdit={() => {}} onDelete={() => {}} />)}</Card>
    <Card className="daily-plan instructor-observation instructor-library"><div className="practice-section-heading"><div><h2>تمرین‌های قابل استفاده</h2><p>کتابخانهٔ آموزشی مدرس</p></div><Button className="quiet-add" disabled={libraryBusy} onClick={() => { setEditingExercise(null); setLibraryOpen(true) }}><Plus size={17} />تعریف تمرین</Button></div>{snapshot.instructorExercises.length ? snapshot.instructorExercises.map((exercise) => <div className="instructor-observed" key={exercise.id}><div><strong>{exercise.title}</strong><small>{categoryLabels[exercise.category]}</small><span>{exercise.instructions}</span></div><div className="exercise-tools"><button className="exercise-more" aria-label={`ویرایش ${exercise.title}`} disabled={libraryBusy} onClick={() => { setEditingExercise(exercise); setLibraryOpen(true) }}><Pencil size={16} /></button><button className="exercise-more" aria-label={`حذف ${exercise.title}`} disabled={libraryBusy} onClick={() => void removeInstructorExercise(exercise)}><Trash2 size={16} /></button></div></div>) : <p className="compact-empty">کتابخانه هنوز تمرینی ندارد.</p>}</Card>
    <Dialog title={editingExercise ? 'ویرایش تمرین آموزشی' : 'تعریف تمرین آموزشی'} open={libraryOpen} onClose={() => { if (!libraryBusy) { setLibraryOpen(false); setEditingExercise(null) } }}><form className="practice-form" onSubmit={submitExercise}><Field label="عنوان تمرین"><Input name="title" defaultValue={editingExercise?.title ?? ''} required maxLength={120} /></Field><Field label="دسته‌بندی"><CategorySelect value={editingExercise?.category} /></Field><Field label="راهنمای فنی"><Textarea name="instructions" defaultValue={editingExercise?.instructions ?? ''} rows={3} maxLength={1000} /></Field><Button type="submit" disabled={libraryBusy}>{libraryBusy ? 'در حال ذخیره…' : 'ذخیره در کتابخانه'}</Button></form></Dialog>
    <Dialog title="پیشنهاد تمرین برای این هفته" open={recommendationOpen} onClose={() => setRecommendationOpen(false)}><form className="practice-form" onSubmit={addRecommendation}>
      {snapshot.instructorExercises.length > 0 && <Field label="از کتابخانهٔ آموزشی"><Select name="library_exercise_id" defaultValue="" onChange={(event) => { const exercise = snapshot.instructorExercises.find((row) => row.id === event.target.value); const form = event.currentTarget.form; const title = form?.elements.namedItem('title'); const category = form?.elements.namedItem('category'); const instructions = form?.elements.namedItem('instructions'); if (title instanceof HTMLInputElement && exercise) title.value = exercise.title; if (category instanceof HTMLSelectElement && exercise) category.value = exercise.category; if (instructions instanceof HTMLTextAreaElement && exercise) instructions.value = exercise.instructions }}><option value="">تمرین دلخواه</option>{snapshot.instructorExercises.map((exercise) => <option value={exercise.id} key={exercise.id}>{exercise.title}</option>)}</Select></Field>}
      <Field label="عنوان تمرین"><Input name="title" required maxLength={120} /></Field><Field label="دسته‌بندی"><CategorySelect /></Field><Field label="مدت پیشنهادی · دقیقه"><Input name="duration" type="number" min="1" max="480" defaultValue="10" required /></Field><Field label="راهنمای فنی"><Textarea name="instructions" rows={3} maxLength={1000} /></Field><Button type="submit" disabled={recommendationBusy}>{recommendationBusy ? 'در حال ثبت…' : 'ثبت پیشنهاد'}</Button></form></Dialog>
  </div>
}

