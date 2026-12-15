import { ArrowLeft, ArrowUp, Check, CheckCheck, CalendarDays, ClipboardList, MessagesSquare, NotebookPen } from 'lucide-react'
import { Fragment, useLayoutEffect, useCallback, useEffect, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import GlassLayer from './components/liquid-glass/glass-layer'
import { LOCALE, TIME_ZONE } from './config'
import { formatJalaliDay as dateLabel, formatJalaliWeekday, formatJalaliTime } from './jalali-date'
import { JalaliPicker } from './jalali-picker'
import type { CommunicationCounts, DirectMessage, InstructorNote, InstructorTask, PracticeCategory, Profile, QuestionStatus, QuestionThread, RelatedContent, TaskEvent, TaskStatus } from './database'
import { addTaskPractice, changeQuestion, changeTask, emptyLinks, instructorNotes, markCommunication, conversationName, messageReceipts, messagePageSize, messages, questionReplies, questionThreads, refreshCommunication, relatedCatalog, saveNote, saveTask, sendMessage, taskData, useCommunication, writeQuestion } from './communication-data'
import type { RelatedCatalog, TaskForm } from './communication-data'
import { Lessons } from './feedback'
import { categoryLabels, formatDuration } from './practice-data'
import { Badge, Button, Card, Dialog, Input, Select, Textarea } from './ui'

type Person = Pick<Profile,'id'|'role'>
type Tab = 'lessons' | Exclude<keyof CommunicationCounts, 'chat'>
const tabIcons = { lessons: CalendarDays, questions: MessagesSquare, notes: NotebookPen, tasks: ClipboardList }
const labels: Record<Tab,string> = { lessons:'جلسه‌ها', questions:'پرسش و پاسخ', notes:'یادداشت‌های استاد', tasks:'تمرین‌های اختصاصی' }
const questionLabels: Record<QuestionStatus,string> = {open:'باز',answered:'پاسخ داده شده',closed:'بسته شده'}
const taskLabels:Record<TaskStatus|'edited'|'archived',string> = {
  assigned:'اختصاص داده شده',in_progress:'در حال انجام',submitted:'ارسال برای بررسی',needs_revision:'نیازمند اصلاح',
  completed:'تکمیل شده',cancelled:'لغو شده',edited:'ویرایش شده',archived:'بایگانی شده',
}
const noteLabels = {draft:'پیش‌نویس',published:'منتشر شده',archived:'بایگانی شده'}
const number = new Intl.NumberFormat(LOCALE)
const field = (form:FormData,name:string) => String(form.get(name)??'').trim()
const ref = (form:FormData,name:string) => field(form,name)||null
const category = (value:string): PracticeCategory | null => value==='bowing'||value==='touch'||value==='without_bow'||value==='general' ? value : null

function useWrite() {
  const locked=useRef(false)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  async function run(action:()=>Promise<void>,after?:()=>void) {
    if (locked.current) return
    locked.current=true
    setBusy(true);setError('')
    try { await action();after?.();refreshCommunication() }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'ثبت انجام نشد.') }
    finally { locked.current=false;setBusy(false) }
  }
  return {busy,error,run}
}
function useRecordId() {
  const retry=useRef<{fingerprint:string;id:string}|null>(null)
  return (fingerprint:string) => {
    const current=retry.current
    if(current?.fingerprint===fingerprint)return current.id
    const next={fingerprint,id:crypto.randomUUID()}
    retry.current=next
    return next.id
  }
}
function ErrorText({message}:{message?:string}) {
  return message ? <p className="error" role="alert">{message} <Button className="button-outline" onClick={refreshCommunication}>تازه‌سازی</Button></p> : null
}
function Field({label,children}:{label:string;children:ReactNode}) {
  return <label className="practice-field"><span>{label}</span>{children}</label>
}
type LinkOptions = {id:string;title:string}[]
function Choices({name,label,options,value}:{name:string;label:string;options:LinkOptions;value?:string|null}) {
  return <Field label={label}><Select name={name} defaultValue={value??''}><option value="">بدون پیوند</option>
    {options.map((item)=><option key={item.id} value={item.id}>{item.title}</option>)}
  </Select></Field>
}
function LinksFields({catalog,initial=emptyLinks}:{catalog?:RelatedCatalog;initial?:RelatedContent}) {
  if (!catalog) return null
  return <details><summary>پیوندهای اختیاری</summary><div className="practice-form">
    <Choices name="lesson" label="جلسهٔ نهایی" options={catalog.lessons.map(row=>({id:row.id,title:dateLabel(row.lesson_date)}))} value={initial.lesson_id}/>
    <Choices name="exercise" label="تمرین مدرس" options={catalog.exercises} value={initial.exercise_id}/>
    <Choices name="mistake" label="اشتباه" options={catalog.mistakes} value={initial.mistake_id}/>
  </div></details>
}
function linksFrom(form:FormData, fallback=emptyLinks):RelatedContent {
  return {lesson_id:form.has('lesson')?ref(form,'lesson'):fallback.lesson_id,
    exercise_id:form.has('exercise')?ref(form,'exercise'):fallback.exercise_id,
    mistake_id:form.has('mistake')?ref(form,'mistake'):fallback.mistake_id}
}
function Related({item,catalog}:{item:RelatedContent;catalog?:RelatedCatalog}) {
  const lesson=catalog?.lessons.find(row=>row.id===item.lesson_id)
  const exercise=catalog?.exercises.find(row=>row.id===item.exercise_id)
  const mistake=catalog?.mistakes.find(row=>row.id===item.mistake_id)
  return <>
    {lesson && <Link className="feedback-link" to={'/lessons?lesson='+lesson.id}>جلسهٔ {dateLabel(lesson.lesson_date)}</Link>}
    {exercise && <p className="feedback-meta">{exercise.title}{exercise.instructions && ' · '+exercise.instructions}</p>}
    {mistake && <Link className="feedback-link" to={'/journal?mistake='+mistake.id}>{mistake.title}</Link>}
  </>
}
function useReceipts(section:keyof CommunicationCounts,ids:string[]) {
  const key=ids.join(',')
  const [failed,setFailed]=useState(false)
  useEffect(()=>{
    if (!key || document.visibilityState==='hidden') return
    let active=true
    void markCommunication(section,key.split(',')).then(
      ()=>{if(active)setFailed(false)},()=>{if(active)setFailed(true)},
    )
    return ()=>{active=false}
  },[section,key])
  return failed
}
function ReceiptButton({section,ids,shown}:{section:keyof CommunicationCounts;ids:string[];shown:boolean}) {
  const action=useWrite()
  return shown && ids.length>0 ? <>
    <Button className="button-outline" disabled={action.busy} onClick={()=>void action.run(()=>markCommunication(section,ids))}>ثبت وضعیت خوانده شده</Button>
    <ErrorText message={action.error}/>
  </> : null
}
const speaker=(id:string,person:Person) => id===person.id ? (person.role==='student'?'شما · هنرجو':'شما · مدرس')
  : person.role==='student'?'مدرس':'هنرجو'

