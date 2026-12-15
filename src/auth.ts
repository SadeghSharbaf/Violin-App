import { createClient } from '@supabase/supabase-js'
import { useEffect, useState } from 'react'
import { supabaseConfig } from './config'
import type { Database, Profile } from './database'

export const client = supabaseConfig
  ? createClient<Database>(supabaseConfig.url, supabaseConfig.key, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
    })
  : null

type AuthorizedProfile = Pick<Profile, 'id' | 'display_name' | 'role'>
type Access =
  | { kind: 'unconfigured' | 'loading' | 'signed-out' }
  | { kind: 'denied' | 'failed'; userId: string }
  | { kind: 'authorized'; userId: string; profile: AuthorizedProfile }
type CheckedAccess = Extract<Access, { userId: string }>

export function useAccess() {
  const [userId, setUserId] = useState<string | null>()
  const [email, setEmail] = useState<string>()
  const [checked, setChecked] = useState<CheckedAccess | null>(null)
  const [revision, setRevision] = useState(0)

  useEffect(() => {
    const subscription = client?.auth.onAuthStateChange((event, session) => {
      const nextId = session?.user.id ?? null
      setEmail(session?.user.email)
      setUserId(nextId)
      if (!nextId || event === 'TOKEN_REFRESHED') setChecked(null)
      if (nextId && event === 'TOKEN_REFRESHED') setRevision((value) => value + 1)
    })
    return () => subscription?.data.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    const authClient = client
    if (!authClient || !userId) return
    const request = new AbortController()

    void (async () => {
      try {
        const { data: profile, error } = await authClient
          .from('authorized_profiles')
          .select('id, display_name, role')
          .eq('id', userId)
          .abortSignal(request.signal)
          .maybeSingle()

        if (request.signal.aborted) return
        if (error) setChecked({ kind: 'failed', userId })
        else if (!profile) setChecked({ kind: 'denied', userId })
        else setChecked({ kind: 'authorized', userId, profile })
      } catch {
        if (!request.signal.aborted) setChecked({ kind: 'failed', userId })
      }
    })()

    return () => request.abort()
  }, [revision, userId])

  const retry = () => {
    setChecked(null)
    setRevision((value) => value + 1)
  }

  let access: Access = { kind: 'loading' }
  if (!client) access = { kind: 'unconfigured' }
  else if (userId === null) access = { kind: 'signed-out' }
  else if (checked && checked.userId === userId) access = checked

  return { access, retry, email }
}

export async function signIn(email: string, password: string): Promise<string | null> {
  if (!client) return 'تنظیمات ورود کامل نیست.'
  try {
    const { error } = await client.auth.signInWithPassword({ email, password })
    if (!error) return null
    if (error.code === 'invalid_credentials' || error.code === 'email_not_confirmed') {
      return 'ورود با این ایمیل و گذرواژه ممکن نیست. اطلاعات ورود را بررسی کنید.'
    }
    if (error.status === 429) return 'تعداد تلاش‌ها زیاد است. کمی بعد دوباره تلاش کنید.'
  } catch {
    return 'ارتباط با سرویس ورود برقرار نشد. دوباره تلاش کنید.'
  }
  return 'ورود انجام نشد. دوباره تلاش کنید.'
}

export async function signOut(): Promise<string | null> {
  if (!client) return null
  try {
    const { error } = await client.auth.signOut({ scope: 'local' })
    if (!error) return null
  } catch {
    return 'خروج انجام نشد. دوباره تلاش کنید.'
  }
  return 'خروج انجام نشد. دوباره تلاش کنید.'
}

export async function changePassword(userId: string, current: string, password: string) {
  const failed = 'تغییر رمز انجام نشد. اتصال خود را بررسی و دوباره تلاش کنید.'
  const expired = 'نشست حساب تغییر کرده است. دوباره وارد شوید.'
  const limited = 'تعداد تلاش‌ها زیاد است. کمی بعد دوباره تلاش کنید.'
  if (!client) return failed
  try {
    const { data: { user }, error } = await client.auth.getUser()
    if (error || user?.id !== userId || !user.email) return expired

    const verified = await client.auth.signInWithPassword({ email: user.email, password: current })
    if (verified.error) {
      if (verified.error.status === 429) return limited
      return verified.error.code === 'invalid_credentials' ? 'رمز عبور فعلی درست نیست.' : failed
    }
    if (verified.data.user.id !== userId) return expired
    const result = await client.auth.updateUser({ current_password: current, password })
    if (!result.error) return result.data.user.id === userId ? null : expired
    if (result.error.status === 429) return limited
    if (result.error.code === 'weak_password') return 'رمز جدید با شرایط امنیتی حساب سازگار نیست. رمز قوی‌تری انتخاب کنید.'
    if (result.error.code === 'same_password') return 'رمز جدید باید با رمز فعلی متفاوت باشد.'
    return failed
  } catch {
    return failed
  }
}
