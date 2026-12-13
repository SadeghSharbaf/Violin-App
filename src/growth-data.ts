import { client } from './auth'
import { LOCALE, TIME_ZONE } from './config'
import type { DailyPlan, DailyPracticeItem, GoalAction, Mistake, MistakeEvent, MistakeObservation, MonthlyGoal, PracticeCategory, PracticeSession, Role, WeeklyLesson } from './database'
import { recurrence } from './feedback-data'
import { tehranDate } from './practice-data'
import { summarizePractice } from './practice-metrics'

export type Period = 'week' | 'month' | 'quarter'
export const periodLabels: Record<Period,string> = { week: 'هفته', month: 'ماه', quarter: 'سه ماه' }
export const dateLabel = (day: string) => new Intl.DateTimeFormat(LOCALE, { dateStyle: 'medium', timeZone: TIME_ZONE }).format(new Date(day + 'T12:00:00+03:30'))

function shift(day: string, days: number) {
  const date = new Date(day + 'T12:00:00+03:30')
  date.setUTCDate(date.getUTCDate() + days)
  return tehranDate(date)
}

const persianDay = new Intl.DateTimeFormat('en-u-ca-persian-nu-latn', { timeZone: TIME_ZONE, day: 'numeric' })
function monthStart(day: string) {
  const position = Number(persianDay.format(new Date(day + 'T12:00:00+03:30')))
  return shift(day, 1 - position)
}

export function growthRange(period: Period, weeksAgo = 0) {
  const today = tehranDate()
  const month = monthStart(today)
  const week = shift(today, -((new Date(today + 'T12:00:00+03:30').getUTCDay() + 1) % 7))
  const prior = monthStart(shift(month, -1))
  const from = period === 'week' ? shift(week,-7*weeksAgo) : period === 'month' ? month : monthStart(shift(prior, -1))
  const until = period==='week' && weeksAgo>0 ? shift(from,7) : shift(today,1)
  const days = Math.round((Date.parse(until)-Date.parse(from))/86400000)
  return { today, from, until, through:shift(until,-1), days, month, monthEnd: shift(monthStart(shift(month, 32)), -1) }
}
type Range = ReturnType<typeof growthRange>
const midnight = (day: string) => new Date(day + 'T00:00:00+03:30').toISOString()
const sessionDay = (time: string) => tehranDate(new Date(time))

function connection() {
  if (!client) throw new Error('اتصال به دفتر برقرار نیست.')
  return client
}

type Response<T> = { data: T[] | null; error: { message: string } | null }
async function pages<T>(read: (first: number, last: number) => PromiseLike<Response<T>>) {
  const rows: T[] = []
  for (let first = 0; ; first += 250) {
    const { data, error } = await read(first, first + 249)
    if (error || !data) throw new Error('بارگذاری روند رشد انجام نشد.')
    rows.push(...data)
    if (data.length < 250) return rows
  }
}

export async function growthStudent(role: Role, userId: string) {
  if (role === 'student') return userId
  const { data, error } = await connection().rpc('active_student_id')
  if (error || !data) throw new Error('هنرجوی فعال در دسترس نیست.')
  return data
}

type SessionMetric = Pick<PracticeSession, 'id' | 'plan_item_id' | 'duration_seconds' | 'category' | 'practiced_at' | 'mistake_id' | 'title' | 'exercise_id' | 'task_id'>
type LessonScore = Pick<WeeklyLesson, 'id' | 'lesson_date' | 'score'>
type PlanItemMetric = Pick<DailyPracticeItem, 'id' | 'plan_id' | 'planned_seconds' | 'title' | 'category' | 'exercise_id' | 'task_id' | 'is_active'>
type DailyMetric = Pick<DailyPlan, 'id' | 'practice_date'>

export async function loadGrowth(student: string, range: Range) {
  const db = connection()
  const sessionFrom = range.from < range.month ? monthStart(range.from) : range.month
  const [allSessions, plans, scores, goals] = await Promise.all([
    pages<SessionMetric>((a,b) => db.from('practice_sessions').select('id,plan_item_id,duration_seconds,category,practiced_at,mistake_id,title,exercise_id,task_id').eq('student_id',student).gte('practiced_at',midnight(sessionFrom)).lt('practiced_at',midnight(shift(range.today,1))).order('id').range(a,b)),
    pages<DailyMetric>((a,b) => db.from('daily_practice_plans').select('id,practice_date').eq('student_id',student).gte('practice_date',range.from).lt('practice_date',range.until).order('id').range(a,b)),
    pages<LessonScore>((a,b) => db.from('weekly_lessons').select('id,lesson_date,score').eq('student_id',student).eq('status','completed').not('score','is',null).gte('lesson_date',range.from).lt('lesson_date',range.until).order('lesson_date').order('id').range(a,b)),
    pages<MonthlyGoal>((a,b) => db.from('monthly_goals').select('*').eq('student_id',student).gte('month_start',monthStart(sessionFrom)).lte('month_start',range.month).order('month_start',{ascending:false}).order('id').range(a,b)),
  ])
  const planIds = plans.map((plan) => plan.id)
  const items = planIds.length ? await pages<PlanItemMetric>((a,b) => db.from('daily_practice_items').select('id,plan_id,planned_seconds,title,category,exercise_id,task_id,is_active').eq('student_id',student).in('plan_id',planIds).order('id').range(a,b)) : []
  const sessions = allSessions.filter((row) => row.practiced_at && sessionDay(row.practiced_at) >= range.from && sessionDay(row.practiced_at) < range.until)
  const dayTotals = new Map<string, number>()
  const categoryTotals = new Map<PracticeCategory, number>()
  const planDates = new Map(plans.map((plan) => [plan.id,plan.practice_date]))
  const itemDates = new Map(items.map((item) => [item.id,planDates.get(item.plan_id)]))
  for (const row of sessions) {
    const day = sessionDay(row.practiced_at)
    dayTotals.set(day, (dayTotals.get(day) ?? 0) + row.duration_seconds)
    categoryTotals.set(row.category, (categoryTotals.get(row.category) ?? 0) + row.duration_seconds)
  }
  const metrics = summarizePractice(items.filter(item=>item.is_active),sessions.map((row) => ({
    ...row, plan_item_id: row.plan_item_id && itemDates.get(row.plan_item_id) === sessionDay(row.practiced_at) ? row.plan_item_id : null,
  })))
  return { sessions, allSessions, scores, goals, metrics, dayTotals, categoryTotals, items, planDates }
}

