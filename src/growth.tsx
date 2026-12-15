import { ChartNoAxesColumnIncreasing, Clock3, Gauge, Target } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { LOCALE, TIME_ZONE } from './config'
import type { GoalAction, GoalStatus, MonthlyGoal, PracticeCategory, Role } from './database'
import { actOnGoal, dateLabel, exerciseSeries, growthRange, growthStudent, loadGrowth, loadMistakeGrowth, periodLabels, practiceBars, saveGoal } from './growth-data'
import type { GoalDraft, Period } from './growth-data'
import { JalaliPicker } from './jalali-picker'
import { GrowthPeriods } from './growth-periods'
import { categoryLabels, formatDuration, tehranDate } from './practice-data'
import { PracticeWorkspace } from './practice'
import { Badge, Button, Card, Dialog, Input, Select, Textarea } from './ui'

const number = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 2 })
const chartDay = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', timeZone: TIME_ZONE })
const categoryList: PracticeCategory[] = ['bowing','touch','without_bow','general']
const statuses: Record<GoalStatus,string> = {
  draft: 'پیش‌نویس', active: 'فعال', achieved: 'محقق‌شده', not_achieved: 'محقق‌نشده', deferred: 'به‌تعویق‌افتاده',
}
type Data = Awaited<ReturnType<typeof loadGrowth>>
type Range = ReturnType<typeof growthRange>

function Disclosure({ title, children, initiallyOpen = false }: { title: string; children: ReactNode; initiallyOpen?: boolean }) {
  const [open,setOpen] = useState(initiallyOpen)
  return <details className="growth-disclosure" open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
    <summary>{title}</summary>{open && <div className="feedback-stack">{children}</div>}
  </details>
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="practice-field"><span>{label}</span>{children}</label>
}

function Bars({ title, values, max }: { title: string; values: { key: string; label: string; day?: string; value: number; text: string; planned?:number }[]; max: number }) {
  const dense = values.length > 10
  const tickInterval = Math.ceil(values.length / 6)
  return <figure className="growth-chart">
    <figcaption>{title}</figcaption>
    <ol className={dense ? 'growth-chart-dense' : undefined} style={{ gridTemplateColumns: 'repeat(' + values.length + ', minmax(0, 1fr))' }}>
      {values.map((entry, index) => <li className={index % tickInterval === 0 ? 'chart-tick' : undefined} key={entry.key} title={entry.label + ' · ' + entry.text}>
        <span className="sr-only">{entry.label}، {entry.text}</span>
        <span className="growth-bar" aria-hidden="true">
          <span style={{ height: Math.max(0,entry.value / max * 100) + '%' }} />
          {entry.planned!==undefined&&<span className="planned-bar" style={{height:entry.planned/max*100+'%'}}/>}
        </span>
        <small aria-hidden="true">{dense && entry.day ? chartDay.format(new Date(entry.day + 'T12:00:00+03:30')) : entry.label}</small>
      </li>)}
    </ol>
    <details className="growth-chart-values">
      <summary>مقادیر نمودار</summary>
      <ul className="growth-list">{values.map((entry) => <li key={entry.key}>{entry.label} · {entry.text}</li>)}</ul>
    </details>
  </figure>
}


