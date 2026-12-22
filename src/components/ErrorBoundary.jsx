import { Component } from 'react'
import { downloadJson, loadData } from '../lib/storage.js'
import { startLang, translate } from '../lib/i18n.js'

// If a screen crashes, show a way out instead of a blank page. Your data stays in this browser.
export default class ErrorBoundary extends Component {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error) {
    console.error(error)
  }

  render() {
    if (!this.state.failed) return this.props.children
    const saved = loadData()
    const t = (text) => translate(startLang(saved?.lang), text)
    return (
      <main className="crash card" role="alert">
        <h1>{t('Something went wrong')}</h1>
        <p>{t('Your jobs and CV are still saved in this browser. Reload the page. If it happens again, download a backup first.')}</p>
        <div className="row">
          <button className="btn btn-teal" onClick={() => window.location.reload()}>{t('Reload the page')}</button>
          {saved && <button className="btn" onClick={() => downloadJson(saved, 'tideline-backup.json')}>{t('Download backup')}</button>}
        </div>
      </main>
    )
  }
}