export function practiceBars(range: Range, totals: Map<string,number>, period: Period, daily = period === 'week') {
  const bars: { day: string; seconds: number }[] = []
  let day = range.from
  while (day < range.until) {
    let seconds = 0
    const start = day
    for (let i=0; i<(daily ? 1 : 7) && day < range.until; i++) {
      seconds += totals.get(day) ?? 0
      day = shift(day,1)
    }
    bars.push({ day: start, seconds })
  }
  return bars
}

export async function loadMistakeGrowth(student: string, range: Range) {
  const db = connection()
  const [mistakes, resolutions, lessons] = await Promise.all([
    pages<Mistake>((a,b) => db.from('mistakes').select('*').eq('student_id',student).order('id').range(a,b)),
    pages<MistakeEvent>((a,b) => db.from('mistake_events').select('*').eq('student_id',student).eq('event_type','resolved').gte('created_at',midnight(range.from)).lt('created_at',midnight(range.until)).order('created_at').order('id').range(a,b)),
    pages<WeeklyLesson>((a,b) => db.from('weekly_lessons').select('*').eq('student_id',student).eq('status','completed').gte('lesson_date',range.from).lt('lesson_date',range.until).order('id').range(a,b)),
  ])
  const ids = lessons.map((row) => row.id)
  const observations = ids.length ? await pages<MistakeObservation>((a,b) => db.from('mistake_observations').select('*').eq('student_id',student).in('lesson_id',ids).order('id').range(a,b)) : []
  const recurring = mistakes.map((item) => ({ item, ...recurrence(item,lessons,observations) })).filter((row) => row.longest >= 2).sort((a,b) => b.longest - a.longest)
  const byId = new Map(mistakes.map((row) => [row.id,row]))
  return { mistakes, recurring, resolutions: resolutions.flatMap((event) => {
    const item = byId.get(event.mistake_id)
    return item ? [{ event, item, days: Math.max(0, Math.round((Date.parse(sessionDay(event.created_at)) - Date.parse(item.first_observed)) / 86400000)) }] : []
  }) }
}

export type GoalDraft = Pick<MonthlyGoal,'title' | 'description' | 'category' | 'starts_on' | 'ends_on' | 'criteria' | 'target_minutes'>
export async function saveGoal(draft: GoalDraft, goal?: MonthlyGoal) {
  const { error } = await connection().rpc('save_monthly_goal',{
    goal_id: goal?.id ?? null, expected_version: goal?.updated_at ?? null, goal_title: draft.title,
    detail: draft.description, goal_category: draft.category, starts: draft.starts_on, ends: draft.ends_on,
    success_criteria: draft.criteria, minutes: draft.target_minutes,
  })
  if (error) throw new Error('هدف ذخیره نشد. هر دو تاریخ باید در یک ماه شمسی باشند. در صورت تغییر هم‌زمان، صفحه را تازه‌سازی کنید.')
}

export async function actOnGoal(goal: MonthlyGoal, action: GoalAction, note = '') {
  const { error } = await connection().rpc('act_on_monthly_goal',{
    goal_id: goal.id, expected_version: goal.updated_at, action_name: action, instructor_note: note,
  })
  if (error) throw new Error('تغییر ثبت نشد. سقف دو هدف فعال، شرایط انتشار و وضعیت تازهٔ هدف را بررسی کنید.')
}

export function exerciseSeries(data: Awaited<ReturnType<typeof loadGrowth>>, filter?: PracticeCategory) {
  const identity = (row: Pick<SessionMetric,'task_id'|'exercise_id'|'category'|'title'>) =>
    row.task_id ? 'task:'+row.task_id : row.exercise_id ? 'exercise:'+row.exercise_id : row.category+':'+row.title.trim().normalize('NFC')
  const groups = new Map<string,{key:string;title:string;category:PracticeCategory; actual:Map<string,number>;planned:Map<string,number>}>()
  const get = (key:string,title:string,category:PracticeCategory) => {
    const current=groups.get(key)
    if(current)return current
    const fresh={key,title,category,actual:new Map<string,number>(),planned:new Map<string,number>()}
    groups.set(key,fresh)
    return fresh
  }
  const byId=new Map(data.items.map(item=>[item.id,item]))
  for(const item of data.items) {
    if(!item.is_active || (filter&&item.category!==filter))continue
    const date=data.planDates.get(item.plan_id)
    if(!date)continue
    const map=get(identity(item),item.title,item.category).planned
    map.set(date,(map.get(date)??0)+item.planned_seconds)
  }
  for(const row of data.sessions) {
    if(filter&&row.category!==filter)continue
    const linked=row.plan_item_id?byId.get(row.plan_item_id):undefined
    const map=get(identity(linked??row),linked?.title??row.title,row.category).actual
    const date=sessionDay(row.practiced_at)
    map.set(date,(map.get(date)??0)+row.duration_seconds)
  }
  return [...groups.values()].sort((a,b)=>a.title.localeCompare(b.title,'fa'))
}
