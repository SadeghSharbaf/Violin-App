import { client } from './auth'
import type {
  DailyPlan, DailyPracticeItem, InstructorExercise, InstructorWeeklyPlan,
  InstructorWeeklyPlanItem, MissedPracticeDay, PracticeCategory, PracticeReason,
  PracticeSession, PracticeTimer, StudentExercise,
} from './database'

export type PracticeSnapshot = {
  plan: DailyPlan | null
  items: DailyPracticeItem[]
  sessions: PracticeSession[]
  timer: PracticeTimer | null
  personalExercises: StudentExercise[]
  correctiveMistakes?: ReadonlyMap<string, string>
  instructorExercises: InstructorExercise[]
  weeklyPlan: InstructorWeeklyPlan | null
  weeklyFocus: string
  weeklyItems: InstructorWeeklyPlanItem[]
  missedDays: MissedPracticeDay[]
}

export function tehranDate(date = new Date()) {
  return new Intl.DateTimeFormat('sv-SE', {
    year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Asia/Tehran',
  }).format(date)
}

function tehranMidnight(date: string) {
  return new Date(`${date}T00:00:00+03:30`)
}

function weekStart(date: string) {
  const start = new Date(`${date}T12:00:00+03:30`)
  start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7))
  return tehranDate(start)
}

