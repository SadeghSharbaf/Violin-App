import { Eye, EyeOff, LockKeyhole, LogIn, Mail } from 'lucide-react'
import { useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import violinEngraving from './assets/violin-engraving.jpg'
import { signIn } from './auth'
import { APP_SUBTITLE } from './config'
import { Button, Input, Ornament, Wordmark } from './ui'

export function Entrance({ children }: { children: ReactNode }) {
  return (
    <main className="entrance">
      <header className="entrance-brand">
        <Ornament />
        <Wordmark />
        <p>{APP_SUBTITLE}</p>
        <Ornament />
      </header>
      <div className="entrance-art" aria-hidden="true">
        <img src={violinEngraving} alt="" width={512} height={768} decoding="async" />
      </div>
      {children}
    </main>
  )
}

export function Login() {
  const [visible, setVisible] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [invalid, setInvalid] = useState<'email' | 'password' | null>(null)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const form = event.currentTarget
    const email = form.querySelector<HTMLInputElement>('#email')!
    const password = form.querySelector<HTMLInputElement>('#password')!

    if (email.validity.valueMissing || email.validity.typeMismatch) {
      setInvalid('email')
      setError('یک نشانی ایمیل معتبر وارد کنید.')
      email.focus()
      return
    }

    if (password.validity.valueMissing) {
      setInvalid('password')
      setError('گذرواژه را وارد کنید.')
      password.focus()
      return
    }

    setInvalid(null)
    setError(null)
    setBusy(true)
    const message = await signIn(email.value.trim(), password.value)
    if (message) {
      setError(message)
      setBusy(false)
    }
  }

  return (
    <Entrance>
      <div className="entrance-content">
        <h1 className="sr-only">ورود به دفتر</h1>
        <form className="login-form" noValidate onSubmit={submit} aria-busy={busy}>
          <div className="input-wrap">
            <Input id="email" name="email" dir="ltr" type="email" autoComplete="username"
              aria-invalid={invalid === 'email'} aria-describedby={invalid === 'email' ? 'login-error' : undefined}
              placeholder=" " required spellCheck={false} autoCapitalize="none" disabled={busy} />
            <label className="field-label" htmlFor="email">ایمیل</label>
            <Mail className="input-icon" size={18} strokeWidth={1.55} aria-hidden="true" />
          </div>
          <div className="input-wrap">
            <Input id="password" name="password" dir="ltr" className="password-input"
              type={visible ? 'text' : 'password'} autoComplete="current-password"
              aria-invalid={invalid === 'password'} aria-describedby={invalid === 'password' ? 'login-error' : undefined}
              placeholder=" " required spellCheck={false} autoCapitalize="none" disabled={busy} />
            <label className="field-label" htmlFor="password">گذرواژه</label>
            <LockKeyhole className="input-icon" size={18} strokeWidth={1.55} aria-hidden="true" />
            <button type="button" className="password-toggle" aria-pressed={visible}
              aria-label={visible ? 'پنهان کردن گذرواژه' : 'نمایش گذرواژه'}
              onClick={() => setVisible((value) => !value)}>
              {visible ? <EyeOff size={19} aria-hidden="true" /> : <Eye size={19} aria-hidden="true" />}
            </button>
          </div>
          {error && <p className="error" id="login-error" role="alert">{error}</p>}
          <Button type="submit" disabled={busy}>
            {busy ? <span className="spinner" aria-hidden="true" /> : <LogIn size={19} strokeWidth={1.65} aria-hidden="true" />}
            {busy ? 'در حال ورود…' : 'ورود به حساب'}
          </Button>
        </form>
      </div>
    </Entrance>
  )
}
