import { lazy, Suspense, useId, useSyncExternalStore } from 'react'
import type { ComponentType } from 'react'
import { periodLabels } from './growth-data'
import type { Period } from './growth-data'

type Props = { value: Period; onValueChange: (value: Period) => void }
type TabsProps = Props & {
  options: readonly { value: Period; label: string }[]
  'aria-label': string; size: 'lg'; className: string; highlightClassName: string
}

const registry = import.meta.glob<{ default: ComponentType<TabsProps> }>('./components/liquid-glass/glass-tabs.tsx')
const loadTabs = Object.values(registry)[0]
const OfficialTabs = loadTabs ? lazy(loadTabs) : null
const choices: Period[] = ['week','month','quarter']
const options = choices.map((value) => ({ value, label: periodLabels[value] }))
const reducedMotion = '(prefers-reduced-motion: reduce)'
function subscribe(change: () => void) {
  const media = window.matchMedia(reducedMotion)
  media.addEventListener('change',change)
  return () => media.removeEventListener('change',change)
}
function prefersReducedMotion() {
  return window.matchMedia(reducedMotion).matches
}

function NativePeriods({ value, onValueChange }: Props) {
  const name = useId()
  return <fieldset className="growth-periods">
    <legend className="sr-only">بازهٔ گزارش</legend>
    {options.map((option) => <label key={option.value}>
      <input className="sr-only" type="radio" name={name} checked={value === option.value}
        onChange={() => onValueChange(option.value)} />
      <span>{option.label}</span>
    </label>)}
  </fieldset>
}

export function GrowthPeriods(props: Props) {
  const reduced = useSyncExternalStore(subscribe,prefersReducedMotion,() => true)
  const fallback = <NativePeriods {...props} />
  if (!OfficialTabs || reduced) return fallback
  return <div className="dark growth-glass-tabs"><Suspense fallback={fallback}>
    <OfficialTabs {...props} options={options} aria-label="بازهٔ گزارش" size="lg"
      className="growth-official-tabs" highlightClassName="bg-[#7a4527]" />
  </Suspense></div>
}