export async function loadPractice(userId: string, role: 'student' | 'instructor', date: string): Promise<PracticeSnapshot> {
  if (!client) throw new Error('تنظیمات اتصال کامل نیست.')
  const dayStart = tehranMidnight(date).toISOString()
  const nextStart = tehranMidnight(tehranDate(new Date(tehranMidnight(date).getTime() + 86400000))).toISOString()

  if (role === 'student') {
    const [planResult, sessionsResult, timerResult, exercisesResult, weeklyResult, missedResult, focusResult] = await Promise.all([
      client.from('daily_practice_plans').select('*').eq('student_id', userId).eq('practice_date', date).maybeSingle(),
      client.from('practice_sessions').select('*').eq('student_id', userId).gte('practiced_at', dayStart).lt('practiced_at', nextStart).order('practiced_at', { ascending: false }),
      client.from('practice_timers').select('*').eq('student_id', userId).maybeSingle(),
      client.from('student_exercises').select('*').eq('student_id', userId).order('created_at'),
      client.from('instructor_weekly_plans').select('*').eq('student_id', userId).eq('week_start', weekStart(date)).maybeSingle(),
      client.from('missed_practice_days').select('*').eq('student_id', userId).eq('practice_date', date).maybeSingle(),
      client.from('instructor_weekly_plans').select('focus').eq('student_id', userId).lte('week_start', weekStart(date)).neq('focus', '').order('week_start', { ascending: false }).limit(1).maybeSingle(),
    ])
    if (planResult.error || sessionsResult.error || timerResult.error || exercisesResult.error || weeklyResult.error || missedResult.error || focusResult.error) throw new Error('بارگذاری تمرین‌ها انجام نشد. دوباره تلاش کنید.')
    const [itemsResult, weeklyItemsResult] = await Promise.all([
      planResult.data
        ? client.from('daily_practice_items').select('*').eq('plan_id', planResult.data.id).eq('is_active', true).order('position')
        : Promise.resolve({ data: [], error: null }),
      weeklyResult.data
        ? client.from('instructor_weekly_plan_items').select('*').eq('plan_id', weeklyResult.data.id).order('position')
        : Promise.resolve({ data: [], error: null }),
    ])
    if (itemsResult.error || weeklyItemsResult.error) throw new Error('بارگذاری برنامه انجام نشد.')
    return {
      plan: planResult.data,
      items: itemsResult.data ?? [],
      sessions: sessionsResult.data ?? [],
      timer: timerResult.data,
      personalExercises: exercisesResult.data ?? [],
      instructorExercises: [],
      weeklyPlan: weeklyResult.data, weeklyFocus: focusResult.data?.focus ?? '',
      weeklyItems: weeklyItemsResult.data ?? [],
      missedDays: missedResult.data ? [missedResult.data] : [],
    }
  }

  const [studentResult, exercisesResult] = await Promise.all([
    client.rpc('active_student_id'),
    client.from('instructor_exercises').select('*').order('created_at', { ascending: false }),
  ])
  if (studentResult.error || exercisesResult.error) throw new Error('بارگذاری دفتر هنرجو انجام نشد.')
  const studentId = studentResult.data
  if (!studentId) return emptySnapshot()

  const db = client
  const [personalExercises, correctionsResult, planResult, sessions, weeklyResult, missedResult, focusResult] = await Promise.all([
    readPracticeRows<StudentExercise>((from, until) => db.from('student_exercises').select('*')
      .eq('student_id', studentId).order('title').order('id').range(from, until)),
    client.from('corrective_exercises').select('id,mistake_id').eq('student_id', studentId),
    client.from('daily_practice_plans').select('*').eq('student_id', studentId).eq('practice_date', date).maybeSingle(),
    readPracticeRows<PracticeSession>((from, until) => db.from('practice_sessions').select('*').eq('student_id', studentId)
      .gte('practiced_at', dayStart).lt('practiced_at', nextStart).order('practiced_at', { ascending: false }).order('id').range(from, until)),
    client.from('instructor_weekly_plans').select('*').eq('student_id', studentId).eq('week_start', weekStart(date)).maybeSingle(),
    client.from('missed_practice_days').select('*').eq('student_id', studentId).eq('practice_date', date).maybeSingle(),
    client.from('instructor_weekly_plans').select('focus').eq('student_id', studentId).lte('week_start', weekStart(date)).neq('focus', '').order('week_start', { ascending: false }).limit(1).maybeSingle(),
  ])
  if (planResult.error || weeklyResult.error || missedResult.error || focusResult.error || correctionsResult.error) throw new Error('بارگذاری دفتر هنرجو انجام نشد.')
  const [itemsResult, weeklyItemsResult] = await Promise.all([
    planResult.data ? client.from('daily_practice_items').select('*').eq('plan_id', planResult.data.id).order('position') : Promise.resolve({ data: [], error: null }),
    weeklyResult.data ? client.from('instructor_weekly_plan_items').select('*').eq('plan_id', weeklyResult.data.id).order('position') : Promise.resolve({ data: [], error: null }),
  ])
  if (itemsResult.error || weeklyItemsResult.error) throw new Error('بارگذاری برنامه انجام نشد.')
  const items = itemsResult.data ?? []
  const links = items.length
    ? await client.from('corrective_plan_items').select('plan_item_id,corrective_id').eq('student_id', studentId).in('plan_item_id', items.map((item) => item.id))
    : { data: [], error: null }
  if (links.error) throw new Error('پیوندهای اصلاحی بارگذاری نشدند.')
  const mistakeByCorrection = new Map(correctionsResult.data?.map((row) => [row.id, row.mistake_id]))
  const correctiveMistakes = new Map<string, string>()
  for (const link of links.data ?? []) {
    const mistake = mistakeByCorrection.get(link.corrective_id)
    if (mistake) correctiveMistakes.set(link.plan_item_id, mistake)
  }
  return {
    correctiveMistakes,
    plan: planResult.data, items: itemsResult.data ?? [], sessions,
    timer: null, personalExercises,
    instructorExercises: exercisesResult.data ?? [], weeklyPlan: weeklyResult.data, weeklyFocus: focusResult.data?.focus ?? '',
    weeklyItems: weeklyItemsResult.data ?? [], missedDays: missedResult.data ? [missedResult.data] : [],
  }
}

export async function readPracticeRows<T>(read: (from: number, until: number) => PromiseLike<{
  data: T[] | null; error: unknown
}>) {
  const rows: T[] = []
  const size = 250
  for (let from = 0; ; from += size) {
    const { data, error } = await read(from, from + size - 1)
    if (error || !data) throw new Error('بارگذاری دفتر هنرجو انجام نشد.')
    rows.push(...data)
    if (data.length < size) return rows
  }
}

function emptySnapshot(): PracticeSnapshot {
  return { plan: null, items: [], sessions: [], timer: null, personalExercises: [], instructorExercises: [], weeklyPlan: null, weeklyFocus: '', weeklyItems: [], missedDays: [] }
}

export async function ensureDailyPlan(studentId: string, date: string) {
  if (!client) throw new Error('اتصال به دفتر برقرار نیست.')
  const created = await client.rpc('ensure_today_practice_plan', { expected_date: date })
  if (created.error || !created.data) throw new Error('ایجاد برنامهٔ امروز انجام نشد.')
  const plan = await client.from('daily_practice_plans').select()
    .eq('id', created.data).eq('student_id', studentId).single()
  if (plan.error || !plan.data) throw new Error('برنامهٔ امروز پیدا نشد.')
  return plan.data
}