function PracticeChart({data,range,period}:{data:Data;range:Range;period:Period}) {
  const [mode,setMode]=useState<'all'|'category'|'exercise'>('all')
  const [category,setCategory]=useState<PracticeCategory>('bowing')
  const [exercise,setExercise]=useState('')
  const [granularity,setGranularity]=useState<'daily'|'weekly'>('weekly')
  const groups=exerciseSeries(data)
  const selected=groups.find(group=>group.key===exercise)??groups[0]
  let totals=data.dayTotals
  if(mode==='category'){
    totals=new Map<string,number>()
    for(const row of data.sessions)if(row.category===category){
      const recorded=tehranDate(new Date(row.practiced_at))
      totals.set(recorded,(totals.get(recorded)??0)+row.duration_seconds)
    }
  } else if(mode==='exercise')totals=selected?.actual??new Map()
  const daily=period==='week'||(mode==='exercise'&&granularity==='daily'&&period!=='quarter')||mode==='category'&&period==='month'
  const plannedTotals = mode === 'exercise' ? selected?.planned ?? new Map<string, number>() : new Map<string, number>()
  if (mode !== 'exercise') {
    for (const item of data.items) {
      if (!item.is_active || (mode === 'category' && item.category !== category)) continue
      const day = data.planDates.get(item.plan_id)
      if (day) plannedTotals.set(day, (plannedTotals.get(day) ?? 0) + item.planned_seconds)
    }
  }
  const planned = plannedTotals.size ? practiceBars(range, plannedTotals, period, daily) : []
  const perBucket=new Map(planned.map(row=>[row.day,row.seconds]))
  const bars=practiceBars(range,totals,period,daily)
  const maximum=Math.max(1,...bars.map(row=>row.seconds),...planned.map(row=>row.seconds))
  const actualCount=totals.size
  return <>
    <div className="feedback-pair growth-chart-controls">
      <Field label="نمای نمودار"><Select value={mode} onChange={(event)=>{
        const value=event.target.value
        if(value==='all'||value==='category'||value==='exercise')setMode(value)
      }}><option value="all">همهٔ تمرین‌ها</option><option value="category">دستهٔ تمرین</option><option value="exercise">تمرین مشخص</option></Select></Field>
      {mode==='category'&&<Field label="دسته"><Select value={category} onChange={(event)=>{
        const name=categoryList.find(item=>item===event.target.value)
        if(name)setCategory(name)
      }}>{categoryList.map(name=><option key={name} value={name}>{categoryLabels[name]}</option>)}</Select></Field>}
      {mode==='exercise'&&groups.length>0&&<Field label="تمرین"><Select value={selected?.key??''} onChange={(event)=>setExercise(event.target.value)}>
        {groups.map(group=><option key={group.key} value={group.key}>{group.title} · {categoryLabels[group.category]}</option>)}
      </Select></Field>}
      {mode==='exercise'&&period==='month'&&<Field label="فاصلهٔ زمانی"><Select value={granularity} onChange={(event)=>setGranularity(event.target.value==='daily'?'daily':'weekly')}>
        <option value="daily">روزانه</option><option value="weekly">هفت‌روزه</option>
      </Select></Field>}
    </div>
    {mode==='exercise'&&selected&&<p className="feedback-meta">{number.format(actualCount)} روز با ثبت این تمرین در بازه</p>}
    {planned.length > 0 && <ul className="growth-legend">
      <li><span aria-hidden="true" />تمرین واقعی</li>
      <li><span aria-hidden="true" />زمان برنامه</li>
    </ul>}
    {actualCount||planned.length?<Bars title={daily?'مدت تمرین روزانه':'مدت تمرین در هر گروه هفت‌روزه'} max={maximum} values={bars.map((bar)=>{
      const expected=perBucket.get(bar.day)
      return {key:bar.day,day:bar.day,label:dateLabel(bar.day),value:bar.seconds,planned:expected,
        text:formatDuration(bar.seconds)+(expected===undefined?'':' واقعی · '+formatDuration(expected)+' برنامه')}
    })}/>:<p className="feedback-meta">برای این انتخاب تمرینی در بازه ثبت نشده است.</p>}
  </>
}

function PracticeReport({ data }: { data: Data }) {
  const { actual, planned } = data.metrics
  const days = data.dayTotals.size
  return <>
    <dl className="growth-metrics">
      <div><dt>زمان برنامه‌ریزی‌شده</dt><dd>{formatDuration(planned)}</dd></div>
      <div><dt>روزهای تمرین</dt><dd>{number.format(days)}</dd></div>
      <div><dt>میانگین در روزهای تمرین</dt><dd>{days ? formatDuration(Math.round(actual / days)) : '—'}</dd></div>
    </dl>
    <dl className="growth-metrics">{categoryList.map((category) => <div key={category}><dt>{categoryLabels[category]}</dt>
      <dd>{formatDuration(data.categoryTotals.get(category) ?? 0)}</dd></div>)}</dl>
  </>
}

function ScoreReport({ data }: { data: Data }) {
  const scores = data.scores.flatMap((row) => row.score === null ? [] : [{ ...row, score: row.score }])
  const first = scores[0], last = scores.at(-1)
  if (!first || !last) return <p>در این بازه ارزیابی نهایی وجود ندارد.</p>
  const average = scores.reduce((sum,row) => sum + row.score,0) / scores.length
  const change = last.score - first.score
  return <>
    <dl className="growth-metrics">
      <div><dt>ارزیابی نهایی</dt><dd>{number.format(scores.length)}</dd></div>
      <div><dt>میانگین امتیاز</dt><dd>{number.format(average)} از ۱۰</dd></div>
      <div><dt>کمترین / بیشترین</dt><dd>{number.format(Math.min(...scores.map((row) => row.score)))} / {number.format(Math.max(...scores.map((row) => row.score)))}</dd></div>
      <div><dt>تغییر از اولین نمرهٔ بازه</dt><dd>{scores.length < 2 ? '—' : (change > 0 ? '+' : '') + number.format(change)}</dd></div>
    </dl>
    <Bars title="امتیاز جلسه‌ها از ۱۰" max={10} values={scores.map((row) => ({ key: row.id, day: row.lesson_date, label: dateLabel(row.lesson_date), text: number.format(row.score), value: row.score }))} />
  </>
}