const chatClock = new Intl.DateTimeFormat(LOCALE, {
  timeZone: TIME_ZONE, hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
})

function ChatBubble({ row, own, grouped }: { row: DirectMessage; own: boolean; grouped: boolean }) {
  const stamp = own && row.read_at ? row.read_at : row.created_at
  return <article className={own ? 'chat-own' : 'chat-peer'} data-grouped={grouped}
    data-unread={!own && !row.read_at ? row.id : undefined}>
    <p className="communication-text"><bdi dir="auto">{row.body}</bdi></p>
    <small dir="ltr">
      {own && <span lang="en">{row.read_at ? 'Read' : 'Delivered'} · </span>}
      <time dateTime={stamp}>{chatClock.format(new Date(stamp))}</time>
      {own && (row.read_at ? <CheckCheck size={15} aria-hidden="true" /> : <Check size={14} aria-hidden="true" />)}
    </small>
  </article>
}

function useChatHistory() {
  const cache = useRef(new Map<string, DirectMessage>())
  const [history, setHistory] = useState<DirectMessage[]>([])
  const [more, setMore] = useState(false)
  const [paging, setPaging] = useState(false)
  const [olderError, setOlderError] = useState('')
  const viewport = useRef<HTMLDivElement>(null)
  const stick = useRef(true)
  const anchor = useRef<{ height: number; top: number } | null>(null)

  const merge = useCallback((rows: DirectMessage[]) => {
    for (const row of rows) {
      if (!cache.current.get(row.id)?.read_at) cache.current.set(row.id, row)
    }
    setHistory([...cache.current.values()].sort((a,b) =>
      a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id)))
  }, [])

  const load = useCallback(async () => {
    const known = cache.current
    const fresh = await messages()
    let page = fresh
    const batch = [...fresh]
    // Reconnect across a gap larger than one page without losing intervening messages.
    while (known.size && page.length === messagePageSize && !page.some(row => known.has(row.id))) {
      page = await messages(page.at(-1))
      batch.push(...page)
    }
    if (!known.size) setMore(fresh.length === messagePageSize)
    const updated = new Set(batch.map(row => row.id))
    const pending = [...known.values()].filter(row =>
      !row.read_at && !updated.has(row.id))
    merge(batch)
    if (pending.length) {
      const confirmed = await messageReceipts(pending.map(row => row.id))
      if (confirmed.length) merge(confirmed)
    }
    return true
  }, [merge])
  const { data, error } = useCommunication(load)

  useLayoutEffect(() => {
    const box = viewport.current
    if (!box) return
    if (anchor.current) {
      box.scrollTop = anchor.current.top + box.scrollHeight - anchor.current.height
      anchor.current = null
    } else if (stick.current) box.scrollTop = box.scrollHeight
  }, [history])

  async function older() {
    const first = history[0]
    if (!first || paging) return
    setPaging(true)
    setOlderError('')
    try {
      const result = await messages(first)
      const box = viewport.current
      if (box) anchor.current = { height: box.scrollHeight, top: box.scrollTop }
      stick.current = false
      setMore(result.length === messagePageSize)
      merge(result)
    } catch {
      setOlderError('پیام‌های قبلی دریافت نشدند.')
    } finally { setPaging(false) }
  }
  return { history, viewport, stick, more, paging, older, loaded: data, error: error || olderError }
}

