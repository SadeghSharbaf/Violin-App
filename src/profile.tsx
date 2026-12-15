import { Download, Eye, EyeOff, KeyRound, LogOut, ShieldCheck, UserRound } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { changePassword } from './auth'
import { APP_VERSION } from './config'
import type { Profile } from './database'
import { Button, Card, Dialog, Input } from './ui'

function PasswordField({ label, name }: { label: string; name: string }) {
  const id = useId()
  const [visible, setVisible] = useState(false)
  return <div className="practice-field">
    <label htmlFor={id}>{label}</label>
    <div className="password-entry">
      <Input id={id} dir="ltr" name={name} required type={visible ? 'text' : 'password'}
        autoComplete={name === 'current' ? 'current-password' : 'new-password'}
        autoCapitalize="none" spellCheck={false} />
      <Button className="icon-button" aria-label={(visible ? 'پنهان کردن ' : 'نمایش ') + label}
        aria-controls={id} onClick={() => setVisible(!visible)}>
        {visible ? <EyeOff size={18} /> : <Eye size={18} />}
      </Button>
    </div>
  </div>
}

type Props = {
  profile: Pick<Profile, 'id' | 'display_name' | 'role'>
  email: string | undefined
  busy: boolean
  onExport: () => void
  onSignOut: () => void
}

export default function ProfilePage({ profile, email, busy, onExport, onSignOut }: Props) {
  const [modal, setModal] = useState<'password' | 'logout' | null>(null)
  const [saving, setSaving] = useState(false)
  const locked = useRef(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (locked.current) return
    const values = new FormData(event.currentTarget)
    const current = String(values.get('current') ?? '')
    const password = String(values.get('password') ?? '')
    if (!current) return setError('رمز عبور فعلی را وارد کنید.')
    if (Array.from(password).length < 6) return setError('رمز عبور جدید باید دست‌کم ۶ نویسه باشد.')
    if (password === current) return setError('رمز جدید باید با رمز فعلی متفاوت باشد.')
    if (password !== values.get('repeat')) return setError('تکرار رمز عبور با رمز جدید یکسان نیست.')

    locked.current = true
    setSaving(true)
    setError('')
    try {
      const problem = await changePassword(profile.id, current, password)
      if (problem) return setError(problem)
      setModal(null)
      setSuccess(true)
    } finally {
      locked.current = false
      setSaving(false)
    }
  }

  return <>
    <Card className="profile-identity">
      <span className="avatar"><UserRound size={24} aria-hidden="true" /></span>
      <div>
        <h2><bdi>{profile.display_name}</bdi></h2>
        <span>{profile.role === 'student' ? 'هنرجو' : 'مدرس'}</span>
        {email && <p><bdi dir="ltr">{email}</bdi></p>}
      </div>
    </Card>
    <Card className="profile-security">
      <h2><ShieldCheck size={20} />امنیت حساب</h2>
      <Button disabled={busy} onClick={() => {
        setSuccess(false)
        setError('')
        setModal('password')
      }}><KeyRound size={18} />تغییر رمز عبور</Button>
      {success && <p role="status">رمز عبور با موفقیت تغییر کرد.</p>}
    </Card>
    <Button className="button-outline" disabled={busy} onClick={onExport}>
      <Download size={18} />دریافت اطلاعات حساب
    </Button>
    <Button className="button-outline logout-action" disabled={busy} onClick={() => setModal('logout')}>
      <LogOut size={18} />{busy ? 'در حال خروج…' : 'خروج از حساب'}
    </Button>
    <small className="app-version">نسخه <bdi>{APP_VERSION}</bdi></small>
    <Dialog title="تغییر رمز عبور" open={modal === 'password'} onClose={() => {
      if (!locked.current) setModal(null)
    }}>
      <form noValidate onSubmit={submit} onInput={() => setError('')} aria-busy={saving}>
        <fieldset className="practice-form" disabled={saving}>
          <PasswordField name="current" label="رمز عبور فعلی" />
          <PasswordField name="password" label="رمز عبور جدید" />
          <PasswordField name="repeat" label="تکرار رمز عبور جدید" />
          {error && <p className="error" role="alert">{error}</p>}
          <Button type="submit">{saving ? 'در حال تغییر رمز…' : 'ذخیره رمز جدید'}</Button>
        </fieldset>
      </form>
    </Dialog>
    <Dialog title="از حساب خارج می‌شوید؟" open={modal === 'logout'} onClose={() => setModal(null)}>
      <div className="practice-form">
        <Button onClick={() => { setModal(null); onSignOut() }}>خروج از حساب</Button>
        <Button className="button-outline" onClick={() => setModal(null)}>انصراف</Button>
      </div>
    </Dialog>
  </>
}