function MistakeReport({ student, range, data }: { student: string; range: Range; data: Data }) {
  const [report,setReport] = useState<Awaited<ReturnType<typeof loadMistakeGrowth>>>()
  const [error,setError] = useState(false)
  useEffect(() => {
    let current = true
    void loadMistakeGrowth(student,range).then(
      (value) => { if (current) setReport(value) }, () => { if (current) setError(true) },
    )
    return () => { current = false }
  },[student,range])
  if (error) return <p role="alert">گزارش اشتباه‌ها بارگذاری نشد. بخش را ببندید و دوباره باز کنید.</p>
  if (!report) return <p role="status">در حال بارگذاری…</p>
  const corrections = new Set(report.resolutions.map(({ item }) => item.id))
  const seconds = data.sessions.reduce((sum,row) => sum + (row.mistake_id ? row.duration_seconds : 0),0)
  return <>
    <dl className="growth-metrics">
      <div><dt>فعال اکنون</dt><dd>{number.format(report.mistakes.filter((item) => item.status !== 'resolved').length)}</dd></div>
      <div><dt>اصلاح‌شده اکنون</dt><dd>{number.format(report.mistakes.filter((item) => item.status === 'resolved').length)}</dd></div>
      <div><dt>در انتظار بررسی اکنون</dt><dd>{number.format(report.mistakes.filter((item) => item.status === 'awaiting_review').length)}</dd></div>
      <div><dt>تکرارشونده در بازه</dt><dd>{number.format(report.recurring.length)}</dd></div>
    </dl>
    <p>{number.format(corrections.size)} اشتباه با تأیید اصلاح در بازه · {formatDuration(seconds)} تمرین اصلاحی ثبت‌شده</p>
    {!!report.recurring.length && <ul className="growth-list">{report.recurring.map(({item,longest}) => <li key={item.id}>
      <Link className="feedback-link" to={'/journal?mistake=' + item.id}>{item.title}</Link> · {number.format(longest)} جلسهٔ پیاپی
    </li>)}</ul>}
    {!!report.resolutions.length && <ul className="growth-list">{report.resolutions.map(({event,item,days}) => <li key={event.id}>
      {item.title} · {number.format(days)} روز از نخستین مشاهده تا تأیید
    </li>)}</ul>}
    <Link className="feedback-link" to="/journal">بانک اشتباهات</Link>
  </>
}

function GoalEditor({ goal, range, role, close, saved }: { goal?: MonthlyGoal; range: Range; role: Role; close: () => void; saved: () => void }) {
  const [busy,setBusy] = useState(false), [error,setError] = useState('')
  const lock = useRef(false)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (lock.current) return
    const values = new FormData(event.currentTarget)
    const field = (key: string) => String(values.get(key) ?? '').trim()
    const category = categoryList.find((value) => value === field('category'))
    const draft: GoalDraft | undefined = category && field('title') ? {
      title: field('title'), description: field('description'), category, starts_on: field('starts'), ends_on: field('ends'),
      criteria: field('criteria'), target_minutes: field('minutes') ? Number(field('minutes')) : null,
    } : undefined
    if (!draft) return setError('عنوان و دسته‌بندی را بررسی کنید.')
    lock.current = true
    setBusy(true)
    setError('')
    try { await saveGoal(draft,goal); saved() }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'ذخیره انجام نشد.') }
    finally { lock.current = false; setBusy(false) }
  }
  return <Dialog title={goal ? 'ویرایش پیش‌نویس' : role === 'student' ? 'پیشنهاد هدف' : 'هدف ماهانهٔ تازه'} open onClose={() => { if (!busy) close() }}>
    <form className="practice-form" onSubmit={(event) => void submit(event)}>
      <Field label="عنوان"><Input name="title" defaultValue={goal?.title} maxLength={120} required /></Field>
      <Field label="شرح"><Textarea name="description" rows={2} defaultValue={goal?.description} maxLength={2000} /></Field>
      <Field label="دسته‌بندی"><Select name="category" defaultValue={goal?.category ?? 'general'}>
        {categoryList.map((category) => <option value={category} key={category}>{categoryLabels[category]}</option>)}
      </Select></Field>
      <div className="feedback-pair">
        <JalaliPicker label="آغاز" name="starts" defaultValue={goal?.starts_on ?? range.month} />
        <JalaliPicker label="پایان" name="ends" defaultValue={goal?.ends_on ?? range.monthEnd} />
      </div>
      <Field label="معیار موفقیت"><Textarea name="criteria" rows={2} defaultValue={goal?.criteria} maxLength={1500} /></Field>
      <Field label="هدف زمانی به دقیقه (اختیاری)"><Input name="minutes" type="number" min={1} max={44640} defaultValue={goal?.target_minutes ?? ''} /></Field>
      {error && <p className="error" role="alert">{error}</p>}
      <Button type="submit" disabled={busy}>ذخیرهٔ {role === 'student' ? 'پیشنهاد' : 'پیش‌نویس'}</Button>
    </form>
  </Dialog>
}