export function Chat({ person }: { person: Person }) {
  const { state } = useLocation()
  const navigate = useNavigate()
  const { data: name, error: nameError } = useCommunication(conversationName, false)
  const { history, viewport, stick, more, paging, older, loaded, error } = useChatHistory()
  const [body, setBody] = useState('')
  const field = useRef<HTMLTextAreaElement>(null)
  const action = useWrite()
  const idFor = useRecordId()
  const [seen, setSeen] = useState<string[]>([])
  const receiptError = useReceipts('chat', seen)
  const canSend = Boolean(name && !nameError && body.trim() && !action.busy)

  useLayoutEffect(() => {
    const input = field.current
    if (!input) return
    const resize = () => {
      input.style.height = 'auto'
      input.style.height = Math.min(input.scrollHeight + 2, 132) + 'px'
    }
    resize()
    window.addEventListener('resize', resize)
    return () => window.removeEventListener('resize', resize)
  }, [body])

  useLayoutEffect(() => {
    const box = viewport.current
    if (!box) return
    function visible() {
      if (!box || document.hidden) return
      const bounds = box.getBoundingClientRect()
      const ids: string[] = []
      for (const el of box.querySelectorAll<HTMLElement>('[data-unread]')) {
        const rect = el.getBoundingClientRect()
        if (el.dataset.unread && rect.bottom > bounds.top && rect.top < bounds.bottom) ids.push(el.dataset.unread)
      }
      setSeen(previous => previous.join() === ids.join() ? previous : ids)
    }
    const observer = new ResizeObserver(() => {
      if (stick.current) box.scrollTop = box.scrollHeight
      visible()
    })
    observer.observe(box)
    visible()
    box.addEventListener('scroll', visible, { passive: true })
    document.addEventListener('visibilitychange', visible)
    return () => {
      observer.disconnect()
      box.removeEventListener('scroll', visible)
      document.removeEventListener('visibilitychange', visible)
    }
  }, [history, stick, viewport])

  function submit() {
    if (!canSend) return
    const clean = body.trim()
    void action.run(() => sendMessage(idFor(clean), clean), () => {
      idFor('')
      stick.current = true
      setBody('')
      field.current?.focus({ preventScroll: true })
    })
  }

  return <>
    <header className="chat-heading">
      <Button data-glass-host="" className="icon-button" aria-label="بازگشت" onClick={() => {
        if (state?.fromHeader) void navigate(-1)
        else void navigate('/', { replace: true })
      }}><GlassLayer material="tinted" /><ArrowLeft size={20} /></Button>
      <h1><bdi>{name || (nameError ? '—' : '…')}</bdi></h1>
    </header>
    <div ref={viewport} className="chat-log" role="log" aria-label="تاریخچهٔ پیام‌ها" onScroll={event => {
      const box = event.currentTarget
      stick.current = box.scrollHeight - box.scrollTop - box.clientHeight < 48
    }}>
      {more && <Button className="button-outline" disabled={paging} onClick={() => void older()}>
        {paging ? 'در حال دریافت…' : 'پیام‌های قبلی'}
      </Button>}
      {!loaded && !error && <p role="status">در حال بارگذاری…</p>}
      {loaded && !history.length && <p>هنوز پیامی ثبت نشده است.</p>}
      {history.map((row, i) => {
        const prev = history[i - 1]
        const day = formatJalaliWeekday(new Date(row.created_at))
        const newDay = !prev || day !== formatJalaliWeekday(new Date(prev.created_at))
        return <Fragment key={row.id}>
          {newDay && <time className="chat-day" dateTime={row.created_at}>{day}</time>}
          <ChatBubble row={row} own={row.sender_id === person.id} grouped={!newDay && prev?.sender_id === row.sender_id} />
        </Fragment>
      })}
    </div>
    <ErrorText message={nameError || error} />
    <ReceiptButton section="chat" ids={seen} shown={receiptError} />
    {action.error && <div className="chat-failure" role="alert">پیام ارسال نشد.
      <Button className="button-outline" disabled={!canSend} onClick={submit}>تلاش دوباره</Button>
    </div>}
    <form className="chat-compose" dir="rtl" aria-busy={action.busy}
      onSubmit={event => { event.preventDefault(); submit() }}>
      <Button data-glass-host="" className="chat-send" type="submit" disabled={!canSend} aria-label="ارسال پیام">
        <GlassLayer material="tinted" />
        {action.busy ? <span className="spinner" role="status" aria-label="در حال ارسال" /> : <ArrowUp size={23} />}
      </Button>
      <Textarea ref={field} rows={1} aria-label="متن پیام" placeholder="پیامت رو بنویس…"
        readOnly={action.busy} maxLength={5000} value={body} onChange={event => setBody(event.target.value)}
        onKeyDown={event => {
          if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing &&
            !event.repeat && window.matchMedia('(pointer: fine)').matches) {
            event.preventDefault()
            submit()
          }
        }} />
    </form>
  </>
}

