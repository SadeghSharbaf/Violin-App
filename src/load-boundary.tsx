import { Component } from 'react'
import type { ReactNode } from 'react'
import { Button, Card } from './ui'

export class LoadBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children
    return <Card className="feedback-card">
      <p role="alert">این بخش باز نشد. اتصال را بررسی کنید و برنامه را دوباره بارگذاری کنید.</p>
      <Button className="button-outline" onClick={() => window.location.reload()}>بارگذاری دوباره</Button>
    </Card>
  }
}
