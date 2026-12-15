import { CalendarDays } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import { LOCALE } from './config'
import { dateFromISO, formatJalaliDay, jalaliMonthDates, jalaliParts } from './jalali-date'
import { tehranDate } from './practice-data'
import { Button, Select } from './ui'

const number = new Intl.NumberFormat(LOCALE, { useGrouping: false })
const monthNames = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند']

type Props = {
  label: string
  name?: string
  value?: string
  defaultValue?: string
  max?: string
  disabled?: boolean
  readOnly?: boolean
  monthOnly?: boolean
  optional?: boolean
  onChange?: (value: string) => void
}

export function JalaliPicker({ label, name, value, defaultValue = '', max, disabled, readOnly, monthOnly, optional, onChange }: Props) {
  const labelId = useId()
  const valueId = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  const [stored, setStored] = useState(defaultValue)
  const [draft, setDraft] = useState<ReturnType<typeof jalaliParts> | null>(null)
  const selected = value ?? stored
  const today = tehranDate()
  const initial = selected || (max && max < today ? max : today)
  const parts = jalaliParts(dateFromISO(initial))
  const monthLabel = monthNames[parts.month - 1] + ' ' + number.format(parts.year)

  function close() {
    setDraft(null)
    trigger.current?.focus()
  }

  function save(next: string) {
    if (value === undefined) setStored(next)
    close()
    onChange?.(next)
  }

  return <div className="jalali-field" onKeyDown={(event) => {
    if (event.key !== 'Escape' || !draft) return
    event.preventDefault()
    event.stopPropagation()
    close()
  }}>
    {name && <input type="hidden" name={name} value={selected} disabled={disabled} />}
    <span id={labelId} className="jalali-label">{label}</span>
    {disabled || readOnly ? <span className="jalali-static">{selected ? formatJalaliDay(selected) : '—'}</span> :
      <Button ref={trigger} className="button-outline jalali-trigger" aria-labelledby={labelId + ' ' + valueId}
        aria-expanded={draft !== null} onClick={() => setDraft(draft ? null : parts)}>
        <CalendarDays size={17} strokeWidth={1.7} aria-hidden="true" />
        <span id={valueId}>{selected ? monthOnly ? monthLabel : formatJalaliDay(selected) : 'انتخاب تاریخ'}</span>
      </Button>}
    {!disabled && !readOnly && draft &&
      <PickerFields draft={draft} setDraft={setDraft} max={max} monthOnly={monthOnly}
        save={save} close={close} clear={optional ? () => save('') : undefined} />}
  </div>
}

function PickerFields({ draft, setDraft, max, monthOnly, save, close, clear }: {
  draft: ReturnType<typeof jalaliParts>
  setDraft: (value: ReturnType<typeof jalaliParts>) => void
  max?: string
  monthOnly?: boolean
  save: (value: string) => void
  close: () => void
  clear?: () => void
}) {
  const { year, month, day } = draft
  const currentYear = jalaliParts(dateFromISO(tehranDate())).year
  const maxYear = max ? jalaliParts(dateFromISO(max)).year : Math.max(currentYear + 10, year)
  const minYear = Math.min(currentYear - 100, year)
  const dates = jalaliMonthDates(year, month)
  const days = max ? dates.filter((date) => date <= max) : dates
  const selectedDay = Math.min(day, days.length)
  const next = days[monthOnly ? 0 : selectedDay - 1]

  return <fieldset className="jalali-editor">
    <legend className="sr-only">انتخاب تاریخ شمسی</legend>
    <div className="jalali-parts">
      {!monthOnly && <label>روز<Select value={selectedDay || ''} onChange={(event) => setDraft({ year, month, day: Number(event.target.value) })}>
        {!days.length && <option value="">—</option>}
        {days.map((date, index) => <option key={date} value={index + 1}>{number.format(index + 1)}</option>)}
      </Select></label>}
      <label>ماه<Select value={month} onChange={(event) => setDraft({ year, month: Number(event.target.value), day })}>
        {monthNames.map((name, index) => <option key={name} value={index + 1}>{name}</option>)}
      </Select></label>
      <label>سال<Select value={year} onChange={(event) => setDraft({ year: Number(event.target.value), month, day })}>
        {Array.from({ length: maxYear - minYear + 1 }, (_, index) => maxYear - index).map((option) =>
          <option key={option} value={option}>{number.format(option)}</option>)}
      </Select></label>
    </div>
    <div className="jalali-actions">
      <Button disabled={!next} onClick={() => { if (next) save(next) }}>تأیید</Button>
      <Button className="button-outline" onClick={close}>انصراف</Button>
      {clear && <Button className="button-text" onClick={clear}>پاک کردن</Button>}
    </div>
  </fieldset>
}