function QuestionEntry({thread,person,catalog}:{thread:QuestionThread;person:Person;catalog?:RelatedCatalog}) {
  const load=useCallback(()=>questionReplies(thread.id),[thread.id])
  const {data,error}=useCommunication(load)
  const action=useWrite(),idFor=useRecordId()
  const unseen=[...(thread.author_id!==person.id&&!thread.read_at?[thread.id]:[]),
    ...(data??[]).filter(row=>row.author_id!==person.id&&!row.read_at).map(row=>row.id)]
  const receiptError=useReceipts('questions',unseen)
  return <div className="feedback-stack">
    <p className="feedback-meta">{speaker(thread.author_id,person)} · {formatJalaliTime(new Date(thread.created_at))}</p>
    <p className="communication-text">{thread.body}</p><Related item={thread} catalog={catalog}/>
    {(data??[]).map(row=><article className="feedback-criticism" key={row.id}>
      <strong>{speaker(row.author_id,person)} · {formatJalaliTime(new Date(row.created_at))}</strong>
      <p className="communication-text">{row.body}</p>
    </article>)}
    {!data&&!error && <p role="status">در حال دریافت پاسخ‌ها…</p>}
    <ReceiptButton section="questions" ids={unseen} shown={receiptError}/>
    {thread.status!=='closed' && <form className="practice-form" onSubmit={(event)=>{
      event.preventDefault()
      const form=event.currentTarget,body=field(new FormData(form),'body')
      if(body)void action.run(()=>writeQuestion(idFor(body),thread.id,'',body),()=>{idFor('');form.reset()})
    }}>
      <Field label={person.role==='instructor'?'پاسخ مدرس':'پیام تکمیلی'}><Textarea name="body" rows={2} maxLength={5000} required disabled={action.busy}/></Field>
      <Button type="submit" disabled={action.busy}>ارسال پاسخ</Button>
    </form>}
    <div className="feedback-actions">
      {person.role==='instructor' && thread.status==='open' && <Button className="button-outline" disabled={action.busy} onClick={()=>void action.run(()=>changeQuestion(thread.id,'answered'))}>ثبت وضعیت پاسخ داده شده</Button>}
      {person.role==='instructor' && thread.status!=='closed' && <Button className="button-outline" disabled={action.busy} onClick={()=>void action.run(()=>changeQuestion(thread.id,'closed'))}>بستن پرسش</Button>}
      {person.role==='student' && thread.status==='answered' && <Button className="button-outline" disabled={action.busy} onClick={()=>void action.run(()=>changeQuestion(thread.id,'open'))}>درخواست توضیح بیشتر</Button>}
    </div>
    <ErrorText message={error||action.error}/>
  </div>
}

