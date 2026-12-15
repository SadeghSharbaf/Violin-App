import * as Menu from '@radix-ui/react-dropdown-menu'
import { Download, LogOut, Minus, Plus, UserRound, X } from 'lucide-react'
import { useId, useLayoutEffect, useRef } from 'react'
import type { ComponentProps, CSSProperties, ReactNode } from 'react'
import { APP_NAME, APP_VERSION } from './config'

export function Wordmark() {
  return <bdi className="wordmark" lang="en" dir="ltr">{APP_NAME}</bdi>
}

export function BrandMark() {
  return (
    <svg className="brand-mark" viewBox="0 0 32 40" fill="currentColor" aria-hidden="true" focusable="false">
      <path d="M25 3c-6-2-9 4-11 12l-3.3 12c-1.6 6.3-2.9 9.2-5.3 9.2-1.1 0-1.6-.7-1.2-1.9.4-1.3-.1-2.5-1.5-2.5-1.7 0-2.5 1.4-2.1 2.9.5 2.2 2.9 3.4 5.3 3 6.1-.7 8.6-7.9 10.1-13.6l3.2-11.4c1.4-4.9 2.8-8.6 5-8.6 1 0 1.4.6 1.1 1.6-.5 1.6.1 2.4 1.4 2.4 1.6 0 2.4-1.4 2-2.7C28.4 4.2 27.1 3.4 25 3Z" />
      <path d="M10 19.8c2.8 1.3 6.9 1.5 11-.1l-.5 1.9c-3.5 1.4-7.6 1.2-11.1-.3z" />
    </svg>
  )
}

export function Ornament() {
  return (
    <span className="ornament" aria-hidden="true">
      <svg viewBox="0 0 64 22" fill="none" focusable="false">
        <path d="M1 11h11m40 0h11M32 2c-4 3-4 5 0 9 4-4 4-6 0-9Zm0 18c-4-3-4-5 0-9 4 4 4 6 0 9ZM32 11c-8 0-9-5-14-5-4 0-6 3-6 5s2 5 6 5c5 0 6-5 14-5Zm0 0c8 0 9-5 14-5 4 0 6 3 6 5s-2 5-6 5c-5 0-6-5-14-5Z" />
        <path d="M18 11h3m22 0h3" strokeWidth="1.8" />
      </svg>
    </span>
  )
}

export function Button({ className = '', ...props }: ComponentProps<'button'>) {
  return <button type="button" data-slot="button" className={`button ${className}`} {...props} />
}

export function Input(props: ComponentProps<'input'>) {
  return <input data-slot="input" {...props} />
}

export function Textarea(props: ComponentProps<'textarea'>) {
  return <textarea data-slot="textarea" {...props} />
}

export function Select(props: ComponentProps<'select'>) {
  return <select data-slot="select" {...props} />
}

export function DurationInput({ value, max, label }: { value: number; max: number; label: string }) {
  const input = useRef<HTMLInputElement>(null)
  const id = useId()
  return <div className="practice-field">
    <label htmlFor={id}>{label}</label>
    <div className="duration-control">
      <Button className="icon-button" aria-label="افزایش مدت" onClick={() => input.current?.stepUp()}><Plus size={18} /></Button>
      <Input id={id} ref={input} name="duration" type="number" min={1} max={max} defaultValue={value} inputMode="numeric" required />
      <Button className="icon-button" aria-label="کاهش مدت" onClick={() => input.current?.stepDown()}><Minus size={18} /></Button>
    </div>
  </div>
}

export function Card({ className = '', ...props }: ComponentProps<'section'>) {
  return <section data-slot="card" className={`surface ${className}`} {...props} />
}

export function Badge(props: ComponentProps<'span'>) {
  return <span data-slot="badge" {...props} />
}

export function Progress({ value, label }: { value: number; label: string }) {
  return (
    <span data-slot="progress" className="progress-track" role="progressbar"
      aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={value}>
      <span data-slot="progress-indicator" style={{ width: `${value}%` }} />
    </span>
  )
}

export function ProgressRing({ value, children, className = '' }: {
  value: number; children: ReactNode; className?: string
}) {
  const style: CSSProperties & { '--ring-progress': number } = { '--ring-progress': value }
  return <div className={`progress-ring ${className}`} style={style}>
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <circle className="ring-track" cx="50" cy="50" r="44" />
      <circle className="ring-value" cx="50" cy="50" r="44" pathLength="100" />
    </svg>
    <div className="ring-content">{children}</div>
  </div>
}

export function Dialog({ title, open, onClose, children }: {
  title: string; open: boolean; onClose: () => void; children: ReactNode
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  useLayoutEffect(() => {
    const element = dialog.current
    if (!open || !element) return
    const trigger = document.activeElement
    element.showModal()
    return () => {
      element.close()
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true })
    }
  }, [open])

  return (
    <dialog ref={dialog} data-slot="dialog-content" className="practice-dialog" dir="rtl" aria-labelledby={titleId}
      onCancel={(event) => { event.preventDefault(); onClose() }}
      onClick={(event) => {
        if (event.target !== event.currentTarget) return
        const { left, right, top, bottom } = event.currentTarget.getBoundingClientRect()
        if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) onClose()
      }}>
      {open && <div className="dialog-body">
        <header className="practice-dialog-heading" data-slot="dialog-header">
          <h2 id={titleId} data-slot="dialog-title">{title}</h2>
          <Button className="icon-button" aria-label="بستن" onClick={onClose}><X size={20} /></Button>
        </header>
        {children}
      </div>}
    </dialog>
  )
}

export function AccountMenu({ name, role, busy, onSignOut, onExport }: {
  name: string
  role: string
  busy: boolean
  onSignOut: () => void
  onExport: () => void
}) {
  return (
    <Menu.Root dir="rtl">
      <Menu.Trigger asChild>
        <button type="button" className="account-trigger" aria-label="منوی حساب کاربری" aria-busy={busy}>
          <span className="avatar" aria-hidden="true"><UserRound size={18} strokeWidth={1.55} /></span>
        </button>
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content className="account-menu" align="end" sideOffset={8} collisionPadding={16}>
          <Menu.Label className="account-label"><bdi>{name}</bdi><span>{role}</span></Menu.Label>
          <Menu.Label className="app-version account-version">نسخه <bdi>{APP_VERSION}</bdi></Menu.Label>
          <Menu.Separator className="menu-separator" />
          <Menu.Item className="menu-item" disabled={busy} onSelect={onExport}>
            <Download size={17} aria-hidden="true" />دریافت داده‌ها
          </Menu.Item>
          <Menu.Item className="menu-item" disabled={busy} onSelect={onSignOut}>
            <LogOut size={17} aria-hidden="true" />
            {busy ? 'در حال خروج…' : 'خروج از حساب'}
          </Menu.Item>
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  )
}
