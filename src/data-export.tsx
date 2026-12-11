import { useEffect, useRef, useState } from 'react'
import type { Role } from './database'
import { exportData } from './export-data'
import { Button, Dialog } from './ui'

const formats = [
  ['json', 'بایگانی کامل JSON'], ['practice', 'سوابق تمرین CSV'], ['evaluations', 'ارزیابی‌های نهایی CSV'], ['goals', 'هدف‌های ماهانه CSV'],
] as const

export default function DataExport({ userId, role, close }: { userId: string; role: Role; close: () => void }) {
  const request = useRef<AbortController | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [failed, setFailed] = useState(false)
  useEffect(() => () => request.current?.abort(), [])

  async function run(format: typeof formats[number][0]) {
    if (request.current) return
    const action = new AbortController()
    request.current = action
    setBusy(true)
    setMessage('')
    setFailed(false)
    try {
      await exportData(userId, role, format, action.signal)
      if (!action.signal.aborted) setMessage('فایل برای دانلود به مرورگر ارسال شد.')
    } catch (cause) {
      if (!action.signal.aborted) {
        setFailed(true)
        setMessage(cause instanceof Error ? cause.message : 'دانلود انجام نشد.')
      }
    } finally {
      if (request.current === action) request.current = null
      if (!action.signal.aborted) setBusy(false)
    }
  }

  return <Dialog title="دریافت نسخهٔ شخصی داده‌ها" open onClose={close}>
    <div className="feedback-stack">
      <p>فایل شامل داده‌های خصوصی قابل مشاهده برای حساب شماست. آن را در جای امن نگه دارید.</p>
      <div className="feedback-actions" aria-busy={busy}>
        {formats.map(([format, label]) => <Button className="button-outline" key={format} disabled={busy} onClick={() => void run(format)}>{label}</Button>)}
      </div>
      {busy && <p role="status">در حال آماده‌سازی فایل…</p>}
      {message && <p className={failed ? 'error' : 'feedback-meta'} role={failed ? 'alert' : 'status'}>{message}</p>}
    </div>
  </Dialog>
}
