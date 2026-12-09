import * as Menu from '@radix-ui/react-dropdown-menu'
import { LogOut, UserRound } from 'lucide-react'
import type { ButtonHTMLAttributes, InputHTMLAttributes } from 'react'
import { APP_NAME } from './config'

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

export function Button({ className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" className={`button ${className}`} {...props} />
}

export function Input({ className = '', ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={`input ${className}`} {...props} />
}

export function AccountMenu({ name, role, busy, onSignOut }: {
  name: string
  role: string
  busy: boolean
  onSignOut: () => void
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
          <Menu.Separator className="menu-separator" />
          <Menu.Item className="menu-item" disabled={busy} onSelect={onSignOut}>
            <LogOut size={17} aria-hidden="true" />
            {busy ? 'در حال خروج…' : 'خروج از حساب'}
          </Menu.Item>
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  )
}