function Questions({person,catalog}:{person:Person;catalog?:RelatedCatalog}) {
  const {data,error}=useCommunication(questionThreads)
  const [open,setOpen]=useState<string|null>(null),[create,setCreate]=useState(false)
  const action=useWrite(),idFor=useRecordId()
  return <Card className="feedback-card communication-panel">
    <div className="feedback-heading"><h2>پرسش و پاسخ</h2><Button onClick={()=>setCreate(true)}>پرسش تازه</Button></div>
    <ErrorText message={error}/>
    {!data&&!error && <p role="status">در حال بارگذاری…</p>}
    {data?.length===0 && <p>هنوز پرسشی ثبت نشده است.</p>}
    {data?.map(thread=><article key={thread.id} className="communication-row">
      <Button className="button-outline" aria-expanded={open===thread.id} onClick={()=>setOpen(open===thread.id?null:thread.id)}>{thread.subject}</Button> <Badge>{questionLabels[thread.status]}</Badge>
      {open===thread.id&&<QuestionEntry key={thread.id} thread={thread} person={person} catalog={catalog}/>}
    </article>)}
    {create&&<Dialog title="پرسش تازه" open onClose={()=>{if(!action.busy)setCreate(false)}}>
      <form className="practice-form" onSubmit={(event)=>{
        event.preventDefault()
        const form=new FormData(event.currentTarget),subject=field(form,'title'),body=field(form,'body'),links=linksFrom(form)
        if(subject&&body)void action.run(()=>writeQuestion(idFor(JSON.stringify({subject,body,links})),null,subject,body,links),()=>{idFor('');setCreate(false)})
      }}>
        <Field label="موضوع"><Input name="title" maxLength={160} required/></Field>
        <Field label="پرسش یا توضیح"><Textarea name="body" maxLength={5000} rows={4} required/></Field>
        <LinksFields catalog={catalog}/><ErrorText message={action.error}/><Button type="submit" disabled={action.busy}>ثبت پرسش</Button>
      </form>
    </Dialog>}
  </Card>
}

function NoteEditor({note,catalog,close}:{note?:InstructorNote;catalog?:RelatedCatalog;close:()=>void}) {
  const action=useWrite(),idFor=useRecordId()
  function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form=new FormData(event.currentTarget)
    const trigger=event.nativeEvent instanceof SubmitEvent ? event.nativeEvent.submitter : null
    const operation=trigger instanceof HTMLButtonElement&&trigger.value==='publish'?'publish':'draft'
    const title=field(form,'title'),body=field(form,'body'),links=linksFrom(form,note)
    if(title&&body) void action.run(()=>saveNote(note?.id??idFor(JSON.stringify({title,body,links,operation})),note?.updated_at??null,operation,title,body,links),close)
  }
  return <Dialog title={note?'ویرایش پیش‌نویس':'یادداشت تازهٔ مدرس'} open onClose={()=>{if(!action.busy)close()}}>
    <form className="practice-form" onSubmit={submit}>
      <Field label="عنوان"><Input name="title" defaultValue={note?.title} maxLength={160} required/></Field>
      <Field label="توضیح یا دستور تمرین"><Textarea name="body" defaultValue={note?.body} rows={5} maxLength={5000} required/></Field>
      <LinksFields catalog={catalog} initial={note}/><ErrorText message={action.error}/>
      <div className="feedback-actions"><Button type="submit" value="draft" className="button-outline" disabled={action.busy}>ذخیرهٔ پیش‌نویس</Button>
        <Button type="submit" value="publish" disabled={action.busy}>انتشار برای هنرجو</Button></div>
    </form>
  </Dialog>
}

