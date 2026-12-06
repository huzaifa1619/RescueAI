import { CircleCheck, Pause, Play, RefreshCw } from 'lucide-react'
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

export function SimulationStatus({ active = false, execution, routeReady }) {
  const statuses = {
    running: ['Running', 'running', Play], paused: ['Paused', 'active', Pause],
    blocked: ['Awaiting replanning', 'active', Pause], completed: ['Wave completed', 'completed', CircleCheck],
  }
  const [label, tone, Icon] = execution?.total > 0 && execution.rescued === execution.total
    ? ['Completed', 'completed', CircleCheck]
    : routeReady ? ['Ready for dispatch', 'running', Play]
    : statuses[execution?.status] ?? (active ? ['Active', 'active', Pause] : ['Standby', undefined, Pause])
  return <span className="command-status standby" data-state={tone} role="status">
    <Icon size={14} aria-hidden="true" /> Simulation: {label}
  </span>
}
