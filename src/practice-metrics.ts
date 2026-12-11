import type { DailyPracticeItem, PracticeSession } from './database'

type Recorded = Pick<PracticeSession, 'plan_item_id' | 'duration_seconds'>
type Planned = Pick<DailyPracticeItem, 'id' | 'planned_seconds'>

export function summarizePractice(items: readonly Planned[], sessions: readonly Recorded[]) {
  const itemSeconds = new Map<string, number>()
  let actual = 0
  for (const session of sessions) {
    actual += session.duration_seconds
    if (session.plan_item_id) itemSeconds.set(session.plan_item_id, (itemSeconds.get(session.plan_item_id) ?? 0) + session.duration_seconds)
  }
  let planned = 0
  let credited = 0
  for (const item of items) {
    planned += item.planned_seconds
    credited += Math.min(item.planned_seconds, itemSeconds.get(item.id) ?? 0)
  }
  return { itemSeconds, actual, planned, adherence: planned ? Math.floor(100 * credited / planned) : null }
}