function NoteEntry({note,person,catalog}:{note:InstructorNote;person:Person;catalog?:RelatedCatalog}) {
  const action=useWrite()
  const unseen=person.role==='student'&&!note.read_at?[note.id]:[]
  const receiptError=useReceipts('notes',unseen)
  return <div className="feedback-stack">
    <p className="feedback-meta">مدرس · {formatJalaliTime(new Date(note.published_at??note.created_at))}</p>
    <p className="communication-text">{note.body}</p><Related item={note} catalog={catalog}/>
    <ReceiptButton section="notes" ids={unseen} shown={receiptError}/>
    {person.role==='instructor'&&note.status==='published'&&<Button className="button-outline" disabled={action.busy}
      onClick={()=>void action.run(()=>saveNote(note.id,note.updated_at,'archive',note.title,note.body,note))}>بایگانی یادداشت</Button>}
    <ErrorText message={action.error}/>
  </div>
}
function Notes({person,catalog}:{person:Person;catalog?:RelatedCatalog}) {
  const {data,error}=useCommunication(instructorNotes)
  const [opened,setOpened]=useState<string|null>(null)
  const [editor,setEditor]=useState<InstructorNote|null|undefined>(undefined)
  return <Card className="feedback-card communication-panel">
    <div className="feedback-heading"><h2>یادداشت‌های استاد</h2>{person.role==='instructor'&&<Button onClick={()=>setEditor(null)}>یادداشت تازه</Button>}</div>
    <ErrorText message={error}/>
    {!data&&!error && <p role="status">در حال بارگذاری…</p>}
    {data?.length===0 && <p>هنوز یادداشتی در دسترس نیست.</p>}
    {data?.map(note=><article key={note.id} className="communication-row">
      <Button className="button-outline" aria-expanded={opened===note.id} onClick={()=>setOpened(opened===note.id?null:note.id)}>{note.title}</Button> <Badge>{noteLabels[note.status]}</Badge>
      {note.status==='draft'&&person.role==='instructor'&&<Button className="button-outline" onClick={()=>setEditor(note)}>ویرایش پیش‌نویس</Button>}
      {opened===note.id&&<NoteEntry key={note.id} note={note} person={person} catalog={catalog}/>}
    </article>)}
    {catalog&&<details><summary>کتابخانهٔ آموزشی و توضیحات تمرین‌ها</summary>
      {!catalog.exercises.length&&<p>تمرینی در کتابخانه ثبت نشده است.</p>}
      {catalog.exercises.map(exercise=><article key={exercise.id} className="communication-row"><strong>{exercise.title}</strong>
        <p className="feedback-meta">{categoryLabels[exercise.category]}</p><p className="communication-text">{exercise.instructions}</p>
      </article>)}
    </details>}
    {editor!==undefined&&<NoteEditor note={editor??undefined} catalog={catalog} close={()=>setEditor(undefined)}/>}
  </Card>
}

function TaskEditor({task,catalog,close}:{task?:InstructorTask;catalog?:RelatedCatalog;close:()=>void}) {
  const action=useWrite(),idFor=useRecordId()
  const [source,setSource]=useState('')
  function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const values=new FormData(event.currentTarget)
    const form:TaskForm={
      title:field(values,'title'),description:field(values,'description'),instructions:field(values,'instructions'),dueOn:ref(values,'due'),
      minutes:field(values,'minutes')?Number(field(values,'minutes')):null,category:category(field(values,'category')),
      exercise:task ? task.exercise_id : source.startsWith('e:') ? source.slice(2) : null,
      corrective:task ? task.corrective_id : source.startsWith('c:') ? source.slice(2) : null,
      mistake:task ? task.mistake_id : ref(values,'mistake'),
    }
    if(!form.title)return
    void action.run(()=>saveTask(task?.id??idFor(JSON.stringify(form)),task?.updated_at??null,form),close)
  }
  return <Dialog title={task?'ویرایش تکلیف':'تکلیف تازه'} open onClose={()=>{if(!action.busy)close()}}>
    <form className="practice-form" onSubmit={submit}>
      <Field label="عنوان"><Input name="title" defaultValue={task?.title} maxLength={120} required/></Field>
      <Field label="شرح"><Textarea name="description" rows={2} defaultValue={task?.description} maxLength={5000}/></Field>
      <Field label="دستور انجام"><Textarea name="instructions" rows={3} defaultValue={task?.instructions} maxLength={5000}/></Field>
      <div className="feedback-pair">
        <JalaliPicker label="مهلت (اختیاری)" name="due" defaultValue={task?.due_on ?? ''} optional />
        <Field label="مدت تقریبی به دقیقه"><Input type="number" name="minutes" min={1} max={480} defaultValue={task?.estimated_minutes??''}/></Field>
      </div>
      <Field label="دسته‌بندی"><Select name="category" defaultValue={task?.category??''}><option value="">بدون دسته</option>
        {Object.entries(categoryLabels).map(([key,label])=><option key={key} value={key}>{label}</option>)}
      </Select></Field>
      {!task&&catalog&&<>
        <Field label="تمرین موجود"><Select value={source} onChange={(event)=>setSource(event.target.value)}><option value="">بدون تمرین</option>
          <optgroup label="کتابخانهٔ مدرس">{catalog.exercises.map(row=><option key={row.id} value={'e:'+row.id}>{row.title}</option>)}</optgroup>
          <optgroup label="تمرین‌های اصلاحی">{catalog.corrections.map(row=><option key={row.id} value={'c:'+row.id}>{row.title}</option>)}</optgroup>
        </Select></Field>
        {!source.startsWith('c:')&&<Choices name="mistake" label="اشتباه مرتبط" options={catalog.mistakes}/>}
      </>}
      <ErrorText message={action.error}/><Button type="submit" disabled={action.busy}>{task?'ذخیرهٔ تغییرات':'اختصاص به هنرجو'}</Button>
    </form>
  </Dialog>
}

