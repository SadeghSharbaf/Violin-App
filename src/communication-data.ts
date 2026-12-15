import { useEffect, useState } from 'react'
import { client } from './auth'
import type { CommunicationCounts, CorrectiveExercise, DirectMessage, InstructorExercise, InstructorNote, InstructorTask, Mistake, PracticeCategory, QuestionReply, QuestionStatus, QuestionThread, RelatedContent, TaskEvent, TaskStatus, WeeklyLesson } from './database'

function db() {
  if (!client) throw new Error('اتصال به دفتر برقرار نیست.')
  return client
}
type Result<T> = { data: T | null; error: { code?: string } | null }
function rows<T>(result: Result<T[]>) {
  if (result.error || !result.data) throw new Error('اطلاعات دریافت نشد. دوباره تلاش کنید.')
  return result.data
}
async function pages<T>(read: (first: number,last: number) => PromiseLike<Result<T[]>>) {
  const output: T[] = []
  for (let first=0; ;first+=100) {
    const page = rows(await read(first,first+99))
    output.push(...page)
    if (page.length<100) return output
  }
}
async function write(query: PromiseLike<{ error: unknown }>) {
  if ((await query).error) throw new Error('تغییر ثبت نشد. اتصال، وضعیت تازه و دسترسی حساب را بررسی کنید.')
}

export const refreshCommunication = () => window.dispatchEvent(new Event('crescendo-communication'))
export function useCommunication<T>(load: () => Promise<T>, live = true) {
  const [data,setData] = useState<T>()
  const [error,setError] = useState('')
  useEffect(() => {
    let active=true, running=false, again=false
    async function refresh() {
      if (!active || (live && document.visibilityState === 'hidden')) return
      if (running) { again=true; return }
      running=true
      try {
        const value = await load()
        if (active) { setData(value); setError('') }
      } catch {
        if (active) setError('اطلاعات تازه دریافت نشد. اتصال را بررسی کنید.')
      } finally {
        running=false
        if (again) { again=false; void refresh() }
      }
    }
    const listener = () => void refresh()
    listener()
    const timer = live ? window.setInterval(listener,8000) : undefined
    window.addEventListener('focus',listener)
    window.addEventListener('online',listener)
    document.addEventListener('visibilitychange',listener)
    window.addEventListener('crescendo-communication',listener)
    return () => {
      active=false
      if (timer !== undefined) window.clearInterval(timer)
      window.removeEventListener('focus',listener)
      window.removeEventListener('online',listener)
      document.removeEventListener('visibilitychange',listener)
      window.removeEventListener('crescendo-communication',listener)
    }
  },[load,live])
  return { data,error }
}

export async function unread() {
  const result = await db().rpc('communication_unread')
  return rows<CommunicationCounts>(result)[0]
}
export async function conversationName() {
  const { data, error } = await db().rpc('conversation_name')
  if (error || !data) throw new Error('نام مخاطب دریافت نشد.')
  return data
}

export const messagePageSize = 30
export async function messages(before?: DirectMessage) {
  let query = db().from('direct_messages').select('*')
  if (before) query = query.or('created_at.lt.'+before.created_at+',and(created_at.eq.'+before.created_at+',id.lt.'+before.id+')')
  return rows<DirectMessage>(await query.order('created_at',{ascending:false}).order('id',{ascending:false}).limit(messagePageSize))
}
// Older messages can acquire receipts after leaving the latest page.
export async function messageReceipts(ids: string[]) {
  const confirmed: DirectMessage[] = []
  for (let i = 0; i < ids.length; i += 100) {
    const result = await db().from('direct_messages').select('*')
      .in('id', ids.slice(i, i + 100)).not('read_at', 'is', null)
    confirmed.push(...rows<DirectMessage>(result))
  }
  return confirmed
}

