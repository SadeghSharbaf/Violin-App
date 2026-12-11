import { supabaseConfig } from './config'

export type PendingFinish = { timerId: string; seconds: number; finishedAt: string }
const prefix = 'crescendo-pending-finish:v1:'
const key = (userId: string) => prefix + (supabaseConfig?.url ?? '') + ':' + userId

export function readPendingFinish(userId: string): PendingFinish | null {
  try {
    const raw = localStorage.getItem(key(userId))
    if (!raw) return null
    const data: unknown = JSON.parse(raw)
    if (!data || typeof data !== 'object' || !('timerId' in data) || !('seconds' in data) || !('finishedAt' in data)) return null
    const { timerId, seconds, finishedAt } = data
    if (typeof timerId !== 'string' || !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(timerId) ||
      typeof seconds !== 'number' || !Number.isSafeInteger(seconds) || seconds < 0 ||
      typeof finishedAt !== 'string' || !Number.isFinite(Date.parse(finishedAt))) return null
    return { timerId, seconds, finishedAt }
  } catch {
    return null
  }
}

export function storePendingFinish(userId: string, value: PendingFinish) {
  try {
    localStorage.setItem(key(userId), JSON.stringify(value))
    return true
  } catch {
    return false
  }
}

export function clearPendingFinish(userId: string) {
  try { localStorage.removeItem(key(userId)) } catch { /* Retry remains idempotent on reconnect. */ }
}