function TaskEntry({task,events,person,catalog,edit}:{task:InstructorTask;events:TaskEvent[];person:Person;catalog?:RelatedCatalog;edit:()=>void}) {
  const action=useWrite()
  const [note,setNote]=useState('')
  const [added,setAdded]=useState(false)
  const terminal=task.status==='completed'||task.status==='cancelled'
  const student=person.role==='student'
  const unseen=events.filter(row=>row.actor_id!==person.id&&!row.read_at).map(row=>row.id)
  const receiptError=useReceipts('tasks',unseen)
  function change(status:TaskStatus|'archived') {
    if ((status==='cancelled'||status==='completed')&&!window.confirm('این وضعیت برای تکلیف ثبت شود؟')) return
    void action.run(()=>changeTask(task,status,note),()=>setNote(''))
  }
  const actionButton=(status:TaskStatus|'archived',text=taskLabels[status])=>
    <Button className="button-outline" disabled={action.busy} onClick={()=>change(status)}>{text}</Button>
  return <div className="feedback-stack">
    <p className="feedback-meta">{formatJalaliTime(new Date(task.created_at))}{task.due_on&&' · مهلت '+dateLabel(task.due_on)}
      {task.estimated_minutes&&' · '+formatDuration(task.estimated_minutes*60)}{task.category&&' · '+categoryLabels[task.category]}</p>
    {task.description&&<p className="communication-text">{task.description}</p>}
    {task.instructions&&<p className="communication-text">{task.instructions}</p>}
    <Related item={{lesson_id:null,exercise_id:null,mistake_id:task.mistake_id}} catalog={catalog}/>
    {task.exercise_title&&<div className="feedback-criticism"><strong>{task.exercise_title}</strong>
      {task.exercise_instructions&&<p className="communication-text">{task.exercise_instructions}</p>}
      {student&&['assigned','in_progress','needs_revision'].includes(task.status)&&<Button disabled={action.busy||added}
        onClick={()=>void action.run(()=>addTaskPractice(task.id),()=>setAdded(true))}>{added?'در برنامهٔ امروز':'افزودن به برنامهٔ امروز'}</Button>}
    </div>}
    {task.submission&&<p className="communication-text">گزارش هنرجو · {task.submission}</p>}
    {task.feedback&&<p className="communication-text">بازخورد مدرس · {task.feedback}</p>}
    {!task.archived_at&&((student&&task.status==='in_progress')||(!student&&!terminal))&&<Field
      label={student?'یادداشت تکمیل':'بازخورد برای هنرجو'}><Textarea rows={2} value={note} maxLength={4000} onChange={(event)=>setNote(event.target.value)}/></Field>}
    {!task.archived_at&&<div className="feedback-actions">
      {student&&(task.status==='assigned'||task.status==='needs_revision')&&actionButton('in_progress','شروع تکلیف')}
      {student&&task.status==='in_progress'&&actionButton('submitted')}
      {!student&&!terminal&&<Button className="button-outline" disabled={action.busy} onClick={edit}>ویرایش تکلیف</Button>}
      {!student&&task.status==='submitted'&&<>{actionButton('completed','تأیید تکمیل')}{actionButton('needs_revision','درخواست اصلاح')}</>}
      {!student&&!terminal&&actionButton('cancelled','لغو تکلیف')}
      {!student&&terminal&&actionButton('archived','بایگانی')}
    </div>}
    <details><summary>تاریخچهٔ وضعیت</summary>
      <ol className="feedback-timeline">{events.map(row=><li key={row.id}><strong>{taskLabels[row.action]}</strong>
        <p className="feedback-meta">{speaker(row.actor_id,person)} · {formatJalaliTime(new Date(row.created_at))}</p>
        {row.note&&<p className="communication-text">{row.note}</p>}
      </li>)}</ol>
    </details>
    <ReceiptButton section="tasks" ids={unseen} shown={receiptError}/><ErrorText message={action.error}/>
  </div>
}
function Tasks({person,catalog}:{person:Person;catalog?:RelatedCatalog}) {
  const {data,error}=useCommunication(taskData)
  const [params]=useSearchParams()
  const target=params.get('task')
  const [opened,setOpened]=useState<string|null>(target)
  const [editor,setEditor]=useState<InstructorTask|null|undefined>(undefined)
  function taskRow(task:InstructorTask) {
    const events=data?.events.filter(row=>row.task_id===task.id)??[]
    const unseen=events.some(row=>row.actor_id!==person.id&&!row.read_at)
    return <article className="communication-row" key={task.id}>
      <Button className="button-outline" aria-expanded={opened===task.id} onClick={()=>setOpened(opened===task.id?null:task.id)}>{task.title}</Button>
      <Badge>{taskLabels[task.status]}</Badge>{unseen&&<Badge>تازه</Badge>}
      {opened===task.id&&<TaskEntry key={task.id} task={task} events={events} person={person} catalog={catalog} edit={()=>setEditor(task)}/>}
    </article>
  }
  return <Card className="feedback-card communication-panel">
    <div className="feedback-heading"><h2>تکلیف‌ها و تمرین‌های اختصاصی</h2>{person.role==='instructor'&&<Button onClick={()=>setEditor(null)}>تکلیف تازه</Button>}</div>
    <ErrorText message={error}/>
    {!data&&!error && <p role="status">در حال بارگذاری…</p>}
    {data?.tasks.length===0&&<p>هنوز تکلیفی ثبت نشده است.</p>}
    {data?.tasks.filter(item=>!item.archived_at).map(taskRow)}
    {data&&data.tasks.some(item=>item.archived_at)&&<details open={target ? data.tasks.some(item=>item.id===target&&item.archived_at) : undefined}><summary>تکلیف‌های بایگانی شده</summary>{data.tasks.filter(item=>item.archived_at).map(taskRow)}</details>}
    {editor!==undefined&&<TaskEditor task={editor??undefined} catalog={catalog} close={()=>setEditor(undefined)}/>}
  </Card>
}