function GoalEntry({ goal, data, role, edit, refresh }: { goal: MonthlyGoal; data: Data; role: Role; edit: () => void; refresh: () => void }) {
  const [busy,setBusy] = useState(false), [error,setError] = useState(''), [note,setNote] = useState('')
  const lock = useRef(false)
  const seconds = data.allSessions.reduce((total,row) => {
    if (row.category !== goal.category) return total
    const from = new Date(goal.starts_on + 'T00:00:00+03:30')
    const until = new Date(goal.ends_on + 'T00:00:00+03:30')
    until.setUTCDate(until.getUTCDate()+1)
    const time = Date.parse(row.practiced_at)
    return time >= from.getTime() && time < until.getTime() ? total + row.duration_seconds : total
  },0)
  async function act(action: GoalAction) {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    setError('')
    try { await actOnGoal(goal,action,note); refresh() }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'تغییر انجام نشد.') }
    finally { lock.current = false; setBusy(false) }
  }
  return <article className="growth-goal">
    <h3>{goal.title}</h3>
    <p className="feedback-meta">{categoryLabels[goal.category]} · {dateLabel(goal.starts_on)} تا {dateLabel(goal.ends_on)}</p>
    <div><Badge>{statuses[goal.status]}</Badge>{goal.review_requested_at && goal.status === 'active' && <Badge>در انتظار بررسی</Badge>}</div>
    {goal.description && <p>{goal.description}</p>}{goal.criteria && <p><strong>معیار موفقیت</strong> · {goal.criteria}</p>}
    {goal.target_minutes !== null ? <p>{formatDuration(seconds)} از {formatDuration(goal.target_minutes * 60)} تمرین در این دسته</p>
      : goal.status === 'active' && <p>پیشرفت فنی با بررسی مدرس مشخص می‌شود.</p>}
    {goal.feedback && <p><strong>بازخورد مدرس</strong> · {goal.feedback}</p>}
    {role === 'student' && goal.status === 'active' && !goal.review_requested_at &&
      <Button className="button-outline" disabled={busy} onClick={() => void act('request')}>درخواست بررسی</Button>}
    {role === 'instructor' && goal.status === 'draft' && <div className="feedback-actions">
      <Button className="button-outline" disabled={busy} onClick={edit}>ویرایش</Button>
      <Button disabled={busy || !goal.criteria.trim()} onClick={() => void act('publish')}>انتشار</Button>
    </div>}
    {role === 'instructor' && goal.status === 'active' && <Disclosure title="ثبت نتیجهٔ مدرس">
      <Field label="بازخورد"><Textarea rows={2} maxLength={1500} value={note} onChange={(event) => setNote(event.target.value)} /></Field>
      <div className="feedback-actions">{(['achieved','not_achieved','deferred'] as const).map((action) =>
        <Button key={action} disabled={busy} className={action === 'achieved' ? '' : 'button-outline'} onClick={() => {
          if (window.confirm('نتیجهٔ نهایی هدف ثبت شود؟')) void act(action)
        }}>{statuses[action]}</Button>)}</div>
    </Disclosure>}
    {error && <p className="error" role="alert">{error}</p>}
  </article>
}

