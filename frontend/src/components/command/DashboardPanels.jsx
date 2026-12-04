import { Activity, Clock3, Flag, Layers3, List, Target, UsersRound } from 'lucide-react'
import { statistics } from '../../content/commandCenter.js'
import Panel from './Panel.jsx'

export function PageHeader({ title, children }) {
  return (
    <header className="page-heading">
      <h1>{title}</h1>
      {children && <p>{children}</p>}
    </header>
  )
}

export function StatisticsStrip({ city, compact = false }) {
  const items = compact ? statistics.filter(({ tone }) => ['critical', 'cyan', 'vehicle'].includes(tone)) : statistics
  const capacity = city?.hospitals.reduce(({ available, total }, site) => ({
    available: available + site.available_capacity,
    total: total + site.total_capacity,
  }), { available: 0, total: 0 })
  const values = {
    vehicle: city?.rescue_vehicles.filter((vehicle) => vehicle.status === 'standby').length,
    amber: city?.graph.roads.filter((road) => road.blocked).length,
    violet: capacity && `${capacity.available} / ${capacity.total}`,
  }

  return (
    <dl className={`statistics-strip ${compact ? 'compact-stats' : ''}`} aria-label="Simulation statistics">
      {items.map(({ label, value, icon: Icon, tone }) => (
        <div className="stat-card" data-tone={tone} key={label}>
          <span className="stat-icon"><Icon size={24} strokeWidth={1.7} aria-hidden="true" /></span>
          <div><dt>{label}</dt><dd>{values[tone] ?? value ?? '—'}</dd></div>
        </div>
      ))}
    </dl>
  )
}

const missionFields = [
  { label: 'Current disaster', value: 'None', icon: Activity },
  { label: 'Mission status', value: 'Standby', icon: Flag },
  { label: 'Elapsed time', value: '00:00', icon: Clock3 },
  { label: 'Selected algorithm', value: 'Not configured', icon: Layers3 },
]

export function MissionStatus() {
  return (
    <Panel title="Mission Status" icon={Target} collapsible>
      <dl className="mission-list">
        {missionFields.map(({ label, value, icon: Icon }) => (
          <div key={label}>
            <dt><Icon size={15} aria-hidden="true" />{label}</dt>
            <dd className={value === 'Standby' ? 'text-standby' : undefined}>{value}</dd>
          </div>
        ))}
        <div className="mission-progress">
          <dt><Target size={15} aria-hidden="true" />Rescue progress</dt>
          <dd>0%</dd>
          <progress aria-label="Rescue progress" value={0} max={100} />
        </div>
      </dl>
    </Panel>
  )
}

export function DecisionLog({ events }) {
  return (
    <Panel title="AI Decision Log" icon={List} collapsible>
      <ul className="decision-log" aria-label="System events" role="log" aria-live="polite" tabIndex={0}>
        {events.map(({ id, time, category, severity, message }) => (
          <li key={id} data-severity={severity}>
            <span className="event-dot" aria-hidden="true" />
            <time dateTime={time.toISOString()}>{time.toLocaleTimeString(undefined, { hour12: false })}</time>
            <span className="event-category" aria-label={`${category}, ${severity}`}>{category}</span>
            <span className="event-message">{message}</span>
          </li>
        ))}
      </ul>
    </Panel>
  )
}

export function RescueTeamSummary() {
  return (
    <Panel title="Rescue Teams" icon={UsersRound} collapsible>
      <p className="panel-note">No rescue teams assigned.</p>
    </Panel>
  )
}

export function EmptyState({ icon: Icon, title, children }) {
  return (
    <div className="empty-state">
      <Icon size={26} aria-hidden="true" />
      <h3>{title}</h3>
      {children && <p>{children}</p>}
    </div>
  )
}