function TeachingPanels({tab,person}:{tab:'questions'|'notes'|'tasks';person:Person}) {
  const {data,error}=useCommunication(relatedCatalog,false)
  return <>
    <ErrorText message={error}/>
    {tab==='questions'?<Questions person={person} catalog={data}/>:tab==='notes'?<Notes person={person} catalog={data}/>:<Tasks person={person} catalog={data}/>}
  </>
}

export default function ClassesHub({person,counts}:{person:Person;counts?:CommunicationCounts}) {
  const [params,setParams]=useSearchParams()
  const selection=params.get('view')
  if (selection === 'chat') return <Navigate to="/chat" replace />
  const tab=selection==='questions'||selection==='notes'||selection==='tasks'?selection:'lessons'
  return <section className="communication-hub" aria-label="کلاس‌ها">
    <div className="communication-tabs" role="group" aria-label="بخش کلاس‌ها">
      {(Object.keys(labels) as Tab[]).map((value) => {
        const Icon = tabIcons[value]
        return <Button key={value} className="button-outline" aria-pressed={tab === value} onClick={() => {
          const next = new URLSearchParams(params)
          for (const key of ['lesson', 'new', 'criticism', 'task']) next.delete(key)
          if (value === 'lessons') next.delete('view')
          else next.set('view', value)
          setParams(next)
        }}>
          <Icon size={18} strokeWidth={1.7} aria-hidden="true" />
          {labels[value]}
          {value !== 'lessons' && counts && counts[value] > 0 &&
            <Badge aria-label={number.format(counts[value]) + ' مورد تازه'}>{number.format(counts[value])}</Badge>}
        </Button>
      })}
    </div>
    {tab==='lessons'?<Lessons role={person.role}/>:<TeachingPanels tab={tab} person={person}/>}
  </section>
}
