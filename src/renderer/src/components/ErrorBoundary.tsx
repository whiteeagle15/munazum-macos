import { Component, ErrorInfo, ReactNode } from 'react'

interface Props { children: ReactNode }
interface State { hasError: boolean; error: Error | null; info: string }

/**
 * Catches render-time errors so a thrown exception never leaves the user
 * staring at a permanent blank window. Shows the error plus escape hatches:
 * reload, or clear the saved data (which is the usual culprit) and reload.
 */
export default class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, error: null, info: '' }

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { hasError: true, error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // eslint-disable-next-line no-console
    console.error('Render error caught by ErrorBoundary:', error, info)
    this.setState({ info: info.componentStack || '' })
  }

  handleReload = () => { window.location.reload() }

  handleResetData = async () => {
    try {
      await window.electronAPI?.saveData({
        tasks: [],
        groups: [{ id: crypto.randomUUID(), name: 'My Tasks', color: null, order: 0, isCollapsed: false }],
        settings: {
          colorSchemeId: 'forest', customColorSchemes: [], showFutureTasks: false,
          notifications: { enabled: true, defaultReminderMinutesBefore: 60 }, startOfWeek: 1
        },
        notebooks: []
      } as never)
    } catch { /* ignore */ }
    window.location.reload()
  }

  render() {
    if (!this.state.hasError) return this.props.children
    return (
      <div className="error-boundary">
        <div className="error-boundary-box">
          <div className="error-boundary-icon">⚠</div>
          <h1>Something went wrong</h1>
          <p>Munazum hit an unexpected error while rendering. Your data is safe — you can reload, or reset to a clean slate if the problem keeps happening.</p>
          <pre className="error-boundary-detail">{this.state.error?.message}{this.state.info ? '\n' + this.state.info : ''}</pre>
          <div className="error-boundary-actions">
            <button className="btn-primary" onClick={this.handleReload}>Reload</button>
            <button className="btn-ghost" onClick={this.handleResetData}>Reset app data &amp; reload</button>
          </div>
        </div>
      </div>
    )
  }
}
