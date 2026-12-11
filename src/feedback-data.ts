import { useEffect, useState } from 'react'
import { client } from './auth'
import type { CorrectiveExercise, CriticismDraft, InstructorExercise, LessonCriticism, LessonStatus, Mistake, MistakeAction, MistakeEvent, MistakeObservation, PracticeCategory, PracticeSession, Role, WeeklyLesson } from './database'
import { ensureDailyPlan, tehranDate } from './practice-data'

function connection() {
  if (!client) throw new Error('اتصال به دفتر برقرار نیست.')
  return client
}

type Page<T> = { data: T[] | null; error: { message: string } | null }
async function allRows<T>(read: (from: number, to: number) => PromiseLike<Page<T>>) {
  const result: T[] = []
  const pageSize = 250
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await read(from, from + pageSize - 1)
    if (error || !data) throw new Error('بارگذاری بازخورد انجام نشد.')
    result.push(...data)
    if (data.length < pageSize) return result
  }
}

async function loadFeedback(role: Role) {
  const db = connection()
  const [lessons, mistakes, criticisms, observations, events, exercises, sessions, library] = await Promise.all([
    allRows<WeeklyLesson>((a,b) => db.from('weekly_lessons').select('*').order('lesson_date', { ascending: false }).order('id').range(a,b)),
    allRows<Mistake>((a,b) => db.from('mistakes').select('*').order('last_observed', { ascending: false }).order('id').range(a,b)),
    allRows<LessonCriticism>((a,b) => db.from('lesson_criticisms').select('*').order('created_at').order('id').range(a,b)),
    allRows<MistakeObservation>((a,b) => db.from('mistake_observations').select('*').order('id').range(a,b)),
    allRows<MistakeEvent>((a,b) => db.from('mistake_events').select('*').order('created_at').order('id').range(a,b)),
    allRows<CorrectiveExercise>((a,b) => db.from('corrective_exercises').select('*').order('created_at').order('id').range(a,b)),
    allRows<Pick<PracticeSession, 'mistake_id' | 'duration_seconds'>>((a,b) => db.from('practice_sessions').select('mistake_id,duration_seconds').not('mistake_id','is',null).order('id').range(a,b)),
    role === 'instructor' ? allRows<InstructorExercise>((a,b) => db.from('instructor_exercises').select('*').order('title').order('id').range(a,b)) : [],
  ])
  return { lessons, mistakes, criticisms, observations, events, exercises, sessions, library }
}

export type Feedback = Awaited<ReturnType<typeof loadFeedback>>

export function useFeedback(role: Role) {
  const [version, setVersion] = useState(0)
  const [state, setState] = useState<{ data?: Feedback; error?: string }>({})
  useEffect(() => {
    let canceled = false
    void loadFeedback(role).then(
      (data) => { if (!canceled) setState({ data }) },
      () => { if (!canceled) setState({ error: 'بازخوردها بارگذاری نشدند.' }) },
    )
    return () => { canceled = true }
  }, [role, version])
  return { ...state, refresh: () => setVersion((value) => value + 1) }
}

export type LessonForm = {
  date: string; week: string; score: number | null; focus: string; notes: string; criticisms: CriticismDraft[]
}

export async function saveLesson(lesson: WeeklyLesson | null, form: LessonForm, status: LessonStatus) {
  const { error } = await connection().rpc('save_weekly_lesson', {
    target: lesson?.id ?? null, expected_version: lesson?.updated_at ?? null, week_key: form.week,
    lesson_day: form.date, next_state: status, overall: form.score, priority: form.focus,
    technical_notes: form.notes, criticisms: form.criticisms,
  })
  if (error?.code === '23505') throw new Error('برای این هفته جلسه‌ای ثبت شده است.')
  if (error) throw new Error('جلسه ذخیره نشد. تاریخ، امتیاز، اولویت و انتقادها را بررسی کنید. اگر جلسه تغییر کرده است، صفحه را تازه‌سازی کنید.')
}

export async function transitionMistake(id: string, action: MistakeAction, note: string, lesson?: string) {
  const { error } = await connection().rpc('change_mistake', { target: id, action, note_text: note, lesson_ref: lesson ?? null })
  if (error) throw new Error('تغییر وضعیت انجام نشد. وضعیت تازه و جلسهٔ انتخابی را بررسی کنید.')
}