export function sendMessage(id: string,body: string) {
  return write(db().rpc('send_direct_message',{record_id:id,message_body:body}))
}
export function questionThreads() {
  return pages<QuestionThread>((a,b) => db().from('question_threads').select('*').order('created_at',{ascending:false}).order('id').range(a,b))
}
export function questionReplies(id:string) {
  return pages<QuestionReply>((a,b) => db().from('question_replies').select('*').eq('thread_id',id).order('created_at').order('id').range(a,b))
}

export const emptyLinks: RelatedContent = { lesson_id:null,exercise_id:null,mistake_id:null }
function linkArgs(links: RelatedContent) {
  return { lesson_ref:links.lesson_id,exercise_ref:links.exercise_id,mistake_ref:links.mistake_id }
}
export function writeQuestion(id: string, thread: string | null, subject: string, body: string, links = emptyLinks) {
  return write(db().rpc('write_question',{record_id:id,thread_ref:thread,subject_text:subject,message_body:body,...linkArgs(links)}))
}
export function changeQuestion(id:string,status:QuestionStatus) {
  return write(db().rpc('set_question_status',{target:id,next_status:status}))
}
export function instructorNotes() {
  return pages<InstructorNote>((a,b) => db().from('instructor_notes').select('*').order('created_at',{ascending:false}).order('id').range(a,b))
}
export function saveNote(id:string, version:string|null, operation:'draft'|'publish'|'archive', title:string, body:string, links:RelatedContent) {
  return write(db().rpc('save_instructor_note',{target:id,version_at:version,operation,title_text:title,message_body:body,...linkArgs(links)}))
}

export async function taskData() {
  const [tasks,events] = await Promise.all([
    pages<InstructorTask>((a,b) => db().from('instructor_tasks').select('*').order('created_at',{ascending:false}).order('id').range(a,b)),
    pages<TaskEvent>((a,b) => db().from('instructor_task_events').select('*').order('created_at').order('id').range(a,b)),
  ])
  return { tasks,events }
}
export type TaskForm = { title:string; description:string; instructions:string; dueOn:string|null; minutes:number|null;
  category:PracticeCategory|null; exercise:string|null; corrective:string|null; mistake:string|null }
export function saveTask(id:string,version:string|null,form:TaskForm) {
  return write(db().rpc('save_instructor_task',{target:id,version_at:version,title_text:form.title,description_text:form.description,
    instructions_text:form.instructions,due_date:form.dueOn,minutes:form.minutes,category_value:form.category,
    exercise_ref:form.exercise,corrective_ref:form.corrective,mistake_ref:form.mistake}))
}
export function changeTask(task:InstructorTask,status:TaskStatus|'archived',body:string) {
  return write(db().rpc('act_on_instructor_task',{target:task.id,version_at:task.updated_at,next_status:status,message_body:body}))
}
export function addTaskPractice(id:string) {
  return write(db().rpc('add_task_practice',{target:id}))
}
export async function markCommunication(section:keyof CommunicationCounts,ids:string[]) {
  for (let i=0;i<ids.length;i+=250) await write(db().rpc('read_communication',{section,ids:ids.slice(i,i+250)}))
  if (ids.length) refreshCommunication()
}
export async function relatedCatalog() {
  const conn=db()
  const [lessons,exercises,mistakes,corrections] = await Promise.all([
    pages<Pick<WeeklyLesson,'id'|'lesson_date'>>((a,b) => conn.from('weekly_lessons').select('id,lesson_date').eq('status','completed').order('lesson_date',{ascending:false}).order('id').range(a,b)),
    pages<InstructorExercise>((a,b) => conn.from('instructor_exercises').select('*').order('title').order('id').range(a,b)),
    pages<Mistake>((a,b) => conn.from('mistakes').select('*').order('title').order('id').range(a,b)),
    pages<CorrectiveExercise>((a,b) => conn.from('corrective_exercises').select('*').order('created_at',{ascending:false}).order('id').range(a,b)),
  ])
  return {lessons,exercises,mistakes,corrections}
}
export type RelatedCatalog=Awaited<ReturnType<typeof relatedCatalog>>