export default function Growth({ role, userId }: { role: Role; userId: string }) {
  const [params] = useSearchParams()
  const [period,setPeriod] = useState<Period>('month')
  const [weeksAgo,setWeeksAgo]=useState(0)
  const [version,setVersion] = useState(0)
  const [report,setReport] = useState<{ key: string; student?: string; data?: Data; error?: string }>()
  const [editor,setEditor] = useState<MonthlyGoal | null | undefined>(undefined)
  const range = growthRange(period,weeksAgo)
  const key = [period,weeksAgo,range.today,role,userId].join(':')
  useEffect(() => {
    let current = true
    const dates = growthRange(period,weeksAgo)
    void growthStudent(role,userId).then(async (student) => {
      const data = await loadGrowth(student,dates)
      if (current) setReport({ key, student, data })
    }).catch((cause: unknown) => {
      if (current) setReport({ key, error: cause instanceof Error ? cause.message : 'بارگذاری انجام نشد.' })
    })
    return () => { current = false }
  },[key,period,weeksAgo,role,userId,version])
  const refresh = () => setVersion((value) => value+1)
  const result = report?.key === key ? report : undefined
  const data = result?.data
  const active = data?.goals.filter((goal) => goal.month_start === range.month && goal.status === 'active') ?? []
  const remaining = data?.goals.filter((goal) => !active.some((item) => item.id === goal.id)) ?? []
  const goalEntry = (goal: MonthlyGoal) => data && <GoalEntry key={goal.id} goal={goal} data={data} role={role} edit={() => setEditor(goal)} refresh={refresh} />
  return <div className="growth-page">
    <header className="feedback-heading growth-heading"><h1><ChartNoAxesColumnIncreasing size={23} strokeWidth={1.7} aria-hidden="true" />روند رشد</h1><GrowthPeriods value={period} onValueChange={setPeriod} /></header>
    {period==='week'&&<div className="growth-chart-controls"><Field label="هفتهٔ گزارش"><Select value={weeksAgo}
      onChange={(event)=>setWeeksAgo(Number(event.target.value))}>
      {Array.from({length:9},(_,index)=><option key={index} value={index}>{index===0?'هفتهٔ جاری':dateLabel(growthRange('week',index).from)}</option>)}
    </Select></Field></div>}
    {result?.error && <Card className="feedback-card"><p className="error" role="alert">{result.error}</p><Button onClick={refresh}>تلاش دوباره</Button></Card>}
    {!data && !result?.error && <p className="practice-loading" role="status">در حال بارگذاری روند رشد…</p>}
    {data && <>
      <Card className="growth-content">
        <div><h2>نمای کلی {periodLabels[period]}</h2><p className="feedback-meta">{dateLabel(range.from)} تا {dateLabel(range.through)}</p></div>
        <dl className="growth-metrics growth-headline-metrics">
          <div><dt><Clock3 aria-hidden="true" />تمرین واقعی</dt><dd>{formatDuration(data.metrics.actual)}</dd></div>
          <div><dt><Gauge aria-hidden="true" />پایبندی به برنامه</dt><dd>{data.metrics.adherence === null ? '—' : number.format(data.metrics.adherence) + '٪'}</dd></div>
          <div><dt><Target aria-hidden="true" />{period === 'week' ? 'میانگین روزانهٔ هفته' : 'زمان برنامه'}</dt>
            <dd>{period === 'week' ? number.format(data.metrics.actual / 60 / range.days) + ' دقیقه' : formatDuration(data.metrics.planned)}
              {period === 'week' && <small>{number.format(range.days)} روز در محاسبه</small>}
            </dd></div>
        </dl>
        <PracticeChart data={data} range={range} period={period}/>
      </Card>
      <Card className="growth-content">
        <div className="feedback-heading"><h2>هدف‌های فعال این ماه</h2><Button className="button-outline" onClick={() => setEditor(null)}>
          {role === 'student' ? 'پیشنهاد هدف' : 'هدف تازه'}
        </Button></div>
        {active.length ? active.map(goalEntry) : <p className="feedback-meta">هدف فعالی برای این ماه ثبت نشده است.</p>}
      </Card>
      <Disclosure title="جزئیات گزارش تمرین"><PracticeReport data={data} /></Disclosure>
      <Disclosure title="تاریخچهٔ امتیاز مدرس"><ScoreReport data={data} /></Disclosure>
      {result?.student && <Disclosure title="گزارش اشتباه‌ها"><MistakeReport key={key} student={result.student} range={range} data={data} /></Disclosure>}
      <Disclosure title="پیش‌نویس‌ها و نتیجهٔ اهداف بازه">{remaining.length ? remaining.map(goalEntry) : <p>هدف دیگری در بازه وجود ندارد.</p>}</Disclosure>
      <Disclosure title={role === 'instructor' ? 'سوابق تمرین هنرجو' : 'سوابق و ویرایش ثبت تمرین'} initiallyOpen={role === 'instructor' && params.get('history') === '1'}><PracticeWorkspace userId={userId} role={role} growth onHistoryChange={refresh} /></Disclosure>
    </>}
    {editor !== undefined && <GoalEditor goal={editor ?? undefined} range={range} role={role} close={() => setEditor(undefined)}
      saved={() => { setEditor(undefined); refresh() }} />}
  </div>
}