export async function recommendCorrection(id: string, libraryId: string, minutes: number, instructions: string, title: string, category: PracticeCategory) {
  const { error } = await connection().rpc('save_corrective_exercise', {
    target: id, library_id: libraryId || null, seconds: minutes * 60, technical_note: instructions, new_title: title, new_category: category,
  })
  if (error) throw new Error('تمرین اصلاحی ذخیره نشد.')
}

export async function addCorrection(userId: string, id: string) {
  const db = connection()
  const date = tehranDate()
  const { data, error } = await db.from('daily_practice_plans').select('id').eq('student_id',userId).eq('practice_date',date).maybeSingle()
  if (error) throw new Error('برنامهٔ امروز در دسترس نیست.')
  if (!data) await ensureDailyPlan(userId,date)
  const result = await db.rpc('add_corrective_practice', { target: id })
  if (result.error) throw new Error('افزودن تمرین انجام نشد. اگر زمان‌سنج فعال است، ابتدا آن را متوقف کنید.')
}

export function recurrence(mistake: Mistake, lessons: WeeklyLesson[], observations: MistakeObservation[]) {
  const observed = new Set(observations.filter((row) => row.mistake_id === mistake.id).map((row) => row.lesson_id))
  const completed = lessons.filter((row) => row.status === 'completed' && row.student_id === mistake.student_id)
    .sort((a,b) => a.session_week.localeCompare(b.session_week))
  let total = 0, current = 0, longest = 0
  for (const lesson of completed) {
    current = observed.has(lesson.id) ? current + 1 : 0
    if (current) total += 1
    longest = Math.max(longest, current)
  }
  return { total, current, longest }
}

export function recurrenceLabel(total: number, current: number) {
  if (current >= 4) return 'نیازمند بازبینی روش تمرین'
  if (current === 3) return 'نیازمند توجه ویژه'
  if (current === 2) return 'اشتباه تکرارشونده'
  return total === 1 ? 'اشتباه جدید' : 'سابقهٔ مشاهده'
}

async function loadTeachingSummary(role: Role) {
  const db = connection()
  const [recent, mistakes, next] = await Promise.all([
    db.from('weekly_lessons').select('*').eq('status','completed').order('session_week',{ascending:false}).limit(8),
    allRows<Mistake>((a,b) => db.from('mistakes').select('*').neq('status','resolved').order('last_observed',{ascending:false}).order('id').range(a,b)),
    role === 'instructor'
      ? db.from('weekly_lessons').select('lesson_date').in('status',['scheduled','draft']).gte('lesson_date',tehranDate())
        .order('lesson_date').order('id').limit(1).maybeSingle()
      : { data: null, error: null },
  ])
  if (recent.error || next.error) throw new Error('خلاصهٔ آموزش بارگذاری نشد.')
  const lessons = recent.data ?? []
  const activeIds = mistakes.map((item) => item.id)
  const batches = Array.from({ length: Math.ceil(activeIds.length / 50) }, (_, index) => activeIds.slice(index * 50, (index + 1) * 50))
  const [observations, ...corrections] = await Promise.all([
    lessons.length ? allRows<MistakeObservation>((a,b) => db.from('mistake_observations').select('*')
      .in('lesson_id',lessons.map((row) => row.id)).order('id').range(a,b)) : [],
    ...batches.map((ids) => db.from('corrective_exercises').select('*').in('mistake_id',ids)
      .order('created_at',{ascending:false}).order('id').limit(3)),
  ] as const)
  if (corrections.some((result) => result.error)) throw new Error('تمرین‌های اصلاحی بارگذاری نشدند.')
  const exercises = corrections.flatMap((result) => result.data ?? [])
    .sort((a,b) => b.created_at.localeCompare(a.created_at) || a.id.localeCompare(b.id)).slice(0,3)
  return { lessons, mistakes, observations, exercises, upcoming: next.data }
}

export function useTeachingSummary(role: Role) {
  const [version, setVersion] = useState(0)
  const [state, setState] = useState<{ data?: Awaited<ReturnType<typeof loadTeachingSummary>>; error?: string }>({})
  useEffect(() => {
    let current = true
    void loadTeachingSummary(role).then(
      (data) => { if (current) setState({ data }) },
      () => { if (current) setState({ error: 'خلاصهٔ آموزش بارگذاری نشد.' }) },
    )
    return () => { current = false }
  }, [role,version])
  return { ...state, refresh: () => setVersion((previous) => previous + 1) }
}