export async function savePlanItem(planId: string, studentId: string, input: {
  id?: string; title: string; category: PracticeCategory; planned_seconds: number; description: string; position: number; exercise_id?: string | null
}) {
  if (!client) throw new Error('اتصال به دفتر برقرار نیست.')
  const row = { ...input, plan_id: planId, student_id: studentId }
  const result = input.id
    ? await client.from('daily_practice_items').update(row).eq('id', input.id)
    : await client.from('daily_practice_items').insert(row)
  if (result.error) throw new Error('ذخیرهٔ تمرین انجام نشد.')
}

export async function deletePlanItem(id: string) {
  if (!client) throw new Error('اتصال به دفتر برقرار نیست.')
  const { error } = await client.from('daily_practice_items').update({ is_active: false }).eq('id', id)
  if (error) throw new Error('حذف تمرین انجام نشد.')
}

export async function saveSession(input: {
  student_id: string; plan_item_id?: string | null; exercise_id?: string | null; title: string;
  category: PracticeCategory; duration_seconds: number; practiced_at: string; self_assessment?: number | null; notes?: string
}, id?: string) {
  if (!client) throw new Error('اتصال به دفتر برقرار نیست.')
  const result = id
    ? await client.from('practice_sessions').update(input).eq('id', id)
    : await client.from('practice_sessions').insert(input)
  if (result.error) throw new Error('ثبت تمرین انجام نشد.')
}

export async function deleteSession(id: string) {
  if (!client) throw new Error('اتصال به دفتر برقرار نیست.')
  const { error } = await client.from('practice_sessions').delete().eq('id', id)
  if (error) throw new Error('حذف ثبت تمرین انجام نشد.')
}

export async function startTimer(input: {
  student_id: string; plan_item_id: string | null; exercise_id: string | null; title: string;
  category: PracticeCategory; planned_seconds: number; started_at: string
}) {
  if (!client) throw new Error('اتصال به دفتر برقرار نیست.')
  const { data, error } = await client.from('practice_timers').insert(input).select().single()
  if (error || !data) throw new Error('زمان‌سنج دیگری در حال اجراست. صفحه را تازه‌سازی کنید.')
  return data
}

export async function updateTimer(timer: PracticeTimer, running: boolean, elapsed: number) {
  if (!client) throw new Error('اتصال به دفتر برقرار نیست.')
  const { error } = await client.from('practice_timers').update({
    is_running: running, accumulated_seconds: elapsed, started_at: running ? new Date().toISOString() : null,
  }).eq('id', timer.id)
  if (error) throw new Error('وضعیت زمان‌سنج ذخیره نشد.')
}

export async function finishTimer(timer: PracticeTimer, duration: number, finishedAt: string) {
  if (!client) throw new Error('اتصال به دفتر برقرار نیست.')
  const session = {
    student_id: timer.student_id, plan_item_id: timer.plan_item_id, exercise_id: timer.exercise_id,
    timer_id: timer.id, title: timer.title, category: timer.category, duration_seconds: Math.max(1, duration),
    practiced_at: finishedAt, self_assessment: null, notes: '',
  }
  const { error: saveError } = await client.from('practice_sessions').insert(session)
  if (saveError && !(await hasFinishedTimer(timer.student_id, timer.id))) {
    throw new Error('ثبت زمان تمرین انجام نشد.')
  }
  const { error: removeError } = await client.from('practice_timers').delete().eq('id', timer.id)
  if (removeError) throw new Error('تمرین ثبت شد، اما پاک‌سازی زمان‌سنج انجام نشد.')
}

export async function hasFinishedTimer(studentId: string, timerId: string) {
  if (!client) throw new Error('اتصال به دفتر برقرار نیست.')
  const { data, error } = await client.from('practice_sessions').select('id')
    .eq('student_id', studentId).eq('timer_id', timerId).maybeSingle()
  if (error) throw new Error('بررسی وضعیت ثبت ممکن نشد. دوباره تلاش کنید.')
  return Boolean(data)
}

