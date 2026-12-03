import { Activity, Layers, Monitor, RefreshCw, Server } from 'lucide-react'
import StatusRow from '../components/StatusRow.jsx'
import { useBackendHealth } from '../hooks/useBackendHealth.js'

const connectionStates = {
  checking: {
    backend: 'Checking',
    detail: 'Requesting API health',
    module: 'Initializing',
    note: 'Checking the RescueAI backend.',
    tone: 'pending',
  },
  online: {
    backend: 'Connected',
    detail: 'API healthy',
    module: 'Ready',
    note: 'All systems operational.',
    tone: 'success',
  },
  offline: {
    backend: 'Unavailable',
    detail: 'Health check failed',
    module: 'Waiting',
    note: 'Make sure the backend is running, then retry.',
    tone: 'error',
  },
}

export default function InitializationPage() {
  const { status, data, retry } = useBackendHealth()
  const connection = connectionStates[status]
  const checking = status === 'checking'

  return (
    <main className="initialization">
      <section className="system-panel" aria-labelledby="project-title">
        <header className="system-header">
          <div className="brand-mark"><Activity size={29} strokeWidth={1.8} aria-hidden="true" /></div>
          <div>
            <h1 id="project-title">Rescue<span>AI</span></h1>
            <p>Intelligent Disaster Response System</p>
          </div>
        </header>

        <h2>System initialization</h2>
        <dl className="status-list">
          <StatusRow
            icon={<Monitor size={18} aria-hidden="true" />}
            name="Frontend"
            detail="Web interface"
            status="Operational"
            tone="success"
          />
          <StatusRow
            icon={<Server size={18} aria-hidden="true" />}
            name="Backend"
            detail={data ? `${connection.detail} · v${data.version}` : connection.detail}
            status={connection.backend}
            tone={connection.tone}
          />
          <StatusRow
            icon={<Layers size={18} aria-hidden="true" />}
            name="Module 00"
            detail="Project setup & architecture"
            status={connection.module}
            tone={status === 'offline' ? 'pending' : connection.tone}
          />
        </dl>

        <footer className="system-footer">
          <p role="status" data-tone={connection.tone}>{connection.note}</p>
          <button className="retry-button" type="button" onClick={retry} disabled={checking}>
            <RefreshCw size={16} className={checking ? 'checking' : undefined} aria-hidden="true" />
            Retry connection
          </button>
        </footer>
      </section>
    </main>
  )
}
