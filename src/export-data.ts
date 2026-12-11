import { client } from './auth'
import { TIME_ZONE } from './config'
import type { Role } from './database'
import { tehranDate } from './practice-data'

declare const __APP_VERSION__: string
type Format = 'json' | 'practice' | 'evaluations' | 'goals'
type Query<T> = (first: number, last: number) => PromiseLike<{ data: T[] | null; error: unknown }>
async function all<T>(read: Query<T>) {
  const size = 250
  const rows: T[] = []
  for (let first = 0; ; first += size) {
    const { data, error } = await read(first, first + size - 1)
    if (error || !data) throw new Error('بخشی از اطلاعات دریافت نشد. خروجی ساخته نشد.')
    rows.push(...data)
    if (data.length < size) return rows
  }
}

function cell(value: unknown) {
  let text = value == null ? '' : String(value)
  if (typeof value === 'string' && (/^[\s\uFEFF]*[=+\-@＝＋－＠]/u.test(text) || /^[\t\r\n]/.test(text))) text = "'" + text
  return '"' + text.replaceAll('"', '""') + '"'
}

function csv(metadata: Record<string, string | number>, columns: string[], rows: unknown[][]) {
  const records = rows.length ? rows : [columns.map(() => '')]
  return '\uFEFF' + [[...Object.keys(metadata), ...columns], ...records.map((row) => [...Object.values(metadata), ...row])]
    .map((row) => row.map(cell).join(',')).join('\r\n')
}

function download(content: string, mime: string, filename: string) {
  const address = URL.createObjectURL(new Blob([content], { type: mime + ';charset=utf-8' }))
  const link = document.createElement('a')
  link.href = address
  link.download = filename
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(address), 30_000)
}

function connection() {
  if (!client) throw new Error('اتصال به دفتر برقرار نیست.')
  return client
}

export async function exportData(owner: string, role: Role, format: Format, signal: AbortSignal) {
  const db = connection()
  async function checkAccess() {
    signal.throwIfAborted()
    const { data, error } = await db.from('authorized_profiles').select('id,role').eq('id',owner).abortSignal(signal).maybeSingle()
    if (error || !data || data.id !== owner || data.role !== role) throw new Error('دسترسی حساب تغییر کرده است. دوباره وارد شوید.')
  }
  await checkAccess()
  let student = owner
  if (role === 'instructor') {
    const { data, error } = await db.rpc('active_student_id').abortSignal(signal)
    if (error || !data) throw new Error('هنرجوی فعال در دسترس نیست.')
    student = data
  }

  const sessions = () => all((a,b) => db.from('practice_sessions').select('*').eq('student_id',student).order('id').range(a,b).abortSignal(signal))
  const lessons = (completed: boolean) => all((a,b) => {
    const query = db.from('weekly_lessons').select('*').eq('student_id',student)
    if (completed) query.eq('status','completed')
    if (role === 'instructor') query.eq('instructor_id',owner)
    return query.order('id').range(a,b).abortSignal(signal)
  })
  const goals = () => all((a,b) => db.from('monthly_goals').select('*').eq('student_id',student).order('id').range(a,b).abortSignal(signal))
  const metadata = { exported_at: new Date().toISOString(), app_version: __APP_VERSION__, format_version: 1, timezone: TIME_ZONE, role }
  const name = 'کرسندو-' + tehranDate(new Date(metadata.exported_at))
  let content: string

  if (format === 'practice') {
    content = csv(metadata, ['شناسه','زمان ثبت تمرین','عنوان','دسته','مدت به ثانیه','ارزیابی شخصی','یادداشت','نوع','شناسهٔ برنامه','شناسهٔ اشتباه'],
      (await sessions()).map((row) => [row.id,row.practiced_at,row.title,row.category,row.duration_seconds,row.self_assessment,row.notes,
        row.timer_id ? 'زمان‌سنج' : 'دستی',row.plan_item_id,row.mistake_id]))
  } else if (format === 'evaluations') {
    content = csv(metadata, ['شناسه','تاریخ جلسه','نمره','تمرکز','یادداشت'],
      (await lessons(true)).map((row) => [row.id,row.lesson_date,row.score,row.focus,row.notes]))
  } else if (format === 'goals') {
    content = csv(metadata, ['شناسه','عنوان','آغاز','پایان','وضعیت','معیار موفقیت','نتیجه','تاریخ تکمیل'],
      (await goals()).map((row) => [row.id,row.title,row.starts_on,row.ends_on,row.status,row.criteria,row.feedback,row.completed_at]))
  } else {
    const [practiceSessions, weeklyLessons, monthlyGoals, practicePlans, planItems, exercises, criticisms, mistakes, observations, events, corrective, missedDays, instructorExercises, weeklyPlans, weeklyItems] = await Promise.all([
      sessions(), lessons(role === 'student'), goals(),
      all((a,b) => db.from('daily_practice_plans').select('*').eq('student_id',student).order('id').range(a,b).abortSignal(signal)),
      all((a,b) => db.from('daily_practice_items').select('*').eq('student_id',student).order('id').range(a,b).abortSignal(signal)),
      role === 'student' ? all((a,b) => db.from('student_exercises').select('*').eq('student_id',student).order('id').range(a,b).abortSignal(signal)) : [],
      all((a,b) => db.from('lesson_criticisms').select('*').eq('student_id',student).order('id').range(a,b).abortSignal(signal)),
      all((a,b) => db.from('mistakes').select('*').eq('student_id',student).order('id').range(a,b).abortSignal(signal)),
      all((a,b) => db.from('mistake_observations').select('*').eq('student_id',student).order('id').range(a,b).abortSignal(signal)),
      all((a,b) => db.from('mistake_events').select('*').eq('student_id',student).order('id').range(a,b).abortSignal(signal)),
      all((a,b) => db.from('corrective_exercises').select('*').eq('student_id',student).order('id').range(a,b).abortSignal(signal)),
      all((a,b) => db.from('missed_practice_days').select('*').eq('student_id',student).order('id').range(a,b).abortSignal(signal)),
      role === 'instructor' ? all((a,b) => db.from('instructor_exercises').select('*').eq('instructor_id',owner).order('id').range(a,b).abortSignal(signal)) : [],
      all((a,b) => db.from('instructor_weekly_plans').select('*').eq('student_id',student).order('id').range(a,b).abortSignal(signal)),
      all((a,b) => db.from('instructor_weekly_plan_items').select('*').eq('student_id',student).order('id').range(a,b).abortSignal(signal)),
    ])
    const visibleLessons = role === 'instructor' ? weeklyLessons
      : weeklyLessons.map(({ draft_criticisms: _draft, ...lesson }) => lesson)
    content = JSON.stringify({ ...metadata, data: { practiceSessions, weeklyLessons: visibleLessons, monthlyGoals, practicePlans, planItems, exercises,
      criticisms, mistakes, observations, events, corrective, missedDays, instructorExercises, weeklyPlans, weeklyItems } }, null, 2)
  }
  await checkAccess()
  const labels = { json: 'بایگانی', practice: 'تمرین', evaluations: 'ارزیابی', goals: 'هدف‌ها' }
  download(content, format === 'json' ? 'application/json' : 'text/csv', name + '-' + labels[format] + (format === 'json' ? '.json' : '.csv'))
}
