import { Pause, RefreshCw } from 'lucide-react'
import { backendLabels } from '../../content/commandCenter.js'

export function BackendStatus({ connection, retry = false, compact = false }) {
  const label = `Backend ${backendLabels[connection.status]}`
  const status = (
    <span className="command-status" data-state={connection.status} role="status">
      <span className="command-status-dot" aria-hidden="true" />
      {compact ? backendLabels[connection.status] : label}
    </span>
  )

  if (!retry) return status

  return (
    <div className="backend-control">
      {status}
      <button
        className="icon-button"
        type="button"
        title="Retry backend connection"
        aria-label="Retry backend connection"
        disabled={connection.status === 'checking'}
        onClick={connection.retry}
      >
        <RefreshCw size={15} aria-hidden="true" />
      </button>
    </div>
  )
}

export function SimulationStatus({ active = false }) {
  return <span className="command-status standby" data-state={active ? 'active' : undefined}>
    <Pause size={14} aria-hidden="true" /> Simulation: {active ? 'Active' : 'Standby'}
  </span>
}