export async function cancelTimer(id: string) {
  if (!client) throw new Error('اتصال به دفتر برقرار نیست.')
  const { error } = await client.from('practice_timers').delete().eq('id', id)
  if (error) throw new Error('لغو زمان‌سنج انجام نشد.')
}

export async function savePersonalExercise(input: {
  student_id: string; title: string; category: PracticeCategory; description: string
}, id?: string) {
  if (!client) throw new Error('اتصال به دفتر برقرار نیست.')
  const result = id
    ? await client.from('student_exercises').update(input).eq('id', id)
    : await client.from('student_exercises').insert(input)
  if (result.error) throw new Error('ذخیرهٔ تمرین شخصی انجام نشد.')
}

export async function deletePersonalExercise(id: string) {
  if (!client) throw new Error('اتصال به دفتر برقرار نیست.')
  const { error } = await client.from('student_exercises').delete().eq('id', id)
  if (error) throw new Error('حذف تمرین شخصی انجام نشد.')
}

export async function recordMissedDay(input: {
  student_id: string; practice_date: string; reason: PracticeReason; note: string
}) {
  if (!client) throw new Error('اتصال به دفتر برقرار نیست.')
  const { error } = await client.from('missed_practice_days').upsert(input, { onConflict: 'student_id,practice_date' })
  if (error) throw new Error('ثبت وضعیت روز انجام نشد.')
}

export async function restoreDefaultPlan(planId: string) {
  if (!client) throw new Error('اتصال به دفتر برقرار نیست.')
  const { error } = await client.rpc('restore_default_daily_plan', { target_plan_id: planId })
  if (error) throw new Error('بازیابی برنامهٔ پیش‌فرض انجام نشد.')
}

export async function saveInstructorExercise(input: {
  instructor_id: string; title: string; category: PracticeCategory; instructions: string
}, id?: string) {
  if (!client) throw new Error('اتصال به دفتر برقرار نیست.')
  const result = id ? await client.from('instructor_exercises').update(input).eq('id', id) : await client.from('instructor_exercises').insert(input)
  if (result.error) throw new Error('ذخیرهٔ تمرین مدرس انجام نشد.')
}

export async function deleteInstructorExercise(id: string) {
  if (!client) throw new Error('اتصال به دفتر برقرار نیست.')
  const { error } = await client.from('instructor_exercises').delete().eq('id', id)
  if (error) throw new Error('حذف تمرین مدرس انجام نشد.')
}

export async function saveWeeklyPlan(input: { instructor_id: string; student_id: string; week_start: string; focus: string }) {
  if (!client) throw new Error('اتصال به دفتر برقرار نیست.')
  const { data, error } = await client.from('instructor_weekly_plans').upsert(input, { onConflict: 'student_id,week_start' }).select().single()
  if (error) throw new Error('ذخیرهٔ تمرکز این هفته انجام نشد.')
  return data
}

export async function saveWeeklyItem(input: {
  plan_id: string; student_id: string; instructor_exercise_id: string | null; title: string;
  category: PracticeCategory; recommended_seconds: number; instructions: string; position: number
}) {
  if (!client) throw new Error('اتصال به دفتر برقرار نیست.')
  const { error } = await client.from('instructor_weekly_plan_items').insert(input)
  if (error) throw new Error('افزودن به برنامهٔ پیشنهادی انجام نشد.')
}

export function formatDuration(seconds: number) {
  const minutes = Math.floor(seconds / 60)
  const remainder = seconds % 60
  if (!minutes) return `${new Intl.NumberFormat('fa-IR').format(remainder)} ثانیه`
  return remainder ? `${new Intl.NumberFormat('fa-IR').format(minutes)} دقیقه و ${new Intl.NumberFormat('fa-IR').format(remainder)} ثانیه` : `${new Intl.NumberFormat('fa-IR').format(minutes)} دقیقه`
}

export const categoryLabels: Record<PracticeCategory, string> = {
  bowing: 'تمرین آرشه',
  touch: 'تمرین تاچ',
  without_bow: 'تمرین بدون آرشه',
  general: 'تمرین کلی',
}

export const reasonLabels: Record<PracticeReason, string> = {
  time: 'کمبود وقت', fatigue: 'خستگی', busy: 'مشغله', motivation: 'بی‌انگیزگی',
  planned_rest: 'استراحت برنامه‌ریزی‌شده', illness: 'بیماری', other: 'سایر موارد',
}
